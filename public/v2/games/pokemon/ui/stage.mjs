import {
  assetUrl as assetUrlFn,
  el,
  getBallIcon as ballIconFn,
  getEnemyBaseMeta,
  getPokemonSprite,
  withLook,
  getSpriteBottomTrim,
  getSpriteTopTrim,
  isLargeSprite,
  getSpritePose,
  getTrainerSprite as trainerSpriteFn,
  loadImage,
  STATUS_LABELS,
} from './assets.mjs';
import { timedScene } from '../engine/clock.mjs';
import { lookOf } from '../engine/looks.mjs';
import { playerArt, regionOf } from '../engine/region.mjs';
import { keepScroll, nextPlate } from './battle_controls.mjs';
import { paintSea, createUnseen, cropTownMap, getTownMap, loadTownMap, locateOnMap, unseenOnMap } from './town_map.mjs';
import { playFly } from './pt_fly.mjs';
import { playFieldMove } from './pt_move.mjs';
import { shownGender } from './pt_kit.mjs';
import { openStartMenu } from './start_menu.mjs';
import { playShiny, SHINY_BURST_MS } from './shiny_show.mjs';


const WEATHER_LABELS = {
  sun: '쾌청',
  sunny: '쾌청',
  'harsh-sunlight': '쾌청',
  rain: '비',
  sand: '모래바람',
  sandstorm: '모래바람',
  hail: '싸라기눈',
  snow: '눈',
};

/** Kept up by an ability, for as long as its owner stays: no turns to tell. */
const STRONG_WEATHER_LABELS = { sun: '아주 강한 햇살', rain: '아주 강한 비', wind: '난기류' };

const TERRAIN_LABELS = {
  electric: '일렉트릭필드',
  grassy: '그래스필드',
  misty: '미스트필드',
  psychic: '사이코필드',
};

const STAT_SHORT_KO = {
  atk: '공',
  def: '방',
  spa: '특공',
  spd: '특방',
  spe: '스피드',
  acc: '명중',
  eva: '회피',
};

// Header repel badge: counts the trainers the active spray still skips (`실버 2명`).
const REPEL_SHORT_KO = {
  repel: '벌레',
  'super-repel': '실버',
  'max-repel': '골드',
};
const FIT_MIN_STAGE_H = 140; // smallest stage height (px) the fit-to-screen rule shrinks to
const FIT_MIN_CARD_W = FIT_MIN_STAGE_H * 1.6;
const FIT_MIN_STAGE_TALL_H = 106; // …and under a taller-than-usual buttons panel outside battle (a town: no HUD to keep readable)
const FIT_NARROW_W = 440; // the talk window has its narrow look up to this stage width (style.css, `pk-view`)
const FIT_BATTLE_STAGE_H = 170; // below this the HP windows cover the Pokémon of a battle
const HUB_BOARD = /^(town|route|road|field|dungeon|galactic|postgame)$/; // boards of a place (`renderControls` mode)
const LIST_BOARD = /^battle:(bag|party|target)$/;
const HUB_LINE_MS = 2400; // how long a line lies on the picture of a phone
const HUB_LINE_PER_CHAR_MS = 90;
const FIT_MIN_CTRL_H = 96; // smallest height (px) of the buttons area when it has to scroll inside
const CARD_MAX_W = 600; // widest stage card, and the whole column (style.css, `--pk-card-full`)
const COL_MIN_W = 444; // the column follows a card made narrow by a low window down to here: above 440 the header is one row
const COL_MIN_LOWER_W = 360; // …and down to a phone's width once the header of a narrow column is one row too (`is-lower`)
const SIDE_MAX_WIN_H = 480; // a phone on its side: a window this low and at least SIDE_MIN_W wide has the buttons beside the picture
const SIDE_MIN_W = 540;
const SIDE_TALK_H = 72; // kept free below the picture there: a name and two lines
const SIDE_PANEL_MIN_WIDTH = 880; // host width from which the met-trainer panel sits beside the stage

const DEFAULT_BG = 'bg/plain_day.png';
const DEFAULT_ENEMY_GROUND = 'grounds/grass_enemy_day.png';
const DEFAULT_PLAYER_GROUND = 'grounds/grass_player_day.png';

// Keep in sync with the `.pk-scene-cut` opacity transition in style.css.
// Plain backdrop swap: 120 in + 40 hold + 120 out = 280ms. A captioned cut waits for a click instead.
const SCENE_CUT_IN_MS = 120;
// Reading time of a battle result line: base + per character, clamped (a tap skips it).
const READ_HOLD_BASE_MS = 520;
const READ_HOLD_PER_CHAR_MS = 24;
const READ_HOLD_MIN_MS = 900;
const READ_HOLD_MAX_MS = 1700;
const SCENE_CUT_HOLD_MS = 40;
const SCENE_CUT_OUT_MS = 120;
const SCENE_CUT_ARM_MS = 260; // ignore the click/key that started the cut
const VS_IN_MS = 400;
const AWAY_MS = 360; // a Pokémon leaves the field (`.pk-sprite[data-away]` in style.css)
const BALL_SHAKE_MS = 420; // one wobble of the thrown ball (`pk-ball-shake` in style.css runs inside it)
const BALL_SETTLE_MS = 260; // the ball lands, then the first wobble
const NOTICE_ARM_MS = 220; // an event line ignores the tap/key that triggered it
const NOTIFY_MS = 2400; // short in-game alert on top of the stage
const VS_OUT_MS = 160;
const XF_OUT_MS = 120; // screen change: the old picture fades out (linear)…
const XF_IN_MS = 140; // …and the new one fades in once its images are decoded
const XF_OVERLAP_AT = 0.55; // …starting when the old one is just past half-way (≈ 66 + 140 ms in all)
const XF_DECODE_CAP_MS = 400; // never wait longer than this for a sprite to decode
const TRAINER_SPRITE_SCALE = 0.92; // `.pk-sprite.pk-is-trainer` size in style.css
const MEGA_SPRITE_SCALE = 1.2; // pictures of 96 pixels in the box of the ones of 80: one pixel as large as the next
/** Where the foe stands (style.css `.pk-stage`, `.pk-actor-enemy`): shares of the stage, all but the ratio of its height. */
const FOE_BOX = { padTop: 0.29, padW: 0.48, stageRatio: 1.6, height: 0.46, air: 0.01 };
/** So far a large one may stand forward of the middle of its pad (share of its box) before it is drawn smaller. */
const MEGA_FORWARD = 0.05;
/** Size and hover of a foe's large picture, kept below the top of the stage: less hover first, then a step forward, then a smaller picture. */
function fitMegaFoe({ lift, top, bottom, pad }) {
  const room = (FOE_BOX.padTop + (FOE_BOX.padW / (pad.w / pad.h)) * FOE_BOX.stageRatio * pad.centerYRatio - FOE_BOX.air) / FOE_BOX.height;
  const drawn = 1 - top - bottom;
  const wanted = lift * MEGA_SPRITE_SCALE;
  const least = Math.min(wanted, -MEGA_FORWARD);
  const scale = Math.min(MEGA_SPRITE_SCALE, (room - least) / drawn);
  return { scale, lift: Math.min(wanted, room - drawn * scale) };
}
/** Mega Evolution and Primal Reversion: white (ms), a ring, the new picture. */
const MEGA_SHOW_MS = { white: 350, ring: 450, reveal: 400 };
const FORM_SHOW_MS = 400; // another form of a large picture (Zen Mode, Pirouette Forme): the words wait for it
const GEM_SPARKLE_MS = 300; // a gem that is used up: a small star next to the name
const PRIMAL_MARKS = { water: 'α', other: 'Ω' };
const MEGA_STYLE_ID = 'pk-mega-show-style';
const G = '.game-host[data-game="pokemon"]';
const MEGA_CSS = `
${G} .pk-sprite.pk-is-mega { flex: none; width: calc(var(--pk-mega-scale, ${MEGA_SPRITE_SCALE}) * 100%); height: calc(var(--pk-mega-scale, ${MEGA_SPRITE_SCALE}) * 100%); max-width: none; max-height: none; }
${G} .pk-mega-white { position: absolute; left: 50%; bottom: 0; translate: -50% 0; transition: none; filter: brightness(0) invert(1); opacity: 0; pointer-events: none; }
${G} .pk-mega-ring { position: absolute; left: 50%; bottom: 6%; width: 84%; aspect-ratio: 1; translate: -50% 0; box-sizing: border-box; border: 4px solid #f8d030; border-radius: 50%; box-shadow: 0 0 0 2px #fff, inset 0 0 0 2px #fff; opacity: 0; pointer-events: none; }
${G} .pk-mega-ring[data-ring="red"] { border-color: #e04838; }
${G} .pk-mega-ring[data-ring="blue"] { border-color: #3080e8; }
${G} .pk-hud-gem { position: absolute; width: 16px; height: 16px; opacity: 0; pointer-events: none; }
${G} .pk-hud-gem::before, ${G} .pk-hud-gem::after { content: ""; position: absolute; inset: 0; background: #705810; clip-path: polygon(50% 0, 64% 36%, 100% 50%, 64% 64%, 50% 100%, 36% 64%, 0 50%, 36% 36%); }
${G} .pk-hud-gem::after { inset: 3px; background: #f8d030; }
${G} .pk-hud-mega { flex: none; width: 14px; height: 14px; border-radius: 50%; background: #705810; color: #f8d030; font-size: 10px; font-weight: 700; line-height: 14px; text-align: center; }
${G} .pk-hud-mega[hidden] { display: none; }
${G} .pk-hud-mega[data-mark="red"] { background: #b83020; color: #fff; }
${G} .pk-hud-mega[data-mark="blue"] { background: #2060b8; color: #fff; }
`;
function ensureMegaStyle() {
  if (document.getElementById(MEGA_STYLE_ID)) return;
  document.head.append(el('style', { id: MEGA_STYLE_ID }, [MEGA_CSS]));
}
/** What a Mega or Primal form is told by: 'red' | 'blue' for the two primal ones, else 'gold'. */
const megaColour = (form) => (!form?.orb ? 'gold' : form.types.includes('water') ? 'blue' : 'red');
/** Is `src` a picture of 96 pixels? A Mega form is told by its name, should the table of sizes not be there. */
const isMegaArt = (src) => /_(?:mega|primal)[a-z_]*\.png/.test(src) || isLargeSprite(src);


/**
 * Site-style ON/OFF switch (`public/v2/style.css` `.switch-ui` look, game-scoped classes).
 * Returns the `<label class="pk-switch">` node with two extras: `.input` (the checkbox,
 * `role="switch"`) and `.setChecked(bool)` (sync without firing `onChange`).
 * `dataAttr` becomes `data-pk-switch` on the input; `variant` adds `pk-switch-<variant>`.
 * `onChange(checked, input, event)` runs on user toggles only.
 */
export function createPkSwitch({
  id = '',
  label = '',
  checked = false,
  variant = '',
  dataAttr = '',
  title = '',
  onChange,
} = {}) {
  const input = el('input', {
    type: 'checkbox',
    role: 'switch',
    class: 'pk-switch-input',
    id: id || null,
    'data-pk-switch': dataAttr || null,
    'aria-label': label || title || null,
    checked: Boolean(checked),
  });
  const root = el('label', {
    class: `pk-switch${variant ? ` pk-switch-${variant}` : ''}${checked ? ' is-on' : ''}`,
    title: title || null,
  }, [
    input,
    el('span', { class: 'pk-switch-track', 'aria-hidden': 'true' }),
    el('span', { class: 'pk-switch-label' }, [label]),
  ]);
  // A tap toggles without moving focus: focusing the hidden checkbox can make mobile Safari scroll the page.
  root.addEventListener('mousedown', (ev) => ev.preventDefault());
  input.addEventListener('change', (ev) => {
    root.classList.toggle('is-on', input.checked);
    if (typeof onChange === 'function') onChange(input.checked, input, ev);
  });
  root.input = input;
  root.setChecked = (value) => {
    input.checked = Boolean(value);
    root.classList.toggle('is-on', input.checked);
  };
  return root;
}

function isFastAnim() {
  const win = globalThis.window;
  if (!win) return true;
  if (win.__pkFastAnim) return true;
  try {
    return Boolean(win.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches);
  } catch {
    return false;
  }
}

function getSpeciesMap(db) {
  if (!db?.pokedex) return {};
  return db.pokedex.species || db.pokedex;
}

function lookupSpecies(db, mon) {
  if (!mon) return null;
  if (mon.sprites && mon.nameKo) return mon;
  const key = mon.speciesKey ?? mon.key ?? mon.dexId;
  const map = getSpeciesMap(db);
  return map[String(key)] || map[key] || mon.species || null;
}

/** What stands there while nobody can tell what it is (`battle.disguise.as`): a shape of its own, so the picture gives nothing away. */
const DISGUISE_ART = {
  ghost: "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='-2 -2 34 34' width='136' height='136' shape-rendering='crispEdges'%3E%3Cpath fill='%235a5470' d='M12 0h4v1h-4zM10 1h8v1h-8zM9 2h10v1h-10zM8 3h12v1h-12zM7 4h14v1h-14zM7 5h14v1h-14zM6 6h16v1h-16zM6 7h3v1h-3zM11 7h5v1h-5zM18 7h4v1h-4zM6 8h2v1h-2zM12 8h3v1h-3zM19 8h3v1h-3zM6 9h2v1h-2zM12 9h3v1h-3zM19 9h3v1h-3zM6 10h3v1h-3zM11 10h5v1h-5zM18 10h4v1h-4zM6 11h16v1h-16zM6 12h16v1h-16zM5 13h18v1h-18zM3 14h22v1h-22zM2 15h24v1h-24zM1 16h26v1h-26zM1 17h3v1h-3zM5 17h18v1h-18zM24 17h3v1h-3zM1 18h2v1h-2zM5 18h18v1h-18zM25 18h2v1h-2zM5 19h18v1h-18zM5 20h18v1h-18zM5 21h18v1h-18zM5 22h19v1h-19zM6 23h19v1h-19zM6 24h20v1h-20zM7 25h20v1h-20zM8 26h20v1h-20zM9 27h20v1h-20zM10 28h3v1h-3zM15 28h5v1h-5zM23 28h6v1h-6zM11 29h1v1h-1zM16 29h3v1h-3zM25 29h3v1h-3z'/%3E%3Cpath fill='%23f8f8f8' d='M9 7h2v1h-2zM16 7h2v1h-2zM8 8h4v1h-4zM15 8h4v1h-4zM8 9h1v1h-1zM10 9h2v1h-2zM15 9h1v1h-1zM17 9h2v1h-2zM9 10h2v1h-2zM16 10h2v1h-2z'/%3E%3Cpath fill='%23c03048' d='M9 9h1v1h-1zM16 9h1v1h-1z'/%3E%3C/svg%3E",
};
const disguiseSrc = (battle) => DISGUISE_ART[battle?.disguise?.as] || '';

/** The entry of a Mega or Primal form (`254-mega`), as a species would be, or null. */
function megaLooks(db, key) {
  const form = db?.pokedex?.megaForms?.[key];
  return form ? { ...form, key } : null;
}

/** What a Pokémon looks like in battle now: `{ species, shiny }` (Illusion, Transform, Castform's weather forms, Mega Evolution), else itself. */
function battleLooks(db, mon, key = mon?.illusion?.key || mon?.looksKey || mon?.megaKey, shiny = (mon?.illusion || { shiny: mon?.looksKey ? mon.looksShiny : mon?.shiny }).shiny, guise = mon?.illusion) {
  const mega = megaLooks(db, key);
  if (mega) return { species: mega, shiny: shiny === true };
  const looks = key && key !== String(mon?.key) ? db?.pokedex?.battleForms?.[key] || getSpeciesMap(db)[key] : null;
  if (guise) return { species: withLook(db, looks || lookupSpecies(db, mon), guise.look), shiny: shiny === true };
  return looks ? { species: withLook(db, looks, mon.looksLook), shiny: shiny === true } : { species: withLook(db, lookupSpecies(db, mon), lookOf(db, mon)), shiny: mon?.shiny === true };
}

function resolveBattleMon(battle, side) {
  if (!battle) return null;
  if (side === 'player') {
    if (battle.playerMon) return battle.playerMon;
    if (battle.playerActive) return battle.playerActive;
    if (battle.player?.active) return battle.player.active;
    if (Array.isArray(battle.playerParty)) {
      return battle.playerParty[battle.playerIndex ?? battle.activeIndex ?? 0] || battle.playerParty[0] || null;
    }
    if (Array.isArray(battle.player?.party)) {
      return battle.player.party[battle.player.activeIndex ?? 0] || battle.player.party[0] || null;
    }
    return null;
  }
  if (battle.enemyMon) return battle.enemyMon;
  if (battle.enemyActive) return battle.enemyActive;
  if (battle.enemy?.active) return battle.enemy.active;
  if (Array.isArray(battle.enemyParty)) {
    return battle.enemyParty[battle.enemyIndex ?? 0] || battle.enemyParty[0] || null;
  }
  if (Array.isArray(battle.enemy?.party)) {
    return battle.enemy.party[battle.enemy.activeIndex ?? 0] || battle.enemy.party[0] || null;
  }
  return null;
}

function resolveEnemyParty(battle) {
  if (!battle) return [];
  if (Array.isArray(battle.enemyParty)) return battle.enemyParty;
  if (Array.isArray(battle.enemy?.party)) return battle.enemy.party;
  if (Array.isArray(battle.trainer?.party)) return battle.trainer.party;
  return [];
}

// Falls back to the active mon alone so the player tray never disappears mid-battle.
function resolvePlayerParty(battle, activeMon) {
  if (Array.isArray(battle?.playerParty) && battle.playerParty.length) return battle.playerParty;
  if (Array.isArray(battle?.player?.party) && battle.player.party.length) return battle.player.party;
  return activeMon ? [activeMon] : [];
}

function resolveTrainer(battle) {
  if (!battle) return null;
  if (battle.kind === 'wild' || battle.isWild === true) return null;
  return battle.enemyTrainer || battle.trainer || null;
}

/** HP gauge of a card: length and the kit's green / yellow / red. */
function paintHp(fill, pct) {
  fill.style.width = `${pct > 0 ? Math.max(3, pct).toFixed(1) : 0}%`;
  fill.className = `pk-hp-fill is-${pct > 50 ? 'high' : pct > 20 ? 'mid' : 'low'}`;
}

function formatGender(g) {
  if (!g) return { symbol: '', cls: '' };
  const s = String(g).toLowerCase();
  if (s === 'm' || s === 'male' || s === '♂') return { symbol: '♂', cls: 'pk-pt-gender is-m' };
  if (s === 'f' || s === 'female' || s === '♀') return { symbol: '♀', cls: 'pk-pt-gender is-f' };
  return { symbol: '', cls: '' };
}

function computeExpPct(db, mon, species) {
  if (!mon) return 0;
  if (typeof mon.expPct === 'number') return Math.max(0, Math.min(100, mon.expPct));
  if (typeof mon.expProgress === 'number') return Math.max(0, Math.min(100, mon.expProgress * 100));
  if (typeof mon.expToNext === 'number' && mon.expToNext > 0 && typeof mon.expIntoLevel === 'number') {
    return Math.max(0, Math.min(100, (mon.expIntoLevel / mon.expToNext) * 100));
  }
  const lv = Number(mon.level ?? mon.lv ?? 1);
  if (lv >= 100) return 100;
  const table = db?.rules?.expTables?.[species?.growthRate || mon.growthRate] || db?.rules?.expTables?.medium;
  if (Array.isArray(table) && typeof mon.exp === 'number') {
    // table[i] = total EXP to reach level i+1 (same indexing as engine expForLevel).
    const start = lv <= 1 ? 0 : (table[lv - 1] ?? 0);
    const next = table[lv] ?? start + 1;
    if (next <= start) return 100;
    return Math.max(0, Math.min(100, ((mon.exp - start) / (next - start)) * 100));
  }
  return 0;
}

