/**
 * Pure Gen-9-inspired Pokémon battle simulator for Pokémon Sinnoh.
 * Zero DOM dependency; state is fully JSON-serializable for IndexedDB saves.
 */

import { isVillainRole, ownOf, regionOf, seasonNow } from './region.mjs';
import { arceusLock, calcStats, getNatureInfo, statIvs, statNature, createMon, expPctAt, getTypeEffectiveness, grantExpToParty, healMon, expShareOn } from './pokemon.mjs';
import { isDarkBattle, isNight, timedScene } from './clock.mjs';
import { fixJosa, withJosa } from './josa.mjs';
import { boostWild, settleBoost } from './exchange.mjs';
import { wearOrbs } from './gifts.mjs';
import { catchPokerus, hasPokerus, passPokerusDays, spreadPokerus } from './pokerus.mjs';
import { catchMon, changeCloaks, lookOf, noteLook, seeMon } from './looks.mjs';
import { applyMega, canMega, formOf, keepsItem, megaOn, primalOnEntry, refreshForm, revertForms, revertMon, viewMega } from './mega.mjs';
import {
  EV_STAT_MAX,
  EV_TOTAL_MAX,
  normalizeEvs,
  PARTY_CAPACITY,
  recordMetTrainer,
  refillDevBag,
  STAT_KEYS,
  storeMonInPC,
} from './state.mjs';

const STRUGGLE_MOVE = {
  slug: 'struggle',
  nameKo: '발버둥',
  nameEn: 'Struggle',
  type: 'normal',
  category: 'physical',
  power: 50,
  accuracy: null,
  pp: 1,
  priority: 0,
  critRatio: 1,
  alwaysCrit: false,
  recoil: null,
  drain: null,
  heal: null,
  multihit: null,
  ohko: false,
  status: null,
  volatileStatus: null,
  boosts: null,
  selfBoosts: null,
  secondaries: [],
  weather: null,
  terrain: null,
  flags: ['contact', 'protect'],
};

/** What the sky does when a weather starts, when it was there from the start, and when it ends. */
const WEATHER_ON_KO = { sun: '햇살이 강해졌다!', rain: '비가 내리기 시작했다!', sand: '모래바람이 불기 시작했다!', snow: '눈이 내리기 시작했다!', hail: '싸라기눈이 내리기 시작했다!' };
const WEATHER_HERE_KO = { sun: '햇살이 강하게 내리쬐고 있다!', rain: '비가 세차게 내리고 있다!', sand: '모래바람이 거세게 불고 있다!', snow: '눈이 펑펑 내리고 있다!', hail: '싸라기눈이 세차게 내리고 있다!' };
const WEATHER_OFF_KO = { sun: '강하던 햇살이 약해졌다!', rain: '비가 그쳤다!', sand: '모래바람이 가라앉았다!', snow: '눈이 그쳤다!' };
/** Weathers that stay for as long as the Pokémon that brought them does, by its ability. `stops`: attacks of this type come to nothing. */
const STRONG_WEATHER = Object.freeze({
  'desolate-land': { sky: 'sun', on: '햇살이 아주 강해졌다!', off: '아주 강한 햇살이 가라앉았다!', stops: 'water', stopKo: '강한 햇살의 영향으로 물타입 공격이 증발해 버렸다!' },
  'primordial-sea': { sky: 'rain', on: '강한 비가 내리기 시작했다!', off: '강한 비가 그쳤다!', stops: 'fire', stopKo: '강한 비의 영향으로 불꽃타입 공격이 사라져 버렸다!' },
  'delta-stream': { sky: 'wind', on: '수수께끼의 난기류가 비행타입을 감싸기 시작했다!', off: '수수께끼의 난기류가 멎었다!' },
});

const STAT_KO = {
  atk: '공격',
  def: '방어',
  spa: '특수공격',
  spd: '특수방어',
  spe: '스피드',
  acc: '명중률',
  eva: '회피율',
  crit: '급소율',
};

/** `이미 … 상태다!` */
const STATUS_KO = {
  par: '마비',
  brn: '화상',
  psn: '독',
  tox: '맹독',
  slp: '잠든',
  frz: '얼어붙은',
};
/** Falling ill, and getting well by a Berry: the Pokémon's name comes first (`꼬부기는 정전기로 마비되었다!`). */
const STATUS_ON_KO = { par: '마비되었다!', brn: '화상을 입었다!', psn: '독에 걸렸다!', tox: '맹독에 걸렸다!', slp: '잠들어 버렸다!', frz: '얼어붙었다!' };
const STATUS_CURE_KO = { par: '마비를 풀었다!', brn: '화상을 치료했다!', psn: '독을 치료했다!', tox: '맹독을 치료했다!', slp: '잠에서 깨어났다!', frz: '얼음을 녹였다!' };
/** Getting well by the trainer's medicine. */
const curedLine = (name, status) => (status === 'slp' ? `${withJosa(name, '은', '는')} 잠에서 깨어났다!`
  : `${name}의 ${{ par: '마비가 풀렸다!', brn: '화상이 나았다!', psn: '독이 사라졌다!', tox: '맹독이 사라졌다!', frz: '얼음이 녹았다!' }[status] || '상태 이상이 나았다!'}`);

const CURE_BERRY_KO = { 'cheri-berry': '버치열매', 'pecha-berry': '복슝열매', 'chesto-berry': '유루열매', 'rawst-berry': '복분열매', 'aspear-berry': '배리열매', 'lum-berry': '리샘열매' };
const BERRY_CURE_MAP = {
  'cheri-berry': ['par'],
  'pecha-berry': ['psn', 'tox'],
  'chesto-berry': ['slp'],
  'rawst-berry': ['brn'],
  'aspear-berry': ['frz'],
  'lum-berry': ['par', 'brn', 'psn', 'tox', 'slp', 'frz'],
};

/** Berries a Pokémon eats once its HP is low: `at` = the share of its HP (Gluttony: always half). */
const HP_BERRIES = {
  'sitrus-berry': { ko: '자뭉열매', at: 2, heal: 4 },
  'oran-berry': { ko: '오랭열매', at: 2, hp: 10 },
  'figy-berry': { ko: '무화열매', at: 4, heal: 3, hated: 'atk' },
  'wiki-berry': { ko: '위키열매', at: 4, heal: 3, hated: 'spa' },
  'mago-berry': { ko: '마고열매', at: 4, heal: 3, hated: 'spe' },
  'aguav-berry': { ko: '아바열매', at: 4, heal: 3, hated: 'spd' },
  'iapapa-berry': { ko: '파야열매', at: 4, heal: 3, hated: 'def' },
  'liechi-berry': { ko: '치리열매', at: 4, stat: 'atk' },
  'ganlon-berry': { ko: '용아열매', at: 4, stat: 'def' },
  'salac-berry': { ko: '캄라열매', at: 4, stat: 'spe' },
  'petaya-berry': { ko: '야타비열매', at: 4, stat: 'spa' },
  'apicot-berry': { ko: '규살열매', at: 4, stat: 'spd' },
  'lansat-berry': { ko: '랑사열매', at: 4 },
  'starf-berry': { ko: '스타열매', at: 4 },
  'micle-berry': { ko: '미클열매', at: 4 },
};
const LAST_ITEMS = new Set(['lagging-tail', 'full-incense']);
const DODGE_ITEMS = new Set(['bright-powder', 'lax-incense']);
const WEATHER_ROCKS = { rain: 'damp-rock', sun: 'heat-rock', sand: 'smooth-rock', snow: 'icy-rock' };

const STATUS_ABILITY_CONTACT = {
  static: { status: 'par', chance: 30, text: '정전기' },
  'flame-body': { status: 'brn', chance: 30, text: '불꽃몸' },
  'poison-point': { status: 'psn', chance: 30, text: '독가시' },
  'effect-spore': { status: (roll) => (roll < 11 ? 'slp' : roll < 21 ? 'par' : 'psn'), chance: 30, text: '포자', powder: true },
};

const HEAL_MOVES_WEATHER = new Set(['synthesis', 'morning-sun', 'moonlight']);
const SCREEN_MOVES = new Set(['reflect', 'light-screen', 'aurora-veil', 'mist', 'tailwind']);

function clone(v) {
  if (v === undefined) return undefined;
  if (typeof structuredClone === 'function') return structuredClone(v);
  return JSON.parse(JSON.stringify(v));
}

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function getSpecies(db, key) {
  const map = db?.pokedex?.species || db?.pokedex || {};
  return map[String(key)] || db?.pokedex?.trainerSpecies?.[String(key)] || null;
}

function getMoveData(db, slug) {
  if (slug === 'struggle') return STRUGGLE_MOVE;
  return db?.moves?.[slug] || null;
}

function normalizeWeather(raw) {
  if (!raw) return null;
  const s = String(raw).toLowerCase();
  if (s === 'rain' || s === 'raindance' || s === 'rain-dance') return 'rain';
  if (s === 'sun' || s === 'sunnyday' || s === 'sunny-day') return 'sun';
  if (s === 'sand' || s === 'sandstorm') return 'sand';
  if (s === 'snow' || s === 'snowscape' || s === 'hail') return 'snow';
  return null;
}

/** Weather a place may have (`stage.weather`). Moves and abilities bring the snow of today; `hail` that hurts falls only where it is at home. */
const placeWeatherOf = (raw) => (raw === 'hail' ? 'hail' : normalizeWeather(raw));
/** Snow of either kind, for all it does besides its damage and the Defense of Ice types. */
const isSnowy = (weather) => weather === 'snow' || weather === 'hail';

function createEmptyStages() {
  return { atk: 0, def: 0, spa: 0, spd: 0, spe: 0, acc: 0, eva: 0, crit: 0 };
}

function createEmptyVolatile() {
  return {
    flinch: false,
    protect: false,
    protectStreak: 0,
    confusion: 0,
    leechSeed: false,
    yawn: 0,
    flashFire: false,
    choiceLock: null,
    substituteHp: 0,
    lastMove: null,
    usedMoves: [], // every move used since it came in (Last Resort)
    focusEnergy: false,
    taunt: 0,
    aquaRing: false,
    ingrain: false,
    endure: false,
    // Gen-9 volatile move effects (cleared on switch-out).
    encore: 0,
    encoreMove: null,
    disable: 0,
    disableMove: null,
    laserFocus: 0,
    torment: false,
    charging: null,
    semiInvuln: null,
    recharge: false,
    lockedMove: null,
    lockedTurns: 0,
    bound: 0,
    boundKo: null,
    cantEscape: false,
    curse: false,
    destinyBond: false,
    magnetRise: 0,
    telekinesis: 0,
    lockOn: 0,
    grudge: false,
    truantTurn: 0,
    rollout: 0,
    bide: null, // `{ turns, damage }` while it holds out
    split: null,
    stockpile: 0,
    perish: 0,
    smackDown: false,
    foresight: false,
    typeOverride: null,
    turnsActive: 0,
    statusStreak: 0,
  };
}

function createSideState(team, activeIdx = 0) {
  return {
    team,
    activeIdx,
    stages: createEmptyStages(),
    screens: {
      reflect: 0,
      lightScreen: 0,
      auroraVeil: 0,
      mist: 0,
      tailwind: 0,
      safeguard: 0,
      luckyChant: 0,
    },
    hazards: { stealthRock: false, spikes: 0, toxicSpikes: 0, stickyWeb: false },
    wish: null,
    volatile: createEmptyVolatile(),
  };
}

/** Developer mode: the player's side is untouchable (0 damage, no ailments, PP never drops). */
function isDevPlayer(battle, sideName) {
  return battle?.devMode === true && sideName === 'player';
}

function normalizeDevPlayerSide(battle) {
  if (battle?.devMode !== true) return;
  for (const mon of battle.playerSide.team) {
    if (!mon) continue;
    mon.status = null;
    mon.sleepTurns = 0;
    mon.toxCounter = 0;
    for (const slot of mon.moves || []) slot.pp = slot.maxPp;
  }
  const vol = battle.playerSide.volatile;
  vol.flinch = false;
  vol.confusion = 0;
  vol.leechSeed = false;
  vol.yawn = 0;
  vol.taunt = 0;
  vol.choiceLock = null;
}

function getActive(battle, sideName) {
  const side = sideName === 'player' ? battle.playerSide : battle.enemySide;
  return side.team[side.activeIdx] || null;
}

function getSide(battle, sideName) {
  return sideName === 'player' ? battle.playerSide : battle.enemySide;
}

function oppSideName(sideName) {
  return sideName === 'player' ? 'enemy' : 'player';
}

/** What everyone takes it for: under Illusion the name of the one it looks like. */
const shownName = (mon) => mon?.illusion?.nickname || mon?.nickname;

function monLabel(mon, sideName) {
  const base = shownName(mon) || '포켓몬';
  return sideName === 'enemy' ? `상대 ${base}` : base;
}

/** Battle types of the active Pokémon of `sideName` (Soak etc. override the species types until switch-out). */
function multitype(mon) {
  return mon?.ability === 'multitype' && String(mon.key) === '493';
}

/** Types of its species, or of the Mega or Primal form it is in. */
const ownTypes = (db, mon) => (formOf(db, mon) || getSpecies(db, mon?.key))?.types || [];

export function monTypes(db, battle, sideName) {
  const mon = getActive(battle, sideName);
  if (multitype(mon)) return [db.items?.[mon.heldItem]?.numbers?.arceus_type || 'normal'];
  const side = getSide(battle, sideName);
  const types = Array.isArray(side?.volatile?.typeOverride) && side.volatile.typeOverride.length ? side.volatile.typeOverride : ownTypes(db, mon);
  if (!side?.volatile?.roosted || !types.includes('flying')) return types;
  return types.length > 1 ? types.filter((t) => t !== 'flying') : ['normal'];
}

/** Synchronoise reaches only a foe that has a type in common with its user, as both are at this moment. */
function sharesType(db, battle) {
  const theirs = monTypes(db, battle, 'enemy');
  return monTypes(db, battle, 'player').some((t) => theirs.includes(t));
}

/** Old saves: fills the side fields added later (hazards, safeguard, new volatiles). */
function normalizeSideState(side) {
  if (!side) return;
  side.volatile = { ...createEmptyVolatile(), ...(side.volatile || {}) };
  side.screens = { reflect: 0, lightScreen: 0, auroraVeil: 0, mist: 0, tailwind: 0, safeguard: 0, luckyChant: 0, ...(side.screens || {}) };
  side.hazards = { stealthRock: false, spikes: 0, toxicSpikes: 0, stickyWeb: false, ...(side.hazards || {}) };
  if (side.wish === undefined) side.wish = null;
}

function sideKo(sideName) {
  return sideName === 'player' ? '우리 편' : '상대 편';
}

/** `'반바지꼬마 용태'` (title + personal name) of a trainer, `'상대'` when there is none. */
export function trainerLabel(t, fallback = '상대') {
  if (!t) return fallback;
  // `무쇠체육관 관장 · 바위`: what follows the dot is for the VS cut-in, never part of a name.
  return t.titleKo ? `${t.titleKo.split(' · ')[0]} ${t.nameKo || ''}`.trim() : (t.nameKo || fallback);
}

/** Lines that mean a move came to nothing (Stomping Tantrum looks back at them). */
const MOVE_FAILED = /하지만 .*(실패했다|빗나갔다|통하지 않았다|맞지 않았다|일어나지 않았다|가득하다)|효과가 없|이미 .* 상태다|움직일 수 없|쓸 수 없다/;
// The Pokémon was kept from moving at all; a recharge turn does not count.
const keptStill = (evts, resting) => evts.length > 0 && !resting && !evts.some((e) => e.type === 'move');

/** `monLabel` says 상대 for every foe; one nobody sent out is 야생. */
function wildName(battle, text) {
  const foe = battle.enemyTrainer ? null : getActive(battle, 'enemy');
  return foe ? text.replaceAll(monLabel(foe, 'enemy'), `야생 ${shownName(foe) || '포켓몬'}`) : text;
}

function pushEvent(events, battle, evt) {
  if (typeof evt.text === 'string') evt.text = fixJosa(wildName(battle, evt.text));
  events.push(evt);
  if (evt.text) {
    battle.log.push(evt.text);
    if (battle.log.length > 120) battle.log.shift();
  }
}

function stageMult(stage, rules) {
  const s = clamp(Math.round(stage || 0), -6, 6);
  const tbl = rules?.statStageMultipliers;
  if (tbl && typeof tbl[String(s)] === 'number') return tbl[String(s)];
  if (s >= 0) return (2 + s) / 2;
  return 2 / (2 - s);
}

function accStageMult(stage, rules) {
  const s = clamp(Math.round(stage || 0), -6, 6);
  const tbl = rules?.accStageMultipliers;
  if (tbl && typeof tbl[String(s)] === 'number') return tbl[String(s)];
  if (s >= 0) return (3 + s) / 3;
  return 3 / (3 - s);
}

function calcEffectiveSpeed(battle, sideName) {
  const side = getSide(battle, sideName);
  const mon = getActive(battle, sideName);
  if (!mon) return 0;
  let spe = side.volatile.split?.spe ?? mon.stats?.spe ?? 10; // Speed Swap
  spe = Math.floor(spe * stageMult(side.stages.spe, null));
  if (mon.ability === 'quick-feet' && mon.status) spe = Math.floor(spe * 1.5);
  else if (mon.status === 'par') spe = Math.floor(spe * 0.5);
  if (mon.ability === 'slow-start' && (side.volatile.activeTurns || 0) < 5) spe = Math.floor(spe / 2);
  if (mon.ability === 'unburden' && mon.unburden && !mon.heldItem) spe *= 2;
  if (activeItem(mon) === 'choice-scarf') spe = Math.floor(spe * 1.5);
  if (activeItem(mon) === 'quick-powder' && isOwnDitto(mon)) spe *= 2;
  // Power items, Macho Brace and Iron Ball halve Speed even for a Klutz holder.
  if (POWER_ITEMS.has(mon.heldItem) || mon.heldItem === 'macho-brace' || mon.heldItem === 'iron-ball') spe = Math.floor(spe / 2);
  if (side.screens.tailwind > 0) spe = Math.floor(spe * 2);
  if (mon.ability === 'chlorophyll' && effectiveWeather(battle) === 'sun') spe *= 2;
  if (mon.ability === 'swift-swim' && effectiveWeather(battle) === 'rain') spe *= 2;
  if (mon.ability === 'sand-rush' && effectiveWeather(battle) === 'sand') spe *= 2;
  if (mon.ability === 'slush-rush' && isSnowy(effectiveWeather(battle))) spe *= 2;
  return Math.max(1, spe);
}

export function isStatusImmune(db, target, status, typesOverride = null) {
  if (!status || target.status) return true;
  const types = typesOverride || ownTypes(db, target);
  if (status === 'par' && types.includes('electric')) return true;
  if (status === 'brn' && types.includes('fire')) return true;
  if ((status === 'psn' || status === 'tox') && (types.includes('poison') || types.includes('steel'))) return true;
  if (status === 'frz' && types.includes('ice')) return true;
  if (status === 'slp' && (target.ability === 'insomnia' || target.ability === 'vital-spirit')) return true;
  if (status === 'frz' && target.ability === 'magma-armor') return true;
  if (status === 'par' && target.ability === 'limber') return true;
  if (status === 'brn' && target.ability === 'water-veil') return true;
  if ((status === 'psn' || status === 'tox') && target.ability === 'immunity') return true;
  return false;
}

function fieldPrevents(db, battle, sideName, status) {
  if (status === 'slp' && [battle.playerSide, battle.enemySide].some((x) => x.volatile.lockedMove === 'uproar')) return true;
  return (battle.terrain === 'misty' || (battle.terrain === 'electric' && status === 'slp'))
    && isGrounded(db, battle, sideName);
}

function applyStatus(db, battle, sideName, status, events, sourceText = null, opts = {}) {
  const mon = getActive(battle, sideName);
  if (!mon || mon.hp <= 0 || !status || fieldPrevents(db, battle, sideName, status)) return false;
  if (isDevPlayer(battle, sideName)) return false;
  if (effectiveWeather(battle) === 'sun' && (mon.ability === 'leaf-guard' || status === 'frz')) return false;
  if (isStatusImmune(db, mon, status, monTypes(db, battle, sideName))) return false;
  // Safeguard blocks ailments from the opposing side's moves (not from the Pokémon's own contact ability).
  if (opts.fromOpponent && safeguarded(battle, sideName)) {
    if (opts.silent) return false;
    pushEvent(events, battle, { type: 'text', side: sideName, text: `${withJosa(monLabel(mon, sideName), '은', '는')} 신비의부적에 보호받고 있다!` });
    return 'blocked';
  }
  mon.status = status;
  if (status === 'slp' || status === 'frz') getSide(battle, sideName).volatile.bide = null;
  if (status === 'slp') {
    mon.sleepTurns = 2 + Math.floor(Math.random() * 3); // 1~3 turns asleep: the count drops before the check, and at 0 it wakes and moves
  } else if (status === 'tox') {
    mon.toxCounter = 0; // counted up before each damage: 1/16, 2/16, …
  }
  pushEvent(events, battle, {
    type: 'status',
    side: sideName,
    value: status,
    hp: mon.hp,
    maxHp: mon.maxHp,
    text: `${withJosa(monLabel(mon, sideName), '은', '는')} ${sourceText ? `${withJosa(sourceText, '으로', '로')} ` : ''}${STATUS_ON_KO[status] || '상태 이상에 걸렸다!'}`,
  });
  if (opts.fromOpponent && !opts.reflected && mon.ability === 'synchronize' && ['par', 'brn', 'psn', 'tox'].includes(status)) {
    applyStatus(db, battle, oppSideName(sideName), status, events, null, { fromOpponent: true, reflected: true });
  }
  checkStatusBerry(battle, sideName, events);
  return true;
}

/** The move data says `accuracy` / `evasion`; the stages are kept as `acc` / `eva`. */
const stageKey = (stat) => ({ accuracy: 'acc', evasion: 'eva' })[stat] || stat;

function applyStatStage(battle, sideName, stat, delta, events, isEnemyAction = false) {
  stat = stageKey(stat);
  const side = getSide(battle, sideName);
  const mon = getActive(battle, sideName);
  if (!mon || mon.hp <= 0 || !delta) return false;
  const foe = isEnemyAction ? getActive(battle, oppSideName(sideName)) : null;
  if (mon.ability === 'contrary' && stat !== 'crit' && !ignoresAbility(foe)) delta = -delta;

  if (delta < 0 && isEnemyAction) {
    if (side.screens.mist > 0 && foe?.ability !== 'infiltrator') {
      pushEvent(events, battle, { type: 'text', side: sideName, text: `${monLabel(mon, sideName)}의 능력은 보호받고 있어서 떨어지지 않았다!` });
      return false;
    }
    if (!ignoresAbility(foe) && ((stat === 'atk' && mon.ability === 'hyper-cutter') || (stat === 'acc' && (mon.ability === 'keen-eye' || mon.ability === 'illuminate')))) {
      pushEvent(events, battle, { type: 'text', side: sideName, text: `${monLabel(mon, sideName)}의 ${{ 'keen-eye': '날카로운눈으로', illuminate: '발광으로' }[mon.ability] || '괴력집게로'} 능력이 떨어지지 않았다!` });
      return false;
    }
    if (stat === 'def' && mon.ability === 'big-pecks' && !ignoresAbility(foe)) {
      pushEvent(events, battle, { type: 'text', side: sideName, text: `${monLabel(mon, sideName)}의 부풀린가슴으로 방어가 떨어지지 않았다!` });
      return false;
    }
    if (!ignoresAbility(foe) && (mon.ability === 'clear-body' || mon.ability === 'white-smoke')) {
      pushEvent(events, battle, { type: 'text', side: sideName, text: `${monLabel(mon, sideName)}의 ${mon.ability === 'white-smoke' ? '하얀연기로' : '클리어바디로'} 능력이 떨어지지 않았다!` });
      return false;
    }
  }

  if (mon.ability === 'simple' && stat !== 'crit') delta *= 2;
  const prev = side.stages[stat] ?? 0;
  const next = clamp(prev + delta, -6, 6);
  if (next === prev) {
    pushEvent(events, battle, {
      type: 'text',
      side: sideName,
      text: `${monLabel(mon, sideName)}의 ${withJosa(STAT_KO[stat] || stat, '은', '는')} 더 이상 ${delta > 0 ? '오르지' : '떨어지지'} 않는다!`,
    });
    return false;
  }
  side.stages[stat] = next;
  noteStatTurn(battle, sideName, delta);
  const diffAbs = Math.abs(delta);
  const adverb = diffAbs >= 3 ? '극도로 ' : diffAbs === 2 ? '크게 ' : '';
  pushEvent(events, battle, {
    type: 'stat',
    side: sideName,
    value: { stat, delta, stage: next },
    text: `${monLabel(mon, sideName)}의 ${withJosa(STAT_KO[stat] || stat, '이', '가')} ${adverb}${delta > 0 ? '올라갔다' : '떨어졌다'}!`,
  });
  const answer = isEnemyAction && delta < 0 && { competitive: 'spa', defiant: 'atk' }[mon.ability];
  if (answer) {
    pushEvent(events, battle, { type: 'text', side: sideName, text: `${monLabel(mon, sideName)}의 특성 ${answer === 'spa' ? '승기' : '오기'}!` });
    applyStatStage(battle, sideName, answer, 2, events);
  }
  return true;
}

/** Remembers for this turn that a stat went up or down (Lash Out, Burning Jealousy, Alluring Voice). */
function noteStatTurn(battle, sideName, delta) {
  const ts = turnState(battle);
  (ts[delta > 0 ? 'raised' : 'lowered'] ??= {})[sideName] = true;
}

/** Psychic Noise: no HP comes back while it lasts. */
const healBlocked = (battle, sideName) => getSide(battle, sideName).volatile.healBlock > 0;

function setWeather(battle, weatherKey, turns, events, reason = '') {
  const norm = normalizeWeather(weatherKey);
  if (!norm) return;
  if (battle.strongWeather) return; // no ordinary weather gets past it
  if (battle.weather === norm) return;
  battle.weather = norm;
  battle.weatherTurns = turns;
  pushEvent(events, battle, {
    type: 'weather',
    value: norm,
    text: reason ? `${reason}! ${WEATHER_ON_KO[norm]}` : WEATHER_ON_KO[norm],
  });
}

/** Desolate Land, Primordial Sea, Delta Stream: over any other weather, the last one of them over the rest, without a number of turns. */
function setStrongWeather(battle, ability, events) {
  if (battle.strongWeather === ability) return;
  const { sky, on } = STRONG_WEATHER[ability];
  battle.strongWeather = ability;
  battle.weather = sky;
  battle.weatherTurns = 0;
  pushEvent(events, battle, { type: 'weather', value: sky, strong: ability, text: on });
}

/** Such a weather is over the moment nobody on the field has its ability any more. `quiet`: the battle is as good as over, nothing is said. */
function dropStrongWeather(battle, events, quiet = false) {
  const was = battle.strongWeather;
  if (!was || ['player', 'enemy'].some((sn) => getActive(battle, sn)?.hp > 0 && getActive(battle, sn).ability === was)) return;
  delete battle.strongWeather;
  battle.weather = null;
  battle.weatherTurns = 0;
  if (quiet || battle.outcome) return;
  pushEvent(events, battle, { type: 'weather', value: null, text: STRONG_WEATHER[was].off });
  if (battle.baseWeather) startBaseWeather(battle, events, true);
}

/** Weather of the place itself (`stage.weather`): on from the first turn, and back again once another weather ends. */
function startBaseWeather(battle, events, again = false) {
  battle.weather = battle.baseWeather;
  battle.weatherTurns = 0;
  pushEvent(events, battle, {
    type: 'weather',
    value: battle.weather,
    text: again ? `다시 ${WEATHER_ON_KO[battle.weather] || ''}` : WEATHER_HERE_KO[battle.weather] || '',
  });
}

// Only consumption (not theft, Knock Off or a swap) makes an item recyclable.
function consumeHeldItem(mon, battle) {
  if (mon.heldItem?.endsWith('-berry')) mon.ateBerry = true;
  mon.consumedTurn = battle.turn;
  mon.consumedItem = mon.heldItem;
  mon.consumedLent = mon.itemLent;
  loseItem(mon);
}

/** The item that works right now: none for a Klutz, under Embargo or in a Magic Room. */
function activeItem(mon) {
  return mon.ability === 'klutz' || mon.embargo > 0 || mon.magicRoom ? null : mon.heldItem;
}

/** `activeItem` where a berry would be eaten: Unnerve on the other side keeps it uneaten. */
function edibleItem(battle, sideName) {
  const item = activeItem(getActive(battle, sideName));
  const foe = getActive(battle, oppSideName(sideName));
  return item?.endsWith('-berry') && foe?.hp > 0 && foe.ability === 'unnerve' ? null : item;
}

/** Mold Breaker, Turboblaze and Teravolt: the target's ability does not get in the way of the move. */
const MOLD_BREAKERS = new Set(['mold-breaker', 'turboblaze', 'teravolt']);
const ignoresAbility = (mon) => MOLD_BREAKERS.has(mon?.ability);

/** Names the ability that is about to do something. */
const sayAbility = (db, battle, sideName, events) => {
  const mon = getActive(battle, sideName);
  pushEvent(events, battle, { type: 'text', side: sideName, text: `${monLabel(mon, sideName)}의 특성 ${db.abilities?.[mon.ability]?.nameKo || ''}!` });
};

/** A Substitute stands in the way of `move` (sounds, moves made for it and an Infiltrator go past). */
function subBlocks(battle, attSideName, move) {
  return getSide(battle, oppSideName(attSideName)).volatile.substituteHp > 0 && getActive(battle, attSideName)?.ability !== 'infiltrator'
    && !move.flags?.includes('bypasssub') && !move.flags?.includes('sound');
}

/** Safeguard of `sideName` against what the other side does (an Infiltrator goes past it). */
const safeguarded = (battle, sideName) => getSide(battle, sideName).screens?.safeguard > 0 && getActive(battle, oppSideName(sideName))?.ability !== 'infiltrator';

function loseItem(mon) {
  if (mon.ability === 'unburden' && mon.heldItem) mon.unburden = true;
  mon.heldItem = null;
  delete mon.itemLent;
}

// Cloud Nine and Air Lock suppress effects, but the weather timer keeps running.
function skyHushed(battle) {
  return [battle.playerSide, battle.enemySide].some((side) => {
    const mon = side?.team?.[side.activeIdx];
    return mon?.hp > 0 && (mon.ability === 'cloud-nine' || mon.ability === 'air-lock');
  });
}

/** The strong winds are no weather to anything that asks for one: they only guard Flying types (`strongWind`). */
function effectiveWeather(battle) {
  return !battle?.weather || battle.weather === 'wind' || skyHushed(battle) ? null : battle.weather;
}

const strongWind = (battle) => battle?.strongWeather === 'delta-stream' && !skyHushed(battle);

/** What is said when the harsh sun or the heavy rain swallows an attack of `type`, or ''. */
const weatherStops = (battle, move, type) => {
  const strong = move.category !== 'status' && STRONG_WEATHER[battle?.strongWeather];
  return strong && strong.stops === type && !skyHushed(battle) ? strong.stopKo : '';
};

/** What a berry of HP_BERRIES does for the one that eats it (its own, a stolen or a flung one). */
function eatHpBerry(battle, sideName, slug, events) {
  const mon = getActive(battle, sideName);
  const v = getSide(battle, sideName).volatile;
  const berry = HP_BERRIES[slug];
  if (!berry || !(mon?.hp > 0)) return;
  const by = `${withJosa(monLabel(mon, sideName), '은', '는')} ${withJosa(berry.ko, '으로', '로')}`;
  if (berry.heal || berry.hp) {
    const heal = Math.min(mon.maxHp - mon.hp, berry.hp || Math.max(1, Math.floor(mon.maxHp / berry.heal)));
    mon.hp += heal;
    pushEvent(events, battle, { type: 'heal', side: sideName, value: heal, hp: mon.hp, maxHp: mon.maxHp, text: `${by} 체력을 회복했다!` });
    if (berry.hated) v.hatedFlavor = berry.hated;
  } else if (berry.stat) {
    pushEvent(events, battle, { type: 'text', side: sideName, text: `${by} 힘을 냈다!` });
    applyStatStage(battle, sideName, berry.stat, 1, events);
  } else if (slug === 'starf-berry') {
    const open = STAT_KEYS.filter((k) => k !== 'hp' && (getSide(battle, sideName).stages[k] || 0) < 6);
    pushEvent(events, battle, { type: 'text', side: sideName, text: `${by} 힘을 냈다!` });
    if (open.length) applyStatStage(battle, sideName, open[Math.floor(Math.random() * open.length)], 2, events);
  } else if (slug === 'lansat-berry') {
    v.focusEnergy = true;
    pushEvent(events, battle, { type: 'text', side: sideName, text: `${by} 급소를 노리기 쉬워졌다!` });
  } else {
    v.sureHit = true;
    pushEvent(events, battle, { type: 'text', side: sideName, text: `${by} 다음 기술이 잘 맞게 되었다!` });
  }
}

const isHungry = (mon, at) => mon.hp > 0 && mon.hp <= Math.floor(mon.maxHp / (mon.ability === 'gluttony' ? 2 : at));

function checkHpBerry(battle, sideName, events) {
  const mon = getActive(battle, sideName);
  const slug = mon ? edibleItem(battle, sideName) : null;
  const berry = HP_BERRIES[slug];
  if (!berry || !isHungry(mon, berry.at)) return;
  if ((berry.heal || berry.hp) && (mon.hp >= mon.maxHp || healBlocked(battle, sideName))) return;
  consumeHeldItem(mon, battle);
  eatHpBerry(battle, sideName, slug, events);
}

/**
 * Player items that change hands in battle come back afterwards: remembers what the Pokémon came with. From then on the item is
 * `itemLent`, whoever holds it: at the end only its owner has it.
 */
function rememberItem(mon, sideName) {
  if (sideName !== 'player' || mon.battleOrigItem !== undefined) return;
  mon.battleOrigItem = mon.itemLent ? null : mon.heldItem ?? null;
  if (mon.battleOrigItem) mon.itemLent = true;
}

/** Puts `item` in the hands of `mon`; `lent` goes wherever the item goes. */
function holdItem(mon, item, lent) {
  mon.heldItem = item;
  if (item && lent) mon.itemLent = true;
  else delete mon.itemLent;
}

/** `item` goes from the opponent to `sideName`. Only what the player takes from a wild Pokémon is kept for good (`keepTaken`). */
function takeItem(battle, sideName, item, lent) {
  const mon = getActive(battle, sideName);
  if (!isWildBattle(battle)) rememberItem(mon, sideName);
  holdItem(mon, item, lent);
}

const isWildBattle = (battle) => battle.kind === 'wild' || battle.kind === 'wildBoss';

/** What a Pokémon of the player has once the battle is over. */
export const itemAfterBattle = (mon) => (mon.battleOrigItem !== undefined ? mon.battleOrigItem : mon.itemLent ? null : mon.heldItem ?? null);

/** The menu changed what `mon` holds in the middle of a battle (`own` = what the party shows now). The new item is its own from here on. */
export function regiveItem(battle, mon, own) {
  if (own === itemAfterBattle(mon)) return;
  if (isWildBattle(battle) && mon.heldItem && !mon.itemLent && mon.battleOrigItem !== undefined) (battle.loot ??= []).push(mon.heldItem);
  if (!isWildBattle(battle)) delete mon.consumedItem; // it may be the opponent's: Recycle would make it ours
  delete mon.battleOrigItem;
  holdItem(mon, own, false);
}

/** A battle saved before `itemLent`: works out who holds what is ours. */
function readOldLoans(battle) {
  const foe = getActive(battle, 'enemy');
  const ours = new Set(battle.playerSide.team.map((m) => m.battleOrigItem).filter(Boolean));
  if (foe?.borrowed) {
    if (foe.heldItem === foe.borrowed.item) foe.itemLent = true;
    delete foe.borrowed;
  }
  if (battle.loans) return;
  battle.loans = true;
  for (const m of battle.playerSide.team) if (m.battleOrigItem !== undefined && ours.has(m.heldItem)) m.itemLent = true;
}

/** The battle is over: what was taken from the wild one while the own item was away stays too, in a free hand or in the bag. */
function keepTaken(battle, regionState) {
  if (!isWildBattle(battle)) return;
  for (const mon of battle.playerSide.team) {
    if (!mon.heldItem || mon.itemLent || mon.battleOrigItem === undefined) continue;
    const target = regionState.party?.find((m) => m?.uid === mon.uid);
    if (target && !target.heldItem) target.heldItem = mon.heldItem;
    else regionState.bag[mon.heldItem] = (regionState.bag[mon.heldItem] || 0) + 1;
  }
}

const isOwnDitto = (mon) => String(mon.key) === '132' && !mon.preTransform;

/** The item is made for this very Pokémon (Light Ball, Thick Club, Leek …). */
function ownItem(db, mon) {
  const item = db?.items?.[activeItem(mon)];
  return item?.numbers?.species?.includes(getSpecies(db, mon.key)?.slug) ? item.slug : null;
}

/** Items that react to a state instead of a hit: herbs, confusion berries, low HP reached without an attack. */
function settleItems(db, battle, events) {
  for (const sideName of ['player', 'enemy']) {
    const mon = getActive(battle, sideName);
    const side = getSide(battle, sideName);
    const v = side.volatile;
    if (!(mon?.hp > 0)) continue;
    const L = withJosa(monLabel(mon, sideName), '은', '는');
    checkHpBerry(battle, sideName, events);
    if (v.hatedFlavor) {
      const nature = getNatureInfo(mon.nature, db.rules);
      const hates = nature.drop === v.hatedFlavor && nature.boost !== nature.drop;
      v.hatedFlavor = null;
      if (hates && !(v.confusion > 0) && mon.ability !== 'own-tempo' && !fieldPrevents(db, battle, sideName, 'confusion')) {
        v.confusion = 2 + Math.floor(Math.random() * 4);
        pushEvent(events, battle, { type: 'status', side: sideName, value: 'confusion', text: `${L} 싫어하는 맛 때문에 혼란에 빠졌다!` });
      }
    }
    checkStatusBerry(battle, sideName, events);
    const item = edibleItem(battle, sideName);
    if (v.confusion > 0 && (item === 'persim-berry' || item === 'lum-berry')) {
      v.confusion = 0;
      consumeHeldItem(mon, battle);
      pushEvent(events, battle, { type: 'text', side: sideName, text: `${L} ${item === 'lum-berry' ? '리샘열매로' : '시몬열매로'} 혼란이 풀렸다!` });
    } else if (item === 'white-herb' && Object.values(side.stages).some((n) => n < 0)) {
      for (const k of Object.keys(side.stages)) if (side.stages[k] < 0) side.stages[k] = 0;
      consumeHeldItem(mon, battle);
      pushEvent(events, battle, { type: 'text', side: sideName, text: `${L} 하양허브로 떨어진 능력을 되돌렸다!` });
    } else if (item === 'mental-herb' && (v.attract || v.taunt > 0 || v.encore > 0 || v.torment || v.disable > 0 || v.healBlock > 0)) {
      Object.assign(v, { attract: false, taunt: 0, encore: 0, encoreMove: null, torment: false, disable: 0, disableMove: null, healBlock: 0 });
      consumeHeldItem(mon, battle);
      pushEvent(events, battle, { type: 'text', side: sideName, text: `${L} 멘탈허브로 마음을 가다듬었다!` });
    }
  }
}

/** Attract / Cute Charm on `sideName`; a Destiny Knot holder drags the other one in. */
function infatuate(battle, sideName, events) {
  const mon = getActive(battle, sideName);
  const otherName = oppSideName(sideName);
  const other = getActive(battle, otherName);
  const v = getSide(battle, sideName).volatile;
  v.attract = other.uid || true;
  pushEvent(events, battle, { type: 'text', side: sideName, text: `${withJosa(monLabel(mon, sideName), '은', '는')} 헤롱헤롱해졌다!` });
  const ov = getSide(battle, otherName).volatile;
  if (activeItem(mon) === 'destiny-knot' && other.hp > 0 && !ov.attract && other.ability !== 'oblivious' && !isDevPlayer(battle, otherName)) {
    ov.attract = mon.uid || true;
    pushEvent(events, battle, { type: 'text', side: otherName, text: `${withJosa(monLabel(other, otherName), '은', '는')} 빨간실 때문에 함께 헤롱헤롱해졌다!` });
  }
}

const weatherTurnsBy = (mon, key) => (activeItem(mon) === WEATHER_ROCKS[normalizeWeather(key)] ? 8 : 5);
/** HP won back by draining, with Big Root. */
const rooted = (mon, heal) => (activeItem(mon) === 'big-root' ? Math.floor((heal * 5324 + 2047) / 4096) : heal);

function checkStatusBerry(battle, sideName, events) {
  const mon = getActive(battle, sideName);
  if (!mon || mon.hp <= 0 || !mon.status) return;
  const cures = BERRY_CURE_MAP[edibleItem(battle, sideName)];
  if (!cures || !cures.includes(mon.status)) return;
  const itemKo = CURE_BERRY_KO[activeItem(mon)] || '나무열매';
  const cured = STATUS_CURE_KO[mon.status] || '상태 이상을 치료했다!';
  mon.status = null;
  mon.sleepTurns = 0;
  mon.toxCounter = 0;
  consumeHeldItem(mon, battle);
  pushEvent(events, battle, {
    type: 'status',
    side: sideName,
    value: null,
    hp: mon.hp,
    maxHp: mon.maxHp,
    text: `${withJosa(monLabel(mon, sideName), '은', '는')} ${withJosa(itemKo, '으로', '로')} ${cured}`,
  });
}

/** Abilities Trace, Role Play and Entrainment cannot hand on. */
const UNCOPYABLE = new Set(['trace', 'multitype', 'neutralizing-gas', 'flower-gift', 'forecast', 'imposter', 'wonder-guard', 'zen-mode', 'illusion']);

/** How strong a move looks to Forewarn: moves without a fixed power count as the originals rate them. */
function forewarnPower(move) {
  if (move.ohko) return 150;
  if (['counter', 'mirror-coat', 'metal-burst'].includes(move.slug)) return 120;
  if (move.category === 'status') return 1;
  return move.power || 80;
}

/** Another look in battle (`key` null = its own again) with the types that go with it. The stage swaps the picture on this event. */
function changeLooks(battle, sideName, key, types, shiny, events, text) {
  const mon = getActive(battle, sideName);
  const from = mon.looksKey || mon.megaKey || mon.key;
  const fromShiny = mon.looksKey ? mon.looksShiny === true : mon.shiny === true;
  if (key) {
    Object.assign(mon, { looksKey: key, looksShiny: shiny === true, types: [...types] });
    (battle.looksMet ??= []).push(key);
  }
  else {
    delete mon.looksKey;
    delete mon.looksShiny;
    delete mon.looksLook;
    delete mon.types;
  }
  getSide(battle, sideName).volatile.typeOverride = key ? [...types] : null;
  pushEvent(events, battle, { type: 'form', side: sideName, from, fromShiny, value: key || mon.megaKey || mon.key, shiny: key ? shiny === true : mon.shiny === true, text });
}

/**
 * Transform / Imposter: takes over the opponent's look, types, stats (not HP), stat stages, ability and moves (5 PP each).
 * What the Pokémon really is waits in `mon.preTransform` and comes back on a switch, a catch or the end of the battle.
 */
function transformInto(db, battle, sideName, events) {
  const side = getSide(battle, sideName);
  const foeSide = getSide(battle, oppSideName(sideName));
  const mon = getActive(battle, sideName);
  const foe = getActive(battle, oppSideName(sideName));
  if (!(foe?.hp > 0) || foe.isEgg || mon.preTransform || foe.preTransform || mon.illusion || foe.illusion || foeSide.volatile.substituteHp > 0 || foeSide.volatile.semiInvuln) return false;
  const types = monTypes(db, battle, oppSideName(sideName));
  shedBattleForm(mon);
  mon.preTransform = {
    stats: mon.stats,
    moves: mon.moves.map((slot) => slot.mimicOriginal || slot),
    ability: mon.originalMoveAbility !== undefined ? mon.originalMoveAbility : mon.suppressedAbility || mon.ability,
  };
  delete mon.originalMoveAbility;
  delete mon.suppressedAbility;
  mon.stats = { ...clone(foe.stats), hp: mon.stats.hp };
  mon.moves = foe.moves.map(({ slug, maxPp }) => ({ slug, pp: Math.min(5, maxPp), maxPp: Math.min(5, maxPp) }));
  mon.ability = foe.ability || foe.suppressedAbility || null;
  side.volatile.usedMoves = [];
  side.stages = { ...foeSide.stages };
  side.volatile.focusEnergy = foeSide.volatile.focusEnergy;
  side.volatile.laserFocus = foeSide.volatile.laserFocus;
  side.volatile.choiceLock = null;
  const key = foe.looksKey || foe.megaKey || String(foe.key);
  changeLooks(battle, sideName, key, types, foe.looksKey ? foe.looksShiny : foe.shiny, events,
    `${withJosa(monLabel(mon, sideName), '은', '는')} ${withJosa(looksOf(db, key)?.nameKo || foe.nickname, '으로', '로')} 변신했다!`);
  mon.looksLook = foe.looksKey ? foe.looksLook : lookOf(db, foe);
  dropStrongWeather(battle, events);
  if (mon.ability !== 'imposter') applySwitchInAbility(db, battle, sideName, events);
  return true;
}

/** Forms with numbers of their own that are worn in battle only. What the Pokémon really has waits in `mon.preForm`. */
const BATTLE_FORMS = Object.freeze({
  555: { form: '555-zen', ability: 'zen-mode' }, // looked at when a turn ends: on with half of its HP or less
  648: { form: '648-pirouette', move: 'relic-song' }, // turned over every time the move has hit
});

/** HP is the one number a form does not change. */
const formStats = (db, mon, form) => ({ ...calcStats(looksOf(db, form), mon.level, statIvs(mon) || {}, mon.evs, statNature(mon), db?.rules), hp: mon.preForm.stats.hp });

function wearBattleForm(db, battle, sideName, events, text) {
  const mon = getActive(battle, sideName);
  const { form } = BATTLE_FORMS[mon.key];
  mon.preForm = { stats: mon.stats };
  mon.stats = formStats(db, mon, form);
  changeLooks(battle, sideName, form, looksOf(db, form).types, mon.shiny, events, text);
}

/** Its own numbers again: on a switch, a knockout, a catch and when the battle is over. */
function shedBattleForm(mon) {
  if (!mon?.preForm) return;
  mon.stats = mon.preForm.stats;
  delete mon.preForm;
}

function takeOffBattleForm(battle, sideName, events, text) {
  shedBattleForm(getActive(battle, sideName));
  changeLooks(battle, sideName, null, null, false, events, text);
}

/** Zen Mode. `offOnly`: the ability has just stopped working, which does not wait for the turn to end. */
function syncZenMode(db, battle, sideName, events, offOnly = false) {
  const mon = getActive(battle, sideName);
  const ability = BATTLE_FORMS[mon?.key]?.ability;
  if (!ability || mon.preTransform || !(mon.hp > 0)) return;
  const low = mon.ability === ability && mon.hp * 2 <= mon.maxHp;
  if (mon.preForm && (offOnly ? mon.ability !== ability : !low)) takeOffBattleForm(battle, sideName, events, '달마모드 해제!');
  else if (low && !mon.preForm && !offOnly) wearBattleForm(db, battle, sideName, events, '달마모드 발동!');
}

/** Illusion: whoever comes in looks like the last of its team that can still battle. Nobody is told; only the picture and the name are another's. */
function putOnIllusion(db, battle, sideName, idx) {
  const { team } = getSide(battle, sideName);
  const mon = team[idx];
  if (!mon) return;
  delete mon.illusion;
  const foe = getActive(battle, oppSideName(sideName));
  if (mon.ability !== 'illusion' || !(mon.hp > 0) || (foe?.hp > 0 && foe.ability === 'neutralizing-gas')) return;
  const last = team.findLastIndex(canBattle);
  const as = team[last];
  if (last === idx) return;
  mon.illusion = { key: String(as.megaKey || as.key), look: lookOf(db, as), shiny: as.shiny === true, nickname: as.nickname, gender: as.gender, ball: as.ball };
}

/** Struck by an attack, robbed of the ability or knocked out: everyone sees who it is. */
function breakIllusion(battle, sideName, events) {
  const mon = getActive(battle, sideName);
  if (!mon?.illusion) return;
  const guise = mon.illusion;
  delete mon.illusion;
  pushEvent(events, battle, { type: 'form', side: sideName, from: guise.key, fromShiny: guise.shiny, guise, value: mon.looksKey || mon.megaKey || String(mon.key), shiny: mon.shiny === true,
    text: `${monLabel(mon, sideName)}의 일루전이 풀렸다!` });
}

/** Species whose look follows the weather while their ability works, and is itself again without either. */
const WEATHER_FORMS = Object.freeze({
  351: { ability: 'forecast', sun: 'castform-sunny', rain: 'castform-rainy', snow: 'castform-snowy', hail: 'castform-snowy' },
  421: { ability: 'flower-gift', sun: 'cherrim-sunny' },
});

/** Castform and Cherrim. */
function syncForecast(db, battle, events) {
  if (battle.outcome) return;
  for (const sn of ['player', 'enemy']) {
    const mon = getActive(battle, sn);
    const forms = WEATHER_FORMS[mon?.key];
    if (!forms || mon.preTransform || !(mon.hp > 0)) continue;
    const want = (mon.ability === forms.ability && forms[effectiveWeather(battle)]) || null;
    if (want === (mon.looksKey || null)) continue;
    changeLooks(battle, sn, want, looksOf(db, want || mon.key)?.types || ['normal'], mon.shiny, events, `${monLabel(mon, sn)}의 모습이 바뀌었다!`);
  }
}

/** The line and the picture of a Mega Evolution or Primal Reversion (`done` = what `mega.mjs` did, null = nothing). */
function showForm(db, battle, sideName, done, events) {
  if (!done) return false;
  const mon = getActive(battle, sideName);
  const { key, cause, form } = done;
  pushEvent(events, battle, { type: 'form', side: sideName, from: String(mon.key), fromShiny: mon.shiny === true, value: key, shiny: mon.shiny === true, cause,
    text: cause === 'primal' ? `${monLabel(mon, sideName)}의 원시회귀! ${withJosa(form.nameKo, '이', '가')} 되었다!`
      : `${withJosa(monLabel(mon, sideName), '은', '는')} ${withJosa(form.nameKo, '으로', '로')} 메가진화했다!` });
  syncNeutralizingGas(db, battle, events);
  dropStrongWeather(battle, events);
  return true;
}

/** A Kyogre or Groudon that got hold of its orb while it stands there. */
function wakePrimal(db, battle, sideName, events) {
  if (!showForm(db, battle, sideName, primalOnEntry(db, battle, sideName), events)) return;
  applySwitchInAbility(db, battle, sideName, events);
  syncForecast(db, battle, events);
}

/**
 * Mega Evolution, after both sides have decided and before the order of the moves is worked out: the faster one first (Trick Room: the
 * slower), each with what its new ability does. `foeOnly`: the player's turn went to a switch, a ball or an item.
 */
function megaStep(db, battle, regionState, choice, events, { foeOnly = false } = {}) {
  if (!megaOn(db)) return;
  for (const sn of ['player', 'enemy']) wakePrimal(db, battle, sn, events); // the menu may have handed out an orb between two turns
  const keyOf = (sn) => canMega(db, regionState, battle, sn).key;
  const keys = { player: !foeOnly && battle.megaQueued ? keyOf('player') : null, enemy: choice?.moveSlug ? keyOf('enemy') : null };
  const order = ['player', 'enemy'].filter((sn) => keys[sn]);
  if (order.length > 1) {
    const [mine, theirs] = order.map((sn) => calcEffectiveSpeed(battle, sn));
    if (mine === theirs ? Math.random() < 0.5 : (mine < theirs) !== battle.trickRoomTurns > 0) order.reverse();
  }
  for (const sn of order) {
    showForm(db, battle, sn, applyMega(db, battle, sn, keys[sn]), events);
    applySwitchInAbility(db, battle, sn, events);
    syncForecast(db, battle, events);
  }
}

function applySwitchInAbility(db, battle, sideName, events) {
  const mon = getActive(battle, sideName);
  if (!mon || mon.hp <= 0 || !mon.ability) return;
  const oppName = oppSideName(sideName);
  const opp = getActive(battle, oppName);

  switch (mon.ability) {
    case 'anticipation':
      if (opp?.moves.some(slot => {
        const m = getMoveData(db, slot.slug);
        return m?.ohko || (m && m.category !== 'status' && moveEffectiveness(db, battle, sideName, m.type) > 1);
      })) pushEvent(events, battle, { type: 'text', side: sideName, text: `${withJosa(monLabel(mon, sideName), '이', '가')} 위험을 감지했다!` });
      break;
    case 'forewarn': {
      // Names the strongest move the opponent knows; one of them when several are equally strong.
      const known = (opp?.hp > 0 ? opp.moves : []).map((slot) => getMoveData(db, slot.slug)).filter(Boolean);
      if (!known.length) break;
      const top = Math.max(...known.map(forewarnPower));
      const best = known.filter((m) => forewarnPower(m) === top);
      const seen = best[Math.floor(Math.random() * best.length)];
      pushEvent(events, battle, { type: 'text', side: sideName, text: `${withJosa(monLabel(mon, sideName), '은', '는')} 예지몽으로 ${monLabel(opp, oppName)}의 ${withJosa(seen.nameKo, '을', '를')} 간파했다!` });
      break;
    }
    case 'imposter':
      transformInto(db, battle, sideName, events);
      break;
    case 'frisk':
      if (opp?.hp > 0 && opp.heldItem) {
        pushEvent(events, battle, { type: 'text', side: sideName, text: `${withJosa(monLabel(mon, sideName), '은', '는')} ${monLabel(opp, oppName)}의 ${withJosa(db.items?.[opp.heldItem]?.nameKo || opp.heldItem, '을', '를')} 통찰했다!` });
      }
      break;
    case 'trace':
      if (opp?.ability && !UNCOPYABLE.has(opp.ability)) {
        mon.originalMoveAbility ??= mon.ability;
        mon.ability = opp.ability;
        applySwitchInAbility(db, battle, sideName, events);
      }
      break;
    case 'unnerve':
      if (opp?.hp > 0) pushEvent(events, battle, { type: 'text', side: sideName, text: `${withJosa(monLabel(opp, oppName), '은', '는')} 긴장해서 나무열매를 먹을 수 없게 되었다!` });
      break;
    case 'intimidate':
      if (['inner-focus', 'oblivious', 'own-tempo', 'scrappy'].includes(opp?.ability)) break;
      if (opp && opp.hp > 0) {
        pushEvent(events, battle, { type: 'text', side: sideName, text: `${monLabel(mon, sideName)}의 특성 위협!` });
        if (getSide(battle, oppName).volatile.substituteHp > 0) break;
        applyStatStage(battle, oppName, 'atk', -1, events, true);
        if (opp.ability === 'rattled') {
          sayAbility(db, battle, oppName, events);
          applyStatStage(battle, oppName, 'spe', 1, events);
        }
      }
      break;
    case 'wind-rider':
      if (getSide(battle, sideName).screens.tailwind > 0) {
        sayAbility(db, battle, sideName, events);
        applyStatStage(battle, sideName, 'atk', 1, events);
      }
      break;
    case 'drizzle':
      setWeather(battle, 'rain', weatherTurnsBy(mon, 'rain'), events, `${monLabel(mon, sideName)}의 잔비`);
      break;
    case 'drought':
      setWeather(battle, 'sun', weatherTurnsBy(mon, 'sun'), events, `${monLabel(mon, sideName)}의 가뭄`);
      break;
    case 'sand-stream':
      setWeather(battle, 'sand', weatherTurnsBy(mon, 'sand'), events, `${monLabel(mon, sideName)}의 모래날림`);
      break;
    case 'snow-warning':
      setWeather(battle, 'snow', weatherTurnsBy(mon, 'snow'), events, `${monLabel(mon, sideName)}의 눈퍼뜨리기`);
      break;
    case 'desolate-land':
    case 'primordial-sea':
    case 'delta-stream':
      setStrongWeather(battle, mon.ability, events);
      break;
    case 'pressure':
      pushEvent(events, battle, {
        type: 'text',
        side: sideName,
        text: `${withJosa(monLabel(mon, sideName), '은', '는')} 프레셔를 내뿜고 있다!`,
      });
      break;
    case 'turboblaze':
      pushEvent(events, battle, { type: 'text', side: sideName, text: `${withJosa(monLabel(mon, sideName), '은', '는')} 타오르는 오라를 내뿜고 있다!` });
      break;
    case 'teravolt':
      pushEvent(events, battle, { type: 'text', side: sideName, text: `${withJosa(monLabel(mon, sideName), '은', '는')} 세차게 튀는 오라를 내뿜고 있다!` });
      break;
    case 'download':
      if (opp && opp.hp > 0) {
        const boostStat = (opp.stats?.def ?? 50) < (opp.stats?.spd ?? 50) ? 'atk' : 'spa';
        pushEvent(events, battle, { type: 'text', side: sideName, text: `${monLabel(mon, sideName)}의 특성 다운로드!` });
        applyStatStage(battle, sideName, boostStat, 1, events, false);
      }
      break;
    default:
      break;
  }
}

function addParticipant(battle, uid) {
  if (!uid) return;
  if (!Array.isArray(battle.participants)) battle.participants = [];
  if (!battle.participants.includes(uid)) {
    battle.participants.push(uid);
  }
}

function syncPlayerTeamToRegion(battle, regionState) {
  if (!regionState || !Array.isArray(regionState.party)) return;
  for (const bMon of battle.playerSide.team) {
    if (bMon.isEgg) continue; // it may have hatched since (speed mode): the newborn has the egg's uid
    const target = regionState.party.find((m) => m && m.uid === bMon.uid);
    if (!target) continue;
    target.hp = clamp(bMon.hp, 0, bMon.maxHp ?? target.maxHp);
    target.maxHp = bMon.maxHp ?? target.maxHp;
    const own = bMon.preTransform || bMon; // a transformed Ditto goes home as itself
    target.stats = clone(bMon.preMega?.stats ?? bMon.preForm?.stats ?? own.stats ?? target.stats); // and nobody in a Mega or battle form
    target.status = bMon.status ?? null;
    target.sleepTurns = bMon.sleepTurns ?? 0;
    target.toxCounter = bMon.toxCounter ?? 0;
    // Items knocked off / swapped in battle come back afterwards (Gen 5+); used berries stay used.
    target.heldItem = itemAfterBattle(bMon);
    if (Array.isArray(own.moves)) {
      target.moves = own.moves.map((slot) => {
        const { slug, pp, maxPp, ppUps } = slot.mimicOriginal || slot;
        return { slug, pp, maxPp, ...(ppUps ? { ppUps } : {}) };
      });
    }
  }
}

function pullNewStatsIntoBattleMon(db, regionState, battle) {
  if (!regionState || !Array.isArray(regionState.party)) return;
  for (const bMon of battle.playerSide.team) {
    if (bMon.isEgg) continue;
    const src = regionState.party.find((m) => m && m.uid === bMon.uid);
    if (!src) continue;
    bMon.level = src.level;
    bMon.exp = src.exp;
    if (bMon.preTransform) {
      bMon.preTransform.stats = clone(src.stats);
      bMon.preTransform.moves = clone(src.moves);
      bMon.stats.hp = src.stats?.hp;
    } else bMon.stats = clone(src.stats);
    if (src.evs) bMon.evs = clone(src.evs);
    refreshForm(db, bMon);
    if (bMon.preForm) {
      bMon.preForm.stats = clone(src.stats);
      bMon.stats = formStats(db, bMon, BATTLE_FORMS[bMon.key].form);
    }
    bMon.maxHp = src.maxHp;
    bMon.hp = src.hp;
    bMon.happiness = src.happiness;
    if (bMon.preTransform) continue;
    // Preserve a temporary Mimic slot through an intervening level-up.
    const old = bMon.moves;
    bMon.moves = clone(src.moves).map((slot, i) =>
      slot.slug === 'mimic' && old[i]?.mimicOriginal ? old[i] : slot);
  }
}

/* ------------------------------------------------------------------ */
/* Move-specific power / type / fixed damage (Gen 9 rules)             */
/* ------------------------------------------------------------------ */

// Griseous / Adamant / Lustrous Orb: ×1.2 to the holder's Dragon moves and its other STAB type.
const LEGEND_ORBS = {
  'griseous-orb': { key: '487', type: 'ghost' },
  'adamant-orb': { key: '483', type: 'steel' },
  'lustrous-orb': { key: '484', type: 'water' },
};

const POWER_ITEMS = new Set(['power-weight', 'power-bracer', 'power-belt', 'power-lens', 'power-band', 'power-anklet']);
const STATUS_ORBS = { 'toxic-orb': 'tox', 'flame-orb': 'brn' };

const WEATHER_BALL_TYPE = { sun: 'fire', rain: 'water', sand: 'rock', snow: 'ice', hail: 'ice' };

function turnState(battle) {
  if (!battle.turnState || typeof battle.turnState !== 'object') battle.turnState = freshTurnState();
  return battle.turnState;
}

function freshTurnState() {
  return {
    moved: { player: false, enemy: false },
    damaged: { player: false, enemy: false },
    hitBy: { player: false, enemy: false },
    lastHit: { player: null, enemy: null },
    choice: { player: null, enemy: null },
  };
}

/** Hidden Power's type: one bit from each IV, in this order. */
const HIDDEN_TYPES = ['fighting', 'flying', 'poison', 'ground', 'rock', 'bug', 'ghost', 'steel', 'fire', 'water', 'grass', 'electric', 'psychic', 'ice', 'dragon', 'dark'];
export const hiddenPowerType = (mon) => HIDDEN_TYPES[Math.floor((['hp', 'atk', 'def', 'spe', 'spa', 'spd'].reduce((n, k, i) => n + ((mon?.ivs?.[k] || 0) & 1) * 2 ** i, 0) * 15) / 63)];

/** Natural Gift: what the berry it holds makes of it, or null. */
function naturalGift(db, mon) {
  const { natural_gift_type: type, natural_gift_power: power } = db?.items?.[activeItem(mon)]?.numbers || {};
  return type ? { type, power } : null;
}

/** Abilities that turn Normal moves into another type and make them stronger. */
const SKINS = { pixilate: 'fairy', aerilate: 'flying', refrigerate: 'ice' };
/** Their type is their own business: Normalize neither changes nor strengthens them. */
const OWN_TYPE_MOVES = new Set(['struggle', 'hidden-power', 'natural-gift', 'judgment', 'weather-ball', 'techno-blast']);
export function resolveMoveType(battle, move, db, sideName = 'player') {
  if (move?.slug === 'hidden-power') return hiddenPowerType(getActive(battle, sideName));
  if (move?.slug === 'natural-gift') return naturalGift(db, getActive(battle, sideName))?.type || move.type;
  if (move?.slug === 'judgment') {
    const held = activeItem(getActive(battle, sideName));
    return db?.items?.[held]?.numbers?.arceus_type || move.type;
  }
  if (move?.slug === 'techno-blast') return db?.items?.[activeItem(getActive(battle, sideName))]?.numbers?.techno_blast_type || move.type;
  if (!OWN_TYPE_MOVES.has(move?.slug) && getActive(battle, sideName)?.ability === 'normalize') return 'normal';
  if (move?.type === 'normal' && !OWN_TYPE_MOVES.has(move.slug) && SKINS[getActive(battle, sideName)?.ability]) return SKINS[getActive(battle, sideName).ability];
  if (move?.slug === 'weather-ball' && battle?.weather && WEATHER_BALL_TYPE[effectiveWeather(battle)]) return WEATHER_BALL_TYPE[effectiveWeather(battle)];
  return move?.type;
}

/** Type effectiveness on the active Pokémon of `defSideName` (Soak types, Smack Down / Magnet Rise on Ground; Freeze-Dry is strong on Water). */
function moveEffectiveness(db, battle, defSideName, moveType, slug = null) {
  const side = getSide(battle, defSideName);
  let types = monTypes(db, battle, defSideName);
  if (moveType === 'ground') {
    if (!isGrounded(db, battle, defSideName) && ((side?.volatile?.magnetRise || 0) > 0 || (side?.volatile?.telekinesis || 0) > 0 || activeItem(getActive(battle, defSideName)) === 'air-balloon')) return 0;
    if (battle.gravityTurns > 0 || side?.volatile?.smackDown || side?.volatile?.ingrain || activeItem(getActive(battle, defSideName)) === 'iron-ball') types = types.filter((t) => t !== 'flying');
  }
  // Foresight / Scrappy: Normal and Fighting moves reach a Ghost.
  if ((side?.volatile?.foresight || getActive(battle, oppSideName(defSideName))?.ability === 'scrappy') && (moveType === 'normal' || moveType === 'fighting')) types = types.filter((t) => t !== 'ghost');
  if (side?.volatile?.miracleEye && moveType === 'psychic') types = types.filter((t) => t !== 'dark');
  if (slug === 'sky-drop' && types.includes('flying')) return 0; // nothing that flies is hurt by a fall
  // Ring Target: a type that shuts the move out does not count. (An ability like Levitate and the air under a balloon do.)
  if (activeItem(getActive(battle, defSideName)) === 'ring-target') types = types.filter((t) => getTypeEffectiveness(moveType, [t], db.rules) !== 0);
  if (strongWind(battle) && types.includes('flying') && getTypeEffectiveness(moveType, ['flying'], db.rules) > 1) types = types.filter((t) => t !== 'flying');
  if (slug === 'freeze-dry' && types.includes('water')) return 2 * getTypeEffectiveness(moveType, types.filter((t) => t !== 'water'), db.rules);
  return getTypeEffectiveness(moveType, types, db.rules);
}

/** Species data of what the Pokémon looks like now (a transformed Ditto, Castform in the rain). */
function looksOf(db, key) {
  return db?.pokedex?.battleForms?.[key] || db?.pokedex?.megaForms?.[key] || getSpecies(db, key);
}

function weightOf(db, mon, against = null) {
  const kg = looksOf(db, mon?.looksKey || mon?.megaKey || mon?.key)?.weightKg ?? 30;
  return kg * (ignoresAbility(against) ? 1 : { 'light-metal': 0.5, 'heavy-metal': 2 }[mon?.ability] || 1);
}

function positiveStages(stages, keys = ['atk', 'def', 'spa', 'spd', 'spe', 'acc', 'eva']) {
  return keys.reduce((n, k) => n + Math.max(0, stages?.[k] || 0), 0);
}

/** Each of the two is twice as strong right after the other one has hit in the same turn. */
const FUSIONS = { 'fusion-flare': 'fusion-bolt', 'fusion-bolt': 'fusion-flare' };

/** Base power after the move's own condition (Flail, Low Kick, Hex, Brine, Payback, Facade …). */
function resolveMovePower(db, battle, attSideName, move) {
  const defSideName = oppSideName(attSideName);
  const attSide = getSide(battle, attSideName);
  const attacker = getActive(battle, attSideName);
  const defender = getActive(battle, defSideName);
  const ts = battle.turnState || freshTurnState();
  let p = move.power || 0;
  switch (move.slug) {
    case 'flail':
    case 'reversal': {
      const r = Math.floor((48 * attacker.hp) / Math.max(1, attacker.maxHp));
      p = r <= 1 ? 200 : r <= 4 ? 150 : r <= 9 ? 100 : r <= 16 ? 80 : r <= 32 ? 40 : 20;
      break;
    }
    case 'low-kick':
    case 'grass-knot': {
      const w = weightOf(db, defender, attacker);
      p = w >= 200 ? 120 : w >= 100 ? 100 : w >= 50 ? 80 : w >= 25 ? 60 : w >= 10 ? 40 : 20;
      break;
    }
    case 'heavy-slam':
    case 'heat-crash': {
      const r = weightOf(db, attacker) / Math.max(0.1, weightOf(db, defender, attacker));
      p = r >= 5 ? 120 : r >= 4 ? 100 : r >= 3 ? 80 : r >= 2 ? 60 : 40;
      break;
    }
    case 'gyro-ball':
      p = Math.min(150, Math.floor((25 * calcEffectiveSpeed(battle, defSideName)) / Math.max(1, calcEffectiveSpeed(battle, attSideName))) + 1);
      break;
    case 'electro-ball': {
      const r = calcEffectiveSpeed(battle, attSideName) / Math.max(1, calcEffectiveSpeed(battle, defSideName));
      p = r >= 4 ? 150 : r >= 3 ? 120 : r >= 2 ? 80 : r >= 1 ? 60 : 40;
      break;
    }
    case 'eruption':
    case 'water-spout':
      p = Math.max(1, Math.floor((150 * attacker.hp) / Math.max(1, attacker.maxHp)));
      break;
    case 'wring-out':
    case 'crush-grip':
      p = Math.max(1, Math.floor((120 * defender.hp) / Math.max(1, defender.maxHp)));
      break;
    case 'magnitude':
      p = [10, 30, 50, 70, 90, 110, 150][Math.min(6, Math.floor(Math.random() * 7))];
      break;
    case 'present':
      p = move.power || 52; // rolled when it is used; the average for an estimate
      break;
    case 'hard-press':
      p = Math.max(1, Math.floor(Math.floor((10000 * Math.floor((defender.hp * 4096) / Math.max(1, defender.maxHp)) + 2047) / 4096) / 100));
      break;
    case 'triple-kick':
    case 'triple-axel':
      p = move.power * (move.kick || 2);
      break;
    case 'rollout':
    case 'ice-ball':
      p = move.power * 2 ** Math.min(4, attSide.volatile.rollout || 0) * (attSide.volatile.defenseCurl ? 2 : 1);
      break;
    case 'fury-cutter':
      p = Math.min(160, move.power * 2 ** (attSide.volatile.furyCutter || 0));
      break;
    case 'echoed-voice':
      p = Math.min(200, move.power * (1 + (attSide.volatile.echo || 0)));
      break;
    case 'rage-fist':
      p = Math.min(350, 50 + 50 * (attacker.timesHit || 0));
      break;
    case 'return':
    case 'frustration': {
      // A trainer's Pokémon is as close to (or as far from) its trainer as the move needs, like in the originals.
      const love = attSideName === 'enemy' ? (move.slug === 'return' ? 255 : 0) : attacker.happiness ?? 70;
      p = Math.max(1, Math.floor(((move.slug === 'return' ? love : 255 - love) * 2) / 5));
      break;
    }
    case 'natural-gift':
      p = move.power || naturalGift(db, attacker)?.power || 0;
      break;
    case 'trump-card':
      p = [200, 80, 60, 50][attacker.moves.find((m) => m.slug === move.slug)?.pp] || 40;
      break;
    case 'punishment':
      p = Math.min(200, 60 + 20 * positiveStages(getSide(battle, defSideName).stages));
      break;
    case 'spit-up':
      p = 100 * (attSide.volatile.stockpile || 0);
      break;
    case 'stored-power':
    case 'power-trip':
      p = 20 + 20 * positiveStages(attSide.stages);
      break;
    case 'fling':
      p = attacker.heldItem ? db.items?.[attacker.heldItem]?.numbers?.fling_power ?? 30 : 0;
      break;
    case 'beat-up':
      p = 5 + Math.floor((getSpecies(db, move.member || attacker.key)?.baseStats?.atk || 50) / 10); // each hit is another party member's
      break;
    default:
      break;
  }
  if (['stomping-tantrum', 'temper-flare'].includes(move.slug) && attSide.volatile.lastFailed) p *= 2;
  if (move.slug === 'lash-out' && ts.lowered?.[attSideName]) p *= 2;
  if (TERRAIN_POWER[move.slug] && battle.terrain === TERRAIN_POWER[move.slug] && isGrounded(db, battle, attSideName)) p = Math.floor(p * 1.5);
  if (minimizeHit(battle, defSideName, move)) p *= 2;
  if (move.slug === 'retaliate' && attSide.fellTurn >= battle.turn - 1) p *= 2;
  if (move.slug === 'hex' && defender.status) p *= 2;
  if (move.slug === 'venoshock' && (defender.status === 'psn' || defender.status === 'tox')) p *= 2;
  if (move.slug === 'smelling-salts' && defender.status === 'par') p *= 2;
  if (move.slug === 'wake-up-slap' && defender.status === 'slp') p *= 2;
  if (move.slug === 'brine' && defender.hp * 2 <= defender.maxHp) p *= 2;
  if (move.slug === 'facade' && ['brn', 'psn', 'tox', 'par'].includes(attacker.status)) p *= 2;
  if (move.slug === 'acrobatics' && !attacker.heldItem) p *= 2;
  if (move.slug === 'payback' && ts.moved?.[defSideName]) p *= 2;
  if ((move.slug === 'avalanche' || move.slug === 'revenge') && ts.hitBy?.[attSideName]) p *= 2;
  if (move.slug === 'assurance' && ts.damaged?.[defSideName]) p *= 2;
  if (HITS_HARD[getSide(battle, defSideName)?.volatile.semiInvuln]?.has(move.slug)) p *= 2;
  if (move.slug === 'pursuit' && ts.leaving === defSideName) p *= 2;
  if (FUSIONS[move.slug] && ts.fusion === FUSIONS[move.slug]) p *= 2;
  if (move.slug === 'knock-off' && defender.heldItem && !multitype(defender) && !keepsItem(db, defender, defender.heldItem)) p = Math.floor(p * 1.5);
  if (move.slug === 'weather-ball' && effectiveWeather(battle)) p = 100;
  if ((move.slug === 'solar-beam' || move.slug === 'solar-blade') && effectiveWeather(battle) && effectiveWeather(battle) !== 'sun') p = Math.floor(p / 2);
  return p;
}

/** HP-based / fixed damage moves (Night Shade, Super Fang, Counter …): the damage, 0 = fails, null = normal move. */
function fixedMoveDamage(battle, attSideName, move) {
  const defSideName = oppSideName(attSideName);
  const attacker = getActive(battle, attSideName);
  const defender = getActive(battle, defSideName);
  const ts = battle.turnState || freshTurnState();
  const hit = ts.lastHit?.[attSideName];
  switch (move?.slug) {
    case 'bide':
      return move.release || 0;
    case 'night-shade':
    case 'seismic-toss':
      return attacker.level;
    case 'psywave':
      return Math.max(1, Math.floor(attacker.level * (0.5 + Math.random())));
    case 'dragon-rage':
      return 40;
    case 'sonic-boom':
      return 20;
    case 'super-fang':
    case 'natures-madness':
    case 'ruination':
      return Math.max(1, Math.floor(defender.hp / 2));
    case 'endeavor':
      return defender.hp > attacker.hp ? defender.hp - attacker.hp : 0;
    case 'final-gambit':
      return attacker.hp;
    case 'counter':
      return hit && hit.category === 'physical' ? hit.amount * 2 : 0;
    case 'mirror-coat':
      return hit && hit.category === 'special' ? hit.amount * 2 : 0;
    case 'metal-burst':
    case 'comeuppance':
      return hit ? Math.floor(hit.amount * 1.5) : 0;
    default:
      return null;
  }
}

function rollCrit(db, move, attacker, attackerSide, defender) {
  if (!ignoresAbility(attacker) && (defender.ability === 'battle-armor' || defender.ability === 'shell-armor')) return false;
  if (move.alwaysCrit || attackerSide.volatile.laserFocus > 0) return true;
  let stage = Math.max(0, (move.critRatio ?? 1) - 1);
  if (attacker.ability === 'super-luck') stage++;
  stage += attackerSide.stages.crit || 0;
  if (attackerSide.volatile.focusEnergy) stage += 2;
  if (activeItem(attacker) === 'razor-claw' || activeItem(attacker) === 'scope-lens') stage += 1;
  if (['leek', 'lucky-punch'].includes(ownItem(db, attacker))) stage += 2;
  // Gen 9 crit table
  let chance = 1 / 24;
  if (stage === 1) chance = 1 / 8;
  else if (stage === 2) chance = 1 / 2;
  else if (stage >= 3) chance = 1;
  return Math.random() < chance;
}

// Swap base stats only. Rank modifiers belong to the original stat keys.
function battleStat(battle, side, mon, key) {
  if (battle.wonderRoomTurns > 0 && (key === 'def' || key === 'spd')) key = key === 'def' ? 'spd' : 'def';
  if (side.volatile.powerTrick && (key === 'atk' || key === 'def')) key = key === 'atk' ? 'def' : 'atk';
  return side.volatile.split?.[key] ?? mon.stats[key]; // Power Split / Guard Split
}

/** Damage of one hit for the active pair. `opts.crit` + `opts.fixedRandom: 1` gives the upper bound. */
export function computeDamage(db, battle, attSideName, move, opts = {}) {
  const defSideName = oppSideName(attSideName);
  const attSide = getSide(battle, attSideName);
  const defSide = getSide(battle, defSideName);
  const attacker = getActive(battle, attSideName);
  const defender = getActive(battle, defSideName);
  const attTypes = monTypes(db, battle, attSideName);
  if (defender?.isEgg === true) return { damage: 0, eff: 0, crit: false, blocked: true };

  const moveType = resolveMoveType(battle, move, db, attSideName);
  const eff = opts.forceNeutralType ? 1 : moveEffectiveness(db, battle, defSideName, moveType, move.slug);
  if (eff === 0) return { damage: 0, eff: 0, crit: false, blocked: false };

  const fixed = fixedMoveDamage(battle, attSideName, move);
  if (fixed != null) return { damage: Math.max(fixed > 0 ? 1 : 0, fixed), eff, crit: false, blocked: false, fixed: true };

  const power = resolveMovePower(db, battle, attSideName, move);
  if (power <= 0) return { damage: 0, eff, crit: false, blocked: false };
  const defTypes = monTypes(db, battle, defSideName);

  const isPhysical = move.category === 'physical';
  const crit = opts.crit ?? false;

  // Foul Play hits with the target's Attack, Body Press with the user's Defense, Psyshock on physical Defense.
  const atkKey = move.slug === 'body-press' ? 'def' : isPhysical ? 'atk' : 'spa';
  const defKey = isPhysical || ['psyshock', 'psystrike', 'secret-sword'].includes(move.slug) ? 'def' : 'spd';
  const atkSrc = move.slug === 'foul-play' ? defender : attacker;
  const atkSrcSide = move.slug === 'foul-play' ? defSide : attSide;
  let atkStat = battleStat(battle, atkSrcSide, atkSrc, atkKey);
  let defStat = battleStat(battle, defSide, defender, defKey);

  const defensiveAbility = ignoresAbility(attacker) ? null : defender.ability;
  const atkStage = defensiveAbility === 'unaware' ? 0 : atkSrcSide.stages[atkKey] || 0;
  const defStage = attacker.ability === 'unaware' || THROUGH_STAGES.has(move.slug) ? 0 : defSide.stages[defKey] || 0;
  atkStat = Math.floor(atkStat * stageMult(crit && atkStage < 0 ? 0 : atkStage, db.rules));
  defStat = Math.floor(defStat * stageMult(crit && defStage > 0 ? 0 : defStage, db.rules));

  if (isPhysical) {
    if (['huge-power', 'pure-power'].includes(attacker.ability)) atkStat *= 2;
    if ((attacker.ability === 'guts' && attacker.status) || attacker.ability === 'hustle' ||
        (attacker.ability === 'flower-gift' && effectiveWeather(battle) === 'sun')) atkStat = Math.floor(atkStat * 1.5);
    if (attacker.ability === 'slow-start' && (attSide.volatile.activeTurns || 0) < 5) atkStat = Math.floor(atkStat / 2);
  } else if (attacker.ability === 'solar-power' && effectiveWeather(battle) === 'sun') atkStat = Math.floor(atkStat * 1.5);
  if (attacker.ability === 'defeatist' && attacker.hp * 2 <= attacker.maxHp) atkStat = Math.floor(atkStat / 2);
  if (defKey === 'def' && defensiveAbility === 'marvel-scale' && defender.status) defStat = Math.floor(defStat * 1.5);
  if (defKey === 'spd' && defensiveAbility === 'flower-gift' && effectiveWeather(battle) === 'sun') defStat = Math.floor(defStat * 1.5);

  // Choice Band / Specs
  if (isPhysical && activeItem(attacker) === 'choice-band') atkStat = Math.floor(atkStat * 1.5);
  if (!isPhysical && activeItem(attacker) === 'choice-specs') atkStat = Math.floor(atkStat * 1.5);

  const own = ownItem(db, attacker);
  if (own === 'light-ball' || (own === 'thick-club' && isPhysical) || (own === 'deep-sea-tooth' && !isPhysical)) atkStat *= 2;
  const guard = ownItem(db, defender);
  if ((guard === 'deep-sea-scale' && defKey === 'spd') || (guard === 'metal-powder' && defKey === 'def' && isOwnDitto(defender))) defStat *= 2;

  // Weather stat boosts (Gen 9: Snow boosts Ice Def, Sand boosts Rock SpD: the stat the move hits, so Psyshock minds the snow and not the sand)
  if (effectiveWeather(battle) === 'snow' && defKey === 'def' && defTypes.includes('ice')) {
    defStat = Math.floor(defStat * 1.5);
  }
  if (effectiveWeather(battle) === 'sand' && defKey === 'spd' && defTypes.includes('rock')) {
    defStat = Math.floor(defStat * 1.5);
  }

  let effectivePower = power;
  // (A Solar Beam that the weather halves is not a weak move to a Technician.)
  if ((attacker.ability === 'technician' && power <= 60 && !['solar-beam', 'solar-blade'].includes(move.slug)) ||
      (attacker.ability === 'sharpness' && move.flags?.includes('slicing'))) effectivePower = Math.floor(power * 1.5);
  if (attacker.ability === 'rivalry' && attacker.gender && defender.gender &&
      ![attacker.gender, defender.gender].includes('genderless')) {
    effectivePower = Math.floor(power * (attacker.gender === defender.gender ? 1.25 : 0.75));
  }
  if (attacker.ability === 'sheer-force' && hasExtra(move)) effectivePower = Math.floor(effectivePower * 1.3);
  if (attacker.ability === 'analytic' && battle.turnState?.moved?.[defSideName]) effectivePower = Math.floor(effectivePower * 1.3);
  if (attacker.ability === 'sand-force' && effectiveWeather(battle) === 'sand' && ['rock', 'ground', 'steel'].includes(moveType)) effectivePower = Math.floor(effectivePower * 1.3);
  if (attacker.ability === 'flare-boost' && attacker.status === 'brn' && !isPhysical) effectivePower = Math.floor(effectivePower * 1.5);
  if (attacker.ability === 'toxic-boost' && ['psn', 'tox'].includes(attacker.status) && isPhysical) effectivePower = Math.floor(effectivePower * 1.5);
  if (attacker.ability === 'iron-fist' && move.flags?.includes('punch')) effectivePower = Math.floor(effectivePower * 1.2);
  if (attacker.ability === 'reckless' && (move.recoil || CRASH_MOVES.has(move.slug)) && move.slug !== 'struggle') effectivePower = Math.floor(effectivePower * 1.2);
  if (attacker.ability === 'tough-claws' && move.flags?.includes('contact')) effectivePower = Math.floor(effectivePower * 1.3);
  if ((attacker.ability === 'mega-launcher' && move.flags?.includes('pulse')) || (attacker.ability === 'strong-jaw' && move.flags?.includes('bite'))) effectivePower = Math.floor(effectivePower * 1.5);
  if (SKINS[attacker.ability] === moveType && !OWN_TYPE_MOVES.has(move.slug) && (getMoveData(db, move.slug)?.type ?? move.type) === 'normal') effectivePower = Math.floor(effectivePower * 1.2);
  if (attacker.ability === 'normalize' && moveType === 'normal' && !OWN_TYPE_MOVES.has(move.slug)) effectivePower = Math.floor(effectivePower * 1.2);
  if (moveType === 'fire' && battle.waterSportTurns > 0) effectivePower = Math.floor(effectivePower / 3);
  if (moveType === 'electric' && attSide.volatile.charged) effectivePower *= 2;
  if (moveType === 'electric' && battle.mudSportTurns > 0) effectivePower = Math.floor(effectivePower / 3);
  if (moveType === 'fire' && defensiveAbility === 'dry-skin') effectivePower = Math.floor(effectivePower * 1.25);
  if (moveType === 'fire' && defensiveAbility === 'heatproof') effectivePower = Math.floor(effectivePower / 2);
  // Pinch abilities
  const lowHp = attacker.hp <= Math.floor(attacker.maxHp / 3);
  if (lowHp) {
    if (attacker.ability === 'overgrow' && moveType === 'grass') effectivePower = Math.floor(effectivePower * 1.5);
    if (attacker.ability === 'blaze' && moveType === 'fire') effectivePower = Math.floor(effectivePower * 1.5);
    if (attacker.ability === 'torrent' && moveType === 'water') effectivePower = Math.floor(effectivePower * 1.5);
    if (attacker.ability === 'swarm' && moveType === 'bug') effectivePower = Math.floor(effectivePower * 1.5);
  }
  if (attacker.ability === 'flash-fire' && attSide.volatile.flashFire && moveType === 'fire') {
    effectivePower = Math.floor(effectivePower * 1.5);
  }

  if (battle.terrain) {
    const boost = { electric: 'electric', grassy: 'grass', psychic: 'psychic' }[battle.terrain];
    if (moveType === boost && isGrounded(db, battle, attSideName)) effectivePower = Math.floor(effectivePower * 1.3);
    if (isGrounded(db, battle, defSideName) &&
        ((battle.terrain === 'misty' && moveType === 'dragon') ||
         (battle.terrain === 'grassy' && ['earthquake', 'bulldoze', 'magnitude'].includes(move.slug)))) {
      effectivePower = Math.max(1, Math.floor(effectivePower / 2));
    }
  }

  // Type-boosting held items & Griseous Orb
  const heldData = activeItem(attacker) ? db?.items?.[activeItem(attacker)] : null;
  if (heldData?.numbers?.boost_type === moveType) {
    effectivePower = Math.floor(effectivePower * (heldData.numbers.power_mult ?? 1.2));
  } else if (
    (moveType === 'dragon' || moveType === LEGEND_ORBS[activeItem(attacker)]?.type) &&
    String(attacker.key).split('-')[0] === LEGEND_ORBS[activeItem(attacker)]?.key
  ) {
    effectivePower = Math.floor(effectivePower * 1.2);
  } else if (own === 'soul-dew' && heldData.numbers.boost_types.includes(moveType)) {
    effectivePower = Math.floor(effectivePower * 1.2);
  } else if (heldData?.slug === (isPhysical ? 'muscle-band' : 'wise-glasses')) {
    effectivePower = Math.floor(effectivePower * 1.1);
  }
  if (attSide.volatile.gem) effectivePower = Math.floor(effectivePower * attSide.volatile.gem);

  let dmg = Math.floor(
    Math.floor((Math.floor((2 * attacker.level) / 5 + 2) * effectivePower * atkStat) / Math.max(1, defStat)) / 50
  ) + 2;

  if (move.bonded) dmg = Math.floor(dmg / 4); // the second strike of Parental Bond
  // Weather damage modifiers
  if (effectiveWeather(battle) === 'sun') {
    if (moveType === 'fire') dmg = Math.floor(dmg * 1.5);
    else if (moveType === 'water') dmg = Math.floor(dmg * 0.5);
  } else if (effectiveWeather(battle) === 'rain') {
    if (moveType === 'water') dmg = Math.floor(dmg * 1.5);
    else if (moveType === 'fire') dmg = Math.floor(dmg * 0.5);
  }

  if (crit) dmg = Math.floor(dmg * 1.5);

  const randFactor = opts.fixedRandom ?? (0.85 + Math.random() * 0.15);
  dmg = Math.floor(dmg * randFactor);

  // STAB
  if (!opts.forceNeutralType && attTypes.includes(moveType)) {
    dmg = Math.floor(dmg * (attacker.ability === 'adaptability' ? 2.0 : 1.5));
  }

  // Type chart
  dmg = Math.floor(dmg * eff);

  // Burn halves physical damage
  if (isPhysical && attacker.status === 'brn' && attacker.ability !== 'guts' && move.slug !== 'facade') {
    dmg = Math.floor(dmg * 0.5);
  }

  // Screens (ignored by crits and Infiltrators)
  if (!crit && attacker.ability !== 'infiltrator') {
    if (isPhysical && (defSide.screens.reflect > 0 || defSide.screens.auroraVeil > 0)) {
      dmg = Math.floor(dmg * 0.5);
    } else if (!isPhysical && (defSide.screens.lightScreen > 0 || defSide.screens.auroraVeil > 0)) {
      dmg = Math.floor(dmg * 0.5);
    }
  }

  // Defensive abilities
  if (crit && attacker.ability === 'sniper') dmg = Math.floor(dmg * 1.5);
  if (eff < 1 && attacker.ability === 'tinted-lens') dmg *= 2;
  if (defensiveAbility === 'thick-fat' && (moveType === 'fire' || moveType === 'ice')) {
    dmg = Math.floor(dmg * 0.5);
  }
  if (defensiveAbility === 'multiscale' && defender.hp >= defender.maxHp) dmg = Math.floor(dmg * 0.5);
  if ((defensiveAbility === 'filter' || defensiveAbility === 'solid-rock') && eff > 1) {
    dmg = Math.floor(dmg * 0.75);
  }

  // Held damage multipliers
  if (activeItem(attacker) === 'expert-belt' && eff > 1) {
    dmg = Math.floor(dmg * 1.2);
  }
  if (activeItem(attacker) === 'life-orb') {
    dmg = Math.floor(dmg * 1.3);
  }
  if (heldData?.slug === 'metronome' && attSide.volatile.sameMove > 0) {
    dmg = Math.floor(dmg * (1 + 0.2 * Math.min(5, attSide.volatile.sameMove)));
  }
  // Type-resist berry of the target (Chilan: any Normal move). A Substitute takes the hit instead.
  const resist = db?.items?.[edibleItem(battle, defSideName)]?.numbers?.resist_type;
  const berry = resist === moveType && (eff > 1 || resist === 'normal') && move.slug !== 'struggle'
    && !subBlocks(battle, attSideName, move);
  if (berry) dmg = Math.floor(dmg / 2);

  return { damage: Math.max(1, dmg), eff, crit, blocked: false, berry };
}

/** Wind Rider: wind moves lift it instead of hitting it. */
const rides = (ability, move) => ability === 'wind-rider' && Boolean(move.flags?.includes('wind'));

/** Abilities that take in every move of a type aimed at them, status moves too. */
const TAKES_IN = {
  electric: ['volt-absorb', 'motor-drive', 'lightning-rod'],
  water: ['water-absorb', 'dry-skin', 'storm-drain'],
  fire: ['flash-fire'],
  grass: ['sap-sipper'],
};
const takesIn = (ability, type, move) => Boolean(TAKES_IN[type]?.includes(ability)) || rides(ability, move);

function checkDefensiveAbilityImmunity(db, battle, defSideName, move, events) {
  const defender = getActive(battle, defSideName);
  if (!defender || !move.type) return false;
  if (ignoresAbility(getActive(battle, oppSideName(defSideName)))) return false;
  if (move.category === 'status' && move.type !== 'ground') return false;
  const boost = move.type === 'electric' && defender.ability === 'motor-drive' ? 'spe'
    : (move.type === 'electric' && defender.ability === 'lightning-rod') ||
      (move.type === 'water' && defender.ability === 'storm-drain') ? 'spa'
      : (move.type === 'grass' && defender.ability === 'sap-sipper') || rides(defender.ability, move) ? 'atk' : null;
  if (boost) {
    // At the top already: the move does nothing at all.
    if ((getSide(battle, defSideName).stages[boost] || 0) >= 6) pushEvent(events, battle, { type: 'text', side: defSideName, text: '효과가 없는 것 같다…' });
    else {
      if (boost === 'atk') sayAbility(db, battle, defSideName, events);
      applyStatStage(battle, defSideName, boost, 1, events);
    }
    return true;
  }

  if (move.type === 'ground' && defender.ability === 'levitate' && !(battle.gravityTurns > 0 || getSide(battle, defSideName).volatile.smackDown || getSide(battle, defSideName).volatile.ingrain || activeItem(defender) === 'iron-ball')) {
    pushEvent(events, battle, {
      type: 'text',
      side: defSideName,
      text: `${monLabel(defender, defSideName)}의 부유로 공격이 닿지 않았다!`,
    });
    return true;
  }
  if (move.type === 'fire' && defender.ability === 'flash-fire') {
    getSide(battle, defSideName).volatile.flashFire = true;
    pushEvent(events, battle, {
      type: 'text',
      side: defSideName,
      text: `${withJosa(monLabel(defender, defSideName), '은', '는')} 타오르는불꽃으로 불꽃 기술이 강해졌다!`,
    });
    return true;
  }
  if (move.type === 'water' && (defender.ability === 'water-absorb' || defender.ability === 'dry-skin')) {
    const heal = healBlocked(battle, defSideName) ? 0 : Math.max(1, Math.floor(defender.maxHp / 4));
    defender.hp = Math.min(defender.maxHp, defender.hp + heal);
    pushEvent(events, battle, {
      type: 'heal',
      side: defSideName,
      value: heal,
      hp: defender.hp,
      maxHp: defender.maxHp,
      text: heal ? `${withJosa(monLabel(defender, defSideName), '은', '는')} 물을 흡수해 체력을 회복했다!` : `${withJosa(monLabel(defender, defSideName), '은', '는')} 물을 흡수했다!`,
    });
    return true;
  }
  if (move.type === 'electric' && defender.ability === 'volt-absorb') {
    const heal = healBlocked(battle, defSideName) ? 0 : Math.max(1, Math.floor(defender.maxHp / 4));
    defender.hp = Math.min(defender.maxHp, defender.hp + heal);
    pushEvent(events, battle, {
      type: 'heal',
      side: defSideName,
      value: heal,
      hp: defender.hp,
      maxHp: defender.maxHp,
      text: heal ? `${withJosa(monLabel(defender, defSideName), '은', '는')} 전기를 흡수해 체력을 회복했다!` : `${withJosa(monLabel(defender, defSideName), '은', '는')} 전기를 흡수했다!`,
    });
    return true;
  }
  return false;
}

/** Wonder Guard: only a super-effective attack gets through (Struggle has no type and always does). */
function wonderGuarded(db, battle, attSideName, move) {
  const defSideName = oppSideName(attSideName);
  return getActive(battle, defSideName)?.ability === 'wonder-guard' && !ignoresAbility(getActive(battle, attSideName))
    && move.slug !== 'struggle' && move.slug !== 'bide' && !FUTURE_MOVES.has(move.slug) && moveEffectiveness(db, battle, defSideName, resolveMoveType(battle, move, db, attSideName), move.slug) <= 1;
}

function dealDamageWithSurvival(battle, sideName, rawDamage, events, extraEvt = {}) {
  if (extraEvt.ignoreSash && !extraEvt.directCost && getActive(battle, sideName)?.ability === 'magic-guard') return 0;
  const mon = getActive(battle, sideName);
  if (!mon || mon.hp <= 0) return 0;
  if (isDevPlayer(battle, sideName)) {
    // Only a direct hit gets a line; residual chip (weather etc.) is silently ignored.
    if (extraEvt.effectiveness != null) {
      pushEvent(events, battle, {
        type: 'text',
        side: sideName,
        text: `${withJosa(monLabel(mon, sideName), '은', '는')} 아무런 피해도 받지 않았다!`,
      });
    }
    return 0;
  }
  let dmg = Math.max(1, rawDamage);
  const wasFull = mon.hp === mon.maxHp;
  let survivedMsg = null;

  if (dmg >= mon.hp && wasFull && !extraEvt.ignoreSash) {
    if (mon.ability === 'sturdy' && !ignoresAbility(getActive(battle, oppSideName(sideName)))) {
      dmg = mon.hp - 1;
      survivedMsg = `${withJosa(monLabel(mon, sideName), '은', '는')} 특성 옹골참으로 버텼다!`;
    } else if (activeItem(mon) === 'focus-sash') {
      dmg = mon.hp - 1;
      consumeHeldItem(mon, battle);
      survivedMsg = `${withJosa(monLabel(mon, sideName), '은', '는')} 기합의띠로 버텼다!`;
    }
  }
  if (dmg >= mon.hp && !extraEvt.ignoreSash && activeItem(mon) === 'focus-band' && Math.random() < 0.1) {
    dmg = mon.hp - 1;
    survivedMsg = `${withJosa(monLabel(mon, sideName), '은', '는')} 기합의머리띠로 버텼다!`;
  }
  if (dmg >= mon.hp && getSide(battle, sideName).volatile.endure) {
    dmg = mon.hp - 1;
    survivedMsg = `${withJosa(monLabel(mon, sideName), '은', '는')} 공격을 버텨냈다!`;
  }

  // What is really lost: recoil and drained HP are counted from it, never from the damage beyond the last HP.
  dmg = Math.min(dmg, mon.hp);
  mon.hp -= dmg;
  pushEvent(events, battle, {
    type: 'damage',
    side: sideName,
    value: dmg,
    hp: mon.hp,
    maxHp: mon.maxHp,
    ...extraEvt,
  });
  if (survivedMsg) {
    pushEvent(events, battle, { type: 'text', side: sideName, text: survivedMsg });
  }
  if (mon.hp > 0 && !extraEvt.berryLater) checkHpBerry(battle, sideName, events);
  return dmg;
}

function rollHitCount(multihit) {
  if (!multihit) return 1;
  if (typeof multihit === 'number') return multihit;
  if (Array.isArray(multihit) && multihit[0] === 2 && multihit[1] === 5) {
    const r = Math.random();
    if (r < 0.35) return 2;
    if (r < 0.70) return 3;
    if (r < 0.85) return 4;
    return 5;
  }
  if (Array.isArray(multihit)) {
    const [lo, hi] = multihit;
    return lo + Math.floor(Math.random() * (hi - lo + 1));
  }
  return 1;
}

function checkAccuracy(battle, attSideName, move) {
  if (move.accuracy == null || move.accuracy === true) return true;
  if (effectiveWeather(battle) === 'rain' && (move.slug === 'thunder' || move.slug === 'hurricane')) return true;
  if (isSnowy(effectiveWeather(battle)) && move.slug === 'blizzard') return true;
  const attSide = getSide(battle, attSideName);
  const defSide = getSide(battle, oppSideName(attSideName));
  if (attSide.volatile.lockOn > 0 || (!move.ohko && (defSide.volatile.telekinesis || 0) > 0)) return true;
  if (minimizeHit(battle, oppSideName(attSideName), move)) return true;
  if (move.slug === 'pursuit' && battle.turnState?.leaving === oppSideName(attSideName)) return true;
  const attacker = getActive(battle, attSideName);
  const defender = getActive(battle, oppSideName(attSideName));
  if (attacker.ability === 'no-guard' || defender.ability === 'no-guard') return true;
  let acc = effectiveWeather(battle) === 'sun' && (move.slug === 'thunder' || move.slug === 'hurricane') ? 50 : move.accuracy;
  if (move.category === 'status' && defender.ability === 'wonder-skin' && !ignoresAbility(attacker)) acc = 50;
  if (battle.gravityTurns > 0) acc *= 5 / 3;
  if (attacker.ability === 'hustle' && move.category === 'physical') acc *= 0.8;
  if (!ignoresAbility(attacker)) {
    if ((defender.ability === 'sand-veil' && effectiveWeather(battle) === 'sand') ||
        (defender.ability === 'snow-cloak' && isSnowy(effectiveWeather(battle)))) acc *= 0.8;
    if (defender.ability === 'tangled-feet' && defSide.volatile.confusion > 0) acc *= 0.5;
  }
  if (attacker.ability === 'compound-eyes') acc *= 1.3;
  if (attacker.ability === 'victory-star') acc *= 1.1;
  if (activeItem(attacker) === 'wide-lens') acc *= 1.1;
  if (activeItem(attacker) === 'zoom-lens' && battle.turnState?.moved?.[oppSideName(attSideName)]) acc *= 1.2;
  if (DODGE_ITEMS.has(activeItem(defender))) acc *= 0.9;
  if (attSide.volatile.sureHit) {
    attSide.volatile.sureHit = false;
    acc *= 1.2;
  }
  const eva = attacker.ability === 'unaware' || THROUGH_STAGES.has(move.slug) ? 0 : ['keen-eye', 'illuminate'].includes(attacker.ability) || defSide.volatile.foresight || defSide.volatile.miracleEye ? Math.min(0, defSide.stages.eva || 0) : defSide.stages.eva || 0;
  const stageDiff = clamp((!ignoresAbility(attacker) && defender.ability === 'unaware' ? 0 : attSide.stages.acc || 0) - eva, -6, 6);
  acc *= accStageMult(stageDiff, null);
  return Math.random() * 100 < acc;
}

/** Stat raises of the user carried by a damaging move's extra effect (Flame Charge, Rapid Spin …). */
const secondarySelfBoosts = (sec) => sec.self?.boosts || sec.self_boosts || null;

function applySecondaryEffect(db, battle, attSideName, defSideName, sec, events) {
  const defender = getActive(battle, defSideName);
  if (!defender || defender.hp <= 0) return;
  if (isDevPlayer(battle, defSideName)) return;
  const attacker = getActive(battle, attSideName);
  if (defender.ability === 'shield-dust' && !sec.self && !ignoresAbility(attacker)) return;
  const chance = (sec.chance ?? 100) * (attacker.ability === 'serene-grace' ? 2 : 1);
  if (Math.random() * 100 >= chance) return;
  if (sec.status) {
    applyStatus(db, battle, defSideName, sec.status, events, null, { fromOpponent: true, silent: true });
  }
  if (sec.volatileStatus === 'flinch') {
    if (defender.ability !== 'inner-focus') getSide(battle, defSideName).volatile.flinch = true;
  } else if (sec.volatileStatus === 'confusion' && !fieldPrevents(db, battle, defSideName, 'confusion') && defender.ability !== 'own-tempo' && getSide(battle, defSideName).volatile.confusion <= 0 && !safeguarded(battle, defSideName)) {
    getSide(battle, defSideName).volatile.confusion = 2 + Math.floor(Math.random() * 4);
    pushEvent(events, battle, {
      type: 'status',
      side: defSideName,
      value: 'confusion',
      text: `${withJosa(monLabel(defender, defSideName), '은', '는')} 혼란에 빠졌다!`,
    });
  } else if (sec.volatileStatus === 'healblock' && !healBlocked(battle, defSideName)) {
    getSide(battle, defSideName).volatile.healBlock = 2; // this turn and the next
    pushEvent(events, battle, { type: 'text', side: defSideName, text: `${withJosa(monLabel(defender, defSideName), '은', '는')} 회복을 할 수 없게 되었다!` });
  }
  if (sec.boosts) {
    for (const [stat, delta] of Object.entries(sec.boosts)) {
      applyStatStage(battle, defSideName, stat, delta, events, true);
    }
  }
  if (secondarySelfBoosts(sec)) {
    for (const [stat, delta] of Object.entries(secondarySelfBoosts(sec))) {
      applyStatStage(battle, attSideName, stat, delta, events, false);
    }
  }
}

/* ------------------------------------------------------------------ */
/* Volatile / special move effects                                     */
/* ------------------------------------------------------------------ */

const CHARGE_TEXT = {
  fly: '하늘 높이 날아올랐다!',
  bounce: '높이 뛰어올랐다!',
  dig: '땅속으로 파고들었다!',
  dive: '물속으로 잠수했다!',
  'phantom-force': '순식간에 모습을 감췄다!',
  'shadow-force': '순식간에 모습을 감췄다!',
  'solar-beam': '빛을 흡수했다!',
  'razor-wind': '주위에 바람을 일으켰다!',
  'solar-blade': '빛을 흡수했다!',
  'sky-attack': '세찬 빛에 휩싸였다!',
  'skull-bash': '목을 움츠렸다!',
  'razor-wind': '바람의 소용돌이를 일으켰다!',
  'meteor-beam': '우주의 힘이 넘쳐흐른다!',
  'freeze-shock': '차가운 빛에 둘러싸였다!',
  'ice-burn': '차디찬 공기에 둘러싸였다!',
};
const SEMI_INVULN = { fly: 'sky', bounce: 'sky', 'sky-drop': 'sky', dig: 'ground', dive: 'water', 'phantom-force': 'shadow', 'shadow-force': 'shadow' };
const HITS_SEMI = {
  sky: new Set(['gust', 'twister', 'thunder', 'sky-uppercut', 'hurricane', 'smack-down', 'thousand-arrows']),
  ground: new Set(['earthquake', 'magnitude', 'fissure']),
  water: new Set(['surf', 'whirlpool']),
  shadow: new Set(),
};
/** … and those of them that hit it twice as hard. */
const HITS_HARD = { sky: new Set(['gust', 'twister']), ground: new Set(['earthquake', 'magnitude']), water: HITS_SEMI.water };
/** A Poison type never misses with Toxic, not even a foe in the air or underground. */
const sureToxic = (db, battle, sideName, move) => move.slug === 'toxic' && monTypes(db, battle, sideName).includes('poison');
/** Raised Defense and evasion do not help against these. */
const THROUGH_STAGES = new Set(['sacred-sword', 'darkest-lariat', 'chip-away']);
/** Two turns between the call and the blow. */
const FUTURE_MOVES = new Set(['future-sight', 'doom-desire']);
/** Moves that make another one happen (`pickCalledMove`). */
const CALLING = new Set(['metronome', 'copycat', 'sleep-talk', 'mirror-move', 'assist', 'nature-power', 'me-first']);
const NATURE_POWER = { electric: 'thunderbolt', grassy: 'energy-ball', misty: 'moonblast', psychic: 'psychic' };
const TERRAIN_TYPE = { electric: 'electric', grassy: 'grass', misty: 'fairy', psychic: 'psychic' };
const LOCK_MOVES = new Set(['thrash', 'outrage', 'petal-dance', 'raging-fury', 'uproar', 'rollout', 'ice-ball']);
const RAMPAGES = new Set(['thrash', 'outrage', 'petal-dance', 'raging-fury']);
const ROLL_MOVES = new Set(['rollout', 'ice-ball']);
const CRASH_MOVES = new Set(['jump-kick', 'high-jump-kick', 'axe-kick', 'supercell-slam']);
const SCREEN_BREAKERS = new Set(['brick-break', 'raging-bull', 'psychic-fangs']);
const EAT_BERRY_MOVES = new Set(['bug-bite', 'pluck']);
/** They get hold of a berry before its holder can eat it. */
const TAKES_ITEM = new Set([...EAT_BERRY_MOVES, 'incinerate', 'knock-off', 'thief', 'covet']);
const PIVOT_MOVES = new Set(['u-turn', 'volt-switch', 'flip-turn']);
const SELF_KO_MOVES = new Set(['self-destruct', 'explosion', 'misty-explosion']);
const FIRST_TURN_MOVES = new Set(['fake-out', 'first-impression']);
/** Doubles-only support moves: they do nothing in a single battle. */
const DOUBLES_ONLY_MOVES = new Set([
  'helping-hand', 'follow-me', 'rage-powder', 'ally-switch', 'after-you',
  'quash', 'aromatic-mist', 'spotlight', 'crafty-shield', 'mat-block', 'coaching', 'dragon-cheer', 'decorate',
]);
/** Guards for a whole side: against moves that spread, and against moves that jump the queue. They count towards Protect's streak but never fail for it. */
const SIDE_GUARDS = { 'wide-guard': 'wide', 'quick-guard': 'quick' };
const DRAGS_OUT = new Set(['dragon-tail', 'circle-throw']);
const guardStops = (db, battle, attSideName, move, guard) => (guard === 'wide'
  ? ['allAdjacent', 'allAdjacentFoes'].includes(move.target)
  : guard === 'quick' && movePriority(db, battle, attSideName, move.slug) > 0);
/** Stronger on their own terrain, for a user on the ground. */
const TERRAIN_POWER = { 'expanding-force': 'psychic', 'misty-explosion': 'misty' };
/** Extra effect only on a target whose stat went up this turn. */
const TRI_ATTACK = ['brn', 'frz', 'par'];
const RAISED_TARGET = { 'burning-jealousy': { chance: 100, status: 'brn' }, 'alluring-voice': { chance: 100, volatileStatus: 'confusion' } };
const KICK_MOVES = new Set(['triple-kick', 'triple-axel']);
const MOODY_STATS = ['atk', 'def', 'spa', 'spd', 'spe'];
/** Attacks with an extra effect that is not in their `secondaries`. */
const EXTRA_IN_CODE = new Set(['tri-attack', 'burning-jealousy', 'alluring-voice', 'throat-chop']);
/** What Sheer Force gives up for power. */
const hasExtra = (move) => move.secondaries?.length > 0 || EXTRA_IN_CODE.has(move.slug);

const PROTECT_VOLATILES = new Set(['protect', 'spikyshield']);

/** Stomp & co. never miss a Pokémon that used Minimize, and hit it twice as hard. */
const minimizeHit = (battle, defSideName, move) => Boolean(getSide(battle, defSideName).volatile.minimized && move.flags?.includes('minimize'));

/** Psychic Terrain: a Pokémon on the ground cannot be hit by a move that goes first. */
function terrainGuards(db, battle, attSideName, move) {
  const foe = !(move.slug === 'curse' && !monTypes(db, battle, attSideName).includes('ghost')) && !['self', 'allySide', 'all', 'allyTeam', 'adjacentAllyOrSelf', 'foeSide', 'adjacentAlly', 'allies'].includes(move.target);
  return foe && battle.terrain === 'psychic' && movePriority(db, battle, attSideName, move.slug) > 0 && isGrounded(db, battle, oppSideName(attSideName));
}

/** Last Resort works for a Pokémon that knows it and has used each of its other moves since it came in. */
function lastResortReady(mon, side) {
  const others = (mon.moves || []).filter((m) => m.slug !== 'last-resort');
  return others.length > 0 && others.length < mon.moves.length && others.every((m) => side.volatile.usedMoves?.includes(m.slug));
}

/** Attacks that only work in a set situation: true when this is not it. */
function noOccasion(db, battle, sideName, move) {
  const side = getSide(battle, sideName);
  const mon = getActive(battle, sideName);
  const foeName = oppSideName(sideName);
  const ts = turnState(battle);
  const foeSlug = ts.choice?.[foeName];
  const foeMove = getMoveData(db, foeSlug);
  if (FIRST_TURN_MOVES.has(move.slug)) return (side.volatile.movedCount || 0) > 1;
  switch (move.slug) {
    case 'sucker-punch': case 'thunderclap':
      return Boolean(ts.moved[foeName] || !foeMove || foeMove.category === 'status' || getSide(battle, foeName).volatile.recharge);
    case 'upper-hand': return Boolean(ts.moved[foeName] || foeMove?.category === 'status' || !(movePriority(db, battle, foeName, foeSlug) > 0));
    case 'poltergeist': return !getActive(battle, foeName).heldItem;
    case 'spit-up': return !(side.volatile.stockpile > 0);
    case 'fling': return !mon.heldItem || Boolean(multitype(mon)) || keepsItem(db, mon, mon.heldItem);
    case 'natural-gift': return !naturalGift(db, mon);
    case 'snore': return mon.status !== 'slp';
    case 'last-resort': return !lastResortReady(mon, side);
    default: return false;
  }
}

function interruptMove(side) {
  const v = side.volatile;
  v.charging = null;
  v.semiInvuln = null;
  v.lockedMove = null;
  v.lockedTurns = 0;
  v.rollout = 0;
  v.bide = null;
}

const SKY_DROP_KG = 200;

/** Sky Drop holds two together: once either of them is down or has been stopped, the other is let go. */
function syncSkyDrop(battle, events) {
  const sides = ['player', 'enemy'];
  const up = (name) => getActive(battle, name)?.hp > 0;
  const letGo = (name) => {
    if (up(name)) pushEvent(events, battle, { type: 'text', side: name, text: `${withJosa(monLabel(getActive(battle, name), name), '은', '는')} 프리폴로부터 풀려났다!` });
  };
  for (const name of sides) {
    const v = getSide(battle, name).volatile;
    const foe = oppSideName(name);
    if (!v.lifted || (up(name) && up(foe) && v.semiInvuln === 'sky' && getSide(battle, foe).volatile.charging === 'sky-drop')) continue;
    delete v.lifted;
    v.semiInvuln = null;
    letGo(name);
  }
  for (const name of sides) {
    const side = getSide(battle, name);
    if (side.volatile.charging !== 'sky-drop' || getSide(battle, oppSideName(name)).volatile.lifted) continue;
    interruptMove(side);
    letGo(name);
  }
}

/** Resting, charging or in a rampage: it cannot be called back (Encore only picks the move). */
export function busyWithMove(battle, sideName) {
  const forced = forcedMoveOf(battle, sideName);
  return Boolean(forced && !forced.encore);
}

/** The move a side must use this turn (charge turn 2, Thrash lock, Bide, Encore), or null. */
export function forcedMoveOf(battle, sideName, db = null) {
  const side = getSide(battle, sideName);
  const v = side?.volatile || {};
  const mon = getActive(battle, sideName);
  if (!mon) return null;
  if (v.recharge) return { slug: v.lastMove || 'struggle', recharge: true };
  if (v.lifted) return { slug: v.lastMove || 'struggle', lifted: true };
  if (v.charging) return { slug: v.charging };
  if (v.lockedMove && v.lockedTurns > 0) return { slug: v.lockedMove };
  if (v.bide) return { slug: 'bide' };
  if (v.encore > 0 && v.encoreMove) {
    const slot = (mon.moves || []).find((m) => m.slug === v.encoreMove);
    if (slot && slot.pp > 0) return { slug: db && moveBlockReason(db, battle, sideName, v.encoreMove) ? 'struggle' : v.encoreMove, encore: true };
  }
  return null;
}

/** Why `slug` cannot be picked now (Taunt, Disable, Torment), or null. */
export function moveBlockReason(db, battle, sideName, slug) {
  const side = getSide(battle, sideName);
  const v = side?.volatile || {};
  const move = getMoveData(db, slug);
  if (!move) return null;
  const foe = getSide(battle, oppSideName(sideName));
  if (foe?.volatile?.imprison && foe.team[foe.activeIdx]?.moves.some(slot => slot.slug === slug)) {
    return `봉인 때문에 ${withJosa(move.nameKo, '을', '를')} 쓸 수 없다!`;
  }
  if (slug === 'belch' && !getActive(battle, sideName)?.ateBerry) return '나무열매를 먹지 않아서 트림을 쓸 수 없다!';
  if ((v.throatChop || 0) > 0 && move.flags?.includes('sound')) return `목이 아파서 ${withJosa(move.nameKo, '을', '를')} 쓸 수 없다!`;
  if (battle.gravityTurns > 0 && move.flags?.includes('gravity')) return '중력 때문에 쓸 수 없다!';
  if (move.category === 'status' && (v.taunt || 0) > 0) return `도발당한 상태라 ${withJosa(move.nameKo, '을', '를')} 쓸 수 없다!`;
  if ((v.disable || 0) > 0 && v.disableMove === slug) return `사슬묶기 때문에 ${withJosa(move.nameKo, '을', '를')} 쓸 수 없다!`;
  if (v.torment && v.lastMove === slug && slug !== 'struggle' && !(slug === 'bide' && v.bide)) return `트집 때문에 ${withJosa(move.nameKo, '을', '를')} 연속으로 쓸 수 없다!`;
  if ((move.flags || []).includes('heal') && (v.healBlock || 0) > 0) return `회복이 막혀서 ${withJosa(move.nameKo, '을', '를')} 쓸 수 없다!`;
  return null;
}

const CHOICE_ITEMS = ['choice-band', 'choice-specs', 'choice-scarf'];
const CHOICE_REASON = '구애 도구 효과로 같은 기술만 쓸 수 있어요!';

/** Is `slug` shut out by the move a Choice item holds on to? Only while the item works; a forced move (charge, rampage, Encore) goes its own way. */
function choiceBlocks(battle, sideName, slug) {
  const lock = getSide(battle, sideName)?.volatile?.choiceLock;
  const mon = getActive(battle, sideName);
  return Boolean(lock && slug !== lock && CHOICE_ITEMS.includes(activeItem(mon)) && mon.moves.some((m) => m.slug === lock) && !forcedMoveOf(battle, sideName));
}

/** The hold ends for good with the item (Knock Off, Trick, Fling …) or with the move itself. */
function releaseChoiceLocks(battle) {
  for (const sideName of ['player', 'enemy']) {
    const v = getSide(battle, sideName).volatile;
    const mon = getActive(battle, sideName);
    if (v.choiceLock && mon && !(CHOICE_ITEMS.includes(mon.heldItem) && mon.moves.some((m) => m.slug === v.choiceLock))) v.choiceLock = null;
  }
}

/** The move slots that can be picked now. None = Struggle. The engine, the speed mode and the move buttons all ask here. */
export function usableMoves(db, battle, sideName) {
  return (getActive(battle, sideName)?.moves || [])
    .filter((m) => m.pp > 0 && !moveBlockReason(db, battle, sideName, m.slug) && !choiceBlocks(battle, sideName, m.slug));
}

/** Why a move with PP left is not among `usableMoves` ('' = it is). */
export const pickBlockReason = (db, battle, sideName, slug) =>
  moveBlockReason(db, battle, sideName, slug) || (choiceBlocks(battle, sideName, slug) ? CHOICE_REASON : '');

function isGrounded(db, battle, sideName) {
  const mon = getActive(battle, sideName);
  const side = getSide(battle, sideName);
  if (!mon) return false;
  if (battle.gravityTurns > 0 || side.volatile.smackDown || side.volatile.ingrain || activeItem(mon) === 'iron-ball') return true;
  if ((side.volatile.magnetRise || 0) > 0 || (side.volatile.telekinesis || 0) > 0) return false;
  if (activeItem(mon) === 'air-balloon') return false;
  if (mon.ability === 'levitate') return false;
  return !monTypes(db, battle, sideName).includes('flying');
}

export function canEscapeOrSwitch(db, battle, sideName) {
  const side = getSide(battle, sideName);
  const mon = getActive(battle, sideName);
  if (!mon) return true;
  if (side.volatile.lifted) return false;
  if (monTypes(db, battle, sideName).includes('ghost')) return true;
  if (activeItem(mon) === 'shed-shell') return true;
  if (getActive(battle, oppSideName(sideName))?.ability === 'magnet-pull' && monTypes(db, battle, sideName).includes('steel')) return false;
  const foe = getActive(battle, oppSideName(sideName));
  if (foe?.hp > 0 && foe.ability === 'arena-trap' && isGrounded(db, battle, sideName)) return false;
  if (foe?.hp > 0 && foe.ability === 'shadow-tag' && mon.ability !== 'shadow-tag') return false;
  return !(side.volatile.cantEscape || side.volatile.ingrain || (side.volatile.bound || 0) > 0);
}

/** Stealth Rock / Spikes / Toxic Spikes / Sticky Web on the Pokémon that just came in. */
function applyEntryHazards(db, battle, sideName, events) {
  const side = getSide(battle, sideName);
  const mon = getActive(battle, sideName);
  const hz = side?.hazards;
  if (!hz || !mon || mon.hp <= 0) return;
  if (activeItem(mon) === 'heavy-duty-boots') return;
  if (hz.stealthRock) {
    const eff = getTypeEffectiveness('rock', monTypes(db, battle, sideName), db.rules);
    const dmg = Math.max(1, Math.floor((mon.maxHp * eff) / 8));
    dealDamageWithSurvival(battle, sideName, dmg, events, {
      ignoreSash: true,
      text: `${monLabel(mon, sideName)}에게 뾰족한 바위가 박혔다!`,
    });
  }
  if (mon.hp > 0 && hz.spikes > 0 && isGrounded(db, battle, sideName)) {
    const div = hz.spikes >= 3 ? 4 : hz.spikes === 2 ? 6 : 8;
    const dmg = Math.max(1, Math.floor(mon.maxHp / div));
    dealDamageWithSurvival(battle, sideName, dmg, events, {
      ignoreSash: true,
      text: `${withJosa(monLabel(mon, sideName), '은', '는')} 압정뿌리기의 피해를 입었다!`,
    });
  }
  if (mon.hp > 0 && hz.toxicSpikes > 0 && isGrounded(db, battle, sideName)) {
    if (monTypes(db, battle, sideName).includes('poison')) {
      hz.toxicSpikes = 0;
      pushEvent(events, battle, { type: 'text', side: sideName, text: `${sideKo(sideName)} 발밑의 독압정이 사라졌다!` });
    } else if (!(side.screens?.safeguard > 0)) { // no one is attacking here, so Infiltrator has no say
      applyStatus(db, battle, sideName, hz.toxicSpikes >= 2 ? 'tox' : 'psn', events, '독압정');
    }
  }
  if (mon.hp > 0 && hz.stickyWeb && isGrounded(db, battle, sideName)) {
    pushEvent(events, battle, { type: 'text', side: sideName, text: `${withJosa(monLabel(mon, sideName), '은', '는')} 끈적끈적네트에 걸렸다!` });
    applyStatStage(battle, sideName, 'spe', -1, events, true);
  }
}

/** Puts `idx` in for `sideName` (switch event, abilities, hazards). Caller writes the lead-in line. */
// Keep suppression on the battle copy only. The gas can disappear on a switch or a knockout.
function syncNeutralizingGas(db, battle, events) {
  for (const sn of ['player', 'enemy']) {
    const mon = getActive(battle, sn);
    const foe = getActive(battle, oppSideName(sn));
    if (!mon || mon.hp <= 0) continue;
    if (foe?.ability === 'neutralizing-gas' && foe.hp > 0) {
      if (!mon.ability || ['neutralizing-gas', 'multitype'].includes(mon.ability)) continue;
      mon.suppressedAbility = mon.ability;
      mon.ability = null;
      pushEvent(events, battle, { type: 'text', side: sn, text: '화학변화가스로 특성이 억제됐다!' });
    } else if (mon.suppressedAbility) {
      mon.ability = mon.suppressedAbility;
      delete mon.suppressedAbility;
      applySwitchInAbility(db, battle, sn, events);
    }
  }
  // Every way an ability can be lost leads here.
  for (const sn of ['player', 'enemy']) {
    const mon = getActive(battle, sn);
    if (mon?.illusion && (mon.hp <= 0 || mon.ability !== 'illusion')) breakIllusion(battle, sn, events);
    if (mon?.preForm) syncZenMode(db, battle, sn, events, true);
  }
}

function restoreTemporaryChanges(mon) {
  if (!mon) return;
  shedBattleForm(mon);
  delete mon.illusion;
  if (mon.suppressedAbility) {
    mon.ability = mon.suppressedAbility;
    delete mon.suppressedAbility;
  }
  if (mon.originalMoveAbility !== undefined) {
    mon.ability = mon.originalMoveAbility;
    delete mon.originalMoveAbility;
  }
  for (const [i, slot] of mon.moves.entries()) {
    if (slot.mimicOriginal) mon.moves[i] = slot.mimicOriginal;
  }
  if (mon.preTransform) {
    Object.assign(mon, mon.preTransform);
    delete mon.preTransform;
  }
  delete mon.looksKey;
  delete mon.looksShiny;
  delete mon.looksLook;
  delete mon.types;
  delete mon.embargo;
}

function clearAilment(mon, sideName, battle, events) {
  if (!mon.status) return;
  mon.status = null;
  mon.sleepTurns = mon.toxCounter = 0;
  pushEvent(events, battle, { type: 'status', side: sideName, value: null,
    text: `${monLabel(mon, sideName)}의 상태 이상이 나았다!` });
}

function resolveHealingWish(side, sideName, mon, battle, events) {
  if (!side.healingWish || mon.hp <= 0) return;
  const dance = side.healingWish === 'lunar-dance';
  if (mon.hp === mon.maxHp && !mon.status && !(dance && mon.moves.some(m => m.pp < m.maxPp))) return;
  side.healingWish = null;
  clearAilment(mon, sideName, battle, events);
  const amount = mon.maxHp - mon.hp;
  mon.hp = mon.maxHp;
  if (dance) for (const slot of mon.moves) slot.pp = slot.maxPp;
  pushEvent(events, battle, { type: 'heal', side: sideName, value: amount, hp: mon.hp, maxHp: mon.maxHp,
    text: dance ? '초승달춤으로 체력과 PP가 모두 회복됐다!' : '치유소원으로 체력이 모두 회복됐다!' });
}

/** What Baton Pass hands on besides the stat changes. */
const PASSED = ['substituteHp', 'confusion', 'focusEnergy', 'leechSeed', 'aquaRing', 'ingrain', 'magnetRise', 'telekinesis', 'curse', 'perish', 'cantEscape', 'lockOn', 'healBlock', 'powerTrick'];
/** Embargo and Gastro Acid are kept on the Pokémon itself: `noItem` = turns left, `noAbility`. */
const passOn = (side) => {
  const mon = side.team[side.activeIdx];
  return {
    stages: { ...side.stages },
    volatile: Object.fromEntries(PASSED.filter((k) => side.volatile[k]).map((k) => [k, side.volatile[k]])),
    ...(mon.embargo > 0 ? { noItem: mon.embargo } : {}),
    ...(mon.originalMoveAbility && !mon.ability && !mon.suppressedAbility ? { noAbility: true } : {}),
  };
};

function switchInMon(db, battle, sideName, idx, events, text, { ability = true, pass = null } = {}) {
  const side = getSide(battle, sideName);
  const outgoing = getActive(battle, sideName);
  if (outgoing) {
    delete outgoing.unburden;
    outgoing.toxCounter = 0; // bad poison starts over
  }
  // What the one leaving held in place is free again. (Baton Pass hands on what binds the receiver, not this.)
  Object.assign(getSide(battle, oppSideName(sideName)).volatile, { bound: 0, boundKo: null, cantEscape: false, lockOn: 0 });
  if (outgoing?.hp > 0 && outgoing.ability === 'natural-cure') {
    outgoing.status = null;
    outgoing.sleepTurns = 0;
  }
  if (outgoing?.hp > 0 && outgoing.ability === 'regenerator') outgoing.hp = Math.min(outgoing.maxHp, outgoing.hp + Math.floor(outgoing.maxHp / 3));
  const mon = side.team[idx];
  for (const key of ['raised', 'lowered']) delete turnState(battle)[key]?.[sideName];
  restoreTemporaryChanges(getActive(battle, sideName));
  side.activeIdx = idx;
  side.stages = { ...createEmptyStages(), ...pass?.stages };
  side.volatile = { ...createEmptyVolatile(), ...pass?.volatile, enteredTurn: battle.turn };
  if (pass?.noItem) mon.embargo = pass.noItem;
  if (pass?.noAbility && mon.ability && mon.ability !== 'multitype') {
    mon.originalMoveAbility = mon.ability;
    mon.ability = null;
  }
  putOnIllusion(db, battle, sideName, idx);
  if (sideName === 'player') addParticipant(battle, mon.uid);
  pushEvent(events, battle, { type: 'switch', side: sideName, value: idx, hp: mon.hp, maxHp: mon.maxHp, ...(mon.megaKey ? { form: mon.megaKey } : {}), text });
  if (pass) pushEvent(events, battle, { type: 'text', side: sideName, text: '능력 변화가 그대로 이어졌다!' });
  syncNeutralizingGas(db, battle, events);
  dropStrongWeather(battle, events); // of the one that left, or that the gas has reached
  resolveHealingWish(side, sideName, mon, battle, events);
  applyEntryHazards(db, battle, sideName, events);
  if (ability) {
    showForm(db, battle, sideName, primalOnEntry(db, battle, sideName), events);
    applySwitchInAbility(db, battle, sideName, events);
  }
  sayBalloon(battle, sideName, events);
  syncForecast(db, battle, events);
}

/** Air Balloon: everyone is told that it floats. */
function sayBalloon(battle, sideName, events) {
  const mon = getActive(battle, sideName);
  if (!(mon?.hp > 0) || activeItem(mon) !== 'air-balloon' || battle.gravityTurns > 0) return;
  pushEvent(events, battle, { type: 'text', side: sideName, text: `${withJosa(monLabel(mon, sideName), '은', '는')} 풍선 때문에 떠 있다!` });
}

/** Roar / Whirlwind / Dragon Tail: wild battles end, trainer sides get a random healthy bench Pokémon. */
function dragOut(db, battle, sideName, events) {
  const side = getSide(battle, sideName);
  const mon = getActive(battle, sideName);
  if (battle.kind === 'wild' || battle.kind === 'wildBoss') {
    // A wild Pokémon above the user's level stands its ground.
    if (battle.kind === 'wildBoss' || mon.level > getActive(battle, oppSideName(sideName)).level) return false;
    battle.outcome = 'ran';
    pushEvent(events, battle, {
      type: 'ran',
      text: sideName === 'enemy' ? `${withJosa(monLabel(mon, sideName), '은', '는')} 멀리 날아가 버렸다!` : `${withJosa(shownName(mon), '은', '는')} 멀리 날아가 버렸다! 배틀이 끝났다.`,
    });
    return true;
  }
  const bench = side.team.map((m, i) => i).filter((i) => i !== side.activeIdx && canBattle(side.team[i]));
  if (!bench.length) return false;
  const idx = bench[Math.floor(Math.random() * bench.length)];
  const next = side.team[idx];
  putOnIllusion(db, battle, sideName, idx);
  switchInMon(db, battle, sideName, idx, events, `${withJosa(monLabel(next, sideName), '이', '가')} 끌려 나왔다!`);
  return true;
}

/** What a side's walls and winds say when they run out. */
const SCREEN_OFF_KO = {
  reflect: (who) => `${who}의 리플렉터가 사라졌다!`,
  lightScreen: (who) => `${who}의 빛의장막이 사라졌다!`,
  auroraVeil: (who) => `${who}의 오로라베일이 사라졌다!`,
  mist: (who) => `${who}의 능력을 지켜 주던 힘이 사라졌다!`, // Mist and Guard Spec. share it
  tailwind: (who) => `${who}에게 불던 순풍이 멎었다!`,
  safeguard: (who) => `${withJosa(who, '을', '를')} 감싸던 신비의 베일이 사라졌다!`,
  luckyChant: (who) => `${who}의 주술의 효과가 사라졌다!`,
};

/**
 * Status-category moves with their own rule (Taunt, Encore, Disable, Yawn, Curse, hazards, Haze, Roar …).
 * Returns true when the move was fully handled here.
 */
/** What a foe's Pressure does not reach. */
const OWN_SIDE_TARGETS = new Set(['self', 'allySide', 'allyTeam', 'allies', 'adjacentAlly', 'adjacentAllyOrSelf']);
const ROOM_EFFECTS = { trickRoomTurns: '트릭룸', wonderRoomTurns: '원더룸', gravityTurns: '중력', waterSportTurns: '물놀이', mudSportTurns: '흙놀이', magicRoomTurns: '매직룸' };
const TERRAIN_NAMES = { electric: '일렉트릭필드', grassy: '그래스필드', misty: '미스트필드', psychic: '사이코필드' };

const opposites = (a, b) => Boolean(a.gender && b.gender) && a.gender !== b.gender && ![a.gender, b.gender].includes('genderless');

/** Everyone of both teams carries the mark, so a newcomer's item is off as well. */
function syncMagicRoom(battle) {
  for (const mon of [...battle.playerSide.team, ...battle.enemySide.team]) {
    if (battle.magicRoomTurns > 0) mon.magicRoom = true;
    else delete mon.magicRoom;
  }
}

function setTerrain(battle, terrain, events) {
  battle.terrain = terrain;
  battle.terrainTurns = terrain ? 5 : 0;
  pushEvent(events, battle, { type: 'terrain', terrain,
    text: terrain ? `${withJosa(TERRAIN_NAMES[terrain], '이', '가')} 펼쳐졌다!` : '필드가 원래대로 돌아왔다!' });
}

function runSpecialStatusMove(db, battle, attSideName, move, events, callOpts = {}) {
  const defSideName = oppSideName(attSideName);
  const attSide = getSide(battle, attSideName);
  const defSide = getSide(battle, defSideName);
  const attacker = getActive(battle, attSideName);
  const defender = getActive(battle, defSideName);
  const ts = turnState(battle);
  const announce = (text) => {
    pushEvent(events, battle, { type: 'text', side: attSideName, text });
    return true;
  };
  const fail = (text = '하지만 실패했다!') => announce(text);
  const A = withJosa(monLabel(attacker, attSideName), '은', '는');
  const Dname = monLabel(defender, defSideName);
  const D = withJosa(Dname, '은', '는');
  const flags = move.flags || [];
  // Opponent-targeted: protection by Substitute, accuracy, dev player.
  const vsFoe = () => {
    if (isDevPlayer(battle, defSideName)) return fail(`${Dname}에게는 효과가 없었다!`);
    if (subBlocks(battle, attSideName, move)) return fail();
    if (!checkAccuracy(battle, attSideName, move)) return fail('하지만 빗나갔다!');
    return false;
  };

  if (DOUBLES_ONLY_MOVES.has(move.slug)) return fail();

  switch (move.slug) {
    case 'electric-terrain':
    case 'grassy-terrain':
    case 'misty-terrain':
    case 'psychic-terrain': {
      const terrain = move.slug.split('-')[0];
      if (battle.terrain === terrain) return fail();
      setTerrain(battle, terrain, events);
      return true;
    }
    case 'trick-room':
    case 'wonder-room':
    case 'gravity': {
      const key = move.slug === 'gravity' ? 'gravityTurns' : move.slug === 'trick-room' ? 'trickRoomTurns' : 'wonderRoomTurns';
      if (key === 'gravityTurns') {
        if (battle.gravityTurns > 0) return fail();
        for (const side of [attSide, defSide]) {
          side.volatile.magnetRise = 0;
          side.volatile.telekinesis = 0;
          if (['bounce', 'fly', 'sky-drop'].includes(side.volatile.charging)) interruptMove(side);
        }
      }
      battle[key] = battle[key] > 0 ? 0 : 5;
      return announce(battle[key] ? `${move.nameKo}의 효과가 시작됐다!` : `${move.nameKo}의 효과가 사라졌다!`);
    }
    case 'power-trick':
      attSide.volatile.powerTrick = !attSide.volatile.powerTrick;
      return announce(`${A} 공격과 방어를 바꿨다!`);
    case 'magic-coat':
      (ts.coat ??= {})[attSideName] = true;
      return announce(`${A} 매직코트를 둘렀다!`);
    case 'imprison':
      if (attSide.volatile.imprison) return fail();
      attSide.volatile.imprison = true;
      return announce(`${A} 상대와 같은 기술을 봉인했다!`);
    case 'healing-wish':
    case 'lunar-dance':
      if (findNextHealthyIndex(attSide.team, attSide.activeIdx) < 0) return fail('교체할 포켓몬이 없다!');
      attSide.healingWish = move.slug;
      selfKnockOut(battle, attSideName, events);
      return true;
    case 'lunar-blessing': {
      const heal = Math.min(attacker.maxHp - attacker.hp, Math.round(attacker.maxHp / 4));
      if (!heal && !attacker.status) return fail();
      clearAilment(attacker, attSideName, battle, events);
      attacker.hp += heal;
      if (heal) pushEvent(events, battle, { type: 'heal', side: attSideName, value: heal,
        hp: attacker.hp, maxHp: attacker.maxHp, text: `${A} 체력을 회복했다!` });
      return true;
    }
    case 'take-heart':
      clearAilment(attacker, attSideName, battle, events);
      applyStatStage(battle, attSideName, 'spa', 1, events);
      applyStatStage(battle, attSideName, 'spd', 1, events);
      return true;
    case 'flower-shield': {
      const grass = [attSideName, defSideName].filter(sn => monTypes(db, battle, sn).includes('grass'));
      if (!grass.length) return fail('풀타입 포켓몬이 없다!');
      for (const sn of grass) applyStatStage(battle, sn, 'def', 1, events);
      return true;
    }
    case 'magnetic-flux':
      if (!['plus', 'minus'].includes(attacker.ability)) return fail('플러스나 마이너스 특성이 필요하다!');
      applyStatStage(battle, attSideName, 'def', 1, events);
      applyStatStage(battle, attSideName, 'spd', 1, events);
      return true;
    case 'recycle':
      if (attacker.heldItem || !attacker.consumedItem) return fail('되찾을 도구가 없다!');
      holdItem(attacker, attacker.consumedItem, attacker.consumedLent);
      delete attacker.consumedItem;
      delete attacker.unburden;
      announce(`${A} 사용한 도구를 되찾았다!`);
      checkHpBerry(battle, attSideName, events);
      checkStatusBerry(battle, attSideName, events);
      return true;
    case 'mimic': {
      const last = getMoveData(db, defSide.volatile.lastMove);
      const i = attacker.moves.findIndex(s => s.slug === 'mimic');
      if (i < 0 || !last || last.slug === 'struggle' || last.flags?.includes('failmimic')
          || attacker.moves.some(s => s.slug === last.slug)) return fail();
      attacker.moves[i] = { slug: last.slug, pp: last.pp, maxPp: last.pp, mimicOriginal: attacker.moves[i] };
      return announce(`${A} ${withJosa(last.nameKo, '을', '를')} 흉내 냈다!`);
    }
    case 'sketch': {
      // Kept for good: the party copy takes the slot over like any other move.
      const last = getMoveData(db, defSide.volatile.lastMove);
      const i = attacker.moves.findIndex((x) => x.slug === 'sketch');
      if (i < 0 || attacker.preTransform || !last || last.slug === 'struggle' || last.flags?.includes('nosketch')
          || attacker.moves.some((x) => x.slug === last.slug)) return fail();
      attacker.moves[i] = { slug: last.slug, pp: last.pp, maxPp: last.pp };
      return announce(`${A} ${withJosa(last.nameKo, '을', '를')} 스케치했다!`);
    }
    case 'psycho-shift': {
      if (!attacker.status || defender.status) return fail();
      if (vsFoe()) return true;
      const done = applyStatus(db, battle, defSideName, attacker.status, events, null, { fromOpponent: true });
      if (done === 'blocked') return true;
      if (!done) return fail();
      clearAilment(attacker, attSideName, battle, events);
      return true;
    }
    case 'grudge':
      attSide.volatile.grudge = true;
      return announce(`${A} 상대에게 원념을 품고 있다!`);
    case 'power-split':
    case 'guard-split': {
      if (vsFoe()) return true;
      const keys = move.slug === 'power-split' ? ['atk', 'spa'] : ['def', 'spd'];
      for (const k of keys) {
        const mean = Math.floor(((attSide.volatile.split?.[k] ?? attacker.stats[k]) + (defSide.volatile.split?.[k] ?? defender.stats[k])) / 2);
        for (const side of [attSide, defSide]) side.volatile.split = { ...side.volatile.split, [k]: mean };
      }
      return announce(`${A} 서로의 ${move.slug === 'power-split' ? '공격과 특수공격을' : '방어와 특수방어를'} 똑같이 나눴다!`);
    }
    case 'memento': {
      if (vsFoe()) return true;
      for (const k of ['atk', 'spa']) applyStatStage(battle, defSideName, k, -2, events, true);
      selfKnockOut(battle, attSideName, events);
      return true;
    }
    case 'conversion-2': {
      const lastType = defSide.volatile.lastMoveType || getMoveData(db, defSide.volatile.lastMove)?.type;
      if (!lastType || attacker.ability === 'multitype') return fail();
      const current = monTypes(db, battle, attSideName);
      const choices = Object.keys(db.rules.typesKo).filter(t =>
        !current.includes(t) && getTypeEffectiveness(lastType, [t], db.rules) < 1);
      if (!choices.length) return fail();
      const type = choices[Math.floor(Math.random() * choices.length)];
      attSide.volatile.typeOverride = [type];
      return announce(`${A} ${db.rules.typesKo[type]}타입이 되었다!`);
    }
    case 'worry-seed':
    case 'simple-beam':
    case 'entrainment':
    case 'role-play': {
      if (vsFoe()) return true;
      const recipient = move.slug === 'role-play' ? attSideName : defSideName;
      const target = getActive(battle, recipient);
      const ability = move.slug === 'worry-seed' ? 'insomnia' : move.slug === 'simple-beam' ? 'simple' : recipient === attSideName ? defender.ability : attacker.ability;
      if (!ability || target.ability === ability || target.ability === 'multitype' || [target.ability, target.suppressedAbility].includes('zen-mode') || (target.ability === 'truant' && move.slug !== 'role-play') ||
          UNCOPYABLE.has(ability)) return fail();
      if (target.originalMoveAbility === undefined) target.originalMoveAbility = target.suppressedAbility || target.ability || null;
      delete target.suppressedAbility;
      target.ability = ability;
      announce(`${monLabel(target, recipient)}의 특성이 ${withJosa(db.abilities?.[ability]?.nameKo || ability, '으로', '로')} 바뀌었다!`);
      if (target.status && isStatusImmune(db, { ...target, status: null }, target.status, monTypes(db, battle, recipient))) {
        clearAilment(target, recipient, battle, events);
      }
      syncNeutralizingGas(db, battle, events);
      dropStrongWeather(battle, events);
      applySwitchInAbility(db, battle, recipient, events);
      return true;
    }
    case 'skill-swap': {
      if (vsFoe()) return true;
      const [mine, theirs] = [attacker.ability, defender.ability];
      if (!mine || !theirs || [mine, theirs].some((ab) => ['multitype', 'neutralizing-gas', 'wonder-guard', 'imposter', 'zen-mode', 'illusion'].includes(ab))) return fail();
      for (const [mon, ability] of [[attacker, theirs], [defender, mine]]) {
        if (mon.originalMoveAbility === undefined) mon.originalMoveAbility = mon.suppressedAbility || mon.ability || null;
        delete mon.suppressedAbility;
        mon.ability = ability;
      }
      announce(`${A} 상대와 특성을 맞바꿨다!`);
      for (const [mon, sn] of [[attacker, attSideName], [defender, defSideName]]) {
        if (mon.status && isStatusImmune(db, { ...mon, status: null }, mon.status, monTypes(db, battle, sn))) clearAilment(mon, sn, battle, events);
        applySwitchInAbility(db, battle, sn, events);
      }
      return true;
    }
    case 'transform':
      return transformInto(db, battle, attSideName, events) || fail();
    case 'gastro-acid':
      if (vsFoe()) return true;
      if (!(defender.ability || defender.suppressedAbility) || defender.ability === 'multitype' || [defender.ability, defender.suppressedAbility].includes('zen-mode')) return fail();
      if (defender.originalMoveAbility === undefined) defender.originalMoveAbility = defender.suppressedAbility || defender.ability;
      delete defender.suppressedAbility;
      defender.ability = null;
      announce(`${monLabel(defender, defSideName)}의 특성이 효과를 잃었다!`);
      syncNeutralizingGas(db, battle, events);
      dropStrongWeather(battle, events);
      return true;
    case 'laser-focus':
      attSide.volatile.laserFocus = 2; // this turn and the next
      return announce(`${A} 정신을 집중했다!`);
    case 'toxic-thread': {
      if (vsFoe()) return true;
      // Both halves count on their own: a Steel type is still slowed down, a slowed one still poisoned.
      if (!defender.status) applyStatus(db, battle, defSideName, 'psn', events, null, { fromOpponent: true });
      applyStatStage(battle, defSideName, 'spe', -1, events, true);
      return true;
    }
    case 'splash':
      return fail('하지만 아무 일도 일어나지 않았다!');
    case 'teleport':
    case 'celebrate':
    case 'hold-hands':
      if (move.slug === 'teleport' && battle.kind === 'wild' && battle.canRun !== false) {
        battle.outcome = 'ran';
        pushEvent(events, battle, { type: 'ran', text: attSideName === 'enemy' ? `${A} 순간이동으로 사라졌다!` : '순간이동으로 무사히 도망쳤다!' });
        return true;
      }
      if (move.slug === 'teleport' && goBack(db, battle, attSideName, events)) return true;
      return fail(move.slug === 'teleport' ? '하지만 실패했다!' : '축하합니다!');
    case 'taunt': {
      if (vsFoe()) return true;
      if (defSide.volatile.taunt > 0 || defender.ability === 'oblivious') return fail();
      // Gen 9: 3 turns; when the target already moved this turn, the count starts next turn.
      defSide.volatile.taunt = ts.moved[defSideName] ? 4 : 3;
      pushEvent(events, battle, { type: 'text', side: defSideName, text: `${D} 도발에 넘어가 버렸다!` });
      return true;
    }
    case 'encore': {
      if (vsFoe()) return true;
      const last = defSide.volatile.lastMove;
      if (!last || last === 'struggle' || last === 'encore' || defSide.volatile.encore > 0 || !(defender.moves || []).some((m) => m.slug === last && m.pp > 0)) return fail();
      defSide.volatile.encore = ts.moved[defSideName] ? 4 : 3;
      defSide.volatile.encoreMove = last;
      pushEvent(events, battle, { type: 'text', side: defSideName, text: `${D} 앙코르를 받았다!` });
      return true;
    }
    case 'disable': {
      if (vsFoe()) return true;
      const last = defSide.volatile.lastMove;
      if (!last || last === 'struggle' || defSide.volatile.disable > 0) return fail();
      defSide.volatile.disable = ts.moved[defSideName] ? 5 : 4;
      defSide.volatile.disableMove = last;
      pushEvent(events, battle, { type: 'text', side: defSideName, text: `${Dname}의 ${withJosa(getMoveData(db, last)?.nameKo || last, '을', '를')} 사슬묶기로 봉했다!` });
      return true;
    }
    case 'torment': {
      if (vsFoe()) return true;
      if (defSide.volatile.torment) return fail();
      defSide.volatile.torment = true;
      pushEvent(events, battle, { type: 'text', side: defSideName, text: `${D} 트집을 잡혔다!` });
      return true;
    }
    case 'yawn': {
      if (battle.terrain === 'electric' && isGrounded(db, battle, defSideName)) return fail();
      if (vsFoe()) return true;
      if (defSide.volatile.yawn > 0 || defender.status || isStatusImmune(db, defender, 'slp', monTypes(db, battle, defSideName)) || safeguarded(battle, defSideName)) return fail();
      defSide.volatile.yawn = 2;
      pushEvent(events, battle, { type: 'text', side: defSideName, text: `${D} 졸음이 오기 시작했다!` });
      return true;
    }
    case 'attract': {
      if (vsFoe()) return true;
      if (!opposites(attacker, defender) || defSide.volatile.attract || defender.ability === 'oblivious') return fail();
      infatuate(battle, defSideName, events);
      return true;
    }
    case 'mean-look':
    case 'block':
    case 'spider-web': {
      if (vsFoe()) return true;
      if (defSide.volatile.cantEscape) return fail();
      defSide.volatile.cantEscape = true;
      pushEvent(events, battle, { type: 'text', side: defSideName, text: `${D} 이제 도망칠 수 없다!` });
      return true;
    }
    case 'curse': {
      if (monTypes(db, battle, attSideName).includes('ghost')) {
        if (vsFoe()) return true;
        if (defSide.volatile.curse) return fail();
        const cost = Math.max(1, Math.floor(attacker.maxHp / 2));
        defSide.volatile.curse = true;
        dealDamageWithSurvival(battle, attSideName, cost, events, { directCost: true, ignoreSash: true, text: `${A} 자신의 체력을 깎아서 ${Dname}에게 저주를 걸었다!` });
        return true;
      }
      applyStatStage(battle, attSideName, 'spe', -1, events, false);
      applyStatStage(battle, attSideName, 'atk', 1, events, false);
      applyStatStage(battle, attSideName, 'def', 1, events, false);
      return true;
    }
    case 'haze': {
      battle.playerSide.stages = createEmptyStages();
      battle.enemySide.stages = createEmptyStages();
      pushEvent(events, battle, { type: 'text', text: '모든 능력 변화가 원래대로 돌아왔다!' });
      return true;
    }
    case 'roar':
    case 'whirlwind': {
      if (isDevPlayer(battle, defSideName)) return fail(`${Dname}에게는 효과가 없었다!`);
      if (defender.ability === 'suction-cups' || defSide.volatile.ingrain) return fail(`${D} 꿈쩍도 하지 않는다!`);
      if (!dragOut(db, battle, defSideName, events)) return fail();
      return true;
    }
    case 'safeguard': {
      if (attSide.screens.safeguard > 0) return fail();
      attSide.screens.safeguard = 5;
      pushEvent(events, battle, { type: 'text', side: attSideName, text: `${withJosa(sideKo(attSideName), '은', '는')} 신비의 베일에 둘러싸였다!` });
      return true;
    }
    case 'heal-bell':
    case 'aromatherapy': {
      for (const m of attSide.team) {
        if (m && m.hp > 0 && m.status) { m.status = null; m.sleepTurns = 0; m.toxCounter = 0; }
      }
      pushEvent(events, battle, { type: 'status', side: attSideName, value: null, text: `${sideKo(attSideName)} 포켓몬들의 상태 이상이 나았다!` });
      return true;
    }
    case 'water-sport':
      if (battle.waterSportTurns > 0) return fail();
      battle.waterSportTurns = 5;
      return announce('불꽃의 위력이 약해졌다!');
    case 'mud-sport':
      if (battle.mudSportTurns > 0) return fail();
      battle.mudSportTurns = 5;
      return announce('전기의 위력이 약해졌다!');
    case 'foresight':
    case 'odor-sleuth':
    case 'miracle-eye': {
      const seen = move.slug === 'miracle-eye' ? 'miracleEye' : 'foresight';
      if (defSide.volatile[seen]) return fail();
      defSide.volatile[seen] = true;
      return announce(`${A} 상대를 꿰뚫어 보았다!`);
    }
    case 'magic-room':
      battle.magicRoomTurns = battle.magicRoomTurns > 0 ? 0 : 5;
      syncMagicRoom(battle);
      return announce(battle.magicRoomTurns ? '도구의 효과가 사라지는 이상한 공간이 만들어졌다!' : '도구의 효과가 원래대로 돌아왔다!');
    case 'embargo':
      if (vsFoe()) return true;
      if (defender.embargo > 0) return fail();
      defender.embargo = 5;
      return announce(`${D} 도구를 쓸 수 없게 되었다!`);
    case 'heal-block':
      if (vsFoe()) return true;
      if (healBlocked(battle, defSideName)) return fail();
      defSide.volatile.healBlock = 5;
      return announce(`${D} 회복할 수 없게 되었다!`);
    case 'nightmare':
      if (vsFoe()) return true;
      if (defender.status !== 'slp' || defSide.volatile.nightmare) return fail();
      defSide.volatile.nightmare = true;
      return announce(`${D} 악몽을 꾸기 시작했다!`);
    case 'lucky-chant':
      if (attSide.screens.luckyChant > 0) return fail();
      attSide.screens.luckyChant = 5;
      return announce(`${withJosa(sideKo(attSideName), '은', '는')} 주술의 힘으로 급소에 맞지 않게 되었다!`);
    case 'refresh':
      if (!['brn', 'psn', 'tox', 'par'].includes(attacker.status)) return fail();
      clearAilment(attacker, attSideName, battle, events);
      return true;
    case 'snatch':
      (ts.snatch ??= {})[attSideName] = true;
      return announce(`${A} 상대의 기술을 가로챌 틈을 노리고 있다!`);
    case 'camouflage': {
      const type = TERRAIN_TYPE[battle.terrain] || 'normal';
      if (multitype(attacker) || monTypes(db, battle, attSideName).join() === type) return fail();
      attSide.volatile.typeOverride = [type];
      return announce(`${A} ${db.rules.typesKo[type]}타입이 되었다!`);
    }
    case 'speed-swap': {
      const mine = attSide.volatile.split?.spe ?? attacker.stats.spe;
      attSide.volatile.split = { ...attSide.volatile.split, spe: defSide.volatile.split?.spe ?? defender.stats.spe };
      defSide.volatile.split = { ...defSide.volatile.split, spe: mine };
      return announce(`${A} 상대와 스피드를 서로 바꿨다!`);
    }
    case 'captivate': // the drop itself is an ordinary one
      return opposites(attacker, defender) && defender.ability !== 'oblivious' ? false : fail();
    case 'magnet-rise': {
      if (attSide.volatile.magnetRise > 0 || attSide.volatile.smackDown) return fail();
      attSide.volatile.magnetRise = 5;
      pushEvent(events, battle, { type: 'text', side: attSideName, text: `${A} 전자력으로 떠올랐다!` });
      return true;
    }
    case 'telekinesis': {
      if (vsFoe()) return true;
      if (defSide.volatile.telekinesis > 0 || defSide.volatile.smackDown || defSide.volatile.ingrain || battle.gravityTurns > 0 ||
          defender.heldItem === 'iron-ball' || ['50', '51', '94-mega'].includes(String(defender.key))) return fail();
      defSide.volatile.telekinesis = 3;
      pushEvent(events, battle, { type: 'text', side: attSideName, text: `${D} 염력으로 공중에 떠올랐다!` });
      return true;
    }
    case 'destiny-bond': {
      if (attSide.volatile.lastMove === 'destiny-bond' && attSide.volatile.destinyBondPrev) return fail();
      attSide.volatile.destinyBond = true;
      pushEvent(events, battle, { type: 'text', side: attSideName, text: `${A} 상대를 길동무로 삼으려 하고 있다!` });
      return true;
    }
    case 'lock-on':
    case 'mind-reader': {
      if (vsFoe()) return true;
      attSide.volatile.lockOn = 2;
      pushEvent(events, battle, { type: 'text', side: attSideName, text: `${A} ${withJosa(Dname, '을', '를')} 노려보았다!` });
      return true;
    }
    case 'psych-up': {
      attSide.stages = { ...defSide.stages };
      pushEvent(events, battle, { type: 'text', side: attSideName, text: `${A} ${Dname}의 능력 변화를 복사했다!` });
      return true;
    }
    case 'power-swap':
    case 'guard-swap':
    case 'heart-swap': {
      if (vsFoe()) return true;
      const keys = move.slug === 'power-swap' ? ['atk', 'spa'] : move.slug === 'guard-swap' ? ['def', 'spd'] : Object.keys(createEmptyStages());
      for (const k of keys) {
        const t = attSide.stages[k];
        attSide.stages[k] = defSide.stages[k];
        defSide.stages[k] = t;
      }
      pushEvent(events, battle, { type: 'text', side: attSideName, text: `${A} 상대와 능력 변화를 바꿨다!` });
      return true;
    }
    case 'pain-split': {
      if (vsFoe()) return true;
      const avg = Math.floor((attacker.hp + defender.hp) / 2);
      attacker.hp = Math.min(attacker.maxHp, avg);
      defender.hp = Math.min(defender.maxHp, avg);
      pushEvent(events, battle, { type: 'heal', side: attSideName, value: 0, hp: attacker.hp, maxHp: attacker.maxHp, text: '서로의 체력을 나눠 가졌다!' });
      pushEvent(events, battle, { type: 'heal', side: defSideName, value: 0, hp: defender.hp, maxHp: defender.maxHp });
      return true;
    }
    case 'belly-drum': {
      const cost = Math.floor(attacker.maxHp / 2);
      if (attacker.hp <= cost || attSide.stages.atk >= 6) return fail();
      attacker.hp -= cost;
      attSide.stages.atk = 6;
      noteStatTurn(battle, attSideName, 1);
      pushEvent(events, battle, { type: 'damage', side: attSideName, value: cost, hp: attacker.hp, maxHp: attacker.maxHp, text: `${A} 체력을 깎아서 공격을 최대로 올렸다!` });
      pushEvent(events, battle, { type: 'stat', side: attSideName, value: { stat: 'atk', delta: 6, stage: 6 } });
      return true;
    }
    case 'substitute': {
      const cost = Math.floor(attacker.maxHp / 4);
      if (attSide.volatile.substituteHp > 0) return fail(`${A} 이미 대타를 세워 두었다!`);
      if (attacker.hp <= cost || cost < 1) return fail('하지만 대타를 만들기에는 체력이 부족했다!');
      attacker.hp -= cost;
      attSide.volatile.substituteHp = cost;
      Object.assign(attSide.volatile, { bound: 0, boundKo: null }); // the stand-in slips out of what squeezed it
      pushEvent(events, battle, { type: 'damage', side: attSideName, value: cost, hp: attacker.hp, maxHp: attacker.maxHp, text: `${monLabel(attacker, attSideName)}의 대타가 나타났다!` });
      return true;
    }
    case 'wish': {
      if (attSide.wish) return fail();
      attSide.wish = { turns: 2, amount: Math.max(1, Math.floor(attacker.maxHp / 2)), from: shownName(attacker) };
      pushEvent(events, battle, { type: 'text', side: attSideName, text: `${A} 희망사항을 빌었다!` });
      return true;
    }
    case 'stockpile': {
      if ((attSide.volatile.stockpile || 0) >= 3) return fail();
      attSide.volatile.stockpile = (attSide.volatile.stockpile || 0) + 1;
      pushEvent(events, battle, { type: 'text', side: attSideName, text: `${A} 힘을 비축했다! 모은 힘은 ${attSide.volatile.stockpile}개!` });
      applyStatStage(battle, attSideName, 'def', 1, events, false);
      applyStatStage(battle, attSideName, 'spd', 1, events, false);
      return true;
    }
    case 'swallow': {
      const n = attSide.volatile.stockpile || 0;
      if (!n) return fail();
      const ratio = n >= 3 ? 1 : n === 2 ? 0.5 : 0.25;
      const actual = Math.min(attacker.maxHp - attacker.hp, Math.max(1, Math.floor(attacker.maxHp * ratio)));
      attacker.hp += actual;
      attSide.stages.def = clamp(attSide.stages.def - n, -6, 6);
      attSide.stages.spd = clamp(attSide.stages.spd - n, -6, 6);
      attSide.volatile.stockpile = 0;
      pushEvent(events, battle, { type: 'heal', side: attSideName, value: actual, hp: attacker.hp, maxHp: attacker.maxHp, text: `${A} 체력을 회복했다!` });
      return true;
    }
    case 'stealth-rock':
    case 'spikes':
    case 'toxic-spikes':
    case 'sticky-web': {
      const hz = defSide.hazards;
      if (move.slug === 'stealth-rock') {
        if (hz.stealthRock) return fail();
        hz.stealthRock = true;
        pushEvent(events, battle, { type: 'text', side: defSideName, text: `${sideKo(defSideName)} 주변에 뾰족한 바위가 떠다니기 시작했다!` });
      } else if (move.slug === 'spikes') {
        if (hz.spikes >= 3) return fail();
        hz.spikes += 1;
        pushEvent(events, battle, { type: 'text', side: defSideName, text: `${sideKo(defSideName)} 발밑에 압정이 뿌려졌다!` });
      } else if (move.slug === 'toxic-spikes') {
        if (hz.toxicSpikes >= 2) return fail();
        hz.toxicSpikes += 1;
        pushEvent(events, battle, { type: 'text', side: defSideName, text: `${sideKo(defSideName)} 발밑에 독압정이 뿌려졌다!` });
      } else {
        if (hz.stickyWeb) return fail();
        hz.stickyWeb = true;
        pushEvent(events, battle, { type: 'text', side: defSideName, text: `${sideKo(defSideName)} 발밑에 끈적끈적네트가 펼쳐졌다!` });
      }
      return true;
    }
    case 'defog': {
      if (vsFoe()) return true;
      if (battle.terrain) setTerrain(battle, null, events);
      if (!(defSide.volatile.substituteHp > 0) || attacker.ability === 'infiltrator') applyStatStage(battle, defSideName, 'eva', -1, events, true);
      for (const sn of ['player', 'enemy']) {
        getSide(battle, sn).hazards = { stealthRock: false, spikes: 0, toxicSpikes: 0, stickyWeb: false };
      }
      const sc = defSide.screens;
      sc.reflect = 0; sc.lightScreen = 0; sc.auroraVeil = 0; sc.mist = 0; sc.safeguard = 0;
      pushEvent(events, battle, { type: 'text', text: '주변의 장애물과 벽이 모두 걷혔다!' });
      return true;
    }
    case 'soak':
    case 'magic-powder': {
      if (vsFoe()) return true;
      const t = move.slug === 'soak' ? 'water' : 'psychic';
      const cur = monTypes(db, battle, defSideName);
      if (cur.length === 1 && cur[0] === t) return fail();
      defSide.volatile.typeOverride = [t];
      pushEvent(events, battle, { type: 'text', side: defSideName, text: `${D} ${t === 'water' ? '물' : '에스퍼'}타입이 되었다!` });
      return true;
    }
    case 'reflect-type': {
      if (vsFoe()) return true;
      attSide.volatile.typeOverride = [...monTypes(db, battle, defSideName)];
      pushEvent(events, battle, { type: 'text', side: attSideName, text: `${A} ${withJosa(Dname, '과', '와')} 같은 타입이 되었다!` });
      return true;
    }
    case 'conversion': {
      const t = getMoveData(db, attacker.moves?.[0]?.slug)?.type;
      if (!t || monTypes(db, battle, attSideName).includes(t)) return fail();
      attSide.volatile.typeOverride = [t];
      pushEvent(events, battle, { type: 'text', side: attSideName, text: `${A} ${db.rules.typesKo[t]}타입이 되었다!` });
      return true;
    }
    case 'spite': {
      if (vsFoe()) return true;
      const slot = (defender.moves || []).find((m) => m.slug === defSide.volatile.lastMove);
      if (!slot || slot.pp <= 0) return fail();
      const cut = Math.min(4, slot.pp);
      slot.pp -= cut;
      pushEvent(events, battle, { type: 'text', side: defSideName, text: `${Dname}의 ${getMoveData(db, slot.slug)?.nameKo || slot.slug} PP가 ${cut} 줄었다!` });
      return true;
    }
    case 'acupressure': {
      const keys = ['atk', 'def', 'spa', 'spd', 'spe', 'acc', 'eva'].filter((k) => (attSide.stages[k] || 0) < 6);
      if (!keys.length) return fail();
      applyStatStage(battle, attSideName, keys[Math.floor(Math.random() * keys.length)], 2, events, false);
      return true;
    }
    case 'strength-sap': {
      if (vsFoe()) return true;
      if (defSide.stages.atk <= -6) return fail();
      const atk = Math.floor((defender.stats?.atk || 10) * stageMult(defSide.stages.atk, db.rules));
      applyStatStage(battle, defSideName, 'atk', -1, events, true);
      if (defender.ability === 'liquid-ooze') {
        dealDamageWithSurvival(battle, attSideName, Math.max(1, atk), events, { ignoreSash: true, text: `${A} 해감액을 흡수했다!` });
        return true;
      }
      const actual = Math.min(attacker.maxHp - attacker.hp, rooted(attacker, atk));
      if (actual > 0) {
        attacker.hp += actual;
        pushEvent(events, battle, { type: 'heal', side: attSideName, value: actual, hp: attacker.hp, maxHp: attacker.maxHp, text: `${A} 체력을 회복했다!` });
      }
      return true;
    }
    case 'venom-drench': {
      if (vsFoe()) return true;
      if (defender.status !== 'psn' && defender.status !== 'tox') return fail();
      for (const k of ['atk', 'spa', 'spe']) applyStatStage(battle, defSideName, k, -1, events, true);
      return true;
    }
    case 'heal-pulse': {
      if (vsFoe()) return true;
      const actual = Math.min(defender.maxHp - defender.hp, Math.max(1, Math.floor(defender.maxHp * (attacker.ability === 'mega-launcher' ? 0.75 : 0.5))));
      if (actual <= 0 || healBlocked(battle, defSideName)) return fail();
      defender.hp += actual;
      pushEvent(events, battle, { type: 'heal', side: defSideName, value: actual, hp: defender.hp, maxHp: defender.maxHp, text: `${D} 체력을 회복했다!` });
      return true;
    }
    case 'perish-song': {
      let any = false;
      for (const sn of ['player', 'enemy']) {
        const v = getSide(battle, sn).volatile;
        const m = getActive(battle, sn);
        if (!m || m.hp <= 0 || v.perish > 0 || m.ability === 'soundproof' || isDevPlayer(battle, sn)) continue;
        v.perish = 4;
        any = true;
      }
      if (!any) return fail();
      pushEvent(events, battle, { type: 'text', text: '멸망의노래를 들은 포켓몬은 3턴 후에 쓰러진다!' });
      return true;
    }
    case 'parting-shot': {
      if (vsFoe()) return true;
      const { atk, spa } = defSide.stages;
      applyStatStage(battle, defSideName, 'atk', -1, events, true);
      applyStatStage(battle, defSideName, 'spa', -1, events, true);
      if (defSide.stages.atk === atk && defSide.stages.spa === spa) return true; // no parting without a word that hurt
      if (!callOpts.reflected) goBack(db, battle, attSideName, events);
      return true;
    }
    case 'baton-pass': {
      if (!goBack(db, battle, attSideName, events, passOn(attSide))) return fail();
      return true;
    }
    case 'trick':
    case 'switcheroo': {
      if (vsFoe()) return true;
      if (multitype(attacker) || multitype(defender) || (defender.ability === 'sticky-hold' && !ignoresAbility(attacker))) return fail();
      if (keepsItem(db, attacker, attacker.heldItem) || keepsItem(db, defender, defender.heldItem)) return fail();
      if (!attacker.heldItem && !defender.heldItem) return fail();
      // A wild Pokémon keeps what the player gives away; whatever else leaves the player comes back after the battle.
      if (!isWildBattle(battle)) rememberItem(attacker, attSideName);
      rememberItem(defender, defSideName);
      const [mine, theirs] = [attacker, defender].map((m) => [m.heldItem ?? null, m.itemLent]);
      holdItem(attacker, ...theirs);
      holdItem(defender, ...mine);
      pushEvent(events, battle, { type: 'text', side: attSideName, text: `${A} 서로의 도구를 바꿔치기했다!` });
      for (const sn of [attSideName, defSideName]) wakePrimal(db, battle, sn, events);
      return true;
    }
    case 'bestow': {
      if (vsFoe()) return true;
      if (!attacker.heldItem || defender.heldItem || multitype(attacker) || multitype(defender)) return fail();
      if (keepsItem(db, attacker, attacker.heldItem)) return fail();
      if (!isWildBattle(battle)) rememberItem(attacker, attSideName);
      rememberItem(defender, defSideName);
      const [mine, lent] = [attacker.heldItem, attacker.itemLent];
      holdItem(attacker, null, undefined);
      holdItem(defender, mine, lent);
      const itemKo = db.items?.[mine]?.nameKo || mine;
      pushEvent(events, battle, { type: 'text', side: attSideName, text: `${D} ${monLabel(attacker, attSideName)}에게서 ${withJosa(itemKo, '을', '를')} 받았다!` });
      wakePrimal(db, battle, defSideName, events);
      return true;
    }
    default:
      return false;
  }
}

/** Metronome, Copycat, Sleep Talk, Mirror Move, Assist, Nature Power, Me First: the move they call, or null. */
function pickCalledMove(db, battle, attSideName, move) {
  const attacker = getActive(battle, attSideName);
  if (move.slug === 'metronome') {
    const pool = Object.values(db.moves || {}).filter((m) => (m.flags || []).includes('metronome') && m.slug !== 'metronome');
    return pool.length ? pool[Math.floor(Math.random() * pool.length)].slug : null;
  }
  const foe = getSide(battle, oppSideName(attSideName));
  if (move.slug === 'nature-power') return NATURE_POWER[battle.terrain] || 'tri-attack';
  if (move.slug === 'mirror-move') return getMoveData(db, foe.volatile.lastMove)?.flags?.includes('mirror') ? foe.volatile.lastMove : null;
  if (move.slug === 'assist') {
    const pool = getSide(battle, attSideName).team.filter((m) => m !== attacker && !m.isEgg).flatMap((m) => m.moves || [])
      .map((m) => getMoveData(db, m.slug)).filter((m) => m && !CALLING.has(m.slug) && !(m.flags || []).includes('noassist'));
    return pool.length ? pool[Math.floor(Math.random() * pool.length)].slug : null;
  }
  if (move.slug === 'me-first') {
    const { moved, choice } = turnState(battle);
    const theirs = getMoveData(db, choice?.[oppSideName(attSideName)]);
    return !moved[oppSideName(attSideName)] && theirs && theirs.category !== 'status' && !(theirs.flags || []).includes('failmefirst') ? theirs.slug : null;
  }
  if (move.slug === 'copycat') {
    const last = battle.lastMoveUsed;
    const copied = last && getMoveData(db, last);
    return copied && !(copied.flags || []).includes('failcopycat') ? last : null;
  }
  if (move.slug === 'sleep-talk') {
    const pool = (attacker.moves || [])
      .map((m) => getMoveData(db, m.slug))
      .filter((m) => m && m.slug !== 'sleep-talk' && !(m.flags || []).includes('charge') && !(m.flags || []).includes('nosleeptalk'));
    return pool.length ? pool[Math.floor(Math.random() * pool.length)].slug : null;
  }
  return null;
}

function executeMove(db, battle, attSideName, moveSlug, moveSlot, events, callOpts = {}) {
  const from = events.length;
  const side = getSide(battle, attSideName);
  const user = getActive(battle, attSideName);
  const { recharge, hitsMade } = side.volatile;
  const rampage = !callOpts.called && RAMPAGES.has(side.volatile.lockedMove) ? side.volatile.lockedTurns : 0;
  runMove(db, battle, attSideName, moveSlug, moveSlot, events, callOpts);
  syncSkyDrop(battle, events);
  if (rampage && getActive(battle, attSideName) === user) endRampage(db, battle, attSideName, rampage, side.volatile.hitsMade === hitsMade, events);
  if (!callOpts.called) {
    const seen = events.slice(from);
    side.volatile.lastFailed = keptStill(seen, recharge) || (!recharge && seen.some((e) => e.type !== 'switch' && MOVE_FAILED.test(e.text || '')));
  }
  // Costs that come whether or not the move worked, once it was really used.
  if (!(user?.hp > 0) || getActive(battle, attSideName) !== user || !events.slice(from).some((e) => e.type === 'move' && e.side === attSideName && e.value === moveSlug)) return;
  const half = user.maxHp / 2;
  const U = withJosa(monLabel(user, attSideName), '은', '는');
  if (CRASH_MOVES.has(moveSlug) && side.volatile.hitsMade === hitsMade) {
    dealDamageWithSurvival(battle, attSideName, Math.max(1, Math.floor(half)), events, { ignoreSash: true, text: `${U} 기세가 남아 땅에 부딪쳤다!` });
  } else if (moveSlug === 'steel-beam') {
    dealDamageWithSurvival(battle, attSideName, Math.ceil(half), events, { ignoreSash: true, text: `${U} 기술의 반동으로 체력을 잃었다!` });
  }
}

/**
 * A rampage of `left` more turns has had one of them. On its last turn the user is worn out and confused, whatever came of the move;
 * a turn before that in which nothing was hit breaks it off without a price. Falling asleep calms the user.
 */
function endRampage(db, battle, sideName, left, missed, events) {
  const mon = getActive(battle, sideName);
  const v = getSide(battle, sideName).volatile;
  if (left > 1 && !missed) return;
  v.lockedMove = null;
  v.lockedTurns = 0;
  if (left > 1 || !(mon?.hp > 0) || mon.status === 'slp' || v.confusion > 0 || mon.ability === 'own-tempo' || fieldPrevents(db, battle, sideName, 'confusion')) return;
  v.confusion = 2 + Math.floor(Math.random() * 4);
  pushEvent(events, battle, { type: 'status', side: sideName, value: 'confusion', text: `${withJosa(monLabel(mon, sideName), '은', '는')} 지쳐서 혼란에 빠졌다!` });
}

function runMove(db, battle, attSideName, moveSlug, moveSlot, events, callOpts) {
  const defSideName = oppSideName(attSideName);
  const attSide = getSide(battle, attSideName);
  const defSide = getSide(battle, defSideName);
  const attacker = getActive(battle, attSideName);
  const defender = getActive(battle, defSideName);
  if (!attacker || attacker.hp <= 0 || !defender || defender.hp <= 0) return;
  const ts = turnState(battle);
  const called = callOpts.called === true;
  if (!called) {
    ts.moved[attSideName] = true;
    attSide.volatile.movedCount = (attSide.volatile.movedCount || 0) + 1;
  }

  // Developer mode: any player move (attack, status, type-immune) always lands and KOs in one hit. No PP cost.
  if (isDevPlayer(battle, attSideName)) {
    const devMove = getMoveData(db, moveSlug) || STRUGGLE_MOVE;
    if (moveSlot) moveSlot.pp = moveSlot.maxPp;
    pushEvent(events, battle, {
      type: 'move',
      side: attSideName,
      moveNameKo: devMove.nameKo,
      value: devMove.slug,
      text: `${monLabel(attacker, attSideName)}의 ${devMove.nameKo}!`,
    });
    const dealt = defender.hp;
    defender.hp = 0;
    pushEvent(events, battle, {
      type: 'damage',
      side: defSideName,
      value: dealt,
      hp: 0,
      maxHp: defender.maxHp,
      effectiveness: 1,
      crit: false,
      moveNameKo: devMove.nameKo,
      text: '',
    });
    return;
  }

  const A = withJosa(monLabel(attacker, attSideName), '은', '는');

  if (!called) {
    // Recharge turn after Hyper Beam & co.
    if (attSide.volatile.recharge) {
      attSide.volatile.recharge = false;
      pushEvent(events, battle, { type: 'text', side: attSideName, text: `${A} 공격의 반동으로 움직일 수 없다!` });
      return;
    }
    if (attSide.volatile.lifted) {
      pushEvent(events, battle, { type: 'text', side: attSideName, text: `${A} 하늘에 붙잡혀 움직일 수 없다!` });
      return;
    }
    attSide.volatile.destinyBondPrev = attSide.volatile.destinyBond;
    attSide.volatile.destinyBond = false;
    attSide.volatile.grudge = false;

    // Flinch check
    if (attSide.volatile.flinch) {
      attSide.volatile.flinch = false;
      if (attacker.ability === 'steadfast') applyStatStage(battle, attSideName, 'spe', 1, events);
      interruptMove(attSide);
      pushEvent(events, battle, { type: 'text', side: attSideName, text: `${A} 풀이 죽어 움직일 수 없다!` });
      return;
    }

    // Sleep check (Sleep Talk / Snore still work while asleep)
    if (attacker.status === 'slp') {
      attacker.sleepTurns = (attacker.sleepTurns ?? 1) - (attacker.ability === 'early-bird' ? 2 : 1);
      if (attacker.sleepTurns <= 0) {
        attacker.status = null;
        attacker.sleepTurns = 0;
        pushEvent(events, battle, { type: 'status', side: attSideName, value: null, text: `${A} 잠에서 깨어났다!` });
      } else if (moveSlug === 'sleep-talk' || moveSlug === 'snore') {
        pushEvent(events, battle, { type: 'text', side: attSideName, text: `${A} 쿨쿨 자고 있다!` });
      } else {
        interruptMove(attSide);
        pushEvent(events, battle, { type: 'text', side: attSideName, text: `${A} 쿨쿨 자고 있다!` });
        return;
      }
    }

    // Freeze check (20% thaw per turn, or a move that thaws its user)
    if (attacker.status === 'frz') {
      const mvCheck = getMoveData(db, moveSlug);
      if (Math.random() < 0.2 || mvCheck?.flags?.includes('defrost')) {
        attacker.status = null;
        pushEvent(events, battle, { type: 'status', side: attSideName, value: null, text: `${monLabel(attacker, attSideName)}의 얼음이 녹았다!` });
      } else {
        interruptMove(attSide);
        pushEvent(events, battle, { type: 'text', side: attSideName, text: `${A} 얼어붙어 움직일 수 없다!` });
        return;
      }
    }

    // Truant: every other turn is spent loafing (the turn after a move, whatever happens in it).
    if (attacker.ability === 'truant') {
      if (attSide.volatile.truantTurn && attSide.volatile.truantTurn === battle.turn - 1) {
        interruptMove(attSide);
        pushEvent(events, battle, { type: 'text', side: attSideName, text: `${A} 게으름을 피우고 있다!` });
        return;
      }
      attSide.volatile.truantTurn = battle.turn;
    }

    // Taunt / Disable / Torment: the chosen move cannot be used now (e.g. taunted earlier this turn).
    const blocked = moveBlockReason(db, battle, attSideName, moveSlug);
    if (blocked && moveSlug !== 'struggle') {
      interruptMove(attSide);
      pushEvent(events, battle, { type: 'text', side: attSideName, text: `${A} ${blocked}` });
      return;
    }

    // Confusion check
    if (attSide.volatile.confusion > 0) {
      attSide.volatile.confusion -= 1;
      if (attSide.volatile.confusion === 0) {
        pushEvent(events, battle, { type: 'text', side: attSideName, text: `${monLabel(attacker, attSideName)}의 혼란이 풀렸다!` });
      } else {
        pushEvent(events, battle, { type: 'text', side: attSideName, text: `${A} 혼란에 빠져 있다!` });
        if (Math.random() < 0.33) {
          interruptMove(attSide);
          pushEvent(events, battle, { type: 'text', side: attSideName, text: `${A} 영문도 모르고 자신을 공격했다!` });
          const selfDmg = Math.max(
            1,
            Math.floor(Math.floor((Math.floor((2 * attacker.level) / 5 + 2) * 40 * Math.floor(battleStat(battle, attSide, attacker, 'atk') * stageMult(attSide.stages.atk, db.rules))) / Math.max(1, Math.floor(battleStat(battle, attSide, attacker, 'def') * stageMult(attSide.stages.def, db.rules)))) / 50) + 2
          );
          dealDamageWithSurvival(battle, attSideName, selfDmg, events, { directCost: true, ignoreSash: true, text: '' });
          return;
        }
      }
    }

    // Infatuation (50% immobilised while the source is on the field)
    if (attSide.volatile.attract) {
      const src = getActive(battle, defSideName);
      if (attSide.volatile.attract !== true && src?.uid !== attSide.volatile.attract) {
        attSide.volatile.attract = false;
      } else if (Math.random() < 0.5) {
        interruptMove(attSide);
        pushEvent(events, battle, { type: 'text', side: attSideName, text: `${A} 헤롱헤롱해서 기술을 쓸 수 없었다!` });
        return;
      }
    }

    // Paralysis check (25% full para)
    if (attacker.status === 'par' && Math.random() < 0.25) {
      interruptMove(attSide);
      pushEvent(events, battle, { type: 'text', side: attSideName, text: `${A} 몸이 저려서 움직일 수 없다!` });
      return;
    }

    if (moveSlug === 'focus-punch' && ts.hitBy[attSideName]) {
      pushEvent(events, battle, { type: 'text', side: attSideName, text: `${A} 집중이 흐트러져 움직일 수 없었다!` });
      return;
    }
  }

  let move = getMoveData(db, moveSlug) || STRUGGLE_MOVE;
  if (callOpts.boost && move.power) move = { ...move, power: Math.floor(move.power * callOpts.boost) };
  const flags = move.flags || [];
  const continuing =
    attSide.volatile.charging === move.slug ||
    (move.slug === 'bide' && Boolean(attSide.volatile.bide)) ||
    (attSide.volatile.lockedMove === move.slug && attSide.volatile.lockedTurns > 0);
  const ppCost = defender.ability === 'pressure' && (!OWN_SIDE_TARGETS.has(move.target) || flags.includes('mustpressure')) ? 2 : 1;
  if (moveSlot && moveSlug !== 'struggle' && !called && !continuing) {
    moveSlot.pp = Math.max(0, moveSlot.pp - ppCost);
    if (moveSlot.pp === 0 && edibleItem(battle, attSideName) === 'leppa-berry') {
      moveSlot.pp = Math.min(moveSlot.maxPp, 10);
      consumeHeldItem(attacker, battle);
      pushEvent(events, battle, { type: 'text', side: attSideName, text: `${A} 과사열매로 ${move.nameKo}의 PP를 10 회복했다!` });
    }
  }

  // Choice lock
  if (CHOICE_ITEMS.includes(activeItem(attacker)) && !attSide.volatile.choiceLock && !called && move.slug !== 'struggle') {
    attSide.volatile.choiceLock = move.slug;
  }
  if (!called) {
    // Moves that grow while they are repeated.
    const again = attSide.volatile.lastMove === move.slug && !attSide.volatile.lastFailed;
    attSide.volatile.furyCutter = move.slug === 'fury-cutter' && again ? (attSide.volatile.furyCutter || 0) + 1 : 0;
    attSide.volatile.echo = move.slug === 'echoed-voice' && again ? (attSide.volatile.echo || 0) + 1 : 0;
    attSide.volatile.sameMove = again ? (attSide.volatile.sameMove || 0) + 1 : 0;
    attSide.volatile.rage = false;
    attSide.volatile.lastMove = move.slug;
    attSide.volatile.usedMoves = [...new Set([...(attSide.volatile.usedMoves || []), move.slug])];
    attSide.volatile.lastMoveType = resolveMoveType(battle, move, db, attSideName);
  }

  // The harsh sun and the heavy rain leave nothing of it, also when it would only be charging now.
  const stopped = weatherStops(battle, move, resolveMoveType(battle, move, db, attSideName));
  if (stopped) {
    interruptMove(attSide);
    pushEvent(events, battle, { type: 'move', side: attSideName, moveNameKo: move.nameKo, value: move.slug, text: `${monLabel(attacker, attSideName)}의 ${move.nameKo}!` });
    if (!called) battle.lastMoveUsed = move.slug;
    attSide.volatile.protectStreak = 0;
    pushEvent(events, battle, { type: 'text', side: attSideName, text: stopped });
    return;
  }

  // Sky Drop: the first turn carries the foe up, the second lets it fall. Up there neither can do anything else.
  if (move.slug === 'sky-drop' && attSide.volatile.charging !== move.slug) {
    const foe = monLabel(defender, defSideName);
    const say = (side, text) => pushEvent(events, battle, { type: 'text', side, text });
    const guarded = defSide.volatile.protect || guardStops(db, battle, attSideName, move, defSide.volatile.guard);
    const fails = isDevPlayer(battle, defSideName) || weightOf(db, defender, attacker) >= SKY_DROP_KG || defSide.volatile.substituteHp > 0 || defSide.volatile.semiInvuln;
    if (guarded || fails) {
      pushEvent(events, battle, { type: 'move', side: attSideName, moveNameKo: move.nameKo, value: move.slug, text: `${monLabel(attacker, attSideName)}의 ${move.nameKo}!` });
      if (guarded) say(defSideName, `${withJosa(foe, '은', '는')} 공격을 막아냈다!`);
      else say(attSideName, '하지만 실패했다!');
      return;
    }
    interruptMove(defSide);
    defSide.volatile.lifted = true;
    defSide.volatile.semiInvuln = SEMI_INVULN[move.slug];
    attSide.volatile.charging = move.slug;
    attSide.volatile.semiInvuln = SEMI_INVULN[move.slug];
    pushEvent(events, battle, {
      type: 'move', side: attSideName, moveNameKo: move.nameKo, value: move.slug, charge: true, away: attSide.volatile.semiInvuln,
      text: `${A} ${withJosa(foe, '을', '를')} 상공으로 데려갔다!`,
    });
    return;
  }

  // Two-turn moves: charge now (Solar Beam skips the charge in sun).
  if (flags.includes('charge') && attSide.volatile.charging !== move.slug) {
    const sunSkip = (move.slug === 'solar-beam' || move.slug === 'solar-blade') && effectiveWeather(battle) === 'sun';
    if (!sunSkip && !(activeItem(attacker) === 'power-herb')) {
      attSide.volatile.charging = move.slug;
      attSide.volatile.semiInvuln = SEMI_INVULN[move.slug] || null;
      pushEvent(events, battle, {
        type: 'move',
        side: attSideName,
        moveNameKo: move.nameKo,
        value: move.slug,
        charge: true,
        away: attSide.volatile.semiInvuln,
        text: `${A} ${CHARGE_TEXT[move.slug] || '힘을 모으고 있다!'}`,
      });
      if (move.slug === 'skull-bash') applyStatStage(battle, attSideName, 'def', 1, events, false);
      if (move.slug === 'meteor-beam') applyStatStage(battle, attSideName, 'spa', 1, events, false);
      return;
    }
    if (activeItem(attacker) === 'power-herb' && !sunSkip) {
      if (move.slug === 'skull-bash') applyStatStage(battle, attSideName, 'def', 1, events, false);
      if (move.slug === 'meteor-beam') applyStatStage(battle, attSideName, 'spa', 1, events, false);
      consumeHeldItem(attacker, battle);
      pushEvent(events, battle, { type: 'text', side: attSideName, text: `${A} 파워풀허브로 바로 공격했다!` });
    }
  }
  if (!callOpts.reflected) {
    attSide.volatile.charging = null;
    attSide.volatile.semiInvuln = null;
  }
  if (move.slug === 'sky-drop' && defSide.volatile.lifted) {
    delete defSide.volatile.lifted;
    defSide.volatile.semiInvuln = null;
  }

  // Bide: this turn and the next are spent holding out, the third gives back twice the damage taken.
  const held = move.slug === 'bide' ? attSide.volatile.bide : null;
  if (held?.turns > 1) {
    held.turns -= 1;
    pushEvent(events, battle, { type: 'move', side: attSideName, moveNameKo: move.nameKo, value: move.slug, charge: true, text: `${A} 꾹 참고 있다!` });
    return;
  }
  if (held) {
    attSide.volatile.bide = null;
    move = { ...move, target: 'normal', release: held.damage * 2 };
  }

  pushEvent(events, battle, {
    type: 'move',
    side: attSideName,
    moveNameKo: move.nameKo,
    value: move.slug,
    text: held ? `${monLabel(attacker, attSideName)}의 참기가 풀렸다!` : `${monLabel(attacker, attSideName)}의 ${move.nameKo}!`,
  });
  if (!called && !CALLING.has(move.slug)) battle.lastMoveUsed = move.slug;
  if (battle.turnState?.fusion && battle.turnState.fusion !== FUSIONS[move.slug]) delete battle.turnState.fusion;

  // Protean: once each time it comes in, the user takes the type of the move it is about to use.
  if (attacker.ability === 'protean' && !attSide.volatile.protean && !callOpts.reflected && move.slug !== 'struggle' && !CALLING.has(move.slug) && !FUTURE_MOVES.has(move.slug) && !noOccasion(db, battle, attSideName, move)) {
    const type = resolveMoveType(battle, move, db, attSideName);
    if (db.rules.typesKo[type] && monTypes(db, battle, attSideName).join() !== type) {
      attSide.volatile.protean = true;
      attSide.volatile.typeOverride = [type];
      pushEvent(events, battle, { type: 'text', side: attSideName, text: `${A} 변환자재로 ${db.rules.typesKo[type]}타입이 되었다!` });
    }
  }

  // Moves that call another move
  if (CALLING.has(move.slug)) {
    if (move.slug === 'sleep-talk' && attacker.status !== 'slp') {
      pushEvent(events, battle, { type: 'text', side: attSideName, text: '하지만 실패했다!' });
      return;
    }
    const pick = called ? null : pickCalledMove(db, battle, attSideName, move);
    if (!pick) {
      pushEvent(events, battle, { type: 'text', side: attSideName, text: '하지만 실패했다!' });
      return;
    }
    executeMove(db, battle, attSideName, pick, null, events, { called: true, ...(move.slug === 'me-first' ? { boost: 1.5 } : {}) });
    return;
  }

  // Protect / Detect
  if ((PROTECT_VOLATILES.has(move.volatileStatus) || move.slug === 'endure') && move.target === 'self') {
    const chance = Math.pow(1 / 3, attSide.volatile.protectStreak || 0);
    if (Math.random() < chance) {
      if (move.slug === 'endure') attSide.volatile.endure = true;
      else attSide.volatile.protect = true;
      attSide.volatile.spikyShield = move.volatileStatus === 'spikyshield';
      attSide.volatile.protectStreak = (attSide.volatile.protectStreak || 0) + 1;
      pushEvent(events, battle, { type: 'text', side: attSideName, text: `${A} ${move.slug === 'endure' ? '버티기' : '방어'} 자세를 취했다!` });
    } else {
      attSide.volatile.protectStreak = 0;
      pushEvent(events, battle, { type: 'text', side: attSideName, text: '하지만 실패했다!' });
    }
    return;
  }
  const snatched = () => {
    if (callOpts.reflected || !turnState(battle).snatch?.[defSideName] || !flags.includes('snatch')) return false;
    delete turnState(battle).snatch[defSideName];
    pushEvent(events, battle, { type: 'text', side: defSideName, text: `${withJosa(monLabel(defender, defSideName), '은', '는')} ${withJosa(move.nameKo, '을', '를')} 가로챘다!` });
    executeMove(db, battle, defSideName, move.slug, null, events, { called: true, reflected: true });
    return true;
  };
  if (SIDE_GUARDS[move.slug]) {
    if (snatched()) return;
    attSide.volatile.guard = SIDE_GUARDS[move.slug];
    attSide.volatile.protectStreak = (attSide.volatile.protectStreak || 0) + 1;
    pushEvent(events, battle, { type: 'text', side: attSideName, text: `${withJosa(move.nameKo, '이', '가')} ${withJosa(sideKo(attSideName), '을', '를')} 지켜 준다!` });
    return;
  }
  attSide.volatile.protectStreak = 0;
  if (called && flags.includes('heal') && healBlocked(battle, attSideName)) {
    pushEvent(events, battle, { type: 'text', side: attSideName, text: '하지만 실패했다!' });
    return;
  }

  if (move.slug === 'bide' && !(move.release > 0)) {
    if (!held) attSide.volatile.bide = { turns: 2, damage: 0 };
    pushEvent(events, battle, { type: 'text', side: attSideName, text: held ? '하지만 실패했다!' : `${A} 꾹 참고 있다!` });
    return;
  }

  // Target is protected?
  const targetsOpponent = !(move.slug === 'curse' && !monTypes(db, battle, attSideName).includes('ghost')) && !['self', 'allySide', 'all', 'allyTeam', 'adjacentAllyOrSelf', 'foeSide', 'adjacentAlly', 'allies'].includes(move.target);
  if (SELF_KO_MOVES.has(move.slug) && (attacker.ability === 'damp' || (defender.ability === 'damp' && !ignoresAbility(attacker)))) {
    pushEvent(events, battle, { type: 'text', side: attSideName, text: `습기 때문에 ${withJosa(move.nameKo, '을', '를')} 쓸 수 없다!` });
    return;
  }
  if (targetsOpponent && defender.ability === 'soundproof' && flags.includes('sound') && !ignoresAbility(attacker)) {
    pushEvent(events, battle, { type: 'text', side: defSideName, text: '효과가 없는 것 같다…' });
    return;
  }
  if (targetsOpponent && flags.includes('powder') && (monTypes(db, battle, defSideName).includes('grass') || (defender.ability === 'overcoat' && !ignoresAbility(attacker)))) {
    pushEvent(events, battle, { type: 'text', side: defSideName, text: '효과가 없는 것 같다…' });
    return;
  }
  // A status move that Prankster hurried along does nothing to a Dark type.
  if (targetsOpponent && move.category === 'status' && attacker.ability === 'prankster' && !callOpts.reflected && monTypes(db, battle, defSideName).includes('dark')) {
    pushEvent(events, battle, { type: 'text', side: defSideName, text: '효과가 없는 것 같다…' });
    return;
  }
  if (terrainGuards(db, battle, attSideName, move)) {
    pushEvent(events, battle, { type: 'text', side: defSideName, text: `${withJosa(monLabel(defender, defSideName), '은', '는')} 사이코필드가 지켜 주고 있다!` });
    return;
  }
  if (targetsOpponent && (defSide.volatile.protect || guardStops(db, battle, attSideName, move, defSide.volatile.guard)) && flags.includes('protect')) {
    if (LOCK_MOVES.has(move.slug)) interruptMove(attSide);
    pushEvent(events, battle, { type: 'text', side: defSideName, text: `${withJosa(monLabel(defender, defSideName), '은', '는')} 공격을 막아냈다!` });
    if (defSide.volatile.spikyShield && flags.includes('contact')) {
      dealDamageWithSurvival(battle, attSideName, Math.max(1, Math.floor(attacker.maxHp / 8)), events, {
        ignoreSash: true, text: `${withJosa(monLabel(attacker, attSideName), '은', '는')} 가시에 찔려 상처를 입었다!`,
      });
    }
    if (SELF_KO_MOVES.has(move.slug)) selfKnockOut(battle, attSideName, events);
    return;
  }

  // Target is high in the sky / underground (Fly, Dig …)
  if (targetsOpponent && attacker.ability !== 'no-guard' && defender.ability !== 'no-guard' && defSide.volatile.semiInvuln && !(HITS_SEMI[defSide.volatile.semiInvuln]?.has(move.slug)) && !(attSide.volatile.lockOn > 0) && !sureToxic(db, battle, attSideName, move)) {
    pushEvent(events, battle, { type: 'text', side: attSideName, text: `하지만 ${monLabel(defender, defSideName)}에게는 맞지 않았다!` });
    if (SELF_KO_MOVES.has(move.slug)) selfKnockOut(battle, attSideName, events);
    return;
  }

  if (!callOpts.reflected && turnState(battle).coat?.[defSideName] && flags.includes('reflectable')) {
    pushEvent(events, battle, { type: 'text', side: defSideName, text: '매직코트가 기술을 되돌려 보냈다!' });
    executeMove(db, battle, defSideName, move.slug, null, events, { called: true, reflected: true });
    return;
  }

  if (!callOpts.reflected && defender.hp > 0 && defender.ability === 'magic-bounce' && !ignoresAbility(attacker) && !defSide.volatile.semiInvuln && flags.includes('reflectable')) {
    pushEvent(events, battle, { type: 'text', side: defSideName, text: `${withJosa(monLabel(defender, defSideName), '은', '는')} 매직미러로 ${withJosa(move.nameKo, '을', '를')} 되돌려 보냈다!` });
    executeMove(db, battle, defSideName, move.slug, null, events, { called: true, reflected: true });
    return;
  }

  if (snatched()) return;

  // Status category moves
  if (move.category === 'status') {
    const aimedType = resolveMoveType(battle, move, db, attSideName);
    if (targetsOpponent && takesIn(defender.ability, aimedType, move) && !ignoresAbility(attacker)
      && checkDefensiveAbilityImmunity(db, battle, defSideName, { ...move, type: aimedType, category: 'special' }, events)) return;
    if (runSpecialStatusMove(db, battle, attSideName, move, events, callOpts)) return;
    // Weather moves
    if (move.weather) {
      if (battle.strongWeather || normalizeWeather(move.weather) === battle.weather) {
        pushEvent(events, battle, { type: 'text', side: attSideName, text: '하지만 실패했다!' });
        return;
      }
      setWeather(battle, move.weather, weatherTurnsBy(attacker, move.weather), events);
      return;
    }
    // Screens / team effects
    if (SCREEN_MOVES.has(move.slug)) {
      const key = { reflect: 'reflect', 'light-screen': 'lightScreen', 'aurora-veil': 'auroraVeil', mist: 'mist', tailwind: 'tailwind' }[move.slug];
      if (attSide.screens[key] > 0 || (move.slug === 'aurora-veil' && !isSnowy(effectiveWeather(battle)))) {
        pushEvent(events, battle, { type: 'text', side: attSideName, text: '하지만 실패했다!' });
        return;
      }
      const wallTurns = activeItem(attacker) === 'light-clay' ? 8 : 5;
      if (move.slug === 'reflect') {
        attSide.screens.reflect = wallTurns;
        pushEvent(events, battle, { type: 'text', side: attSideName, text: `${sideKo(attSideName)}의 물리 방어가 리플렉터로 강해졌다!` });
      } else if (move.slug === 'light-screen') {
        attSide.screens.lightScreen = wallTurns;
        pushEvent(events, battle, { type: 'text', side: attSideName, text: `${sideKo(attSideName)}의 특수 방어가 빛의장막으로 강해졌다!` });
      } else if (move.slug === 'aurora-veil') {
        attSide.screens.auroraVeil = wallTurns;
        pushEvent(events, battle, { type: 'text', side: attSideName, text: `${withJosa(sideKo(attSideName), '은', '는')} 오로라베일에 감싸였다!` });
      } else if (move.slug === 'mist') {
        attSide.screens.mist = 5;
        pushEvent(events, battle, { type: 'text', side: attSideName, text: `${withJosa(sideKo(attSideName), '은', '는')} 흰안개에 감싸였다!` });
      } else if (move.slug === 'tailwind') {
        attSide.screens.tailwind = 4;
        pushEvent(events, battle, { type: 'text', side: attSideName, text: `${sideKo(attSideName)}에게 순풍이 불기 시작했다!` });
        if (attacker.ability === 'wind-rider') {
          sayAbility(db, battle, attSideName, events);
          applyStatStage(battle, attSideName, 'atk', 1, events);
        }
      }
      return;
    }

    // Heal moves
    if (move.slug === 'rest') {
      if (attacker.hp >= attacker.maxHp || attacker.status === 'slp' || fieldPrevents(db, battle, attSideName, 'slp') || isStatusImmune(db, { ...attacker, status: null }, 'slp', monTypes(db, battle, attSideName))) {
        pushEvent(events, battle, { type: 'text', side: attSideName, text: '하지만 실패했다!' });
        return;
      }
      const heal = attacker.maxHp - attacker.hp;
      attacker.hp = attacker.maxHp;
      attacker.status = 'slp';
      attacker.sleepTurns = 3;
      attacker.toxCounter = 0;
      pushEvent(events, battle, {
        type: 'heal',
        side: attSideName,
        value: heal,
        hp: attacker.hp,
        maxHp: attacker.maxHp,
        text: `${A} 잠들어서 체력을 모두 회복했다!`,
      });
      pushEvent(events, battle, { type: 'status', side: attSideName, value: 'slp' });
      checkStatusBerry(battle, attSideName, events);
      return;
    }
    if (move.heal || HEAL_MOVES_WEATHER.has(move.slug)) {
      let ratio = move.heal ? move.heal[0] / move.heal[1] : 0.5;
      if (HEAL_MOVES_WEATHER.has(move.slug)) {
        if (effectiveWeather(battle) === 'sun') ratio = 2 / 3;
        else if (effectiveWeather(battle)) ratio = 0.25;
      }
      const heal = Math.max(1, Math.floor(attacker.maxHp * ratio));
      const actual = Math.min(attacker.maxHp - attacker.hp, heal);
      if (actual <= 0) {
        pushEvent(events, battle, { type: 'text', side: attSideName, text: '하지만 체력이 이미 가득하다!' });
        return;
      }
      attacker.hp += actual;
      pushEvent(events, battle, {
        type: 'heal',
        side: attSideName,
        value: actual,
        hp: attacker.hp,
        maxHp: attacker.maxHp,
        text: `${A} 체력을 회복했다!`,
      });
      if (move.slug === 'roost') attSide.volatile.roosted = true;
      return;
    }

    // Self volatile utility moves
    if (move.volatileStatus === 'focusenergy') {
      if (attSide.volatile.focusEnergy) {
        pushEvent(events, battle, { type: 'text', side: attSideName, text: '하지만 실패했다!' });
        return;
      }
      attSide.volatile.focusEnergy = true;
      pushEvent(events, battle, { type: 'text', side: attSideName, text: `${A} 기합을 모았다!` });
      return;
    }
    if (move.volatileStatus === 'aquaring') {
      attSide.volatile.aquaRing = true;
      pushEvent(events, battle, { type: 'text', side: attSideName, text: `${monLabel(attacker, attSideName)}의 주위를 물의 베일이 감쌌다!` });
      return;
    }
    if (move.volatileStatus === 'ingrain') {
      attSide.volatile.ingrain = true;
      pushEvent(events, battle, { type: 'text', side: attSideName, text: `${A} 뿌리를 내렸다!` });
      return;
    }

    // Self boosts
    if (move.selfBoosts || (move.boosts && ['self', 'allies'].includes(move.target))) {
      const b = move.slug === 'growth' && effectiveWeather(battle) === 'sun' ? { atk: 2, spa: 2 } : move.selfBoosts || move.boosts;
      if (move.slug === 'charge') attSide.volatile.charged = true;
      for (const [stat, delta] of Object.entries(b)) {
        applyStatStage(battle, attSideName, stat, delta, events, false);
      }
      if (move.slug === 'minimize') attSide.volatile.minimized = true;
      if (move.volatileStatus === 'defensecurl') attSide.volatile.defenseCurl = true;
      return;
    }

    // Opponent-targeted status moves
    if (isDevPlayer(battle, defSideName)) {
      pushEvent(events, battle, {
        type: 'text',
        side: defSideName,
        text: `${monLabel(defender, defSideName)}에게는 효과가 없었다!`,
      });
      return;
    }
    if (subBlocks(battle, attSideName, move)) {
      pushEvent(events, battle, { type: 'text', side: attSideName, text: '하지만 실패했다!' });
      return;
    }
    if (!sureToxic(db, battle, attSideName, move) && !checkAccuracy(battle, attSideName, move)) {
      pushEvent(events, battle, { type: 'text', side: attSideName, text: '하지만 빗나갔다!' });
      return;
    }
    if (move.volatileStatus === 'leechseed') {
      const defTypes = monTypes(db, battle, defSideName);
      if (defTypes.includes('grass') || defSide.volatile.leechSeed) {
        pushEvent(events, battle, { type: 'text', side: defSideName, text: '하지만 효과가 없는 것 같다…' });
      } else {
        defSide.volatile.leechSeed = true;
        pushEvent(events, battle, { type: 'text', side: defSideName, text: `${monLabel(defender, defSideName)}에게 씨를 뿌렸다!` });
      }
      return;
    }
    if (move.volatileStatus === 'confusion') {
      // Swagger / Flatter raise the target's stat first, then confuse.
      if (move.boosts) {
        for (const [stat, delta] of Object.entries(move.boosts)) applyStatStage(battle, defSideName, stat, delta, events, true);
      }
      if (defSide.volatile.confusion > 0) {
        pushEvent(events, battle, { type: 'text', side: defSideName, text: `${withJosa(monLabel(defender, defSideName), '은', '는')} 이미 혼란 상태다!` });
      } else if (safeguarded(battle, defSideName)) {
        pushEvent(events, battle, { type: 'text', side: defSideName, text: `${withJosa(monLabel(defender, defSideName), '은', '는')} 신비의부적에 보호받고 있다!` });
      } else if (defender.ability === 'own-tempo' || fieldPrevents(db, battle, defSideName, 'confusion')) {
        pushEvent(events, battle, { type: 'text', side: defSideName, text: '하지만 효과가 없는 것 같다…' });
      } else {
        defSide.volatile.confusion = 2 + Math.floor(Math.random() * 4);
        pushEvent(events, battle, { type: 'status', side: defSideName, value: 'confusion', text: `${withJosa(monLabel(defender, defSideName), '은', '는')} 혼란에 빠졌다!` });
      }
      return;
    }
    if (move.status) {
      const type = resolveMoveType(battle, move, db, attSideName);
      const eff = moveEffectiveness(db, battle, defSideName, type);
      if (eff === 0 && (type === 'electric' || move.slug === 'thunder-wave')) {
        pushEvent(events, battle, { type: 'text', side: defSideName, text: '효과가 없는 것 같다…' });
        return;
      }
      if (defender.status) {
        pushEvent(events, battle, { type: 'text', side: defSideName, text: `${withJosa(monLabel(defender, defSideName), '은', '는')} 이미 ${STATUS_KO[defender.status] || '상태 이상'} 상태다!` });
        return;
      }
      const applied = applyStatus(db, battle, defSideName, move.status, events, null, { fromOpponent: true });
      if (!applied) {
        pushEvent(events, battle, { type: 'text', side: defSideName, text: '하지만 실패했다!' });
      }
      return;
    }
    if (move.boosts) {
      for (const [stat, delta] of Object.entries(move.boosts)) {
        applyStatStage(battle, defSideName, stat, delta, events, true);
      }
      return;
    }
    pushEvent(events, battle, { type: 'text', side: attSideName, text: '하지만 아무 일도 일어나지 않았다!' });
    return;
  }

  const hitBefore = attSide.volatile.hitsMade;
  const spark = resolveMoveType(battle, move, db, attSideName) === 'electric';
  executeDamagingMove(db, battle, attSideName, move, events);
  if (spark) attSide.volatile.charged = false;
  if (attSide.volatile.gem) delete attSide.volatile.gem;
  if (SELF_KO_MOVES.has(move.slug)) selfKnockOut(battle, attSideName, events);

  // Thrash / Outrage lock: 2–3 turns (`endRampage` has what follows).
  if (LOCK_MOVES.has(move.slug) && attacker.hp > 0 && !called && getActive(battle, attSideName) === attacker) {
    const rolling = ROLL_MOVES.has(move.slug);
    const missed = hitBefore === attSide.volatile.hitsMade;
    if (attSide.volatile.lockedMove === move.slug && attSide.volatile.lockedTurns > 0) {
      attSide.volatile.lockedTurns -= 1;
    } else if (!missed) {
      attSide.volatile.lockedMove = move.slug;
      attSide.volatile.lockedTurns = rolling ? 4 : move.slug === 'uproar' ? 2 : 1 + Math.floor(Math.random() * 2);
      if (move.slug === 'uproar') {
        pushEvent(events, battle, { type: 'text', side: attSideName, text: `${A} 소란을 피우기 시작했다!` });
        for (const sn of ['player', 'enemy']) if (getActive(battle, sn)?.status === 'slp') clearAilment(getActive(battle, sn), sn, battle, events);
      }
    }
    if (!rolling && missed && !attSide.volatile.lockedMove) return;
    if (rolling) attSide.volatile.rollout = missed ? 0 : (attSide.volatile.rollout || 0) + 1;
    if (attSide.volatile.lockedTurns <= 0 || (rolling && missed)) {
      attSide.volatile.lockedMove = null;
      attSide.volatile.lockedTurns = 0;
      attSide.volatile.rollout = 0;
      if (move.slug === 'uproar') pushEvent(events, battle, { type: 'text', side: attSideName, text: `${A} 얌전해졌다!` });
    }
  }
}

/** Moxie: the user knocked the target out. */
function gloat(db, battle, sideName, events) {
  if (getActive(battle, sideName).ability !== 'moxie') return;
  sayAbility(db, battle, sideName, events);
  applyStatStage(battle, sideName, 'atk', 1, events);
}

function selfKnockOut(battle, sideName, events) {
  const mon = getActive(battle, sideName);
  if (!mon || mon.hp <= 0) return;
  if (isDevPlayer(battle, sideName)) return;
  const lost = mon.hp;
  mon.hp = 0;
  pushEvent(events, battle, { type: 'damage', side: sideName, value: lost, hp: 0, maxHp: mon.maxHp });
}

/** Destiny Bond and Grudge of the one that was just knocked out. */
function lastRevenge(battle, attSideName, move, events) {
  const defSideName = oppSideName(attSideName);
  const defSide = getSide(battle, defSideName);
  const attacker = getActive(battle, attSideName);
  const defender = getActive(battle, defSideName);
  // Destiny Bond: the attacker goes down with the target.
  if (defender.hp <= 0 && defSide.volatile.destinyBond && attacker.hp > 0 && !isDevPlayer(battle, attSideName)) {
    pushEvent(events, battle, { type: 'text', side: defSideName, text: `${withJosa(monLabel(defender, defSideName), '은', '는')} ${withJosa(monLabel(attacker, attSideName), '을', '를')} 길동무로 삼았다!` });
    selfKnockOut(battle, attSideName, events);
  }
  // Grudge: the move that did it has no PP left.
  const usedSlot = defender.hp <= 0 && defSide.volatile.grudge && attacker.moves.find((x) => x.slug === move.slug);
  if (usedSlot && usedSlot.pp > 0 && !isDevPlayer(battle, attSideName)) {
    usedSlot.pp = 0;
    pushEvent(events, battle, { type: 'text', side: attSideName, text: `${monLabel(attacker, attSideName)}의 ${withJosa(move.nameKo, '은', '는')} 원념 때문에 PP가 0이 되었다!` });
  }
}

/** Parental Bond: the child strikes as well, with a quarter of the power. Not after a move that hits several times or takes two turns. */
const bondsTwice = (mon, move) => mon?.ability === 'parental-bond' && move.category !== 'status' && !move.multihit && !move.ohko
  && !FUTURE_MOVES.has(move.slug) && !['charge', 'noparentalbond'].some((flag) => move.flags?.includes(flag));

/** A flung gem is the thing that is thrown, so it must still be there. */
const gemFits = (item, move) => Boolean(item?.numbers?.gem_type) && item.numbers.gem_type === move.type && !move.ohko && !['struggle', 'bide', 'fling'].includes(move.slug);

function executeDamagingMove(db, battle, attSideName, move, events) {
  const defSideName = oppSideName(attSideName);
  const attSide = getSide(battle, attSideName);
  const defSide = getSide(battle, defSideName);
  const attacker = getActive(battle, attSideName);
  const defender = getActive(battle, defSideName);
  const ts = turnState(battle);
  const flags = move.flags || [];
  const fail = (text = '하지만 실패했다!') => pushEvent(events, battle, { type: 'text', side: attSideName, text });

  if (noOccasion(db, battle, attSideName, move)) return fail();
  if (move.slug === 'poltergeist') {
    pushEvent(events, battle, { type: 'text', side: defSideName, text: `${monLabel(defender, defSideName)}의 ${withJosa(db.items?.[defender.heldItem]?.nameKo || '도구', '이', '가')} 떠올라 덮쳐든다!` });
  }
  if (move.slug === 'dream-eater' && defender.status !== 'slp') {
    return pushEvent(events, battle, { type: 'text', side: defSideName, text: `${monLabel(defender, defSideName)}에게는 효과가 없는 것 같다…` });
  }
  if (move.slug === 'natural-gift') {
    move = { ...move, ...naturalGift(db, attacker) };
    rememberItem(attacker, attSideName);
    consumeHeldItem(attacker, battle);
  }
  if (move.slug === 'twineedle') move = { ...move, secondaries: [...move.secondaries, ...move.secondaries] };

  const type = resolveMoveType(battle, move, db, attSideName);
  if (type !== move.type) move = { ...move, type };

  // Sheer Force trades every extra effect (and what follows the hit) for power; `computeDamage` adds the power.
  const sheer = attacker.ability === 'sheer-force' && hasExtra(move);

  if (move.slug === 'synchronoise' && !sharesType(db, battle)) {
    interruptMove(attSide);
    return pushEvent(events, battle, { type: 'text', side: defSideName, text: '효과가 없는 것 같다…' });
  }

  // Damaging move checks
  if (checkDefensiveAbilityImmunity(db, battle, defSideName, move, events)) return;
  if (wonderGuarded(db, battle, attSideName, move)) {
    interruptMove(attSide);
    return pushEvent(events, battle, { type: 'text', side: defSideName, text: `${monLabel(defender, defSideName)}에게는 불가사의부적 때문에 효과가 없는 것 같다…` });
  }

  if (move.ohko) {
    if (attacker.level < defender.level || (defender.ability === 'sturdy' && !ignoresAbility(attacker))) {
      return pushEvent(events, battle, { type: 'text', side: attSideName, text: '하지만 전혀 통하지 않았다!' });
    }
    const ohkoAcc = 30 + (attacker.level - defender.level);
    if (attacker.ability !== 'no-guard' && defender.ability !== 'no-guard' && Math.random() * 100 >= ohkoAcc && !(attSide.volatile.lockOn > 0)) {
      return pushEvent(events, battle, { type: 'text', side: attSideName, text: '하지만 빗나갔다!' });
    }
    if (moveEffectiveness(db, battle, defSideName, move.type) === 0 || (move.slug === 'sheer-cold' && monTypes(db, battle, defSideName).includes('ice'))) {
      return pushEvent(events, battle, { type: 'text', side: defSideName, text: '효과가 없는 것 같다…' });
    }
    attSide.volatile.lockOn = 0;
    if (subBlocks(battle, attSideName, move)) {
      defSide.volatile.substituteHp = 0;
      return pushEvent(events, battle, { type: 'text', side: defSideName, text: `${monLabel(defender, defSideName)}의 대타는 사라져 버렸다…` });
    }
    const dealt = dealDamageWithSurvival(battle, defSideName, defender.hp, events, { effectiveness: 1, crit: false, text: '일격필살!' });
    breakIllusion(battle, defSideName, events);
    if (defSide.volatile.bide) defSide.volatile.bide.damage += dealt;
    lastRevenge(battle, attSideName, move, events);
    if (defender.hp <= 0) gloat(db, battle, attSideName, events);
    return;
  }

  if (!checkAccuracy(battle, attSideName, move)) {
    interruptMove(attSide);
    return pushEvent(events, battle, { type: 'text', side: attSideName, text: '하지만 빗나갔다!' });
  }
  attSide.volatile.lockOn = 0;

  if (FUTURE_MOVES.has(move.slug)) {
    if (defSide.future) return fail();
    // The strike is worked out now and lands two turns later, on whoever is there.
    defSide.future = { turns: 3, damage: Math.floor(computeDamage(db, battle, attSideName, move, { forceNeutralType: true }).damage * (monTypes(db, battle, attSideName).includes(move.type) ? 1.5 : 1)), type: move.type, ko: move.nameKo };
    return pushEvent(events, battle, { type: 'text', side: attSideName, text: `${withJosa(monLabel(attacker, attSideName), '은', '는')} ${move.slug === 'doom-desire' ? '파멸의 빛에 소원을 빌었다!' : '미래의 공격을 예지했다!'}` });
  }
  if (move.slug === 'present') {
    const roll = Math.random();
    if (roll >= 0.8 && moveEffectiveness(db, battle, defSideName, move.type) > 0) {
      const heal = Math.min(defender.maxHp - defender.hp, Math.max(1, Math.floor(defender.maxHp / 4)));
      if (heal <= 0 || healBlocked(battle, defSideName)) return fail();
      defender.hp += heal;
      return pushEvent(events, battle, { type: 'heal', side: defSideName, value: heal, hp: defender.hp, maxHp: defender.maxHp,
        text: `${withJosa(monLabel(defender, defSideName), '은', '는')} 선물을 받고 체력을 회복했다!` });
    }
    move = { ...move, power: roll < 0.4 ? 40 : roll < 0.7 ? 80 : 120 };
  }
  if (SCREEN_BREAKERS.has(move.slug) && moveEffectiveness(db, battle, defSideName, move.type) > 0) {
    const walls = ['reflect', 'lightScreen', 'auroraVeil'].filter((k) => defSide.screens[k] > 0);
    for (const k of walls) defSide.screens[k] = 0;
    if (walls.length) pushEvent(events, battle, { type: 'text', side: defSideName, text: `${sideKo(defSideName)}의 벽을 부쉈다!` });
  }

  // A gem is used up on the first attack of its type that gets through, and every hit of that move has it.
  const gem = db.items?.[activeItem(attacker)];
  if (gemFits(gem, move) && moveEffectiveness(db, battle, defSideName, move.type, move.slug) !== 0 && fixedMoveDamage(battle, attSideName, move) == null && !isDevPlayer(battle, defSideName)) {
    attSide.volatile.gem = gem.numbers.gem_mult;
    consumeHeldItem(attacker, battle);
    pushEvent(events, battle, { type: 'text', side: attSideName, gem: true, text: `${withJosa(gem.nameKo, '이', '가')} ${move.nameKo}의 위력을 강하게 했다!` });
  }

  let hits = rollHitCount(move.multihit);
  const gang = move.slug === 'beat-up' ? attSide.team.filter((m) => m === attacker || (canBattle(m) && !m.status)) : null;
  if (gang) hits = gang.length;
  if (hits > 1 && attacker.ability === 'skill-link') hits = Array.isArray(move.multihit) ? move.multihit[1] : hits;
  const bond = bondsTwice(attacker, move);
  if (bond) hits = 2;
  let totalDamage = 0;
  let hitsLanded = 0;
  let hitEffText = '';
  let typeHit = '';
  let hitSub = false;
  let struck = false; // damage reached the target itself, not its Substitute

  for (let h = 0; h < hits; h++) {
    if (defender.hp <= 0 || attacker.hp <= 0) break;
    if (KICK_MOVES.has(move.slug)) {
      if (h > 0 && attacker.ability !== 'skill-link' && !checkAccuracy(battle, attSideName, move)) break;
      move = { ...move, kick: h + 1 };
    }
    if (gang) move = { ...move, member: gang[h].key };
    if (bond && h > 0) move = { ...move, bonded: true };
    const crit = !(defSide.screens.luckyChant > 0) && rollCrit(db, move, attacker, attSide, defender);
    const calc = computeDamage(db, battle, attSideName, move, {
      crit,
      forceNeutralType: move.slug === 'struggle' || move.slug === 'bide',
    });
    if (calc.eff === 0) {
      interruptMove(attSide);
      pushEvent(events, battle, {
        type: 'damage',
        side: defSideName,
        value: 0,
        effectiveness: 0,
        hp: defender.hp,
        maxHp: defender.maxHp,
        text: `${monLabel(defender, defSideName)}에게는 효과가 없는 것 같다…`,
      });
      return;
    }
    if (calc.fixed && calc.damage <= 0) return fail();
    let amount = calc.damage;
    if (move.slug === 'false-swipe' || move.slug === 'hold-back') amount = Math.min(amount, Math.max(0, defender.hp - 1));
    if (amount <= 0 && (move.slug === 'false-swipe' || move.slug === 'hold-back')) amount = 0;

    // Substitute takes the hit (sound moves and Infiltrator-like flags go through).
    if (subBlocks(battle, attSideName, move)) {
      const took = Math.min(defSide.volatile.substituteHp, amount);
      defSide.volatile.substituteHp -= took;
      totalDamage += took;
      hitsLanded += 1;
      hitSub = true;
      pushEvent(events, battle, { type: 'text', side: defSideName, text: `${monLabel(defender, defSideName)}의 대타가 공격을 대신 받았다!` });
      if (defSide.volatile.substituteHp <= 0) {
        defSide.volatile.substituteHp = 0;
        pushEvent(events, battle, { type: 'text', side: defSideName, text: `${monLabel(defender, defSideName)}의 대타는 사라져 버렸다…` });
        break;
      }
      continue;
    }

    // Like the originals: no damage numbers — the HP bar drops, then only crit / effectiveness lines.
    // Multi-hit moves say the effectiveness once, after the hit count.
    if (h === 0) hitEffText = calc.fixed ? '' : calc.eff >= 2 ? '효과가 굉장했다!' : calc.eff > 0 && calc.eff < 1 ? '효과가 별로인 듯하다…' : '';
    if (calc.berry && amount > 0) {
      const berryKo = db.items[defender.heldItem].nameKo;
      consumeHeldItem(defender, battle);
      pushEvent(events, battle, { type: 'text', side: defSideName, text: `${withJosa(monLabel(defender, defSideName), '은', '는')} ${withJosa(berryKo, '으로', '로')} 데미지를 줄였다!` });
    }
    const hitLine = [calc.crit ? '급소에 맞았다!' : '', hits > 1 ? '' : hitEffText].filter(Boolean).join(' ');
    const dealt = amount <= 0 ? 0 : dealDamageWithSurvival(battle, defSideName, amount, events, {
      effectiveness: calc.fixed ? 1 : calc.eff,
      crit: calc.crit,
      moveNameKo: move.nameKo,
      text: hitLine,
      textAfter: true,
      berryLater: TAKES_ITEM.has(move.slug),
    });
    totalDamage += dealt;
    hitsLanded += 1;
    if (dealt > 0) {
      struck = true;
      breakIllusion(battle, defSideName, events);
      defender.timesHit = (defender.timesHit || 0) + 1;
      if (calc.crit && defender.hp > 0 && defender.ability === 'anger-point' && defSide.stages.atk < 6) {
        const delta = 6 - defSide.stages.atk;
        defSide.stages.atk = 6;
        noteStatTurn(battle, defSideName, 1);
        pushEvent(events, battle, { type: 'stat', side: defSideName, value: { stat: 'atk', delta, stage: 6 }, text: `${withJosa(monLabel(defender, defSideName), '은', '는')} 분노의경혈로 공격이 최대로 올라갔다!` });
      }
      if (defender.hp > 0 && !isDevPlayer(battle, defSideName)) {
        const hitType = resolveMoveType(battle, move, db, attSideName);
        const answers = (defender.ability === 'justified' && hitType === 'dark' && { atk: 1 })
          || (defender.ability === 'rattled' && ['dark', 'ghost', 'bug'].includes(hitType) && { spe: 1 })
          || (defender.ability === 'weak-armor' && move.category === 'physical' && { def: -1, spe: 2 });
        if (answers) sayAbility(db, battle, defSideName, events);
        for (const [stat, delta] of Object.entries(answers || {})) applyStatStage(battle, defSideName, stat, delta, events);
      }
      if (defSide.volatile.rage && defender.hp > 0 && defSide.stages.atk < 6) applyStatStage(battle, defSideName, 'atk', 1, events, false);
      ts.damaged[defSideName] = true;
      ts.hitBy[defSideName] = true;
      ts.lastHit[defSideName] = { amount: dealt, category: move.category };
      if (defSide.volatile.bide) defSide.volatile.bide.damage += dealt;
      if (edibleItem(battle, defSideName) === 'enigma-berry' && !healBlocked(battle, defSideName) && !calc.fixed && calc.eff > 1 && defender.hp > 0) {
        const heal = Math.min(defender.maxHp - defender.hp, Math.max(1, Math.floor(defender.maxHp / 4)));
        defender.hp += heal;
        consumeHeldItem(defender, battle);
        pushEvent(events, battle, { type: 'heal', side: defSideName, value: heal, hp: defender.hp, maxHp: defender.maxHp, text: `${withJosa(monLabel(defender, defSideName), '은', '는')} 의문열매로 체력을 회복했다!` });
      }
      if (edibleItem(battle, defSideName) === { physical: 'jaboca-berry', special: 'rowap-berry' }[move.category] && attacker.hp > 0 && attacker.ability !== 'magic-guard') {
        const berryKo = move.category === 'physical' ? '자보열매' : '애터열매';
        consumeHeldItem(defender, battle);
        dealDamageWithSurvival(battle, attSideName, Math.max(1, Math.floor(attacker.maxHp / 8)), events, {
          ignoreSash: true, text: `${withJosa(monLabel(attacker, attSideName), '은', '는')} 상대의 ${berryKo} 때문에 피해를 입었다!`,
        });
      }
    }

    if (defender.ability === 'cursed-body' && attacker.hp > 0 && !attSide.volatile.disable &&
        move.slug !== 'struggle' && Math.random() < 0.3) {
      attSide.volatile.disable = 5;
      attSide.volatile.disableMove = move.slug;
      pushEvent(events, battle, { type: 'text', side: attSideName, text: `저주받은바디 때문에 ${withJosa(move.nameKo, '을', '를')} 쓸 수 없게 되었다!` });
    }

    // Contact reactions (Rocky Helmet, Static, Flame Body, Poison Point)
    const isContact = flags.includes('contact');
    if (isContact && attacker.hp > 0) {
      if (activeItem(defender) === 'rocky-helmet') {
        const rhDmg = Math.max(1, Math.floor(attacker.maxHp / 6));
        dealDamageWithSurvival(battle, attSideName, rhDmg, events, {
          ignoreSash: true,
          text: `${withJosa(monLabel(attacker, attSideName), '은', '는')} 울퉁불퉁멧으로 피해를 입었다!`,
        });
      }
      if (activeItem(defender) === 'sticky-barb' && !attacker.heldItem && attacker.hp > 0 && !isDevPlayer(battle, attSideName)) {
        rememberItem(defender, defSideName);
        rememberItem(attacker, attSideName);
        holdItem(attacker, 'sticky-barb', defender.itemLent);
        loseItem(defender);
        pushEvent(events, battle, { type: 'text', side: attSideName, text: `${monLabel(attacker, attSideName)}에게 끈적끈적바늘이 옮겨붙었다!` });
      }
      if (['rough-skin', 'iron-barbs'].includes(defender.ability) && attacker.hp > 0) {
        dealDamageWithSurvival(battle, attSideName, Math.max(1, Math.floor(attacker.maxHp / 8)), events, {
          ignoreSash: true, text: `${withJosa(monLabel(attacker, attSideName), '은', '는')} ${db.abilities?.[defender.ability]?.nameKo || '까칠한피부'}에 상처를 입었다!`,
        });
      }
      if (defender.ability === 'mummy' && attacker.hp > 0 && attacker.ability && !['mummy', 'multitype', 'zen-mode'].includes(attacker.ability) && !isDevPlayer(battle, attSideName)) {
        if (attacker.originalMoveAbility === undefined) attacker.originalMoveAbility = attacker.suppressedAbility || attacker.ability;
        delete attacker.suppressedAbility;
        attacker.ability = 'mummy';
        pushEvent(events, battle, { type: 'text', side: attSideName, text: `${monLabel(attacker, attSideName)}의 특성이 ${withJosa(db.abilities.mummy.nameKo, '이', '가')} 되어버렸다!` });
        syncNeutralizingGas(db, battle, events);
        dropStrongWeather(battle, events);
      }
      if (defender.ability === 'aftermath' && defender.hp <= 0 && attacker.ability !== 'damp') {
        dealDamageWithSurvival(battle, attSideName, Math.max(1, Math.floor(attacker.maxHp / 4)), events, {
          ignoreSash: true, text: `${withJosa(monLabel(attacker, attSideName), '은', '는')} 유폭으로 피해를 입었다!`,
        });
      }
      if (defender.ability === 'cute-charm' && defender.hp > 0 && attacker.ability !== 'oblivious' &&
          attacker.gender && defender.gender && attacker.gender !== defender.gender &&
          ![attacker.gender, defender.gender].includes('genderless') && !isDevPlayer(battle, attSideName) && !attSide.volatile.attract && Math.random() < 0.3) {
        infatuate(battle, attSideName, events);
      }
      const contactAb = STATUS_ABILITY_CONTACT[defender.ability];
      const roll = contactAb ? Math.random() * 100 : 100;
      if (contactAb && attacker.hp > 0 && roll < contactAb.chance && !(contactAb.powder && (attacker.ability === 'overcoat' || monTypes(db, battle, attSideName).includes('grass')))) {
        applyStatus(db, battle, attSideName, typeof contactAb.status === 'function' ? contactAb.status(roll) : contactAb.status, events, contactAb.text);
      }
    }
    if (isContact && dealt > 0 && defender.hp > 0 && attacker.ability === 'poison-touch' && defender.ability !== 'shield-dust' && Math.random() < 0.3) {
      applyStatus(db, battle, defSideName, 'psn', events, '독수', { fromOpponent: true, silent: true });
    }
    if (dealt > 0 && move.slug !== 'struggle') typeHit = resolveMoveType(battle, move, db, attSideName);

    // Fire move thaws frozen defender
    if (move.type === 'fire' && defender.status === 'frz' && defender.hp > 0) {
      defender.status = null;
      pushEvent(events, battle, { type: 'status', side: defSideName, value: null, text: `${monLabel(defender, defSideName)}의 얼음이 녹았다!` });
    }
  }

  if (hitsLanded > 0) attSide.volatile.hitsMade = (attSide.volatile.hitsMade || 0) + 1;
  if (move.slug === 'rage' && hitsLanded > 0) attSide.volatile.rage = true; // only once it has hit
  if (FUSIONS[move.slug] && hitsLanded > 0) ts.fusion = move.slug;
  if (BATTLE_FORMS[attacker.key]?.move === move.slug && hitsLanded > 0 && attacker.hp > 0 && !attacker.preTransform && !sheer) {
    const text = `${monLabel(attacker, attSideName)}의 모습이 변화했다!`;
    if (attacker.preForm) takeOffBattleForm(battle, attSideName, events, text);
    else wearBattleForm(db, battle, attSideName, events, text);
  }
  if (hits > 1 && hitsLanded > 0) {
    pushEvent(events, battle, { type: 'text', side: defSideName, text: [hitEffText, `${hitsLanded}번 맞았다!`].filter(Boolean).join(' ') });
  }
  // Feint goes through a guard and takes it down for the rest of the turn.
  if (move.slug === 'feint' && hitsLanded > 0 && (defSide.volatile.protect || defSide.volatile.guard)) {
    defSide.volatile.protect = false;
    defSide.volatile.guard = null;
    defSide.volatile.spikyShield = false;
    pushEvent(events, battle, { type: 'text', side: defSideName, text: `${monLabel(defender, defSideName)}의 방어를 깨뜨렸다!` });
  }
  if (bond && hitsLanded > 1 && Array.isArray(move.secondaries)) move = { ...move, secondaries: [...move.secondaries, ...move.secondaries] };
  if (sheer) move = { ...move, secondaries: [] };

  lastRevenge(battle, attSideName, move, events);

  if (move.slug === 'final-gambit' && totalDamage > 0) selfKnockOut(battle, attSideName, events);
  if (move.slug === 'spit-up') {
    const n = attSide.volatile.stockpile || 0;
    attSide.stages.def = clamp(attSide.stages.def - n, -6, 6);
    attSide.stages.spd = clamp(attSide.stages.spd - n, -6, 6);
    attSide.volatile.stockpile = 0;
  }
  if (move.slug === 'fling' && attacker.heldItem) {
    const flung = attacker.heldItem;
    rememberItem(attacker, attSideName);
    consumeHeldItem(attacker, battle);
    if (totalDamage > 0 && !hitSub) flungAt(db, battle, defSideName, flung, events);
  }

  /** Pickpocket: whoever touches it loses its item to it, before a Life Orb or a Shell Bell does its part. */
  const picks = () => typeHit && !sheer && defender.ability === 'pickpocket' && defender.hp > 0 && flags.includes('contact') && !defender.heldItem && attacker.heldItem
    && !multitype(attacker) && !keepsItem(db, attacker, attacker.heldItem) && attacker.ability !== 'sticky-hold' && !isDevPlayer(battle, attSideName);
  const lifted = picks() && !DRAGS_OUT.has(move.slug) && !TAKES_ITEM.has(move.slug);
  if (totalDamage > 0) {
    // Drain (Dream Eater heals half too)
    const drain = move.drain || (move.slug === 'dream-eater' ? [1, 2] : null);
    if (drain && attacker.hp > 0 && defender.ability === 'liquid-ooze') {
      dealDamageWithSurvival(battle, attSideName, Math.max(1, Math.floor(totalDamage * drain[0] / drain[1])), events, {
        ignoreSash: true, text: `${withJosa(monLabel(attacker, attSideName), '은', '는')} 해감액을 흡수했다!`,
      });
    } else if (drain && attacker.hp > 0 && !healBlocked(battle, attSideName)) {
      const heal = rooted(attacker, Math.max(1, Math.floor((totalDamage * drain[0]) / drain[1])));
      const actual = Math.min(attacker.maxHp - attacker.hp, heal);
      if (actual > 0) {
        attacker.hp += actual;
        pushEvent(events, battle, {
          type: 'heal',
          side: attSideName,
          value: actual,
          hp: attacker.hp,
          maxHp: attacker.maxHp,
          text: `${withJosa(monLabel(attacker, attSideName), '은', '는')} 체력을 흡수했다!`,
        });
      }
    }
    // Shell Bell
    if (!sheer && !lifted && activeItem(attacker) === 'shell-bell' && attacker.hp > 0 && !healBlocked(battle, attSideName)) {
      const heal = Math.max(1, Math.floor(totalDamage / 8));
      const actual = Math.min(attacker.maxHp - attacker.hp, heal);
      if (actual > 0) {
        attacker.hp += actual;
        pushEvent(events, battle, {
          type: 'heal',
          side: attSideName,
          value: actual,
          hp: attacker.hp,
          maxHp: attacker.maxHp,
          text: `${withJosa(monLabel(attacker, attSideName), '은', '는')} 조개껍질방울로 체력을 회복했다!`,
        });
      }
    }
    if (move.slug === 'struggle' && attacker.hp > 0) {
      dealDamageWithSurvival(battle, attSideName, Math.max(1, Math.floor(attacker.maxHp / 4)), events, {
        directCost: true, ignoreSash: true, text: `${withJosa(monLabel(attacker, attSideName), '은', '는')} 반동으로 피해를 입었다!`,
      });
    }
    // Recoil
    if (move.recoil && attacker.hp > 0 && attacker.ability !== 'rock-head') {
      const recoilDmg = Math.max(1, Math.floor((totalDamage * move.recoil[0]) / move.recoil[1]));
      dealDamageWithSurvival(battle, attSideName, recoilDmg, events, {
        ignoreSash: true,
        text: `${withJosa(monLabel(attacker, attSideName), '은', '는')} 반동으로 피해를 입었다!`,
      });
    }
    // Life Orb recoil
    if (!sheer && !lifted && activeItem(attacker) === 'life-orb' && attacker.hp > 0) {
      const loDmg = Math.max(1, Math.floor(attacker.maxHp / 10));
      dealDamageWithSurvival(battle, attSideName, loDmg, events, {
        ignoreSash: true,
        text: `${withJosa(monLabel(attacker, attSideName), '은', '는')} 생명의구슬의 반동으로 체력을 잃었다!`,
      });
    }

    // Self boosts from attacking move (e.g. Close Combat, Leaf Storm)
    if (move.selfBoosts && attacker.hp > 0) {
      for (const [stat, delta] of Object.entries(move.selfBoosts)) {
        applyStatStage(battle, attSideName, stat, delta, events, false);
      }
    }

    if (move.slug === 'scale-shot' && attacker.hp > 0) {
      applyStatStage(battle, attSideName, 'def', -1, events, false);
      applyStatStage(battle, attSideName, 'spe', 1, events, false);
    }
    if (move.slug === 'diamond-storm' && attacker.hp > 0 && Math.random() < 0.5) applyStatStage(battle, attSideName, 'def', 2, events, false);
    if (!sheer && RAISED_TARGET[move.slug] && ts.raised?.[defSideName]) move = { ...move, secondaries: [RAISED_TARGET[move.slug]] };
    if (!sheer && move.slug === 'tri-attack') move = { ...move, secondaries: [{ chance: 20, status: TRI_ATTACK[Math.floor(Math.random() * 3)] }] };

    // Secondaries (blocked by a Substitute)
    if (defender.hp > 0 && !hitSub && Array.isArray(move.secondaries)) {
      for (const sec of move.secondaries) {
        const raise = secondarySelfBoosts(sec);
        if (raise && !sec.status && !sec.volatileStatus && !sec.boosts) {
          if (attacker.hp > 0 && Math.random() * 100 < (sec.chance ?? 100) * (attacker.ability === 'serene-grace' ? 2 : 1)) {
            for (const [stat, delta] of Object.entries(raise)) applyStatStage(battle, attSideName, stat, delta, events, false);
          }
          continue;
        }
        applySecondaryEffect(db, battle, attSideName, defSideName, sec, events);
      }
    } else if ((defender.hp <= 0 || hitSub) && attacker.hp > 0 && Array.isArray(move.secondaries)) {
      // Self stat raises still happen when the target faints or a Substitute took the hit (e.g. Power-Up Punch).
      for (const sec of move.secondaries) {
        const raise = secondarySelfBoosts(sec);
        if (raise && Math.random() * 100 < (sec.chance ?? 100) * (attacker.ability === 'serene-grace' ? 2 : 1)) {
          for (const [stat, delta] of Object.entries(raise)) applyStatStage(battle, attSideName, stat, delta, events, false);
        }
      }
    }
    // Razor Fang / King's Rock 10% flinch
    if (
      defender.hp > 0 &&
      !hitSub &&
      !sheer &&
      (['razor-fang', 'kings-rock'].includes(activeItem(attacker)) || attacker.ability === 'stench') &&
      !['shield-dust', 'inner-focus'].includes(defender.ability) &&
      !(move.secondaries || []).some((s) => s.volatileStatus === 'flinch') &&
      Math.random() < 0.1 &&
      !isDevPlayer(battle, defSideName)
    ) {
      defSide.volatile.flinch = true;
    }

    // Bug Bite / Pluck: the target's berry goes to the attacker.
    if (!hitSub && EAT_BERRY_MOVES.has(move.slug) && attacker.hp > 0 && defender.heldItem?.endsWith('-berry')
        && (defender.ability !== 'sticky-hold' || ignoresAbility(attacker)) && !isDevPlayer(battle, defSideName)) {
      eatFoesBerry(db, battle, attSideName, events);
    }
    if (!hitSub && move.slug === 'incinerate' && defender.hp > 0 && defender.heldItem?.endsWith('-berry')
        && (defender.ability !== 'sticky-hold' || ignoresAbility(attacker)) && !isDevPlayer(battle, defSideName)) {
      const berry = db.items?.[defender.heldItem]?.nameKo || '나무열매';
      rememberItem(defender, defSideName);
      loseItem(defender);
      pushEvent(events, battle, { type: 'text', side: defSideName, text: `${monLabel(defender, defSideName)}의 ${withJosa(berry, '이', '가')} 불타 버렸다!` });
    }
    if (!hitSub && move.slug === 'fell-stinger' && defender.hp <= 0 && attacker.hp > 0) applyStatStage(battle, attSideName, 'atk', 3, events, false);
    if (defender.hp <= 0 && attacker.hp > 0) gloat(db, battle, attSideName, events);
    if (move.slug === 'pay-day') {
      if (attSideName === 'player') battle.payDay = (battle.payDay || 0) + 5 * attacker.level;
      pushEvent(events, battle, { type: 'text', side: attSideName, text: '동전이 여기저기 흩어졌다!' });
    }

    if (move.slug === 'ice-spinner' && battle.terrain && attacker.hp > 0) setTerrain(battle, null, events);
    // Move-specific after effects
    if (!hitSub && defender.hp > 0) {
      // Scald and Scorching Sands thaw their target like a Fire move does.
      if (flags.includes('defrost') && defender.status === 'frz') {
        defender.status = null;
        pushEvent(events, battle, { type: 'status', side: defSideName, value: null, text: `${monLabel(defender, defSideName)}의 얼음이 녹았다!` });
      }
      if ((move.slug === 'wake-up-slap' && defender.status === 'slp') || (move.slug === 'smelling-salts' && defender.status === 'par')) clearAilment(defender, defSideName, battle, events);
      if (move.slug === 'throat-chop' && !sheer && !isDevPlayer(battle, defSideName)) defSide.volatile.throatChop = 2;
      if (move.volatileStatus === 'partiallytrapped' && !(defSide.volatile.bound > 0) && !isDevPlayer(battle, defSideName)) {
        // The turn it lets go does no damage: 4 or 5 turns of it, 7 with a Grip Claw.
        defSide.volatile.bound = activeItem(attacker) === 'grip-claw' ? 8 : 5 + Math.floor(Math.random() * 2);
        defSide.volatile.boundKo = move.nameKo;
        if (activeItem(attacker) === 'binding-band') defSide.volatile.boundPart = 6;
        else delete defSide.volatile.boundPart;
        pushEvent(events, battle, { type: 'text', side: defSideName, text: `${withJosa(monLabel(defender, defSideName), '은', '는')} ${move.nameKo}에 ${move.flags?.includes('contact') ? '붙잡혔다' : '갇혔다'}!` });
      }
      if (move.slug === 'smack-down' || move.slug === 'thousand-arrows') {
        const wasUp = !isGrounded(db, battle, defSideName) || defSide.volatile.semiInvuln === 'sky';
        defSide.volatile.smackDown = true;
        defSide.volatile.magnetRise = 0;
        defSide.volatile.telekinesis = 0;
        if (defSide.volatile.semiInvuln === 'sky') interruptMove(defSide);
        if (wasUp) pushEvent(events, battle, { type: 'text', side: defSideName, text: `${withJosa(monLabel(defender, defSideName), '은', '는')} 땅으로 떨어졌다!` });
      }
    }
    // Thief and Covet take the item even from a target they knock out.
    if (!hitSub && (move.slug === 'thief' || move.slug === 'covet' || (move.slug === 'knock-off' && defender.hp > 0)) && defender.heldItem && !multitype(defender) && !keepsItem(db, defender, defender.heldItem) && (defender.ability !== 'sticky-hold' || ignoresAbility(attacker)) && !isDevPlayer(battle, defSideName)) {
      const itemKo = db?.items?.[defender.heldItem]?.nameKo || defender.heldItem;
      rememberItem(defender, defSideName);
      if (move.slug === 'knock-off') {
        loseItem(defender);
        pushEvent(events, battle, { type: 'text', side: defSideName, text: `${withJosa(monLabel(attacker, attSideName), '은', '는')} ${monLabel(defender, defSideName)}의 ${withJosa(itemKo, '을', '를')} 탁 쳐서 떨궜다!` });
      } else if (!attacker.heldItem && attacker.hp > 0) {
        takeItem(battle, attSideName, defender.heldItem, defender.itemLent);
        loseItem(defender);
        pushEvent(events, battle, { type: 'text', side: defSideName, text: `${withJosa(monLabel(attacker, attSideName), '은', '는')} ${monLabel(defender, defSideName)}에게서 ${withJosa(itemKo, '을', '를')} 빼앗았다!` });
        wakePrimal(db, battle, attSideName, events);
      }
    }
    if (!hitSub && move.slug === 'clear-smog' && defender.hp > 0) {
      defSide.stages = createEmptyStages();
      pushEvent(events, battle, { type: 'text', side: defSideName, text: `${monLabel(defender, defSideName)}의 능력 변화가 원래대로 돌아왔다!` });
    }
    if (!hitSub && DRAGS_OUT.has(move.slug) && defender.hp > 0 && attacker.hp > 0
      && battle.kind !== 'wildBoss' && !defSide.volatile.ingrain && defender.ability !== 'suction-cups' && !isDevPlayer(battle, defSideName)) {
      dragOut(db, battle, defSideName, events);
    }
    // Rapid Spin / Mortal Spin clear the user's side.
    if ((move.slug === 'rapid-spin' || move.slug === 'mortal-spin') && attacker.hp > 0 && !sheer) {
      attSide.hazards = { stealthRock: false, spikes: 0, toxicSpikes: 0, stickyWeb: false };
      attSide.volatile.bound = 0;
      attSide.volatile.leechSeed = false;
    }
  }

  if (TAKES_ITEM.has(move.slug) && defender.hp > 0) checkHpBerry(battle, defSideName, events);
  // Color Change: the Pokémon takes the type of the move that hit it, once everything that move does is over. Whoever was dragged out is gone.
  const stays = () => getActive(battle, defSideName) === defender && !battle.outcome;
  if (stays() && typeHit && !sheer && defender.ability === 'color-change' && defender.hp > 0 && monTypes(db, battle, defSideName).join() !== typeHit) {
    defSide.volatile.typeOverride = [typeHit];
    pushEvent(events, battle, { type: 'text', side: defSideName, text: `${withJosa(monLabel(defender, defSideName), '은', '는')} 변색으로 ${db.rules.typesKo[typeHit]}타입이 되었다!` });
  }

  if (stays() && picks()) {
    const stolen = attacker.heldItem;
    rememberItem(attacker, attSideName);
    takeItem(battle, defSideName, stolen, attacker.itemLent);
    loseItem(attacker);
    pushEvent(events, battle, { type: 'text', side: defSideName, text: `${withJosa(monLabel(defender, defSideName), '은', '는')} ${monLabel(attacker, attSideName)}에게서 ${withJosa(db?.items?.[stolen]?.nameKo || stolen, '을', '를')} 슬쩍했다!` });
  }
  const swapped = struck && stays() && defender.hp > 0 && !isDevPlayer(battle, defSideName)
    ? itemsAfterHit(db, battle, attSideName, move, { typeHit, sheer }, events) : null;
  // Hyper Beam & co.: the next turn is spent recharging.
  if (flags.includes('recharge') && attacker.hp > 0 && swapped !== attSideName) attSide.volatile.recharge = true;

  // U-turn / Volt Switch / Flip Turn: the user goes back to its trainer after the hit.
  if (PIVOT_MOVES.has(move.slug) && attacker.hp > 0 && totalDamage > 0 && !swapped) {
    if (ts.choice[defSideName] === 'pursuit' && !ts.moved[defSideName]) chase(db, battle, attSideName, events);
    if (attacker.hp > 0) goBack(db, battle, attSideName, events);
  }
}

/**
 * What the struck Pokémon holds answers once everything the move does is over: the bulb or the battery, then the balloon, then the Red Card
 * or the Eject Button. Returns the side that has changed its Pokémon, or null. Only one change a turn: nothing for who came in this turn.
 */
function itemsAfterHit(db, battle, attSideName, move, { typeHit, sheer }, events) {
  const defSideName = oppSideName(attSideName);
  const attSide = getSide(battle, attSideName);
  const defSide = getSide(battle, defSideName);
  const attacker = getActive(battle, attSideName);
  const defender = getActive(battle, defSideName);
  const ts = turnState(battle);
  const L = withJosa(monLabel(defender, defSideName), '은', '는');
  const item = activeItem(defender);
  const { trigger_type: trigger, stat, stage_delta: delta } = db.items?.[item]?.numbers || {};
  if (['absorb-bulb', 'cell-battery'].includes(item) && trigger === typeHit && defSide.stages[stat] < 6) {
    consumeHeldItem(defender, battle);
    pushEvent(events, battle, { type: 'text', side: defSideName, text: `${L} ${withJosa(db.items[item].nameKo, '을', '를')} 사용했다!` });
    applyStatStage(battle, defSideName, stat, delta, events, false);
  } else if (item === 'air-balloon') {
    consumeHeldItem(defender, battle);
    pushEvent(events, battle, { type: 'text', side: defSideName, text: `${monLabel(defender, defSideName)}의 풍선이 터졌다!` });
  }
  if (sheer || ts.swapped || ts.leaving || battle.pivot || defSide.volatile.enteredTurn === battle.turn) return null;
  const hasBench = (side) => findNextHealthyIndex(side.team, side.activeIdx) >= 0;
  if (item === 'red-card' && attacker.hp > 0 && !isWildBattle(battle) && !SELF_KO_MOVES.has(move.slug) && !attSide.volatile.ingrain
      && attacker.ability !== 'suction-cups' && !isDevPlayer(battle, attSideName) && hasBench(attSide)) {
    consumeHeldItem(defender, battle);
    ts.swapped = true;
    pushEvent(events, battle, { type: 'text', side: defSideName, text: `${L} 레드카드를 ${monLabel(attacker, attSideName)}에게 꺼내 들었다!` });
    dragOut(db, battle, attSideName, events);
    return attSideName;
  }
  if (item === 'eject-button' && (defSideName === 'player' || !isWildBattle(battle)) && hasBench(defSide)) {
    consumeHeldItem(defender, battle);
    ts.swapped = true;
    pushEvent(events, battle, { type: 'text', side: defSideName, text: `${L} 탈출버튼 때문에 돌아간다!` });
    goBack(db, battle, defSideName, events);
    return defSideName;
  }
  return null;
}

/** Pursuit: whoever is about to leave `leavingSide` is hit on the way out. That was the chaser's turn (`turnState.chased`). */
function chase(db, battle, leavingSide, events) {
  const ts = turnState(battle);
  const chaser = oppSideName(leavingSide);
  const mon = getActive(battle, chaser);
  if (!(mon?.hp > 0)) return;
  ts.leaving = leavingSide;
  ts.chased = chaser;
  ts.moved[chaser] = true;
  executeMove(db, battle, chaser, 'pursuit', mon.moves.find((m) => m.slug === 'pursuit') || null, events);
  ts.leaving = null;
}

function eatFoesBerry(db, battle, sideName, events) {
  const mon = getActive(battle, sideName);
  const foeName = oppSideName(sideName);
  const foe = getActive(battle, foeName);
  const berry = foe.heldItem;
  rememberItem(foe, foeName);
  loseItem(foe);
  pushEvent(events, battle, { type: 'text', side: sideName, text: `${withJosa(monLabel(mon, sideName), '은', '는')} ${monLabel(foe, foeName)}의 ${withJosa(db.items?.[berry]?.nameKo || '나무열매', '을', '를')} 빼앗아 먹었다!` });
  eatGivenBerry(battle, sideName, berry, events);
}

/** A berry that is not the eater's own (Bug Bite, Pluck, Fling) works at any HP. */
function eatGivenBerry(battle, sideName, berry, events) {
  const mon = getActive(battle, sideName);
  const v = getSide(battle, sideName).volatile;
  mon.ateBerry = true;
  if (HP_BERRIES[berry] && !((HP_BERRIES[berry].heal || HP_BERRIES[berry].hp) && (mon.hp >= mon.maxHp || healBlocked(battle, sideName)))) eatHpBerry(battle, sideName, berry, events);
  if (mon.status && BERRY_CURE_MAP[berry]?.includes(mon.status)) clearAilment(mon, sideName, battle, events);
  if (v.confusion > 0 && (berry === 'persim-berry' || berry === 'lum-berry')) {
    v.confusion = 0;
    pushEvent(events, battle, { type: 'text', side: sideName, text: `${monLabel(mon, sideName)}의 혼란이 풀렸다!` });
  }
}

/** Fling: what the thrown item does on top of its damage. */
function flungAt(db, battle, sideName, slug, events) {
  const mon = getActive(battle, sideName);
  if (!(mon?.hp > 0) || isDevPlayer(battle, sideName)) return;
  const effect = db.items?.[slug]?.numbers?.fling_effect;
  if (slug.endsWith('-berry')) eatGivenBerry(battle, sideName, slug, events);
  else if (effect === 'flinch') {
    if (!['inner-focus', 'shield-dust'].includes(mon.ability)) getSide(battle, sideName).volatile.flinch = true;
  } else if (STATUS_KO[effect] && mon.ability !== 'shield-dust') applyStatus(db, battle, sideName, effect, events, null, { fromOpponent: true, silent: true });
  else if (slug === 'white-herb') {
    const { stages } = getSide(battle, sideName);
    for (const k of Object.keys(stages)) if (stages[k] < 0) stages[k] = 0;
  }
}

/** Trainer opponent's U-turn / Parting Shot / Baton Pass: back to the trainer, best bench Pokémon comes in. */
function enemyPivot(db, battle, attSideName, events, pass = null) {
  if (attSideName !== 'enemy' || battle.kind === 'wild' || battle.kind === 'wildBoss') return false;
  const attacker = getActive(battle, 'enemy');
  if (!attacker || attacker.hp <= 0) return false;
  const idx = pickEnemySwitchTarget(db, battle, true);
  if (idx == null || idx === -1) return false;
  pushEvent(events, battle, { type: 'text', side: 'enemy', text: `${withJosa(monLabel(attacker, 'enemy'), '은', '는')} ${trainerLabel(battle.enemyTrainer)}에게 돌아갔다!` });
  const next = battle.enemySide.team[idx];
  putOnIllusion(db, battle, 'enemy', idx);
  switchInMon(db, battle, 'enemy', idx, events, `${withJosa(trainerLabel(battle.enemyTrainer), '은', '는')} ${withJosa(shownName(next), '을', '를')} 내보냈다!`, { pass });
  return true;
}

/** The user goes back to its trainer: the foe sends its next one at once, the player is asked by `stepBattle`. False = nobody can come in. */
function goBack(db, battle, sideName, events, pass = null) {
  if (sideName === 'enemy') return enemyPivot(db, battle, sideName, events, pass);
  const side = getSide(battle, sideName);
  battle.pivot = findNextHealthyIndex(side.team, side.activeIdx) >= 0 ? { pass } : null;
  return Boolean(battle.pivot);
}

/** Eggs (`mon.isEgg`) never battle: no lead, no switch-in, no EXP / EVs, no damage. */
const canBattle = (m) => Boolean(m) && m.isEgg !== true && m.hp > 0;

function findNextHealthyIndex(team, excludeIdx = -1) {
  return team.findIndex((m, idx) => idx !== excludeIdx && canBattle(m));
}

/** EV yield of a defeated species: what the data says (`evYield`), without it the highest base stat(s), +1 / +2 / +3 by base-stat total (<450 / <530 / ≥530). */
export function getEvYield(species) {
  if (species?.evYield) return { ...species.evYield };
  const base = species?.baseStats;
  if (!base) return {};
  const bst = STAT_KEYS.reduce((sum, k) => sum + (Number(base[k]) || 0), 0);
  const amount = bst >= 530 ? 3 : bst >= 450 ? 2 : 1;
  const top = Math.max(...STAT_KEYS.map((k) => Number(base[k]) || 0));
  const yieldMap = {};
  for (const k of STAT_KEYS) if ((Number(base[k]) || 0) === top) yieldMap[k] = amount;
  return yieldMap;
}

/**
 * Adds `yieldMap` EVs to `mon` (252 per stat, 510 total). Recomputes stats when something changed;
 * a fainted Pokémon stays fainted and a living one only gains the HP its max HP grew by.
 * Returns the EVs actually added (empty object when nothing changed).
 */
export function applyEvGain(db, mon, yieldMap) {
  const gained = {};
  if (!mon || !yieldMap) return gained;
  mon.evs = normalizeEvs(mon.evs);
  let total = STAT_KEYS.reduce((sum, k) => sum + mon.evs[k], 0);
  for (const k of STAT_KEYS) {
    const want = Math.max(0, Math.floor(Number(yieldMap[k]) || 0));
    const add = Math.min(want, EV_STAT_MAX - mon.evs[k], EV_TOTAL_MAX - total);
    if (add <= 0) continue;
    mon.evs[k] += add;
    total += add;
    gained[k] = add;
  }
  if (!Object.keys(gained).length) return gained;
  const species = getSpecies(db, mon.key);
  if (!species) return gained;
  const oldMax = mon.maxHp ?? mon.stats?.hp ?? 0;
  const stats = calcStats(species, mon.level, statIvs(mon) || {}, mon.evs, statNature(mon), db?.rules);
  mon.stats = stats;
  mon.maxHp = stats.hp;
  if ((mon.hp ?? 0) <= 0) mon.hp = 0;
  else mon.hp = clamp(mon.hp + Math.max(0, stats.hp - oldMax), 1, stats.hp);
  return gained;
}

/** Gives EVs to the living participants (or the first living party member) of the region party. Never in dev mode. */
function awardEnemyFaintEvs(db, battle, defeatedEnemy, regionState, caughtUid) {
  if (battle?.devMode === true || regionState?.devMode === true) return;
  if (!regionState || !Array.isArray(regionState.party)) return;
  const yieldMap = getEvYield(getSpecies(db, defeatedEnemy?.key));
  if (!Object.keys(yieldMap).length) return;
  const participants = Array.isArray(battle.participants) && battle.participants.length ? new Set(battle.participants) : null;
  const firstLivingIdx = regionState.party.findIndex(canBattle);
  const sharing = expShareOn(regionState);
  regionState.party.forEach((mon, i) => {
    if (!canBattle(mon) || mon.uid === caughtUid) return;
    if (!sharing && (participants ? !participants.has(mon.uid) : i !== firstLivingIdx)) return;
    // Power items: +8 to their stat on top of the usual yield (252 / 510 caps in applyEvGain).
    const base = { ...yieldMap };
    const power = POWER_ITEMS.has(mon.heldItem) ? db.items?.[mon.heldItem]?.numbers : null;
    if (mon.heldItem === 'macho-brace') for (const k of Object.keys(base)) base[k] *= 2;
    const own = power?.ev_stat ? { ...yieldMap, [power.ev_stat]: (yieldMap[power.ev_stat] || 0) + (power.ev_bonus || 8) } : base;
    if (hasPokerus(mon)) for (const k of Object.keys(own)) own[k] *= 2;
    const gained = applyEvGain(db, mon, own);
    if (Object.keys(gained).length) {
      if (!Array.isArray(battle.evGains)) battle.evGains = [];
      battle.evGains.push({ uid: mon.uid, gained });
    }
  });
}

// About one line of the talk window on a phone, counted in Hangul letters (Latin letters, digits and spaces are half as wide).
const BENCH_LINE = 25;
const textWidth = (s) => [...s].reduce((w, ch) => w + (ch >= '가' && ch <= '힣' ? 1 : 0.55), 0);

/** `120` when every one of them got the same EXP, else `84~120`. */
export function expRange(values) {
  const [low, high] = [Math.min(...values), Math.max(...values)];
  return low === high ? `${high}` : `${low}~${high}`;
}

/** Exp. Share: one line for everyone who only watched, level-ups included (two lines of the talk window at most). */
function benchExpText(gains) {
  const exp = expRange(gains.map((g) => g.expGained));
  const said = `나머지 포켓몬은 경험치를 ${exp}${exp.includes('~') ? '' : '씩'} 얻었다!`;
  const up = gains.filter((g) => g.leveledUp);
  if (!up.length) return said;
  const names = `${withJosa(up.map((g) => `${g.nameKo} Lv.${g.newLevel}`).join(', '), '으로', '로')} 올랐다!`;
  if (up.length === 1 || (up.length <= 3 && textWidth(names) <= BENCH_LINE)) return `${said} ${names}`;
  return `${said} ${up[0].nameKo} 외 ${up.length - 1}마리의 레벨이 올랐다!`;
}

/** `caughtUid`: caught just now and in the party already; it gains nothing from its own catch. */
function awardEnemyFaintExp(db, battle, defeatedEnemy, regionState, events, caughtUid = null) {
  syncPlayerTeamToRegion(battle, regionState);
  if (battle.noGain) return;
  // Developer mode never grants EXP, so no level-up, move or evolution can follow either.
  if (battle.devMode === true || regionState?.devMode === true) return;
  awardEnemyFaintEvs(db, battle, defeatedEnemy, regionState, caughtUid);
  // Eggs and the one just caught are left out of the EXP share (the party list itself is never reordered).
  const party = Array.isArray(regionState?.party) ? regionState.party : [];
  const sharing = party.filter((m) => m?.isEgg !== true && !(caughtUid && m?.uid === caughtUid));
  const expView = sharing.length < party.length ? { ...regionState, party: sharing } : regionState;
  const expRes = grantExpToParty(db, expView, defeatedEnemy, battle.participants);
  pullNewStatsIntoBattleMon(db, regionState, battle);
  battle.expGains.push(...expRes.gains);
  const bench = expRes.gains.filter((g) => g.bench && g.expGained > 0);
  // A single one waiting is told by name, like the fighters.
  const together = bench.length > 1;
  for (const g of expRes.gains) {
    if (g.bench && (together || g.expGained <= 0)) continue;
    let txt = `${withJosa(g.nameKo, '은', '는')} 경험치 ${withJosa(String(g.expGained), '을', '를')} 얻었다!`;
    if (g.leveledUp) txt += ` 레벨이 ${withJosa(String(g.newLevel), '으로', '로')} 올랐다!`;
    // The on-field mon's EXP bar fills along with its line (wrapping once per level gained).
    const onField = getActive(battle, 'player')?.uid === g.uid;
    pushEvent(events, battle, onField ? {
      type: 'exp',
      side: 'player',
      value: g,
      text: txt,
      expFrom: expPctAt(g.growthRate, g.oldLevel, g.oldExp, db.rules),
      expPct: expPctAt(g.growthRate, g.newLevel, g.newExp, db.rules),
      levelsGained: g.newLevel - g.oldLevel,
      level: g.newLevel,
    } : {
      type: 'text',
      side: 'player',
      value: g,
      text: txt,
    });
  }
  if (together) pushEvent(events, battle, { type: 'text', side: 'player', value: bench, text: benchExpText(bench) });
}

/** Amulet Coin / Luck Incense on anyone who took part: money is doubled. */
function prizeTimes(battle, regionState) {
  return (battle.participants || []).some((uid) => {
    const mon =
      battle.playerSide.team.find((m) => m.uid === uid) ||
      regionState?.party?.find((m) => m.uid === uid);
    return mon?.heldItem === 'amulet-coin' || mon?.heldItem === 'luck-incense';
  }) ? 2 : 1;
}

function computePrizeMoney(battle, regionState) {
  if (battle.noGain) return 0;
  if (battle.kind !== 'trainer' && battle.kind !== 'boss') return 0;
  const mult = battle.enemyTrainer?.prizeMult ?? 4;
  const maxLv = Math.max(1, ...battle.enemySide.team.map((m) => m.level || 1));
  return mult * 4 * maxLv * prizeTimes(battle, regionState);
}

/** The coins Pay Day left on the ground (`battle.payDay`) are picked up after a win. */
function pickUpCoins(battle, regionState, events) {
  if (!battle.payDay || battle.noGain || !regionState) return;
  const coins = Math.min(65535, battle.payDay * prizeTimes(battle, regionState));
  regionState.money = (regionState.money || 0) + coins;
  battle.coins = coins;
  pushEvent(events, battle, { type: 'text', side: 'player', text: `${withJosa(regionState.playerName || '트레이너', '은', '는')} 흩어진 동전 ${coins.toLocaleString('ko-KR')}원을 주웠다!` });
}

/** The trainer's next Pokémon takes the place of the fainted one. */
/** How a battle opens: the trainer sends out a Pokémon (a wild one is already there), then we send out ours. */
export function openingEvents(battle) {
  const foe = getActive(battle, 'enemy');
  const ours = getActive(battle, 'player');
  const events = [];
  if (battle.enemyTrainer && foe) {
    pushEvent(events, battle, {
      type: 'switch', side: 'enemy', value: battle.enemySide.activeIdx,
      text: `${withJosa(trainerLabel(battle.enemyTrainer), '은', '는')} ${withJosa(shownName(foe), '을', '를')} 내보냈다!`,
    });
  }
  if (ours && !battle.showPlayerTrainer) {
    pushEvent(events, battle, { type: 'switch', side: 'player', value: battle.playerSide.activeIdx, text: `가랏! ${shownName(ours)}!` });
  }
  return events;
}

function sendNextEnemy(db, battle, idx, events) {
  const next = battle.enemySide.team[idx];
  putOnIllusion(db, battle, 'enemy', idx);
  switchInMon(db, battle, 'enemy', idx, events, `${withJosa(trainerLabel(battle.enemyTrainer), '은', '는')} ${withJosa(shownName(next), '을', '를')} 내보냈다!`);
}

/** Asked only in an ordinary trainer battle, with our Pokémon still standing and another one able to take its place. */
function canAskSwitch(battle) {
  const { team, activeIdx } = battle.playerSide;
  return (battle.kind === 'trainer' || battle.kind === 'boss') && !battle.special && !battle.noGain && !battle.pivot
    && team[activeIdx]?.hp > 0 && findNextHealthyIndex(team, activeIdx) !== -1;
}

/** The question while `battle.askSwitch` (`{ next }` = index of the Pokémon about to come out) is open. */
export function askSwitchLine(battle) {
  const next = battle.enemySide.team[battle.askSwitch.next];
  return `${withJosa(trainerLabel(battle.enemyTrainer), '은', '는')} ${withJosa(shownName(next), '을', '를')} 내보내려 하고 있다. 포켓몬을 교체하시겠습니까?`;
}

/** `mon` fell: it is its ordinary self again, and the weather that hung on it is over. */
function leaveForm(battle, mon, events) {
  revertMon(mon);
  shedBattleForm(mon);
  dropStrongWeather(battle, events, [battle.playerSide, battle.enemySide].some((side) => !side.team.some(canBattle)));
}

function checkFaintsAndOutcome(db, battle, regionState, events) {
  if (battle.outcome) return true;

  settleItems(db, battle, events);
  releaseChoiceLocks(battle);
  syncSkyDrop(battle, events);
  syncNeutralizingGas(db, battle, events);
  syncForecast(db, battle, events);
  const pActive = getActive(battle, 'player');
  const eActive = getActive(battle, 'enemy');

  for (const side of [battle.playerSide, battle.enemySide]) if (side.team[side.activeIdx]?.hp <= 0) side.fellTurn = battle.turn;
  // While the switch question is open the fainted opponent stays on the field; it was already counted.
  if (eActive && eActive.hp <= 0 && !battle.askSwitch && battle.nextFoe == null) {
    pushEvent(events, battle, {
      type: 'faint',
      side: 'enemy',
      hp: 0,
      maxHp: eActive.maxHp,
      text: `${withJosa(monLabel(eActive, 'enemy'), '은', '는')} 쓰러졌다!`,
    });
    leaveForm(battle, eActive, events);
    awardEnemyFaintExp(db, battle, eActive, regionState, events);

    const nextE = findNextHealthyIndex(battle.enemySide.team, battle.enemySide.activeIdx);
    if (nextE !== -1 && battle.turnState?.hold) {
      battle.nextFoe = nextE;
    } else if (nextE !== -1 && battle.turnState?.ask && canAskSwitch(battle)) {
      battle.askSwitch = { next: nextE };
    } else if (nextE !== -1) {
      sendNextEnemy(db, battle, nextE, events);
      if (battle.enemySide.team[nextE].hp <= 0) return checkFaintsAndOutcome(db, battle, regionState, events);
    } else if (battle.playerSide.team.some(canBattle)) { // the last of both at once is a draw, and a draw is lost (as in Platinum), whoever fell first
      battle.outcome = 'win';
      battle.prizeMoney = computePrizeMoney(battle, regionState);
      if (regionState) {
        regionState.money = (regionState.money || 0) + battle.prizeMoney;
        regionState.battlesWon = (regionState.battlesWon || 0) + 1;
      }
      pickUpCoins(battle, regionState, events);
      const foe = battle.enemyTrainer;
      const prize = `상금 ${battle.prizeMoney.toLocaleString('ko-KR')}원을 받았다!`;
      pushEvent(events, battle, {
        type: 'win',
        value: battle.prizeMoney,
        text: foe
          ? `${withJosa(trainerLabel(foe), '과', '와')}의 승부에서 이겼다!`
          : battle.prizeMoney > 0 ? prize : '', // a wild one that fell needs no more words
      });
      if (foe?.outro) {
        // The beaten trainer walks back onto the field for a last word.
        battle.foeBack = true;
        pushEvent(events, battle, { type: 'trainer', side: 'enemy', speaker: foe.nameKo || '', text: foe.outro });
      }
      if (foe && battle.prizeMoney > 0) pushEvent(events, battle, { type: 'text', side: 'player', text: prize });
      return true;
    }
  }

  if (pActive && pActive.hp <= 0 && !battle.forcedSwitch) { // not twice: `endTurn` looks again after the one that fell
    // Ours fell in the same turn: no question, both sides replace.
    if (battle.askSwitch) {
      const { next } = battle.askSwitch;
      battle.askSwitch = null;
      sendNextEnemy(db, battle, next, events);
    }
    pushEvent(events, battle, {
      type: 'faint',
      side: 'player',
      hp: 0,
      maxHp: pActive.maxHp,
      text: `${withJosa(monLabel(pActive, 'player'), '은', '는')} 쓰러졌다!`,
    });
    leaveForm(battle, pActive, events);
    const nextP = findNextHealthyIndex(battle.playerSide.team, battle.playerSide.activeIdx);
    if (nextP !== -1) {
      battle.forcedSwitch = true;
      pushEvent(events, battle, {
        type: 'text',
        side: 'player',
        prompt: true, // a question for the player, not a line of the turn: the board that answers it comes at once
        text: '다음에 내보낼 포켓몬을 골라 주세요!',
      });
    } else {
      battle.outcome = 'lose';
      pushEvent(events, battle, {
        type: 'lose',
        text: (battle.noGain || battle.special?.softLoss) && battle.enemyTrainer
          ? `${withJosa(trainerLabel(battle.enemyTrainer), '과', '와')}의 승부에서 졌다…`
          : `${withJosa(regionState?.playerName || '트레이너', '은', '는')} 눈앞이 깜깜해졌다!`,
      });
      return true;
    }
  }

  return false;
}

/** What lasts one turn only (Protect, Spiky Shield, Endure, a flinch) is over on both sides. */
function clearTurnVolatiles(battle) {
  for (const { volatile: v } of [battle.playerSide, battle.enemySide]) {
    v.protect = false;
    v.guard = null;
    v.spikyShield = false;
    v.flinch = false;
    v.endure = false;
    v.roosted = false;
  }
}

/**
 * Every paid turn ends here, also one in which ours fell: weather, poison and the counters go on, and only then is the next one asked for.
 * What happens to the foe meanwhile counts (its last Pokémon may fall: the battle is won and nobody has to be picked).
 */
function endTurn(db, battle, regionState, events) {
  if (battle.outcome) return;
  const at = battle.forcedSwitch ? events.findLastIndex((e) => e.prompt) : -1;
  const ask = at < 0 ? null : events.splice(at, 1)[0];
  if (ask) battle.log.splice(battle.log.lastIndexOf(ask.text), 1);
  runEndOfTurn(db, battle, events);
  checkFaintsAndOutcome(db, battle, regionState, events);
  turnState(battle).hold = false;
  if (battle.nextFoe != null) {
    const next = battle.nextFoe;
    battle.nextFoe = null;
    if (!battle.outcome) {
      if (battle.turnState.ask && canAskSwitch(battle)) battle.askSwitch = { next };
      else {
        sendNextEnemy(db, battle, next, events);
        battle.enemySide.volatile.enteredTurn = battle.turn;
        battle.enemySide.volatile.turnsActive = 1; // as before for the AI: its first-turn moves are for the lead
        checkFaintsAndOutcome(db, battle, regionState, events);
      }
    }
  }
  if (battle.outcome) battle.forcedSwitch = false;
  else if (ask) pushEvent(events, battle, ask);
}

/**
 * Effect after effect in the order of the games, each for the faster Pokémon first. Nothing goes on once a side has nobody left,
 * except that the weather and the end of a Perish Song reach `both`.
 */
function runEndOfTurn(db, battle, events) {
  if (battle.outcome) return;

  clearTurnVolatiles(battle);
  const [mine, theirs] = ['player', 'enemy'].map((sn) => calcEffectiveSpeed(battle, sn));
  const order = (battle.trickRoomTurns > 0 ? mine > theirs : mine < theirs) ? ['enemy', 'player'] : ['player', 'enemy'];
  const over = () => order.some((sn) => !getSide(battle, sn).team.some(canBattle));
  const each = (step, { both = false } = {}) => {
    const done = over();
    for (const sideName of order) {
      const mon = getActive(battle, sideName);
      if (mon?.hp > 0 && !(both ? done : over())) step(mon, sideName, getSide(battle, sideName).volatile, withJosa(monLabel(mon, sideName), '은', '는'));
    }
  };
  const part = (mon, n) => Math.max(1, Math.floor(mon.maxHp / n));
  const hurt = (mon, sideName, n, text) => dealDamageWithSurvival(battle, sideName, part(mon, n), events, { ignoreSash: true, text });
  const heal = (mon, sideName, amount, text) => {
    const value = Math.min(mon.maxHp - mon.hp, amount);
    if (value <= 0 || healBlocked(battle, sideName)) return;
    mon.hp += value;
    pushEvent(events, battle, { type: 'heal', side: sideName, value, hp: mon.hp, maxHp: mon.maxHp, text });
  };

  // 1. The weather: on the turn it ends it does nothing any more. (Gen 9: snow hurts nobody.) The place's own (Route 228's sandstorm) never runs out.
  let blowing = Boolean(battle.weather);
  if (battle.weather && !battle.strongWeather && battle.weather !== battle.baseWeather) {
    battle.weatherTurns = Math.max(0, (battle.weatherTurns || 1) - 1);
    if (battle.weatherTurns === 0) {
      const gone = WEATHER_OFF_KO[battle.weather] || '';
      battle.weather = null;
      blowing = false;
      pushEvent(events, battle, { type: 'weather', value: null, text: gone });
      if (battle.baseWeather) startBaseWeather(battle, events, true);
    }
  }
  if (blowing) {
    each((mon, sideName, v, L) => {
      const weather = effectiveWeather(battle);
      const types = monTypes(db, battle, sideName);
      // Underground or underwater, no storm reaches a Pokémon.
      const sheltered = ['ground', 'water'].includes(v.semiInvuln);
      if (weather === 'sand' && !sheltered && !['sand-veil', 'sand-rush', 'sand-force', 'overcoat'].includes(mon.ability)
        && !['rock', 'ground', 'steel'].some((t) => types.includes(t))) hurt(mon, sideName, 16, `${L} 모래바람에 피해를 입었다!`);
      if (weather === 'hail' && !sheltered && !['ice-body', 'snow-cloak', 'overcoat', 'magic-guard'].includes(mon.ability) && !types.includes('ice')) {
        hurt(mon, sideName, 16, `${L} 싸라기눈에 피해를 입었다!`);
      }
      if (mon.ability === 'ice-body' && isSnowy(weather)) heal(mon, sideName, part(mon, 16), `${L} 아이스바디로 체력을 회복했다!`);
      if (mon.ability === 'rain-dish' && weather === 'rain') heal(mon, sideName, part(mon, 16), `${L} 젖은접시로 체력을 회복했다!`);
      if (mon.ability === 'dry-skin' && weather === 'rain') heal(mon, sideName, part(mon, 8), `${L} 건조피부로 체력을 회복했다!`);
      if (weather === 'sun' && ['solar-power', 'dry-skin'].includes(mon.ability)) hurt(mon, sideName, 8, `${L} ${mon.ability === 'solar-power' ? '선파워로' : '건조피부로'} 피해를 입었다!`);
    }, { both: true });
  }

  // 3, 4. What was foreseen, then what was wished for.
  for (const sideName of order) {
    const side = getSide(battle, sideName);
    const mon = getActive(battle, sideName);
    const L = withJosa(monLabel(mon, sideName), '은', '는');
    if (side.future && --side.future.turns <= 0) {
      const { damage, type, ko = '미래예지' } = side.future;
      side.future = null;
      const eff = mon.hp > 0 && !over() ? moveEffectiveness(db, battle, sideName, type) : 0;
      if (mon.hp > 0 && !over()) {
        pushEvent(events, battle, { type: 'text', side: sideName, text: `${L} ${ko}의 공격을 받았다!` });
        if (eff === 0 || (mon.ability === 'wonder-guard' && eff <= 1)) pushEvent(events, battle, { type: 'text', side: sideName, text: `${monLabel(mon, sideName)}에게는 효과가 없는 것 같다…` });
        else {
          dealDamageWithSurvival(battle, sideName, Math.max(1, Math.floor(damage * eff)), events, {
            effectiveness: eff, crit: false, text: eff >= 2 ? '효과가 굉장했다!' : eff < 1 ? '효과가 별로인 듯하다…' : '', textAfter: true,
          });
        }
      }
    }
  }
  for (const sideName of order) {
    const side = getSide(battle, sideName);
    const mon = getActive(battle, sideName);
    if (!side.wish || --side.wish.turns > 0) continue;
    const { amount, from } = side.wish;
    side.wish = null;
    if (mon.hp > 0 && !over()) heal(mon, sideName, amount, `${from || '포켓몬'}의 희망사항이 이루어졌다! 체력을 회복했다!`);
  }

  // 5. Grassy Terrain, the abilities that cure, Leftovers and Black Sludge
  each((mon, sideName, v, L) => {
    if (battle.terrain === 'grassy' && isGrounded(db, battle, sideName)) heal(mon, sideName, part(mon, 16), `${L} 그래스필드에서 체력을 회복했다!`);
    if (mon.status && ((mon.ability === 'hydration' && effectiveWeather(battle) === 'rain') || (mon.ability === 'shed-skin' && Math.random() < 1 / 3))) {
      mon.status = null;
      mon.sleepTurns = mon.toxCounter = 0;
      pushEvent(events, battle, { type: 'status', side: sideName, value: null, hp: mon.hp, maxHp: mon.maxHp,
        text: `${L} ${mon.ability === 'hydration' ? '촉촉바디로' : '탈피로'} 상태 이상이 나았다!` });
    }
    const item = activeItem(mon);
    if (item === 'black-sludge' && !monTypes(db, battle, sideName).includes('poison')) hurt(mon, sideName, 8, `${L} 검은오물 때문에 피해를 입었다!`);
    else if (item === 'black-sludge' || item === 'leftovers') heal(mon, sideName, part(mon, 16), `${L} ${item === 'leftovers' ? '먹다남은음식으로' : '검은오물로'} 체력을 회복했다!`);
  });
  // 6, 7. Aqua Ring and Ingrain
  for (const source of ['aquaRing', 'ingrain']) {
    each((mon, sideName, v, L) => {
      if (v[source]) heal(mon, sideName, rooted(mon, part(mon, 16)), `${L} 체력을 회복했다!`);
    });
  }
  // 8. Leech Seed
  each((mon, sideName) => {
    const side = getSide(battle, sideName);
    if (side.volatile.leechSeed && getActive(battle, oppSideName(sideName))?.hp > 0) { // nobody there to feed: nothing is drained
      const oppName = oppSideName(sideName);
      const opp = getActive(battle, oppName);
      const chip = Math.max(1, Math.floor(mon.maxHp / 8));
      const dealt = dealDamageWithSurvival(battle, sideName, chip, events, {
        ignoreSash: true,
        text: `씨뿌리기가 ${monLabel(mon, sideName)}의 체력을 빼앗는다!`,
      });
      if (dealt > 0 && opp?.hp > 0 && mon.ability === 'liquid-ooze') {
        dealDamageWithSurvival(battle, oppSideName(sideName), dealt, events, {
          ignoreSash: true, text: `${withJosa(monLabel(opp, oppSideName(sideName)), '은', '는')} 해감액을 흡수했다!`,
        });
      } else if (opp && opp.hp > 0 && opp.hp < opp.maxHp && !healBlocked(battle, oppName)) {
        const gained = Math.min(opp.maxHp - opp.hp, rooted(opp, dealt));
        opp.hp += gained;
        if (gained > 0) pushEvent(events, battle, {
          type: 'heal', side: oppName, value: gained, hp: opp.hp, maxHp: opp.maxHp,
          text: `${withJosa(monLabel(opp, oppName), '은', '는')} 씨뿌리기로 체력을 회복했다!`,
        });
      }
    }
  });
  // 9, 10. Poison, then burns
  each((mon, sideName, v, L) => {
    if (mon.status !== 'psn' && mon.status !== 'tox') return;
    if (mon.ability === 'poison-heal') heal(mon, sideName, part(mon, 8), `${L} 포이즌힐로 체력을 회복했다!`);
    else if (mon.status === 'psn') hurt(mon, sideName, 8, `${L} 독 피해를 입었다!`);
    else {
      mon.toxCounter = Math.min(15, (mon.toxCounter || 0) + 1);
      dealDamageWithSurvival(battle, sideName, part(mon, 16) * mon.toxCounter, events, { ignoreSash: true, text: `${L} 맹독 피해를 입었다!` });
    }
  });
  each((mon, sideName, v, L) => {
    if (mon.status === 'brn') hurt(mon, sideName, mon.ability === 'heatproof' ? 32 : 16, `${L} 화상 피해를 입었다!`);
  });
  // 11, 12, 13. Nightmare, Curse, the binding moves
  each((mon, sideName, v, L) => {
    if (!v.nightmare) return;
    if (mon.status !== 'slp') v.nightmare = false;
    else hurt(mon, sideName, 4, `${L} 악몽에 시달리고 있다!`);
  });
  each((mon, sideName, v, L) => {
    if (v.curse) hurt(mon, sideName, 4, `${L} 저주로 피해를 입었다!`);
  });
  each((mon, sideName, v, L) => {
    if (!(v.bound > 0)) return;
    if (!(getActive(battle, oppSideName(sideName))?.hp > 0)) { // the one that held it is down
      Object.assign(v, { bound: 0, boundKo: null });
      return;
    }
    v.bound -= 1;
    if (v.bound > 0) hurt(mon, sideName, v.boundPart || 8, `${L} ${v.boundKo || '조이기'}의 피해를 입었다!`);
    else {
      pushEvent(events, battle, { type: 'text', side: sideName, text: `${L} ${v.boundKo || '조이기'}에서 풀려났다!` });
      v.boundKo = null;
    }
  });

  // 15 to 24. What keeps a Pokémon from something, Yawn and Perish Song
  for (const sideName of order) {
    const v = getSide(battle, sideName).volatile;
    const mon = getActive(battle, sideName);
    const says = (text) => { if (mon.hp > 0) pushEvent(events, battle, { type: 'text', side: sideName, text }); };
    const L = withJosa(monLabel(mon, sideName), '은', '는');
    if (v.taunt > 0 && --v.taunt === 0) says(`${monLabel(mon, sideName)}의 도발 효과가 풀렸다!`);
    if (v.encore > 0 && --v.encore === 0) {
      v.encoreMove = null;
      says(`${monLabel(mon, sideName)}의 앙코르 상태가 풀렸다!`);
    }
    if (v.disable > 0 && --v.disable === 0) {
      v.disableMove = null;
      says(`${monLabel(mon, sideName)}의 사슬묶기가 풀렸다!`);
    }
    if (v.magnetRise > 0) v.magnetRise -= 1;
    if (v.telekinesis > 0) v.telekinesis -= 1;
    if (healBlocked(battle, sideName) && --v.healBlock === 0) says(`${L} 다시 회복할 수 있게 되었다!`);
    if (mon.embargo > 0 && --mon.embargo === 0) says(`${L} 다시 도구를 쓸 수 있게 되었다!`);
    if (v.throatChop > 0) v.throatChop -= 1;
    if (v.laserFocus > 0) v.laserFocus -= 1;
    if (v.lockOn > 0) v.lockOn -= 1;
    v.turnsActive = (v.turnsActive || 0) + 1;
    v.activeTurns = (v.activeTurns || 0) + 1;
  }
  each((mon, sideName, v) => {
    if (v.yawn > 0 && --v.yawn === 0 && !mon.status) applyStatus(db, battle, sideName, 'slp', events);
  });
  each((mon, sideName, v) => {
    if (!(v.perish > 0)) return;
    v.perish -= 1;
    pushEvent(events, battle, { type: 'text', side: sideName, text: `${monLabel(mon, sideName)}의 멸망 카운트가 ${withJosa(String(v.perish), '이', '가')} 되었다!` });
    if (v.perish === 0) selfKnockOut(battle, sideName, events);
  }, { both: true });

  // 26, 27. Walls and winds, the terrain, the rooms
  for (const sideName of order) {
    const s = getSide(battle, sideName).screens;
    for (const k of Object.keys(SCREEN_OFF_KO)) {
      if (s[k] > 0 && --s[k] === 0) pushEvent(events, battle, { type: 'text', side: sideName, text: SCREEN_OFF_KO[k](sideKo(sideName)) });
    }
  }
  if (battle.terrainTurns > 0 && --battle.terrainTurns === 0) setTerrain(battle, null, events);
  for (const [key, label] of Object.entries(ROOM_EFFECTS)) {
    if (battle[key] > 0 && --battle[key] === 0) {
      pushEvent(events, battle, { type: 'text', text: `${label}의 효과가 사라졌다!` });
      if (key === 'magicRoomTurns') syncMagicRoom(battle);
    }
  }

  // 28. What comes last: abilities, then the items that hurt or make ill
  each((mon, sideName, v, L) => {
    if (mon.ability === 'speed-boost' && v.enteredTurn !== battle.turn) applyStatStage(battle, sideName, 'spe', 1, events);
    if (mon.status === 'slp' && getActive(battle, oppSideName(sideName))?.hp > 0 && getActive(battle, oppSideName(sideName)).ability === 'bad-dreams') {
      hurt(mon, sideName, 8, `${L} 나이트메어에 시달리고 있다!`);
    }
  });
  for (const sn of order) {
    const mon = getActive(battle, sn);
    const other = getActive(battle, oppSideName(sn));
    if (mon?.ability !== 'pickup' || mon.hp <= 0 || mon.heldItem ||
        other?.consumedTurn !== battle.turn || !other.consumedItem) continue;
    if (!isWildBattle(battle)) rememberItem(mon, sn);
    holdItem(mon, other.consumedItem, other.consumedLent);
    delete other.consumedItem;
    pushEvent(events, battle, { type: 'text', side: sn,
      text: `${withJosa(monLabel(mon, sn), '이', '가')} ${withJosa(db.items?.[mon.heldItem]?.nameKo || '도구', '을', '를')} 주웠다!` });
    checkHpBerry(battle, sn, events);
    checkStatusBerry(battle, sn, events);
  }

  // Harvest: the eaten berry grows back, always in the sun and else half of the time.
  for (const sn of order) {
    const mon = getActive(battle, sn);
    if (mon?.ability !== 'harvest' || mon.hp <= 0 || mon.heldItem || !mon.consumedItem?.endsWith('-berry')) continue;
    if (effectiveWeather(battle) !== 'sun' && Math.random() < 0.5) continue;
    holdItem(mon, mon.consumedItem, mon.consumedLent);
    delete mon.consumedItem;
    pushEvent(events, battle, { type: 'text', side: sn, text: `${withJosa(monLabel(mon, sn), '은', '는')} ${withJosa(db.items?.[mon.heldItem]?.nameKo || '나무열매', '을', '를')} 수확했다!` });
    checkHpBerry(battle, sn, events);
    checkStatusBerry(battle, sn, events);
  }

  // Moody: one stat rises sharply, another one falls.
  for (const sn of order) {
    const mon = getActive(battle, sn);
    if (mon?.ability !== 'moody' || mon.hp <= 0) continue;
    const { stages } = getSide(battle, sn);
    const pick = (list) => list[Math.floor(Math.random() * list.length)];
    const up = pick(MOODY_STATS.filter((k) => (stages[k] || 0) < 6));
    const down = pick(MOODY_STATS.filter((k) => k !== up && (stages[k] || 0) > -6));
    sayAbility(db, battle, sn, events);
    if (up) applyStatStage(battle, sn, up, 2, events);
    if (down) applyStatStage(battle, sn, down, -1, events);
  }

  // Toxic / Flame Orb: the holder's own item sets the ailment at the end of the turn (usual immunities apply).
  for (const sideName of order) {
    const mon = getActive(battle, sideName);
    const status = mon ? STATUS_ORBS[activeItem(mon)] : null;
    if (!status || mon.hp <= 0 || mon.status) continue;
    applyStatus(db, battle, sideName, status, events, db.items?.[mon.heldItem]?.nameKo);
  }
  each((mon, sideName, v, L) => {
    if (activeItem(mon) === 'sticky-barb') hurt(mon, sideName, 8, `${L} 끈적끈적바늘 때문에 피해를 입었다!`);
  });
  if (!over()) for (const sn of order) syncZenMode(db, battle, sn, events);
}

/* ------------------------------------------------------------------ */
/* Enemy AI                                                            */
/* ------------------------------------------------------------------ */

/**
 * How clever the opponent plays: 0 wild · 1 ordinary trainer · 2 rival (early) / villain commander ·
 * 3 Gym Leader / late rival / Cyrus · 4 Elite Four & Champion.
 */
export function enemyAiTier(battle) {
  if (!battle || battle.kind === 'wild' || battle.kind === 'wildBoss') return 0;
  const t = battle.enemyTrainer || {};
  if (Number.isInteger(t.aiTier) && t.aiTier >= 0 && t.aiTier <= 4) return t.aiTier;
  const role = t.role || '';
  if (role === 'champion' || role === 'elite_four') return 4;
  if (role === 'leader') return 3;
  if (role === 'rival') {
    const maxLv = Math.max(0, ...(battle.enemySide?.team || []).map((m) => m?.level || 0));
    return maxLv >= 40 ? 3 : 2;
  }
  if (isVillainRole(role)) return t.boss === true || /boss|cyrus/.test(String(t.id || '')) ? 3 : 2;
  if (t.boss === true) return 3;
  if (battle.kind === 'boss') return 2;
  return 1;
}

const AI_NOISE = [70, 40, 25, 15, 10];

function abilityBlocksMove(target, move, grounded) {
  const t = move.type;
  return (
    (target.ability === 'soundproof' && move.flags?.includes('sound')) ||
    (t === 'ground' && !grounded && target.ability === 'levitate') ||
    takesIn(target.ability, t, move)
  );
}

/** Expected damage of `move` from `sideName` on the current foe (no crit, average roll, expected hits). */
export function estimateMoveDamage(db, battle, sideName, move) {
  const { team, activeIdx, volatile: v } = getSide(battle, oppSideName(sideName));
  const guise = team[activeIdx]?.illusion;
  if (!guise || v.typeOverride) return expectedDamage(db, battle, sideName, move);
  // Nobody knows yet who stands there: weighed against the types of the one it looks like.
  const kept = v.typeOverride;
  v.typeOverride = [...looksOf(db, guise.key).types];
  try {
    return expectedDamage(db, battle, sideName, move);
  } finally {
    v.typeOverride = kept;
  }
}

function expectedDamage(db, battle, sideName, move) {
  const target = getActive(battle, oppSideName(sideName));
  const type = resolveMoveType(battle, move, db, sideName);
  if (type !== move.type) move = { ...move, type };
  if (!target || (!ignoresAbility(getActive(battle, sideName)) && abilityBlocksMove(target, move, isGrounded(db, battle, oppSideName(sideName))))) return { damage: 0, eff: 0 };
  if (weatherStops(battle, move, move.type)) return { damage: 0, eff: 0 };
  if (move.slug === 'synchronoise' && !sharesType(db, battle)) return { damage: 0, eff: 0 };
  if (move.slug === 'sky-drop' && weightOf(db, target, getActive(battle, sideName)) >= SKY_DROP_KG) return { damage: 0, eff: 0 };
  if (wonderGuarded(db, battle, sideName, move)) return { damage: 0, eff: 0 };
  if (terrainGuards(db, battle, sideName, move) || (move.slug === 'poltergeist' && !target.heldItem)) return { damage: 0, eff: 0 };
  // Upper Hand is a guess: worth something only against a Pokémon that has an attack to go first with.
  const guess = move.slug === 'upper-hand' ? 0.25 : 1;
  if (guess < 1 && !target.moves.some((x) => x.pp > 0 && getMoveData(db, x.slug)?.category !== 'status' && movePriority(db, battle, oppSideName(sideName), x.slug) > 0)) return { damage: 0, eff: 0 };
  const calc = computeDamage(db, battle, sideName, move, { crit: false, fixedRandom: 0.92 });
  let dmg = calc.damage || 0;
  if (calc.eff === 0) return { damage: 0, eff: 0 };
  if (move.slug === 'last-resort' && !lastResortReady(getActive(battle, sideName), getSide(battle, sideName))) return { damage: 0, eff: calc.eff };
  if (!calc.fixed) {
    const mh = move.multihit;
    if (Array.isArray(mh)) dmg *= mh[0] === 2 && mh[1] === 5 ? 3 : (mh[0] + mh[1]) / 2;
    else if (typeof mh === 'number') dmg *= mh;
    else if (bondsTwice(getActive(battle, sideName), move)) dmg *= 1.25;
    const held = db.items?.[activeItem(getActive(battle, sideName))];
    if (gemFits(held, move)) dmg *= held.numbers.gem_mult;
  } else if (bondsTwice(getActive(battle, sideName), move)) dmg *= 2;
  return { damage: Math.floor(dmg * guess), eff: calc.fixed ? 1 : calc.eff };
}

/** The types the trainer believes ours to have. */
function seenTypes(db, battle) {
  const guise = getActive(battle, 'player')?.illusion;
  return guise && !battle.playerSide.volatile.typeOverride ? looksOf(db, guise.key).types : monTypes(db, battle, 'player');
}

/** Best type effectiveness of `attacker`'s damaging moves against the types `defTypes`. */
function bestMoveEffAgainst(db, attacker, defTypes) {
  let best = 0;
  for (const slot of attacker?.moves || []) {
    const m = getMoveData(db, slot.slug);
    if (!m || m.category === 'status' || !(m.power > 0) || slot.pp <= 0) continue;
    best = Math.max(best, getTypeEffectiveness(m.type, defTypes, db.rules));
  }
  return best;
}

/** Is a status move pointless right now (already applied, immune, maxed …)? */
function statusMoveUseless(db, battle, m) {
  const enemy = getActive(battle, 'enemy');
  const player = getActive(battle, 'player');
  const eS = battle.enemySide;
  const pS = battle.playerSide;
  const pv = pS.volatile;
  const pTypes = seenTypes(db, battle);
  const vsFoe = !['self', 'allySide', 'all', 'allyTeam', 'adjacentAllyOrSelf', 'foeSide', 'adjacentAlly', 'allies'].includes(m.target);
  if (DOUBLES_ONLY_MOVES.has(m.slug) || SIDE_GUARDS[m.slug] || m.slug === 'splash' || m.slug === 'celebrate') return true;
  if (vsFoe && subBlocks(battle, 'enemy', m)) return true;
  if (terrainGuards(db, battle, 'enemy', m)) return true;
  const shield = ignoresAbility(enemy) ? null : player.ability;
  if (vsFoe && (m.flags || []).includes('powder') && (pTypes.includes('grass') || shield === 'overcoat')) return true;
  if (shield === 'magic-bounce' && (m.flags || []).includes('reflectable')) return true;
  if (vsFoe && takesIn(shield, resolveMoveType(battle, m, db, 'enemy'), m)) return true;
  if (vsFoe && enemy.ability === 'prankster' && pTypes.includes('dark')) return true;
  switch (m.slug) {
    case 'transform': return Boolean(enemy.preTransform || player.preTransform || enemy.illusion || player.illusion || pv.substituteHp > 0 || pv.semiInvuln);
    case 'laser-focus': return eS.volatile.laserFocus > 0;
    case 'gastro-acid': return !player.ability || ['multitype', 'zen-mode'].includes(player.ability);
    case 'toxic-thread': return isStatusImmune(db, player, 'psn', pTypes) && (pS.stages.spe || 0) <= -6;
    case 'gravity': return battle.gravityTurns > 0;
    case 'water-sport': return battle.waterSportTurns > 0 || !pTypes.includes('fire');
    case 'mud-sport': return battle.mudSportTurns > 0 || !pTypes.includes('electric');
    case 'foresight': case 'odor-sleuth': return pv.foresight || !(pTypes.includes('ghost') || (pS.stages.eva || 0) > 0);
    case 'miracle-eye': return pv.miracleEye || !(pTypes.includes('dark') || (pS.stages.eva || 0) > 0);
    case 'magic-room': return battle.magicRoomTurns > 0 || !activeItem(player);
    case 'embargo': return player.embargo > 0 || !activeItem(player);
    case 'heal-block': return pv.healBlock > 0;
    case 'nightmare': return player.status !== 'slp' || pv.nightmare;
    case 'lucky-chant': return eS.screens.luckyChant > 0;
    case 'refresh': return !['brn', 'psn', 'tox', 'par'].includes(enemy.status);
    case 'camouflage': return monTypes(db, battle, 'enemy').join() === (TERRAIN_TYPE[battle.terrain] || 'normal');
    case 'speed-swap': return calcEffectiveSpeed(battle, 'enemy') >= calcEffectiveSpeed(battle, 'player');
    case 'captivate': return !opposites(enemy, player) || player.ability === 'oblivious' || (pS.stages.spa || 0) <= -6;
    case 'mirror-move': return !getMoveData(db, pv.lastMove)?.flags?.includes('mirror');
    case 'assist': return eS.team.filter((x) => x && !x.isEgg).length < 2;
    case 'me-first': return calcEffectiveSpeed(battle, 'enemy') <= calcEffectiveSpeed(battle, 'player');
    case 'electric-terrain': case 'misty-terrain': case 'grassy-terrain': case 'psychic-terrain': return battle.terrain === m.slug.split('-')[0];
    case 'imprison': return eS.volatile.imprison || !enemy.moves.some(x => player.moves.some(y => x.slug === y.slug));
    case 'magnetic-flux': return !['plus', 'minus'].includes(enemy.ability);
    case 'flower-shield': return !monTypes(db, battle, 'enemy').includes('grass');
    case 'healing-wish': case 'lunar-dance': return enemy.hp * 3 > enemy.maxHp ||
      !eS.team.some((x, i) => i !== eS.activeIdx && canBattle(x) && (x.hp < x.maxHp || x.status));
    case 'recycle': return enemy.heldItem || !enemy.consumedItem;
    case 'mimic': case 'conversion-2': return !pv.lastMove;
    case 'sketch': return !pv.lastMove || enemy.moves.some((x) => x.slug === pv.lastMove) || Boolean(getMoveData(db, pv.lastMove)?.flags?.includes('nosketch'));
    case 'psycho-shift': return !enemy.status || isStatusImmune(db, player, enemy.status, pTypes) || pS.screens.safeguard > 0;
    case 'memento': return enemy.hp * 4 > enemy.maxHp;
    case 'lunar-blessing': return !enemy.status && enemy.hp === enemy.maxHp;
    case 'taunt': return pv.taunt > 0;
    case 'encore': return !pv.lastMove || pv.encore > 0;
    case 'disable': return !pv.lastMove || pv.disable > 0;
    case 'spite': return !pv.lastMove;
    case 'torment': return pv.torment;
    case 'yawn': return pv.yawn > 0 || Boolean(player.status) || pS.screens.safeguard > 0;
    case 'attract': return Boolean(pv.attract) || !player.gender || !enemy.gender || player.gender === 'genderless' || player.gender === enemy.gender;
    case 'mean-look': case 'block': case 'spider-web': return pv.cantEscape || battle.kind !== 'wild';
    case 'curse': return monTypes(db, battle, 'enemy').includes('ghost') ? pv.curse || enemy.hp * 2 <= enemy.maxHp : eS.stages.atk >= 6;
    case 'haze': return positiveStages(pS.stages) === 0;
    case 'roar': case 'whirlwind': return battle.kind === 'wildBoss' || (battle.kind === 'wild' ? player.level > enemy.level : !pS.team.some((x, i) => i !== pS.activeIdx && canBattle(x)));
    case 'safeguard': return eS.screens.safeguard > 0;
    case 'heal-bell': case 'aromatherapy': return !eS.team.some((x) => x && x.hp > 0 && x.status);
    case 'substitute': return eS.volatile.substituteHp > 0 || enemy.hp * 4 <= enemy.maxHp;
    case 'belly-drum': return enemy.hp * 2 <= enemy.maxHp || eS.stages.atk >= 6;
    case 'stealth-rock': return pS.hazards.stealthRock;
    case 'spikes': return pS.hazards.spikes >= 3;
    case 'toxic-spikes': return pS.hazards.toxicSpikes >= 2;
    case 'sticky-web': return pS.hazards.stickyWeb;
    case 'wish': return Boolean(eS.wish) || enemy.hp >= enemy.maxHp;
    case 'stockpile': return eS.volatile.stockpile >= 3;
    case 'swallow': return !eS.volatile.stockpile || enemy.hp >= enemy.maxHp;
    case 'magnet-rise': return eS.volatile.magnetRise > 0;
    case 'telekinesis': return (pS.volatile.telekinesis || 0) > 0;
    case 'bestow': return !enemy.heldItem || Boolean(player.heldItem);
    case 'soak': return pTypes.length === 1 && pTypes[0] === 'water';
    case 'heal-pulse': case 'teleport': case 'perish-song': case 'destiny-bond': case 'lock-on': case 'mind-reader':
    case 'psych-up': case 'power-swap': case 'guard-swap': case 'heart-swap': case 'trick': case 'switcheroo': case 'copycat': case 'sleep-talk':
      return m.slug === 'sleep-talk' ? enemy.status !== 'slp' : m.slug === 'heal-pulse' || m.slug === 'teleport' ? true : false;
    default: break;
  }
  if (m.volatileStatus === 'focusenergy') return eS.volatile.focusEnergy;
  if (m.volatileStatus === 'leechseed') return pv.leechSeed || pTypes.includes('grass');
  if (m.volatileStatus === 'confusion' && !m.boosts) return pv.confusion > 0 || player.ability === 'own-tempo' || pS.screens.safeguard > 0;
  if (m.volatileStatus === 'confusion' && m.boosts) return pv.confusion > 0 || pS.screens.safeguard > 0;
  if (m.volatileStatus === 'aquaring') return eS.volatile.aquaRing;
  if (m.volatileStatus === 'ingrain') return eS.volatile.ingrain;
  if (m.weather) return Boolean(battle.strongWeather) || normalizeWeather(m.weather) === battle.weather;
  if (SCREEN_MOVES.has(m.slug)) {
    const key = { reflect: 'reflect', 'light-screen': 'lightScreen', 'aurora-veil': 'auroraVeil', mist: 'mist', tailwind: 'tailwind' }[m.slug];
    return eS.screens[key] > 0 || (m.slug === 'aurora-veil' && !isSnowy(effectiveWeather(battle)));
  }
  if (m.status) {
    if (player.status || pS.screens.safeguard > 0) return true;
    if (isStatusImmune(db, player, m.status, pTypes)) return true;
    if ((m.type === 'electric' || m.slug === 'thunder-wave') && moveEffectiveness(db, battle, 'player', m.type) === 0) return true;
    return false;
  }
  if (m.slug === 'rest') return enemy.hp >= enemy.maxHp;
  if (m.heal || HEAL_MOVES_WEATHER.has(m.slug)) return enemy.hp >= enemy.maxHp;
  const self = m.selfBoosts || (m.boosts && ['self', 'allies'].includes(m.target) ? m.boosts : null);
  if (self) return Object.entries(self).every(([k, d]) => (d > 0 ? (eS.stages[stageKey(k)] || 0) >= 6 : false));
  if (m.boosts) {
    if (player.ability === 'clear-body' || player.ability === 'white-smoke' || pS.screens.mist > 0) return true;
    if (shield === 'contrary' || (shield === 'big-pecks' && Object.keys(m.boosts).every((k) => k === 'def'))) return true;
    return Object.entries(m.boosts).every(([k, d]) => (d < 0 ? (pS.stages[stageKey(k)] || 0) <= -6 : (pS.stages[stageKey(k)] || 0) >= 6));
  }
  return false;
}

/** Score of one usable move for the enemy (higher = better). */
function scoreEnemyMove(db, battle, entry, tier, ctx) {
  const m = entry.move;
  const enemy = getActive(battle, 'enemy');
  const player = getActive(battle, 'player');
  const eS = battle.enemySide;
  const hpRatio = enemy.hp / Math.max(1, enemy.maxHp);

  if (m.category !== 'status') {
    if (FIRST_TURN_MOVES.has(m.slug) && (eS.volatile.movedCount || 0) > 0) return -100;
    if (m.slug === 'dream-eater' && player.status !== 'slp') return -100;
    if (m.slug === 'spit-up' && !(eS.volatile.stockpile > 0)) return -100;
    if (m.slug === 'snore' && enemy.status !== 'slp') return -100;
    if (['bide', 'counter', 'mirror-coat', 'metal-burst', 'comeuppance'].includes(m.slug)) return tier >= 2 && hpRatio > 0.5 ? 25 : 5;
    const est = estimateMoveDamage(db, battle, 'enemy', m);
    if (est.damage <= 0) return -100;
    const frac = Math.min(1, est.damage / Math.max(1, player.hp));
    let score = 40 + 100 * frac;
    const lethal = est.damage >= player.hp;
    if (lethal) score += tier === 0 ? 50 : 120;
    if (lethal && movePriority(db, battle, 'enemy', m.slug) > 0) score += 40;
    if (est.eff >= 2 && tier >= 1) score += 10;
    if (m.accuracy != null && m.accuracy !== true) score *= Math.min(1, m.accuracy / 100);
    if ((m.flags || []).includes('charge') && !((m.slug === 'solar-beam' || m.slug === 'solar-blade') && effectiveWeather(battle) === 'sun')) score *= 0.6;
    if ((m.flags || []).includes('recharge') && !lethal) score *= 0.75;
    if (SELF_KO_MOVES.has(m.slug) && !(hpRatio < 0.3 || lethal)) score -= 80;
    if (m.slug === 'final-gambit' && !lethal) score -= 80;
    if (m.slug === 'steel-beam' && enemy.ability !== 'magic-guard' && !lethal) score -= hpRatio <= 0.5 ? 80 : 30;
    if (m.recoil && hpRatio < 0.25 && !lethal) score -= 20;
    if (m.slug === 'sucker-punch') score *= 0.75;
    if (m.slug === 'focus-punch' && player.status !== 'slp') score *= 0.4;
    if (FUTURE_MOVES.has(m.slug)) score = battle.playerSide.future ? -100 : score * 0.6;
    if ((m.priority || 0) < 0) score -= 10;
    return score;
  }

  if (statusMoveUseless(db, battle, m)) return -100;
  if (m.slug === 'transform' || m.slug === 'sketch') return 90;
  // Healing
  if (m.heal || m.slug === 'rest' || HEAL_MOVES_WEATHER.has(m.slug) || m.slug === 'swallow' || m.slug === 'wish') {
    if (hpRatio < 0.35) return tier >= 2 ? 130 : 95;
    if (hpRatio < 0.55) return tier >= 2 ? 70 : 50;
    return -20;
  }
  let v = 30;
  if (m.status) v = m.status === 'slp' ? 75 : m.status === 'tox' ? 62 : 58;
  else if (m.volatileStatus === 'confusion') v = 50;
  else if (m.slug === 'taunt') v = player.moves?.some((s) => getMoveData(db, s.slug)?.category === 'status') ? 45 : 15;
  else if (m.slug === 'haze' || m.slug === 'roar' || m.slug === 'whirlwind') v = positiveStages(battle.playerSide.stages) >= 2 ? 80 : (battle.kind === 'wild' ? -40 : 10);
  else if (m.volatileStatus === 'leechseed') v = 55;
  else if (['stealth-rock', 'spikes', 'toxic-spikes', 'sticky-web'].includes(m.slug)) v = battle.playerSide.team.filter(canBattle).length > 1 ? 45 : 5;
  else if (PROTECT_VOLATILES.has(m.volatileStatus)) v = eS.volatile.lastMove === m.slug ? -40 : 15;
  else if (m.selfBoosts || (m.boosts && ['self', 'allies'].includes(m.target))) {
    const b = m.selfBoosts || m.boosts;
    const maxStage = Math.max(...Object.keys(b).map((k) => eS.stages[stageKey(k)] || 0));
    v = hpRatio > 0.6 ? 48 - 18 * Math.max(0, maxStage) : 5;
  } else if (m.boosts) {
    const minStage = Math.min(...Object.keys(m.boosts).map((k) => battle.playerSide.stages[stageKey(k)] || 0));
    v = 35 + 12 * Math.min(0, minStage);
  } else if (SCREEN_MOVES.has(m.slug)) v = hpRatio > 0.6 ? 50 : 10;
  else if (m.slug === 'perish-song' || m.slug === 'destiny-bond' || m.slug === 'grudge') v = hpRatio < 0.3 ? 40 : 5;
  else if (m.slug === 'substitute') v = hpRatio > 0.7 ? 35 : 0;
  else if (m.slug === 'belly-drum') v = hpRatio > 0.8 ? 40 : 0;

  // Status moves are a first-turn tool: later turns, repeats and a possible KO all push toward attacking.
  if ((eS.volatile.turnsActive || 0) > 0) v *= tier >= 2 ? 0.75 : 0.6;
  v -= 25 * (eS.volatile.statusStreak || 0);
  if (eS.volatile.lastMove === m.slug) v -= 30;
  if (ctx.canKO && tier >= 1) v -= 80;
  return v;
}

function chooseEnemyMove(db, battle) {
  const enemy = getActive(battle, 'enemy');
  const player = getActive(battle, 'player');
  const enemySide = battle.enemySide;
  if (!enemy || !player) return { moveIdx: -1, moveSlug: 'struggle', slot: null };

  const forced = forcedMoveOf(battle, 'enemy', db);
  if (forced) {
    const idx = enemy.moves.findIndex((s) => s.slug === forced.slug);
    return { moveIdx: idx, moveSlug: forced.slug, slot: idx >= 0 ? enemy.moves[idx] : null, forced: true };
  }

  const usable = usableMoves(db, battle, 'enemy');
  const available = enemy.moves
    .map((slot, idx) => ({ slot, idx, move: getMoveData(db, slot.slug) }))
    .filter((entry) => entry.move && usable.includes(entry.slot));

  if (available.length === 0) {
    return { moveIdx: -1, moveSlug: 'struggle', slot: null };
  }

  const tier = enemyAiTier(battle);
  const ctx = {
    canKO: available.some((e) => e.move.category !== 'status' && estimateMoveDamage(db, battle, 'enemy', e.move).damage >= player.hp),
  };
  const noise = AI_NOISE[tier] ?? 25;
  let bestScore = -Infinity;
  let best = available[0];
  for (const entry of available) {
    const score = scoreEnemyMove(db, battle, entry, tier, ctx) + Math.random() * noise;
    if (score > bestScore) {
      bestScore = score;
      best = entry;
    }
  }
  enemySide.volatile.statusStreak = best.move.category === 'status' ? (enemySide.volatile.statusStreak || 0) + 1 : 0;
  return { moveIdx: best.idx, moveSlug: best.slot.slug, slot: best.slot };
}

/** Can `slot` of the trainer's Pokémon at `idx` hurt ours at all? */
function hurts(db, battle, idx, slot) {
  const m = getMoveData(db, slot.slug);
  if (!m || m.category === 'status' || !(slot.pp > 0)) return false;
  if (['bide', 'counter', 'mirror-coat', 'metal-burst', 'comeuppance'].includes(m.slug)) return true;
  const side = battle.enemySide;
  const view = idx === side.activeIdx ? battle : { ...battle, enemySide: { ...side, activeIdx: idx, volatile: {}, stages: {} } };
  if (m.ohko) return m.type && getTypeEffectiveness(m.type, seenTypes(db, battle), db.rules) > 0;
  return estimateMoveDamage(db, view, 'enemy', m).damage > 0;
}

/**
 * Best bench Pokémon for the enemy to bring in (-1 = none). `any` (U-turn) takes the best healthy one;
 * otherwise only a Pokémon that the player's moves do not hit super-effectively.
 */
function pickEnemySwitchTarget(db, battle, any = false, mustHurt = false) {
  const side = battle.enemySide;
  const player = getActive(battle, 'player');
  const playerTypes = seenTypes(db, battle);
  let best = -1;
  let bestScore = -Infinity;
  side.team.forEach((m, i) => {
    if (i === side.activeIdx || !canBattle(m) || (mustHurt && !m.moves.some((s) => hurts(db, battle, i, s)))) return;
    const types = ownTypes(db, m);
    const threat = bestMoveEffAgainst(db, player, types);
    if (!any && threat >= 2) return;
    const offense = bestMoveEffAgainst(db, m, playerTypes);
    const score = offense * 10 - threat * 15 + (m.hp / Math.max(1, m.maxHp)) * 10 + m.level * 0.2;
    if (score > bestScore) {
      bestScore = score;
      best = i;
    }
  });
  return best;
}

const ENEMY_HEAL_AMOUNTS = Object.freeze({
  potion: 20,
  'super-potion': 60,
  'hyper-potion': 120,
});

/**
 * Enemy turn decision: move (scored), a heal item for strong trainers when HP is low (limited stock),
 * or a switch-out for Gym Leaders and stronger when the matchup is clearly bad.
 */
function chooseEnemyAction(db, battle) {
  const { ok, key } = canMega(db, null, battle, 'enemy');
  if (!ok) return pickEnemyAction(db, battle);
  // It weighs its moves as what it is about to become.
  const view = viewMega(db, battle, 'enemy', key);
  const choice = pickEnemyAction(db, view);
  battle.enemySide.volatile.statusStreak = view.enemySide.volatile.statusStreak;
  return choice;
}

function pickEnemyAction(db, battle) {
  const enemy = getActive(battle, 'enemy');
  const player = getActive(battle, 'player');
  const tier = enemyAiTier(battle);
  const forced = forcedMoveOf(battle, 'enemy');
  if (!forced && enemy && enemy.hp > 0 && player && tier >= 1) {
    const hpRatio = enemy.hp / Math.max(1, enemy.maxHp);
    // What the trainer carries (Platinum's own lists): a stat item right after coming out, a cure for an ailment, a potion when low.
    if (Array.isArray(battle.enemyHealItems) && battle.enemyHealItems.length > 0 && !(enemy.embargo > 0)) {
      const now = battle.enemyHealItems.find((slug) => {
        const item = db.items[slug] || {};
        if (item.statBoost) return !(battle.enemySide.volatile.movedCount > 0) && !battle.enemySide.volatile.boosted;
        return !item.healHp && !item.healPct && curesStatus(item, enemy.status);
      });
      if (now) return { healItem: now, moveIdx: -1, moveSlug: null, slot: null };
      const threshold = tier >= 3 ? 0.3 : 0.25;
      const chance = tier >= 4 ? 0.9 : tier >= 3 ? 0.8 : 0.6;
      const lethalNow = enemy.moves.some((s) => {
        const mv = getMoveData(db, s.slug);
        return s.pp > 0 && mv && mv.category !== 'status' && estimateMoveDamage(db, battle, 'enemy', mv).damage >= player.hp;
      }) && calcEffectiveSpeed(battle, 'enemy') > calcEffectiveSpeed(battle, 'player');
      if (hpRatio < threshold && !lethalNow && (hpRatio < 0.15 || Math.random() < chance)) {
        const potion = battle.enemyHealItems.find((slug) => db.items[slug]?.healHp || db.items[slug]?.healPct);
        if (potion) return { healItem: potion, moveIdx: -1, moveSlug: null, slot: null };
      }
    }
    // Switching out of a bad matchup (Gym Leaders, late rival, Elite Four, Champion)
    const maxSwitches = tier >= 4 ? 3 : 2;
    if (tier >= 3 && (battle.enemySwitches || 0) < maxSwitches && hpRatio > 0.35 && canEscapeOrSwitch(db, battle, 'enemy')) {
      const myTypes = monTypes(db, battle, 'enemy');
      const useless = !enemy.moves.some((s) => hurts(db, battle, battle.enemySide.activeIdx, s));
      if (useless || battle.enemySide.volatile.perish === 1) {
        const idx = pickEnemySwitchTarget(db, battle, true, useless);
        if (idx !== -1) return { switchTo: idx, moveIdx: -1, moveSlug: null, slot: null };
      }
      const threat = bestMoveEffAgainst(db, player, myTypes);
      const offense = bestMoveEffAgainst(db, enemy, seenTypes(db, battle));
      if (threat >= 2 && offense <= 1 && !(enemy.megaKey && battle.megaUsed?.enemy) && Math.random() < (tier >= 4 ? 0.6 : 0.45)) {
        const idx = pickEnemySwitchTarget(db, battle, false);
        if (idx !== -1) return { switchTo: idx, moveIdx: -1, moveSlug: null, slot: null };
      }
    }
  }
  return chooseEnemyMove(db, battle);
}

function useEnemyItem(db, battle, itemSlug, events) {
  const enemy = getActive(battle, 'enemy');
  battle.enemyHealItems.splice(battle.enemyHealItems.indexOf(itemSlug), 1);
  if (!enemy || enemy.hp <= 0) return;
  const full = itemSlug === 'max-potion' || itemSlug === 'full-restore';
  const amount = full ? enemy.maxHp : (ENEMY_HEAL_AMOUNTS[itemSlug] ?? 20);
  const trainerName = trainerLabel(battle.enemyTrainer);
  const itemNameKo = db?.items?.[itemSlug]?.nameKo || itemSlug;
  pushEvent(events, battle, {
    type: 'text',
    side: 'enemy',
    text: `${withJosa(trainerName, '은', '는')} ${withJosa(itemNameKo, '을', '를')} 사용했다!`,
  });
  const item = db?.items?.[itemSlug] || {};
  if (item.statBoost) {
    battle.enemySide.volatile.boosted = true;
    for (const [stat, delta] of Object.entries(item.statBoost)) applyStatStage(battle, 'enemy', stat, delta, events, false);
    return;
  }
  if (!item.healHp && !item.healPct) {
    clearAilment(enemy, 'enemy', battle, events);
    return;
  }
  const actual = Math.min(enemy.maxHp - enemy.hp, amount);
  enemy.hp += actual;
  let cured = false;
  if (itemSlug === 'full-restore' && (enemy.status || battle.enemySide.volatile.confusion)) {
    battle.enemySide.volatile.confusion = 0;
    enemy.status = null;
    enemy.sleepTurns = 0;
    enemy.toxCounter = 0;
    cured = true;
    pushEvent(events, battle, { type: 'status', side: 'enemy', value: null });
  }
  pushEvent(events, battle, {
    type: 'heal',
    side: 'enemy',
    value: actual,
    hp: enemy.hp,
    maxHp: enemy.maxHp,
    text: cured
      ? `${monLabel(enemy, 'enemy')}의 체력과 상태 이상이 회복되었다!`
      : `${monLabel(enemy, 'enemy')}의 체력이 회복되었다!`,
  });
}

/** The one in disguise and whoever faces it: neither lays a hand on the other. */
const isVeiled = (battle) => Boolean(battle.disguise) && battle.devMode !== true;

function runEnemyAction(db, battle, choice, events) {
  turnState(battle).moved.enemy = true;
  if (isVeiled(battle)) {
    pushEvent(events, battle, { type: 'text', side: 'enemy', text: `${getActive(battle, 'enemy').nickname}: 물러가라... 물러가라...` });
    return;
  }
  if (choice.healItem) useEnemyItem(db, battle, choice.healItem, events);
  else if (choice.switchTo != null) {
    const prev = getActive(battle, 'enemy');
    const next = battle.enemySide.team[choice.switchTo];
    if (!prev || prev.hp <= 0 || !canBattle(next)) return;
    battle.enemySwitches = (battle.enemySwitches || 0) + 1;
    const tName = trainerLabel(battle.enemyTrainer);
    pushEvent(events, battle, { type: 'text', side: 'enemy', text: `${withJosa(tName, '은', '는')} ${withJosa(shownName(prev), '을', '를')} 불러들였다!` });
    putOnIllusion(db, battle, 'enemy', choice.switchTo);
    switchInMon(db, battle, 'enemy', choice.switchTo, events, `${withJosa(tName, '은', '는')} ${withJosa(shownName(next), '을', '를')} 내보냈다!`);
  } else executeMove(db, battle, 'enemy', choice.moveSlug, choice.slot, events);
}

function movePriority(db, battle, sideName, moveSlug) {
  const glide = moveSlug === 'grassy-glide' && battle.terrain === 'grassy' && isGrounded(db, battle, sideName) ? 1 : 0;
  const move = getMoveData(db, moveSlug);
  const prank = move?.category === 'status' && getActive(battle, sideName)?.ability === 'prankster' ? 1 : 0;
  return (move?.priority ?? 0) + glide + prank;
}

export function storeCaughtMon(regionState, caughtMon) {
  if (!regionState) return 'party';
  if (!Array.isArray(regionState.party)) regionState.party = [];
  if (regionState.party.length < PARTY_CAPACITY) {
    regionState.party.push(caughtMon);
    return 'party';
  }
  storeMonInPC(regionState, caughtMon);
  return 'pc';
}

/** What is said when the ball opens again: the closer it was, the more it hurts. The shakes themselves are only shown. */
export const brokeFreeLine = (shakes, name) => [
  `${withJosa(name, '이', '가')} 볼을 곧바로 뿌리치고 나왔다!`,
  `앗, ${withJosa(name, '이', '가')} 금세 볼에서 빠져나왔다!`,
  `잡히는가 싶더니 ${withJosa(name, '이', '가')} 볼에서 튀어나왔다!`,
][shakes] || `아깝다! ${withJosa(name, '을', '를')} 거의 다 잡았는데!`;

export const boxedLine = (name) => `지닌 포켓몬이 가득해서 ${withJosa(name, '을', '를')} PC 박스로 보냈다.`;

const moonLines = new WeakMap();
/** Does a Moon Stone evolve anyone of this family, before or after it? (Moon Ball) */
function inMoonStoneLine(db, key) {
  const { species } = db.pokedex;
  if (!moonLines.has(species)) {
    const line = new Set(Object.values(species).filter((sp) => sp.evolutions?.some((e) => e.item === 'moon-stone')).map((sp) => String(sp.key)));
    for (let size = 0; size !== line.size;) {
      size = line.size;
      for (const sp of Object.values(species)) for (const e of sp.evolutions || []) {
        if (line.has(String(sp.key))) line.add(String(e.toKey));
        else if (line.has(String(e.toKey))) line.add(String(sp.key));
      }
    }
    moonLines.set(species, line);
  }
  return moonLines.get(species).has(String(key));
}

/** Kurt's Apricorn Balls, Gen 9 values: `{ bonus, flat }`; `flat` is added to the capture rate (Heavy Ball). Null = another ball. */
function apricornBall(db, battle, slug, target, species) {
  const me = getActive(battle, 'player');
  switch (slug) {
    case 'level-ball': return { bonus: me.level >= target.level * 4 ? 8 : me.level >= target.level * 2 ? 4 : me.level > target.level ? 2 : 1 };
    case 'lure-ball': return { bonus: battle.spotKind === 'rod' ? 4 : 1 };
    case 'moon-ball': return { bonus: inMoonStoneLine(db, target.key) ? 4 : 1 };
    case 'love-ball': {
      const pair = [me.gender, target.gender].sort().join('');
      return { bonus: pair === 'fm' && getSpecies(db, me.key)?.dexId === species?.dexId ? 8 : 1 };
    }
    case 'fast-ball': return { bonus: species?.baseStats.spe >= 100 ? 4 : 1 };
    case 'heavy-ball': {
      const kg = species?.weightKg ?? 100;
      return { bonus: 1, flat: kg < 100 ? -20 : kg < 200 ? 0 : kg < 300 ? 20 : 30 };
    }
    default: return null;
  }
}

function tryCatchBall(db, battle, itemSlug, regionState, events) {
  const item = db?.items?.[itemSlug];
  if (!item || item.pocket !== 'balls') {
    return { invalid: true, msg: '던질 수 있는 볼이 아니에요.' };
  }
  if (!battle.catchable) {
    return { invalid: true, msg: battle.enemyTrainer ? '트레이너의 포켓몬은 잡을 수 없어요!' : '이 포켓몬은 잡을 수 없어요!' };
  }
  const target = getActive(battle, 'enemy');
  if (String(target.key) === '493') {
    const msg = arceusLock(db, regionState);
    if (msg) return { invalid: true, msg };
  }
  const qty = regionState?.bag?.[itemSlug] || 0;
  if (qty <= 0) {
    return { invalid: true, msg: `${withJosa(item.nameKo || itemSlug, '이', '가')} 모자라요.` };
  }

  // Consume ball
  regionState.bag[itemSlug] = qty - 1;
  if (regionState.bag[itemSlug] <= 0) delete regionState.bag[itemSlug];

  const species = getSpecies(db, target.key);
  const targetTypes = species?.types || [];

  let caught = false;
  let shakes = 0;

  if (itemSlug === 'master-ball' || item.numbers?.guaranteed_catch) {
    caught = true;
    shakes = 4;
  } else {
    let ballBonus = 1;
    switch (itemSlug) {
      case 'great-ball': ballBonus = 1.5; break;
      case 'ultra-ball': ballBonus = 2.0; break;
      case 'quick-ball': ballBonus = battle.turn === 1 ? 5.0 : 1.0; break;
      case 'dusk-ball': ballBonus = isDarkBattle(battle) ? 3.0 : 1.0; break;
      case 'net-ball': ballBonus = targetTypes.some((t) => t === 'water' || t === 'bug') ? 3.5 : 1.0; break;
      case 'dive-ball': ballBonus = /water/i.test(`${battle.bg} ${battle.enemyGround}`) ? 3.5 : 1.0; break;
      case 'nest-ball': ballBonus = target.level < 30 ? Math.max(1, (41 - target.level) / 10) : 1.0; break;
      case 'repeat-ball': ballBonus = (regionState.pokedexCaught || []).includes(String(target.key)) ? 3.5 : 1.0; break;
      case 'timer-ball': ballBonus = Math.min(4.0, 1 + Math.max(0, battle.turn - 1) * (1229 / 4096)); break;
      default: ballBonus = item.ballBonus ?? 1.0; break;
    }
    const apricorn = apricornBall(db, battle, itemSlug, target, species);
    if (apricorn) ballBonus = apricorn.bonus;

    let statusBonus = 1.0;
    if (target.status === 'slp' || target.status === 'frz') statusBonus = 2.5;
    else if (target.status === 'par' || target.status === 'brn' || target.status === 'psn' || target.status === 'tox') statusBonus = 1.5;

    const baseRate = species?.captureRate ?? 45;
    const captureRate = apricorn?.flat ? clamp(baseRate + apricorn.flat, 1, 255) : baseRate;
    const maxHp = Math.max(1, target.maxHp);
    const curHp = clamp(target.hp, 1, maxHp);
    const lowLevel = target.level <= 13 ? (36 - 2 * target.level) / 10 : 1;
    const a = (((3 * maxHp - 2 * curHp) * captureRate * ballBonus) / (3 * maxHp)) * statusBonus * lowLevel;

    if (a >= 255) {
      caught = true;
      shakes = 4;
    } else {
      const b = Math.floor(65536 / Math.pow(255 / Math.max(1, a), 0.1875));
      for (let i = 0; i < 4; i++) {
        if (Math.floor(Math.random() * 65536) < b) shakes += 1;
        else break;
      }
      caught = shakes === 4;
    }
  }

  pushEvent(events, battle, {
    type: 'ball',
    side: 'enemy',
    ballSlug: itemSlug,
    shakes,
    caught,
    text: `${withJosa(item.nameKo || itemSlug, '을', '를')} 던졌다!`,
  });

  if (caught) {
    const caughtMon = clone(target);
    restoreTemporaryChanges(caughtMon);
    revertMon(caughtMon);
    delete caughtMon.primal;
    if (caughtMon.itemLent) loseItem(caughtMon); // back to its owner
    delete caughtMon.consumedLent;
    delete caughtMon.magicRoom;
    delete caughtMon.consumedItem;
    delete caughtMon.consumedTurn;
    delete caughtMon.unburden;
    delete caughtMon.ateBerry;
    delete caughtMon.timesHit;
    if (itemSlug === 'heal-ball' || item.healOnCatch) healMon(caughtMon);
    caughtMon.ball = itemSlug;
    if (item.numbers?.friendshipOnCatch) caughtMon.happiness = item.numbers.friendshipOnCatch; // Friend Ball
    const storedIn = storeCaughtMon(regionState, caughtMon);
    catchMon(db, regionState, caughtMon);
    settleBoost(regionState, caughtMon);
    pushEvent(events, battle, {
      type: 'caught',
      side: 'enemy',
      ballSlug: itemSlug,
      shakes,
      caught: true,
      value: { mon: caughtMon, storedIn },
      text: `신난다! ${withJosa(caughtMon.nickname, '을', '를')} 잡았다!`,
    });
    if (storedIn === 'pc') pushEvent(events, battle, { type: 'text', side: 'player', text: boxedLine(caughtMon.nickname) });
    awardEnemyFaintExp(db, battle, target, regionState, events, caughtMon.uid);
    battle.outcome = 'caught';
    if (regionState) regionState.battlesWon = (regionState.battlesWon || 0) + 1;
  } else {
    pushEvent(events, battle, {
      type: 'text',
      side: 'enemy',
      text: brokeFreeLine(shakes, target.nickname),
    });
  }

  return { invalid: false, caught, shakes };
}

/**
 * What an item does in a battle: 'ball' | 'flee' (wild only) | 'boost' (the Pokémon in battle) | 'side' (our whole side)
 * | 'revive' | 'heal' | 'pp' (one party member). null = only of use outside a battle (Repels, vitamins, mints…).
 */
export function battleItemKind(item) {
  if (!item) return null;
  if (item.pocket === 'balls') return 'ball';
  if (item.numbers?.wild_flee_guaranteed) return 'flee';
  if (item.statBoost || item.critBoost) return 'boost';
  if (item.mist) return 'side';
  if (item.revivePct) return 'revive';
  if (item.healHp || item.healPct || item.cures || curesLove(item)) return 'heal';
  if (item.ppRestore) return 'pp';
  return null;
}

/** The battle bag lists exactly these: nothing that can never work against this opponent. */
export function isBattleItem(battle, item) {
  const kind = battleItemKind(item);
  if (kind === 'ball') return battle?.catchable === true;
  if (kind === 'flee') return battle?.canRun === true;
  return kind !== null;
}

/** Items used on one party member of the player's choice. */
export const isTargetedBattleItem = (item) => ['revive', 'heal', 'pp'].includes(battleItemKind(item));

/** The red flute: nothing but a charmed heart. */
const curesLove = (item) => item?.numbers?.cure_status?.includes('attract') === true;
const curesStatus = (item, status) => Boolean(status && item.cures && (item.cures.includes('all') || item.cures.includes(status)));

/** Why nothing else can be chosen while the active one is in the middle of a move. */
const busyLine = (battle) => `${withJosa(shownName(getActive(battle, 'player')), '은', '는')} 지금 쓰던 기술을 멈출 수 없어요.`;

/** Why `itemSlug` cannot be used on party slot `partyIdx` right now ('' = it can). */
export function battleItemBlock(db, battle, itemSlug, partyIdx = null) {
  const item = db?.items?.[itemSlug];
  const kind = battleItemKind(item);
  if (!battle.devMode && busyWithMove(battle, 'player')) return busyLine(battle);
  if (battle.special?.noBag) return '이 시설에서는 가방을 쓸 수 없어요.';
  if (!kind) return `${withJosa(item?.nameKo || '그 도구', '은', '는')} 배틀에서 쓸 수 없어요.`;
  if (kind === 'ball') return '';
  if (kind === 'flee') return battle.canRun ? '' : '트레이너와의 배틀에서는 도망칠 수 없어요!';
  if (kind === 'side') return battle.playerSide.screens?.mist > 0 ? '이미 이펙트가드가 지켜 주고 있어요.' : '';
  const active = battle.playerSide.activeIdx;
  const idx = partyIdx ?? active;
  const mon = battle.playerSide.team[idx];
  if (!mon) return '누구에게 쓸지 골라 주세요.';
  if (mon.isEgg === true) return '알에게는 쓸 수 없어요.';
  const name = mon.nickname;
  const down = !(mon.hp > 0);
  if (idx === active && mon.embargo > 0) return `${name}에게는 금제 때문에 도구를 쓸 수 없어요.`;
  if (kind === 'boost') {
    if (idx !== active || down) return '지금 싸우고 있는 포켓몬에게만 쓸 수 있어요.';
    const stages = battle.playerSide.stages;
    const full = item.critBoost ? (stages.crit || 0) >= 3 : Object.keys(item.statBoost).every((stat) => (stages[stat] || 0) >= 6);
    return full ? `${name}의 능력은 더 오르지 않아요.` : '';
  }
  if (kind === 'revive') return down ? '' : `${withJosa(name, '은', '는')} 쓰러지지 않았어요.`;
  if (down) return `${withJosa(name, '은', '는')} 기절해 있어서 쓸 수 없어요.`;
  if (kind === 'heal') {
    const hurt = Boolean((item.healHp || item.healPct) && mon.hp < mon.maxHp);
    const dizzy = idx === active && Boolean(item.cures?.includes('all') || item.cures?.includes('confusion')) && battle.playerSide.volatile?.confusion > 0;
    const charmed = idx === active && curesLove(item) && Boolean(battle.playerSide.volatile?.attract);
    if (hurt || dizzy || charmed || curesStatus(item, mon.status)) return '';
    return item.healHp || item.healPct ? `${name}의 체력은 이미 가득해요.` : `${name}에게 써도 효과가 없어요.`;
  }
  return mon.moves.some((m) => m.pp < m.maxPp) ? '' : `${name}의 PP는 이미 가득해요.`;
}

/** Moves an ether-like item could refill on this Pokémon (indices), when one of them has to be chosen. */
export function battleItemMoves(item, mon) {
  if (battleItemKind(item) !== 'pp' || item.allMoves) return [];
  return mon.moves.map((m, i) => (m.pp < m.maxPp ? i : -1)).filter((i) => i >= 0);
}

const NOBODY_LINE = {
  revive: '기절한 포켓몬이 없어요.',
  pp: 'PP가 줄어든 포켓몬이 없어요.',
};

/**
 * What a tap on a battle item leads to: `{ why }` = nothing (say it), `{ partyIdx }` = use it now (null = no target),
 * `{ ask: true }` = the player picks who (and which move) gets it.
 */
export function battleItemPlan(db, battle, itemSlug) {
  const item = db?.items?.[itemSlug];
  if (!isTargetedBattleItem(item) || battle.special?.noBag) {
    const why = battleItemBlock(db, battle, itemSlug);
    return why ? { why } : { partyIdx: null };
  }
  // The reason is the same for all of them: not that nobody needs it.
  if (!battle.devMode && busyWithMove(battle, 'player')) return { why: busyLine(battle) };
  const kind = battleItemKind(item);
  const team = battle.playerSide.team;
  const takers = team.map((_, idx) => idx).filter((idx) => !battleItemBlock(db, battle, itemSlug, idx));
  if (!takers.length) {
    return { why: NOBODY_LINE[kind] || (item.healHp || item.healPct ? '체력을 회복할 포켓몬이 없어요.' : `지금은 ${withJosa(item.nameKo, '을', '를')} 써도 효과가 없어요.`) };
  }
  return { ask: true };
}

/** Played, not used up: the glass flutes that clear a confused head, wake a sleeper or cool a charmed heart. */
const LASTING_ITEMS = new Set(['yellow-flute', 'blue-flute', 'red-flute']);

function useBattleItem(db, battle, action, regionState, events) {
  const { itemSlug } = action;
  const item = db?.items?.[itemSlug];
  if (!item) return { invalid: true, msg: '없는 도구예요.' };
  const kind = battleItemKind(item);
  const targetIdx = action.partyIdx ?? battle.playerSide.activeIdx;
  const why = battleItemBlock(db, battle, itemSlug, targetIdx);
  if (why) return { invalid: true, msg: why };
  const qty = regionState?.bag?.[itemSlug] || 0;
  if (qty <= 0) return { invalid: true, msg: `가방에 ${withJosa(item.nameKo || itemSlug, '이', '가')} 없어요.` };
  if (!LASTING_ITEMS.has(itemSlug)) regionState.bag[itemSlug] = qty - 1;
  if (regionState.bag[itemSlug] <= 0) delete regionState.bag[itemSlug];

  if (kind === 'flee') {
    battle.outcome = 'ran';
    pushEvent(events, battle, {
      type: 'ran',
      text: `${withJosa(item.nameKo, '으로', '로')} 눈길을 끌고 무사히 도망쳤다!`,
    });
    return { invalid: false, fled: true };
  }

  const mon = battle.playerSide.team[targetIdx];
  // `bench`: the HUD on the field belongs to someone else.
  const where = targetIdx === battle.playerSide.activeIdx ? { side: 'player' } : { side: 'player', bench: true };

  if (item.statBoost) {
    for (const [stat, delta] of Object.entries(item.statBoost)) {
      applyStatStage(battle, 'player', stat, delta, events, false);
    }
    return { invalid: false };
  }

  if (item.critBoost) {
    battle.playerSide.stages.crit = clamp((battle.playerSide.stages.crit || 0) + item.critBoost, 0, 3);
    pushEvent(events, battle, {
      type: 'stat',
      side: 'player',
      text: `${withJosa(mon.nickname, '은', '는')} 급소를 노리기 쉬워졌다!`,
    });
    return { invalid: false };
  }

  if (kind === 'side') {
    battle.playerSide.screens.mist = 5;
    pushEvent(events, battle, {
      type: 'text',
      side: 'player',
      text: '이펙트가드로 능력이 떨어지지 않게 되었다!',
    });
    return { invalid: false };
  }

  if (kind === 'revive') {
    mon.hp = Math.max(1, Math.floor((mon.maxHp * item.revivePct) / 100));
    mon.status = null;
    mon.sleepTurns = 0;
    mon.toxCounter = 0;
    pushEvent(events, battle, {
      type: 'heal',
      ...where,
      value: mon.hp,
      hp: mon.hp,
      maxHp: mon.maxHp,
      text: `${withJosa(item.nameKo, '으로', '로')} ${withJosa(mon.nickname, '이', '가')} 기운을 차렸다!`,
    });
    return { invalid: false };
  }

  if (kind === 'heal') {
    if ((item.healHp || item.healPct) && mon.hp < mon.maxHp) {
      const healAmt = item.healPct ? Math.floor((mon.maxHp * item.healPct) / 100) : item.healHp;
      const actual = Math.min(mon.maxHp - mon.hp, healAmt);
      mon.hp += actual;
      pushEvent(events, battle, {
        type: 'heal', ...where, value: actual, hp: mon.hp, maxHp: mon.maxHp,
        text: `${withJosa(item.nameKo, '으로', '로')} ${mon.nickname}의 체력이 회복되었다!`,
      });
    }
    if (curesStatus(item, mon.status)) {
      const prev = mon.status;
      mon.status = null;
      mon.sleepTurns = 0;
      mon.toxCounter = 0;
      pushEvent(events, battle, {
        type: 'status',
        ...where,
        value: null,
        hp: mon.hp,
        maxHp: mon.maxHp,
        text: curedLine(mon.nickname, prev),
      });
    }
    if (!where.bench && (item.cures?.includes('all') || item.cures?.includes('confusion')) && battle.playerSide.volatile.confusion > 0) {
      battle.playerSide.volatile.confusion = 0;
      pushEvent(events, battle, { type: 'text', side: 'player', text: `${mon.nickname}의 혼란이 풀렸다!` });
    }
    if (!where.bench && curesLove(item) && battle.playerSide.volatile.attract) {
      battle.playerSide.volatile.attract = false;
      pushEvent(events, battle, { type: 'text', side: 'player', text: `${withJosa(mon.nickname, '은', '는')} 헤롱헤롱 상태에서 깨어났다!` });
    }
    return { invalid: false };
  }

  // PP: every move, or the chosen one (`moveIdx`; the emptiest when nothing was chosen).
  const low = mon.moves.filter((m) => m.pp < m.maxPp);
  const picked = mon.moves[action.moveIdx];
  const one = low.includes(picked) ? picked : low.reduce((a, b) => (b.pp / b.maxPp < a.pp / a.maxPp ? b : a));
  for (const slot of item.allMoves ? low : [one]) slot.pp = Math.min(slot.maxPp, slot.pp + item.ppRestore);
  pushEvent(events, battle, {
    type: 'text',
    side: 'player',
    text: item.allMoves ? `${mon.nickname}의 모든 기술의 PP가 회복되었다!`
      : `${mon.nickname}의 ${getMoveData(db, one.slug)?.nameKo || '기술'} PP가 회복되었다!`,
  });
  return { invalid: false };
}

/** What Pickup brings after a battle: the table slides one step up every ten levels (`rules.pickup`). */
export function rollPickup(table, level, roll = Math.floor(Math.random() * 100)) {
  if (!table) return null;
  const step = Math.min(9, Math.max(0, Math.floor((level - 1) / 10)));
  if (roll >= 98) return table.rare[step + (99 - roll)];
  return table.common[step + table.below.findIndex((n) => roll < n)];
}

/** Study points of one paid turn. */
const turnPrice = (db) => db.rules?.pointCosts?.battleTurn ?? 1;

function finalizeResult(db, battle, events, outcome, turnCost, regionState) {
  // Developer mode turns are always free (the caller never spends study points).
  const result = { battle, events, outcome, turnCost: battle.devMode === true || battle.disguise ? 0 : turnCost };
  if (outcome === 'win' || outcome === 'caught') {
    result.reward = {
      money: battle.prizeMoney || 0,
      expGains: battle.expGains || [],
    };
  }
  // The switch stays on for whoever came in only if it can do something with it.
  if (battle.megaQueued && (outcome || (getActive(battle, 'player')?.hp > 0 && !canMega(db, regionState, battle, 'player').ok))) battle.megaQueued = false;
  if (regionState) {
    if (battle.devMode === true) {
      normalizeDevPlayerSide(battle);
      refillDevBag(db, regionState);
    }
    if (outcome) {
      revertForms(battle);
      for (const mon of [...battle.playerSide.team, ...battle.enemySide.team]) {
        shedBattleForm(mon);
        delete mon.illusion;
      }
    }
    syncPlayerTeamToRegion(battle, regionState);
    if (outcome) {
      const said = ownOf(db).onBattleEnd?.(db, regionState, battle, outcome);
      if (said) pushEvent(events, battle, { type: 'text', side: 'player', text: said });
      keepTaken(battle, regionState);
      for (const slug of battle.loot || []) regionState.bag[slug] = (regionState.bag[slug] || 0) + 1;
      delete battle.loot;
      if (!battle.devMode && !battle.noGain && db.items?.honey && (outcome === 'win' || outcome === 'caught')) {
        for (const mon of regionState.party || []) {
          if (!mon || mon.isEgg || mon.heldItem || mon.ability !== 'honey-gather') continue;
          if (Math.random() >= Math.ceil(mon.level / 10) * 0.05) continue;
          mon.heldItem = 'honey';
          pushEvent(events, battle, { type: 'text', side: 'player',
            text: `${withJosa(mon.nickname, '이', '가')} 달콤한꿀을 모았다!` });
        }
        for (const mon of regionState.party || []) {
          if (!mon || mon.isEgg || mon.heldItem || mon.ability !== 'pickup' || Math.random() >= 0.1) continue;
          const found = rollPickup(db.rules?.pickup, mon.level);
          if (found?.startsWith('tm-')) {
            regionState.bag[found] = Math.min(999, (regionState.bag[found] || 0) + 1);
            pushEvent(events, battle, { type: 'text', side: 'player',
              text: `${withJosa(mon.nickname, '이', '가')} 기술머신 ${withJosa(db.moves[found.slice(3)].nameKo, '을', '를')} 주워 왔다!` });
            continue;
          }
          if (!db.items[found]) continue;
          mon.heldItem = found;
          pushEvent(events, battle, { type: 'text', side: 'player',
            text: `${withJosa(mon.nickname, '이', '가')} ${withJosa(db.items[found].nameKo, '을', '를')} 주워 왔다!` });
        }
      }
      if (!battle.devMode && !battle.noGain) {
        passPokerusDays(regionState);
        catchPokerus(regionState);
        spreadPokerus(regionState);
      }
      for (const key of battle.looksMet || []) if (db.pokedex.battleForms?.[key]) noteLook(db, regionState, db.pokedex.battleForms[key].dexId, key);
      changeCloaks(regionState.party, battle.participants, battle.enemyGround);
      stampStageResult(db, battle, regionState, outcome);
      regionState.activeBattle = null;
      wearOrbs(db, regionState);
    } else {
      regionState.activeBattle = battle;
    }
  }
  return result;
}

/** Index of `enemyTrainer` in its stage's `trainers` (explicit index, same object, current progress, then id). */
function resolveTrainerIdx(db, stageId, enemyTrainer, regionState, explicitIdx) {
  if (Number.isInteger(explicitIdx) && explicitIdx >= 0) return explicitIdx;
  const trainers = (db?.story?.stages || []).find((s) => s.id === stageId)?.trainers;
  if (!Array.isArray(trainers) || !trainers.length) return null;
  let idx = trainers.indexOf(enemyTrainer);
  if (idx !== -1) return idx;
  const cur = regionState?.stageId === stageId ? regionState.stageProgress?.trainerIdx : null;
  // Ids are unique per stage; an old save may still carry the earlier `반바지꼬마 A` name, so the id wins.
  const sameTrainer = (t) => t && (enemyTrainer.id ? t.id === enemyTrainer.id : t.nameKo === enemyTrainer.nameKo);
  if (Number.isInteger(cur) && sameTrainer(trainers[cur])) return cur;
  idx = trainers.findIndex(sameTrainer);
  return idx === -1 ? null : idx;
}

/**
 * Leaves the outcome of a battle of the current stage for the story engine: a wild escape counts as a
 * road step right away; a win / catch is stamped in `stageProgress.lastBattle` for advanceStage.
 */
function stampStageResult(db, battle, regionState, outcome) {
  if (!regionState || !outcome || battle.resultStamped) return;
  battle.resultStamped = true;
  if (!battle.stageId || battle.stageId !== regionState.stageId) return;
  if (!regionState.stageProgress || typeof regionState.stageProgress !== 'object') return;
  const prog = regionState.stageProgress;
  delete prog.lastBattle;
  if (outcome === 'ran') {
    if (battle.kind !== 'wild') return;
    prog.wildSteps = (prog.wildSteps || 0) + 1;
    return;
  }
  if (outcome === 'win' || outcome === 'caught') {
    prog.lastBattle = {
      kind: battle.kind,
      outcome,
      stageId: battle.stageId,
      trainerIdx: battle.trainerIdx ?? null,
      rematch: battle.rematch === true,
    };
  }
}

/**
 * A trainer's Pokémon whose last four moves by level are all status moves (Roserade, Vileplume: their attacks come first now) knows its
 * strongest attack in place of the oldest one. One that learns no attack (Kakuna, Abra) stays as it is.
 */
function armTrainerMon(db, mon) {
  const attack = (slug) => db?.moves?.[slug]?.category !== 'status' && db?.moves?.[slug]?.power > 0;
  if (!mon.moves?.length || mon.moves.some((m) => attack(m.slug))) return;
  const known = (getSpecies(db, mon.key)?.levelUpMoves || []).filter(([lv, slug]) => lv <= mon.level && attack(slug) && db.moves[slug].power <= 120);
  const best = known.sort((a, b) => db.moves[b[1]].power - db.moves[a[1]].power)[0]?.[1];
  if (!best) return;
  const pp = db.moves[best].pp ?? 35;
  mon.moves[0] = { slug: best, pp, maxPp: pp };
}

export function createBattle(db, opts = {}) {
  const {
    kind = 'wild',
    regionState,
    enemyTrainer = null,
    wildMon = null,
    bg = 'bg/plain_day.png',
    enemyGround = 'grounds/grass_enemy_day.png',
    playerGround = 'grounds/grass_player_day.png',
    stageId = null,
  } = opts;

  const isTrainer = kind === 'trainer' || kind === 'boss';
  const canRun = opts.canRun ?? !isTrainer;
  // Nobody can tell what stands there (`{ as, holdKo }`): it is neither fought nor caught, only left behind.
  const disguise = opts.disguise || null;
  const catchable = !disguise && (opts.catchable ?? !isTrainer);

  // Bad poison counts from the start again in every battle.
  const playerTeam = (regionState?.party || []).map((m) => (m?.toxCounter ? { ...clone(m), toxCounter: 0 } : clone(m)));
  if (playerTeam.length === 0) {
    throw new Error('배틀을 시작할 파티 포켓몬이 없습니다.');
  }
  let pActiveIdx = playerTeam.findIndex(canBattle);
  if (pActiveIdx === -1) pActiveIdx = playerTeam.findIndex((m) => m && m.isEgg !== true);
  if (pActiveIdx === -1) {
    throw new Error('배틀에 나갈 수 있는 포켓몬이 없습니다. (알은 싸울 수 없어요)');
  }

  let enemyTeam = [];
  if (isTrainer && enemyTrainer) {
    enemyTeam = opts.enemyTeam ? opts.enemyTeam.map((m) => clone(m)) : (enemyTrainer.party || []).map((p) => {
      const m = createMon(db, p.key, p.level, {
        originRegion: regionOf(db).id,
        metLocation: trainerLabel(enemyTrainer, '트레이너'),
        metLevel: p.level,
      });
      if (p.heldItem) m.heldItem = p.heldItem;
      if (Array.isArray(p.moves) && p.moves.length > 0) {
        const custom = [];
        for (const slug of p.moves) {
          if (custom.length >= 4) break;
          if (typeof slug !== 'string' || !db?.moves?.[slug]) continue;
          if (custom.some((slot) => slot.slug === slug)) continue;
          const maxPp = db.moves[slug].pp ?? 35;
          custom.push({ slug, pp: maxPp, maxPp });
        }
        if (custom.length > 0) m.moves = custom;
      } else armTrainerMon(db, m);
      if (p.look) m.look = p.look;
      if (p.ability && db.abilities?.[p.ability]) m.ability = p.ability;
      if (megaOn(db) && p.mega === true) m.megaPlan = true;
      if (megaOn(db) && p.primal === true) m.primal = true;
      if (regionState && !opts.noSeen) seeMon(db, regionState, m);
      return m;
    });
  } else if (wildMon) {
    const m = clone(wildMon);
    if (regionState && !disguise) boostWild(db, regionState, m, { kind, catchable, special: opts.special });
    if (regionState && !disguise && !opts.noSeen) seeMon(db, regionState, m);
    enemyTeam = [m];
  } else {
    throw new Error('상대 포켓몬 정보가 없습니다.');
  }

  const battle = {
    kind,
    stageId,
    // Fixed at the start: the light does not change in the middle of a battle.
    ...timedScene({ bg, enemyGround, playerGround }),
    night: isNight(),
    enemyTrainer: enemyTrainer ? clone(enemyTrainer) : null,
    playerSide: createSideState(playerTeam, pActiveIdx),
    enemySide: createSideState(enemyTeam, 0),
    weather: null,
    weatherTurns: 0,
    terrain: null,
    terrainTurns: 0,
    turn: 1,
    log: [],
    introEvents: [],
    outcome: null,
    forcedSwitch: false,
    canRun,
    catchable,
    prizeMoney: 0,
    participants: [playerTeam[pActiveIdx].uid],
    escapeAttempts: 0,
    loans: true,
    expGains: [],
  };
  if (kind === 'trainer' && enemyTrainer) {
    const trainerIdx = resolveTrainerIdx(db, stageId, enemyTrainer, regionState, opts.trainerIdx);
    if (trainerIdx != null) {
      battle.trainerIdx = trainerIdx;
      if (regionState && stageId) recordMetTrainer(regionState, stageId, trainerIdx);
    }
  }
  if (opts.rematch === true) battle.rematch = true;
  const season = seasonNow(db, regionState); // one battle, one season, however long it lasts
  if (season) battle.season = season;
  // How a wild Pokémon was met: 'rod' | 'surf' | 'walk' (`kind` of its spot). A Lure Ball asks for the rod.
  if (opts.spotKind) battle.spotKind = opts.spotKind;
  if (disguise) battle.disguise = { ...disguise };
  // Called by name at the point exchange.
  if (opts.lure === true) battle.lure = true;
  // Facility battles (`special: { kind }`): main.mjs hands their outcome to that feature, not to the story.
  if (opts.special) battle.special = { ...opts.special };
  // `noGain`: no EXP, EVs, prize money or honey (rental / level-capped facility battles).
  if (opts.noGain === true) battle.noGain = true;
  if (opts.devMode === true) {
    battle.devMode = true;
    normalizeDevPlayerSide(battle);
  }

  if (isTrainer && Array.isArray(enemyTrainer?.healItems) && enemyTrainer.healItems.length > 0) {
    battle.enemyHealItems = [...enemyTrainer.healItems];
  }

  for (const s of ['player', 'enemy']) putOnIllusion(db, battle, s, getSide(battle, s).activeIdx);

  const introEvents = [];
  const placeWeather = stageId ? placeWeatherOf(db?.story?.stages?.find((s) => s.id === stageId)?.weather) : null;
  if (placeWeather) {
    battle.baseWeather = placeWeather;
    startBaseWeather(battle, introEvents);
  }
  syncNeutralizingGas(db, battle, introEvents);
  const pSpe = calcEffectiveSpeed(battle, 'player');
  const eSpe = calcEffectiveSpeed(battle, 'enemy');
  const order = pSpe >= eSpe ? ['player', 'enemy'] : ['enemy', 'player'];
  for (const s of order) {
    showForm(db, battle, s, primalOnEntry(db, battle, s), introEvents);
    applySwitchInAbility(db, battle, s, introEvents);
    sayBalloon(battle, s, introEvents);
  }
  syncForecast(db, battle, introEvents);
  settleItems(db, battle, introEvents);
  battle.introEvents = introEvents;

  if (regionState) {
    // A Berry eaten the moment the battle opens is gone from the party too: the menu can be opened before the first turn.
    syncPlayerTeamToRegion(battle, regionState);
    regionState.activeBattle = battle;
  }

  return battle;
}

/** Who goes first inside one priority, before Speed: 1 = first (Quick Claw, Custap Berry), -0.5 = last (Stall), -1 = after even that (Lagging Tail). */
function turnHaste(battle, sideName, events) {
  const mon = getActive(battle, sideName);
  const item = activeItem(mon);
  if (LAST_ITEMS.has(item)) return -1;
  if (item === 'custap-berry' && isHungry(mon, 4)) {
    consumeHeldItem(mon, battle);
    pushEvent(events, battle, { type: 'text', side: sideName, text: `${withJosa(monLabel(mon, sideName), '은', '는')} 애슈열매로 재빨리 움직였다!` });
    return 1;
  }
  if (item === 'quick-claw' && Math.random() < 0.2) return 1;
  return mon?.ability === 'stall' ? -0.5 : 0;
}

/** Ours has gone back to its trainer (U-turn, Eject Button …): the rest of the turn waits until the player has picked who comes in. */
function waitForPivot(battle, foe, events) {
  const { pivot } = battle;
  battle.pivot = null;
  if (!pivot || battle.outcome || battle.forcedSwitch) return false;
  battle.forcedSwitch = true;
  battle.pivot = { foe, turnState: turnState(battle), pass: pivot.pass };
  pushEvent(events, battle, { type: 'text', side: 'player', text: `${withJosa(shownName(getActive(battle, 'player')), '은', '는')} 돌아왔다! 다음에 내보낼 포켓몬을 골라 주세요!` });
  return true;
}

export function stepBattle(db, battle, action, regionState, opts = {}) {
  const events = [];
  if (battle && !battle.outcome && opts && opts.devMode !== undefined) {
    if (opts.devMode === true) battle.devMode = true;
    else delete battle.devMode;
  }
  if (battle?.devMode === true && !battle.outcome) normalizeDevPlayerSide(battle);
  if (!battle || battle.outcome) {
    pushEvent(events, battle || { log: [] }, {
      type: 'text',
      invalid: true,
      text: '이미 끝난 배틀이에요.',
    });
    return { battle, events, outcome: battle?.outcome ?? null, turnCost: 0 };
  }
  if (!action || !action.type) {
    pushEvent(events, battle, { type: 'text', invalid: true, text: '무엇을 할지 골라 주세요.' });
    return finalizeResult(db, battle, events, battle.outcome, 0, regionState);
  }
  normalizeSideState(battle.playerSide);
  normalizeSideState(battle.enemySide);
  readOldLoans(battle);
  releaseChoiceLocks(battle); // a move can be forgotten between two turns
  battle.turnState = { ...freshTurnState(), ask: opts.askSwitch === true, hold: !battle.askSwitch && !battle.forcedSwitch };

  // The trainer waits with the next Pokémon: `switch` or `stay` (turnCost = 0, nobody attacks)
  if (battle.askSwitch) {
    const idx = action.partyIdx;
    const nextMon = action.type === 'switch' ? battle.playerSide.team[idx] : null;
    if (action.type !== 'stay' && (action.type !== 'switch' || !canBattle(nextMon) || idx === battle.playerSide.activeIdx)) {
      pushEvent(events, battle, { type: 'text', invalid: true, text: action.type !== 'switch' ? '교체할지 먼저 골라 주세요.'
        : nextMon?.isEgg ? '알은 싸울 수 없어요!' : '싸울 수 있는 다른 포켓몬을 골라 주세요.' });
      return finalizeResult(db, battle, events, null, 0, regionState);
    }
    const { next } = battle.askSwitch;
    battle.askSwitch = null;
    if (nextMon) {
      const prevMon = getActive(battle, 'player');
      putOnIllusion(db, battle, 'player', idx);
      switchInMon(db, battle, 'player', idx, events, `${shownName(prevMon)}, 돌아와! 가랏! ${shownName(nextMon)}!`, { ability: false });
    }
    sendNextEnemy(db, battle, next, events);
    // Both come in between two turns: the turn that begins now is a whole one for them (Speed Boost).
    battle.enemySide.volatile.enteredTurn = battle.turn - 1;
    if (nextMon) battle.playerSide.volatile.enteredTurn = battle.turn - 1;
    // Our newcomer's ability meets the new opponent, not the one that fell.
    if (nextMon) {
      showForm(db, battle, 'player', primalOnEntry(db, battle, 'player'), events);
      applySwitchInAbility(db, battle, 'player', events);
    }
    checkFaintsAndOutcome(db, battle, regionState, events);
    return finalizeResult(db, battle, events, battle.outcome, 0, regionState);
  }

  // Forced switch after faint (turnCost = 0, enemy does not act)
  if (battle.forcedSwitch) {
    if (action.type !== 'switch') {
      pushEvent(events, battle, { type: 'text', invalid: true, text: battle.pivot ? '교체할 포켓몬을 골라 주세요.' : '쓰러진 포켓몬 대신 싸울 포켓몬을 골라 주세요.' });
      return finalizeResult(db, battle, events, null, 0, regionState);
    }
    const idx = action.partyIdx;
    const nextMon = battle.playerSide.team[idx];
    if (!canBattle(nextMon) || idx === battle.playerSide.activeIdx) {
      pushEvent(events, battle, { type: 'text', invalid: true, text: nextMon?.isEgg ? '알은 싸울 수 없어요!' : '싸울 수 있는 다른 포켓몬을 골라 주세요.' });
      return finalizeResult(db, battle, events, null, 0, regionState);
    }
    battle.forcedSwitch = false;
    const { pivot } = battle;
    if (pivot) {
      battle.pivot = null;
      battle.turnState = { ...pivot.turnState, ask: opts.askSwitch === true };
    } else {
      clearTurnVolatiles(battle); // a faint ended the turn before `runEndOfTurn` could; after U-turn & co. it still goes on
    }
    putOnIllusion(db, battle, 'player', idx);
    switchInMon(db, battle, 'player', idx, events, `가랏! ${shownName(nextMon)}!`, { pass: pivot?.pass });
    if (!pivot) battle.playerSide.volatile.enteredTurn = battle.turn - 1;
    checkFaintsAndOutcome(db, battle, regionState, events);
    // U-turn & co. broke the turn off here: the foe still moves if it had not, then the turn ends as usual.
    if (pivot && !battle.outcome && !battle.forcedSwitch) {
      if (pivot.foe) {
        runEnemyAction(db, battle, { ...pivot.foe, slot: getActive(battle, 'enemy').moves[pivot.foe.moveIdx] || null }, events);
        checkFaintsAndOutcome(db, battle, regionState, events);
      }
    }
    if (pivot && battle.nextFoe != null) battle.turnState.ask = false; // just picked: not asked twice
    if (pivot) endTurn(db, battle, regionState, events);
    if (pivot && !battle.outcome) battle.turn += 1;
    return finalizeResult(db, battle, events, battle.outcome, 0, regionState);
  }

  // Run (turnCost = 0)
  if (action.type === 'run') {
    if (!battle.canRun) {
      pushEvent(events, battle, { type: 'text', invalid: true, text: '트레이너 배틀에서는 도망칠 수 없어요!' });
      return finalizeResult(db, battle, events, null, 0, regionState);
    }
    const smoke = activeItem(getActive(battle, 'player')) === 'smoke-ball';
    if (battle.playerSide.volatile.lifted || (!smoke && !battle.disguise && getActive(battle, 'player').ability !== 'run-away' && !canEscapeOrSwitch(db, battle, 'player'))) {
      pushEvent(events, battle, { type: 'text', invalid: true, text: `${withJosa(shownName(getActive(battle, 'player')), '은', '는')} 붙잡혀 있어서 도망칠 수 없다!` });
      return finalizeResult(db, battle, events, null, 0, regionState);
    }
    const pSpe = calcEffectiveSpeed(battle, 'player');
    const eSpe = calcEffectiveSpeed(battle, 'enemy');
    battle.escapeAttempts = (battle.escapeAttempts || 0) + 1;
    const odds = ((pSpe * 128) / Math.max(1, eSpe) + 30 * battle.escapeAttempts) % 256;
    if (smoke || battle.disguise || getActive(battle, 'player').ability === 'run-away' || pSpe >= eSpe || Math.floor(Math.random() * 256) < odds || battle.escapeAttempts >= 3) {
      battle.outcome = 'ran';
      pushEvent(events, battle, { type: 'ran', text: smoke ? '연막탄을 터뜨려 무사히 도망쳤다!' : '무사히 도망쳤다!' });
    } else {
      pushEvent(events, battle, { type: 'text', text: '도망칠 수 없었다!' });
    }
    return finalizeResult(db, battle, events, battle.outcome, 0, regionState);
  }

  // Charging, in a rampage or resting: nothing but going on with it.
  if (['switch', 'ball', 'item'].includes(action.type) && !battle.devMode && busyWithMove(battle, 'player')) {
    pushEvent(events, battle, { type: 'text', invalid: true, text: busyLine(battle) });
    return finalizeResult(db, battle, events, null, 0, regionState);
  }

  // Voluntary switch (a paid turn)
  if (action.type === 'switch') {
    const idx = action.partyIdx;
    const nextMon = battle.playerSide.team[idx];
    if (!canBattle(nextMon) || idx === battle.playerSide.activeIdx) {
      pushEvent(events, battle, { type: 'text', invalid: true, text: nextMon?.isEgg ? '알은 싸울 수 없어요!' : '싸울 수 있는 다른 포켓몬을 골라 주세요.' });
      return finalizeResult(db, battle, events, null, 0, regionState);
    }
    if (!canEscapeOrSwitch(db, battle, 'player')) {
      pushEvent(events, battle, { type: 'text', invalid: true, text: `${withJosa(shownName(getActive(battle, 'player')), '은', '는')} 붙잡혀 있어서 교체할 수 없다!` });
      return finalizeResult(db, battle, events, null, 0, regionState);
    }
    const prevMon = getActive(battle, 'player');
    const ts = turnState(battle);
    ts.moved.player = true;
    if (getActive(battle, 'enemy').moves.some((m) => m.slug === 'pursuit' && m.pp > 0) && chooseEnemyAction(db, battle).moveSlug === 'pursuit') {
      ts.ask = false;
      megaStep(db, battle, regionState, { moveSlug: 'pursuit' }, events, { foeOnly: true });
      chase(db, battle, 'player', events);
      if (checkFaintsAndOutcome(db, battle, regionState, events) || battle.forcedSwitch) {
        endTurn(db, battle, regionState, events);
        if (!battle.outcome) battle.turn += 1;
        return finalizeResult(db, battle, events, battle.outcome, turnPrice(db), regionState);
      }
    }
    putOnIllusion(db, battle, 'player', idx);
    switchInMon(db, battle, 'player', idx, events, `${shownName(prevMon)}, 돌아와! 가랏! ${shownName(nextMon)}!`);
    if (checkFaintsAndOutcome(db, battle, regionState, events) || battle.forcedSwitch) {
      endTurn(db, battle, regionState, events);
      if (!battle.outcome) battle.turn += 1;
      return finalizeResult(db, battle, events, battle.outcome, turnPrice(db), regionState);
    }

    if (!ts.chased) {
      const enemyChoice = chooseEnemyAction(db, battle);
      megaStep(db, battle, regionState, enemyChoice, events, { foeOnly: true });
      runEnemyAction(db, battle, enemyChoice, events);
    }
    checkFaintsAndOutcome(db, battle, regionState, events);
    endTurn(db, battle, regionState, events);
    if (!battle.outcome) battle.turn += 1;
    return finalizeResult(db, battle, events, battle.outcome, turnPrice(db), regionState);
  }

  // Throw Poké Ball (a paid turn)
  if (action.type === 'ball') {
    turnState(battle).moved.player = true;
    const ballRes = tryCatchBall(db, battle, action.itemSlug, regionState, events);
    if (ballRes.invalid) {
      pushEvent(events, battle, { type: 'text', invalid: true, text: ballRes.msg });
      return finalizeResult(db, battle, events, null, 0, regionState);
    }
    if (!ballRes.caught) {
      const enemyChoice = chooseEnemyAction(db, battle);
      megaStep(db, battle, regionState, enemyChoice, events, { foeOnly: true });
      runEnemyAction(db, battle, enemyChoice, events);
      checkFaintsAndOutcome(db, battle, regionState, events);
      if (battle.pivot && waitForPivot(battle, null, events)) return finalizeResult(db, battle, events, null, turnPrice(db), regionState);
      endTurn(db, battle, regionState, events);
      if (!battle.outcome) battle.turn += 1;
    }
    return finalizeResult(db, battle, events, battle.outcome, turnPrice(db), regionState);
  }

  // Use battle item (a paid turn)
  if (action.type === 'item') {
    const itemRes = useBattleItem(db, battle, action, regionState, events);
    if (itemRes.invalid) {
      pushEvent(events, battle, { type: 'text', invalid: true, text: itemRes.msg });
      return finalizeResult(db, battle, events, null, 0, regionState);
    }
    if (!itemRes.fled) {
      turnState(battle).moved.player = true;
      const enemyChoice = chooseEnemyAction(db, battle);
      megaStep(db, battle, regionState, enemyChoice, events, { foeOnly: true });
      runEnemyAction(db, battle, enemyChoice, events);
      checkFaintsAndOutcome(db, battle, regionState, events);
      if (battle.pivot && waitForPivot(battle, null, events)) return finalizeResult(db, battle, events, null, turnPrice(db), regionState);
      endTurn(db, battle, regionState, events);
      if (!battle.outcome) battle.turn += 1;
    }
    return finalizeResult(db, battle, events, battle.outcome, turnPrice(db), regionState);
  }

  // Move action (a paid turn)
  if (action.type === 'move') {
    const pActive = getActive(battle, 'player');
    if (isVeiled(battle)) {
      pushEvent(events, battle, { type: 'text', side: 'player', text: `${withJosa(shownName(pActive), '은', '는')} 무서워서 움직일 수 없다!` });
      runEnemyAction(db, battle, {}, events);
      battle.turn += 1;
      return finalizeResult(db, battle, events, null, 0, regionState);
    }
    if (megaOn(db) && typeof action.mega === 'boolean') battle.megaQueued = action.mega;
    let pSlug = 'struggle';
    let pSlot = null;
    const pForced = forcedMoveOf(battle, 'player', db);

    if (pForced) {
      // Charge turn 2, Thrash lock, Bide, recharge or Encore: the chosen button does not matter.
      pSlug = pForced.slug;
      pSlot = pActive.moves.find((m) => m.slug === pForced.slug) || null;
    } else if (usableMoves(db, battle, 'player').length === 0) {
      pSlug = 'struggle';
    } else {
      const idx = action.moveIdx;
      const slot = pActive.moves[idx];
      if (!slot || slot.pp <= 0) {
        pushEvent(events, battle, { type: 'text', invalid: true, text: '쓸 수 있는 기술을 골라 주세요.' });
        return finalizeResult(db, battle, events, null, 0, regionState);
      }
      const blockedWhy = moveBlockReason(db, battle, 'player', slot.slug);
      if (blockedWhy) {
        pushEvent(events, battle, { type: 'text', invalid: true, text: `${withJosa(shownName(pActive), '은', '는')} ${blockedWhy}` });
        return finalizeResult(db, battle, events, null, 0, regionState);
      }
      if (choiceBlocks(battle, 'player', slot.slug)) {
        pushEvent(events, battle, { type: 'text', invalid: true, text: CHOICE_REASON });
        return finalizeResult(db, battle, events, null, 0, regionState);
      }
      pSlug = slot.slug;
      pSlot = slot;
    }

    const enemyChoice = chooseEnemyAction(db, battle);
    const eForced = forcedMoveOf(battle, 'enemy');
    // The foe's potion or its next Pokémon comes before any Mega Evolution, so its turn is taken below and ours waits until then.
    // Only Pursuit strikes before the one that leaves, never before a potion.
    const foeFirst = Boolean(enemyChoice.healItem || enemyChoice.switchTo != null);
    if (!foeFirst || (enemyChoice.switchTo != null && pSlug === 'pursuit')) megaStep(db, battle, regionState, enemyChoice, events);
    const ts = turnState(battle);
    ts.choice.player = pSlug;
    ts.choice.enemy = enemyChoice.moveSlug || null;
    const pPrio = movePriority(db, battle, 'player', pSlug);
    const ePrio = enemyChoice.healItem || enemyChoice.switchTo != null ? 0 : movePriority(db, battle, 'enemy', enemyChoice.moveSlug);

    let first = 'player';
    if (enemyChoice.healItem || enemyChoice.switchTo != null) {
      // Trainer items and switches happen before any move, as in the main series; Pursuit catches the one that leaves.
      first = 'enemy';
      if (enemyChoice.switchTo != null && pSlug === 'pursuit') {
        first = 'player';
        ts.leaving = 'enemy';
      }
    } else if (pPrio !== ePrio) {
      first = pPrio > ePrio ? 'player' : 'enemy';
    } else {
      const pHaste = turnHaste(battle, 'player', events);
      const eHaste = turnHaste(battle, 'enemy', events);
      if (pHaste !== eHaste) {
        first = pHaste > eHaste ? 'player' : 'enemy';
        const mon = getActive(battle, first);
        if (Math.max(pHaste, eHaste) > 0 && activeItem(mon) === 'quick-claw') {
          pushEvent(events, battle, { type: 'text', side: first, text: `${monLabel(mon, first)}의 선제공격손톱이 빛났다!` });
        }
      } else {
        const pSpe = calcEffectiveSpeed(battle, 'player');
        const eSpe = calcEffectiveSpeed(battle, 'enemy');
        const faster = pSpe > eSpe ? 'player' : 'enemy';
        first = pSpe === eSpe ? (Math.random() < 0.5 ? 'player' : 'enemy')
          : battle.trickRoomTurns > 0 ? oppSideName(faster) : faster;
      }
    }

    for (const [sn, slug] of [['player', pSlug], ['enemy', enemyChoice.moveSlug]]) {
      const mon = getActive(battle, sn);
      if (slug === 'focus-punch' && mon.status !== 'slp' && mon.status !== 'frz') {
        pushEvent(events, battle, { type: 'text', side: sn, text: `${withJosa(monLabel(mon, sn), '은', '는')} 정신을 집중하고 있다!` });
      }
    }

    const second = oppSideName(first);
    const runSide = (sideName) => {
      if (ts.chased === sideName) return;
      // Encored before it moved: the move it picked gives way.
      const v = getSide(battle, sideName).volatile;
      // Let go of in the middle of this turn: whoever began it in the air has picked nothing to do.
      if ((sideName === 'player' ? pForced : eForced)?.lifted && !v.lifted) {
        pushEvent(events, battle, { type: 'text', side: sideName, text: `${withJosa(monLabel(getActive(battle, sideName), sideName), '은', '는')} 하늘에 붙잡혀 움직일 수 없다!` });
        return;
      }
      const must = v.encore > 0 && v.encoreMove && sideName !== first && getActive(battle, sideName).moves.find((m) => m.slug === v.encoreMove && m.pp > 0);
      if (must && sideName === 'player' && !pForced) [pSlug, pSlot] = [must.slug, must];
      if (must && sideName === 'enemy' && enemyChoice.moveSlug && !eForced) Object.assign(enemyChoice, { moveSlug: must.slug, slot: must });
      if (sideName === 'player') executeMove(db, battle, 'player', pSlug, pSlot, events);
      else runEnemyAction(db, battle, enemyChoice, events);
    };

    // A replacement cannot execute the fainted Pokémon's queued move.
    const secondActive = getActive(battle, second);
    runSide(first);
    const endedAfterFirst = checkFaintsAndOutcome(db, battle, regionState, events);
    if (foeFirst && first === 'enemy' && !endedAfterFirst) megaStep(db, battle, regionState, null, events);
    ts.leaving = null;
    if ((first === 'player' || battle.pivot) && waitForPivot(battle, first === 'player' && !ts.chased && secondActive?.hp > 0 && getActive(battle, 'enemy') === secondActive
      ? { moveIdx: enemyChoice.moveIdx, moveSlug: enemyChoice.moveSlug } : null, events)) {
      return finalizeResult(db, battle, events, null, turnPrice(db), regionState);
    }
    if (!endedAfterFirst && !battle.forcedSwitch && !battle.askSwitch) {
      if (secondActive?.hp > 0 && getActive(battle, second) === secondActive) {
        runSide(second);
        checkFaintsAndOutcome(db, battle, regionState, events);
        if ((second === 'player' || battle.pivot) && waitForPivot(battle, null, events)) return finalizeResult(db, battle, events, null, turnPrice(db), regionState);
      }
    }

    endTurn(db, battle, regionState, events);
    if (!battle.outcome) battle.turn += 1;
    return finalizeResult(db, battle, events, battle.outcome, turnPrice(db), regionState);
  }

  pushEvent(events, battle, { type: 'text', invalid: true, text: '지금은 할 수 없어요.' });
  return finalizeResult(db, battle, events, null, 0, regionState);
}

/**
 * Developer mode: ends the current battle as an instant win (prize money and
 * win counters are granted like a normal victory, EXP never is; costs no turn).
 */
export function devWinBattle(db, battle, regionState) {
  const events = [];
  if (!battle || battle.outcome) {
    return { battle, events, outcome: battle?.outcome ?? null, turnCost: 0 };
  }
  battle.devMode = true;
  battle.forcedSwitch = false;
  battle.askSwitch = null;
  battle.pivot = null;
  for (const mon of battle.enemySide.team) {
    if (!mon || mon.hp <= 0) continue;
    mon.hp = 0;
    awardEnemyFaintExp(db, battle, mon, regionState, events);
  }
  battle.outcome = 'win';
  battle.prizeMoney = computePrizeMoney(battle, regionState);
  if (regionState) {
    regionState.money = (regionState.money || 0) + battle.prizeMoney;
    regionState.battlesWon = (regionState.battlesWon || 0) + 1;
  }
  pushEvent(events, battle, {
    type: 'win',
    value: battle.prizeMoney,
    text:
      battle.prizeMoney > 0
        ? `DEV 배틀 스킵! 상금 ${battle.prizeMoney.toLocaleString('ko-KR')}원을 받았다!`
        : 'DEV 배틀 스킵!',
  });
  return finalizeResult(db, battle, events, 'win', 0, regionState);
}
