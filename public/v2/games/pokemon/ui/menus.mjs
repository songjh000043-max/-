// 포켓몬 신오지방 — 오버레이 메뉴 & 모달 UI 모듈
// Daily Cards TASTE.md 기준: 무채색·둥근 평면 카드, 1px 테두리, 다크모드 옅은 회색, 도트 스프라이트 선명하게.

import {
  PARTY_CAPACITY,
  PC_BOX_CAPACITY,
  PC_BOX_COUNT,
  PC_BOX_NAME_MAX,
  EV_STAT_MAX,
  EV_TOTAL_MAX,
  IV_MAX,
  getMonAt,
  giveHeldItem,
  hasNationalDex,
  moveOrSwapSlot,
  multiMovePC,
  releasePokemon,
  renameBox,
  reorderMoves,
  searchPC,
  sortBox,
  swapHeldItems,
  takeHeldItem,
  toggleMonMarking,
} from '../engine/state.mjs';
import { createPkSwitch } from './stage.mjs';
import { createTownMapView, loadSinnohMapInfo } from './town_map.mjs';

const ASSETS_BASE = new URL('../assets/', import.meta.url).href;
const STYLE_ID = 'pk-menus-style';

const TYPE_COLORS = {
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

const STAT_META = [
  ['hp', 'HP'],
  ['atk', '공격'],
  ['def', '방어'],
  ['spa', '특공'],
  ['spd', '특방'],
  ['spe', '스피드'],
];

const STAT_KO = Object.fromEntries(STAT_META);

const STATUS_META = {
  psn: { label: '독', color: '#8c5a9c' },
  tox: { label: '맹독', color: '#704182' },
  brn: { label: '화상', color: '#cf6736' },
  par: { label: '마비', color: '#c59d24' },
  slp: { label: '잠듦', color: '#757d84' },
  frz: { label: '얼음', color: '#5da5ad' },
  fnt: { label: '기절', color: '#ab4747' },
};

const CATEGORY_KO = {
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

// assets/ui/badge_case.png (256x192) 각 음각 홈의 실측 중심 좌표
const BADGE_SLOTS = [
  { x: 44, y: 60, w: 42 },
  { x: 100, y: 60, w: 44 },
  { x: 156, y: 60, w: 44 },
  { x: 212, y: 60, w: 42 },
  { x: 44, y: 116, w: 44 },
  { x: 100, y: 116, w: 42 },
  { x: 156, y: 116, w: 42 },
  { x: 212, y: 116, w: 42 },
];

const STARTER_FLAVOR = {
  '387': '단단한 등껍질과 높은 내구력을 지닌 풀 타입 파트너',
  '390': '민첩한 스피드와 강력한 격투·불꽃 기술의 어태커',
  '393': '강철 타입으로 진화해 탄탄한 상성을 자랑하는 파트너',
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
  min-height: 34px;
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

/* Region Hub */
.game-host[data-game="pokemon"] .pk-region-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
}
.game-host[data-game="pokemon"] .pk-region-card {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 14px;
  border-radius: 14px;
  border: 1px solid var(--line);
  background: var(--surface);
  min-width: 0;
}
.game-host[data-game="pokemon"] .pk-region-card.is-active {
  border-color: var(--brand);
}
.game-host[data-game="pokemon"] .pk-region-card.is-locked {
  opacity: 0.6;
  border-style: dashed;
  background: var(--sub);
}
.game-host[data-game="pokemon"] .pk-region-stats {
  display: flex;
  gap: 12px;
  font-size: 12px;
  color: var(--muted);
  flex-wrap: wrap;
}
.game-host[data-game="pokemon"] .pk-region-stats strong {
  color: var(--ink);
  font-weight: 700;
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
  min-height: 38px;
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
  border: 1px solid var(--line);
  border-radius: 8px;
  overflow: hidden;
}
.game-host[data-game="pokemon"] .pk-qty-btn {
  border: 0;
  border-right: 1px solid var(--line);
  background: var(--surface);
  color: var(--muted);
  padding: 4px 8px;
  font-size: 11px;
  font-weight: 650;
  cursor: pointer;
}
.game-host[data-game="pokemon"] .pk-qty-btn:last-child { border-right: 0; }
.game-host[data-game="pokemon"] .pk-qty-btn.is-active {
  background: var(--sub);
  color: var(--ink);
}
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

/* Party & Summary */
.game-host[data-game="pokemon"] .pk-party-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}
.game-host[data-game="pokemon"] .pk-party-card {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 12px;
  border-radius: 14px;
  border: 1px solid var(--line);
  background: var(--surface);
  min-width: 0;
}
.game-host[data-game="pokemon"] .pk-party-card.is-lead {
  border-color: var(--brand);
}
.game-host[data-game="pokemon"] .pk-party-top {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
}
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

/* Trainer Card */
.game-host[data-game="pokemon"] .pk-tcard {
  border-radius: 16px;
  border: 1px solid var(--line);
  padding: 16px;
  display: grid;
  grid-template-columns: minmax(0, 1fr) 128px;
  gap: 14px;
  align-items: center;
}
.game-host[data-game="pokemon"] .pk-tcard.rank-normal { background: var(--sub); }
.game-host[data-game="pokemon"] .pk-tcard.rank-bronze {
  background: color-mix(in srgb, #a3744d 14%, var(--surface));
  border-color: color-mix(in srgb, #a3744d 40%, var(--line));
}
.game-host[data-game="pokemon"] .pk-tcard.rank-silver {
  background: color-mix(in srgb, #7e8b96 15%, var(--surface));
  border-color: color-mix(in srgb, #7e8b96 42%, var(--line));
}
.game-host[data-game="pokemon"] .pk-tcard.rank-gold {
  background: color-mix(in srgb, #c29b36 16%, var(--surface));
  border-color: color-mix(in srgb, #c29b36 45%, var(--line));
}
.game-host[data-game="pokemon"] .pk-tcard.rank-black {
  background: #2b3033;
  border-color: #464e52;
  color: #edf2ee;
}
.game-host[data-game="pokemon"] .pk-tcard.rank-black .pk-muted { color: #b5c0bc; }
.game-host[data-game="pokemon"] .pk-tcard-stats {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}
.game-host[data-game="pokemon"] .pk-badge-case {
  position: relative;
  width: min(384px, 100%);
  margin: 0 auto;
  aspect-ratio: 256 / 192;
  border-radius: 12px;
  overflow: hidden;
  border: 1px solid var(--line);
}
.game-host[data-game="pokemon"] .pk-badge-slot-btn {
  position: absolute;
  transform: translate(-50%, -50%);
  padding: 0;
  border: 0;
  background: transparent;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
}
.game-host[data-game="pokemon"] .pk-badge-slot-btn img {
  width: 100%;
  height: 100%;
  display: block;
}
.game-host[data-game="pokemon"] .pk-badge-slot-btn.is-missing img {
  opacity: 0;
}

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

/* Region hub: reset zone */
.game-host[data-game="pokemon"] .pk-reset-zone {
  width: 100%;
  min-height: 32px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px 12px;
  flex-wrap: wrap;
}
.game-host[data-game="pokemon"] .pk-reset-text {
  flex: 1 1 220px;
  min-width: 0;
  line-height: 1.45;
  word-break: keep-all;
}
.game-host[data-game="pokemon"] .pk-reset-warn {
  color: var(--bad);
  font-weight: 600;
}
.game-host[data-game="pokemon"] .pk-reset-actions {
  display: flex;
  gap: 6px;
  flex: none;
}
.game-host[data-game="pokemon"] .pk-reset-zone .pk-btn {
  color: var(--muted);
}
.game-host[data-game="pokemon"] .pk-reset-zone .pk-btn:hover:not(:disabled) {
  color: var(--ink);
}
.game-host[data-game="pokemon"] .pk-reset-zone .pk-btn.pk-btn-danger {
  color: var(--bad);
  border-color: var(--bad);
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
  .game-host[data-game="pokemon"] .pk-party-grid { grid-template-columns: 1fr; }
  .game-host[data-game="pokemon"] .pk-summary-layout { grid-template-columns: 1fr; }
  .game-host[data-game="pokemon"] .pk-move-grid { grid-template-columns: 1fr; }
  .game-host[data-game="pokemon"] .pk-tcard { grid-template-columns: 1fr; }
  .game-host[data-game="pokemon"] .pk-target-grid { grid-template-columns: 1fr; }
  .game-host[data-game="pokemon"] .pk-stat-row { grid-template-columns: 44px 36px minmax(0, 1fr) 74px; gap: 6px; }
  .game-host[data-game="pokemon"] .pk-hof-party { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .game-host[data-game="pokemon"] .pk-item-row { flex-wrap: wrap; }
  .game-host[data-game="pokemon"] .pk-item-actions { width: 100%; justify-content: flex-end; }
  .game-host[data-game="pokemon"] .pk-center-party { grid-template-columns: 1fr; }
  .game-host[data-game="pokemon"] .pk-center-nurse { flex-wrap: wrap; }
  .game-host[data-game="pokemon"] .pk-center-wallet { flex-direction: row; width: 100%; justify-content: flex-end; }
  .game-host[data-game="pokemon"] .pk-center-heal-btn { align-self: stretch; min-width: 0; }
}
`;

export function ensureMenuStyles() {
  if (typeof document === 'undefined') return;
  if (document.getElementById(STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = MENU_CSS;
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

function assetUrl(rel) {
  if (!rel) return '';
  if (/^https?:\/\//i.test(rel)) return rel;
  return new URL(String(rel).replace(/^\/+/, ''), ASSETS_BASE).href;
}

function el(tag, props, children) {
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
function scrollChildIntoView(container, child) {
  if (!container || !child || !container.contains(child)) return;
  const box = container.getBoundingClientRect();
  const row = child.getBoundingClientRect();
  const top = row.top - box.top - container.clientTop;
  const bottom = top + row.height;
  if (top < 0) container.scrollTop += top;
  else if (bottom > container.clientHeight) container.scrollTop += Math.min(top, bottom - container.clientHeight);
}

function svgEl(paths, size = 16, cls = '') {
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

const iconLock = (size = 15) =>
  svgEl(['M7 11V7a5 5 0 0 1 10 0v4', 'M5 11h14v10H5z'], size);

const iconBagPlaceholder = (size = 24) =>
  svgEl(['M6 7h12l1 13H5L6 7z', 'M9 7a3 3 0 0 1 6 0'], size);

const iconArrowRight = (size = 20) =>
  svgEl(['M5 12h14', 'M13 6l6 6-6 6'], size);

const iconBack = (size = 16) =>
  svgEl(['M15 18l-6-6 6-6'], size);

function makeImg(rel, alt, { size, cls = '', pixel = true, fallbackRel = null } = {}) {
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

function trainerImg(key, alt, size = 72) {
  const path = TRAINER_PATHS[key] || TRAINER_PATHS.male_front;
  const fallback = path.endsWith('.png.png') ? path.slice(0, -4) : null;
  return makeImg(path, alt, { size, pixel: true, fallbackRel: fallback });
}

function itemImg(item, size = 32) {
  if (!item?.icon) {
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
  const img = makeImg(item.icon, item.nameKo || item.slug || '', { size, pixel: false, cls: 'pk-item-icon' });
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

function getSpeciesMap(db) {
  return db?.pokedex?.species || db?.species || db?.pokedex || {};
}

function getSpecies(db, key) {
  if (!key) return null;
  const map = getSpeciesMap(db);
  return map[key] || map[String(key)] || null;
}

function getSinnohOrder(db) {
  return db?.pokedex?.sinnohOrder || db?.sinnohOrder || [];
}

function getMove(db, slug) {
  if (!slug) return null;
  return db?.moves?.[slug] || null;
}

function getItem(db, slug) {
  if (!slug) return null;
  return db?.items?.[slug] || null;
}

function getAbility(db, slug) {
  if (!slug) return null;
  return db?.abilities?.[slug] || null;
}

function getRules(db) {
  return db?.rules || {};
}

function getTypeKo(db, type) {
  return getRules(db).typesKo?.[type] || TYPE_KO_FALLBACK[type] || type;
}

function typePill(db, type) {
  return el('span', {
    className: 'pk-type-pill',
    text: getTypeKo(db, type),
    style: { backgroundColor: TYPE_COLORS[type] || '#777' },
  });
}

function statusPill(status) {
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

function genderBadge(gender) {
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

function monKey(mon) {
  return String(mon?.speciesKey || mon?.key || mon?.dexId || '');
}

function monName(db, mon) {
  if (mon?.nickname) return mon.nickname;
  return getSpecies(db, monKey(mon))?.nameKo || mon?.nameKo || '포켓몬';
}

function monHp(mon) {
  const max = Math.max(1, Number(mon?.maxHp ?? mon?.stats?.hp ?? 1));
  const cur = Math.max(0, Math.min(max, Number(mon?.currentHp ?? mon?.hp ?? max)));
  return { cur, max, pct: Math.round((cur / max) * 100) };
}

function hpFillClass(pct) {
  if (pct > 50) return 'is-high';
  if (pct > 20) return 'is-mid';
  return 'is-low';
}

function hpBar(mon) {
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

const SHINY_SPRITE_KEYS = new Set(['493']);

/** Golden ★ next to a shiny Pokémon's name (null when not shiny). */
function shinyStar(mon) {
  if (mon?.shiny !== true) return null;
  return el('span', { className: 'pk-shiny-star', title: '이로치', 'aria-label': '이로치', text: '★' });
}

function monSprite(db, mon, variant = 'box', size = 40) {
  const sp = getSpecies(db, monKey(mon));
  if (mon?.shiny === true && SHINY_SPRITE_KEYS.has(monKey(mon))) {
    // Bundled shiny art exists only as the battle sprite; it scales down cleanly for box-size slots.
    return makeImg(`pokemon/front/${monKey(mon)}_shiny.png`, monName(db, mon), {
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

function getNatureObj(db, nature) {
  if (!nature && nature !== 0) return null;
  if (typeof nature === 'object' && (nature.name_ko || nature.nameKo)) return nature;
  const natures = getRules(db).natures || {};
  if (natures[String(nature)]) return natures[String(nature)];
  const list = Object.values(natures);
  return list.find((n) => n.slug === nature || n.name_ko === nature || n.name_en === nature) || null;
}

function formatNature(db, nature) {
  const n = getNatureObj(db, nature);
  if (!n) return '-';
  const name = n.name_ko || n.nameKo || n.slug;
  if (n.boost && n.drop && n.boost !== n.drop) {
    return `${name} (${STAT_KO[n.boost] || n.boost}↑ / ${STAT_KO[n.drop] || n.drop}↓)`;
  }
  return `${name} (보정 없음)`;
}

function normalizeMoves(db, mon) {
  const raw = Array.isArray(mon?.moves) ? mon.moves : [];
  return raw.map((entry) => {
    const slug = typeof entry === 'string' ? entry : entry?.slug;
    const info = getMove(db, slug);
    const maxPp = Number(entry?.maxPp ?? info?.pp ?? 0);
    const pp = Number(entry?.pp ?? maxPp);
    return { slug, pp, maxPp, info };
  }).filter((m) => m.slug);
}

function calcExpProgress(db, mon) {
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

function toSet(val) {
  if (!val) return new Set();
  if (val instanceof Set) return val;
  if (Array.isArray(val)) return new Set(val.map(String));
  if (typeof val === 'object') {
    return new Set(Object.entries(val).filter(([, v]) => Boolean(v)).map(([k]) => String(k)));
  }
  return new Set();
}

function getBadgeCount(regionState) {
  const b = regionState?.badges;
  if (typeof b === 'number') return b;
  if (b instanceof Set) return b.size;
  if (Array.isArray(b)) return b.length;
  if (b && typeof b === 'object') return Object.values(b).filter(Boolean).length;
  return 0;
}

function hasBadge(regionState, badge) {
  const b = regionState?.badges;
  if (typeof b === 'number') return b >= badge.index;
  const set = toSet(b);
  return set.has(String(badge.id)) || set.has(String(badge.index)) || set.has(String(badge.leaderId));
}

function isHmUnlocked(regionState, hm) {
  const explicit = toSet(regionState?.unlockedHms || regionState?.hms);
  if (explicit.has(hm.id) || explicit.has(hm.code)) return true;
  const cleared = toSet(regionState?.clearedStages || regionState?.completedStages);
  if (hm.unlockStageId && cleared.has(hm.unlockStageId)) return true;
  if (hm.unlockBadge && getBadgeCount(regionState) >= hm.unlockBadge) return true;
  return false;
}

function getDexSets(regionState) {
  const seen = toSet(regionState?.pokedexSeen || regionState?.pokedex?.seen || regionState?.dexSeen);
  const caught = toSet(regionState?.pokedexCaught || regionState?.pokedex?.caught || regionState?.dexCaught);
  for (const k of caught) seen.add(k);
  return { seen, caught };
}

function getWonBattles(regionState) {
  return Number(regionState?.stats?.battlesWon ?? regionState?.battlesWon ?? 0);
}

function getTotalTurns(regionState) {
  return Number(regionState?.playTurns ?? regionState?.stats?.totalTurns ?? regionState?.totalTurns ?? 0);
}

function getPointsSpent(regionState) {
  return Number(regionState?.stats?.pointsSpent ?? regionState?.pointsSpent ?? 0);
}

function getMoney(regionState) {
  return Number(regionState?.money ?? 0);
}

function formatMoney(n) {
  return `${Number(n || 0).toLocaleString('ko-KR')}원`;
}

function getParty(regionState) {
  return Array.isArray(regionState?.party) ? regionState.party : [];
}

function getBank(saveState) {
  if (Array.isArray(saveState?.crossRegionBank)) return saveState.crossRegionBank;
  if (Array.isArray(saveState?.bank)) return saveState.bank;
  return [];
}

function getPlayerGender(regionState) {
  const g = String(regionState?.playerGender || regionState?.gender || 'male').toLowerCase();
  return g === 'f' || g === 'female' ? 'female' : 'male';
}

function getPlayerName(regionState) {
  return regionState?.playerName || regionState?.name || (getPlayerGender(regionState) === 'female' ? '빛나' : '광휘');
}

function regionNameKo(id) {
  return REGION_NAME_KO[id] || id || '신오지방';
}

function getEvoTargetsForItem(db, mon, slug) {
  const sp = getSpecies(db, monKey(mon));
  if (!sp || !Array.isArray(sp.evolutions)) return [];
  return sp.evolutions.filter((ev) => ev.item === slug);
}

function isEvolutionItem(db, slug) {
  const item = getItem(db, slug);
  if (!item) return false;
  if (item.category && String(item.category).includes('진화')) return true;
  const species = Object.values(getSpeciesMap(db));
  return species.some((sp) => (sp.evolutions || []).some((ev) => ev.item === slug));
}

function isTargetedItem(db, item) {
  if (!item) return false;
  if (item.pocket === 'medicine' || item.pocket === 'berries') return true;
  if (isEvolutionItem(db, item.slug)) return true;
  return false;
}

function isUsableItem(db, item) {
  if (!item) return false;
  if (item.pocket === 'medicine' || item.pocket === 'berries') return true;
  if (isEvolutionItem(db, item.slug)) return true;
  if (item.slug === 'repel' || item.slug === 'super-repel' || item.slug === 'max-repel') return true;
  if (item.slug === 'escape-rope') return true;
  return false;
}

function getTargetHint(db, mon, item) {
  const { cur, max } = monHp(mon);
  const slug = item.slug;
  if (isEvolutionItem(db, slug)) {
    const evs = getEvoTargetsForItem(db, mon, slug);
    if (evs.length > 0) {
      const toSp = getSpecies(db, evs[0].toKey);
      return { ok: true, label: `진화 가능 → ${toSp?.nameKo || evs[0].toKey}` };
    }
    return { ok: false, label: '사용 불가' };
  }
  if (slug === 'rare-candy') return { ok: Number(mon.level || 1) < 100, label: Number(mon.level || 1) < 100 ? '레벨 +1' : '최고 레벨' };
  const cat = String(item.category || '');
  if (cat.includes('기절 회복')) {
    return cur === 0 ? { ok: true, label: '기절 회복 가능' } : { ok: false, label: '기절하지 않음' };
  }
  if (cat.includes('체력 회복')) {
    if (cur === 0) return { ok: false, label: '기절함' };
    return cur < max ? { ok: true, label: `HP ${cur}/${max}` } : { ok: false, label: '체력 가득' };
  }
  if (cat.includes('상태이상')) {
    if (cur === 0) return { ok: false, label: '기절함' };
    return mon.status ? { ok: true, label: '상태이상 치료' } : { ok: false, label: '정상' };
  }
  if (cat.includes('PP')) {
    const needs = normalizeMoves(db, mon).some((m) => m.pp < m.maxPp);
    return needs ? { ok: true, label: 'PP 회복 가능' } : { ok: false, label: 'PP 가득' };
  }
  return { ok: cur > 0, label: cur > 0 ? '사용 가능' : '기절함' };
}

// ---------------------------------------------------------------------------
// Modal Shell
// ---------------------------------------------------------------------------

function createModal({ name, title, subtitle, size = '', allowClose = true, onClose, bodyChildren = [], footChildren = [] }) {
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

function menuFastAnim() {
  if (globalThis.__pkFastAnim) return true;
  return Boolean(globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches);
}

/** One short left-right shake on a refused slot. */
function shakeNode(node) {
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
function attachDrag(root, { begin, accepts, drop, scroller }) {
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
function createNotice(panel) {
  let timer = 0;
  const node = el('div', { className: 'pk-notice', role: 'status', 'aria-live': 'polite' });
  panel.appendChild(node);
  return (text, bad = false) => {
    if (!text) return;
    node.textContent = text;
    node.classList.toggle('is-bad', bad);
    node.classList.add('is-on');
    if (bad) shakeNode(node.firstChild && node);
    clearTimeout(timer);
    timer = setTimeout(() => node.classList.remove('is-on'), 2400);
  };
}

const MARK_GLYPHS = ['●', '▲', '■', '♥\uFE0E', '★', '◆'];
const MARK_KO = ['동그라미', '세모', '네모', '하트', '별', '다이아'];

/** Only the markings that are on (null when there are none). */
function markBadge(mon) {
  const on = MARK_GLYPHS.filter((_, i) => mon?.markings?.[i] === true);
  if (!on.length) return null;
  return el('span', { className: 'pk-marks-on', 'aria-label': '마킹', text: on.join('') });
}

function heldItemOf(db, mon) {
  const slug = mon?.heldItem || mon?.item || null;
  return slug ? getItem(db, slug) || { slug, nameKo: slug } : null;
}

/** Bag entries a Pokémon can hold. */
function holdableBagItems(db, regionState) {
  return Object.entries(regionState?.bag || {})
    .filter(([, cnt]) => Number(cnt) > 0)
    .map(([slug, cnt]) => ({ slug, cnt: Number(cnt), item: getItem(db, slug) }))
    .filter((e) => e.item && (e.item.pocket === 'held' || e.item.pocket === 'berries'));
}

// ---------------------------------------------------------------------------
// 1. Region Hub
// ---------------------------------------------------------------------------

export function renderRegionHub(regions, saveState, {
  onSelectRegion,
  onClose,
  allowClose = true,
  currentRegionId = null,
  onResetRegion,
  onResetAll,
} = {}) {
  const list = Array.isArray(regions) ? regions : (regions?.regions || []);
  const grid = el('div', { className: 'pk-region-grid' });

  for (const r of list) {
    const rState = saveState?.regions?.[r.id] || (saveState?.regionId === r.id ? saveState : null);
    const playable = Boolean(r.playable);
    const badgeCount = playable ? getBadgeCount(rState) : 0;
    const dexCaught = playable ? getDexSets(rState).caught.size : 0;
    const started = Boolean(rState && (getParty(rState).length > 0 || rState.started || rState.currentStageId));
    const cleared = Boolean(rState?.championCleared);

    const card = el('div', {
      className: `pk-region-card ${playable ? 'is-active' : 'is-locked'}`,
    }, [
      el('div', { className: 'pk-row-between' }, [
        el('div', { className: 'pk-row', style: { gap: '6px' } }, [
          !playable ? el('span', { className: 'pk-muted', style: { display: 'inline-flex' } }, iconLock(14)) : null,
          el('strong', { text: r.nameKo || r.id, style: { fontSize: '15px' } }),
        ]),
        el('span', {
          className: `pk-pill ${cleared ? 'pk-pill-good' : ''}`,
          text: playable ? (cleared ? '챔피언 클리어!' : `${r.gen}세대`) : '준비중',
        }),
      ]),
      el('div', { className: 'pk-xs pk-muted', text: r.subtitle || '' }),
      playable
        ? el('div', { className: 'pk-region-stats' }, [
            el('span', null, ['배지 ', el('strong', { text: `${badgeCount}/${r.totalBadges || 8}` })]),
            el('span', null, ['도감 ', el('strong', { text: `${dexCaught}/210` })]),
          ])
        : el('div', { className: 'pk-xs pk-muted', text: `${r.gen}세대 지방 · 업데이트 예정` }),
      el('button', {
        type: 'button',
        className: `pk-btn pk-btn-sm ${playable ? 'pk-btn-primary' : ''}`,
        style: { marginTop: 'auto', width: '100%' },
        disabled: !playable,
        text: playable ? (started ? '모험 계속하기' : '신오 모험 시작') : '준비중',
        onClick: playable ? () => onSelectRegion?.(r.id) : undefined,
      }),
    ]);
    grid.appendChild(card);
  }

  const note = el('div', {
    className: 'pk-note',
    text: '지방을 클리어한 뒤 다른 지방으로 떠나면 처음부터 다시 키우며, 해당 지방 챔피언을 꺾으면 이전 지방 포켓몬을 꺼내 쓸 수 있습니다.',
  });

  const { backdrop } = createModal({
    name: 'region-hub',
    title: '지방 선택',
    subtitle: '포켓몬 모험 허브',
    size: 'pk-modal-lg',
    allowClose,
    onClose,
    bodyChildren: [note, grid],
    footChildren: [buildResetZone(list, saveState, { currentRegionId, onResetRegion, onResetAll })],
  });
  return backdrop;
}

/** Hub footer: reset this region / reset everything, each behind a two-step confirmation. */
function buildResetZone(list, saveState, { currentRegionId, onResetRegion, onResetAll } = {}) {
  const zone = el('div', { className: 'pk-reset-zone' });
  const regionId = currentRegionId && saveState?.regions?.[currentRegionId] ? currentRegionId : null;
  const regionName = regionId
    ? ((list.find((r) => r.id === regionId) || {}).nameKo || regionNameKo(regionId))
    : '';
  let busy = false;

  const btn = (text, kind, onClick, cls = '') => el('button', {
    type: 'button',
    className: `pk-btn pk-btn-sm ${cls}`.trim(),
    dataset: { pkReset: kind },
    text,
    onClick,
  });

  function show(step, target) {
    if (step === 0) {
      zone.replaceChildren(
        el('span', { className: 'pk-xs pk-muted pk-reset-text', text: '초기화는 게임 진행만 지워요. 카드 학습 기록과 학습 포인트는 그대로예요.' }),
        el('div', { className: 'pk-reset-actions' }, [
          el('button', {
            type: 'button',
            className: 'pk-btn pk-btn-sm',
            dataset: { pkReset: 'region' },
            disabled: !regionId || typeof onResetRegion !== 'function',
            text: '현재 지방 초기화',
            onClick: () => show(1, 'region'),
          }),
          el('button', {
            type: 'button',
            className: 'pk-btn pk-btn-sm',
            dataset: { pkReset: 'all' },
            disabled: typeof onResetAll !== 'function',
            text: '전체 초기화',
            onClick: () => show(1, 'all'),
          }),
        ]),
      );
      return;
    }
    const what = target === 'region'
      ? `${regionName}의 포켓몬·배지·도구·스토리 진행`
      : '모든 지방의 진행과 전국 PC의 포켓몬';
    if (step === 1) {
      zone.replaceChildren(
        el('span', { className: 'pk-xs pk-reset-text', text: `${what}을 처음 상태로 되돌릴까요?` }),
        el('div', { className: 'pk-reset-actions' }, [
          btn('취소', 'cancel', () => show(0)),
          btn('계속', 'next', () => show(2, target)),
        ]),
      );
      return;
    }
    // Step 2 swaps the button order, so a double click on "계속" lands on "취소", never on the reset.
    zone.replaceChildren(
      el('span', { className: 'pk-xs pk-reset-text pk-reset-warn', text: `정말 초기화할까요? ${target === 'region' ? regionName : '전체'} 초기화는 되돌릴 수 없어요.` }),
      el('div', { className: 'pk-reset-actions' }, [
        btn('초기화하기', 'confirm', () => {
          if (busy) return;
          busy = true;
          if (target === 'region') onResetRegion?.(regionId);
          else onResetAll?.();
        }, 'pk-btn-danger'),
        btn('취소', 'cancel', () => show(0)),
      ]),
    );
  }

  show(0);
  return zone;
}

// ---------------------------------------------------------------------------
// 2. Starter Picker
// ---------------------------------------------------------------------------

export function renderStarterPicker(db, { onPick, onClose } = {}) {
  const starterIds = db?.pokedex?.starters || ['387', '390', '393'];
  let gender = 'male';
  let customName = false;
  let playerName = '광휘';
  let selectedKey = starterIds[0];

  const nameInput = el('input', {
    type: 'text',
    className: 'pk-input',
    maxlength: 12,
    value: playerName,
    placeholder: '주인공 이름 (최대 12자)',
    'aria-label': '주인공 이름',
    onInput: (e) => {
      playerName = e.target.value;
      customName = true;
    },
  });

  const maleBtn = el('button', {
    type: 'button',
    className: 'pk-gender-btn is-selected',
    onClick: () => setGender('male'),
  }, [
    trainerImg('male_front', '광휘', 64),
    el('div', { className: 'pk-stack', style: { gap: '2px' } }, [
      el('strong', { text: '남자 주인공 (광휘)' }),
      el('span', { className: 'pk-xs pk-muted', text: '신오지방 트레이너' }),
    ]),
  ]);

  const femaleBtn = el('button', {
    type: 'button',
    className: 'pk-gender-btn',
    onClick: () => setGender('female'),
  }, [
    trainerImg('female_front', '빛나', 64),
    el('div', { className: 'pk-stack', style: { gap: '2px' } }, [
      el('strong', { text: '여자 주인공 (빛나)' }),
      el('span', { className: 'pk-xs pk-muted', text: '신오지방 트레이너' }),
    ]),
  ]);

  function setGender(next) {
    gender = next;
    maleBtn.classList.toggle('is-selected', gender === 'male');
    femaleBtn.classList.toggle('is-selected', gender === 'female');
    if (!customName || playerName.trim() === '' || playerName === '광휘' || playerName === '빛나') {
      playerName = gender === 'female' ? '빛나' : '광휘';
      nameInput.value = playerName;
      customName = false;
    }
  }

  const starterCards = new Map();
  const starterGrid = el('div', { className: 'pk-starter-grid' });

  for (const key of starterIds) {
    const sp = getSpecies(db, key);
    if (!sp) continue;
    const bs = sp.baseStats || {};
    const statRows = STAT_META.map(([statKey, label]) => {
      const val = Number(bs[statKey] || 0);
      return el('div', { className: 'pk-mini-stat-row' }, [
        el('span', { className: 'pk-muted', text: label }),
        el('div', { className: 'pk-bar-track', style: { height: '5px' } }, [
          el('div', {
            className: 'pk-bar-fill',
            style: {
              width: `${Math.min(100, Math.round((val / 100) * 100))}%`,
              backgroundColor: TYPE_COLORS[sp.types?.[0]] || 'var(--brand)',
            },
          }),
        ]),
        el('span', { text: String(val), style: { textAlign: 'right' } }),
      ]);
    });

    const card = el('button', {
      type: 'button',
      className: `pk-starter-card ${key === selectedKey ? 'is-selected' : ''}`,
      onClick: () => {
        selectedKey = key;
        for (const [k, node] of starterCards) node.classList.toggle('is-selected', k === selectedKey);
      },
    }, [
      makeImg(sp.sprites?.front || `pokemon/front/${key}.png`, sp.nameKo, { size: 88, pixel: true }),
      el('strong', { text: sp.nameKo, style: { fontSize: '15px' } }),
      el('div', { className: 'pk-row', style: { justifyContent: 'center', gap: '4px' } }, (sp.types || []).map((t) => typePill(db, t))),
      el('div', { className: 'pk-xs pk-muted', text: STARTER_FLAVOR[key] || '' }),
      el('div', { className: 'pk-mini-stats' }, statRows),
    ]);
    starterCards.set(key, card);
    starterGrid.appendChild(card);
  }

  const confirmBtn = el('button', {
    type: 'button',
    className: 'pk-btn pk-btn-primary',
    text: '이 파트너와 모험 시작!',
    onClick: () => {
      const cleanName = (playerName || '').trim().slice(0, 12) || (gender === 'female' ? '빛나' : '광휘');
      onPick?.({ starterKey: selectedKey, gender, playerName: cleanName });
    },
  });

  const { backdrop } = createModal({
    name: 'starter-picker',
    title: '마박사의 가방 · 파트너 선택',
    subtitle: '신오지방 시작',
    size: 'pk-modal-lg',
    allowClose: Boolean(onClose),
    onClose,
    bodyChildren: [
      el('div', { className: 'pk-card-sub pk-stack', style: { gap: '8px' } }, [
        el('div', { className: 'pk-row', style: { gap: '10px' } }, [
          trainerImg('rowan', '마박사', 52),
          el('div', { className: 'pk-stack', style: { gap: '2px', flex: '1', minWidth: '0' } }, [
            el('strong', { text: '모험을 떠날 준비를 하자꾸나!' }),
            el('span', { className: 'pk-xs pk-muted', text: '주인공 모습과 이름을 정하고, 첫 번째 파트너 포켓몬을 골라 보세요.' }),
          ]),
        ]),
        el('div', { className: 'pk-gender-row' }, [maleBtn, femaleBtn]),
        el('label', { className: 'pk-stack', style: { gap: '4px' } }, [
          el('span', { className: 'pk-xs pk-muted', text: '주인공 이름' }),
          nameInput,
        ]),
      ]),
      starterGrid,
    ],
    footChildren: [confirmBtn],
  });
  return backdrop;
}

// ---------------------------------------------------------------------------
// 3. Town Map (Fly)
// ---------------------------------------------------------------------------

export function renderTownMap(db, regionState, { onFly, onClose } = {}) {
  const rules = getRules(db);
  const flyHm = (rules.hms || []).find((h) => h.id === 'fly');
  const flyUnlocked = flyHm ? isHmUnlocked(regionState, flyHm) : Boolean(regionState?.flyUnlocked);
  const visited = toSet(regionState?.visitedFlyIds || regionState?.visitedLocations || regionState?.visitedTowns || regionState?.unlockedFly);
  let currentId = String(regionState?.currentLocation || regionState?.currentFlyId || regionState?.flyId || '');
  if (!currentId) {
    // Standing in a town hub counts as "here"; routes, gyms and dungeons stay flyable-to-town.
    const stage = (db?.story?.stages || []).find((s) => s.id === regionState?.currentStageId);
    if (stage?.type === 'town') currentId = String(stage.flyId || stage.unlockFly || '');
  }
  if (currentId) visited.add(currentId);

  const view = createTownMapView({ visited, currentId, flyUnlocked, onFly });

  const { backdrop } = createModal({
    name: 'town-map',
    title: '타운맵 · 공중날기',
    subtitle: flyUnlocked ? 'HM02 해금됨' : 'HM02 잠김',
    size: 'pk-modal-md',
    onClose,
    bodyChildren: [
      el('div', { className: 'pk-row-between' }, [
        el('span', {
          className: `pk-pill ${flyUnlocked ? 'pk-pill-good' : ''}`,
          text: flyUnlocked ? '방문한 곳을 누르면 바로 날아가요' : '장막시티 관장 자두 격파 후 해금',
        }),
        el('div', { className: 'pk-tmap-legend pk-xs pk-muted' }, [
          el('span', { className: 'pk-tmap-swatch is-red', 'aria-hidden': 'true' }),
          el('span', { className: 'pk-tmap-swatch is-blue', 'aria-hidden': 'true' }),
          el('span', { text: '방문' }),
          el('span', { className: 'pk-tmap-swatch is-locked', 'aria-hidden': 'true' }),
          el('span', { text: '미방문' }),
        ]),
      ]),
      view,
    ],
  });
  return backdrop;
}

// ---------------------------------------------------------------------------
// 4. Bag (7 pockets + HM no-slot tab)
// ---------------------------------------------------------------------------

const BAG_TABS = [
  ['all', '전체'],
  ['medicine', '회복'],
  ['balls', '볼'],
  ['battle', '배틀·스프레이'],
  ['held', '지닌물건·진화'],
  ['berries', '열매'],
  ['hms', '비전스킬(HM)'],
];

/** Dev-mode TM pocket: every move in `db.moves`, searchable, unlimited (×999). */
function buildTmPocket(db, regionState, onTeachMove, tmState = {}, onPeek) {
  const allMoves = Object.values(db?.moves || {})
    .filter((m) => m && m.slug)
    .sort((a, b) => String(a.nameKo || a.slug).localeCompare(String(b.nameKo || b.slug), 'ko'));
  const types = [...new Set(allMoves.map((m) => m.type).filter(Boolean))];
  // `tmState` lives in the caller so search/filters survive the modal being rebuilt after teaching.
  let query = String(tmState.query || '').trim().toLowerCase();
  let typeFilter = tmState.type || '';
  let catFilter = tmState.cat || '';
  let pickingMove = null;

  const countEl = el('span', { className: 'pk-xs pk-muted' });
  const listEl = el('div', { className: 'pk-item-list', dataset: { pkTmList: '1' } });

  const searchInput = el('input', {
    type: 'search',
    className: 'pk-input',
    placeholder: '기술 이름 검색 (한글·영문)',
    'aria-label': '기술머신 검색',
    dataset: { pkTmSearch: '1' },
    onInput: (e) => {
      tmState.query = String(e.target.value || '');
      query = tmState.query.trim().toLowerCase();
      pickingMove = null;
      renderList();
    },
  });
  const typeSelect = el('select', {
    className: 'pk-input pk-dev-select',
    'aria-label': '타입 필터',
    onChange: (e) => {
      typeFilter = e.target.value;
      tmState.type = typeFilter;
      pickingMove = null;
      renderList();
    },
  }, [
    el('option', { value: '', text: '모든 타입' }),
    ...types.map((t) => el('option', { value: t, text: getTypeKo(db, t) })),
  ]);
  const catSelect = el('select', {
    className: 'pk-input pk-dev-select',
    'aria-label': '분류 필터',
    onChange: (e) => {
      catFilter = e.target.value;
      tmState.cat = catFilter;
      pickingMove = null;
      renderList();
    },
  }, [
    el('option', { value: '', text: '모든 분류' }),
    ...Object.entries(CATEGORY_KO).map(([k, v]) => el('option', { value: k, text: v })),
  ]);

  function matches(m) {
    if (typeFilter && m.type !== typeFilter) return false;
    if (catFilter && m.category !== catFilter) return false;
    if (!query) return true;
    return String(m.nameKo || '').toLowerCase().includes(query)
      || String(m.nameEn || '').toLowerCase().includes(query)
      || String(m.slug).includes(query);
  }

  function renderList() {
    const party = getParty(regionState);
    const shown = allMoves.filter(matches);
    countEl.textContent = `${shown.length} / ${allMoves.length}종 · 써도 줄지 않아요`;
    listEl.replaceChildren();
    if (!shown.length) {
      listEl.appendChild(el('div', { className: 'pk-empty', text: '조건에 맞는 기술이 없습니다.' }));
      return;
    }
    for (const m of shown) {
      const isOpen = pickingMove === m.slug;
      const wrap = el('div', { className: 'pk-stack', style: { gap: '6px' } });
      wrap.appendChild(el('div', {
        className: 'pk-item-row pk-bagx-row',
        dataset: { pkTm: m.slug },
        onMouseEnter: () => onPeek?.(m),
        onClick: () => onPeek?.(m),
      }, [
        m.type ? typePill(db, m.type) : null,
        el('div', { className: 'pk-item-info' }, [
          el('div', { className: 'pk-row', style: { gap: '6px' } }, [
            el('strong', { text: m.nameKo || m.slug }),
            el('span', { className: 'pk-pill', text: '×999' }),
          ]),
          el('span', {
            className: 'pk-xs pk-muted',
            text: `${CATEGORY_KO[m.category] || '-'} · 위력 ${m.power || '-'} · 명중 ${m.accuracy ?? '-'} · PP ${m.pp ?? '-'}`,
          }),
        ]),
        el('div', { className: 'pk-item-actions' }, [
          el('button', {
            type: 'button',
            className: `pk-btn pk-btn-sm ${isOpen ? '' : 'pk-btn-primary'}`,
            text: isOpen ? '취소' : '가르치기',
            onClick: () => {
              pickingMove = isOpen ? null : m.slug;
              renderList();
            },
          }),
        ]),
      ]));
      if (isOpen) {
        const grid = el('div', { className: 'pk-target-grid', style: { paddingLeft: '8px' } });
        if (!party.length) {
          grid.appendChild(el('div', { className: 'pk-empty', text: '파티에 포켓몬이 없습니다.' }));
        }
        party.forEach((mon, idx) => {
          const knows = (mon.moves || []).some((mv) => (mv?.slug || mv) === m.slug);
          grid.appendChild(el('button', {
            type: 'button',
            className: 'pk-target-card',
            disabled: knows,
            onClick: () => onTeachMove?.(m.slug, idx),
          }, [
            monSprite(db, mon, 'box', 36),
            el('div', { className: 'pk-stack', style: { gap: '2px', flex: '1', minWidth: '0' } }, [
              el('div', { className: 'pk-row-between', style: { gap: '4px' } }, [
                el('strong', { style: { fontSize: '12px' } }, [monName(db, mon), shinyStar(mon)]),
                el('span', { className: 'pk-xs pk-muted', text: `Lv.${mon.level || 1}` }),
              ]),
              el('span', {
                className: 'pk-xs',
                style: { color: knows ? 'var(--muted)' : 'var(--good)' },
                text: knows ? '이미 배운 기술' : ((mon.moves || []).length < 4 ? '바로 배우기' : '기술 교체'),
              }),
            ]),
          ]));
        });
        wrap.appendChild(grid);
      }
      listEl.appendChild(wrap);
    }
  }

  searchInput.value = tmState.query || '';
  typeSelect.value = typeFilter;
  catSelect.value = catFilter;
  renderList();
  return el('div', { className: 'pk-stack', style: { gap: '8px' } }, [
    el('div', { className: 'pk-dev-filter' }, [searchInput, typeSelect, catSelect]),
    countEl,
    listEl,
  ]);
}

// bag_sprite_<gender>.png is a 64x512 sheet: 8 frames, one per open pocket.

// Session-only: the pocket that was open last.
let bagLastTab = 'all';

export function renderBag(db, regionState, { onUseItem, onClose, devMode = false, onTeachMove, initialTab, tmState } = {}) {
  const tabs = devMode ? [...BAG_TABS, ['tms', '기술머신']] : BAG_TABS;
  const hasTab = (want) => tabs.some(([id]) => id === want);
  let activeTab = hasTab(initialTab) ? initialTab : hasTab(bagLastTab) ? bagLastTab : 'all';
  bagLastTab = activeTab;
  let pickingSlug = null;
  let tmPocket = null;
  let peekKey = null;

  const tabsEl = el('div', { className: 'pk-tabs pk-bagx-tabs' });
  const contentEl = el('div', { className: 'pk-bagx-list' });
  const detailEl = el('div', { className: 'pk-bagx-detail' });

  function showDetail(d) {
    detailEl.replaceChildren();
    if (!d) {
      detailEl.appendChild(el('span', { className: 'pk-bagx-detail-text pk-muted', text: '도구를 고르면 여기에 설명이 표시됩니다.' }));
      return;
    }
    detailEl.appendChild(el('div', { className: 'pk-bagx-detail-icon' }, [d.icon || iconBagPlaceholder(22)]));
    detailEl.appendChild(el('div', { className: 'pk-bagx-detail-body' }, [
      el('div', { className: 'pk-row', style: { gap: '6px' } }, [
        el('strong', { text: d.title }),
        ...(d.pills || []).map((p) => el('span', { className: 'pk-pill', text: p })),
      ]),
      el('span', { className: 'pk-bagx-detail-text', text: d.text || '설명이 없는 도구입니다.' }),
    ]));
  }

  function markPeek() {
    for (const row of contentEl.querySelectorAll('[data-pk-bag-peek]')) {
      row.classList.toggle('is-peek', row.dataset.pkBagPeek === peekKey);
    }
  }

  function itemDetail(item, count) {
    const pills = [`×${count}`];
    if (item.category) pills.push(item.category);
    if (Number(item.sellPrice) > 0) pills.push(`팔 때 ${formatMoney(item.sellPrice)}`);
    return { icon: itemImg(item, 40), title: item.nameKo || item.slug, pills, text: item.effectKo || '' };
  }

  function matchesTab(item) {
    if (activeTab === 'all') return true;
    if (activeTab === 'held') return item.pocket === 'held' || isEvolutionItem(db, item.slug);
    return item.pocket === activeTab;
  }

  function renderTabs() {
    tabsEl.replaceChildren();
    for (const [id, label] of tabs) {
      tabsEl.appendChild(el('button', {
        type: 'button',
        className: `pk-tab ${activeTab === id ? 'is-active' : ''}`,
        dataset: { pkBagTab: id },
        text: label,
        onClick: () => {
          if (activeTab === id) return;
          activeTab = id;
          bagLastTab = id;
          pickingSlug = null;
          peekKey = null;
          renderTabs();
          renderContent();
        },
      }));
    }
  }

  function renderContent() {
    contentEl.replaceChildren();
    if (activeTab === 'tms') {
      // Built once so the search box keeps focus and its text while the list filters.
      if (!tmPocket) {
        tmPocket = buildTmPocket(db, regionState, onTeachMove, tmState || {}, (m) => {
          showDetail({
            icon: m.type ? typePill(db, m.type) : null,
            title: m.nameKo || m.slug,
            pills: [CATEGORY_KO[m.category] || '-', `위력 ${m.power || '-'}`, `명중 ${m.accuracy ?? '-'}`, `PP ${m.pp ?? '-'}`],
            text: m.descKo || '',
          });
        });
      }
      contentEl.appendChild(tmPocket);
      showDetail({ title: '기술머신', pills: ['DEV · ×999'], text: '기술을 고른 뒤 파티 포켓몬에게 가르칩니다. 써도 줄지 않아요.' });
      return;
    }
    if (activeTab === 'hms') {
      const hms = getRules(db).hms || [];
      const list = el('div', { className: 'pk-item-list' });
      const hmDetail = (hm) => ({
        title: `${hm.code} ${hm.nameKo}`,
        pills: [isHmUnlocked(regionState, hm) ? '해금됨' : `배지 ${hm.unlockBadge} 필요`],
        text: hm.fieldEffectKo || '',
      });
      for (const hm of hms) {
        const unlocked = isHmUnlocked(regionState, hm);
        const key = `hm:${hm.id}`;
        const peek = () => {
          peekKey = key;
          markPeek();
          showDetail(hmDetail(hm));
        };
        list.appendChild(el('div', {
          className: 'pk-item-row pk-bagx-row',
          dataset: { pkBagPeek: key },
          onMouseEnter: peek,
          onClick: peek,
        }, [
          el('div', {
            className: 'pk-pill',
            style: { minWidth: '52px', justifyContent: 'center' },
            text: hm.code,
          }),
          el('div', { className: 'pk-item-info' }, [
            el('strong', { text: hm.nameKo, style: { fontSize: '14px' } }),
            el('span', { className: 'pk-xs pk-muted', text: hm.fieldEffectKo }),
          ]),
          el('span', {
            className: `pk-pill ${unlocked ? 'pk-pill-good' : ''}`,
            text: unlocked ? '해금됨' : `배지 ${hm.unlockBadge} 필요`,
          }),
        ]));
      }
      contentEl.appendChild(list);
      showDetail({
        title: '비전스킬',
        pills: ['9세대 방식'],
        text: '기술 슬롯을 차지하지 않고, 배지·스토리 진행에 따라 필드 비전스킬이 자동으로 해금됩니다.',
      });
      markPeek();
      return;
    }

    const bag = regionState?.bag || {};
    const entries = Object.entries(bag)
      .filter(([, count]) => Number(count) > 0)
      .map(([slug, count]) => ({ slug, count: Number(count), item: getItem(db, slug) }))
      .filter((e) => e.item && matchesTab(e.item));

    if (!entries.length) {
      contentEl.appendChild(el('div', { className: 'pk-empty', text: '이 주머니에 보관 중인 도구가 없습니다.' }));
      showDetail(null);
      return;
    }

    const party = getParty(regionState);
    const list = el('div', { className: 'pk-item-list' });
    if (!entries.some((e) => `item:${e.slug}` === peekKey)) peekKey = `item:${entries[0].slug}`;

    for (const { slug, count, item } of entries) {
      const usable = isUsableItem(db, item);
      const targeted = isTargetedItem(db, item);
      const isOpen = pickingSlug === slug;
      const key = `item:${slug}`;
      const peek = () => {
        if (peekKey !== key) {
          peekKey = key;
          markPeek();
        }
        showDetail(itemDetail(item, count));
      };
      if (peekKey === key) showDetail(itemDetail(item, count));

      const wrap = el('div', { className: 'pk-stack', style: { gap: '6px' } });
      wrap.appendChild(el('div', {
        className: 'pk-item-row pk-bagx-row',
        dataset: { pkBagPeek: key },
        onMouseEnter: peek,
        onClick: peek,
      }, [
        itemImg(item, 30),
        el('div', { className: 'pk-item-info' }, [
          el('strong', { className: 'pk-bagx-name', text: item.nameKo || slug }),
          el('span', { className: 'pk-xs pk-muted pk-bagx-cat', text: item.category || '' }),
        ]),
        el('span', { className: 'pk-bagx-count', text: `×${count}` }),
        el('div', { className: 'pk-item-actions' }, [
          usable && typeof onUseItem === 'function'
            ? el('button', {
                type: 'button',
                className: `pk-btn pk-btn-sm ${isOpen ? '' : 'pk-btn-primary'}`,
                text: isOpen ? '취소' : '사용',
                onClick: () => {
                  if (targeted) {
                    pickingSlug = isOpen ? null : slug;
                    peekKey = key;
                    renderContent();
                  } else {
                    onUseItem(slug, null, null);
                  }
                },
              })
            : el('span', {
                className: 'pk-pill',
                text: item.pocket === 'balls' ? '배틀용' : item.pocket === 'held' ? '지닌 도구' : item.pocket === 'key' ? '중요한 물건' : '보관',
              }),
        ]),
      ]));

      if (isOpen && targeted) {
        const targetGrid = el('div', { className: 'pk-target-grid', style: { paddingLeft: '8px' } });
        if (!party.length) {
          targetGrid.appendChild(el('div', { className: 'pk-empty', text: '파티에 포켓몬이 없습니다.' }));
        } else {
          party.forEach((mon, idx) => {
            const hint = getTargetHint(db, mon, item);
            const { cur, max, pct } = monHp(mon);
            targetGrid.appendChild(el('button', {
              type: 'button',
              className: 'pk-target-card',
              disabled: !hint.ok,
              onClick: () => onUseItem?.(slug, idx, mon),
            }, [
              monSprite(db, mon, 'box', 36),
              el('div', { className: 'pk-stack', style: { gap: '2px', flex: '1', minWidth: '0' } }, [
                el('div', { className: 'pk-row-between', style: { gap: '4px' } }, [
                  el('strong', { style: { fontSize: '12px' } }, [monName(db, mon), shinyStar(mon)]),
                  el('span', { className: 'pk-xs pk-muted', text: `Lv.${mon.level || 1}` }),
                ]),
                el('div', { className: 'pk-hp-track', style: { height: '5px' } }, [
                  el('div', { className: `pk-hp-fill ${hpFillClass(pct)}`, style: { width: `${pct}%` } }),
                ]),
                el('div', { className: 'pk-row-between pk-xs' }, [
                  el('span', { className: 'pk-muted', text: `${cur}/${max}` }),
                  el('span', { style: { color: hint.ok ? 'var(--good)' : 'var(--muted)' }, text: hint.label }),
                ]),
              ]),
            ]));
          });
        }
        wrap.appendChild(targetGrid);
      }
      list.appendChild(wrap);
    }
    contentEl.appendChild(list);
    markPeek();
  }

  renderTabs();
  renderContent();

  const { backdrop } = createModal({
    name: 'bag',
    title: '가방',
    subtitle: devMode ? 'DEV · 모든 도구 ×999 무한' : '9세대 효과 반영',
    size: 'pk-modal-lg',
    onClose,
    bodyChildren: [
      el('div', { className: 'pk-bagx' }, [
        tabsEl,
        el('div', { className: 'pk-bagx-main' }, [contentEl]),
      ]),
      detailEl,
    ],
  });
  return backdrop;
}

// ---------------------------------------------------------------------------
// 5. Party + 4-Tab Summary
// ---------------------------------------------------------------------------

const SUMMARY_TABS = [
  ['info', '정보'],
  ['stats', '능력치'],
  ['moves', '기술'],
  ['item', '도구·진화'],
];

export function renderParty(db, regionState, { onSelectLead, onReorder, onReorderMoves, onDepositPC, onGiveItem, onTakeItem, onClose } = {}) {
  const party = getParty(regionState);
  let summaryTab = 'info';

  // Rebuilt after each reorder: decode synchronously so the cached sprites never blink.
  const partyIcon = (mon) => {
    const node = monSprite(db, mon, 'box', 44);
    if (node instanceof HTMLImageElement) node.decoding = 'sync';
    return node;
  };

  const container = el('div', { className: 'pk-stack', style: { gap: '12px' } });

  function renderSummary(idx) {
    const mon = party[idx];
    if (!mon) {
      renderList();
      return;
    }
    const sp = getSpecies(db, monKey(mon));
    const heldSlug = mon.heldItem || mon.item || null;
    const heldItem = getItem(db, heldSlug);
    const abilitySlug = mon.ability || sp?.abilities?.[0] || null;
    const ability = getAbility(db, abilitySlug);

    const tabs = el('div', { className: 'pk-tabs' }, SUMMARY_TABS.map(([id, label]) =>
      el('button', {
        type: 'button',
        className: `pk-tab ${summaryTab === id ? 'is-active' : ''}`,
        text: label,
        onClick: () => {
          summaryTab = id;
          renderSummary(idx);
        },
      }),
    ));

    const hero = el('div', { className: 'pk-summary-hero' }, [
      el('div', {
        className: 'pk-ptx-stage pk-px',
        style: { backgroundImage: `url("${assetUrl('ui/pc/pc_box_main_frame.png')}")` },
      }, [
        monSprite(db, mon, 'front', 96),
        mon.shiny === true
          ? el('span', {
              className: 'pk-ptx-shiny pk-px',
              'aria-hidden': 'true',
              style: { backgroundImage: `url("${assetUrl('ui/summary/shiny_and_pokerus_cured_icon.png')}")` },
            })
          : null,
      ]),
      el('div', { className: 'pk-row', style: { justifyContent: 'center', gap: '6px' } }, [
        el('span', {
          className: `pk-ball-mark pk-px ${monHp(mon).cur <= 0 ? 'is-off' : ''}`,
          'aria-hidden': 'true',
          style: { backgroundImage: `url("${assetUrl('ui/party/member_ball.png')}")` },
        }),
        el('strong', { style: { fontSize: '16px' } }, [monName(db, mon), shinyStar(mon)]),
        genderBadge(mon.gender),
      ]),
      el('div', { className: 'pk-row', style: { justifyContent: 'center', gap: '6px' } }, [
        el('span', { className: 'pk-pill', text: `Lv.${mon.level || 1}` }),
        el('span', { className: 'pk-xs pk-muted', text: sp?.sinnohNo ? `신오 No.${String(sp.sinnohNo).padStart(3, '0')}` : `전국 No.${sp?.dexId || monKey(mon)}` }),
        statusPill(mon.status),
      ]),
      el('div', { className: 'pk-row', style: { justifyContent: 'center', gap: '4px' } }, (sp?.types || []).map((t) => typePill(db, t))),
      hpBar(mon),
    ]);

    const panel = el('div', { className: 'pk-card pk-stack', style: { gap: '10px', minWidth: '0' } });

    if (summaryTab === 'info') {
      const happy = Math.max(0, Math.min(255, Number(mon.happiness ?? sp?.baseHappiness ?? 70)));
      const rows = [
        ['성격', formatNature(db, mon.nature)],
        ['특성', ability ? ability.nameKo : (abilitySlug || '-')],
        ['특성 효과', ability?.descKo || '-'],
        ['출신 지방', regionNameKo(mon.originRegion || regionState?.regionId || 'sinnoh')],
        ['만난 곳', mon.metLocation ? `${mon.metLocation}${mon.metLevel ? ` (Lv.${mon.metLevel})` : ''}` : `신오지방${mon.metLevel ? ` (Lv.${mon.metLevel})` : ''}`],
        ['친밀도', `${happy} / 255`],
      ];
      for (const [k, v] of rows) {
        panel.appendChild(el('div', { className: 'pk-row-between', style: { gap: '10px', alignItems: 'flex-start', borderBottom: '1px solid var(--line)', paddingBottom: '6px' } }, [
          el('span', { className: 'pk-xs pk-muted', style: { flex: 'none', minWidth: '64px' }, text: k }),
          el('span', { className: 'pk-small', style: { textAlign: 'right', wordBreak: 'keep-all' }, text: v }),
        ]));
      }
    } else if (summaryTab === 'stats') {
      panel.appendChild(ivEvTable(db, mon));
      const exp = calcExpProgress(db, mon);
      panel.appendChild(el('div', { className: 'pk-card-sub pk-stack', style: { gap: '4px', marginTop: '4px' } }, [
        el('div', { className: 'pk-row-between pk-xs' }, [
          el('strong', { text: '경험치' }),
          el('span', { className: 'pk-muted', text: exp.isMax ? 'MAX Lv.100' : `다음 레벨까지 ${Math.max(0, exp.need - exp.cur).toLocaleString('ko-KR')}` }),
        ]),
        el('div', { className: 'pk-bar-track' }, [
          el('div', { className: 'pk-bar-fill pk-exp-fill', style: { width: `${exp.pct}%` } }),
        ]),
      ]));
    } else if (summaryTab === 'moves') {
      const canDrag = typeof onReorderMoves === 'function';
      if ((mon.moves || []).length > 1 && canDrag) {
        panel.appendChild(el('span', { className: 'pk-xs pk-muted', text: '⋮⋮ 손잡이를 끌어 기술 순서를 바꿀 수 있어요. 배틀 기술 버튼 순서도 함께 바뀝니다.' }));
      }
      panel.appendChild(moveList(db, mon, { canDrag, variant: 'detail' }));
    } else {
      // 도구 · 진화
      panel.appendChild(el('div', { className: 'pk-card-sub pk-row-between' }, [
        el('div', { className: 'pk-row', style: { gap: '8px', minWidth: '0' } }, [
          heldItem ? itemImg(heldItem, 30) : iconBagPlaceholder(22),
          el('div', { className: 'pk-stack', style: { gap: '1px' } }, [
            el('strong', { text: heldItem ? heldItem.nameKo : '지닌 도구 없음', style: { fontSize: '13px' } }),
            el('span', { className: 'pk-xs pk-muted', text: heldItem?.effectKo || '가방의 지닌 도구·열매를 맡길 수 있습니다.' }),
          ]),
        ]),
        heldItem && typeof onTakeItem === 'function'
          ? el('button', {
              type: 'button',
              className: 'pk-btn pk-btn-sm',
              text: '해제',
              onClick: () => onTakeItem(idx),
            })
          : null,
      ]));

      const bag = regionState?.bag || {};
      const giveable = Object.entries(bag)
        .filter(([, cnt]) => Number(cnt) > 0)
        .map(([slug, cnt]) => ({ slug, cnt: Number(cnt), item: getItem(db, slug) }))
        .filter((e) => e.item && (e.item.pocket === 'held' || e.item.pocket === 'berries'));

      if (giveable.length && typeof onGiveItem === 'function') {
        panel.appendChild(el('span', { className: 'pk-xs pk-muted', text: '도구 지니게 하기' }));
        const chips = el('div', { className: 'pk-row', style: { gap: '6px' } });
        for (const { slug, cnt, item } of giveable.slice(0, 12)) {
          chips.appendChild(el('button', {
            type: 'button',
            className: 'pk-btn pk-btn-sm',
            onClick: () => onGiveItem(idx, slug),
          }, [itemImg(item, 18), el('span', { text: `${item.nameKo} ×${cnt}` })]));
        }
        panel.appendChild(chips);
      }

      const evos = Array.isArray(sp?.evolutions) ? sp.evolutions : [];
      panel.appendChild(el('span', { className: 'pk-xs pk-muted', text: '진화 정보' }));
      if (!evos.length) {
        panel.appendChild(el('div', { className: 'pk-xs pk-muted', text: '추가 진화가 없는 포켓몬입니다.' }));
      } else {
        for (const ev of evos) {
          const toSp = getSpecies(db, ev.toKey);
          const evItem = ev.item ? getItem(db, ev.item) : null;
          const owned = ev.item && Number(bag[ev.item] || 0) > 0;
          const cond = ev.item
            ? `도구: ${evItem?.nameKo || ev.item}${owned ? ' (보유 중)' : ''}`
            : ev.minLevel
              ? `레벨 ${ev.minLevel} 이상`
              : ev.happiness
                ? `친밀도 ${ev.happiness} 이상`
                : ev.trigger === 'trade'
                  ? '연결의끈 / 통신 진화'
                  : '특수 조건';
          panel.appendChild(el('div', { className: 'pk-item-row' }, [
            makeImg(toSp?.sprites?.box || `pokemon/box/${ev.toKey}.png`, toSp?.nameKo || '', { size: 32, pixel: true }),
            el('div', { className: 'pk-item-info' }, [
              el('strong', { text: `→ ${toSp?.nameKo || ev.toKey}`, style: { fontSize: '13px' } }),
              el('span', { className: 'pk-xs pk-muted', text: cond }),
            ]),
            owned ? el('span', { className: 'pk-pill pk-pill-good', text: '사용 가능' }) : null,
          ]));
        }
      }
    }

    container.replaceChildren(
      el('div', { className: 'pk-row-between' }, [
        el('button', {
          type: 'button',
          className: 'pk-btn pk-btn-sm',
          onClick: () => {
            renderList();
          },
        }, [iconBack(14), el('span', { text: '파티 목록으로' })]),
        tabs,
      ]),
      el('div', { className: 'pk-summary-layout' }, [hero, panel]),
    );
  }

  function renderList() {
    if (!party.length) {
      container.replaceChildren(el('div', { className: 'pk-empty', text: '파티에 포켓몬이 없습니다.' }));
      return;
    }
    const ballUrl = `url("${assetUrl('ui/party/member_ball.png')}")`;
    const canDrag = party.length > 1 && typeof onReorder === 'function';
    const grid = el('div', { className: 'pk-party-grid pk-ptx-grid' });
    for (let idx = 0; idx < 6; idx++) {
      const mon = party[idx];
      if (!mon) {
        grid.appendChild(el('div', { className: 'pk-party-card pk-ptx-card is-empty' }, [
          el('span', { className: 'pk-ball-mark pk-px is-off', 'aria-hidden': 'true', style: { backgroundImage: ballUrl } }),
          el('span', { className: 'pk-xs pk-muted', text: '빈 슬롯' }),
        ]));
        continue;
      }
      const heldSlug = mon.heldItem || mon.item || null;
      const heldItem = getItem(db, heldSlug);
      const isLead = idx === 0;
      const { cur, max, pct } = monHp(mon);
      const fainted = cur <= 0;
      grid.appendChild(el('div', {
        className: `pk-party-card pk-ptx-card ${isLead ? 'is-lead' : ''} ${fainted ? 'is-fainted' : ''} ${canDrag ? 'is-drag' : ''}`,
        dataset: { pkDropArea: 'party', pkIdx: idx, pkDrag: canDrag ? '1' : null },
      }, [
        el('div', { className: 'pk-party-top' }, [
          el('span', {
            className: `pk-ball-mark pk-px ${fainted ? 'is-off' : ''}`,
            'aria-hidden': 'true',
            style: { backgroundImage: ballUrl },
          }),
          el('div', {
            className: 'pk-ptx-sprite',
            title: canDrag ? '끌어서 순서 바꾸기' : null,
            dataset: { pkGrip: canDrag ? '1' : null },
          }, [partyIcon(mon)]),
          el('div', { className: 'pk-stack', style: { gap: '3px', flex: '1', minWidth: '0' } }, [
            el('div', { className: 'pk-row-between', style: { gap: '4px', flexWrap: 'nowrap' } }, [
              el('div', { className: 'pk-row pk-ptx-name', style: { gap: '5px', minWidth: '0', flexWrap: 'nowrap' } }, [
                el('strong', {}, [monName(db, mon), shinyStar(mon)]),
                genderBadge(mon.gender),
                isLead ? el('span', { className: 'pk-pill pk-pill-good', text: '선두' }) : null,
              ]),
              el('span', { className: 'pk-ptx-lv', text: `Lv.${mon.level || 1}` }),
            ]),
            el('div', { className: 'pk-ptx-hp' }, [
              el('span', { className: 'pk-ptx-hp-label', text: 'HP' }),
              el('div', { className: 'pk-hp-track' }, [
                el('div', { className: `pk-hp-fill ${hpFillClass(pct)}`, style: { width: `${pct}%` } }),
              ]),
              el('span', { className: 'pk-ptx-hp-num', text: `${cur} / ${max}` }),
            ]),
          ]),
        ]),
        el('div', { className: 'pk-ptx-meta' }, [
          fainted ? el('span', { className: 'pk-pill pk-pill-bad', text: '기절' }) : statusPill(mon.status),
          heldItem
            ? el('span', { className: 'pk-pill' }, [itemImg(heldItem, 14), el('span', { text: heldItem.nameKo })])
            : el('span', { className: 'pk-xs pk-muted', text: '지닌 도구 없음' }),
          markBadge(mon),
        ]),
        el('div', { className: 'pk-ptx-actions' }, [
          el('button', {
            type: 'button',
            className: 'pk-btn pk-btn-sm',
            disabled: isLead || typeof onSelectLead !== 'function',
            text: '선두로',
            onClick: () => onSelectLead?.(idx),
          }),
          el('button', {
            type: 'button',
            className: 'pk-btn pk-btn-sm pk-btn-primary',
            text: '상세보기',
            onClick: () => {
              summaryTab = 'info';
              renderSummary(idx);
            },
          }),
          el('button', {
            type: 'button',
            className: 'pk-btn pk-btn-sm',
            disabled: party.length <= 1 || typeof onDepositPC !== 'function',
            text: 'PC로 보내기',
            onClick: () => onDepositPC?.(idx),
          }),
        ]),
      ]));
    }
    container.replaceChildren(grid);
  }

  renderList();

  const { backdrop, panel: modalPanel, body: modalBody } = createModal({
    name: 'party',
    title: '포켓몬 파티',
    subtitle: `${party.length} / 6`,
    size: 'pk-modal-lg',
    onClose,
    bodyChildren: [container],
  });
  const notice = createNotice(modalPanel);
  const dnd = attachDrag(backdrop, {
    scroller: () => modalBody,
    begin(node) {
      const moveDrag = beginMoveDrag(db, node);
      if (moveDrag !== undefined) return moveDrag;
      const mon = party[Number(node.dataset.pkIdx)];
      return mon ? { data: { kind: 'mon', mon }, ghost: [fluidSprite(partyIcon(mon), 'pk-drag-sprite')] } : null;
    },
    accepts: (data, area) => (data.kind === 'move' ? acceptsMoveDrop(data, area) : area.dataset.pkDropArea === 'party'),
    drop(data, area, node) {
      const { mon } = data;
      if (data.kind === 'move') {
        const idx = party.indexOf(mon);
        if (idx < 0 || !acceptsMoveDrop(data, area)) return false;
        const res = onReorderMoves?.(idx, data.idx, Number(area.dataset.pkMove));
        if (!res?.ok) {
          notice(res?.reason || '기술 순서를 바꿀 수 없어요.', true);
          shakeNode(node);
          return false;
        }
        notice(`${monName(db, mon)}의 기술 순서를 바꿨어요.`);
        renderSummary(idx);
        return true;
      }
      if (area.dataset.pkDropArea !== 'party') return false;
      const from = party.indexOf(mon);
      const to = Number(area.dataset.pkIdx);
      if (from < 0 || from === to) return false;
      const res = onReorder(from, to);
      if (!res?.ok) {
        notice(res?.reason || '순서를 바꿀 수 없어요.', true);
        return false;
      }
      if (to === 0 || from === 0) notice(`${monName(db, party[0])}이(가) 선두가 되었어요!`);
      renderList();
      return true;
    },
  });
  backdrop.pkEscape = () => dnd.cancel();
  return backdrop;
}

// ---------------------------------------------------------------------------
// Shared: Champions-style stats (IV / EV) + move list with drag reordering
// ---------------------------------------------------------------------------

const STAT_FULL_KO = { hp: 'HP', atk: '공격', def: '방어', spa: '특수공격', spd: '특수방어', spe: '스피드' };
const STAT_ICON_PATHS = {
  hp: ['M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z'],
  atk: ['M12 3v5', 'M12 16v5', 'M3 12h5', 'M16 12h5', 'M5.6 5.6l3.2 3.2', 'M15.2 15.2l3.2 3.2', 'M18.4 5.6l-3.2 3.2', 'M8.8 15.2l-3.2 3.2'],
  def: ['M12 3l7 3v5c0 5-3.5 8.5-7 10-3.5-1.5-7-5-7-10V6l7-3z'],
  spa: ['M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18z', 'M12 8a4 4 0 1 0 0 8a4 4 0 1 0 0-8z'],
  spd: ['M12 3l7 3v5c0 5-3.5 8.5-7 10-3.5-1.5-7-5-7-10V6l7-3z', 'M12 9a3 3 0 1 0 0 6a3 3 0 1 0 0-6z'],
  spe: ['M4 6l6 6-6 6', 'M12 6l6 6-6 6'],
};

function statIcon(key, size = 14) {
  return svgEl(STAT_ICON_PATHS[key] || [], size, 'pk-stat-ico');
}

/** 'up' / 'down' / null for one stat under a nature. */
function natureMark(nature, key) {
  if (!nature || nature.boost === nature.drop) return null;
  if (nature.boost === key) return 'up';
  if (nature.drop === key) return 'down';
  return null;
}

function natureArrow(mark) {
  if (!mark) return null;
  return el('span', {
    className: `pk-nat is-${mark}`,
    title: mark === 'up' ? '성격 보정 상승' : '성격 보정 하락',
    'aria-label': mark === 'up' ? '성격 상승' : '성격 하락',
    text: mark === 'up' ? '▲' : '▼',
  });
}

const clampInt = (v, max) => Math.min(max, Math.max(0, Math.floor(Number(v) || 0)));
const statValue = (mon, key) => Number(mon?.stats?.[key] ?? (key === 'hp' ? monHp(mon).max : 0));

/** Small square in the type's color with its first letter (불, 물 …). */
function typeIcon(db, type) {
  return el('span', {
    className: 'pk-typeico',
    'aria-hidden': 'true',
    style: { backgroundColor: TYPE_COLORS[type] || '#8a8d82' },
    text: type ? getTypeKo(db, type).slice(0, 1) : '?',
  });
}

/** Dark slate rounded type pill with a colored icon badge. */
function typeBadge(db, type) {
  return el('span', { className: 'pk-typebadge', dataset: { pkType: type } }, [
    typeIcon(db, type),
    el('span', { className: 'pk-typebadge-name', text: getTypeKo(db, type) }),
  ]);
}

/** Champions-style stat card: icon + name | nature arrow + stat | orange EV bar | EV. */
function evCard(db, mon) {
  const nature = getNatureObj(db, mon?.nature);
  const evs = mon?.evs || {};
  let total = 0;
  const rows = STAT_META.map(([key]) => {
    const ev = clampInt(evs[key], EV_STAT_MAX);
    total += ev;
    return el('div', { className: 'pk-evrow', dataset: { pkStat: key } }, [
      el('span', { className: 'pk-evrow-label' }, [statIcon(key), el('span', { text: STAT_FULL_KO[key] })]),
      el('span', { className: 'pk-evrow-val' }, [natureArrow(natureMark(nature, key)), el('strong', { text: String(statValue(mon, key)) })]),
      el('span', { className: 'pk-evbar', role: 'img', 'aria-label': `노력치 ${ev} / ${EV_STAT_MAX}` }, [
        el('span', { className: 'pk-evbar-fill', style: { width: `${(ev / EV_STAT_MAX) * 100}%` } }),
      ]),
      el('span', { className: 'pk-evrow-ev', dataset: { pkEv: key }, text: String(ev) }),
    ]);
  });
  return el('div', { className: 'pk-evcard' }, [
    ...rows,
    el('div', { className: 'pk-evcard-total', text: `노력치 합계 ${total} / ${EV_TOTAL_MAX}` }),
  ]);
}

/** Full table for the detail view: stat + nature arrow + IV (0..31) + EV (0..252). */
function ivEvTable(db, mon) {
  const nature = getNatureObj(db, mon?.nature);
  const ivs = mon?.ivs || {};
  const evs = mon?.evs || {};
  let ivTotal = 0;
  let evTotal = 0;
  const bar = (cls, pct) => el('span', { className: `pk-ivev-bar ${cls}` }, [el('span', { style: { width: `${pct}%` } })]);
  const rows = STAT_META.map(([key]) => {
    const iv = clampInt(ivs[key], IV_MAX);
    const ev = clampInt(evs[key], EV_STAT_MAX);
    ivTotal += iv;
    evTotal += ev;
    return el('div', { className: 'pk-ivev-row', dataset: { pkStat: key } }, [
      el('span', { className: 'pk-ivev-label' }, [statIcon(key), el('span', { text: STAT_FULL_KO[key] })]),
      el('span', { className: 'pk-ivev-val' }, [natureArrow(natureMark(nature, key)), el('strong', { text: String(statValue(mon, key)) })]),
      el('span', { className: 'pk-ivev-cell' }, [
        el('span', { className: `pk-ivev-num pk-iv-num ${iv === IV_MAX ? 'is-max' : ''}`, dataset: { pkIv: key }, title: iv === IV_MAX ? '최고 (31)' : null, text: String(iv) }),
        iv === IV_MAX ? el('span', { className: 'pk-iv-v', 'aria-hidden': 'true', text: 'V' }) : null,
        bar('is-iv', (iv / IV_MAX) * 100),
      ]),
      el('span', { className: 'pk-ivev-cell' }, [
        el('span', { className: 'pk-ivev-num pk-ev-num', dataset: { pkEv: key }, text: String(ev) }),
        bar('is-ev', (ev / EV_STAT_MAX) * 100),
      ]),
    ]);
  });
  return el('div', { className: 'pk-ivev', dataset: { pkIvev: '1' } }, [
    el('div', { className: 'pk-ivev-row is-head' }, [
      el('span', { text: '능력치' }),
      el('span', { text: '실수치' }),
      el('span', { text: '개체값 (IV)' }),
      el('span', { text: '노력치 (EV)' }),
    ]),
    ...rows,
    el('div', { className: 'pk-ivev-total' }, [
      el('span', { text: `개체값 합계 ${ivTotal} / ${IV_MAX * 6}` }),
      el('span', { text: `노력치 합계 ${evTotal} / ${EV_TOTAL_MAX}` }),
    ]),
  ]);
}

// Move row → its Pokémon (move drags only ever land on rows of the same Pokémon).
const moveRowMon = new WeakMap();

/**
 * The 4 move rows. With `canDrag` every row is a drag source + drop target (`data-pk-drop-area="move"`):
 * a mouse drags the whole row, touch starts on the `⋮⋮` handle so the list still scrolls.
 */
function moveList(db, mon, { canDrag = false, variant = 'pc' } = {}) {
  const raw = Array.isArray(mon?.moves) ? mon.moves : [];
  const drag = canDrag && raw.length > 1;
  const list = el('div', { className: `pk-mvlist is-${variant}`, role: 'list', 'aria-label': '기술' });
  raw.forEach((entry, idx) => {
    const slug = typeof entry === 'string' ? entry : entry?.slug;
    if (!slug) return;
    const info = getMove(db, slug);
    const maxPp = Number(entry?.maxPp ?? info?.pp ?? 0);
    const pp = Number(entry?.pp ?? maxPp);
    const row = el('div', {
      className: `pk-mvrow ${drag ? 'is-drag' : ''}`,
      role: 'listitem',
      title: info?.descKo || null,
      dataset: { pkDropArea: 'move', pkMove: idx, pkMoveSlug: slug, pkDrag: drag ? '1' : null },
    }, [
      drag ? el('span', { className: 'pk-mvrow-grip', title: '끌어서 순서 바꾸기', 'aria-hidden': 'true', dataset: { pkGrip: '1' }, text: '⋮⋮' }) : null,
      typeIcon(db, info?.type),
      el('span', { className: 'pk-mvrow-main' }, [
        el('span', { className: 'pk-mvrow-name', text: info?.nameKo || slug }),
        variant === 'detail'
          ? el('span', { className: 'pk-mvrow-meta', text: `${getTypeKo(db, info?.type)} · ${CATEGORY_KO[info?.category] || '-'} · 위력 ${info?.power ?? '-'} · 명중 ${info?.accuracy ?? '-'}` })
          : null,
      ]),
      el('span', { className: 'pk-mvrow-pp' }, [variant === 'detail' ? el('small', { text: 'PP' }) : null, `${pp}/${maxPp}`]),
    ]);
    moveRowMon.set(row, mon);
    list.appendChild(row);
  });
  if (!list.childElementCount) list.appendChild(el('div', { className: 'pk-mvrow is-empty', text: '배운 기술이 없습니다.' }));
  return list;
}

/** `attachDrag` begin() part for move rows: undefined when `node` is not a move row. */
function beginMoveDrag(db, node) {
  if (node.dataset.pkDropArea !== 'move') return undefined;
  const mon = moveRowMon.get(node);
  if (!mon) return null;
  const info = getMove(db, node.dataset.pkMoveSlug);
  return {
    data: { kind: 'move', mon, idx: Number(node.dataset.pkMove) },
    ghost: [el('span', { className: 'pk-drag-move' }, [typeIcon(db, info?.type), el('span', { text: info?.nameKo || node.dataset.pkMoveSlug })])],
  };
}

function acceptsMoveDrop(data, area) {
  return area.dataset.pkDropArea === 'move' && moveRowMon.get(area) === data.mon && Number(area.dataset.pkMove) !== data.idx;
}

/** Ability as a two-tone pill: [특성 | 맹화]. */
function abilityPill(ability) {
  return el('div', { className: 'pk-abil', title: ability?.descKo || '' }, [
    el('span', { className: 'pk-abil-k', text: '특성' }),
    el('span', { className: 'pk-abil-v', text: ability?.nameKo || '-' }),
  ]);
}

/** Pokéball glyph for the inspector header. */
function ballIcon() {
  return el('span', {
    className: 'pk-ball-mark pk-px',
    'aria-hidden': 'true',
    style: { backgroundImage: `url("${assetUrl('ui/party/member_ball.png')}")` },
  });
}

/**
 * Detail view shared by the party summary and the PC "상세 보기" layer:
 * sprite + identity, IV / EV table, draggable move list.
 */
function monDetailView(db, mon, { canDrag = false, whereKo = '' } = {}) {
  const sp = getSpecies(db, monKey(mon));
  const ability = getAbility(db, mon.ability || sp?.abilities?.[0]);
  const big = fluidSprite(monSprite(db, mon, 'front', 96), 'pk-mdv-big');
  if (big instanceof HTMLImageElement) big.decoding = 'sync';
  return el('div', { className: 'pk-mdv', dataset: { pkMonDetail: '1' } }, [
    el('div', { className: 'pk-mdv-top' }, [
      el('div', { className: 'pk-mdv-sprite' }, [big]),
      el('div', { className: 'pk-mdv-id' }, [
        el('span', { className: 'pk-xs pk-muted', text: [sp?.dexId ? `전국 No.${String(sp.dexId).padStart(3, '0')}` : '', whereKo].filter(Boolean).join(' · ') }),
        el('div', { className: 'pk-row', style: { gap: '5px', flexWrap: 'nowrap', minWidth: '0' } }, [
          el('strong', { className: 'pk-mdv-name' }, [monName(db, mon), shinyStar(mon)]),
          genderBadge(mon.gender),
          el('span', { className: 'pk-pill', text: `Lv.${mon.level || 1}` }),
        ]),
        el('div', { className: 'pk-row', style: { gap: '4px' } }, (sp?.types || []).map((t) => typeBadge(db, t))),
        el('div', { className: 'pk-row pk-xs', style: { gap: '6px' } }, [
          el('span', { className: 'pk-muted', text: '성격' }),
          el('strong', { text: formatNature(db, mon.nature) }),
        ]),
        abilityPill(ability),
      ]),
    ]),
    ivEvTable(db, mon),
    el('div', { className: 'pk-row-between pk-xs' }, [
      el('strong', { text: '기술' }),
      canDrag && (mon.moves || []).length > 1 ? el('span', { className: 'pk-muted', text: '⋮⋮ 끌어서 순서 바꾸기' }) : null,
    ]),
    moveList(db, mon, { canDrag, variant: 'detail' }),
  ]);
}

// ---------------------------------------------------------------------------
// 6. PC Box + Cross-Region Bank
// ---------------------------------------------------------------------------

/** Let a fixed-size sprite <img> fill its parent instead (size comes from CSS). */
function fluidSprite(node, cls) {
  if (node instanceof HTMLImageElement) {
    node.style.width = '';
    node.style.height = '';
    node.classList.add(cls);
  }
  return node;
}

/** PC icons are rebuilt after every move: decode synchronously so a cached sprite never blinks. */
function pcIcon(db, mon, cls = 'pk-pcx-icon') {
  const node = fluidSprite(monSprite(db, mon, 'box', 32), cls);
  if (node instanceof HTMLImageElement) node.decoding = 'sync';
  return node;
}

const PC_MODES = [
  ['mon', '포켓몬 정리'],
  ['item', '도구 정리'],
  ['bank', '전국 PC'],
];
const PC_SORTS = [
  ['dex', '도감순'],
  ['level', '레벨순'],
  ['name', '이름순'],
  ['type', '타입순'],
];
// Session-only UI memory (not save data): the PC opens again where it was left.
const pcMemory = { mode: 'mon', boxIdx: 0, sort: '' };

const iconBox = (size = 16) => svgEl(['M4 8l8-4 8 4v8l-8 4-8-4z', 'M4 8l8 4 8-4', 'M12 12v8'], size);

/**
 * 재효의 PC (Champions style): party | 18 boxes | selected Pokémon, on one screen.
 * Every change is applied to `regionState` right here and `onChange()` then saves it.
 * `onDepositBank` / `onWithdrawBank` do the save themselves and resolve to `{ ok, reason }`.
 */
export function renderPCBox(
  db,
  regionState,
  saveState,
  { devMode = false, onChange, onDepositBank, onWithdrawBank, onClose } = {},
) {
  const rs = regionState;
  getMonAt(rs, { area: 'box', boxIdx: 0, slotIdx: 0 }); // brings an old save to the 18 × 30 shape
  const bankUnlocked = Boolean(rs?.championCleared) && !devMode;

  let mode = pcMemory.mode;
  let boxIdx = pcMemory.boxIdx;
  let bankPage = 0;
  let selected = null; // the Pokémon object itself, so a move or sort never loses the selection
  let multi = false;
  const picked = new Set(); // Pokémon objects, may span several boxes
  let subPanel = null; // 'boxes' | 'sort'
  let filterOpen = false;
  let givingItem = false;
  let renaming = false;
  let confirmClose = null;
  let detailLayer = null; // the "상세 보기" layer while it is open
  const filter = { query: '', type: '', marking: '', shinyOnly: false, heldOnly: false };
  let found = null; // last searchPC result while a filter is active

  const boxes = () => rs.boxes;
  const boxName = (i) => rs.boxMeta?.[i]?.name || `박스 ${i + 1}`;
  const usedIn = (i) => boxes()[i].filter(Boolean).length;
  const boxTotal = () => boxes().reduce((n, box) => n + box.filter(Boolean).length, 0);
  const sameLoc = (a, b) => Boolean(a && b) && a.area === b.area && a.idx === b.idx && a.boxIdx === b.boxIdx && a.slotIdx === b.slotIdx;

  function locate(mon) {
    if (!mon) return null;
    const idx = getParty(rs).indexOf(mon);
    if (idx >= 0) return { area: 'party', idx };
    for (let b = 0; b < PC_BOX_COUNT; b++) {
      const slotIdx = boxes()[b].indexOf(mon);
      if (slotIdx >= 0) return { area: 'box', boxIdx: b, slotIdx };
    }
    const bankIdx = getBank(saveState).indexOf(mon);
    return bankIdx >= 0 ? { area: 'bank', idx: bankIdx } : null;
  }

  function locOf(node) {
    const d = node.dataset;
    if (d.pkDropArea === 'party') return { area: 'party', idx: Number(d.pkIdx) };
    if (d.pkDropArea === 'bank') return { area: 'bank', idx: Number(d.pkIdx) };
    return { area: 'box', boxIdx: Number(d.pkBox), slotIdx: Number(d.pkSlot) };
  }

  const monAt = (loc) => (loc?.area === 'bank' ? getBank(saveState)[loc.idx] || null : getMonAt(rs, loc));
  const nameOf = (mon) => monName(db, mon);
  const whereOf = (loc) => (loc.area === 'party' ? `파티 ${loc.idx + 1}번` : loc.area === 'bank' ? '전국 PC' : boxName(loc.boxIdx));

  // --- static skeleton -------------------------------------------------------

  const tabsEl = el('div', { className: 'pk-pcx-tabs', role: 'group', 'aria-label': 'PC 모드' });
  const countEl = el('span', { className: 'pk-pcx-count', dataset: { pkPc: 'count' } });
  const partyEl = el('div', { className: 'pk-pcx-party' });
  const pillsEl = el('div', { className: 'pk-pcx-pills' });
  const searchEl = el('div', { className: 'pk-pcx-search', hidden: true });
  const navEl = el('div', { className: 'pk-pcx-navbar' });
  const subEl = el('div', { className: 'pk-pcx-subwrap' });
  const gridEl = el('div', { className: 'pk-pcx-grid' });
  const boxEl = el('div', { className: 'pk-pcx-box' }, [gridEl]);
  const multiEl = el('div', { className: 'pk-pcx-multi' });
  const detailEl = el('div', { className: 'pk-pcx-cardslot' });
  const lockEl = el('div', { className: 'pk-pcx-lock' });

  const { backdrop, panel, body } = createModal({
    name: 'pc-box',
    title: '재효의 PC',
    subtitle: '포켓몬 보관 시스템',
    size: 'pk-modal-lg',
    onClose,
    bodyChildren: [
      el('div', { className: 'pk-pcx-top' }, [tabsEl, countEl]),
      lockEl,
      el('div', { className: 'pk-pcx' }, [
        partyEl,
        el('div', { className: 'pk-pcx-main' }, [pillsEl, searchEl, navEl, subEl, boxEl, multiEl]),
        detailEl,
      ]),
    ],
  });
  panel.classList.add('pk-pcx-modal');
  const notice = createNotice(panel);
  const refuse = (reason, node) => {
    notice(reason, true);
    shakeNode(node);
    return false;
  };

  /** Saves and repaints after a successful change. */
  function commit(message) {
    onChange?.();
    if (message) notice(message);
    refresh();
  }

  // --- search & filter -------------------------------------------------------

  const hasFilter = () => Boolean(filter.query.trim() || filter.type || filter.marking !== '' || filter.shinyOnly || filter.heldOnly);

  const foundBtn = el('button', {
    type: 'button',
    className: 'pk-pcx-found',
    hidden: true,
    dataset: { pkPc: 'found' },
    onClick: () => {
      // Jumps to the next box that has a match.
      for (let step = 1; step <= PC_BOX_COUNT; step++) {
        const b = (boxIdx + step) % PC_BOX_COUNT;
        if (found?.counts[b]) {
          showBox(b);
          return;
        }
      }
    },
  });
  const searchInput = el('input', {
    type: 'search',
    className: 'pk-input',
    placeholder: '이름·도감 번호로 18박스 검색',
    'aria-label': 'PC 포켓몬 검색',
    dataset: { pkPc: 'search' },
    onInput: (e) => {
      filter.query = e.target.value;
      applyFilter();
    },
  });
  const filterSelect = (key, label, options) => el('select', {
    className: 'pk-input',
    'aria-label': label,
    dataset: { pkPcFilter: key },
    onChange: (e) => {
      filter[key] = e.target.value;
      applyFilter();
    },
  }, [el('option', { value: '', text: label }), ...options.map(([value, text]) => el('option', { value, text }))]);
  const filterToggle = (key, label) => el('button', {
    type: 'button',
    className: 'pk-pcx-chip',
    'aria-pressed': 'false',
    dataset: { pkPcFilter: key },
    text: label,
    onClick: (e) => {
      filter[key] = !filter[key];
      e.currentTarget.setAttribute('aria-pressed', String(filter[key]));
      applyFilter();
    },
  });
  const typeSelect = filterSelect('type', '모든 타입', Object.keys(TYPE_COLORS).map((t) => [t, getTypeKo(db, t)]));
  const markSelect = filterSelect('marking', '모든 마킹', MARK_GLYPHS.map((g, i) => [String(i), `${g} ${MARK_KO[i]}`]));
  const toggles = [filterToggle('shinyOnly', '★ 이로치'), filterToggle('heldOnly', '도구 지님')];
  searchEl.append(
    el('div', { className: 'pk-pcx-searchline' }, [searchInput, foundBtn]),
    el('div', { className: 'pk-pcx-filters' }, [typeSelect, markSelect, ...toggles, el('button', {
      type: 'button',
      className: 'pk-pcx-chip',
      dataset: { pkPcFilter: 'reset' },
      text: '초기화',
      onClick: () => {
        Object.assign(filter, { query: '', type: '', marking: '', shinyOnly: false, heldOnly: false });
        searchInput.value = '';
        typeSelect.value = '';
        markSelect.value = '';
        toggles.forEach((t) => t.setAttribute('aria-pressed', 'false'));
        applyFilter();
      },
    })]),
  );

  function updateFound() {
    found = hasFilter() && mode !== 'bank' ? searchPC(rs, db, filter) : null;
    foundBtn.hidden = !found;
    if (found) {
      foundBtn.textContent = found.total ? `${found.total}마리 ▸` : '0마리';
      foundBtn.title = found.total ? '일치하는 다음 박스로' : '일치하는 포켓몬이 없습니다';
      foundBtn.disabled = !found.total;
    }
  }

  function applyFilter() {
    updateFound();
    paintPills();
    paintNav();
    paintMarks();
    if (subPanel === 'boxes') paintSub();
  }

  // --- navigation ------------------------------------------------------------

  function showBox(i) {
    boxIdx = (i + PC_BOX_COUNT) % PC_BOX_COUNT;
    pcMemory.boxIdx = boxIdx;
    renaming = false;
    refresh();
  }

  function setMode(next) {
    if (mode === next) return;
    mode = next;
    pcMemory.mode = next;
    subPanel = null;
    renaming = false;
    givingItem = false;
    endMulti();
    const loc = locate(selected);
    if (!loc || (loc.area === 'bank') !== (mode === 'bank')) selected = null;
    refresh();
  }

  function endMulti() {
    multi = false;
    picked.clear();
  }

  function toggleSub(name) {
    subPanel = subPanel === name ? null : name;
    paintPills();
    paintNav();
    paintSub();
  }

  // --- painting --------------------------------------------------------------

  function refresh() {
    if (selected && !locate(selected)) selected = null;
    for (const mon of picked) if (!locate(mon)) picked.delete(mon);
    if (!selected) {
      const slots = mode === 'bank' ? getBank(saveState).slice(bankPage * 30, bankPage * 30 + 30) : boxes()[boxIdx];
      selected = slots.find(Boolean) || getParty(rs)[0] || null;
    }
    updateFound();
    paintTabs();
    paintLock();
    paintParty();
    paintPills();
    paintNav();
    paintSub();
    paintGrid();
    paintMarks();
    paintMulti();
    paintDetail();
    paintDetailLayer();
  }

  function paintTabs() {
    tabsEl.replaceChildren(...PC_MODES.map(([id, label]) => el('button', {
      type: 'button',
      'aria-pressed': String(mode === id),
      className: `pk-pcx-tab ${mode === id ? 'is-active' : ''}`,
      dataset: { pkPcMode: id },
      text: id === 'bank' && !bankUnlocked ? `${label} 🔒` : label,
      onClick: () => setMode(id),
    })));
    const isBank = mode === 'bank';
    countEl.replaceChildren(
      iconBox(15),
      el('strong', { text: isBank ? String(getBank(saveState).length) : String(boxTotal()) }),
      el('span', { text: isBank ? '마리' : `/ ${PC_BOX_COUNT * PC_BOX_CAPACITY}` }),
    );
    countEl.title = isBank ? '전국 PC 보관 수' : '18박스 보관 수';
  }

  function paintLock() {
    const locked = mode === 'bank' && !bankUnlocked;
    lockEl.hidden = !locked;
    lockEl.replaceChildren(...(locked ? [
      el('span', { className: 'pk-muted', style: { display: 'inline-flex' } }, iconLock(18)),
      el('div', { className: 'pk-stack', style: { gap: '2px' } }, [
        el('strong', { text: devMode ? '개발자 모드에서는 전국 PC가 잠깁니다' : '전국 PC는 아직 잠겨 있습니다' }),
        el('span', {
          className: 'pk-xs pk-muted',
          text: devMode
            ? '원래 세이브를 지키기 위해 개발자 모드에서는 전국 PC를 쓸 수 없어요.'
            : '신오지방 챔피언을 꺾으면 다른 지방에서 데려온 포켓몬을 꺼내 쓸 수 있어요!',
        }),
      ]),
    ] : []));
  }

  /** Shared attributes of a party / box / bank slot. */
  function slotButton(loc, mon, className, children) {
    const draggable = Boolean(mon) && (mode === 'item' ? Boolean(mon.heldItem) : mode !== 'bank' || bankUnlocked);
    return el('button', {
      type: 'button',
      className: `${className} ${mon ? 'is-filled' : 'is-empty'} ${draggable ? 'is-drag' : ''}`,
      'aria-label': mon ? `${nameOf(mon)} Lv.${mon.level || 1}${mon.heldItem ? `, ${heldItemOf(db, mon).nameKo}` : ''}` : '빈 슬롯',
      dataset: {
        pkDropArea: loc.area,
        pkIdx: loc.idx,
        pkBox: loc.boxIdx,
        pkSlot: loc.slotIdx,
        pkDrag: draggable ? '1' : null,
      },
      onClick: () => tapSlot(loc),
    }, children);
  }

  /** Top-left mini icons of a box tile: shiny / held item / markings. */
  function tileBadges(mon) {
    const held = heldItemOf(db, mon);
    const marks = MARK_GLYPHS.filter((_, i) => mon.markings?.[i] === true);
    if (!held && mon.shiny !== true && !marks.length) return null;
    return el('span', { className: 'pk-pcx-badges' }, [
      mon.shiny === true ? el('span', { className: 'pk-pcx-shiny', 'aria-hidden': 'true', text: '★' }) : null,
      held ? el('span', { className: 'pk-pcx-helddot' }, [itemImg(held, 14)]) : null,
      marks.length ? el('span', { className: 'pk-pcx-markdot', 'aria-hidden': 'true', text: marks.join('') }) : null,
    ]);
  }

  function paintParty() {
    const party = getParty(rs);
    partyEl.replaceChildren(
      el('div', { className: 'pk-pcx-party-head' }, [
        el('strong', { text: '파티' }),
        el('span', { text: `${party.length} / 6` }),
      ]),
      el('div', { className: 'pk-pcx-party-slots' }, Array.from({ length: 6 }, (_, idx) => {
        const mon = party[idx] || null;
        const held = mon ? heldItemOf(db, mon) : null;
        return slotButton({ area: 'party', idx }, mon, 'pk-pcx-pslot', mon ? [
          el('span', { className: 'pk-pcx-pinfo' }, [
            el('span', { className: 'pk-pcx-pname' }, [nameOf(mon), shinyStar(mon)]),
            el('span', { className: 'pk-pcx-plv', text: `Lv.${mon.level || 1}` }),
          ]),
          el('span', { className: `pk-pcx-pheld ${held ? 'is-on' : ''}`, title: held?.nameKo || '지닌 도구 없음' }, held ? [itemImg(held, 18)] : ['+']),
          el('span', { className: 'pk-pcx-picon' }, [pcIcon(db, mon)]),
        ] : []);
      })),
    );
  }

  function paintPills() {
    const isBank = mode === 'bank';
    pillsEl.hidden = isBank;
    searchEl.hidden = isBank || !filterOpen;
    if (isBank) return;
    const on = hasFilter();
    pillsEl.replaceChildren(
      el('div', { className: 'pk-pcx-pillwrap' }, [
        el('button', {
          type: 'button',
          className: `pk-pcx-pill ${subPanel === 'sort' ? 'is-open' : ''}`,
          'aria-expanded': String(subPanel === 'sort'),
          'aria-haspopup': 'true',
          dataset: { pkPc: 'sort' },
          onClick: () => toggleSub('sort'),
        }, [
          el('span', { className: 'pk-pcx-pill-k', text: '정렬' }),
          el('span', { className: 'pk-pcx-pill-v', text: (PC_SORTS.find(([id]) => id === pcMemory.sort) || [])[1] || '기준 선택' }),
          el('span', { 'aria-hidden': 'true', text: '▾' }),
        ]),
        subPanel === 'sort' ? el('div', { className: 'pk-pcx-sortmenu', role: 'menu' }, PC_SORTS.map(([id, label]) => el('button', {
          type: 'button',
          role: 'menuitem',
          dataset: { pkPcSort: id },
          text: label,
          onClick: () => {
            const res = sortBox(rs, boxIdx, id, db);
            if (!res.ok) {
              refuse(res.reason);
              return;
            }
            subPanel = null;
            pcMemory.sort = id;
            commit(`${boxName(boxIdx)} — ${label}으로 정렬했어요.`);
          },
        }))) : null,
      ]),
      el('button', {
        type: 'button',
        className: `pk-pcx-pill ${on ? 'is-on' : ''} ${filterOpen ? 'is-open' : ''}`,
        'aria-expanded': String(filterOpen),
        dataset: { pkPc: 'filter' },
        onClick: () => {
          filterOpen = !filterOpen;
          paintPills();
          if (filterOpen) searchInput.focus({ preventScroll: true });
        },
      }, [
        el('span', { className: 'pk-pcx-pill-k', text: '필터' }),
        el('span', { text: on ? `ON (${found?.total ?? 0})` : 'OFF' }),
      ]),
    );
  }

  function navButton(dir) {
    const isBank = mode === 'bank';
    const to = (boxIdx + dir + PC_BOX_COUNT) % PC_BOX_COUNT;
    const hits = !isBank && found ? found.counts[to] : 0;
    return el('button', {
      type: 'button',
      className: 'pk-pcx-nav',
      'aria-label': dir < 0 ? '이전 박스' : '다음 박스',
      title: isBank ? null : `${boxName(to)} (끌어다 놓으면 이 박스로 옮깁니다)`,
      dataset: isBank ? {} : { pkDropArea: 'nav', pkBox: to },
      onClick: () => {
        if (!isBank) {
          showBox(to);
          return;
        }
        const pages = Math.max(1, Math.ceil(getBank(saveState).length / 30));
        bankPage = (bankPage + dir + pages) % pages;
        refresh();
      },
    }, [dir < 0 ? '◀' : '▶', hits ? el('span', { className: 'pk-pcx-hit', text: String(hits) }) : null]);
  }

  function nameLabel() {
    if (mode === 'bank') {
      const bank = getBank(saveState);
      const pages = Math.max(1, Math.ceil(bank.length / 30));
      bankPage = Math.min(bankPage, pages - 1);
      return el('span', { className: 'pk-pcx-name' }, ['전국 PC', el('small', { text: ` ${bankPage + 1}/${pages}` })]);
    }
    if (renaming) {
      let done = false;
      const target = boxIdx;
      const save = (keep) => {
        if (done) return;
        done = true;
        renaming = false;
        if (keep && input.value.trim() && input.value.trim() !== boxName(target)) {
          const res = renameBox(rs, target, input.value);
          if (res.ok) onChange?.();
          else refuse(res.reason);
        }
        paintNav();
        if (subPanel === 'boxes') paintSub();
        paintMulti();
      };
      const input = el('input', {
        type: 'text',
        className: 'pk-pcx-rename',
        maxlength: PC_BOX_NAME_MAX,
        'aria-label': '박스 이름',
        dataset: { pkPc: 'rename-input' },
        onBlur: () => save(true),
        onKeyDown: (e) => {
          if (e.isComposing) return;
          if (e.key === 'Enter') save(true);
          else if (e.key === 'Escape') save(false);
          else return;
          e.preventDefault();
          e.stopPropagation();
        },
      });
      input.value = boxName(boxIdx);
      requestAnimationFrame(() => {
        input.focus({ preventScroll: true });
        input.select();
      });
      return input;
    }
    return el('button', {
      type: 'button',
      className: 'pk-pcx-name',
      title: '눌러서 이름 바꾸기',
      'aria-label': `${boxName(boxIdx)} 이름 바꾸기`,
      dataset: { pkPc: 'rename' },
      text: boxName(boxIdx),
      onClick: () => {
        renaming = true;
        paintNav();
      },
    });
  }

  function paintNav() {
    const isBank = mode === 'bank';
    const tool = (id, label, on, onClick) => el('button', {
      type: 'button',
      className: `pk-pcx-tool ${on ? 'is-on' : ''}`,
      'aria-pressed': String(Boolean(on)),
      dataset: { pkPc: id },
      text: label,
      onClick,
    });
    navEl.replaceChildren(...[
      el('div', { className: 'pk-pcx-title' }, [navButton(-1), nameLabel(), navButton(1)]),
      isBank ? null : el('span', { className: 'pk-pcx-boxn', text: `${usedIn(boxIdx)}/${PC_BOX_CAPACITY}` }),
      isBank ? null : tool('boxes', '전체 박스', subPanel === 'boxes', () => toggleSub('boxes')),
      mode === 'mon' ? tool('multi', '여러 마리', multi, () => {
        if (multi) endMulti();
        else multi = true;
        refresh();
      }) : null,
    ].filter(Boolean));
  }

  function paintSub() {
    subEl.hidden = subPanel !== 'boxes' || mode === 'bank';
    if (subEl.hidden) {
      subEl.replaceChildren();
      return;
    }
    subEl.replaceChildren(el('div', { className: 'pk-pcx-sub pk-pcx-boxes', role: 'group', 'aria-label': '전체 박스 목록' }, boxes().map((_, i) => {
      const used = usedIn(i);
      const hits = found?.counts[i] || 0;
      return el('button', {
        type: 'button',
        className: `pk-pcx-boxcell ${i === boxIdx ? 'is-on' : ''} ${used >= PC_BOX_CAPACITY ? 'is-full' : ''} ${found && !hits ? 'is-dim' : ''}`,
        title: boxName(i),
        dataset: { pkDropArea: 'boxcell', pkBox: i },
        onClick: () => showBox(i),
      }, [
        el('span', { className: 'pk-pcx-boxcell-name', text: boxName(i) }),
        el('span', { className: 'pk-pcx-boxcell-n', text: `${used}/${PC_BOX_CAPACITY}` }),
        hits ? el('span', { className: 'pk-pcx-hit', text: String(hits) }) : null,
      ]);
    })));
  }

  function paintGrid() {
    const isBank = mode === 'bank';
    const bank = getBank(saveState);
    gridEl.classList.toggle('is-item', mode === 'item');
    gridEl.replaceChildren(...Array.from({ length: PC_BOX_CAPACITY }, (_, i) => {
      const loc = isBank ? { area: 'bank', idx: bankPage * 30 + i } : { area: 'box', boxIdx, slotIdx: i };
      const mon = isBank ? bank[loc.idx] || null : boxes()[boxIdx][i];
      return slotButton(loc, mon, `pk-pcx-slot ${isBank && !bankUnlocked && mon ? 'is-dim' : ''}`, mon ? [
        pcIcon(db, mon),
        tileBadges(mon),
        el('span', { className: 'pk-pcx-lv', text: `${mon.level || 1}` }),
      ] : []);
    }));
  }

  /** Selection, multi-select and search highlights: classes only, so nothing is rebuilt on a tap. */
  function paintMarks() {
    const hits = found ? new Set(found.matches.map((m) => m.mon)) : null;
    for (const node of backdrop.querySelectorAll('.pk-pcx-slot, .pk-pcx-pslot')) {
      const mon = monAt(locOf(node));
      node.classList.toggle('is-selected', Boolean(mon) && !multi && mon === selected);
      node.classList.toggle('is-picked', Boolean(mon) && picked.has(mon));
      if (!node.classList.contains('pk-pcx-slot')) continue;
      node.classList.toggle('is-match', Boolean(hits && mon && hits.has(mon)));
      node.classList.toggle('is-miss', Boolean(hits && mon && !hits.has(mon)));
    }
  }

  function tapSlot(loc) {
    const mon = monAt(loc);
    if (!mon) return;
    if (multi && loc.area === 'box') {
      if (picked.has(mon)) picked.delete(mon);
      else picked.add(mon);
      paintMulti();
    }
    selected = mon;
    givingItem = false;
    paintMarks();
    paintDetail();
  }

  // --- multi select ----------------------------------------------------------

  const multiSelect = el('select', { className: 'pk-input', 'aria-label': '옮길 박스', dataset: { pkPc: 'multi-target' } });

  function paintMulti() {
    multiEl.hidden = !multi;
    if (!multi) {
      multiEl.replaceChildren();
      return;
    }
    const keep = multiSelect.value;
    multiSelect.replaceChildren(...boxes().map((_, i) => el('option', { value: String(i), text: `${boxName(i)} (${usedIn(i)}/${PC_BOX_CAPACITY})` })));
    multiSelect.value = keep || String((boxIdx + 1) % PC_BOX_COUNT);
    const here = boxes()[boxIdx].filter(Boolean);
    const allHere = here.length > 0 && here.every((m) => picked.has(m));
    const none = picked.size === 0;
    multiEl.replaceChildren(
      el('strong', { className: 'pk-pcx-multi-n', text: `${picked.size}마리 선택` }),
      el('button', {
        type: 'button',
        className: 'pk-btn pk-btn-sm',
        disabled: !here.length,
        dataset: { pkPc: 'multi-all' },
        text: allHere ? '이 박스 해제' : '이 박스 모두',
        onClick: () => {
          for (const m of here) {
            if (allHere) picked.delete(m);
            else picked.add(m);
          }
          paintMulti();
          paintMarks();
        },
      }),
      multiSelect,
      el('button', {
        type: 'button',
        className: 'pk-btn pk-btn-sm pk-btn-primary',
        disabled: none,
        dataset: { pkPc: 'multi-move' },
        text: '옮기기',
        onClick: () => movePicked(Number(multiSelect.value)),
      }),
      el('button', {
        type: 'button',
        className: 'pk-btn pk-btn-sm pk-btn-danger',
        disabled: none,
        dataset: { pkPc: 'multi-release' },
        text: '놓아주기',
        onClick: () => askRelease([...picked]),
      }),
    );
  }

  function movePicked(target, node) {
    const sources = [...picked].map(locate).filter((l) => l?.area === 'box')
      .sort((a, b) => a.boxIdx - b.boxIdx || a.slotIdx - b.slotIdx);
    const res = multiMovePC(rs, sources, target);
    if (!res.ok) return refuse(res.reason, node);
    for (const m of res.moves) picked.delete(getMonAt(rs, m.to));
    commit(res.full
      ? `${res.moved}마리를 옮겼어요. ${boxName(target)}이(가) 가득 차 나머지는 그대로예요.`
      : `${res.moved}마리를 ${boxName(target)}(으)로 옮겼어요.`);
    return true;
  }

  // --- moving ----------------------------------------------------------------

  function moveMon(from, to, node) {
    const res = moveOrSwapSlot(rs, from, to);
    if (!res.ok) return refuse(res.reason, node);
    if (res.action === 'none') return false;
    selected = res.mon;
    let msg = '';
    if (res.action === 'swap') msg = `${nameOf(res.mon)} ↔ ${nameOf(res.other)}`;
    else if (from.area !== res.to.area) {
      msg = res.to.area === 'party'
        ? `${nameOf(res.mon)}을(를) 파티로 데려왔어요.`
        : `${nameOf(res.mon)}을(를) ${boxName(res.to.boxIdx)}에 맡겼어요.`;
    } else if (from.area === 'box' && from.boxIdx !== res.to.boxIdx) {
      msg = `${nameOf(res.mon)}을(를) ${boxName(res.to.boxIdx)}(으)로 옮겼어요.`;
    }
    commit(msg);
    return true;
  }

  /** Arrow / box-list drops land in the first free slot of that box. */
  function moveToBox(from, target, node) {
    if (from.area === 'box' && from.boxIdx === target) return false;
    const slotIdx = boxes()[target].findIndex((m) => !m);
    if (slotIdx < 0) return refuse(`${boxName(target)}이(가) 가득 찼어요.`, node);
    return moveMon(from, { area: 'box', boxIdx: target, slotIdx }, node);
  }

  /** Move order change from the inspector or the detail layer (saved right away, battle copy synced by onChange). */
  function reorderMonMoves(mon, from, to, node) {
    const loc = locate(mon);
    if (!loc || loc.area === 'bank') return refuse('전국 PC의 포켓몬은 기술 순서를 바꿀 수 없어요.', node);
    const res = reorderMoves(rs, loc, from, to);
    if (!res.ok) return refuse(res.reason, node);
    commit(`${nameOf(mon)}의 기술 순서를 바꿨어요.`);
    return true;
  }

  async function bankAction(run, okText, node) {
    const res = await run?.();
    if (!backdrop.isConnected) return;
    if (!res?.ok) {
      refuse(res?.reason || '지금은 할 수 없어요.', node);
      return;
    }
    notice(okText);
    refresh();
  }

  const dnd = attachDrag(backdrop, {
    scroller: () => detailLayer?.querySelector('.pk-pcx-layer-card') || body,
    begin(node) {
      const moveDrag = beginMoveDrag(db, node);
      if (moveDrag !== undefined) return moveDrag;
      const loc = locOf(node);
      const mon = monAt(loc);
      if (!mon) return null;
      if (mode === 'item') {
        if (!mon.heldItem) return null;
        return { data: { loc, mon, kind: 'item' }, ghost: [el('span', { className: 'pk-drag-item' }, [itemImg(heldItemOf(db, mon), 34)])] };
      }
      const group = multi && picked.has(mon) && picked.size > 1;
      return {
        data: { loc, mon, kind: group ? 'group' : 'mon' },
        ghost: [pcIcon(db, mon, 'pk-drag-sprite'), group ? el('span', { className: 'pk-drag-n', text: String(picked.size) }) : null],
      };
    },
    accepts(data, area) {
      const kind = area.dataset.pkDropArea;
      if (data.kind === 'move') return acceptsMoveDrop(data, area);
      if (kind === 'move') return false;
      if (data.kind === 'item') return (kind === 'box' || kind === 'party') && Boolean(monAt(locOf(area)));
      if (kind === 'nav' || kind === 'boxcell') {
        const target = Number(area.dataset.pkBox);
        return usedIn(target) < PC_BOX_CAPACITY && (data.kind === 'group' || data.loc.boxIdx !== target);
      }
      if (data.kind === 'group') return kind === 'box';
      if (data.loc.area === 'bank' || kind === 'bank') return data.loc.area !== kind;
      return !(data.loc.area === 'party' && kind === 'box' && getParty(rs).length <= 1 && !monAt(locOf(area)));
    },
    drop(data, area, node) {
      const kind = area.dataset.pkDropArea;
      if (data.kind === 'move') {
        if (!acceptsMoveDrop(data, area)) return false;
        return reorderMonMoves(data.mon, data.idx, Number(area.dataset.pkMove), node);
      }
      if (kind === 'move') return false;
      // The Pokémon is looked up again: something else may have changed the save mid-drag.
      const from = locate(data.mon);
      if (!from) return false;
      if (data.kind === 'item') {
        const to = kind === 'box' || kind === 'party' ? locOf(area) : null;
        if (!to || !monAt(to)) return refuse('도구는 포켓몬 위에 놓아 주세요.', node);
        if (sameLoc(from, to)) return false;
        const res = swapHeldItems(rs, from, to);
        if (!res.ok) return refuse(res.reason, node);
        selected = res.monB;
        commit(res.monA.heldItem
          ? `${nameOf(res.monA)} ↔ ${nameOf(res.monB)} 도구를 맞바꿨어요.`
          : `${heldItemOf(db, res.monB).nameKo}을(를) ${nameOf(res.monB)}에게 옮겼어요.`);
        return true;
      }
      if (kind === 'nav' || kind === 'boxcell') {
        const target = Number(area.dataset.pkBox);
        return data.kind === 'group' ? movePicked(target, node) : moveToBox(from, target, node);
      }
      if (data.kind === 'group') {
        if (kind !== 'box') return refuse('여러 마리는 박스로만 옮길 수 있어요.', node);
        return movePicked(Number(area.dataset.pkBox), node);
      }
      const to = locOf(area);
      if (from.area === 'bank' || to.area === 'bank') {
        if (from.area === to.area) return false;
        if (from.area === 'bank') bankAction(() => onWithdrawBank?.(from.idx), '전국 PC에서 꺼냈어요!', node);
        else bankAction(() => onDepositBank?.(from.idx), '전국 PC에 보관했어요!', node);
        return true;
      }
      return moveMon(from, to, node);
    },
  });

  // --- release (two confirmations) --------------------------------------------

  function askRelease(mons) {
    const list = mons.filter((m) => locate(m));
    if (!list.length) return;
    if (list.some((m) => locate(m).area === 'party') && getParty(rs).length <= 1) {
      refuse('파티에 최소 1마리는 남아 있어야 합니다.', partyEl);
      return;
    }
    const who = list.length === 1 ? `${nameOf(list[0])} Lv.${list[0].level || 1}` : `${list.length}마리`;
    const hasItems = list.some((m) => m.heldItem);
    const layer = el('div', { className: 'pk-pcx-confirm', role: 'alertdialog', 'aria-label': '놓아주기 확인' });
    const close = () => {
      layer.remove();
      confirmClose = null;
    };
    confirmClose = close;
    const btn = (id, text, cls, onClick) => el('button', {
      type: 'button', className: `pk-btn ${cls}`, dataset: { pkPc: id }, text, onClick,
    });
    const show = (title, text, buttons) => {
      layer.replaceChildren(el('div', { className: 'pk-pcx-confirm-card' }, [
        el('div', { className: 'pk-pcx-confirm-mons' }, list.slice(0, 6).map((m) => pcIcon(db, m, 'pk-pcx-confirm-mon'))),
        el('strong', { text: title }),
        el('span', { className: 'pk-small pk-muted', text }),
        el('div', { className: 'pk-pcx-confirm-btns' }, buttons),
      ]));
      buttons.find((b) => b.dataset.pkPc === 'release-cancel')?.focus({ preventScroll: true });
    };
    const finalStep = () => show(
      '정말로 놓아줄까요?',
      '한 번 놓아준 포켓몬은 다시 돌아오지 않습니다.',
      // Swapped order: a double click on the first step lands on "취소".
      [
        btn('release-confirm', '놓아주기', 'pk-btn-danger', () => {
          let done = 0;
          let reason = '';
          for (const m of list) {
            const loc = locate(m);
            const res = loc ? releasePokemon(rs, loc) : { ok: false };
            if (res.ok) done += 1;
            else reason = res.reason || reason;
          }
          close();
          if (!done) {
            refuse(reason || '놓아줄 수 없어요.');
            return;
          }
          selected = null;
          closeDetailLayer();
          commit(`${who}을(를) 놓아주었어요. 바이바이!${hasItems ? ' (지닌 도구는 가방으로)' : ''}`);
        }),
        btn('release-cancel', '취소', '', close),
      ],
    );
    show(`${who}을(를) 놓아줄까요?`, hasItems ? '지닌 도구는 가방으로 돌아옵니다.' : '박스에서 떠나보냅니다.', [
      btn('release-cancel', '취소', '', close),
      btn('release-next', '계속', '', finalStep),
    ]);
    panel.appendChild(layer);
    layer.querySelector('[data-pk-pc="release-cancel"]').focus({ preventScroll: true });
  }

  // --- "상세 보기" layer (IV / EV + move drag) --------------------------------

  let detailMon = null;

  function openDetailLayer(mon) {
    detailMon = mon;
    paintDetailLayer();
  }

  function closeDetailLayer() {
    detailMon = null;
    detailLayer?.remove();
    detailLayer = null;
  }

  function paintDetailLayer() {
    if (!detailMon) return;
    const loc = locate(detailMon);
    if (!loc) {
      closeDetailLayer();
      return;
    }
    const card = detailLayer?.querySelector('.pk-pcx-layer-card');
    const keep = card?.scrollTop || 0;
    if (!detailLayer) {
      detailLayer = el('div', {
        className: 'pk-pcx-confirm pk-pcx-layer',
        role: 'dialog',
        'aria-label': '포켓몬 상세',
        dataset: { pkPcLayer: 'detail' },
        onClick: (e) => {
          if (e.target === detailLayer) closeDetailLayer();
        },
      });
      panel.appendChild(detailLayer);
    }
    const next = el('div', { className: 'pk-pcx-layer-card' }, [
      el('div', { className: 'pk-row-between' }, [
        el('strong', { text: '상세 보기' }),
        el('button', {
          type: 'button',
          className: 'pk-btn pk-btn-sm',
          dataset: { pkPc: 'detail-close' },
          text: '닫기',
          onClick: closeDetailLayer,
        }),
      ]),
      monDetailView(db, detailMon, { canDrag: loc.area !== 'bank', whereKo: whereOf(loc) }),
    ]);
    detailLayer.replaceChildren(next);
    next.scrollTop = keep;
  }

  // --- inspector -------------------------------------------------------------

  function actionButton(id, text, onClick, { cls = '', disabled = false } = {}) {
    return el('button', { type: 'button', className: `pk-pcx-act ${cls}`, disabled, dataset: { pkPc: id }, text, onClick });
  }

  function detailActions(mon, loc) {
    const party = getParty(rs);
    const detail = actionButton('detail', '상세 보기', () => openDetailLayer(mon));
    if (loc.area === 'bank') {
      return [detail, actionButton('bank-withdraw', bankUnlocked ? '꺼내기' : '챔피언 클리어 후 꺼내기',
        () => bankAction(() => onWithdrawBank?.(loc.idx), '전국 PC에서 꺼냈어요!'),
        { cls: 'is-primary', disabled: !bankUnlocked })];
    }
    const toBank = bankUnlocked && mode !== 'item'
      ? actionButton('bank-deposit', '전국 PC에 보관', () => bankAction(
        () => onDepositBank?.(loc.area === 'party' ? loc.idx : { source: 'box', boxIdx: loc.boxIdx, slotIdx: loc.slotIdx, mon }),
        '전국 PC에 보관했어요!',
      ))
      : null;
    if (mode === 'bank') return [detail, toBank];
    if (mode === 'item') return [detail];
    return [
      detail,
      loc.area === 'box'
        ? actionButton('withdraw', party.length < PARTY_CAPACITY ? '파티로 꺼내기' : '파티가 가득 참',
          () => moveMon(loc, { area: 'party', idx: party.length }),
          { cls: 'is-primary', disabled: party.length >= PARTY_CAPACITY })
        : actionButton('deposit', '박스로 보내기', () => moveToBox(loc, boxIdx), { cls: 'is-primary' }),
      actionButton('give-item', givingItem ? '닫기' : '지닌 도구', () => {
        givingItem = !givingItem;
        paintDetail();
      }, { cls: givingItem ? 'is-on' : '' }),
      actionButton('release', '놓아주기', () => askRelease([mon]), { cls: 'is-danger' }),
      toBank,
    ];
  }

  function heldSection(mon, loc) {
    const held = heldItemOf(db, mon);
    const canEdit = loc.area !== 'bank';
    const open = canEdit && (mode === 'item' || givingItem);
    if (!held && !open) return null;
    const entries = open ? holdableBagItems(db, rs) : [];
    return el('div', { className: 'pk-pcx-heldbox' }, [
      el('div', { className: 'pk-pcx-held' }, [
        held ? itemImg(held, 22) : null,
        el('span', { className: 'pk-pcx-held-name', text: held ? held.nameKo : '지닌 도구 없음' }),
        canEdit && held ? el('button', {
          type: 'button',
          className: 'pk-pcx-chip',
          dataset: { pkPc: 'take-item' },
          text: '빼기',
          onClick: () => {
            const res = takeHeldItem(rs, loc, { devMode });
            if (res.ok) commit(`${getItem(db, res.itemId)?.nameKo || res.itemId}을(를) 가방에 넣었어요.`);
            else refuse(res.reason);
          },
        }) : null,
      ]),
      held?.effectKo ? el('span', { className: 'pk-xs pk-pcx-held-eff', text: held.effectKo }) : null,
      open ? el('div', { className: 'pk-pcx-bag' }, entries.length
        ? entries.map(({ slug, cnt, item }) => el('button', {
            type: 'button',
            className: 'pk-pcx-bagrow',
            title: item.effectKo || '',
            dataset: { pkPcGive: slug },
            onClick: () => {
              const res = giveHeldItem(rs, loc, slug, { devMode });
              if (!res.ok) {
                refuse(res.reason);
                return;
              }
              givingItem = false;
              commit(`${nameOf(mon)}에게 ${item.nameKo}을(를) 지니게 했어요.`);
            },
          }, [itemImg(item, 22), el('span', { text: item.nameKo }), el('span', { className: 'pk-muted', text: `×${cnt}` })]))
        : el('div', { className: 'pk-pcx-card-empty pk-muted', text: '가방에 지니게 할 도구가 없습니다.' })) : null,
    ]);
  }

  function paintDetail() {
    const mon = selected;
    const loc = locate(mon);
    if (!mon || !loc) {
      detailEl.replaceChildren(el('div', { className: 'pk-pcx-card' }, [
        el('div', { className: 'pk-pcx-card-empty', text: '포켓몬을 선택하면 정보가 표시됩니다.' }),
      ]));
      return;
    }
    const keepScroll = detailEl.querySelector('.pk-pcx-bag')?.scrollTop || 0;
    const sp = getSpecies(db, monKey(mon));
    const ability = getAbility(db, mon.ability || sp?.abilities?.[0]);
    const nature = getNatureObj(db, mon.nature);

    const head = el('div', { className: 'pk-pcx-ihead' }, [
      ballIcon(),
      el('strong', { className: 'pk-pcx-monname', text: nameOf(mon) }),
      genderBadge(mon.gender),
      mon.shiny === true ? el('span', { className: 'pk-pcx-ishiny', title: '이로치', 'aria-label': '이로치', text: '★' }) : null,
      el('div', { className: 'pk-pcx-marks', role: 'group', 'aria-label': '마킹' }, MARK_GLYPHS.map((g, i) => el('button', {
        type: 'button',
        className: `pk-pcx-mark ${mon.markings?.[i] === true ? 'is-on' : ''}`,
        disabled: loc.area === 'bank',
        'aria-pressed': String(mon.markings?.[i] === true),
        'aria-label': `${MARK_KO[i]} 마킹`,
        dataset: { pkPcMark: i },
        text: g,
        onClick: (e) => {
          const at = locate(mon);
          const res = at ? toggleMonMarking(rs, at, i) : { ok: false };
          if (!res.ok) return;
          e.currentTarget.classList.toggle('is-on', res.markings[i]);
          e.currentTarget.setAttribute('aria-pressed', String(res.markings[i]));
          onChange?.();
          // The tile's mini marking icon follows right away.
          if (loc.area === 'box' && loc.boxIdx === boxIdx && mode !== 'bank') {
            paintGrid();
            paintMarks();
          }
          if (filter.marking !== '') applyFilter();
        },
      }))),
    ]);

    const sub = el('div', { className: 'pk-pcx-isub' }, [
      el('div', { className: 'pk-pcx-isub-line' }, [
        el('span', { className: 'pk-pcx-species', text: sp?.nameKo || nameOf(mon) }),
        el('span', { className: 'pk-pcx-ilv', text: `Lv.${mon.level || 1}` }),
        el('span', { className: 'pk-pcx-inature', text: nature ? (nature.name_ko || nature.nameKo || '') : '' }),
        statusPill(mon.status),
        el('span', { className: 'pk-pcx-iwhere', text: whereOf(loc) }),
      ]),
      el('div', { className: 'pk-pcx-itypes' }, (sp?.types || []).map((t) => typeBadge(db, t))),
    ]);

    const actions = detailActions(mon, loc).filter(Boolean);
    const info = mode === 'item' ? [] : [
      evCard(db, mon),
      moveList(db, mon, { canDrag: loc.area !== 'bank', variant: 'pc' }),
      abilityPill(ability),
    ];

    detailEl.replaceChildren(el('div', { className: 'pk-pcx-card', dataset: { pkPcDetail: loc.area } }, [
      head,
      sub,
      ...info,
      heldSection(mon, loc),
      actions.length ? el('div', { className: 'pk-pcx-actions' }, actions) : null,
    ]));
    const bagList = detailEl.querySelector('.pk-pcx-bag');
    if (bagList) bagList.scrollTop = keepScroll;
  }

  refresh();

  // Escape steps back one layer at a time (drag → confirmation → detail → open list → filter → multi select) before closing.
  backdrop.pkEscape = () => {
    if (dnd.cancel()) return true;
    if (confirmClose) confirmClose();
    else if (detailLayer) closeDetailLayer();
    else if (subPanel) toggleSub(subPanel);
    else if (multi) {
      endMulti();
      refresh();
    } else return false;
    return true;
  };
  return backdrop;
}

// ---------------------------------------------------------------------------
// 7. Pokedex (Sinnoh 210 + extra caught forms)
// ---------------------------------------------------------------------------

const GROWTH_KO = {
  slow: '느림',
  medium: '보통',
  fast: '빠름',
  'medium-slow': '조금 느림',
  'slow-then-very-fast': '불규칙',
  'fast-then-very-slow': '변동',
};

/** Official category (e.g. 어린잎포켓몬); falls back to the rarity class. */
function dexClassKo(sp) {
  if (sp?.genusKo) return sp.genusKo;
  if (sp?.isMythical) return '환상의 포켓몬';
  if (sp?.isLegendary) return '전설의 포켓몬';
  return '일반 포켓몬';
}

/** Fallback entry for species without an official text, composed only from recorded data (types, abilities, evolution, capture rate). */
function dexSummaryKo(db, sp) {
  const types = (sp.types || []).map((t) => getTypeKo(db, t)).join('·');
  const abilities = (sp.abilities || []).map((slug) => getAbility(db, slug)?.nameKo || slug).join(' / ');
  const parts = [`${types} 타입 포켓몬.`];
  if (abilities) parts.push(`특성은 ${abilities}.`);
  const evos = (sp.evolutions || []).map((ev) => {
    const to = getSpecies(db, ev.toKey)?.nameKo;
    if (!to) return null;
    if (ev.item) return `${getItem(db, ev.item)?.nameKo || ev.item}(으)로 ${to}`;
    if (ev.minLevel) return `Lv.${ev.minLevel}에 ${to}`;
    if (ev.happiness) return `친밀도가 높으면 ${to}`;
    return `특수한 조건으로 ${to}`;
  }).filter(Boolean);
  parts.push(evos.length ? `${evos.join(', ')}(으)로 진화한다.` : '더 진화하지 않는다.');
  parts.push(`포획률 ${sp.captureRate ?? '-'} · 성장 ${GROWTH_KO[sp.growthRate] || sp.growthRate || '-'}.`);
  return parts.join(' ');
}

/** Species met or owned as shiny (`rs.shinySeen` is recorded when a shiny shows up in battle). */
function getShinyKeys(regionState) {
  const owned = [
    ...getParty(regionState),
    ...(regionState?.boxes || []).flat(),
    ...(regionState?.activeBattle?.enemySide?.team || []),
  ].filter((m) => m?.shiny === true).map(monKey);
  return new Set([...(regionState?.shinySeen || []).map(String), ...owned]);
}

/** Every bundled species (232, forms included) in National Dex order; the base form comes before its other forms. */
function getNationalOrder(db) {
  return Object.entries(getSpeciesMap(db))
    .map(([key, sp]) => ({ key, dexId: Number(sp?.dexId) || 9999, base: key === String(sp?.dexId) ? 0 : 1 }))
    .sort((a, b) => a.dexId - b.dexId || a.base - b.base || a.key.localeCompare(b.key))
    .map((e) => e.key);
}

// Session-only: the Pokédex opens on the list that was open last.
const dexMemory = { mode: 'sinnoh' };

export function renderPokedex(db, regionState, { devMode = false, onClose } = {}) {
  const { seen, caught } = getDexSets(regionState);
  const shinyKeys = getShinyKeys(regionState);
  let shinyView = false;
  const national = hasNationalDex(regionState, devMode);
  const sinnohOrder = getSinnohOrder(db);
  const nationalOrder = national ? getNationalOrder(db) : [];
  let dexMode = national && dexMemory.mode === 'national' ? 'national' : 'sinnoh';
  const keysFor = (m) => (m === 'national' ? nationalOrder : sinnohOrder);
  let allKeys = keysFor(dexMode);

  let filter = 'all';
  let query = '';
  let selectedKey = allKeys.find((k) => seen.has(k)) || allKeys[0] || null;

  const countFor = (m) => {
    const keys = keysFor(m);
    return {
      seen: keys.filter((k) => seen.has(k)).length,
      caught: keys.filter((k) => caught.has(k)).length,
      total: keys.length || (m === 'national' ? 232 : 210),
    };
  };
  const ballUrl = `url("${assetUrl('ui/party/member_ball.png')}")`;
  const dexLabel = (m) => (m === 'national' ? '전국 도감' : '신오 도감');
  const subtitleFor = (m) => {
    const c = countFor(m);
    return `발견 ${c.seen} / ${c.total} · 포획 ${c.caught} / ${c.total}`;
  };

  const searchInput = el('input', {
    type: 'search',
    className: 'pk-input',
    placeholder: '이름 또는 번호 검색 (예: 모부기, Garchomp, 1)',
    'aria-label': '도감 검색',
    onInput: (e) => {
      query = e.target.value.trim().toLowerCase();
      renderList();
    },
  });

  const filterBar = el('div', { className: 'pk-tabs' });
  const listEl = el('div', { className: 'pk-dexx-list' });
  const detailEl = el('div', { className: 'pk-dexx-detail' });
  const rowByKey = new Map();

  const FILTERS = [
    ['all', '전체'],
    ['seen', '발견'],
    ['caught', '포획'],
    ['unseen', '미발견'],
  ];

  function renderFilters() {
    filterBar.replaceChildren(...FILTERS.map(([id, label]) =>
      el('button', {
        type: 'button',
        className: `pk-tab ${filter === id ? 'is-active' : ''}`,
        text: label,
        onClick: () => {
          filter = id;
          renderFilters();
          renderList();
        },
      }),
    ));
  }

  function selectKey(key, { reveal = false } = {}) {
    rowByKey.get(selectedKey)?.classList.remove('is-selected');
    selectedKey = key;
    shinyView = false;
    const row = rowByKey.get(key);
    row?.classList.add('is-selected');
    if (reveal && row) scrollChildIntoView(listEl, row);
    renderDetail();
  }

  function renderDetail() {
    detailEl.replaceChildren();
    const key = selectedKey;
    const sp = getSpecies(db, key);
    if (!sp) {
      detailEl.appendChild(el('div', { className: 'pk-empty', text: '도감 항목을 선택하세요.' }));
      return;
    }
    const isCaught = caught.has(key);
    const isSeen = seen.has(key);
    const noText = dexMode === 'sinnoh' && sp.sinnohNo
      ? `No.${String(sp.sinnohNo).padStart(3, '0')}`
      : `전국 No.${String(sp.dexId).padStart(3, '0')}`;
    const known = isSeen || isCaught;

    const canShiny = known && (devMode || shinyKeys.has(String(key)));
    const shinyOn = canShiny && shinyView;
    const hasShinyArt = SHINY_SPRITE_KEYS.has(String(key));

    const stage = el('div', { className: `pk-dexx-stage ${known && !isCaught ? 'is-seen' : ''}`, dataset: { pkDexShiny: shinyOn ? '1' : null } }, [
      shinyOn ? el('span', { className: 'pk-shiny-star pk-dexx-shinymark', 'aria-hidden': 'true', text: '★' }) : null,
      known
        ? fluidSprite(monSprite(db, { key, shiny: shinyOn }, 'front', 96), 'pk-dexx-big')
        : fluidSprite(makeImg('ui/pokedex/unseen_icon.png', '미발견', { size: 64, pixel: true }), 'pk-dexx-unseen'),
    ]);

    const head = el('div', { className: 'pk-dexx-head' }, [
      el('div', { className: 'pk-row-between', style: { gap: '6px' } }, [
        el('span', { className: 'pk-dexx-no', text: noText }),
        el('span', {
          className: `pk-pill ${isCaught ? 'pk-pill-good' : ''}`,
        }, [
          isCaught ? el('span', { className: 'pk-ball-mark pk-px', 'aria-hidden': 'true', style: { backgroundImage: ballUrl } }) : null,
          el('span', { text: isCaught ? '포획' : known ? '발견' : '미발견' }),
        ]),
      ]),
      el('strong', { className: 'pk-dexx-name', text: known ? `${sp.nameKo}${sp.formKo ? ` (${sp.formKo})` : ''}` : '???' }),
      el('span', { className: 'pk-xs pk-muted', text: known ? (sp.nameEn || '') : '아직 발견하지 못한 포켓몬입니다.' }),
      el('div', { className: 'pk-row', style: { gap: '4px' } }, known ? (sp.types || []).map((t) => typePill(db, t)) : []),
      canShiny
        ? el('button', {
            type: 'button',
            className: 'pk-btn pk-btn-sm pk-dexx-shinybtn',
            'aria-pressed': String(shinyOn),
            dataset: { pkDex: 'shiny' },
            text: shinyOn ? '★ 이로치 보는 중' : '★ 이로치 보기',
            onClick: () => {
              shinyView = !shinyView;
              renderDetail();
            },
          })
        : null,
      shinyOn && !hasShinyArt
        ? el('span', { className: 'pk-xs pk-muted', text: '전용 이로치 도트가 없어 배틀과 같은 모습으로 보여 줍니다.' })
        : null,
    ]);

    const facts = el('div', { className: 'pk-dexx-facts' }, [
      ['분류', isCaught ? dexClassKo(sp) : '???'],
      ['키', isCaught ? `${sp.heightM ?? '-'} m` : '??? m'],
      ['몸무게', isCaught ? `${sp.weightKg ?? '-'} kg` : '??? kg'],
    ].map(([k, v]) => el('div', { className: 'pk-dexx-fact' }, [
      el('span', { className: 'pk-xs pk-muted', text: k }),
      el('strong', { text: v }),
    ])));

    const bs = sp.baseStats || {};
    const bst = STAT_META.reduce((s, [k]) => s + Number(bs[k] || 0), 0);
    const statsEl = el('div', { className: 'pk-dexx-stats' }, [
      el('div', { className: 'pk-row-between pk-xs' }, [
        el('strong', { text: '종족값' }),
        el('span', { className: 'pk-muted', text: isCaught ? `합계 ${bst}` : '포획하면 공개' }),
      ]),
      ...STAT_META.map(([k, label]) => {
        const val = Number(bs[k] || 0);
        return el('div', { className: 'pk-dexx-stat' }, [
          el('span', { className: 'pk-muted', text: label }),
          el('div', { className: 'pk-bar-track' }, [
            el('div', {
              className: 'pk-bar-fill',
              style: { width: isCaught ? `${Math.min(100, Math.round((val / 160) * 100))}%` : '0%', backgroundColor: 'var(--brand)' },
            }),
          ]),
          el('span', { className: 'pk-dexx-stat-val', text: isCaught ? String(val) : '?' }),
        ]);
      }),
    ]);

    const desc = el('p', {
      className: 'pk-dexx-desc',
      text: isCaught
        ? (sp.flavorKo || dexSummaryKo(db, sp))
        : known
          ? '포획하면 분류·종족값·진화 정보가 도감에 기록됩니다.'
          : '만나면 모습과 타입이 도감에 기록됩니다.',
    });

    const evos = isCaught && Array.isArray(sp.evolutions) ? sp.evolutions.filter((ev) => getSpecies(db, ev.toKey)) : [];
    const evoRow = evos.length
      ? el('div', { className: 'pk-row', style: { gap: '4px' } }, evos.map((ev) => el('button', {
          type: 'button',
          className: 'pk-btn pk-btn-sm',
          text: `→ ${getSpecies(db, ev.toKey).nameKo}`,
          onClick: () => selectKey(ev.toKey, { reveal: true }),
        })))
      : null;

    detailEl.append(
      el('div', { className: 'pk-dexx-top' }, [stage, head]),
      facts,
      statsEl,
      desc,
    );
    if (evoRow) detailEl.appendChild(evoRow);
  }

  function renderList() {
    listEl.replaceChildren();
    rowByKey.clear();
    const filtered = allKeys.filter((key) => {
      const sp = getSpecies(db, key);
      if (!sp) return false;
      const isCaught = caught.has(key);
      const isSeen = seen.has(key);
      if (filter === 'seen' && !isSeen) return false;
      if (filter === 'caught' && !isCaught) return false;
      if (filter === 'unseen' && isSeen) return false;
      if (!query) return true;
      const noStr = dexMode === 'sinnoh' && sp.sinnohNo ? String(sp.sinnohNo) : String(sp.dexId || '');
      const matchSeen = isSeen && (
        (sp.nameKo || '').toLowerCase().includes(query) ||
        (sp.nameEn || '').toLowerCase().includes(query)
      );
      return matchSeen || noStr.includes(query) || noStr.padStart(3, '0').includes(query);
    });

    if (!filtered.length) {
      listEl.appendChild(el('div', { className: 'pk-empty', text: '조건에 맞는 포켓몬이 없습니다.' }));
      return;
    }

    for (const key of filtered) {
      const sp = getSpecies(db, key);
      const isCaught = caught.has(key);
      const isSeen = seen.has(key);
      const noText = String(dexMode === 'sinnoh' && sp.sinnohNo ? sp.sinnohNo : sp.dexId).padStart(3, '0');
      const row = el('button', {
        type: 'button',
        className: `pk-dexx-row ${!isSeen ? 'is-unseen' : isCaught ? 'is-caught' : 'is-seen'} ${selectedKey === key ? 'is-selected' : ''}`,
        dataset: { pkDexKey: key },
        onClick: () => selectKey(key),
      }, [
        el('span', { className: 'pk-dexx-no', text: noText }),
        isSeen
          ? makeImg(sp.sprites?.box || `pokemon/box/${key}.png`, sp.nameKo, { size: 32, pixel: true })
          : makeImg('ui/pokedex/unseen_icon.png', '', { size: 24, pixel: true, cls: 'pk-dexx-row-unseen' }),
        el('span', { className: 'pk-dexx-row-name', text: isSeen ? sp.nameKo : '???' }),
        isCaught
          ? el('span', { className: 'pk-ball-mark pk-px', title: '포획함', role: 'img', 'aria-label': '포획함', style: { backgroundImage: ballUrl } })
          : null,
      ]);
      rowByKey.set(key, row);
      listEl.appendChild(row);
    }
  }

  const bannerEl = el('div', { className: 'pk-dexx-banner' });

  function setDexMode(next) {
    if (dexMode === next) return;
    dexMode = next;
    dexMemory.mode = next;
    allKeys = keysFor(dexMode);
    if (!allKeys.includes(selectedKey)) selectedKey = allKeys.find((k) => seen.has(k)) || allKeys[0] || null;
    shinyView = false;
    paintBanner();
    renderList();
    renderDetail();
    scrollChildIntoView(listEl, rowByKey.get(selectedKey));
  }

  function paintBanner() {
    const c = countFor(dexMode);
    const head = national
      ? el('div', { className: 'pk-dexx-modes', role: 'group', 'aria-label': '도감 종류' }, ['sinnoh', 'national'].map((m) => el('button', {
          type: 'button',
          className: `pk-dexx-mode ${dexMode === m ? 'is-active' : ''}`,
          'aria-pressed': String(dexMode === m),
          dataset: { pkDexMode: m },
          text: dexLabel(m),
          onClick: () => setDexMode(m),
        })))
      : el('strong', { text: '신오 도감' });
    bannerEl.replaceChildren(
      makeImg('ui/pokedex/banner.png', '', { size: 20, pixel: true }),
      head,
      el('span', { className: 'pk-pill', dataset: { pkDexCount: 'seen' }, text: `발견 ${c.seen}` }),
      el('span', { className: 'pk-pill pk-pill-good', dataset: { pkDexCount: 'caught' } }, [
        el('span', { className: 'pk-ball-mark pk-px', 'aria-hidden': 'true', style: { backgroundImage: ballUrl } }),
        el('span', { text: `포획 ${c.caught}` }),
      ]),
      ...(national ? [] : [el('span', { className: 'pk-dexx-lockhint', dataset: { pkDexLock: '1' } }, [iconLock(12), el('span', { text: '전당 등록 후 전국도감 해금' })])]),
    );
    const titleEl = panel?.querySelector('.pk-modal-title');
    const subEl = panel?.querySelector('.pk-modal-sub');
    if (titleEl) titleEl.textContent = dexLabel(dexMode);
    if (subEl) subEl.textContent = subtitleFor(dexMode);
  }

  let panel = null;
  renderFilters();
  renderList();
  renderDetail();

  const modal = createModal({
    name: 'pokedex',
    title: dexLabel(dexMode),
    subtitle: subtitleFor(dexMode),
    size: 'pk-modal-lg',
    onClose,
    bodyChildren: [
      el('div', { className: 'pk-dexx-bar' }, [
        bannerEl,
        el('div', { className: 'pk-dexx-search' }, [searchInput]),
        filterBar,
      ]),
      el('div', { className: 'pk-dexx' }, [listEl, detailEl]),
    ],
  });
  panel = modal.panel;
  paintBanner();
  return modal.backdrop;
}

// ---------------------------------------------------------------------------
// 8. Trainer Card (8 Badges on authentic Pt Badge Case + HoF)
// ---------------------------------------------------------------------------

function cardRank(badgeCount, cleared) {
  if (cleared) return { cls: 'rank-black', label: '신오 챔피언' };
  if (badgeCount >= 8) return { cls: 'rank-gold', label: '골드 카드' };
  if (badgeCount >= 6) return { cls: 'rank-silver', label: '실버 카드' };
  if (badgeCount >= 3) return { cls: 'rank-bronze', label: '브론즈 카드' };
  return { cls: 'rank-normal', label: '도전자' };
}

export function renderTrainerCard(db, regionState, { onClose } = {}) {
  const badges = getRules(db).badges || [];
  const badgeCount = getBadgeCount(regionState);
  const cleared = Boolean(regionState?.championCleared);
  const rank = cardRank(badgeCount, cleared);
  const gender = getPlayerGender(regionState);
  const name = getPlayerName(regionState);
  const dexCaught = getDexSets(regionState).caught.size;

  const badgeCaption = el('div', { className: 'pk-xs pk-muted', style: { textAlign: 'center', minHeight: '18px' }, text: '배지를 눌러 관장 정보를 확인하세요.' });

  const badgeCase = el('div', { className: 'pk-badge-case' }, [
    makeImg('ui/badge_case.png', '신오 배지 케이스', { cls: 'pk-map-img', pixel: true }),
  ]);

  badges.slice(0, 8).forEach((badge, i) => {
    const slot = BADGE_SLOTS[i];
    if (!slot) return;
    const earned = hasBadge(regionState, badge);
    badgeCase.appendChild(el('button', {
      type: 'button',
      className: `pk-badge-slot-btn ${earned ? 'is-earned' : 'is-missing'}`,
      style: {
        left: `${(slot.x / 256) * 100}%`,
        top: `${(slot.y / 192) * 100}%`,
        width: `${(slot.w / 256) * 100}%`,
        height: `${(slot.w / 192) * 100}%`,
      },
      'aria-label': badge.nameKo,
      onClick: () => {
        badgeCaption.textContent = earned
          ? `${badge.nameKo} · ${badge.cityKo} 관장 ${badge.leaderNameKo} (레벨 캡 ${badge.levelCap})`
          : `미획득 배지 · ${badge.cityKo} 관장 ${badge.leaderNameKo} 격파 시 획득`;
      },
    }, [makeImg(badge.icon || `ui/badge_${badge.index}.png`, badge.nameKo, { pixel: true })]));
  });

  const stats = [
    ['보유 금액', formatMoney(getMoney(regionState))],
    ['승리 배틀', `${getWonBattles(regionState)}회`],
    ['총 배틀 턴', `${getTotalTurns(regionState)}턴`],
    ['사용 학습 포인트', `${getPointsSpent(regionState)}P`],
    ['도감 포획', `${dexCaught}마리`],
    ['획득 배지', `${badgeCount} / 8`],
  ];

  const cardEl = el('div', { className: `pk-tcard ${rank.cls}` }, [
    el('div', { className: 'pk-stack', style: { gap: '10px', minWidth: '0' } }, [
      el('div', { className: 'pk-row-between' }, [
        el('div', { className: 'pk-stack', style: { gap: '2px' } }, [
          el('strong', { text: name, style: { fontSize: '20px' } }),
          el('span', { className: 'pk-xs pk-muted', text: `${regionNameKo(regionState?.regionId || 'sinnoh')} · ${rank.label}` }),
        ]),
        el('span', { className: `pk-pill ${cleared ? 'pk-pill-good' : ''}`, text: cleared ? '챔피언' : '도전자' }),
      ]),
      el('div', { className: 'pk-tcard-stats' }, stats.map(([label, value]) =>
        el('div', { className: 'pk-stack', style: { gap: '1px' } }, [
          el('span', { className: 'pk-xs pk-muted', text: label }),
          el('strong', { text: value, style: { fontSize: '14px' } }),
        ]),
      )),
    ]),
    el('div', { style: { display: 'flex', justifyContent: 'center' } }, [
      trainerImg(gender === 'female' ? 'female_front' : 'male_front', name, 108),
    ]),
  ]);

  const rawHof = regionState?.hallOfFame || regionState?.hofHistory || regionState?.hof || [];
  const hofList = Array.isArray(rawHof) ? rawHof : [];
  const hofEl = el('div', { className: 'pk-stack', style: { gap: '8px' } }, [
    el('strong', { text: '전당 등록 기록', style: { fontSize: '14px' } }),
  ]);

  if (!hofList.length) {
    hofEl.appendChild(el('div', { className: 'pk-empty', text: '아직 전당 등록 기록이 없습니다.' }));
  } else {
    hofList.slice().reverse().forEach((entry, idx) => {
      const partyArr = Array.isArray(entry) ? entry : (entry?.party || []);
      const rawDate = entry?.clearedAt || entry?.date || '';
      const formatted = typeof rawDate === 'number'
        ? new Date(rawDate).toLocaleDateString('ko-KR')
        : rawDate ? String(rawDate).slice(0, 10) : '';
      hofEl.appendChild(el('div', { className: 'pk-card-sub pk-stack', style: { gap: '6px' } }, [
        el('div', { className: 'pk-row-between pk-xs pk-muted' }, [
          el('strong', { text: `${hofList.length - idx}회차 챔피언`, style: { color: 'var(--ink)' } }),
          el('span', { text: formatted }),
        ]),
        el('div', { className: 'pk-row', style: { gap: '8px' } }, partyArr.map((mon) =>
          el('div', { className: 'pk-row', style: { gap: '4px' } }, [
            monSprite(db, mon, 'box', 32),
            el('span', { className: 'pk-xs', text: `${monName(db, mon)} Lv.${mon.level || 1}` }),
          ]),
        )),
      ]));
    });
  }

  const { backdrop } = createModal({
    name: 'trainer-card',
    title: '트레이너 카드',
    subtitle: `${badgeCount}/8 배지`,
    size: 'pk-modal-md',
    onClose,
    bodyChildren: [
      cardEl,
      el('div', { className: 'pk-stack', style: { gap: '6px' } }, [
        el('strong', { text: '배지 케이스', style: { fontSize: '14px' } }),
        badgeCase,
        badgeCaption,
      ]),
      hofEl,
    ],
  });
  return backdrop;
}

// ---------------------------------------------------------------------------
// 9. Friendly Shop (Buy / Sell + Premier Ball x10 bonus)
// ---------------------------------------------------------------------------

/** Buy / sell panel shared by the Friendly Shop modal and the Pokémon Center's shop tab. */
function buildShopPanel(db, regionState, stock, { onBuy, onSell } = {}) {
  let tab = 'buy';
  const buyQtys = new Map();
  const sellQtys = new Map();

  const moneyEl = el('span', { className: 'pk-pill', text: `보유 금액: ${formatMoney(getMoney(regionState))}` });
  const tabsEl = el('div', { className: 'pk-tabs' });
  const listEl = el('div', { className: 'pk-item-list' });

  const buyEntries = (Array.isArray(stock) ? stock : [])
    .map((entry) => {
      const slug = typeof entry === 'string' ? entry : entry?.slug;
      const item = getItem(db, slug);
      if (!item) return null;
      const price = Number(entry?.price ?? item.buyPrice ?? 0);
      return price > 0 ? { slug, price, item } : null;
    })
    .filter(Boolean);

  /** Refreshes the list in place once the purchase/sale has been saved (the modal may be gone by then). */
  function afterTrade(result) {
    if (result && typeof result.then === 'function') {
      result.then(() => {
        if (listEl.isConnected) renderList();
      }, () => {});
    }
  }

  function renderTabs() {
    tabsEl.replaceChildren(
      el('button', {
        type: 'button',
        className: `pk-tab ${tab === 'buy' ? 'is-active' : ''}`,
        text: '구매',
        onClick: () => { tab = 'buy'; renderTabs(); renderList(); },
      }),
      el('button', {
        type: 'button',
        className: `pk-tab ${tab === 'sell' ? 'is-active' : ''}`,
        text: '판매',
        onClick: () => { tab = 'sell'; renderTabs(); renderList(); },
      }),
    );
  }

  function renderList() {
    listEl.replaceChildren();
    const money = getMoney(regionState);
    moneyEl.textContent = `보유 금액: ${formatMoney(money)}`;

    if (tab === 'buy') {
      if (!buyEntries.length) {
        listEl.appendChild(el('div', { className: 'pk-empty', text: '현재 구매 가능한 도구가 없습니다.' }));
        return;
      }
      for (const { slug, price, item } of buyEntries) {
        const qty = buyQtys.get(slug) || 1;
        const total = price * qty;
        const canAfford = money >= total;
        const ownedCount = Number(regionState?.bag?.[slug] || 0);
        const qtyGroup = el('div', { className: 'pk-qty-group' }, [1, 5, 10].map((n) =>
          el('button', {
            type: 'button',
            className: `pk-qty-btn ${qty === n ? 'is-active' : ''}`,
            text: String(n),
            onClick: () => { buyQtys.set(slug, n); renderList(); },
          }),
        ));

        listEl.appendChild(el('div', { className: 'pk-item-row' }, [
          itemImg(item, 36),
          el('div', { className: 'pk-item-info' }, [
            el('div', { className: 'pk-row', style: { gap: '6px' } }, [
              el('strong', { text: item.nameKo }),
              el('span', { className: 'pk-xs pk-muted', text: `${formatMoney(price)}` }),
              ownedCount > 0 ? el('span', { className: 'pk-xs pk-muted', text: `(보유 ${ownedCount})` }) : null,
            ]),
            el('span', { className: 'pk-xs pk-muted', text: item.effectKo || '' }),
            slug === 'poke-ball'
              ? el('span', { className: 'pk-xs', style: { color: 'var(--brand)', fontWeight: '600' }, text: '몬스터볼 10개 구매 시 프레미어볼 +1 증정!' })
              : null,
          ]),
          el('div', { className: 'pk-item-actions' }, [
            qtyGroup,
            el('button', {
              type: 'button',
              className: 'pk-btn pk-btn-sm pk-btn-primary',
              disabled: !canAfford || typeof onBuy !== 'function',
              text: `${formatMoney(total)} 구매`,
              onClick: () => afterTrade(onBuy?.(slug, qty, total)),
            }),
          ]),
        ]));
      }
      return;
    }

    const bag = regionState?.bag || {};
    const sellEntries = Object.entries(bag)
      .filter(([, count]) => Number(count) > 0)
      .map(([slug, count]) => {
        const item = getItem(db, slug);
        if (!item) return null;
        const unitSell = Number(item.sellPrice ?? Math.floor(Number(item.buyPrice || 0) / 2));
        return unitSell > 0 ? { slug, count: Number(count), unitSell, item } : null;
      })
      .filter(Boolean);

    if (!sellEntries.length) {
      listEl.appendChild(el('div', { className: 'pk-empty', text: '판매할 수 있는 도구가 없습니다.' }));
      return;
    }

    for (const { slug, count, unitSell, item } of sellEntries) {
      const sel = sellQtys.get(slug) || 1;
      const qty = sel === 'all' ? count : Math.min(count, Number(sel));
      const total = unitSell * qty;
      const qtyGroup = el('div', { className: 'pk-qty-group' }, [
        [1, '1'],
        [5, '5'],
        ['all', '전체'],
      ].map(([v, label]) =>
        el('button', {
          type: 'button',
          className: `pk-qty-btn ${sel === v ? 'is-active' : ''}`,
          text: label,
          onClick: () => { sellQtys.set(slug, v); renderList(); },
        }),
      ));

      listEl.appendChild(el('div', { className: 'pk-item-row' }, [
        itemImg(item, 36),
        el('div', { className: 'pk-item-info' }, [
          el('div', { className: 'pk-row', style: { gap: '6px' } }, [
            el('strong', { text: item.nameKo }),
            el('span', { className: 'pk-pill', text: `×${count}` }),
          ]),
          el('span', { className: 'pk-xs pk-muted', text: `판매가 개당 ${formatMoney(unitSell)} (50%)` }),
        ]),
        el('div', { className: 'pk-item-actions' }, [
          qtyGroup,
          el('button', {
            type: 'button',
            className: 'pk-btn pk-btn-sm',
            disabled: typeof onSell !== 'function',
            text: `+${formatMoney(total)} 판매`,
            onClick: () => afterTrade(onSell?.(slug, qty, total)),
          }),
        ]),
      ]));
    }
  }

  renderTabs();
  renderList();
  return { moneyEl, tabsEl, listEl };
}

export function renderShop(db, regionState, stock, { onBuy, onSell, onClose } = {}) {
  const { moneyEl, tabsEl, listEl } = buildShopPanel(db, regionState, stock, { onBuy, onSell });

  const { backdrop } = createModal({
    name: 'shop',
    title: '프렌들리숍',
    size: 'pk-modal-lg',
    onClose,
    bodyChildren: [
      el('div', { className: 'pk-card-sub pk-row-between' }, [
        el('div', { className: 'pk-row', style: { gap: '10px' } }, [
          trainerImg('nurse', '간호순', 48),
          el('div', { className: 'pk-stack', style: { gap: '2px' } }, [
            el('strong', { text: '어서 오세요! 무엇을 도와드릴까요?' }),
            el('span', { className: 'pk-xs pk-muted', text: '배지가 늘어날수록 더 다양한 볼과 회복 도구가 입고됩니다.' }),
          ]),
        ]),
        moneyEl,
      ]),
      tabsEl,
      listEl,
    ],
  });
  return backdrop;
}

// ---------------------------------------------------------------------------
// 9b. Pokémon Center (towns · cities · Pokémon League): nurse + heal tab + Friendly Shop tab
// ---------------------------------------------------------------------------

function monNeedsHeal(mon) {
  const { cur, max } = monHp(mon);
  if (cur < max || mon?.status) return true;
  return (mon?.moves || []).some((m) => m && typeof m === 'object' && Number(m.pp ?? 0) < Number(m.maxPp ?? m.pp ?? 0));
}

export function renderPokemonCenter(db, regionState, stock, {
  tab: initialTab = 'heal',
  locationKo = '',
  healCost = 5,
  devMode = false,
  getPoints,
  onHeal,
  onBuy,
  onSell,
  onClose,
} = {}) {
  let tab = initialTab === 'shop' ? 'shop' : 'heal';
  let healing = false;
  const cost = Math.max(0, Math.floor(Number(healCost) || 0));
  const costLabel = `${cost} P`;

  const shop = buildShopPanel(db, regionState, stock, { onBuy, onSell });
  const nurseLine = el('strong', { className: 'pk-center-line' });
  const nurseSub = el('span', { className: 'pk-xs pk-muted' });
  const pointsEl = el('span', { className: 'pk-pill' });
  const tabsEl = el('div', { className: 'pk-tabs pk-center-tabs', role: 'tablist' });
  const paneEl = el('div', { className: 'pk-center-pane' });

  // --- Heal tab (rows are built once and updated in place so the HP bars glide instead of popping)
  const partyEl = el('div', { className: 'pk-center-party' });
  const rows = getParty(regionState).map((mon) => {
    const fill = el('div', { className: 'pk-hp-fill' });
    const hpText = el('span', { className: 'pk-xs pk-muted' });
    const statusSlot = el('span', { className: 'pk-center-status' });
    partyEl.appendChild(el('div', { className: 'pk-center-mon' }, [
      monSprite(db, mon, 'box', 36),
      el('div', { className: 'pk-center-mon-info' }, [
        el('div', { className: 'pk-row-between', style: { flexWrap: 'nowrap' } }, [
          el('span', { className: 'pk-center-mon-name' }, [
            el('strong', { text: monName(db, mon) }),
            shinyStar(mon),
            el('span', { className: 'pk-xs pk-muted', text: ` Lv.${mon?.level ?? 1}` }),
          ]),
          statusSlot,
        ]),
        el('div', { className: 'pk-hp-track' }, [fill]),
        hpText,
      ]),
    ]));
    return { mon, fill, hpText, statusSlot };
  });
  if (!rows.length) {
    partyEl.appendChild(el('div', { className: 'pk-empty', text: '아직 함께하는 포켓몬이 없어요.' }));
  }
  const healBtn = el('button', {
    type: 'button',
    className: 'pk-btn pk-btn-primary pk-center-heal-btn',
    dataset: { pkAction: 'center-heal' },
    onClick: async () => {
      if (healing || typeof onHeal !== 'function') return;
      healing = true;
      syncHeal();
      let res = null;
      try {
        res = await onHeal();
      } finally {
        healing = false;
      }
      if (!paneEl.isConnected) return;
      syncHeal(res);
    },
  });
  const healPane = el('div', { className: 'pk-center-heal' }, [partyEl, healBtn]);

  function syncHeal(result) {
    let needs = false;
    for (const r of rows) {
      const { cur, max, pct } = monHp(r.mon);
      r.fill.className = `pk-hp-fill ${hpFillClass(pct)}`;
      r.fill.style.width = `${pct}%`;
      r.hpText.textContent = `HP ${cur} / ${max}`;
      const fainted = cur <= 0;
      const pill = fainted ? statusPill('fnt') : (r.mon?.status ? statusPill(r.mon.status) : null);
      r.statusSlot.replaceChildren(...(pill ? [pill] : []));
      if (monNeedsHeal(r.mon)) needs = true;
    }
    const points = Math.max(0, Math.floor(Number(getPoints?.() ?? 0)));
    pointsEl.textContent = devMode ? '★ DEV · 0 P' : `★ ${points.toLocaleString('ko-KR')} P`;
    healBtn.disabled = healing || !rows.length || !needs;
    healBtn.textContent = !rows.length
      ? '회복할 포켓몬이 없어요'
      : !needs
        ? '모두 건강해요'
        : `포켓몬을 쉬게 하기 · ${costLabel}`;
    if (tab !== 'heal') return;
    if (result?.ok) {
      nurseLine.textContent = '오래 기다리셨습니다! 맡겨 주신 포켓몬이 모두 건강해졌어요.';
      nurseSub.textContent = '또 이용해 주세요!';
    } else if (result && result.ok === false) {
      nurseLine.textContent = result.msg || `회복에는 학습 포인트 ${costLabel}가 필요해요.`;
      nurseSub.textContent = '카드 학습으로 포인트를 모은 뒤 다시 들러 주세요.';
    } else {
      nurseLine.textContent = '안녕하세요! 포켓몬센터입니다. 포켓몬을 쉬게 해 드릴까요?';
      nurseSub.textContent = devMode
        ? '개발자 모드에서는 포인트가 들지 않아요.'
        : `회복 한 번에 학습 포인트 ${costLabel}가 들어요.`;
    }
  }

  function renderTabs() {
    tabsEl.replaceChildren(...[
      ['heal', `회복 (${costLabel})`],
      ['shop', '프렌들리숍'],
    ].map(([id, label]) => el('button', {
      type: 'button',
      className: `pk-tab ${tab === id ? 'is-active' : ''}`,
      role: 'tab',
      'aria-selected': tab === id ? 'true' : 'false',
      dataset: { pkTab: id },
      text: label,
      onClick: () => {
        if (tab === id) return;
        tab = id;
        renderTabs();
        renderPane();
      },
    })));
  }

  function renderPane() {
    if (tab === 'heal') {
      paneEl.replaceChildren(healPane);
      syncHeal();
      return;
    }
    nurseLine.textContent = '프렌들리숍도 이곳에서 함께 이용하실 수 있어요.';
    nurseSub.textContent = '배지가 늘어날수록 더 다양한 볼과 회복 도구가 입고됩니다.';
    paneEl.replaceChildren(shop.tabsEl, shop.listEl);
  }

  renderTabs();
  renderPane();
  if (tab === 'shop') syncHeal();

  const { backdrop } = createModal({
    name: 'center',
    title: '포켓몬센터',
    subtitle: locationKo || '',
    size: 'pk-modal-lg',
    onClose,
    bodyChildren: [
      el('div', { className: 'pk-card-sub pk-center-nurse' }, [
        trainerImg('nurse', '간호순', 64),
        el('div', { className: 'pk-stack pk-center-nurse-text', style: { gap: '3px' } }, [
          el('span', { className: 'pk-xs pk-muted', text: '간호순' }),
          nurseLine,
          nurseSub,
        ]),
        el('div', { className: 'pk-center-wallet' }, [pointsEl, shop.moneyEl]),
      ]),
      tabsEl,
      paneEl,
    ],
  });
  return backdrop;
}

// ---------------------------------------------------------------------------
// 10. Move Learn Modal
// ---------------------------------------------------------------------------

export function renderMoveLearnModal(db, mon, newMoveSlug, { onReplace, onSkip } = {}) {
  const newMove = getMove(db, newMoveSlug);
  const existing = normalizeMoves(db, mon);

  const newCard = el('div', { className: 'pk-move-card is-new' }, [
    el('div', { className: 'pk-row-between' }, [
      el('div', { className: 'pk-row', style: { gap: '6px' } }, [
        el('span', { className: 'pk-pill pk-pill-good', text: '새 기술' }),
        el('strong', { text: newMove?.nameKo || newMoveSlug }),
      ]),
      newMove?.type ? typePill(db, newMove.type) : null,
    ]),
    el('div', { className: 'pk-row pk-xs pk-muted', style: { gap: '8px' } }, [
      el('span', { text: CATEGORY_KO[newMove?.category] || '-' }),
      el('span', { text: `위력 ${newMove?.power ?? '-'}` }),
      el('span', { text: `명중 ${newMove?.accuracy ?? '-'}` }),
      el('span', { text: `PP ${newMove?.pp ?? '-'}` }),
    ]),
    el('span', { className: 'pk-xs pk-muted', text: newMove?.descKo || '' }),
  ]);

  const existingGrid = el('div', { className: 'pk-move-grid' }, existing.map((m, idx) =>
    el('button', {
      type: 'button',
      className: 'pk-move-card is-pick',
      onClick: () => onReplace?.(idx),
    }, [
      el('div', { className: 'pk-row-between', style: { width: '100%', gap: '6px' } }, [
        el('strong', { text: m.info?.nameKo || m.slug }),
        m.info?.type ? typePill(db, m.info.type) : null,
      ]),
      el('div', { className: 'pk-row pk-xs pk-muted', style: { gap: '8px' } }, [
        el('span', { text: CATEGORY_KO[m.info?.category] || '-' }),
        el('span', { text: `위력 ${m.info?.power ?? '-'}` }),
        el('span', { text: `명중 ${m.info?.accuracy ?? '-'}` }),
        el('span', { text: `PP ${m.pp}/${m.maxPp}` }),
      ]),
      el('span', { className: 'pk-xs pk-muted', text: m.info?.descKo || '' }),
      el('span', { className: 'pk-xs', style: { color: 'var(--bad)', fontWeight: '650', marginTop: '2px' }, text: '이 기술을 잊고 배우기' }),
    ]),
  ));

  const { backdrop } = createModal({
    name: 'move-learn',
    title: '기술 배우기',
    subtitle: `${monName(db, mon)} · Lv.${mon?.level || 1}`,
    size: 'pk-modal-md',
    allowClose: true,
    onClose: onSkip,
    bodyChildren: [
      el('div', { className: 'pk-row', style: { gap: '10px' } }, [
        monSprite(db, mon, 'box', 48),
        el('span', {
          className: 'pk-small',
          text: `${monName(db, mon)}이(가) 새 기술을 배우려 합니다. 잊게 할 기술을 선택하세요.`,
        }),
      ]),
      newCard,
      existingGrid,
    ],
    footChildren: [
      el('button', {
        type: 'button',
        className: 'pk-btn',
        text: '배우지 않기',
        onClick: () => onSkip?.(),
      }),
    ],
  });
  return backdrop;
}

// ---------------------------------------------------------------------------
// 11. Evolution Modal
// ---------------------------------------------------------------------------

function evoFastAnim() {
  const win = globalThis.window;
  if (!win) return true;
  if (win.__pkFastAnim) return true;
  try {
    return Boolean(win.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches);
  } catch {
    return false;
  }
}

// Each entry is how long one silhouette stays up before swapping to the other: the swaps accelerate.
// An odd number of swaps ends on the evolved form.
const EVO_PULSE_MS = [460, 400, 340, 290, 240, 200, 165, 135, 110, 95, 85, 80, 80];

/**
 * DS (Gen 4) style evolution scene: sky-blue radial light stage, white glowing silhouettes that
 * swap faster and faster, a white flash, then the evolved Pokémon.
 * `onConfirm` applies the evolution (after the scene); `onCancel` stops it while it is still playing.
 */
export function renderEvolutionModal(db, mon, toKey, { onConfirm, onCancel } = {}) {
  const fromSp = getSpecies(db, monKey(mon));
  const toSp = getSpecies(db, toKey);
  const fromName = fromSp?.nameKo || monName(db, mon);
  const toName = toSp?.nameKo || String(toKey);
  const displayName = monName(db, mon);

  const fromImg = monSprite(db, mon, 'front', 160);
  fromImg.classList.add('pk-evo-mon', 'pk-evo-from');
  const toImg = makeImg(toSp?.sprites?.front || `pokemon/front/${String(toKey).replace('-', '_')}.png`, toName, { size: 160, pixel: true });
  toImg.classList.add('pk-evo-mon', 'pk-evo-to');

  const stars = [[12, 22], [27, 70], [40, 14], [63, 80], [76, 24], [88, 62], [52, 90], [8, 52]].map(([x, y], idx) =>
    el('span', {
      className: 'pk-evo-star',
      style: { left: `${x}%`, top: `${y}%`, animationDelay: `${(idx * 0.37).toFixed(2)}s` },
    }));
  const stageEl = el('div', { className: 'pk-evo-stage', dataset: { phase: 'intro', show: 'from' } }, [
    el('div', { className: 'pk-evo-rays' }),
    el('div', { className: 'pk-evo-glow' }),
    ...stars,
    fromImg,
    toImg,
    el('div', { className: 'pk-evo-flash' }),
  ]);
  const msgEl = el('p', {
    className: 'pk-evo-msg',
    role: 'status',
    text: `어라……? ${displayName}의 상태가……!`,
  });

  let done = false;
  let settled = false;
  const timers = new Set();
  const stop = () => {
    for (const id of timers) clearTimeout(id);
    timers.clear();
  };
  const later = (ms, fn) => {
    const id = setTimeout(() => {
      timers.delete(id);
      if (settled || !backdrop.isConnected) return;
      fn();
    }, ms);
    timers.add(id);
  };
  const cancel = () => {
    if (settled) return;
    settled = true;
    stop();
    onCancel?.();
  };
  const confirm = () => {
    if (settled) return;
    settled = true;
    stop();
    onConfirm?.();
  };

  const actionBtn = el('button', {
    type: 'button',
    className: 'pk-btn pk-evo-action',
    dataset: { pkEvo: 'cancel' },
    text: '진화 취소',
    onClick: () => (done ? confirm() : cancel()),
  });

  function finish() {
    done = true;
    stageEl.dataset.phase = 'done';
    stageEl.dataset.show = 'to';
    msgEl.textContent = `축하해요! ${displayName}은(는) ${toName}(으)로 진화했어요!`;
    actionBtn.textContent = '확인';
    actionBtn.dataset.pkEvo = 'confirm';
    actionBtn.classList.add('pk-btn-primary');
  }

  function pulse(idx) {
    if (idx >= EVO_PULSE_MS.length) {
      stageEl.dataset.phase = 'flash';
      later(380, finish);
      return;
    }
    const ms = EVO_PULSE_MS[idx];
    stageEl.style.setProperty('--pk-evo-step', `${ms}ms`);
    stageEl.dataset.show = stageEl.dataset.show === 'to' ? 'from' : 'to';
    later(ms, () => pulse(idx + 1));
  }

  if (evoFastAnim()) {
    // Reduced motion / fast animation: no pulsing — a short still moment (cancel stays possible), then the result.
    stageEl.dataset.phase = 'still';
    later(600, finish);
  } else {
    later(750, () => { stageEl.dataset.phase = 'glow'; });
    later(1200, () => {
      stageEl.dataset.phase = 'morph';
      pulse(0);
    });
  }

  const { backdrop } = createModal({
    name: 'evolution',
    title: '진화',
    subtitle: `${fromName} → ${toName}`,
    size: 'pk-modal-sm',
    allowClose: true,
    // Once the scene has finished the Pokémon has visibly evolved: closing then confirms it.
    onClose: () => (done ? confirm() : cancel()),
    bodyChildren: [stageEl, msgEl],
    footChildren: [actionBtn],
  });
  return backdrop;
}

// ---------------------------------------------------------------------------
// 12. Hall of Fame Modal
// ---------------------------------------------------------------------------

export function renderHallOfFameModal(db, regionState, { onContinue, onOpenRegions } = {}) {
  const rawHof = regionState?.hallOfFame || regionState?.hofHistory || regionState?.hof || [];
  const latest = Array.isArray(rawHof) && rawHof.length ? rawHof[rawHof.length - 1] : null;
  const party = Array.isArray(latest) ? latest : (Array.isArray(latest?.party) && latest.party.length ? latest.party : getParty(regionState));
  const gender = getPlayerGender(regionState);
  const name = getPlayerName(regionState);

  const partyGrid = el('div', { className: 'pk-hof-party' }, party.map((mon) =>
    el('div', { className: 'pk-hof-mon' }, [
      monSprite(db, mon, 'front', 64),
      el('strong', { style: { fontSize: '13px' } }, [monName(db, mon), shinyStar(mon)]),
      el('span', { className: 'pk-xs pk-muted', text: `Lv.${mon.level || 1}` }),
    ]),
  ));

  const { backdrop } = createModal({
    name: 'hall-of-fame',
    title: '신오지방 챔피언 등극!',
    subtitle: '전당 등록 완료',
    size: 'pk-modal-md',
    allowClose: Boolean(onContinue),
    onClose: onContinue,
    bodyChildren: [
      el('div', { className: 'pk-card-sub pk-row', style: { gap: '12px' } }, [
        trainerImg(gender === 'female' ? 'female_front' : 'male_front', name, 64),
        el('div', { className: 'pk-stack', style: { gap: '4px', minWidth: '0' } }, [
          el('strong', { text: `축하합니다, ${name} 챔피언!`, style: { fontSize: '16px' } }),
          el('span', { className: 'pk-xs pk-muted', text: '신오지방의 모든 시련을 넘어 전당에 이름을 새겼습니다.' }),
          el('span', { className: 'pk-pill pk-pill-good', style: { alignSelf: 'flex-start' }, text: '전국 PC(다른 지방 포켓몬 연동) 해금됨!' }),
        ]),
      ]),
      partyGrid,
    ],
    footChildren: [
      typeof onOpenRegions === 'function'
        ? el('button', {
            type: 'button',
            className: 'pk-btn',
            text: '지방 선택 허브',
            onClick: () => onOpenRegions(),
          })
        : null,
      el('button', {
        type: 'button',
        className: 'pk-btn pk-btn-primary',
        text: '포스트게임 계속하기',
        onClick: () => onContinue?.(),
      }),
    ],
  });
  return backdrop;
}

// ---------------------------------------------------------------------------
// 13. Developer panel (admin accounts only — the caller gates rendering)
// ---------------------------------------------------------------------------

export function renderDevPanel(db, regionState, {
  devMode = false,
  canSkipBattle = false,
  canGoBack = false,
  backLabel = '',
  onBack,
  onToggleDev,
  onJump,
  onToggleWild,
  onSkipBattle,
  onOpenTMs,
  onCreateMon,
  onClose,
} = {}) {
  const body = [];

  body.push(el('div', { className: 'pk-dev-section' }, [
    createPkSwitch({
      label: '개발자 모드',
      checked: devMode,
      dataAttr: 'dev-modal',
      title: '개발자 모드 켜기·끄기',
      onChange: (next) => onToggleDev?.(next),
    }),
    el('span', {
      className: 'pk-xs pk-muted',
      text: devMode
        ? '끄면 켜기 전 진행 상태로 그대로 돌아갑니다.'
        : '켜도 지금 진행 상태는 따로 보관되어 그대로 남습니다.',
    }),
    devMode
      ? el('div', { className: 'pk-row', style: { gap: '5px' } },
        ['Lv.100 이로치 아르세우스', '0 P', '원킬', '무적', 'PP 무한', '도구 ×999'].map((t) =>
          el('span', { className: 'pk-pill', text: t })))
      : null,
    devMode
      ? el('div', { className: 'pk-dev-line pk-dev-back-line' }, [
        el('button', {
          type: 'button',
          className: 'pk-btn',
          dataset: { pkDev: 'back' },
          disabled: !canGoBack || typeof onBack !== 'function',
          title: '직전 진행 상태로 되돌리기',
          text: '← 직전으로',
          onClick: () => onBack?.(),
        }),
        el('span', {
          className: 'pk-xs pk-muted',
          text: canGoBack
            ? `직전 진행 상태로 바로 돌아갑니다${backLabel ? ` (${backLabel} 전)` : ''}.`
            : '되돌릴 진행 기록이 아직 없어요.',
        }),
      ])
      : null,
  ]));

  if (devMode) {
    // --- Story jump
    const stages = db?.story?.stages || [];
    const stageSelect = el('select', {
      className: 'pk-input pk-dev-select',
      'aria-label': '이동할 스토리',
      dataset: { pkDev: 'stage-select' },
    }, stages.map((st, i) => el('option', {
      value: st.id,
      selected: st.id === regionState?.stageId,
      text: `${String(i + 1).padStart(2, '0')} · ${st.chapter ? `${st.chapter}장 ` : ''}${st.nameKo || st.id}`,
    })));
    if (regionState?.stageId) stageSelect.value = regionState.stageId;
    body.push(el('div', { className: 'pk-dev-section' }, [
      el('strong', { text: `스토리 이동 (${stages.length}개)` }),
      el('div', { className: 'pk-dev-line' }, [
        stageSelect,
        el('button', {
          type: 'button',
          className: 'pk-btn pk-btn-primary',
          dataset: { pkDev: 'jump' },
          text: '이동',
          onClick: () => onJump?.(stageSelect.value),
        }),
      ]),
    ]));

    // --- Battle tools
    const wildSwitch = createPkSwitch({
      label: '야생 조우 차단 (스프레이)',
      checked: regionState?.devNoWild === true,
      dataAttr: 'dev-spray',
      title: '켜 두면 야생 포켓몬이 나오지 않습니다 (스프레이를 쓰지 않아요)',
      onChange: async () => {
        wildSwitch.setChecked((await onToggleWild?.()) === true);
      },
    });
    body.push(el('div', { className: 'pk-dev-section' }, [
      el('strong', { text: '배틀' }),
      wildSwitch,
      el('div', { className: 'pk-dev-line pk-dev-line-2' }, [
        el('button', {
          type: 'button',
          className: 'pk-btn',
          dataset: { pkDev: 'skip-battle' },
          disabled: !canSkipBattle,
          title: canSkipBattle ? '지금 배틀을 바로 이깁니다' : '지금은 스킵할 배틀이 없어요',
          text: '배틀 스킵',
          onClick: () => onSkipBattle?.(),
        }),
        el('button', {
          type: 'button',
          className: 'pk-btn',
          dataset: { pkDev: 'open-tms' },
          text: '기술머신 ×999',
          onClick: () => onOpenTMs?.(),
        }),
      ]),
    ]));

    // --- Pokémon generator
    const speciesList = Object.values(getSpeciesMap(db))
      .filter((sp) => sp && sp.key != null)
      .sort((a, b) => (a.dexId || 0) - (b.dexId || 0) || String(a.key).localeCompare(String(b.key)));
    const speciesSelect = el('select', {
      className: 'pk-input pk-dev-select',
      'aria-label': '포켓몬 선택',
      dataset: { pkDev: 'species-select' },
    });
    function fillSpecies(q) {
      const query = String(q || '').trim().toLowerCase();
      const num = query.replace(/^(no\.?|#)/, '');
      const hits = speciesList.filter((sp) => {
        if (!query) return true;
        return String(sp.nameKo || '').toLowerCase().includes(query)
          || String(sp.nameEn || '').toLowerCase().includes(query)
          || String(sp.slug || '').toLowerCase().includes(query)
          || (/^\d+$/.test(num) && Number(sp.dexId) === Number(num));
      });
      speciesSelect.replaceChildren(...hits.map((sp) => el('option', {
        value: String(sp.key),
        text: `No.${String(sp.dexId ?? sp.key).padStart(3, '0')} ${sp.nameKo}${sp.formKo ? ` (${sp.formKo})` : ''} · ${sp.nameEn || sp.slug || ''}`,
      })));
      if (!hits.length) {
        speciesSelect.appendChild(el('option', { value: '', text: '검색 결과 없음' }));
      }
    }
    fillSpecies('');
    const searchInput = el('input', {
      type: 'search',
      className: 'pk-input',
      placeholder: '이름·영문·도감 번호',
      'aria-label': '포켓몬 검색',
      dataset: { pkDev: 'species-search' },
      onInput: (e) => fillSpecies(e.target.value),
    });
    const levelInput = el('input', {
      type: 'number',
      className: 'pk-input pk-dev-level',
      min: '1',
      max: '100',
      value: '50',
      'aria-label': '레벨',
      dataset: { pkDev: 'level' },
    });
    const shinyInput = el('input', { type: 'checkbox', dataset: { pkDev: 'shiny' } });
    const submit = (dest) => {
      const key = speciesSelect.value;
      if (!key) return;
      const lv = Math.max(1, Math.min(100, Math.floor(Number(levelInput.value) || 50)));
      levelInput.value = String(lv);
      onCreateMon?.({ key, level: lv, shiny: shinyInput.checked, dest });
    };
    body.push(el('div', { className: 'pk-dev-section' }, [
      el('strong', { text: '포켓몬 생성' }),
      el('div', { className: 'pk-dev-line' }, [searchInput, speciesSelect]),
      el('div', { className: 'pk-dev-line pk-dev-line-gen' }, [
        el('label', { className: 'pk-dev-field' }, [el('span', { className: 'pk-xs pk-muted', text: 'Lv.' }), levelInput]),
        el('label', { className: 'pk-dev-check' }, [shinyInput, el('span', {}, ['이로치 ', el('span', { className: 'pk-shiny-star', text: '★' })])]),
        el('button', {
          type: 'button',
          className: 'pk-btn pk-btn-primary',
          dataset: { pkDev: 'add-party' },
          text: '파티에 추가',
          onClick: () => submit('party'),
        }),
        el('button', {
          type: 'button',
          className: 'pk-btn',
          dataset: { pkDev: 'add-pc' },
          text: 'PC 박스에 추가',
          onClick: () => submit('pc'),
        }),
      ]),
    ]));
  }

  const { backdrop } = createModal({
    name: 'dev',
    title: 'DEV',
    subtitle: '관리자 전용',
    size: 'pk-modal-md',
    onClose,
    bodyChildren: [el('div', { className: 'pk-stack', style: { gap: '10px' } }, body)],
  });
  return backdrop;
}