function normalizeHp(mon) {
  const maxHp = Math.max(1, Math.round(Number(mon?.maxHp ?? mon?.stats?.hp ?? 1)));
  const rawHp = mon?.hp ?? maxHp;
  const hp = Math.max(0, Math.min(maxHp, Math.round(Number(rawHp))));
  const pct = Math.max(0, Math.min(100, (hp / maxHp) * 100));
  return { hp, maxHp, pct };
}

function getEffectiveStatus(mon, hp) {
  if (hp <= 0 || mon?.fainted || mon?.status === 'fnt') return 'fnt';
  if (!mon?.status) return null;
  return String(mon.status).toLowerCase();
}

export function createStageUI(host, callbacks = {}) {
  const onOpenMenu = callbacks.onOpenMenu || (() => {});

  // Header bar
  const regionPill = el('span', { class: 'pk-region-pill' }, [regionOf().nameKo]);
  const locationEl = el('strong', { class: 'pk-location' }, ['']);
  const headerLeft = el('div', { class: 'pk-header-left' }, [regionPill, locationEl]);
  /** `영원시티 · 갤럭시단 영원빌딩`: in the one header row of a phone the town gives way to the place in it. */
  const setPlace = (text = '') => {
    const at = text.lastIndexOf(' · ') + 3;
    locationEl.replaceChildren(el('span', {}, at > 3 ? [el('span', { class: 'pk-location-town' }, [text.slice(0, at)]), text.slice(at)] : [text]));
  };

  /** Only a number: the shop is in the menu. */
  const pointsEl = el('span', { class: 'pk-stat-pill pk-points-pill', title: '가진 학습 포인트' }, ['0 P']);
  const moneyEl = el('span', { class: 'pk-stat-pill pk-money-pill' }, ['0원']);
  const badgeEl = el('span', { class: 'pk-stat-pill pk-badge-pill', hidden: true }, ['']);
  const repelEl = el('span', { class: 'pk-stat-pill pk-repel-pill', hidden: true });
  const boostEl = el('span', { class: 'pk-stat-pill pk-boost-pill', hidden: true });
  // Only there while the adventure is not being saved; opens the reason.
  const unsavedBtn = el('button', { type: 'button', class: 'pk-stat-pill pk-unsaved-pill', hidden: true, title: '저장되지 않는 이유 보기', 'aria-haspopup': 'dialog', onClick: () => callbacks.onUnsaved?.() }, ['저장 안 됨']);
  // Admin-only developer mode switch + tools button (never rendered unless the caller opts in).
  const devSwitch = callbacks.showDev === true
    ? createPkSwitch({
      label: 'DEV',
      variant: 'compact',
      dataAttr: 'dev',
      title: '개발자 모드',
      onChange: (next) => callbacks.onToggleDev?.(next),
    })
    : null;
  const devGearBtn = devSwitch
    ? el('button', {
      type: 'button',
      class: 'pk-dev-gear',
      'data-pk-action': 'dev-panel',
      title: '개발자 도구',
      'aria-label': '개발자 도구',
      onClick: () => onOpenMenu('dev'),
    }, ['도구'])
    : null;
  const devCtl = devSwitch ? el('span', { class: 'pk-dev-ctl' }, [devSwitch, devGearBtn]) : null;
  const speedSwitch = callbacks.onToggleSpeed
    ? createPkSwitch({
      label: '스피드',
      variant: 'compact',
      dataAttr: 'speed',
      onChange: (next) => callbacks.onToggleSpeed(next),
    })
    : null;
  const guideSwitch = callbacks.onToggleGuide
    ? createPkSwitch({
      label: '가이드',
      variant: 'compact',
      dataAttr: 'guide',
      onChange: () => slideGuide(() => callbacks.onToggleGuide()),
    })
    : null;
  const mapSwitch = callbacks.onToggleMap
    ? createPkSwitch({
      label: '타운맵',
      variant: 'compact',
      dataAttr: 'map',
      title: '켜면 그림 자리에 타운맵이 보여요',
      onChange: (next) => callbacks.onToggleMap(next),
    })
    : null;
  if (mapSwitch) {
    mapSwitch.classList.add('pk-map-switch'); // in the corner of the picture it turns into the map
    mapSwitch.addEventListener('click', (ev) => ev.stopPropagation()); // not a tap that reads on
  }
  const headerToggles = speedSwitch || guideSwitch || devCtl
    ? el('div', { class: 'pk-header-toggles' }, [speedSwitch, guideSwitch, devCtl])
    : null;
  const headerRight = el('div', { class: 'pk-header-right' }, [unsavedBtn, repelEl, boostEl, badgeEl, moneyEl, pointsEl, headerToggles]);
  let headerDevMode = false;

  const headerBar = el('div', { class: `pk-header${devCtl ? ' has-dev' : ''}` }, [headerLeft, headerRight]);

  // The menu opens below this button, over the right side of the picture (start_menu.mjs).
  let startMenu = null;
  const menuBtn = el('button', { type: 'button', class: 'pk-menu-btn', 'aria-haspopup': 'menu', 'aria-expanded': 'false', onClick: () => callbacks.onStartMenu?.() }, [el('span', {}, ['메뉴'])]);
  const topRow = el('div', { class: 'pk-top' }, [el('div', { class: 'pk-header-box' }, [headerBar]), menuBtn]);
  function closeStart() {
    return startMenu?.close() || false;
  }
  /** `nameKo`, `at`, `onPick`: see `openStartMenu`. */
  function openStart(options) {
    closeStart();
    const mine = openStartMenu({
      ...options,
      host: root,
      anchor: menuBtn,
      still: isFastAnim(),
      onClose: () => {
        if (startMenu === mine) startMenu = null;
        menuBtn.setAttribute('aria-expanded', 'false');
      },
    });
    startMenu = mine;
    menuBtn.setAttribute('aria-expanded', 'true');
  }

  // The line between the header and the picture: what to do next. Opens the story log. Its room is always kept: above the picture
  // while it is on (`has-guide`), below the buttons while it is off, so the switch never changes a size (style.css, `--pk-guide-h`).
  // Only while it is on are the buttons the story goes on with coloured (`is-guiding`).
  const goal = el('strong', { class: 'pk-journey-goal' });
  const guide = el('div', { class: 'pk-progress-bar pk-journey' }, [
    el('button', { type: 'button', class: 'pk-journey-main', onClick: () => onOpenMenu('journey') }, [
      el('span', { class: 'pk-progress-label' }, ['다음 목표']), goal,
    ]),
  ]);
  let guideRuns = [];
  /**
   * `flip` changes the layout at once; the picture and the buttons then slide over from where they were seen, by `transform` alone.
   * The line comes along on the upper edge of the picture, out from under the header (`clip-path` hides what is still above its place).
   */
  function slideGuide(flip) {
    const movers = [viewRow, controlsArea];
    const topOf = (n) => n.getBoundingClientRect().top;
    const seen = topOf(viewRow); // in the middle of a slide: where it is right now
    for (const run of guideRuns) run.cancel();
    const before = topOf(viewRow);
    flip();
    const now = topOf(viewRow);
    guideRuns = [];
    guide.classList.remove('is-folding');
    const room = Math.abs(now - before);
    if (room < 1 || isFastAnim() || typeof guide.animate !== 'function') return;
    const on = root.classList.contains('has-guide');
    const timing = on ? { duration: 200, easing: 'cubic-bezier(.2, .9, .25, 1)' } : { duration: 160, easing: 'cubic-bezier(.3, 0, .15, 1)' };
    const line = (up) => ({ transform: `translateY(${-up}px)`, clipPath: `inset(${up}px 0 0 0)` });
    guide.classList.add('is-folding');
    const runs = guideRuns = [
      guide.animate(on ? [line(now - seen), line(0)] : [line(room - (seen - now)), line(room)], timing),
      ...movers.map((n) => n.animate([{ transform: `translateY(${seen - now}px)` }, { transform: 'translateY(0)' }], timing)),
    ];
    Promise.all(runs.map((run) => run.finished)).catch(() => {}).then(() => {
      if (guideRuns !== runs) return;
      guideRuns = [];
      guide.classList.remove('is-folding');
    });
  }

  // Battle stage layers
  const bgImg = el('img', { class: 'pk-bg', alt: '', decoding: 'async', draggable: 'false' });
  const enemyGroundImg = el('img', { class: 'pk-ground pk-ground-enemy', alt: '', decoding: 'async', draggable: 'false' });
  const playerGroundImg = el('img', { class: 'pk-ground pk-ground-player', alt: '', decoding: 'async', draggable: 'false' });

  const weatherPill = el('div', { class: 'pk-weather-pill', hidden: true });

  // Enemy actor
  const enemySprite = el('img', { class: 'pk-sprite pk-sprite-enemy', alt: '', decoding: 'async', draggable: 'false' });
  // The foot wrapper carries the bottom-trim offset, so the sprite's own transform stays free for
  // the lunge / hit / faint animations.
  const enemyFoot = el('div', { class: 'pk-sprite-foot' }, [enemySprite]);
  const enemyActor = el('div', { class: 'pk-actor pk-actor-enemy' }, [enemyFoot]);
  // Pt-style foot shadow: a stage child (not an actor child), so it stays glued to the pad ellipse
  // centre while the sprite floats, lunges or gets hit.
  const enemyShadow = el('div', { class: 'pk-enemy-shadow', 'aria-hidden': 'true', dataset: { shadow: 'none' } });

  // Player actor
  const playerSprite = el('img', { class: 'pk-sprite pk-sprite-player', alt: '', decoding: 'async', draggable: 'false' });
  const playerActor = el('div', { class: 'pk-actor pk-actor-player' }, [playerSprite]);

  // Build HUD helper
  function buildHud(side) {
    const name = el('span', { class: 'pk-hud-name' });
    const shiny = el('span', { class: 'pk-pt-shiny pk-hud-shiny', role: 'img', hidden: true, title: '이로치', 'aria-label': '이로치' });
    const gender = el('span', { class: 'pk-hud-gender' });
    const mega = el('span', { class: 'pk-hud-mega', role: 'img', hidden: true });
    const lv = el('span', { class: 'pk-hud-lv' });
    const topRow = el('div', { class: 'pk-hud-top' }, [
      el('div', { class: 'pk-hud-title' }, [name, shiny, gender, mega]),
      lv,
    ]);

    // The gauge of the kit (ptHpBar), kept as one node so its length can move.
    const hpFill = el('i', { class: 'pk-hp-fill' });
    const hpRow = el('span', { class: 'pk-pt-gauge is-hp pk-hud-hp' }, [
      el('b', {}, ['HP']),
      el('span', { class: 'pk-pt-gauge-track' }, [hpFill]),
    ]);

    const statusBadge = el('span', { class: 'pk-pt-status', hidden: true });
    const hpText = el('span', { class: 'pk-hp-text' });
    // Pt-style 6-slot ball tray: hangs under the enemy card (trainer battles only) and sits on top
    // of the player card (every battle).
    const partyDots = el('div', {
      class: side === 'enemy' ? 'pk-ball-tray pk-party-dots' : 'pk-ball-tray',
      role: 'img',
      hidden: true,
      dataset: { pkTray: side },
    });
    const metaRow = el('div', { class: 'pk-hud-meta' }, [statusBadge, hpText]);

    const stagesRow = el('div', { class: 'pk-stages-row' });

    const expFill = side === 'player' ? el('div', { class: 'pk-exp-fill' }) : null;
    const expBar = side === 'player' ? el('div', { class: 'pk-exp-track' }, [expFill]) : null;

    const card = el(
      'div',
      { class: `pk-hud pk-hud-${side}`, hidden: true },
      [topRow, hpRow, metaRow, stagesRow, expBar, partyDots],
    );

    return { card, name, shiny, gender, mega, lv, hpFill, hpText, statusBadge, partyDots, stagesRow, expFill };
  }

  const enemyHud = buildHud('enemy');
  const playerHud = buildHud('player');

  // Poké Ball FX overlay (uses DS 32x185 spritesheet cleanly cropped via background-size)
  const ballSpriteEl = el('div', { class: 'pk-ball-sprite' });
  const ballFx = el('div', { class: 'pk-ball-fx', hidden: true }, [ballSpriteEl]);

  // VS Cut-in banner
  const vsSprite = el('img', { class: 'pk-vs-sprite', alt: '', draggable: 'false' });
  const vsTitle = el('span', { class: 'pk-vs-title' });
  const vsName = el('strong', { class: 'pk-vs-name' });
  const vsBanner = el('div', { class: 'pk-vs-banner', hidden: true }, [
    el('div', { class: 'pk-vs-stripe' }, [
      el('div', { class: 'pk-vs-info' }, [
        el('span', { class: 'pk-vs-badge' }, ['VS']),
        vsTitle,
        vsName,
      ]),
      vsSprite,
    ]),
    el('span', { class: 'pk-overlay-hint pk-vs-hint' }, ['▼']),
  ]);

  // Scene transition cover: fade to black; with a caption it stays until the player clicks.
  const sceneCutTitle = el('strong', { class: 'pk-scene-cut-title' });
  const sceneCutDesc = el('span', { class: 'pk-scene-cut-desc' });
  const sceneCutCaption = el('div', { class: 'pk-scene-cut-caption' }, [sceneCutTitle, sceneCutDesc]);
  const sceneCutEl = el('div', { class: 'pk-scene-cut', hidden: true }, [
    sceneCutCaption,
    el('span', { class: 'pk-overlay-hint pk-scene-cut-hint' }, ['▼']),
  ]);

  // Town scene: the whole town map of the region, uncropped (a wrapper with the image's exact aspect ratio,
  // contained and centred in the stage), with the current town's blinking cursor, the player's head
  // on it and a compact name badge in the corner. A click opens the town map.
  const townArt = el('img', { class: 'pk-town-art', alt: '', decoding: 'async', draggable: 'false', hidden: true });
  const townHere = el('span', { class: 'pk-town-here', 'aria-hidden': 'true', hidden: true });
  const townHead = el('img', { class: 'pk-town-player-head', alt: '현재 위치', decoding: 'async', draggable: 'false' });
  const townPlayer = el('div', { class: 'pk-town-player', hidden: true }, [
    el('span', { class: 'pk-town-player-ring', 'aria-hidden': 'true' }),
    townHead,
  ]);
  // Same crop as the town-map modal (`image.view` of the map info; style.css holds the first region's until it is read).
  // The canvas keeps the coordinate space of the whole picture, so cursor/head percentages stay exact.
  const townUnseen = createUnseen(); // towns not reached yet, grey as on the town map
  const townCanvas = el('div', { class: 'pk-town-canvas' }, [townArt, townUnseen.node, townHere, townPlayer]);
  const townMap = el('div', { class: 'pk-town-map', hidden: true }, [townCanvas]);
  const townView = el('div', { class: 'pk-town-view', hidden: true }); // a place with a picture of its own instead of the map
  const townName = el('strong', { class: 'pk-town-name' });
  const townSub = el('span', { class: 'pk-town-sub' });
  const townBadge = el('div', { class: 'pk-town-badge' }, [townName, townSub]);
  let townAction = null;
  let townMapToken = 0;
  let lastTownKey = '';
  const runTownAction = () => {
    if (pendingOverlay || typeof townAction !== 'function') return;
    townAction();
  };
  const townLayer = el('div', {
    class: 'pk-town-layer',
    hidden: true,
    // No focus on tap: a focused layer that is later hidden makes iOS Safari jump to the top.
    onMousedown: (ev) => ev.preventDefault(),
    onClick: runTownAction,
    onKeydown: (ev) => {
      if (ev.key !== 'Enter' && ev.key !== ' ') return;
      ev.preventDefault();
      runTownAction();
    },
  }, [townMap, townView, townBadge]);

  const mapLayer = el('div', { class: 'pk-map-layer', hidden: true }); // the town map, over whatever the picture is
  const stageEl = el('div', { class: 'pk-stage' }, [
    bgImg,
    townLayer,
    enemyGroundImg,
    playerGroundImg,
    weatherPill,
    enemyShadow,
    enemyActor,
    playerActor,
    enemyHud.card,
    playerHud.card,
    mapLayer,
    mapSwitch,
    ballFx,
    vsBanner,
    sceneCutEl,
  ]);

  // Dialogue box attached directly below stage.
  // The whole line is laid out from the first frame: typed characters are visible and the rest
  // stays invisible in place, so typing never re-wraps the text or changes the box height.
  const speakerTag = el('span', { class: 'pk-speaker-tag', hidden: true });
  const typedSpan = el('span', { class: 'pk-typed' });
  const untypedSpan = el('span', { class: 'pk-untyped', 'aria-hidden': 'true' });
  const dialogueText = el('p', { class: 'pk-dialogue-text' }, [typedSpan, untypedSpan]);
  let fullDialogueText = '';
  let typeTimer = null;
  let typeResolve = null;
  let advanceHintWanted = false;
  let scenePending = false; // a scene cut is covering the stage; the next line is not on screen yet

  // `「타운맵」을`: a line may break behind a closing bracket, which leaves the particle alone on the next one. The joint
  // (`.pk-joint`, a word joiner) holds them together and is no part of the text itself.
  const joined = (text) => (text ? text.replace(/([」』)])(?=[가-힣])/g, '$1\u0001').split('\u0001').flatMap((part, i) => (i ? [el('i', { class: 'pk-joint' }), part] : [part])) : []);
  function setTyped(shown, rest) {
    typedSpan.replaceChildren(...joined(shown));
    untypedSpan.replaceChildren(...(/[」』)]$/.test(shown) && /^[가-힣]/.test(rest) ? [el('i', { class: 'pk-joint' })] : []), ...joined(rest));
  }

  function syncAdvanceHint() {
    dialogueBox.classList.toggle('is-ready', advanceHintWanted && !typeTimer && !scenePending);
  }

  function finishTypewriter() {
    if (typeTimer) {
      clearTimeout(typeTimer);
      typeTimer = null;
    }
    setTyped(fullDialogueText, '');
    syncAdvanceHint();
    if (typeResolve) {
      const fn = typeResolve;
      typeResolve = null;
      fn();
    }
  }

  const dialogueProgress = el('span', { class: 'pk-dialogue-progress', hidden: true, 'aria-hidden': 'true' });
  let skipHandler = null;
  const dialogueSkipBtn = el('button', {
    type: 'button',
    class: 'pk-dialogue-skip',
    hidden: true,
    'aria-label': '이 장면 건너뛰기',
    // Keep keyboard focus on the dialogue box so Enter/Space keep advancing lines after a mouse skip.
    onMousedown: (ev) => ev.preventDefault(),
    onClick: (ev) => {
      ev.stopPropagation();
      skipHandler?.();
    },
  }, ['건너뛰기']);
  const dialogueMeta = el('div', { class: 'pk-dialogue-meta' }, [dialogueSkipBtn, dialogueProgress]);
  const advanceHint = el('span', { class: 'pk-dialogue-next', 'aria-hidden': 'true' }, ['▼']);

  /** Drops a text selection left inside the game (older browsers ignore `user-select` on a long press). */
  function clearSelection() {
    try {
      const sel = globalThis.getSelection?.();
      if (!sel || sel.isCollapsed || !sel.rangeCount) return;
      const active = document.activeElement;
      if (active && /^(input|textarea)$/i.test(active.tagName || '')) return;
      if (root.contains(sel.anchorNode) || root.contains(sel.focusNode)) sel.removeAllRanges();
    } catch { /* no selection API */ }
  }

  // What the town map says of a place lies in the same box, over the line that waits below it: the latest of the two is read.
  const mapName = el('strong', { class: 'pk-map-name' });
  const mapKind = el('span', { class: 'pk-map-kind' });
  const mapFly = el('button', {
    type: 'button',
    class: 'pk-map-fly',
    hidden: true,
    onMousedown: (ev) => ev.preventDefault(),
    onClick: (ev) => {
      ev.stopPropagation();
      callbacks.onMapFly?.();
    },
  });
  const mapText = el('p', { class: 'pk-map-text' });
  const mapSay = el('div', { class: 'pk-map-say', role: 'status', 'aria-live': 'polite' }, [
    el('div', { class: 'pk-map-head' }, [el('div', { class: 'pk-map-title' }, [mapName, mapKind]), mapFly]),
    mapText,
  ]);

  const dialogueBox = el(
    'div',
    {
      class: 'pk-dialogue',
      tabindex: '0',
      // Take focus by hand (Enter/Space keep advancing) so a tap never scrolls the page to the box.
      onMousedown: (ev) => {
        ev.preventDefault();
        ev.currentTarget.focus({ preventScroll: true });
      },
      onClick: () => {
        clearSelection();
        if (dismissOverlay()) return;
        if (root.dataset.pkTalk === 'over' && !typeTimer && !textHold?.queued) readHubLine();
        // The next line is about to appear with the new picture: the tap must not skip it.
        if (textHold?.queued) return;
        if (typeTimer) finishTypewriter();
        else if (skipReadHold()) return;
        else if (!scenePending) callbacks.onDialogueAdvance?.();
      },
    },
    [speakerTag, dialogueText, dialogueMeta, advanceHint, mapSay],
  );

  // Event lines (item found, badge, heal, evolution…): shown over the dialogue box, a tap / key
  // moves on. An item line also shows the item in the middle of the stage.
  const evtText = el('p', { class: 'pk-evt-text' });
  const evtLine = el('div', {
    class: 'pk-evt-line',
    hidden: true,
    role: 'status',
    'aria-live': 'polite',
    onMousedown: (ev) => ev.preventDefault(),
  }, [evtText, el('span', { class: 'pk-evt-next', 'aria-hidden': 'true' }, ['▼'])]);
  const evtImg = el('img', { class: 'pk-evt-item-img', alt: '', decoding: 'async', draggable: 'false' });
  const evtItem = el('div', { class: 'pk-evt-item', hidden: true, 'aria-hidden': 'true' }, [evtImg]);
  stageEl.appendChild(evtItem);
  // Short in-game alert (not enough points, a locked way…) on top of the stage: never over the buttons.
  const alertEl = el('div', { class: 'pk-alert', hidden: true, role: 'status', 'aria-live': 'polite' });
  const viewportCard = el('div', { class: 'pk-viewport-card' }, [stageEl, dialogueBox, evtLine, alertEl]);
  // Trainers of this road who want another battle: a side panel on wide hosts, a scrolling chip row otherwise.
  // (A plain div: the site styles every <aside> as its own sidebar.)
  const roadListEl = el('div', { class: 'pk-road-trainers-list' });
  const roadPanel = el('div', { class: 'pk-road-trainers', hidden: true, role: 'group', 'aria-label': '다시 겨루고 싶어 하는 트레이너' }, [
    el('strong', { class: 'pk-road-trainers-title' }, ['다시 겨루자!']),
    roadListEl,
  ]);
  const viewRow = el('div', { class: 'pk-view-row' }, [viewportCard, roadPanel]);
  const controlsSlot = el('div', { class: 'pk-controls-slot' });
  // While lines play, one `다음 ▶` plate lies over the buttons (as the touch screen of the original empties during a
  // turn): there is always something below that answers, never a board of dead buttons.
  const nextCover = el('div', { class: 'pk-next-cover', hidden: true }, [
    nextPlate(() => callbacks.onDialogueAdvance?.()),
  ]);
  const controlsArea = el('div', { class: 'pk-controls-area' }, [controlsSlot, nextCover]);
  let playingWanted = false;
  let evtCurrent = null; // the event line on screen
  let padSize = null; // the four commands of a battle: their height at this width
  /** Lines run by themselves (`playing`), or an event line (item found, badge…) waits to be read. */
  function syncCover() {
    const on = playingWanted || Boolean(evtCurrent && !evtCurrent.passive);
    const board = controlsSlot.firstElementChild?.offsetHeight || 0;
    // In a battle the plate is always as tall as the four commands, whatever board was open when the lines began.
    if (controlsSlot.dataset.pkCtl === 'battle:root' && board) padSize = { w: controlsSlot.clientWidth, h: board };
    let h = Math.min(board, controlsSlot.clientHeight || board);
    if (on && /^battle/.test(controlsSlot.dataset.pkCtl || '') && padSize?.w === controlsSlot.clientWidth) h = padSize.h;
    if (on) nextCover.style.height = h ? `${h}px` : '';
    controlsSlot.classList.toggle('is-under', on && board > h + 1);
    if (nextCover.hidden === !on) return;
    if (on && controlsSlot.contains(document.activeElement)) document.activeElement.blur?.();
    nextCover.hidden = !on;
    controlsSlot.inert = on;
  }
  function setPlaying(on) {
    playingWanted = Boolean(on);
    syncCover();
    syncTalk();
  }

  // On a phone (`is-pocket`) the talk window takes room only while somebody talks. Over the boards of a place, and over any other
  // that needs the room, its line lies on the lower edge of the picture for as long as it takes to read, once; the lists of a
  // battle (bag, team) do without the question. The buttons get what it leaves (`--pk-deck`, style.css): the picture is the
  // same size in every state.
  let hubLineRead = null;
  let hubLineTimer = null;
  let battleQuestion = null; // `…은 무엇을 할까?`: the buttons say as much
  function syncTalk() {
    const board = controlsSlot.dataset.pkCtl || '';
    const pocket = root.classList.contains('is-pocket');
    const battle = board.startsWith('battle');
    const px = (name) => parseFloat(globalThis.getComputedStyle(root).getPropertyValue(name)) || 0;
    const tall = () => pocket && !playingWanted && (controlsSlot.firstElementChild?.offsetHeight || 0) > px('--pk-deck') - px('--pk-talk') + 1;
    const hub = !battle && (HUB_BOARD.test(board) || stageEl.classList.contains('is-town'));
    const short = !root.classList.contains('is-roomy');
    let talk = 'flow';
    if (short && (hub || (battle && !playingWanted && LIST_BOARD.test(board)) || tall())) {
      talk = fullDialogueText && ![hubLineRead, battleQuestion].includes(fullDialogueText) ? 'over' : 'off';
    }
    if (!mapLayer.hidden) talk = 'flow'; // its words beside it, never over it
    if (root.dataset.pkTalk !== talk) root.dataset.pkTalk = talk;
    syncTalkRoom();
    clearTimeout(hubLineTimer);
    if (talk === 'over' && !isFastAnim()) hubLineTimer = setTimeout(readHubLine, HUB_LINE_MS + fullDialogueText.length * HUB_LINE_PER_CHAR_MS);
  }
  /** A line longer than two rows (a narrow phone) takes the third from the buttons, not from the picture. */
  function syncTalkRoom() {
    const now = root.classList.contains('is-pocket') && root.dataset.pkTalk === 'flow' ? `${dialogueBox.offsetHeight}px` : '';
    if (root.style.getPropertyValue('--pk-talk-now') === now) return;
    if (now) root.style.setProperty('--pk-talk-now', now);
    else root.style.removeProperty('--pk-talk-now');
  }
  function readHubLine() {
    hubLineRead = fullDialogueText;
    syncTalk();
  }

  const root = el('div', { class: 'pk-root' }, [
    topRow,
    guide,
    viewRow,
    controlsArea,
  ]);

  if (host) {
    host.dataset.game = 'pokemon';
    host.replaceChildren(root);
  }

  // The root is capped at 600px, so the side layout keys off the host's own width (window, phone
  // and study split pane alike) instead of a media query.
  // Stage size: the whole game (header … stage … dialogue … buttons) fits the visible height of the
  // page or of the study side pane, so the buttons never need a scroll. The stage keeps its 16:10
  // shape and only gets narrower; the buttons area is reserved at its fixed min-height so switching
  // between road / town / battle never resizes the stage.
  let fitFrame = 0;
  let fitRoom = 0; // how high the whole game may be, as last measured
  // Only measure the host notification. Its content, lifetime and placement belong to the site.
  const siteToast = document.getElementById('toast');
  function scrollBoxOf(node) {
    for (let p = node?.parentElement; p && p !== document.body && p !== document.documentElement; p = p.parentElement) {
      const cs = globalThis.getComputedStyle?.(p);
      if (cs && /(auto|scroll)/.test(cs.overflowY) && p.clientHeight > 0) return p;
    }
    return null;
  }
  // Space the site keeps under the game (page padding). The host is pulled up over all but 10px of
  // it, so the game can use the whole window and the page ends where the game ends: nothing to scroll.
  function pageTail() {
    let tail = 0;
    for (let p = host?.parentElement; p && p !== document.documentElement; p = p.parentElement) {
      const cs = globalThis.getComputedStyle?.(p);
      if (!cs) break;
      tail += (parseFloat(cs.paddingBottom) || 0) + (parseFloat(cs.borderBottomWidth) || 0) + (parseFloat(cs.marginBottom) || 0);
    }
    return tail;
  }
  function setCardMax(px) {
    const next = px ? `${px}px` : '';
    if (root.style.getPropertyValue('--pk-card-max') === next) return;
    if (next) root.style.setProperty('--pk-card-max', next);
    else root.style.removeProperty('--pk-card-max');
  }
  function setColumn(px) {
    const next = px ? `${px}px` : '';
    if (root.style.getPropertyValue('--pk-col') === next) return;
    if (next) root.style.setProperty('--pk-col', next);
    else root.style.removeProperty('--pk-col');
  }
  /** A phone on its side (`is-turned`): picture and words left, buttons right, as high as the window. Below the head of the site the page
      is scrolled to the game once, and then everything is in sight. False = not such a window: the usual column. */
  function fitSide() {
    const winH = globalThis.innerHeight || 0;
    const hostW = root.parentElement?.clientWidth || 0;
    const on = winH > 0 && winH <= SIDE_MAX_WIN_H && hostW >= SIDE_MIN_W && !scrollBoxOf(root);
    if (root.classList.contains('is-turned') !== on) root.classList.toggle('is-turned', on);
    if (!on) return false;
    root.classList.remove('is-lower', 'is-roomy', 'is-short', 'is-wide');
    root.classList.add('is-low', 'is-fit', 'is-pocket'); // the words of a place lie on the picture for a while, as on a phone held upright
    root.style.paddingBottom = '';
    controlsSlot.style.minHeight = '';
    if (host?.style.marginBottom) host.style.marginBottom = '';
    setColumn(0);
    syncTalk();
    const top = root.getBoundingClientRect().top + (globalThis.scrollY || 0);
    const above = viewRow.getBoundingClientRect().top - root.getBoundingClientRect().top;
    // Scrolled to the game, either its own head or the one the site keeps at the top (`--header-h`) stands above the picture.
    const stuck = parseFloat(globalThis.getComputedStyle(root).getPropertyValue('--header-h')) || 0;
    const free = Math.floor(winH - 10 - (top < winH / 6 ? top + above : Math.max(above, stuck)));
    for (let i = 0; i < 2; i += 1) { // a narrower picture may break the line below it once more
      const talk = Math.max(SIDE_TALK_H, root.dataset.pkTalk === 'flow' ? dialogueBox.offsetHeight : 0);
      const stageH = Math.max(FIT_MIN_STAGE_TALL_H, free - talk - 4);
      setCardMax(Math.floor(Math.min(stageH * 1.6, root.clientWidth * 0.54)));
    }
    const cap = `${Math.max(FIT_MIN_CTRL_H, free)}px`;
    if (controlsSlot.style.maxHeight !== cap) controlsSlot.style.maxHeight = cap;
    controlsSlot.classList.toggle('is-scroll', controlsSlot.scrollHeight > free + 1);
    syncMore();
    if (evtCurrent) placeEvtLine();
    return true;
  }
  // One column, as in the study pane: the header and the buttons are as wide as the picture. What does not fit is
  // first drawn tighter (`is-low`), then a narrow column loses a row above the picture (`is-lower`). Decided with the reserved
  // height of the buttons, never with the board that happens to stand there: nothing moves when a board changes. The answer
  // hangs on the window and the lines on screen alone, never on the last answer, or two sizes take turns for ever.
  function syncFit() {
    fitFrame = 0;
    if (!root.isConnected) return;
    root.classList.remove('is-lowest');
    stageEl.style.aspectRatio = '';
    if (fitSide()) return;
    let lowest = false; // its talk window is lower where nobody speaks: the buttons get that, never the picture
    for (const level of [0, 1, 2]) {
      root.classList.toggle('is-low', level > 0);
      root.classList.toggle('is-lower', level > 1);
      root.classList.toggle('is-pocket', level > 1 && root.clientWidth <= FIT_NARROW_W);
      root.classList.remove('is-roomy');
      if (level > 1) syncTalk();
      setColumn(0);
      let card = planCard();
      lowest = false;
      // A phone with room to spare below the buttons: the talk window has its own place there, as on a computer.
      if (!card && root.classList.contains('is-pocket')) {
        root.classList.add('is-roomy');
        syncTalk();
        card = planCard();
        if (card) {
          root.classList.remove('is-roomy');
          syncTalk();
          card = planCard();
        }
      }
      if (!card) break;
      if (!level) continue;
      const full = root.clientWidth;
      if (full > COL_MIN_W) {
        // A narrower column can break a line above the picture once more and take height from it: measured until both agree.
        for (let i = 0, col = full; i < 4 && card; i += 1) {
          const next = Math.min(full, Math.max(level > 1 ? COL_MIN_LOWER_W : COL_MIN_W, card));
          if (next === col) break;
          col = next;
          setColumn(col);
          card = planCard();
        }
        if (!card) break;
        // The picture is as small as it gets: a narrow column would only break the buttons into more rows below it.
        if (level > 1 && card <= FIT_MIN_CARD_W) {
          setColumn(0);
          card = planCard();
        }
      }
      lowest = card > 0 && card <= FIT_MIN_CARD_W;
    }
    if (!root.classList.contains('is-pocket')) syncTalk();
    root.classList.toggle('is-lowest', lowest);
    fitCard();
    fitFloor();
  }
  /** The floor of a Gym (`data-pk-tall` = how high it is for its width) has one row of buttons below it: the picture grows down to them, as far as the floor does. */
  function fitFloor() {
    const tall = !townView.hidden && townView.clientHeight && !stageEl.classList.contains('is-battle') ? Number(townView.firstElementChild?.dataset.pkTall) : 0;
    if (!tall || controlsSlot.classList.contains('is-scroll')) return;
    const was = controlsSlot.style.minHeight;
    controlsSlot.style.minHeight = '0px';
    const stageH = stageEl.getBoundingClientRect().height;
    const over = () => root.getBoundingClientRect().height - fitRoom;
    let height = Math.floor(stageH - over());
    if (height <= stageH + 1) { controlsSlot.style.minHeight = was; return; }
    const full = Math.min(CARD_MAX_W, viewRow.clientWidth || CARD_MAX_W);
    setCardMax(height * 1.6 >= full ? 0 : Math.floor(height * 1.6));
    const { width } = stageEl.getBoundingClientRect();
    height = Math.max(width / 1.6, Math.min(height, width * tall));
    stageEl.style.aspectRatio = `${width} / ${height}`;
    if (over() > 0) stageEl.style.aspectRatio = `${width} / ${Math.max(stageH, height - Math.ceil(over()))}`; // a wider picture may have a taller talk window
    root.classList.toggle('is-fit', Boolean(root.style.getPropertyValue('--pk-card-max')));
  }
  /** The width of the card in this column (0 = all of it), measured from the full width down. */
  function planCard() {
    setCardMax(0);
    let card = fitCard(true);
    // The narrow talk window is lower: the card may take what that leaves, up to where the window grows again.
    if (card && card <= FIT_NARROW_W) {
      card = Math.min(FIT_NARROW_W, fitCard(true) || FIT_NARROW_W);
      setCardMax(card >= viewRow.clientWidth ? 0 : card);
    }
    return card;
  }
  /** Fits the card to the visible height; its width, or 0 when it is as wide as the column. `plan`: over the reserved height only. */
  function fitCard(plan = false) {
    const win = globalThis.window;
    const box = scrollBoxOf(root);
    let viewH;
    let top;
    let bottomPad = root.classList.contains('is-pocket') ? 5 : 10;
    if (box) {
      if (host?.style.marginBottom) host.style.marginBottom = '';
      const cs = globalThis.getComputedStyle(box);
      viewH = box.clientHeight;
      top = root.getBoundingClientRect().top - box.getBoundingClientRect().top + box.scrollTop;
      bottomPad = parseFloat(cs.paddingBottom) || 0;
    } else {
      const pull = host ? Math.max(0, Math.floor(pageTail() - bottomPad)) : 0;
      const margin = pull ? `-${pull}px` : '';
      if (host && host.style.marginBottom !== margin) host.style.marginBottom = margin;
      viewH = win?.visualViewport?.height || win?.innerHeight || 0;
      top = root.getBoundingClientRect().top + (win?.scrollY || 0);
    }
    if (!viewH) return 0;
    const bagList = controlsSlot.querySelector('.pk-bag-list');
    const bagAt = bagList?.scrollTop || 0;
    root.classList.remove('is-short');
    // On a phone the site may show its message over the buttons (never while it stands at the top, as on the game page).
    const covered = siteToast && !siteToast.hidden && win?.innerWidth <= 850 && siteToast.getBoundingClientRect().top > viewH / 2
      ? Math.ceil(siteToast.offsetHeight + 20) : 0;
    root.style.paddingBottom = covered ? covered + 'px' : '';
    syncTalkRoom();
    // Measured with the style sheet's own reserved height (a cap from the last pass may have lowered it).
    if (controlsSlot.style.minHeight) controlsSlot.style.minHeight = '';
    const stageH = stageEl.getBoundingClientRect().height;
    let ctrlH = controlsSlot.getBoundingClientRect().height;
    const ctrlMin = parseFloat(globalThis.getComputedStyle(controlsSlot).minHeight) || 0;
    // Full height of the buttons, also while the area is capped and scrolls inside.
    let ctrlFull = plan ? ctrlMin : Math.max(ctrlH, controlsSlot.scrollHeight);
    const others = root.getBoundingClientRect().height - stageH - ctrlH;
    const dialogueH = dialogueBox.offsetHeight;
    const free = Math.floor(viewH - top - others - bottomPad); // stage + buttons together
    fitRoom = viewH - top - bottomPad;
    const naturalW = Math.min(CARD_MAX_W, viewRow.clientWidth || CARD_MAX_W);
    const naturalH = naturalW / 1.6;
    let minH = Math.min(naturalH, FIT_MIN_STAGE_H);
    // The bag of a battle gives up a row before the two HP windows start to cover the Pokémon.
    if (!plan && stageEl.classList.contains('is-battle') && free - ctrlFull < Math.min(naturalH, FIT_BATTLE_STAGE_H)) {
      root.classList.add('is-short');
      ctrlH = controlsSlot.getBoundingClientRect().height;
      ctrlFull = Math.max(ctrlH, controlsSlot.scrollHeight);
    }
    if (bagAt) bagList.scrollTop = bagAt; // the taller list of the measuring pass may have moved it
    // The usual panels reserve the same height, so road / battle / story never resize the stage;
    // a taller one (a town with many places) takes the rest from the stage down to its smallest.
    // What the town map puts there (pages, seasons, rumours) takes nothing from the map itself: the buttons scroll.
    const ofMap = mapLayer.hidden ? 0 : [...controlsSlot.querySelectorAll(':scope > :is(.pk-tmap-panel, .pk-tmap-leads)')].reduce((sum, n) => sum + n.offsetHeight, 0);
    const own = plan ? ctrlFull : Math.max(ctrlMin, ctrlFull - ofMap);
    const usual = Math.max(ctrlMin, Math.min(own, ctrlMin + 24));
    let room = free - usual;
    if (own > usual) {
      if (!stageEl.classList.contains('is-battle')) minH = Math.min(naturalH, FIT_MIN_STAGE_TALL_H);
      room = Math.max(minH, Math.min(room, free - own));
    }
    if (root.classList.contains('is-lowest')) room = Math.min(room, minH);
    let capW = room >= naturalH ? 0 : Math.floor(Math.max(minH, room) * 1.6);
    setCardMax(capW);
    syncTalkRoom();
    // Past the narrow width the talk window is taller than the one just measured: stay narrow when that no longer fits.
    if ((capW || naturalW) > FIT_NARROW_W && dialogueBox.offsetHeight > dialogueH) {
      const grown = dialogueBox.offsetHeight - dialogueH;
      if ((capW ? capW / 1.6 : naturalH) + grown > Math.max(minH, room)) {
        capW = FIT_NARROW_W;
        setCardMax(capW);
      }
    }
    if (plan) return capW;
    root.classList.toggle('is-fit', Boolean(capW));
    // Still too tall with the smallest stage: the buttons scroll inside their own area, not the page.
    // (A narrower card may have broken the line above them once more.)
    const ctrlRoom = Math.floor(free - (capW ? capW / 1.6 : naturalH) - Math.max(0, dialogueBox.offsetHeight - dialogueH));
    const ctrlCap = ctrlFull > ctrlRoom + 1 ? `${Math.max(FIT_MIN_CTRL_H, ctrlRoom)}px` : '';
    if (controlsSlot.style.maxHeight !== ctrlCap) controlsSlot.style.maxHeight = ctrlCap;
    if (ctrlCap && parseFloat(ctrlCap) < ctrlMin) controlsSlot.style.minHeight = ctrlCap;
    controlsSlot.classList.toggle('is-scroll', Boolean(ctrlCap));
    syncMore();
    if (evtCurrent) placeEvtLine();
    return capW;
  }
  /** The buttons go on below the edge of their area: it fades out there until they are scrolled to the end. */
  function syncMore() {
    const more = controlsSlot.classList.contains('is-scroll') && controlsSlot.scrollHeight - controlsSlot.clientHeight - controlsSlot.scrollTop > 6;
    controlsSlot.classList.toggle('is-more', more);
  }
  controlsSlot.addEventListener('scroll', syncMore, { passive: true });
  function queueFit() {
    if (fitFrame || typeof globalThis.requestAnimationFrame !== 'function') return;
    fitFrame = globalThis.requestAnimationFrame(syncFit);
  }

  function syncRoadLayout() {
    queueFit();
    const box = root.parentElement;
    if (!box) return;
    let width = box.clientWidth;
    try {
      const cs = globalThis.getComputedStyle?.(box);
      if (cs) width -= (parseFloat(cs.paddingLeft) || 0) + (parseFloat(cs.paddingRight) || 0);
    } catch { /* keep clientWidth */ }
    // The site's menu stands left of the game: windows open over the middle of the game, not of the browser (menu_kit.mjs).
    const at = box.getBoundingClientRect();
    box.style.setProperty('--pk-mid', `${Math.max(0, Math.round(at.left + at.right - (globalThis.innerWidth || 0)))}px`);
    const wide = width >= SIDE_PANEL_MIN_WIDTH && !root.classList.contains('is-turned');
    root.classList.toggle('is-wide', wide);
    const room = (width - CARD_MAX_W) / 2 - 8; // right of the widest card, up to the host edge
    if (wide) root.style.setProperty('--pk-side-w', `${Math.floor(Math.max(132, Math.min(184, room)))}px`);
    else root.style.removeProperty('--pk-side-w');
  }
  let roadResizeObserver = null;
  if (typeof globalThis.ResizeObserver === 'function' && root.parentElement) {
    roadResizeObserver = new globalThis.ResizeObserver(syncRoadLayout);
    roadResizeObserver.observe(root.parentElement);
    // The buttons area can change height (road ↔ battle): the stage cap follows on the next frame.
    roadResizeObserver.observe(controlsSlot);
    // A narrower card can wrap the line onto one more row: fit again with the taller box.
    roadResizeObserver.observe(dialogueBox);
    // A pill more or less can break the header once more. (The guide line never changes its height.)
    roadResizeObserver.observe(headerBar);
    if (siteToast) roadResizeObserver.observe(siteToast);
  }
  globalThis.addEventListener?.('resize', queueFit);
  syncRoadLayout();

  // Internal animation cancellation state
  let animToken = 0;
  const activeTimers = new Map();
  let lastBg = '';
  let lastEnemyGround = '';
  let lastPlayerGround = '';
  let lastEnemySpriteSrc = '';
  let lastPlayerSpriteSrc = '';
  let lastSceneKey = '';
  let playerGenderState = 'male';

  function wait(ms, token) {
    if (token !== animToken) return Promise.resolve(false); // cut short: not one timer more
    if (ms <= 0 || isFastAnim()) return Promise.resolve(token === animToken);
    return new Promise((resolve) => {
      const id = setTimeout(() => {
        activeTimers.delete(id);
        resolve(token === animToken);
      }, ms);
      activeTimers.set(id, resolve);
    });
  }

  // Battle result lines (damage, effectiveness, stat changes, EXP, level up, faint, prize…) stay up long
  // enough to read; a tap on the text box (or the stage) moves on at once. Move-use lines keep their pace.
  let readHoldSkip = null;
  function readHoldMs(text) {
    const len = Array.from(String(text || '')).length;
    return Math.max(READ_HOLD_MIN_MS, Math.min(READ_HOLD_MAX_MS, READ_HOLD_BASE_MS + len * READ_HOLD_PER_CHAR_MS));
  }
  function readHold(ms, token) {
    if (token !== animToken) return Promise.resolve(false);
    if (ms <= 0 || isFastAnim() || hurry) {
      hurry = false;
      return Promise.resolve(token === animToken);
    }
    return new Promise((resolve) => {
      let id = null;
      const done = () => {
        if (id !== null) {
          clearTimeout(id);
          activeTimers.delete(id);
          id = null;
        }
        if (readHoldSkip === done) readHoldSkip = null;
        dialogueBox.classList.remove('is-ready');
        resolve(token === animToken);
      };
      id = setTimeout(done, ms);
      activeTimers.set(id, () => done());
      readHoldSkip = done;
      // `▼`: a tap continues.
      dialogueBox.classList.add('is-ready');
    });
  }
  // A press during an animation (HP draining, a lunge) counts for the line it belongs to: its reading time is over.
  let hurry = false;
  let playToken = -1; // the battle lines being played
  /** True when a reading hold was waiting (and is now skipped). */
  function skipReadHold() {
    if (!readHoldSkip) {
      if (playToken !== animToken) return false;
      hurry = true;
      return true;
    }
    readHoldSkip();
    return true;
  }
  stageEl.addEventListener('click', () => { skipReadHold(); });

  // --- Event lines (queued) and short alerts ---
  const evtQueue = [];
  let evtTimer = null;
  function placeEvtLine() {
    evtLine.style.top = `${Math.round(stageEl.offsetHeight)}px`;
  }
  function finishEvt() {
    if (evtTimer) clearTimeout(evtTimer);
    evtTimer = null;
    const cur = evtCurrent;
    evtCurrent = null;
    evtLine.hidden = true;
    stageEl.classList.remove('has-evt');
    evtItem.hidden = true;
    evtItem.classList.remove('is-pop');
    cur?.resolve(true);
    pumpEvt();
    syncCover();
  }
  function pumpEvt() {
    if (evtCurrent || !evtQueue.length || !root.isConnected) return;
    const next = evtQueue.shift();
    const { passive } = next;
    evtCurrent = { ...next, armedAt: performance.now() + NOTICE_ARM_MS };
    evtText.textContent = next.text;
    placeEvtLine();
    evtLine.classList.toggle('is-passive', passive);
    evtLine.hidden = false;
    // Not said by whoever stands on the stage: they come back with their own words (`stay`: it is their doing).
    // From the next frame on: a screen change that starts right now still fades the old picture out.
    globalThis.requestAnimationFrame?.(() => { if (evtCurrent) stageEl.classList.toggle('has-evt', !evtCurrent.stay); });
    if (next.icon) {
      // A TM shows its disc, a picture cut from the sheet (a node); everything else is an image of its own.
      if (typeof next.icon !== 'string') evtItem.replaceChildren(next.icon);
      else {
        evtImg.src = next.icon;
        evtItem.replaceChildren(evtImg);
      }
      evtItem.hidden = false;
      evtItem.classList.remove('is-pop');
      void evtItem.offsetWidth;
      evtItem.classList.add('is-pop');
    } else {
      evtItem.hidden = true;
    }
    if (passive) evtTimer = setTimeout(finishEvt, evtQueue.length ? 300 : 900);
    else syncCover();
  }
  /** Consumes a tap / key while an event line waits. True when the input belonged to it. */
  function advanceEvt() {
    if (!evtCurrent || evtCurrent.passive) return false;
    if (performance.now() >= evtCurrent.armedAt) finishEvt();
    return true;
  }
  function announce(text, { icon = '', stay = false, place = '' } = {}) {
    if (!text) return Promise.resolve(false);
    return new Promise((resolve) => {
      // Test hook (`__pkFastAnim`, read when the line is announced): the line shows but lets every
      // tap through and leaves by itself.
      evtQueue.push({ text: String(text), icon: icon || '', stay, place, passive: Boolean(globalThis.window?.__pkFastAnim), resolve });
      pumpEvt();
    });
  }
  /** The player is at `place` now: lines and alerts of anywhere else are gone for good. */
  function dropEventsElsewhere(place) {
    const gone = evtQueue.filter((it) => it.place !== place);
    evtQueue.splice(0, evtQueue.length, ...evtQueue.filter((it) => it.place === place));
    if (evtCurrent && evtCurrent.place !== place) finishEvt();
    for (const it of gone) it.resolve(false);
    if (alertPlace !== place) hideAlert();
  }
  function clearEvents() {
    const waiting = evtQueue.splice(0);
    if (evtCurrent) finishEvt();
    for (const it of waiting) it.resolve(false);
  }
  // Taps on the stage / dialogue go to a waiting event line first.
  viewportCard.addEventListener('click', (ev) => {
    if (!evtCurrent || evtCurrent.passive) return;
    if (alertEl.contains(ev.target)) return;
    ev.stopPropagation();
    ev.preventDefault();
    advanceEvt();
  }, true);

  let alertTimer = null;
  let alertPlace = '';
  // A window that stands on the bottom of the screen moves its title when it grows: the alert on it goes along.
  const alertFollow = typeof ResizeObserver === 'function' ? new ResizeObserver(() => { if (!alertEl.hidden && alertEl.classList.contains('is-on-head')) coverHead(alertEl.parentNode); }) : null;
  function hideAlert() {
    if (alertTimer) clearTimeout(alertTimer);
    alertFollow?.disconnect();
    alertTimer = null;
    alertEl.hidden = true;
  }
  // Carry the same notification (and original expiry) across a modal refresh.
  function placeAlert(container = null) {
    const parent = container?.isConnected ? container : viewportCard;
    if (alertEl.parentNode !== parent) parent.appendChild(alertEl);
    alertEl.classList.toggle('is-in-modal', parent !== viewportCard);
    alertEl.classList.remove('is-on-head');
    Object.assign(alertEl.style, { top: '', left: '', width: '', maxWidth: '', minHeight: '' });
    if (parent !== viewportCard) coverHead(parent);
  }
  /** In a narrow window the alert lies on the whole title bar up to the close button: half a title beside it reads as a mistake. */
  function coverHead(backdrop) {
    const bar = [...backdrop.querySelectorAll('.pk-modal-head')].filter((n) => n.getClientRects().length).pop();
    const head = bar?.getBoundingClientRect();
    if (!head?.width) return;
    const [from, close] = [backdrop.getBoundingClientRect(), bar.querySelector('.pk-close-btn')?.getBoundingClientRect()];
    if (head.width > 600) {
      // Wide: the title stays in sight, so the alert keeps to the room between its last word and the close button.
      const start = Math.max(...[...bar.querySelectorAll('.pk-modal-title-wrap > *')].map((n) => n.getBoundingClientRect().right)) + 12;
      const room = (close?.width ? close.left : head.right) - 12 - start;
      if (room >= 200) {
        if (alertEl.getBoundingClientRect().left < start) Object.assign(alertEl.style, { left: `${start + room / 2 - from.left}px`, maxWidth: `${room}px` });
        return;
      }
    }
    alertFollow?.observe(bar.parentElement);
    const left = head.left + 8;
    const right = (close?.width ? close.left : head.right) - 8;
    alertEl.classList.add('is-on-head');
    Object.assign(alertEl.style, {
      top: `${head.top - from.top + 7}px`, left: `${(left + right) / 2 - from.left}px`, width: `${right - left}px`, minHeight: `${head.height - 14}px`,
    });
  }
  function notify(text, { container = null, place = '' } = {}) {
    if (!text) return;
    alertPlace = place;
    alertEl.classList.remove('is-in');
    alertEl.textContent = String(text);
    alertEl.hidden = false;
    placeAlert(container); // measures the words, so they come first
    void alertEl.offsetWidth;
    alertEl.classList.add('is-in');
    if (alertTimer) clearTimeout(alertTimer);
    alertTimer = setTimeout(hideAlert, Math.max(NOTIFY_MS, 1200 + Array.from(String(text)).length * 70));
  }
  alertEl.addEventListener('click', (ev) => {
    ev.stopPropagation();
    hideAlert();
  });

  function clearTransientClasses() {
    for (const node of [enemySprite, playerSprite, enemyActor, playerActor, stageEl]) {
      node.classList.remove(
        'pk-lunge-player',
        'pk-lunge-enemy',
        'pk-hit',
        'pk-faint',
        'pk-shake-stage',
        'pk-flash-stage',
        'pk-caught-hide',
      );
    }
    ballFx.classList.remove('pk-ball-throwing', 'pk-ball-shaking', 'pk-ball-caught', 'pk-ball-open');
    ballFx.hidden = true;
  }

  // --- Click-to-continue overlays (captioned scene cut, VS cut-in). One can wait at a time. ---
  let pendingOverlay = null;
  let overlayEpoch = 0;

  function hideSceneCut() {
    sceneCutEl.hidden = true;
    sceneCutEl.classList.remove('is-on', 'has-caption');
  }

  function hideVsBanner() {
    vsBanner.hidden = true;
    vsBanner.classList.remove('pk-vs-active', 'pk-vs-out');
  }

  /** Resolves true on a stage click (or `dismissOverlay()`), false when cancelled. */
  function waitForOverlayClick({ armDelay = 0, onCancel } = {}) {
    if (pendingOverlay) pendingOverlay.cancel();
    return new Promise((resolve) => {
      const armedAt = performance.now() + armDelay;
      const entry = {
        dismiss() {
          if (performance.now() >= armedAt) settle(true);
        },
        cancel() {
          settle(false);
        },
      };
      function onClick(ev) {
        ev.stopPropagation();
        entry.dismiss();
      }
      function settle(ok) {
        if (pendingOverlay !== entry) return;
        pendingOverlay = null;
        stageEl.removeEventListener('click', onClick);
        if (!ok && typeof onCancel === 'function') onCancel();
        resolve(ok);
      }
      stageEl.addEventListener('click', onClick);
      pendingOverlay = entry;
    });
  }

  /** Enter/Space/dialogue click: true while an overlay is waiting (the input belongs to it). */
  function dismissOverlay() {
    if (!pendingOverlay) return false;
    pendingOverlay.dismiss();
    return true;
  }

  /**
   * Settles a waiting scene cut / VS cut-in right away (their promises resolve false), removes
   * their listeners and hides both overlays. Safe to call at any time.
   */
  function cancelPendingOverlays() {
    overlayEpoch += 1;
    if (pendingOverlay) pendingOverlay.cancel();
    hideSceneCut();
    hideVsBanner();
    if (scenePending) {
      scenePending = false;
      syncAdvanceHint();
    }
  }

  // --- 공중날기, 비전머신 기술 -----------------------------------------------------------------
  let flight = null;
  let flightSwapping = false; // the destination is being drawn: its own `cancelAnimations()` leaves the flight alone

  /**
   * `play` = `playFly` or `playFieldMove`, over the stage. `onDark` draws the next place under the black (it always runs once).
   * Reduced motion shortens it to a 250ms fade. Resolves false when cancelled.
   */
  async function playSequence(play, { onDark, ...opts } = {}) {
    flight?.cancel();
    cancelPendingOverlays();
    if (globalThis.__pkFastAnim) {
      onDark?.();
      return true;
    }
    // Only the stage reacts (a tap ends the flight early); the menus and controls wait.
    const waiting = [...root.children].filter((node) => !node.contains(stageEl) && !node.inert);
    for (const node of waiting) node.inert = true;
    const run = play(stageEl, {
      ...opts, short: isFastAnim(),
      onDark: () => {
        flightSwapping = true;
        try {
          onDark?.();
        } finally {
          flightSwapping = false;
        }
      },
    });
    flight = run;
    try {
      return await run.done;
    } finally {
      if (flight === run) flight = null;
      for (const node of waiting) node.inert = false;
    }
  }

  function cancelAnimations() {
    if (!flightSwapping) flight?.cancel();
    animToken += 1;
    heldLooks.player = null;
    heldLooks.enemy = null;
    for (const [id, resolve] of activeTimers) {
      clearTimeout(id);
      resolve(false);
    }
    activeTimers.clear();
    finishTypewriter();
    cancelPendingOverlays();
    clearTransientClasses();
  }

  function setImgIfChanged(img, src) {
    if (!src) {
      img.hidden = true;
      img.removeAttribute('src');
      return;
    }
    img.hidden = false;
    if (img.getAttribute('src') !== src) {
      img.src = src;
    }
  }

  // --- Stage transitions -------------------------------------------------------------------
  // The DOM switches at once (state stays synchronous for the game code); what the player sees is
  // a short cross-fade: a snapshot of the old picture ("ghost", same `.pk-stage` classes and vars so
  // every clone keeps its exact place) fades out, and once the new images are decoded and the old
  // picture is past half-way, the new layers fade in. The dialogue follows the picture: a new
  // speaker name / line is held back (the old line fades out with the old picture) and appears in
  // the frame the new picture starts fading in, so no new name or word ever sits over the old
  // character. A new change while one runs snaps the running fade-in to its end state first, so
  // rapid clicks never stack animations.
  let xfToken = 0;
  let xfGhost = null;
  let xfGhostAnim = null;
  let xfGhostMid = null; // resolves when the fading ghost is past half-way
  const xfHolds = new Map(); // layer -> holding Animation (opacity 0)
  let xfReveals = [];
  // Held dialogue: { queued: { text, opts, resolve } | null, fade, done, release }
  let textHold = null;

  function canAnimateNode(node) {
    return Boolean(node && typeof node.animate === 'function');
  }

  function isRendered(node) {
    if (!node || node.hidden || !node.isConnected) return false;
    if (node.getClientRects().length === 0) return false;
    const cs = globalThis.getComputedStyle?.(node);
    return !cs || (cs.visibility !== 'hidden' && cs.display !== 'none');
  }

  function finishReveals() {
    for (const a of xfReveals) {
      try { a.finish(); } catch { /* already gone */ }
    }
    xfReveals = [];
  }

  function dropGhost() {
    if (xfGhostAnim) {
      try { xfGhostAnim.cancel(); } catch { /* ignore */ }
      xfGhostAnim = null;
    }
    xfGhost?.remove();
    xfGhost = null;
    xfGhostMid = null;
  }

  function holdText() {
    if (textHold) return;
    let release;
    const done = new Promise((resolve) => { release = resolve; });
    textHold = { queued: null, fade: null, done, release };
  }

  /** Shows the held line now (typing starts here); `fadeIn` eases the new name / line in. */
  function releaseText({ fadeIn = true } = {}) {
    const hold = textHold;
    if (!hold) return;
    textHold = null;
    hold.fade?.cancel();
    const q = hold.queued;
    if (q) {
      // A line queued before a later cancel shows at once instead of half-typing.
      const stale = q.opts.token !== animToken;
      setDialogueNow(q.text, { ...q.opts, instant: q.opts.instant || stale }).then(q.resolve);
      if (fadeIn && !isFastAnim()) {
        for (const n of [speakerTag, dialogueText]) {
          if (canAnimateNode(n)) xfReveals.push(n.animate([{ opacity: 0 }, { opacity: 1 }], { duration: XF_IN_MS, easing: 'ease-out' }));
        }
      }
    }
    hold.release();
  }

  /** Resolves once a held line is on screen (right away when none is held). */
  function textShown() {
    return textHold ? textHold.done : Promise.resolve();
  }

  /** Ends any running transition at its end state (new picture and line fully visible). */
  function finishTransition() {
    xfToken += 1;
    finishReveals();
    for (const a of xfHolds.values()) {
      try { a.cancel(); } catch { /* ignore */ }
    }
    xfHolds.clear();
    dropGhost();
    releaseText({ fadeIn: false });
  }

  function decodeShown(layers) {
    const imgs = [];
    for (const layer of layers) {
      if (!isRendered(layer)) continue;
      const list = layer.tagName === 'IMG' ? [layer] : Array.from(layer.querySelectorAll('img'));
      for (const img of list) {
        if (img.hidden || !img.getAttribute('src') || typeof img.decode !== 'function') continue;
        imgs.push(img.decode().catch(() => {}));
      }
    }
    if (!imgs.length) return Promise.resolve();
    return Promise.race([
      Promise.all(imgs),
      new Promise((resolve) => { setTimeout(resolve, XF_DECODE_CAP_MS); }),
    ]);
  }

  function cloneForGhost(node) {
    const copy = node.cloneNode(true);
    copy.removeAttribute('id');
    copy.removeAttribute('role');
    copy.removeAttribute('tabindex');
    copy.removeAttribute('aria-label');
    copy.classList.remove('pk-lunge-player', 'pk-lunge-enemy', 'pk-hit');
    for (const inner of copy.querySelectorAll('.pk-lunge-player, .pk-lunge-enemy, .pk-hit')) {
      inner.classList.remove('pk-lunge-player', 'pk-lunge-enemy', 'pk-hit');
    }
    return copy;
  }

  /** Fade-out of the ghost (linear, so "half-way" is half the time) and of a replaced line. */
  function startGhostFade() {
    const ghost = xfGhost;
    const anim = ghost.animate([{ opacity: 1 }, { opacity: 0 }], {
      duration: XF_OUT_MS,
      easing: 'linear',
      fill: 'forwards',
    });
    xfGhostAnim = anim;
    anim.finished.then(() => {
      if (xfGhost === ghost) dropGhost();
    }, () => {});
    if (textHold?.queued && !textHold.fade && canAnimateNode(dialogueText)) {
      const fades = [speakerTag, dialogueText].map((n) => n.animate([{ opacity: 1 }, { opacity: 0 }], {
        duration: XF_OUT_MS,
        easing: 'linear',
        fill: 'forwards',
      }));
      textHold.fade = { cancel: () => fades.forEach((a) => a.cancel()) };
    }
    xfGhostMid = anim.ready.catch(() => {}).then(() => new Promise((resolve) => {
      setTimeout(resolve, Math.round(XF_OUT_MS * XF_OVERLAP_AT));
    }));
  }

  /**
   * Runs `apply` (synchronous DOM changes) with a cross-fade: `layers` as they look now fade out,
   * the same layers fade in once their images are decoded. `withBg`: the backdrop changes too (the
   * old one fades away above the new one, after the new one is decoded). `over`: most of the picture stays (the same map
   * with another place on it), so the new one stands at once under the old one, or it would blink.
   */
  let xfApplying = false;
  function stageTransition(layers, apply, { withBg = false, over = false } = {}) {
    if (xfApplying) {
      apply();
      return;
    }
    if (flightSwapping || isFastAnim() || !stageEl.isConnected || sceneCutEl.classList.contains('is-on')
      || !canAnimateNode(stageEl)) {
      if (xfHolds.size || xfGhost || textHold) finishTransition();
      apply();
      return;
    }
    finishReveals();
    const token = ++xfToken;
    const shown = layers.filter((n) => !xfHolds.has(n) && isRendered(n));
    const bgShown = withBg && isRendered(bgImg) && Boolean(bgImg.getAttribute('src'));
    if (shown.length || bgShown) {
      if (!xfGhost) {
        // A sibling laid exactly over the stage's box (not a child: the stage's new classes must not
        // restyle the old picture).
        const ghost = el('div', { class: stageEl.className, 'aria-hidden': 'true', inert: '' });
        ghost.classList.add('pk-stage-ghost');
        ghost.classList.remove('pk-shake-stage', 'pk-flash-stage');
        const inline = stageEl.getAttribute('style');
        if (inline) ghost.setAttribute('style', inline);
        ghost.style.top = `${stageEl.offsetTop + stageEl.clientTop}px`;
        ghost.style.left = `${stageEl.offsetLeft + stageEl.clientLeft}px`;
        ghost.style.width = `${stageEl.clientWidth}px`;
        ghost.style.height = `${stageEl.clientHeight}px`;
        viewportCard.insertBefore(ghost, stageEl.nextSibling);
        xfGhost = ghost;
      }
      if (bgShown) xfGhost.prepend(cloneForGhost(bgImg));
      for (const n of shown) xfGhost.appendChild(cloneForGhost(n));
    }
    // From here every new line waits for the new picture.
    holdText();
    xfApplying = true;
    try {
      apply();
    } finally {
      xfApplying = false;
    }
    for (const n of over ? [] : layers) {
      if (xfHolds.has(n) || !canAnimateNode(n)) continue;
      xfHolds.set(n, n.animate([{ opacity: 0 }, { opacity: 0 }], { duration: 600000, fill: 'forwards' }));
    }
    Promise.all([decodeShown(layers), withBg ? decodeShown([bgImg]) : null]).then(() => {
      if (token !== xfToken) return undefined;
      if (xfGhost && !xfGhostAnim) startGhostFade();
      return xfGhostMid || undefined;
    }).then(() => {
      if (token !== xfToken) return;
      const held = Array.from(xfHolds.entries());
      xfHolds.clear();
      for (const [n, hold] of held) {
        try { hold.cancel(); } catch { /* ignore */ }
        if (!isRendered(n)) continue;
        try {
          xfReveals.push(n.animate([{ opacity: 0, offset: 0 }], { duration: XF_IN_MS, easing: 'ease-out' }));
        } catch {
          xfReveals.push(n.animate([{ opacity: 0 }, { opacity: 1 }], { duration: XF_IN_MS, easing: 'ease-out' }));
        }
      }
      releaseText();
    });
  }

  /** Layers that make up the stage picture (everything but the backdrop and the overlays). */
  function stageLayers() {
    return [
      townLayer, enemyGroundImg, playerGroundImg, weatherPill, enemyShadow, enemyActor, playerActor,
      enemyHud.card, playerHud.card,
    ];
  }

  function stageMode() {
    if (stageEl.classList.contains('is-town')) return 'town';
    if (stageEl.classList.contains('is-battle')) return 'battle';
    if (stageEl.classList.contains('is-story')) return 'story';
    return '';
  }

  /** Src the sprite will show after `setImgIfChanged(img, src)` ('' = hidden). */
  function shownSrc(img, actor) {
    if (actor.hidden || img.hidden) return '';
    return img.getAttribute('src') || '';
  }

  /**
   * Dialogue line (+ speaker name). During a screen change the line waits for the new picture
   * (see `stageTransition`); the latest one wins and the promise resolves when it has been typed.
   */
  function setDialogue(text, { speaker = '', instant = false, token = animToken } = {}) {
    if (textHold) {
      const prev = textHold.queued;
      return new Promise((resolve) => {
        textHold.queued = { text, opts: { speaker, instant, token }, resolve };
        prev?.resolve(prev.opts.token === animToken);
      });
    }
    return setDialogueNow(text, { speaker, instant, token });
  }

  function setDialogueNow(text, { speaker = '', instant = false, token = animToken } = {}) {
    const cleanText = text == null ? '' : String(text);
    if (speaker) {
      speakerTag.textContent = speaker;
      speakerTag.hidden = false;
    } else {
      speakerTag.hidden = true;
      speakerTag.textContent = '';
    }

    fullDialogueText = cleanText;
    finishTypewriter();
    if (!instant) hubLineRead = null; // said anew, not a screen drawn again
    if (!instant && cleanText) dialogueBox.classList.remove('is-map');
    syncTalk();

    if (instant || isFastAnim() || !cleanText) {
      setTyped(cleanText, '');
      syncAdvanceHint();
      return Promise.resolve(token === animToken);
    }

    setTyped('', cleanText);
    const chars = Array.from(cleanText);
    const stepMs = chars.length > 50 ? 10 : 14;
    let i = 0;

    return new Promise((resolve) => {
      typeResolve = () => resolve(token === animToken);
      const tick = () => {
        if (token !== animToken) {
          typeTimer = null;
          syncAdvanceHint();
          if (typeResolve) {
            const fn = typeResolve;
            typeResolve = null;
            fn();
          }
          return;
        }
        i = Math.min(chars.length, i + 2);
        setTyped(chars.slice(0, i).join(''), chars.slice(i).join(''));
        if (i >= chars.length) {
          typeTimer = null;
          syncAdvanceHint();
          if (typeResolve) {
            const fn = typeResolve;
            typeResolve = null;
            fn();
          }
          return;
        }
        typeTimer = setTimeout(tick, stepMs);
      };
      typeTimer = setTimeout(tick, stepMs);
      syncAdvanceHint();
    });
  }

  function updateWeatherPill(battle) {
    const parts = [];
    /** `\u00a04턴`: a name and its turns stay on one line. */
    const left = (turns) => (turns > 0 ? `\u00a0${turns}턴` : '');
    const wRaw = typeof battle?.weather === 'object' ? battle.weather?.type : battle?.weather;
    const tRaw = typeof battle?.terrain === 'object' ? battle.terrain?.type : battle?.terrain;
    if (battle?.strongWeather && STRONG_WEATHER_LABELS[wRaw]) parts.push(STRONG_WEATHER_LABELS[wRaw]);
    else if (wRaw && WEATHER_LABELS[String(wRaw).toLowerCase()]) {
      // The weather of the place itself never ends: only its name.
      parts.push(WEATHER_LABELS[String(wRaw).toLowerCase()] + (wRaw === battle.baseWeather ? '' : left(battle.weatherTurns)));
    }
    if (tRaw && TERRAIN_LABELS[String(tRaw).toLowerCase()]) {
      parts.push(TERRAIN_LABELS[String(tRaw).toLowerCase()] + left(battle.terrainTurns));
    }
    for (const [key, label] of [['trickRoomTurns', '트릭룸'], ['wonderRoomTurns', '원더룸'], ['gravityTurns', '중력'], ['waterSportTurns', '물놀이']]) {
      if (battle?.[key] > 0) parts.push(label + left(battle[key]));
    }
    if (!parts.length) {
      weatherPill.hidden = true;
      weatherPill.textContent = '';
    } else {
      weatherPill.textContent = parts.join('\u00a0· ');
      weatherPill.hidden = false;
    }
  }

  function updateStatusChip(chip, status) {
    if (!status) {
      chip.hidden = true;
      chip.textContent = '';
      chip.className = 'pk-pt-status';
      chip.removeAttribute('data-pk-status');
      return;
    }
    const label = STATUS_LABELS[status] || status;
    chip.textContent = label;
    chip.dataset.pkStatus = status;
    chip.hidden = false;
  }

  function updateStagesRow(row, mon) {
    const stages = mon?.stages || mon?.statStages || mon?.boosts || {};
    const chips = [];
    for (const [k, v] of Object.entries(stages)) {
      const n = Number(v);
      if (!Number.isFinite(n) || n === 0) continue;
      const short = STAT_SHORT_KO[k] || k;
      chips.push(
        el('span', { class: `pk-stage-chip ${n > 0 ? 'pk-stage-up' : 'pk-stage-down'}` }, [
          `${short}${n > 0 ? '+' : ''}${n}`,
        ]),
      );
    }
    row.replaceChildren(...chips);
  }

  function updatePartyDots(container, party, labelPrefix = '남은 포켓몬') {
    if (!Array.isArray(party) || party.length === 0) {
      container.hidden = true;
      container.replaceChildren();
      container.removeAttribute('aria-label');
      return;
    }
    const total = Math.min(6, party.length);
    const slots = [];
    let aliveCount = 0;
    for (let i = 0; i < 6; i++) {
      if (i >= total) {
        slots.push(el('span', { class: 'pk-ball-slot is-empty', dataset: { state: 'empty' } }));
        continue;
      }
      const m = party[i];
      const hp = Number(m?.hp ?? m?.maxHp ?? 1);
      const alive = hp > 0 && !m?.fainted && m?.status !== 'fnt';
      const state = !alive ? 'fnt' : m?.status ? 'status' : 'alive';
      if (alive) aliveCount += 1;
      slots.push(el('span', { class: `pk-ball-slot is-${state}`, dataset: { state } }));
    }
    container.replaceChildren(...slots);
    container.setAttribute('aria-label', `${labelPrefix} ${aliveCount}/${total}`);
    container.hidden = false;
  }

  /** Whom the player takes it for: the one an Illusion copies (until the line that ends it is played), else itself. */
  const takenFor = (side, mon) => heldLooks[side]?.guise || mon?.illusion || mon;

  function nameHud(hud, db, mon, side, veiled = false) {
    const as = takenFor(side, mon);
    const displayName = as.nickname || as.nameKo || lookupSpecies(db, as)?.nameKo || '포켓몬';
    const g = formatGender(shownGender(as));
    hud.name.textContent = displayName;
    hud.name.classList.toggle('is-long', displayName.length > 8);
    hud.shiny.hidden = veiled || as.shiny !== true;
    hud.gender.textContent = veiled ? '' : g.symbol;
    hud.gender.className = `pk-hud-gender ${g.cls}`;
  }

  /** `veiled` = in disguise: only the name it goes by and the HP bar, nothing to tell it from the others. */
  function renderHud(hud, db, mon, side, party, showDots, veiled = false) {
    if (!mon) {
      hud.card.hidden = true;
      return;
    }
    const species = lookupSpecies(db, mon);
    const { hp, maxHp, pct } = normalizeHp(mon);
    const status = getEffectiveStatus(mon, hp);
    const lvNum = mon.level ?? mon.lv ?? 1;

    hud.card.hidden = false;
    nameHud(hud, db, mon, side, veiled);
    hud.lv.textContent = veiled ? '' : `Lv.${lvNum}`;

    paintHp(hud.hpFill, pct);

    if (side === 'enemy') {
      hud.hpText.textContent = `${Math.ceil(pct)}%`;
      updatePartyDots(hud.partyDots, showDots ? party : []);
    } else {
      hud.hpText.textContent = `${hp} / ${maxHp}`;
      updatePartyDots(hud.partyDots, showDots ? party : [], '내 남은 포켓몬');
      if (hud.expFill) {
        const expPct = computeExpPct(db, mon, species);
        hud.expFill.style.width = `${expPct.toFixed(1)}%`;
      }
    }

    updateStatusChip(hud.statusBadge, status);
    updateStagesRow(hud.stagesRow, mon);
    syncMegaMark(hud, db, veiled || mon.looksKey ? null : lookNow(side, mon)?.key || mon.megaKey);
  }

  let shownPoints = 0;
  /** Points were spent: their number blinks twice, in whole steps. */
  function blinkPoints() {
    if (isFastAnim() || !pointsEl.animate) return;
    const { backgroundColor, color } = getComputedStyle(pointsEl);
    const on = { backgroundColor: '#f8d030', color: '#283038', easing: 'steps(1, end)' };
    const off = { backgroundColor, color, easing: 'steps(1, end)' };
    pointsEl.animate([on, off, on, off, off], { duration: 560 });
  }

  function updateHeader(info = {}) {
    if (info.guide !== undefined) {
      const on = info.guideOn === true;
      root.classList.toggle('is-guiding', on);
      root.classList.toggle('has-guide', on && Boolean(info.guide));
      goal.textContent = info.guide;
      guideSwitch?.setChecked(on);
    }
    if (info.unsaved !== undefined) unsavedBtn.hidden = !info.unsaved;
    if (info.regionName !== undefined) {
      regionPill.textContent = info.regionName || regionOf().nameKo;
    }
    if (info.locationKo !== undefined) {
      setPlace(info.locationKo || '');
    }
    if (info.points !== undefined) {
      const p = Math.max(0, Math.floor(Number(info.points) || 0));
      pointsEl.textContent = `${p.toLocaleString('ko-KR')} P`;
      pointsEl.classList.toggle('is-empty', p < 1);
      if (p < shownPoints && info.devMode !== true) blinkPoints();
      shownPoints = p;
    }
    if (info.money !== undefined) {
      const m = Math.max(0, Math.floor(Number(info.money) || 0));
      moneyEl.textContent = `${m.toLocaleString('ko-KR')}원`;
    }
    if (info.badgesCount !== undefined) {
      const b = Math.max(0, Math.floor(Number(info.badgesCount) || 0));
      badgeEl.textContent = `배지 ${b}/${regionOf().totalBadges}`;
      badgeEl.hidden = false;
    }
    if (info.shinyBoost !== undefined) {
      boostEl.hidden = !(info.shinyBoost > 0);
      boostEl.textContent = info.shinyBoost > 0 ? `이로치 ${info.shinyBoost}` : '';
      boostEl.title = info.shinyBoostKo || '';
    }
    if (speedSwitch && info.speedMode !== undefined) {
      speedSwitch.setChecked(Boolean(info.speedMode));
    }
    if (info.devMode !== undefined) {
      headerDevMode = Boolean(info.devMode);
      if (devSwitch) devSwitch.setChecked(headerDevMode);
      pointsEl.classList.toggle('is-dev-free', headerDevMode);
    }
    if (info.repelRemaining !== undefined || info.devNoWild !== undefined || info.devMode !== undefined) {
      const r = Math.max(0, Math.floor(Number(info.repelRemaining) || 0));
      if (headerDevMode) {
        // Dev mode never counts repels: only the wild-block badge, and only while it is on.
        repelEl.textContent = info.devNoWild === true ? '야생 차단 중' : '';
        repelEl.hidden = info.devNoWild !== true;
      } else if (r > 0) {
        const kind = REPEL_SHORT_KO[info.repelActiveType] || '스프레이';
        repelEl.textContent = `${kind} ${r}명`;
        repelEl.title = `스프레이 효과: 트레이너 ${r}명을 만날 때까지 야생 포켓몬이 나오지 않아요`;
        repelEl.dataset.repel = String(info.repelActiveType || '');
        repelEl.hidden = false;
      } else {
        repelEl.hidden = true;
      }
    }
  }

  /** Backdrop and pads in the light of the hour (a battle keeps the ones it began with: `setBackdrop`). */
  const sceneNow = ({ bg, enemyGround, playerGround } = {}) => timedScene({
    bg: bg || DEFAULT_BG,
    enemyGround: enemyGround || DEFAULT_ENEMY_GROUND,
    playerGround: playerGround || DEFAULT_PLAYER_GROUND,
  });

  /** Backdrop + pads; a change on screen cross-fades (old backdrop away once the new one is decoded). */
  function setBackdrop(opts = {}) {
    const nextBg = opts.bg || DEFAULT_BG;
    const nextEG = opts.enemyGround || DEFAULT_ENEMY_GROUND;
    const nextPG = opts.playerGround || DEFAULT_PLAYER_GROUND;
    const layers = [];
    if (nextEG !== lastEnemyGround) layers.push(enemyGroundImg);
    if (nextPG !== lastPlayerGround) layers.push(playerGroundImg);
    const withBg = nextBg !== lastBg;
    if (!withBg && !layers.length) return;
    stageTransition(layers, () => applyBackdrop(opts), { withBg });
  }

  function applyBackdrop({ bg, enemyGround, playerGround } = {}) {
    const nextBg = bg || DEFAULT_BG;
    const nextEG = enemyGround || DEFAULT_ENEMY_GROUND;
    const nextPG = playerGround || DEFAULT_PLAYER_GROUND;
    if (nextBg !== lastBg) {
      lastBg = nextBg;
      setImgIfChanged(bgImg, assetUrlFn(nextBg));
    }
    if (nextEG !== lastEnemyGround) {
      lastEnemyGround = nextEG;
      setImgIfChanged(enemyGroundImg, assetUrlFn(nextEG));
      // The enemy stands on the pad's ellipse centre, which sits at a different height per pad PNG.
      const pad = getEnemyBaseMeta(nextEG);
      stageEl.style.setProperty('--pk-pad-center-y', String(pad.centerYRatio));
      stageEl.style.setProperty('--pk-pad-ar', String(pad.w / pad.h));
    }
    if (nextPG !== lastPlayerGround) {
      lastPlayerGround = nextPG;
      setImgIfChanged(playerGroundImg, assetUrlFn(nextPG));
    }
  }

  /** Lowers the enemy sprite by its transparent bottom rows so the feet touch the actor's baseline. */
  function syncEnemyFoot() {
    const trim = lastEnemySpriteSrc ? getSpriteBottomTrim(lastEnemySpriteSrc) : 0;
    const isTrainer = enemySprite.classList.contains('pk-is-trainer');
    const isMega = !isTrainer && isMegaArt(lastEnemySpriteSrc);
    if (isMega) ensureMegaStyle();
    enemySprite.classList.toggle('pk-is-mega', isMega);
    // Pt pose: floaters hover above the pad by floatLift (addlY / 80), the shadow stays on the pad.
    const pose = lastEnemySpriteSrc && !isTrainer ? getSpritePose(lastEnemySpriteSrc) : null;
    const { scale, lift } = isMega
      ? fitMegaFoe({ lift: pose.floatLift, top: getSpriteTopTrim(lastEnemySpriteSrc), bottom: trim, pad: getEnemyBaseMeta(lastEnemyGround) })
      : { scale: isTrainer ? TRAINER_SPRITE_SCALE : 1, lift: pose ? pose.floatLift : 0 };
    const share = (n) => String(Math.round(n * 10000) / 10000);
    if (isMega) enemyActor.style.setProperty('--pk-mega-scale', share(scale));
    enemyActor.style.setProperty('--pk-bottom-trim', share(trim * scale));
    enemyActor.style.setProperty('--pk-float-lift', isMega ? share(lift) : String(lift));
    enemyShadow.dataset.shadow = pose ? pose.shadow : 'none';
    enemyShadow.style.setProperty('--pk-shadow-x', String(pose ? pose.shadowX : 0));
  }

  function setDialogueProgress(text) {
    const str = text ? String(text) : '';
    if (dialogueProgress.textContent !== str) dialogueProgress.textContent = str;
    dialogueProgress.hidden = !str;
  }

  function setDialogueSkip(fn) {
    skipHandler = typeof fn === 'function' ? fn : null;
    dialogueSkipBtn.hidden = !skipHandler;
  }

  /**
   * Fade to black, run `swap` under the cover, fade back. Returns a Promise:
   * true = played to the end, false = cancelled on the way.
   * - Without a caption: the quick automatic 280ms cut.
   * - With a caption (`\n` = title line + description): the cover stays, shows `눌러서 계속 ▼`
   *   and waits for a stage click / `dismissOverlay()`; it resolves as the fade-out starts.
   * `onCancel` runs synchronously when a waiting cut is cancelled after `swap` already ran.
   */
  function playSceneCut(caption, swap, { onCancel } = {}) {
    const runSwap = typeof swap === 'function' ? swap : () => {};
    const label = caption ? String(caption).replace(/\\n/g, '\n').trim() : '';
    if (isFastAnim()) {
      runSwap();
      return Promise.resolve(true);
    }
    const token = animToken;
    const epoch = overlayEpoch;
    const [titleLine, ...descLines] = label.split('\n').map((l) => l.trim()).filter(Boolean);
    sceneCutTitle.textContent = titleLine || '';
    sceneCutDesc.textContent = descLines.join('\n');
    sceneCutDesc.hidden = descLines.length === 0;
    sceneCutCaption.classList.toggle('has-desc', descLines.length > 0);
    sceneCutEl.classList.remove('is-on', 'has-caption');
    sceneCutEl.hidden = false;
    void sceneCutEl.offsetWidth;
    sceneCutEl.classList.add('is-on');
    scenePending = true;
    dialogueBox.classList.remove('is-ready');

    return new Promise((resolve) => {
      wait(SCENE_CUT_IN_MS, token).then((alive) => {
        if (!alive) {
          resolve(false);
          return;
        }
        if (epoch !== overlayEpoch) {
          // cancelPendingOverlays() hit during the fade-in: show the new scene without the cut.
          scenePending = false;
          runSwap();
          if (typeof onCancel === 'function') onCancel();
          resolve(false);
          return;
        }
        runSwap();
        if (!label) {
          scenePending = false;
          syncAdvanceHint();
          wait(SCENE_CUT_HOLD_MS, token).then((held) => {
            if (!held) {
              resolve(false);
              return;
            }
            sceneCutEl.classList.remove('is-on');
            wait(SCENE_CUT_OUT_MS, token).then((still) => {
              if (still) hideSceneCut();
              resolve(still);
            });
          });
          return;
        }
        sceneCutEl.classList.add('has-caption');
        waitForOverlayClick({ armDelay: SCENE_CUT_ARM_MS, onCancel }).then((ok) => {
          if (!ok) {
            resolve(false);
            return;
          }
          scenePending = false;
          sceneCutEl.classList.remove('is-on');
          wait(SCENE_CUT_OUT_MS + 60, token).then((still) => {
            if (still) hideSceneCut();
          });
          resolve(true);
        });
      });
    });
  }

  function playStageFx(fx) {
    const cls = fx === 'shake' ? 'pk-shake-stage' : fx === 'flash' ? 'pk-flash-stage' : '';
    if (!cls || isFastAnim()) return;
    const token = animToken;
    stageEl.classList.remove(cls);
    void stageEl.offsetWidth; // reflow so a repeated fx restarts from frame 0
    stageEl.classList.add(cls);
    wait(fx === 'shake' ? 220 : 380, token).then((alive) => {
      if (alive) stageEl.classList.remove(cls);
    });
  }

  function showSpeaker({
    sprite,
    nameKo,
    text,
    instant = false,
    bg,
    enemyGround,
    playerGround,
    fx,
    progressText,
    onSkip = null,
    advanceHint: wantsHint = false,
    sceneKey = '',
    sceneCut = '',
    skipCut = false,
    dark = false,
  } = {}) {
    // `cancelAnimations()` runs right before the DOM changes: a fade-out snapshot taken after it
    // would show a fainted / caught Pokémon again (it clears those classes).
    const scene = sceneNow({
      bg: bg || lastBg, enemyGround: enemyGround || lastEnemyGround, playerGround: playerGround || lastPlayerGround,
    });
    const nextBg = scene.bg;
    const caption = typeof sceneCut === 'string' ? sceneCut.trim() : '';
    const isNewLine = Boolean(sceneKey) && sceneKey !== lastSceneKey;
    const bgChanged = Boolean(sceneKey) && Boolean(lastSceneKey) && Boolean(lastBg) && nextBg !== lastBg;
    const canCut = !instant && !skipCut && !isFastAnim();
    const captionCut = canCut && isNewLine && Boolean(caption);
    const cut = captionCut || (canCut && bgChanged);
    lastSceneKey = sceneKey || '';

    const spriteStr = sprite ? String(sprite) : '';
    const isPokemonSprite = /^\.?\/?pokemon\//.test(spriteStr);
    const nextSpriteSrc = spriteStr
      ? (isPokemonSprite ? assetUrlFn(spriteStr) : trainerSpriteFn(spriteStr))
      : '';

    let textShown = false;
    const showText = (textInstant) => {
      if (textShown) return;
      textShown = true;
      setDialogue(text || '', { speaker: nameKo || '', instant: textInstant });
      if (!textInstant) playStageFx(fx);
    };

    showMap();
    const apply = (withText = true) => {
      leaveTownScene();
      stageEl.classList.add('is-story');
      stageEl.classList.remove('is-battle');
      clearField();
      stageEl.classList.toggle('is-dark', dark);
      dialogueBox.classList.add('is-story');
      enemyHud.card.hidden = true;
      playerHud.card.hidden = true;
      weatherPill.hidden = true;
      playerActor.hidden = true;

      if (bg || enemyGround || playerGround) {
        setBackdrop(scene);
      }

      enemyActor.hidden = !spriteStr;
      enemySprite.classList.toggle('pk-is-trainer', !isPokemonSprite);
      enemySprite.classList.remove('pk-caught-hide', 'pk-faint');
      if (spriteStr) {
        const src = nextSpriteSrc;
        lastEnemySpriteSrc = src;
        setImgIfChanged(enemySprite, src);
      } else {
        lastEnemySpriteSrc = '';
        setImgIfChanged(enemySprite, '');
      }
      syncEnemyFoot();

      advanceHintWanted = Boolean(wantsHint);
      setDialogueProgress(progressText);
      setDialogueSkip(onSkip);
      if (withText) {
        textShown = true;
        setDialogue(text || '', { speaker: nameKo || '', instant });
        playStageFx(fx);
      } else {
        // Captioned cut: the line is typed only after the player clicks the cover away.
        setDialogue('', { instant: true });
      }
    };

    if (captionCut) {
      cancelAnimations();
      return playSceneCut(caption, () => apply(false), { onCancel: () => showText(true) })
        .then((ok) => {
          if (ok) showText(false);
          return ok;
        });
    }
    if (cut) {
      cancelAnimations();
      return playSceneCut('', apply);
    }
    // Same view, new speaker / place: the old picture fades out, the new one fades in when ready.
    const withBg = Boolean(bg || enemyGround || playerGround) && nextBg !== lastBg;
    const prevMode = stageMode();
    const run = () => {
      cancelAnimations();
      apply();
    };
    if (prevMode !== 'story') {
      stageTransition(stageLayers(), run, { withBg });
    } else if (nextSpriteSrc !== shownSrc(enemySprite, enemyActor)) {
      stageTransition([enemyActor, enemyShadow], run, { withBg });
    } else if (withBg) {
      stageTransition([], run, { withBg });
    } else {
      run();
    }
    return Promise.resolve(true);
  }

  /** The town map on the stage (`node`), or null: away with it. Its switch shows which. */
  function showMap(node = null) {
    const on = Boolean(node);
    mapSwitch?.setChecked(on);
    if (!on && mapLayer.hidden) return;
    const opening = on && mapLayer.hidden;
    if (!on) {
      mapLayer.replaceChildren();
      dialogueBox.classList.remove('is-map');
    } else if (mapLayer.firstChild !== node) mapLayer.replaceChildren(node);
    mapLayer.hidden = !on;
    root.classList.toggle('has-map', on);
    if (opening && !isFastAnim()) mapLayer.animate?.([{ opacity: 0 }, { opacity: 1 }], { duration: 140, easing: 'ease-out' });
    syncTalk();
  }
  /** What the map says of a place: `{ nameKo, kindKo, text, flyKo }`. */
  function sayOfMap({ nameKo = '', kindKo = '', text = '', flyKo = '' } = {}) {
    if (mapLayer.hidden) return;
    mapName.textContent = nameKo;
    mapKind.textContent = kindKo;
    mapText.textContent = text;
    mapFly.textContent = flyKo;
    mapFly.hidden = !flyKo;
    dialogueBox.classList.add('is-map');
    syncTalk();
  }

  function leaveTownScene() {
    if (!stageEl.classList.contains('is-town')) return;
    stageEl.classList.remove('is-town', 'has-town-art');
    townLayer.hidden = true;
    townAction = null;
    townMapToken += 1;
  }

  /** The map as large as it fits (contain), cropped as in the town-map modal. One almost as wide as the stage fills it. */
  function fitTownMap(image) {
    const [, , vw, vh] = image.view || [0, 0, image.width, image.height];
    townMap.style.width = vw / vh > 1.45 && vw / vh < 1.6 ? '100cqw' : `min(100cqw, calc(100cqh * ${vw} / ${vh}))`;
    cropTownMap(townMap, townCanvas, image);
  }
  // Read before the first town is shown, so its marker stands there at once.
  if (typeof fetch === 'function') loadTownMap().catch(() => {});

  /** Puts the current-town cursor, the player's head and the grey of towns not in `visited` on the map wrapper (% of the map image). */
  function placeTownMarker(mapId, gender, visited) {
    const token = ++townMapToken;
    const put = (info) => {
      if (token !== townMapToken) return;
      paintSea(townLayer, info);
      fitTownMap(info.image);
      const spot = locateOnMap(info, mapId);
      if (spot?.image) setImgIfChanged(townArt, assetUrlFn(spot.image.src)); // a map of several pages: the page of the place, also when the map is read only now
      townUnseen.show(spot?.image || info.image, visited ? unseenOnMap(info, visited, spot?.id) : []);
      townHere.hidden = !spot;
      townPlayer.hidden = !spot;
      if (!spot) {
        delete townMap.dataset.pkTownMapId;
        return;
      }
      townMap.dataset.pkTownMapId = spot.id;
      Object.assign(townHere.style, spot.box);
      townPlayer.style.left = spot.center.left;
      townPlayer.style.top = spot.center.top;
      townPlayer.style.width = spot.headWidth;
      townPlayer.dataset.gender = gender;
      setImgIfChanged(townHead, assetUrlFn(playerArt(null, gender, 'head')));
    };
    const cached = getTownMap();
    if (cached) {
      put(cached);
      return;
    }
    townHere.hidden = true;
    townPlayer.hidden = true;
    townUnseen.show(null, []);
    loadTownMap().then(put, () => {});
  }

  /**
   * Town hub scene: the whole region map `assets/<mapImage>` is shown uncropped and
   * undistorted in the middle of the stage, with the town `mapId` (an id of the region's map info)
   * highlighted by a blinking cursor and the player's head, plus a compact name badge in the corner.
   * `visited` (a Set of fly ids): every other town stands grey.
   * Battle sprites, pads, shadow, HUDs and ball trays are hidden (`.pk-stage.is-town`).
   * Without `mapImage` the current backdrop stays and only the badge is drawn.
   * `message` goes to the dialogue box, `locationKo` to the header; `onAction` runs on a map click.
   */
  function showTownScene({
    nameKo = '',
    subtitleKo = '',
    mapImage = '',
    mapId = '',
    visited = null,
    playerGender,
    image = '',
    locationKo,
    message,
    onAction = null,
    view = null,
  } = {}) {
    const picked = view ? '' : mapImage || image;
    const rel = picked ? String(picked).replace(/^\.?\//, '').replace(/^assets\//, '') : '';
    const apply = () => {
      cancelAnimations(); // after the fade-out snapshot (see showSpeaker)
      applyTownScene({
        nameKo, subtitleKo, rel, mapId, visited, playerGender, locationKo, message, onAction, view,
      });
    };
    const key = `${view ? 'view' : rel}|${mapId || ''}|${nameKo || ''}`;
    const sameTown = key === lastTownKey;
    const sameMap = Boolean(rel) && !view && lastTownKey.startsWith(`${rel}|`);
    lastTownKey = key;
    if (stageMode() !== 'town') stageTransition(stageLayers(), apply);
    else if (!sameTown) stageTransition([townLayer], apply, { over: sameMap });
    else apply();
  }

  function applyTownScene({
    nameKo, subtitleKo, rel, mapId, visited, playerGender, locationKo, message, onAction, view,
  }) {
    setRoadTrainers([], { visible: false });
    stageEl.classList.remove('is-story', 'is-battle', 'is-dark');
    clearField();
    stageEl.classList.add('is-town');
    dialogueBox.classList.remove('is-story');
    advanceHintWanted = false;
    setDialogueProgress('');
    setDialogueSkip(null);
    lastSceneKey = '';
    enemyHud.card.hidden = true;
    playerHud.card.hidden = true;
    weatherPill.hidden = true;
    enemyActor.hidden = true;
    playerActor.hidden = true;

    stageEl.classList.toggle('has-town-art', Boolean(rel));
    setImgIfChanged(townArt, rel ? assetUrlFn(rel) : '');
    townArt.alt = rel ? `${regionOf().nameKo} 타운맵${nameKo ? ` · 현재 위치 ${nameKo}` : ''}` : '';
    townMap.hidden = !rel;
    townView.hidden = !view;
    if (view && townView.firstChild !== view) townView.replaceChildren(view);
    syncRoadLayout();
    if (rel && mapId) {
      const gender = (playerGender || playerGenderState) === 'female' ? 'female' : 'male';
      placeTownMarker(String(mapId), gender, visited);
    } else {
      townMapToken += 1;
      townHere.hidden = true;
      townPlayer.hidden = true;
    }
    if (!rel && !view && !lastBg) setBackdrop(sceneNow());

    townName.textContent = nameKo || '';
    townSub.textContent = subtitleKo || '';
    townSub.hidden = !subtitleKo;
    townBadge.hidden = !nameKo && !subtitleKo;
    townAction = typeof onAction === 'function' ? onAction : null;
    townLayer.classList.toggle('is-clickable', Boolean(townAction));
    if (townAction) {
      townLayer.setAttribute('role', 'button');
      townLayer.setAttribute('tabindex', '0');
      townLayer.setAttribute('aria-label', `${nameKo ? `${nameKo} · ` : ''}타운맵 열기`);
    } else {
      townLayer.removeAttribute('role');
      townLayer.removeAttribute('tabindex');
      townLayer.removeAttribute('aria-label');
    }
    townLayer.hidden = false;

    if (locationKo !== undefined) setPlace(locationKo || '');
    if (message !== undefined) setDialogue(message || '', { instant: true });
    else syncAdvanceHint();
  }

  /**
   * Trainers of the current road who want another battle. `trainers`: [{ trainerIdx (or trainerId: met by choice), nameKo, titleKo, sprite, defeated }].
   * Shown only while `visible` and the list is not empty; a click calls `onRematch(trainerIdx)`.
   * A battle or a town scene hides it by itself; call it again when the road screen returns
   * (after `showSpeaker`), and with `visible: false` for plain story lines.
   */
  function setRoadTrainers(trainers, { onRematch, visible = true } = {}) {
    const list = Array.isArray(trainers) ? trainers.filter(Boolean) : [];
    const show = Boolean(visible) && list.length > 0;
    const canRematch = typeof onRematch === 'function';
    const nodes = show ? list.map((t) => {
      const title = t.titleKo || '';
      const name = t.nameKo || '트레이너';
      const full = title && title !== name ? `${title} ${name}` : name;
      const locked = t.defeated === false || t.rematchable === false || !canRematch;
      const src = t.sprite ? trainerSpriteFn(t.sprite) : '';
      return el('button', {
        type: 'button',
        class: `pk-road-trainer${t.defeated === false ? '' : ' is-defeated'}`,
        disabled: locked,
        title: locked ? full : `${full} · 재대결`,
        'aria-label': locked ? full : `${full} 재대결`,
        dataset: { pkTrainerIdx: t.trainerIdx ?? t.trainerId },
        // No focus on tap: a focused chip that is later removed makes iOS Safari jump to the top.
        onMousedown: (ev) => ev.preventDefault(),
        onClick: () => onRematch(t.trainerIdx ?? t.trainerId),
      }, [
        src
          ? el('img', { class: 'pk-road-trainer-sprite', src, alt: '', decoding: 'async', draggable: 'false' })
          : el('span', { class: 'pk-road-trainer-sprite is-empty', 'aria-hidden': 'true' }),
        el('span', { class: 'pk-road-trainer-text' }, [
          title && title !== name ? el('small', { class: 'pk-road-trainer-title' }, [title]) : null,
          el('span', { class: 'pk-road-trainer-name' }, [name]),
        ]),
        el('span', { class: 'pk-road-trainer-re', 'aria-hidden': 'true' }, ['!!']),
      ]);
    }) : [];
    if (roadPanel.hidden && !show) return;
    const appearing = roadPanel.hidden && show;
    keepScroll(roadPanel, () => {
      const active = roadPanel.ownerDocument?.activeElement;
      if (active && roadPanel.contains(active)) active.blur?.();
      roadListEl.replaceChildren(...nodes);
      roadPanel.hidden = !show;
    });
    // Back on the road: the list eases in with the road picture instead of popping up.
    if (appearing && !isFastAnim() && typeof roadPanel.animate === 'function') {
      roadPanel.animate([{ opacity: 0 }, { opacity: 1 }], { duration: XF_IN_MS, delay: XF_OUT_MS, easing: 'ease-out', fill: 'backwards' });
    }
  }

  /** Who stands on the field, by `uid`: a shiny one brings its stars each time it comes on, not while it stays. */
  const onField = { player: '', enemy: '' };
  const stopStars = { player: null, enemy: null };

  /** `mon` now stands on `side` (null = nobody, a trainer, one that nobody can tell). True when its stars play. */
  function noteOnField(side, mon) {
    const uid = mon && normalizeHp(mon).hp > 0 ? String(mon.uid || mon.key) : '';
    if (onField[side] === uid) return false;
    onField[side] = uid;
    stopStars[side]?.();
    stopStars[side] = null;
    if (!uid || takenFor(side, mon).shiny !== true || isFastAnim()) return false;
    // After the picture itself has come in.
    const seen = textShown().then(() => new Promise((resolve) => { setTimeout(resolve, XF_IN_MS); }));
    stopStars[side] = playShiny(side === 'enemy' ? enemyFoot : playerActor, seen);
    return true;
  }

  function clearField() {
    noteOnField('player', null);
    noteOnField('enemy', null);
  }

  /** Looks still to change in the lines being played: the picture waits for its `form` event. */
  const heldLooks = { player: null, enemy: null };
  /** The looks before a `form` event; `guise` = it was an Illusion, and the name goes with it. */
  const looksBefore = (ev) => ({ key: ev.from, shiny: ev.fromShiny === true, guise: ev.guise || null });
  /** The Mega form the player saw last on a side, `{ uid, key, shiny }`: a battle that is over has taken it off already, the picture has not. */
  const worn = { player: null, enemy: null };
  const wearing = (side, mon, key, shiny) => { worn[side] = key ? { uid: String(mon.uid || mon.key), key, shiny: shiny === true } : null; };

  /** What stands on `side` in the picture: `{ key, shiny }`, or null = as the battle has it. */
  function lookNow(side, mon) {
    if (heldLooks[side]) return heldLooks[side];
    if (mon && !mon.looksKey && worn[side]) {
      if (!mon.megaKey && worn[side].uid === String(mon.uid || mon.key)) return worn[side];
      worn[side] = null;
    }
    if (mon?.megaKey && !mon.looksKey) wearing(side, mon, mon.megaKey, mon.shiny);
    return null;
  }
  function looksNow(db, side, mon) {
    const look = lookNow(side, mon);
    return look ? battleLooks(db, mon, look.key, look.shiny, look.guise) : battleLooks(db, mon);
  }

  /** The small mark beside the name of one that has mega evolved (`key` null = none). */
  function syncMegaMark(hud, db, key) {
    const form = megaLooks(db, key);
    if (!form && hud.mega.hidden) return;
    hud.mega.hidden = !form;
    if (!form) return;
    ensureMegaStyle();
    const colour = megaColour(form);
    hud.mega.dataset.mark = colour;
    hud.mega.textContent = colour === 'gold' ? '◆' : colour === 'blue' ? PRIMAL_MARKS.water : PRIMAL_MARKS.other;
    hud.mega.title = form.nameKo;
    hud.mega.setAttribute('aria-label', form.nameKo);
  }

  /** A gem strengthens a move: a star beside the name for a moment. Nothing waits for it; without animations the line alone tells it. */
  function playGem(hud) {
    if (isFastAnim() || !canAnimateNode(hud.card) || !isRendered(hud.card)) return;
    ensureMegaStyle();
    const title = hud.name.parentElement;
    const star = el('span', { class: 'pk-hud-gem', 'aria-hidden': 'true' });
    star.style.left = `${title.offsetLeft + title.offsetWidth + 2}px`;
    star.style.top = `${title.offsetTop + 2}px`;
    hud.card.append(star);
    const gone = () => star.remove();
    star.animate([{ opacity: 0, transform: 'scale(.4)' }, { opacity: 1, transform: 'scale(1.2)', offset: .5 }, { opacity: 0, transform: 'scale(.8)' }], { duration: GEM_SPARKLE_MS, easing: 'ease-out' }).finished.then(gone, gone);
  }

  function syncPlayerSize() {
    const isMega = !playerSprite.classList.contains('pk-is-trainer') && isMegaArt(lastPlayerSpriteSrc);
    if (isMega) ensureMegaStyle();
    playerSprite.classList.toggle('pk-is-mega', isMega);
  }

  /**
   * Mega Evolution / Primal Reversion on `side`: the Pokémon turns white, a ring runs outward, the new form is there (1.2 s; a tap
   * goes on at once). Moves nothing but opacity and transform. Without animations only the picture changes.
   */
  async function playMegaShow(db, side, mon, ev, token) {
    ensureMegaStyle();
    const actor = side === 'enemy' ? enemyFoot : playerActor;
    const sprite = side === 'enemy' ? enemySprite : playerSprite;
    const reveal = () => {
      showLooks(db, side, mon, ev.value, ev.shiny);
      syncMegaMark(side === 'enemy' ? enemyHud : playerHud, db, ev.value);
    };
    finishTransition();
    if (isFastAnim() || !canAnimateNode(actor) || !isRendered(sprite)) {
      reveal();
      return token === animToken;
    }
    const { species, shiny } = battleLooks(db, mon, ev.value, ev.shiny);
    const next = loadImage(getPokemonSprite(species, side === 'enemy' ? 'front' : 'back', shiny));
    const ready = next.decode?.().catch(() => {}) || Promise.resolve();
    const white = sprite.cloneNode();
    white.classList.add('pk-mega-white');
    white.setAttribute('aria-hidden', 'true');
    const ring = el('span', { class: 'pk-mega-ring', 'aria-hidden': 'true', dataset: { ring: megaColour(species) } });
    actor.append(white, ring);
    const { white: whiteMs, ring: ringMs, reveal: revealMs } = MEGA_SHOW_MS;
    try {
      white.animate([{ opacity: 0 }, { opacity: 1 }], { duration: whiteMs, easing: 'ease-in', fill: 'forwards' });
      if (!(await wait(whiteMs, token))) return false;
      ring.animate([{ opacity: 1, transform: 'scale(.2)' }, { opacity: 1, transform: 'scale(1)', offset: .7 }, { opacity: 0, transform: 'scale(1.3)' }], { duration: ringMs, easing: 'ease-out', fill: 'forwards' });
      if (!(await wait(ringMs, token))) return false;
      await Promise.race([ready, wait(600, token)]);
      if (token !== animToken) return false;
      reveal();
      white.src = next.src;
      white.classList.toggle('pk-is-mega', sprite.classList.contains('pk-is-mega'));
      white.animate([{ opacity: 1 }, { opacity: 0 }], { duration: revealMs, easing: 'ease-out', fill: 'forwards' });
      return await wait(revealMs, token);
    } finally {
      white.remove();
      ring.remove();
    }
  }

  function showLooks(db, side, mon, key, shiny, guise) {
    const looks = battleLooks(db, mon, key, shiny, guise || null);
    if (side === 'enemy') {
      lastEnemySpriteSrc = looks.species ? getPokemonSprite(looks.species, 'front', looks.shiny) : '';
      setImgIfChanged(enemySprite, lastEnemySpriteSrc);
      syncEnemyFoot();
    } else {
      lastPlayerSpriteSrc = looks.species ? getPokemonSprite(looks.species, 'back', looks.shiny) : '';
      setImgIfChanged(playerSprite, lastPlayerSpriteSrc);
      syncPlayerSize();
    }
  }

  /** Sprite URLs the battle view shows: `{ enemy, player }`. */
  function battleSpriteSrcs(db, battle, playerGender) {
    const pMon = resolveBattleMon(battle, 'player');
    const eMon = resolveBattleMon(battle, 'enemy');
    const { species: pSpecies, shiny: pShiny } = looksNow(db, 'player', pMon);
    const { species: eSpecies, shiny: eShiny } = looksNow(db, 'enemy', eMon);
    const enemy = (battle?.showEnemyTrainer || battle?.foeBack) && resolveTrainer(battle)?.sprite
      ? trainerSpriteFn(resolveTrainer(battle).sprite)
      : disguiseSrc(battle) || (eSpecies ? getPokemonSprite(eSpecies, 'front', eShiny) : '');
    let player;
    if (pMon && !battle?.showPlayerTrainer) {
      player = pSpecies ? getPokemonSprite(pSpecies, 'back', pShiny) : '';
    } else {
      player = trainerSpriteFn(playerArt(db, playerGender || playerGenderState, 'back'));
    }
    return { enemy, player };
  }

  /**
   * Battle sprites, with a fade when a sprite changes while the battle is on screen (a trainer sends
   * out a Pokémon, a switch…): the old one fades out, the new one fades in once decoded.
   */
  function applyBattleSprites(db, battle, playerGender) {
    if (stageMode() !== 'battle') {
      applyBattleSpritesNow(db, battle, playerGender);
      return;
    }
    const next = battleSpriteSrcs(db, battle, playerGender);
    const layers = [];
    if (next.enemy !== shownSrc(enemySprite, enemyActor)) layers.push(enemyActor, enemyShadow);
    if (next.player !== shownSrc(playerSprite, playerActor)) layers.push(playerActor);
    if (layers.length) stageTransition(layers, () => applyBattleSpritesNow(db, battle, playerGender));
    else applyBattleSpritesNow(db, battle, playerGender);
  }

  function applyBattleSpritesNow(db, battle, playerGender) {
    const pMon = resolveBattleMon(battle, 'player');
    const eMon = resolveBattleMon(battle, 'enemy');
    const { species: pSpecies, shiny: pShiny } = looksNow(db, 'player', pMon);
    const { species: eSpecies, shiny: eShiny } = looksNow(db, 'enemy', eMon);

    // Enemy sprite (mon or intro trainer)
    const showTrainerIntro = Boolean((battle?.showEnemyTrainer || battle?.foeBack) && resolveTrainer(battle)?.sprite);
    enemyActor.hidden = false;
    if (showTrainerIntro) {
      enemySprite.classList.remove('pk-faint', 'pk-caught-hide');
      enemySprite.classList.add('pk-is-trainer');
      const src = trainerSpriteFn(resolveTrainer(battle).sprite);
      if (src !== lastEnemySpriteSrc) {
        lastEnemySpriteSrc = src;
        setImgIfChanged(enemySprite, src);
      }
    } else {
      enemySprite.classList.remove('pk-is-trainer');
      const src = disguiseSrc(battle) || (eSpecies ? getPokemonSprite(eSpecies, 'front', eShiny) : '');
      if (src !== lastEnemySpriteSrc) {
        lastEnemySpriteSrc = src;
        setImgIfChanged(enemySprite, src);
      }
      if (battle?.wildCaught) enemySprite.classList.add('pk-caught-hide');
      else enemySprite.classList.remove('pk-caught-hide');
      const eHp = normalizeHp(eMon).hp;
      enemySprite.classList.toggle('pk-faint', Boolean(eMon) && eHp <= 0 && !battle?.wildCaught);
    }
    noteOnField('enemy', showTrainerIntro || battle?.wildCaught || battle?.disguise ? null : eMon);
    syncEnemyFoot();

    // Player sprite (mon or trainer back)
    playerActor.hidden = false;
    if (pMon && !battle?.showPlayerTrainer) {
      playerSprite.classList.remove('pk-is-trainer');
      const src = pSpecies ? getPokemonSprite(pSpecies, 'back', pShiny) : '';
      if (src !== lastPlayerSpriteSrc) {
        lastPlayerSpriteSrc = src;
        setImgIfChanged(playerSprite, src);
      }
      const pHp = normalizeHp(pMon).hp;
      playerSprite.classList.toggle('pk-faint', pHp <= 0);
    } else {
      playerSprite.classList.add('pk-is-trainer');
      const backKey = playerArt(db, playerGender || playerGenderState, 'back');
      const src = trainerSpriteFn(backKey);
      if (src !== lastPlayerSpriteSrc) {
        lastPlayerSpriteSrc = src;
        setImgIfChanged(playerSprite, src);
      }
      playerSprite.classList.remove('pk-faint');
    }
    syncPlayerSize();
    noteOnField('player', battle?.showPlayerTrainer ? null : pMon);
  }

  function updateBattleState(db, battle) {
    if (!battle) return;
    leaveTownScene();
    setRoadTrainers([], { visible: false });
    stageEl.classList.remove('is-story');
    stageEl.classList.add('is-battle');
    stageEl.classList.remove('is-dark');
    dialogueBox.classList.remove('is-story');
    advanceHintWanted = false;
    syncAdvanceHint();
    setDialogueProgress('');
    setDialogueSkip(null);
    lastSceneKey = '';
    enemyActor.hidden = false;
    playerActor.hidden = false;

    if (battle.bg || battle.enemyGround || battle.playerGround) {
      setBackdrop({
        bg: battle.bg || lastBg || DEFAULT_BG,
        enemyGround: battle.enemyGround || lastEnemyGround || DEFAULT_ENEMY_GROUND,
        playerGround: battle.playerGround || lastPlayerGround || DEFAULT_PLAYER_GROUND,
      });
    }

    const pMon = resolveBattleMon(battle, 'player');
    const eMon = resolveBattleMon(battle, 'enemy');
    const trainer = resolveTrainer(battle);
    const enemyParty = resolveEnemyParty(battle);

    const standing = (mon) => (mon && normalizeHp(mon).hp > 0 ? mon : null);
    renderHud(enemyHud, db, battle.showEnemyTrainer || battle.foeBack ? null : standing(eMon), 'enemy', enemyParty, Boolean(trainer), Boolean(battle.disguise));
    // The trainer alone (Safari Game) has no HP or EXP to show.
    renderHud(playerHud, db, battle.showPlayerTrainer ? null : standing(pMon), 'player', resolvePlayerParty(battle, pMon), true);
    updateWeatherPill(battle);
    applyBattleSprites(db, battle, playerGenderState);
    setAway('player', battle.playerSide?.volatile?.semiInvuln);
    setAway('enemy', battle.enemySide?.volatile?.semiInvuln);
  }

  function showBattle(db, battle, playerGender = 'male') {
    playerGenderState = playerGender === 'female' ? 'female' : 'male';
    showMap();
    const apply = () => {
      cancelAnimations(); // after the fade-out snapshot (see showSpeaker)
      worn.player = worn.enemy = null;
      // The battle opens before anybody has turned: the intro lines tell of a Primal Reversion.
      if (battle?.showPlayerTrainer) {
        for (const side of ['player', 'enemy']) {
          const first = (battle.introEvents || []).find((ev) => ev?.side === side && ev.type === 'form');
          if (first?.cause) heldLooks[side] = looksBefore(first);
        }
      }
      updateBattleState(db, battle);
      const initialMsg = battle?.text || battle?.message || (Array.isArray(battle?.log) ? battle.log[battle.log.length - 1] : '') || '';
      if (initialMsg) {
        setDialogue(initialMsg, { instant: true });
      }
    };
    // Into a battle from a road / town / story line: the old picture fades out, the battle fades in.
    if (stageMode() !== 'battle') {
      const nextBg = battle?.bg || lastBg || DEFAULT_BG;
      stageTransition(stageLayers(), apply, { withBg: Boolean(battle?.bg) && nextBg !== lastBg });
    } else apply();
  }

  /** Off the field between the two turns of 공중날기 · 구멍파기 · 다이빙 …: 'sky' | 'ground' | 'water' | 'shadow', null = back. */
  function setAway(side, where) {
    const sprite = side === 'player' ? playerSprite : enemySprite;
    if (where) sprite.dataset.away = where;
    else delete sprite.dataset.away;
  }

  async function triggerLunge(side, token) {
    const sprite = side === 'player' ? playerSprite : enemySprite;
    const cls = side === 'player' ? 'pk-lunge-player' : 'pk-lunge-enemy';
    sprite.classList.remove(cls);
    void sprite.offsetWidth;
    sprite.classList.add(cls);
    const alive = await wait(230, token);
    sprite.classList.remove(cls);
    return alive;
  }

  async function triggerHitFlash(side, token) {
    const sprite = side === 'player' ? playerSprite : enemySprite;
    sprite.classList.remove('pk-hit');
    stageEl.classList.remove('pk-shake-stage');
    void sprite.offsetWidth;
    sprite.classList.add('pk-hit');
    stageEl.classList.add('pk-shake-stage');
    const alive = await wait(280, token);
    sprite.classList.remove('pk-hit');
    stageEl.classList.remove('pk-shake-stage');
    return alive;
  }

  function setBallFrame(url, mode = 'closed') {
    ballSpriteEl.style.backgroundImage = `url("${url}")`;
    ballSpriteEl.classList.remove('is-open', 'is-flash');
    if (mode === 'open') ballSpriteEl.classList.add('is-open');
    else if (mode === 'flash') ballSpriteEl.classList.add('is-flash');
  }

  async function playBallSequence(ev, token) {
    const slug = ev.ballSlug || ev.ball || 'poke-ball';
    const url = ballIconFn(slug);
    const shakes = Math.max(0, Math.min(3, Number(ev.shakes ?? (ev.caught ? 3 : 1))));
    const caught = Boolean(ev.caught ?? ev.success);

    if (isFastAnim()) {
      if (caught) enemySprite.classList.add('pk-caught-hide');
      else enemySprite.classList.remove('pk-caught-hide');
      return token === animToken;
    }

    ballFx.hidden = false;
    setBallFrame(url, 'closed');
    ballFx.classList.remove('pk-ball-throwing', 'pk-ball-shaking', 'pk-ball-caught', 'pk-ball-open');
    void ballFx.offsetWidth;
    ballFx.classList.add('pk-ball-throwing');
    if (!(await wait(320, token))) return false;

    setBallFrame(url, 'open');
    stopStars.enemy?.();
    enemySprite.classList.add('pk-caught-hide');
    if (!(await wait(140, token))) return false;
    setBallFrame(url, 'closed');
    ballFx.classList.remove('pk-ball-throwing');
    if (!(await wait(BALL_SETTLE_MS, token))) return false;

    for (let i = 0; i < shakes; i++) {
      ballFx.classList.remove('pk-ball-shaking');
      void ballFx.offsetWidth;
      ballFx.classList.add('pk-ball-shaking');
      if (!(await wait(BALL_SHAKE_MS, token))) return false;
    }

    if (caught) {
      ballFx.classList.remove('pk-ball-shaking');
      ballFx.classList.add('pk-ball-caught');
      await wait(320, token);
      ballFx.hidden = true;
    } else {
      ballFx.classList.remove('pk-ball-shaking');
      setBallFrame(url, 'open');
      ballFx.classList.add('pk-ball-open');
      enemySprite.classList.remove('pk-caught-hide');
      await wait(240, token);
      ballFx.hidden = true;
    }
    return token === animToken;
  }

  /**
   * Special-trainer VS cut-in: slides in (~400ms), then stays with `눌러서 배틀 시작 ▼` until the
   * player clicks the stage (or `dismissOverlay()`). Resolves true to go on, false when cancelled.
   */
  async function playVsBanner({ nameKo = '', titleKo = '', sprite = '' } = {}) {
    if (isFastAnim()) return true;
    cancelPendingOverlays();
    const token = ++animToken;
    vsTitle.textContent = titleKo || '';
    vsTitle.hidden = !titleKo;
    vsName.textContent = nameKo || '';
    setImgIfChanged(vsSprite, sprite ? trainerSpriteFn(sprite) : '');
    vsBanner.hidden = false;
    vsBanner.classList.remove('pk-vs-active', 'pk-vs-out');
    void vsBanner.offsetWidth;
    vsBanner.classList.add('pk-vs-active');
    const ok = await waitForOverlayClick({ armDelay: VS_IN_MS });
    if (!ok || token !== animToken) return false;
    vsBanner.classList.add('pk-vs-out');
    const alive = await wait(VS_OUT_MS, token);
    if (alive) hideVsBanner();
    return alive;
  }

  /**
   * Plays engine events in order. A result line (anything but a move-use / send-out / ball-throw line)
   * is held for reading right before the next line replaces it, and after the last one.
   */
  async function playBattleEvents(db, battle, events = [], { onText } = {}) {
    const token = ++animToken;
    playToken = token;
    hurry = false;
    const list = Array.isArray(events) ? events : [];
    // Every line stays up long enough to read before the next one replaces it. A result line is held
    // in full after its animation; a lead line (move use, send-out, ball throw) counts the animation
    // that follows it (lunge, ball, sprite) toward its reading time. A tap / key skips a hold.
    let pendingHoldMs = 0;
    let leadShownAt = 0;
    let leadHoldMs = 0;
    const takeHold = () => {
      let ms = pendingHoldMs;
      if (leadHoldMs > 0) ms = Math.max(ms, leadHoldMs - (performance.now() - leadShownAt));
      pendingHoldMs = 0;
      leadHoldMs = 0;
      return ms;
    };
    const emitText = async (txt, speaker = '', { result = true } = {}) => {
      if (!txt) return true;
      const ms = takeHold();
      if (ms > 0 && !(await readHold(ms, token))) return false;
      if (typeof onText === 'function') onText(txt);
      hurry = false;
      const ok = await setDialogue(txt, { speaker, token });
      if (result) pendingHoldMs = readHoldMs(txt);
      else {
        leadShownAt = performance.now();
        leadHoldMs = readHoldMs(txt);
      }
      return ok;
    };

    // The battle already holds the final looks: start from the one before the first change.
    for (const side of ['player', 'enemy']) {
      heldLooks[side] = null;
      const first = list.find((ev) => ev?.side === side && (ev.type === 'form' || ev.type === 'switch'));
      const mon = resolveBattleMon(battle, side);
      if (first?.type === 'form' && mon) {
        heldLooks[side] = looksBefore(first);
        showLooks(db, side, mon, first.from, first.fromShiny === true, first.guise);
        if (first.guise) nameHud(side === 'enemy' ? enemyHud : playerHud, db, mon, side);
      }
    }

    for (const ev of list) {
      if (ev?.prompt) continue; // asked by the board that opens after the turn
      if (token !== animToken) return false;
      if (!ev) continue;

      // A benched Pokémon (item used on it) has no HUD on the field: only its line is shown.
      const kind = ev.bench ? 'text' : ev.type || ev.kind || 'text';
      const targetSide = ev.target === 'player' || ev.target === 'enemy'
        ? ev.target
        : (ev.side === 'player' || ev.side === 'enemy' ? ev.side : 'enemy');

      if (kind === 'vs') {
        await playVsBanner(ev);
        if (ev.text) await emitText(ev.text);
        continue;
      }

      if (kind === 'move' || kind === 'use_move') {
        if (ev.text) await emitText(ev.text, '', { result: false });
        const atkSide = ev.side === 'enemy' ? 'enemy' : 'player';
        if (ev.away) {
          setAway(atkSide, ev.away);
          if (!(await wait(AWAY_MS, token))) return false;
          continue;
        }
        if ((atkSide === 'enemy' ? enemySprite : playerSprite).dataset.away) {
          setAway(atkSide, null);
          if (!(await wait(AWAY_MS / 2, token))) return false;
        }
        if (!(await triggerLunge(atkSide, token))) return false;
        continue;
      }

      if (kind === 'damage' || kind === 'hit') {
        if (ev.text && !ev.textAfter) await emitText(ev.text);
        const hud = targetSide === 'player' ? playerHud : enemyHud;
        if (typeof ev.hp === 'number' && typeof ev.maxHp === 'number' && ev.maxHp > 0) {
          const pct = Math.max(0, Math.min(100, (ev.hp / ev.maxHp) * 100));
          paintHp(hud.hpFill, pct);
          hud.hpText.textContent = targetSide === 'enemy'
            ? `${Math.ceil(pct)}%`
            : `${Math.max(0, Math.round(ev.hp))} / ${Math.round(ev.maxHp)}`;
        }
        if (!(await triggerHitFlash(targetSide, token))) return false;
        if (ev.text && ev.textAfter) await emitText(ev.text);
        if (!(await wait(isFastAnim() ? 0 : 120, token))) return false;
        continue;
      }

      if (kind === 'heal' || kind === 'drain') {
        if (ev.text) await emitText(ev.text);
        const hud = targetSide === 'player' ? playerHud : enemyHud;
        if (typeof ev.hp === 'number' && typeof ev.maxHp === 'number' && ev.maxHp > 0) {
          const pct = Math.max(0, Math.min(100, (ev.hp / ev.maxHp) * 100));
          paintHp(hud.hpFill, pct);
          hud.hpText.textContent = targetSide === 'enemy'
            ? `${Math.ceil(pct)}%`
            : `${Math.max(0, Math.round(ev.hp))} / ${Math.round(ev.maxHp)}`;
        }
        if (!(await wait(240, token))) return false;
        continue;
      }

      if (kind === 'status') {
        if (ev.text) await emitText(ev.text);
        const hud = targetSide === 'player' ? playerHud : enemyHud;
        updateStatusChip(hud.statusBadge, ev.status || ev.value || null);
        if (!(await wait(200, token))) return false;
        continue;
      }

      if (kind === 'boost' || kind === 'stat') {
        if (ev.text) await emitText(ev.text);
        const hud = targetSide === 'player' ? playerHud : enemyHud;
        if (ev.stages) updateStagesRow(hud.stagesRow, { stages: ev.stages });
        if (!(await wait(160, token))) return false;
        continue;
      }

      if (kind === 'weather' || kind === 'terrain') {
        updateWeatherPill({
          ...battle,
          weather: ev.weather !== undefined ? ev.weather : battle?.weather,
          terrain: ev.terrain !== undefined ? ev.terrain : battle?.terrain,
          ...(ev.strong ? { weather: ev.value, strongWeather: ev.strong } : {}),
          // What has just begun or ended has no turns to tell yet; the ones of the board belong to another moment.
          [`${kind}Turns`]: 0,
        });
        if (ev.text) await emitText(ev.text);
        if (!(await wait(160, token))) return false;
        continue;
      }

      if (kind === 'faint') {
        if (ev.text) await emitText(ev.text);
        const sprite = targetSide === 'player' ? playerSprite : enemySprite;
        const hud = targetSide === 'player' ? playerHud : enemyHud;
        paintHp(hud.hpFill, 0);
        updateStatusChip(hud.statusBadge, 'fnt');
        sprite.classList.add('pk-faint');
        if (!(await wait(340, token))) return false;
        // The HP window leaves with the one that fell; the next one brings its own.
        if (!isFastAnim() && canAnimateNode(hud.card)) hud.card.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 160 });
        if (!(await wait(140, token))) return false;
        renderHud(hud, db, null);
        continue;
      }

      if (kind === 'ball' || kind === 'throw_ball' || kind === 'catch') {
        if (ev.text && ev.beforeText !== false) await emitText(ev.text, '', { result: false });
        if (!(await playBallSequence(ev, token))) return false;
        if (ev.resultText) await emitText(ev.resultText);
        continue;
      }

      if (kind === 'form') {
        if (ev.text) await emitText(ev.text, '', { result: false });
        if (token !== animToken) return false;
        const mon = resolveBattleMon(battle, targetSide);
        heldLooks[targetSide] = null;
        if (ev.cause) {
          wearing(targetSide, mon, ev.value, ev.shiny);
          if (!(await playMegaShow(db, targetSide, mon, ev, token))) return false;
          continue;
        }
        worn[targetSide] = null;
        stageTransition(targetSide === 'enemy' ? [enemyActor, enemyShadow] : [playerActor], () => showLooks(db, targetSide, mon, ev.value, ev.shiny));
        if (ev.guise && mon) nameHud(targetSide === 'enemy' ? enemyHud : playerHud, db, mon, targetSide);
        if (!(await wait(isMegaArt(targetSide === 'enemy' ? lastEnemySpriteSrc : lastPlayerSpriteSrc) ? FORM_SHOW_MS : 240, token))) return false;
        continue;
      }

      if (kind === 'switch' || kind === 'send_out') {
        if (ev.text) await emitText(ev.text, '', { result: false });
        const mon = ev.mon || (typeof ev.value === 'number'
          ? (targetSide === 'enemy' ? battle?.enemyParty?.[ev.value] : battle?.playerParty?.[ev.value])
          : null);
        if (mon) {
          // Sent out as itself: Imposter and Forecast change it in a later line.
          const next = list.slice(list.indexOf(ev) + 1).find((e) => e?.side === targetSide && ['form', 'switch'].includes(e.type));
          heldLooks[targetSide] = next?.type === 'form' ? looksBefore(next) : null;
          if (ev.form) wearing(targetSide, mon, ev.form, mon.shiny); // it was in this form when it came, whatever it is by now
          else worn[targetSide] = null;
          const { species: sp, shiny } = looksNow(db, targetSide, mon);
          setAway(targetSide, null);
          let stars = false;
          // The previous sprite (trainer, fainted or recalled Pokémon) fades out, the new one fades in.
          if (targetSide === 'enemy') {
            stageTransition([enemyActor, enemyShadow], () => {
              enemySprite.classList.remove('pk-faint', 'pk-caught-hide', 'pk-is-trainer');
              const src = sp ? getPokemonSprite(sp, 'front', shiny) : '';
              lastEnemySpriteSrc = src;
              setImgIfChanged(enemySprite, src);
              syncEnemyFoot();
              stars = noteOnField('enemy', mon);
            });
            renderHud(enemyHud, db, mon, 'enemy', resolveEnemyParty(battle), Boolean(resolveTrainer(battle)));
          } else {
            stageTransition([playerActor], () => {
              playerSprite.classList.remove('pk-faint', 'pk-is-trainer');
              const src = sp ? getPokemonSprite(sp, 'back', shiny) : '';
              lastPlayerSpriteSrc = src;
              setImgIfChanged(playerSprite, src);
              syncPlayerSize();
              stars = noteOnField('player', mon);
            });
            renderHud(playerHud, db, mon, 'player', resolvePlayerParty(battle, mon), true);
          }
          if (stars) {
            // The next line waits for the seven stars; a tap goes on at once.
            if (!leadHoldMs) leadShownAt = performance.now();
            leadHoldMs = Math.max(leadHoldMs, performance.now() - leadShownAt + XF_OUT_MS + XF_IN_MS * 2 + SHINY_BURST_MS);
          }
        }
        if (!(await wait(240, token))) return false;
        continue;
      }

      if (kind === 'trainer') {
        // The beaten trainer comes back to where the Pokémon stood; its HUD goes with it.
        const ms = takeHold();
        if (ms > 0 && !(await readHold(ms, token))) return false;
        renderHud(enemyHud, db, null);
        applyBattleSprites(db, battle, playerGenderState);
        await emitText(ev.text, ev.speaker || '');
        if (!(await wait(120, token))) return false;
        continue;
      }

      if (kind === 'exp' || kind === 'level_up') {
        if (ev.text) await emitText(ev.text);
        const fill = playerHud.expFill;
        const setW = (p) => { if (fill) fill.style.width = `${Math.max(0, Math.min(100, p)).toFixed(1)}%`; };
        const target = typeof ev.expPct === 'number' ? ev.expPct : (kind === 'level_up' ? 0 : null);
        const wraps = Math.max(0, Number(ev.levelsGained) || 0);
        if (fill && target !== null) {
          if (wraps > 0) {
            // Fill to the end, snap back to empty (new level), then fill to where the EXP now sits.
            const startLv = Number(ev.level) - wraps;
            for (let i = 0; i < Math.min(wraps, 3); i++) {
              setW(100);
              if (!(await wait(340, token))) return false;
              fill.style.transition = 'none';
              setW(0);
              void fill.offsetWidth;
              fill.style.transition = '';
              if (Number.isFinite(startLv)) playerHud.lv.textContent = `Lv.${startLv + i + 1}`;
            }
          }
          setW(target);
          if (!(await wait(340, token))) return false;
        }
        if (ev.level) playerHud.lv.textContent = `Lv.${ev.level}`;
        if (!(await wait(120, token))) return false;
        continue;
      }

      if (ev.text || ev.message) {
        if (ev.gem) playGem(targetSide === 'enemy' ? enemyHud : playerHud);
        await emitText(ev.text || ev.message, ev.speaker || '');
        if (!(await wait(120, token))) return false;
      }
    }

    // The last line stays up for reading before the controls ask what to do next.
    if (token === animToken) {
      const ms = takeHold();
      if (ms > 0 && !(await readHold(ms, token))) return false;
    }
    if (token === animToken) {
      playToken = -1;
      hurry = false;
      if (battle) updateBattleState(db, battle);
    }
    return token === animToken;
  }

  function destroy() {
    cancelAnimations();
    finishTransition();
    clearField();
    clearEvents();
    hideAlert();
    clearTimeout(hubLineTimer);
    if (fitFrame) globalThis.cancelAnimationFrame?.(fitFrame);
    fitFrame = 0;
    globalThis.removeEventListener?.('resize', queueFit);
    roadResizeObserver?.disconnect();
    roadResizeObserver = null;
    if (host?.style.marginBottom) host.style.marginBottom = '';
    root.remove();
  }

  return {
    root,
    stageEl,
    controlsSlot,
    fitNow: syncFit,
    openStart,
    closeStart,
    /** Lines are playing: the `다음 ▶` plate covers the buttons until this is called with false. */
    setPlaying,
    updateHeader,
    setBackdrop: (opts) => setBackdrop(sceneNow(opts)),
    showSpeaker,
    showTownScene,
    showMap,
    sayOfMap,
    setMapUsable: (on) => { if (mapSwitch) mapSwitch.hidden = mapSwitch.input.disabled = !on; },
    setRoadTrainers,
    showBattle,
    updateBattleState,
    playBattleEvents,
    playSceneCut,
    playVsBanner,
    playFlySequence: (opts) => playSequence(playFly, opts),
    playMoveSequence: (opts) => playSequence(playFieldMove, opts),
    showVsCutIn: playVsBanner,
    cancelAnimations,
    cancelPendingOverlays,
    dismissOverlay,
    hasPendingOverlay: () => Boolean(pendingOverlay),
    /** Holds `text` (already on screen) for its reading time; a tap skips. Resolves false when cancelled. */
    // Counted from the moment the line is actually on screen (it may wait for a screen change).
    holdForReading: (text) => {
      const token = animToken;
      return textShown().then(() => readHold(readHoldMs(text), token));
    },
    /** Player's turn: replaces the last battle line with the command prompt (`불꽃숭이는 무엇을 할까?`, a `question`) or why not. */
    showBattlePrompt: (text, question = false) => {
      skipReadHold();
      if (question) battleQuestion = text;
      else hubLineRead = null;
      setDialogue(text, { instant: true });
    },
    isTyping: () => Boolean(typeTimer) || scenePending || Boolean(textHold?.queued),
    /** Skips a battle line's reading hold. True when one was waiting. */
    skipReadHold,
    /** Event line in the dialogue box (+ `icon` in the middle of the stage); resolves when tapped away. */
    announce,
    dropEventsElsewhere,
    /** True while an event line waits; `advanceEvent()` moves it on (true = the input belonged to it). */
    hasEvent: () => Boolean(evtCurrent),
    advanceEvent: advanceEvt,
    /** Short alert on top of the stage (or of `container`, an open modal). */
    notify,
    hideNotice: hideAlert,
    placeAlert,
    finishTyping: () => {
      if (!dismissOverlay()) finishTypewriter();
    },
    clearSelection,
    /** Keyboard focus back on the dialogue box (never scrolls, never shows a ring). */
    focusDialogue: () => {
      try { dialogueBox.focus({ preventScroll: true }); } catch { /* detached */ }
    },
    destroy,
  };
}
