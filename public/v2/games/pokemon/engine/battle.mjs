/**
 * Pure Gen-9-inspired Pokémon battle simulator for Pokémon Sinnoh.
 * Zero DOM dependency; state is fully JSON-serializable for IndexedDB saves.
 */

import { calcStats, createMon, getTypeEffectiveness, grantExpToParty, healMon } from './pokemon.mjs';
import { fixJosa, withJosa } from './josa.mjs';
import {
  EV_STAT_MAX,
  EV_TOTAL_MAX,
  markCaught,
  markSeen,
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
  recoil: [1, 4],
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
  flags: ['contact'],
};

const WEATHER_KO = {
  sun: '쾌청',
  rain: '비',
  sand: '모래바람',
  snow: '설경',
};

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

const STATUS_KO = {
  par: '마비',
  brn: '화상',
  psn: '독',
  tox: '맹독',
  slp: '잠듦',
  frz: '얼음',
};

const BERRY_CURE_MAP = {
  'cheri-berry': ['par'],
  'pecha-berry': ['psn', 'tox'],
  'chesto-berry': ['slp'],
  'rawst-berry': ['brn'],
  'aspear-berry': ['frz'],
  'lum-berry': ['par', 'brn', 'psn', 'tox', 'slp', 'frz'],
};

const STATUS_ABILITY_CONTACT = {
  static: { status: 'par', chance: 30, text: '정전기' },
  'flame-body': { status: 'brn', chance: 30, text: '불꽃몸' },
  'poison-point': { status: 'psn', chance: 30, text: '독가시' },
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
  return map[String(key)] || null;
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
    focusEnergy: false,
    taunt: 0,
    aquaRing: false,
    ingrain: false,
    endure: false,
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
    },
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

function monLabel(mon, sideName) {
  const base = mon?.nickname || '포켓몬';
  return sideName === 'enemy' ? `상대 ${base}` : base;
}

/** `'반바지꼬마 용태'` (title + personal name) of a trainer, `'상대'` when there is none. */
export function trainerLabel(t, fallback = '상대') {
  if (!t) return fallback;
  return t.titleKo ? `${t.titleKo} ${t.nameKo || ''}`.trim() : (t.nameKo || fallback);
}

function pushEvent(events, battle, evt) {
  if (typeof evt.text === 'string') evt.text = fixJosa(evt.text);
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
  let spe = mon.stats?.spe ?? 10;
  spe = Math.floor(spe * stageMult(side.stages.spe, null));
  if (mon.status === 'par') spe = Math.floor(spe * 0.5);
  if (mon.heldItem === 'choice-scarf') spe = Math.floor(spe * 1.5);
  if (side.screens.tailwind > 0) spe = Math.floor(spe * 2);
  if (mon.ability === 'chlorophyll' && battle.weather === 'sun') spe *= 2;
  if (mon.ability === 'swift-swim' && battle.weather === 'rain') spe *= 2;
  if (mon.ability === 'sand-rush' && battle.weather === 'sand') spe *= 2;
  return Math.max(1, spe);
}

function isStatusImmune(db, target, status) {
  if (!status || target.status) return true;
  const types = getSpecies(db, target.key)?.types || [];
  if (status === 'par' && types.includes('electric')) return true;
  if (status === 'brn' && types.includes('fire')) return true;
  if ((status === 'psn' || status === 'tox') && (types.includes('poison') || types.includes('steel'))) return true;
  if (status === 'frz' && types.includes('ice')) return true;
  if (status === 'slp' && (target.ability === 'insomnia' || target.ability === 'vital-spirit')) return true;
  if (status === 'par' && target.ability === 'limber') return true;
  if (status === 'brn' && target.ability === 'water-veil') return true;
  if ((status === 'psn' || status === 'tox') && target.ability === 'immunity') return true;
  return false;
}

function applyStatus(db, battle, sideName, status, events, sourceText = null) {
  const mon = getActive(battle, sideName);
  if (!mon || mon.hp <= 0 || !status) return false;
  if (isDevPlayer(battle, sideName)) return false;
  if (isStatusImmune(db, mon, status)) return false;
  mon.status = status;
  if (status === 'slp') {
    mon.sleepTurns = 1 + Math.floor(Math.random() * 3); // 1~3 turns
  } else if (status === 'tox') {
    mon.toxCounter = 1;
  }
  const sKo = STATUS_KO[status] || status;
  pushEvent(events, battle, {
    type: 'status',
    side: sideName,
    value: status,
    hp: mon.hp,
    maxHp: mon.maxHp,
    text: sourceText ? `${withJosa(monLabel(mon, sideName), '은', '는')} ${withJosa(sourceText, '으로', '로')} ${sKo} 상태가 되었다!` : `${withJosa(monLabel(mon, sideName), '은', '는')} ${sKo} 상태가 되었다!`,
  });
  checkStatusBerry(battle, sideName, events);
  return true;
}

function applyStatStage(battle, sideName, stat, delta, events, isEnemyAction = false) {
  const side = getSide(battle, sideName);
  const mon = getActive(battle, sideName);
  if (!mon || mon.hp <= 0 || !delta) return false;

  if (delta < 0 && isEnemyAction) {
    if (side.screens.mist > 0) {
      pushEvent(events, battle, { type: 'text', side: sideName, text: `${monLabel(mon, sideName)}의 능력은 흰안개 덕분에 떨어지지 않았다!` });
      return false;
    }
    if (mon.ability === 'clear-body' || mon.ability === 'white-smoke') {
      pushEvent(events, battle, { type: 'text', side: sideName, text: `${monLabel(mon, sideName)}의 클리어바디로 능력이 떨어지지 않았다!` });
      return false;
    }
  }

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
  const diffAbs = Math.abs(delta);
  const adverb = diffAbs >= 3 ? '극도로 ' : diffAbs === 2 ? '크게 ' : '';
  pushEvent(events, battle, {
    type: 'stat',
    side: sideName,
    value: { stat, delta, stage: next },
    text: `${monLabel(mon, sideName)}의 ${withJosa(STAT_KO[stat] || stat, '이', '가')} ${adverb}${delta > 0 ? '올라갔다' : '떨어졌다'}!`,
  });
  return true;
}

function setWeather(battle, weatherKey, turns, events, reason = '') {
  const norm = normalizeWeather(weatherKey);
  if (!norm) return;
  if (battle.weather === norm) return;
  battle.weather = norm;
  battle.weatherTurns = turns;
  const wKo = WEATHER_KO[norm] || norm;
  pushEvent(events, battle, {
    type: 'weather',
    value: norm,
    text: reason ? `${reason} 덕분에 날씨가 ${withJosa(wKo, '으로', '로')} 바뀌었다!` : `날씨가 ${withJosa(wKo, '으로', '로')} 바뀌었다!`,
  });
}

function checkHpBerry(battle, sideName, events) {
  const mon = getActive(battle, sideName);
  if (!mon || mon.hp <= 0) return;
  if (mon.hp > Math.floor(mon.maxHp / 2)) return;
  if (mon.heldItem === 'sitrus-berry') {
    const heal = Math.max(1, Math.floor(mon.maxHp / 4));
    mon.hp = Math.min(mon.maxHp, mon.hp + heal);
    mon.heldItem = null;
    pushEvent(events, battle, {
      type: 'heal',
      side: sideName,
      value: heal,
      hp: mon.hp,
      maxHp: mon.maxHp,
      text: `${withJosa(monLabel(mon, sideName), '은', '는')} 자뭉열매로 체력을 ${heal} 회복했다!`,
    });
  } else if (mon.heldItem === 'oran-berry') {
    const heal = 10;
    mon.hp = Math.min(mon.maxHp, mon.hp + heal);
    mon.heldItem = null;
    pushEvent(events, battle, {
      type: 'heal',
      side: sideName,
      value: heal,
      hp: mon.hp,
      maxHp: mon.maxHp,
      text: `${withJosa(monLabel(mon, sideName), '은', '는')} 오랭열매로 체력을 ${heal} 회복했다!`,
    });
  }
}

function checkStatusBerry(battle, sideName, events) {
  const mon = getActive(battle, sideName);
  if (!mon || mon.hp <= 0 || !mon.status) return;
  const cures = BERRY_CURE_MAP[mon.heldItem];
  if (!cures || !cures.includes(mon.status)) return;
  const itemKo = mon.heldItem === 'lum-berry' ? '리샘열매' : '열매';
  const prevKo = STATUS_KO[mon.status] || mon.status;
  mon.status = null;
  mon.sleepTurns = 0;
  mon.toxCounter = 0;
  mon.heldItem = null;
  pushEvent(events, battle, {
    type: 'status',
    side: sideName,
    value: null,
    hp: mon.hp,
    maxHp: mon.maxHp,
    text: `${withJosa(monLabel(mon, sideName), '은', '는')} ${withJosa(itemKo, '으로', '로')} ${prevKo} 상태를 회복했다!`,
  });
}

function applySwitchInAbility(db, battle, sideName, events) {
  const mon = getActive(battle, sideName);
  if (!mon || mon.hp <= 0 || !mon.ability) return;
  const oppName = oppSideName(sideName);
  const opp = getActive(battle, oppName);

  switch (mon.ability) {
    case 'intimidate':
      if (opp && opp.hp > 0) {
        pushEvent(events, battle, { type: 'text', side: sideName, text: `${monLabel(mon, sideName)}의 특성 위협!` });
        applyStatStage(battle, oppName, 'atk', -1, events, true);
      }
      break;
    case 'drizzle':
      setWeather(battle, 'rain', 5, events, `${monLabel(mon, sideName)}의 잔비`);
      break;
    case 'drought':
      setWeather(battle, 'sun', 5, events, `${monLabel(mon, sideName)}의 가뭄`);
      break;
    case 'sand-stream':
      setWeather(battle, 'sand', 5, events, `${monLabel(mon, sideName)}의 모래날림`);
      break;
    case 'snow-warning':
      setWeather(battle, 'snow', 5, events, `${monLabel(mon, sideName)}의 눈퍼뜨리기`);
      break;
    case 'pressure':
      pushEvent(events, battle, {
        type: 'text',
        side: sideName,
        text: `${withJosa(monLabel(mon, sideName), '은', '는')} 프레셔를 내뿜고 있다!`,
      });
      break;
    case 'download':
      if (opp && opp.hp > 0) {
        const boostStat = (opp.stats?.def ?? 50) <= (opp.stats?.spd ?? 50) ? 'atk' : 'spa';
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
    const target = regionState.party.find((m) => m && m.uid === bMon.uid);
    if (!target) continue;
    target.hp = clamp(bMon.hp, 0, bMon.maxHp ?? target.maxHp);
    target.maxHp = bMon.maxHp ?? target.maxHp;
    target.stats = clone(bMon.stats ?? target.stats);
    target.status = bMon.status ?? null;
    target.sleepTurns = bMon.sleepTurns ?? 0;
    target.toxCounter = bMon.toxCounter ?? 0;
    target.heldItem = bMon.heldItem ?? null;
    if (Array.isArray(bMon.moves)) {
      target.moves = bMon.moves.map((m) => ({ slug: m.slug, pp: m.pp, maxPp: m.maxPp }));
    }
  }
}

function pullNewStatsIntoBattleMon(regionState, battle) {
  if (!regionState || !Array.isArray(regionState.party)) return;
  for (const bMon of battle.playerSide.team) {
    const src = regionState.party.find((m) => m && m.uid === bMon.uid);
    if (!src) continue;
    bMon.level = src.level;
    bMon.exp = src.exp;
    bMon.stats = clone(src.stats);
    if (src.evs) bMon.evs = clone(src.evs);
    bMon.maxHp = src.maxHp;
    bMon.hp = src.hp;
    bMon.happiness = src.happiness;
    bMon.moves = clone(src.moves);
  }
}

function rollCrit(move, attacker, attackerSide, defender) {
  if (defender.ability === 'battle-armor' || defender.ability === 'shell-armor') return false;
  if (move.alwaysCrit) return true;
  let stage = Math.max(0, (move.critRatio ?? 1) - 1);
  stage += attackerSide.stages.crit || 0;
  if (attackerSide.volatile.focusEnergy) stage += 2;
  if (attacker.heldItem === 'razor-claw' || attacker.heldItem === 'scope-lens') stage += 1;
  // Gen 9 crit table
  let chance = 1 / 24;
  if (stage === 1) chance = 1 / 8;
  else if (stage === 2) chance = 1 / 2;
  else if (stage >= 3) chance = 1;
  return Math.random() < chance;
}

/** Damage of one hit for the active pair. `opts.crit` + `opts.fixedRandom: 1` gives the upper bound. */
export function computeDamage(db, battle, attSideName, move, opts = {}) {
  const defSideName = oppSideName(attSideName);
  const attSide = getSide(battle, attSideName);
  const defSide = getSide(battle, defSideName);
  const attacker = getActive(battle, attSideName);
  const defender = getActive(battle, defSideName);
  const attSpecies = getSpecies(db, attacker.key);
  const defSpecies = getSpecies(db, defender.key);
  const attTypes = attSpecies?.types || [];
  const defTypes = defSpecies?.types || [];
  if (defender?.isEgg === true) return { damage: 0, eff: 0, crit: false, blocked: true };

  const eff = opts.forceNeutralType ? 1 : getTypeEffectiveness(move.type, defTypes, db.rules);
  if (eff === 0) return { damage: 0, eff: 0, crit: false, blocked: false };

  const power = move.power || 0;
  if (power <= 0) return { damage: 0, eff, crit: false, blocked: false };

  const isPhysical = move.category === 'physical';
  const crit = opts.crit ?? false;

  let atkStat = isPhysical ? attacker.stats.atk : attacker.stats.spa;
  let defStat = isPhysical ? defender.stats.def : defender.stats.spd;

  const atkStage = attSide.stages[isPhysical ? 'atk' : 'spa'] || 0;
  const defStage = defSide.stages[isPhysical ? 'def' : 'spd'] || 0;
  atkStat = Math.floor(atkStat * stageMult(crit && atkStage < 0 ? 0 : atkStage, db.rules));
  defStat = Math.floor(defStat * stageMult(crit && defStage > 0 ? 0 : defStage, db.rules));

  // Choice Band / Specs
  if (isPhysical && attacker.heldItem === 'choice-band') atkStat = Math.floor(atkStat * 1.5);
  if (!isPhysical && attacker.heldItem === 'choice-specs') atkStat = Math.floor(atkStat * 1.5);

  // Weather stat boosts (Gen 9: Snow boosts Ice Def, Sand boosts Rock SpD)
  if (battle.weather === 'snow' && isPhysical && defTypes.includes('ice')) {
    defStat = Math.floor(defStat * 1.5);
  }
  if (battle.weather === 'sand' && !isPhysical && defTypes.includes('rock')) {
    defStat = Math.floor(defStat * 1.5);
  }

  let effectivePower = power;
  // Pinch abilities
  const lowHp = attacker.hp <= Math.floor(attacker.maxHp / 3);
  if (lowHp) {
    if (attacker.ability === 'overgrow' && move.type === 'grass') effectivePower = Math.floor(effectivePower * 1.5);
    if (attacker.ability === 'blaze' && move.type === 'fire') effectivePower = Math.floor(effectivePower * 1.5);
    if (attacker.ability === 'torrent' && move.type === 'water') effectivePower = Math.floor(effectivePower * 1.5);
    if (attacker.ability === 'swarm' && move.type === 'bug') effectivePower = Math.floor(effectivePower * 1.5);
  }
  if (attSide.volatile.flashFire && move.type === 'fire') {
    effectivePower = Math.floor(effectivePower * 1.5);
  }

  // Type-boosting held items & Griseous Orb
  const heldData = attacker.heldItem ? db?.items?.[attacker.heldItem] : null;
  if (heldData?.numbers?.boost_type === move.type) {
    effectivePower = Math.floor(effectivePower * (heldData.numbers.power_mult ?? 1.2));
  } else if (
    attacker.heldItem === 'griseous-orb' &&
    String(attacker.key).startsWith('487') &&
    (move.type === 'ghost' || move.type === 'dragon')
  ) {
    effectivePower = Math.floor(effectivePower * 1.2);
  }

  let dmg = Math.floor(
    Math.floor((Math.floor((2 * attacker.level) / 5 + 2) * effectivePower * atkStat) / Math.max(1, defStat)) / 50
  ) + 2;

  // Weather damage modifiers
  if (battle.weather === 'sun') {
    if (move.type === 'fire') dmg = Math.floor(dmg * 1.5);
    else if (move.type === 'water') dmg = Math.floor(dmg * 0.5);
  } else if (battle.weather === 'rain') {
    if (move.type === 'water') dmg = Math.floor(dmg * 1.5);
    else if (move.type === 'fire') dmg = Math.floor(dmg * 0.5);
  }

  if (crit) dmg = Math.floor(dmg * 1.5);

  const randFactor = opts.fixedRandom ?? (0.85 + Math.random() * 0.15);
  dmg = Math.floor(dmg * randFactor);

  // STAB
  if (!opts.forceNeutralType && attTypes.includes(move.type)) {
    dmg = Math.floor(dmg * (attacker.ability === 'adaptability' ? 2.0 : 1.5));
  }

  // Type chart
  dmg = Math.floor(dmg * eff);

  // Burn halves physical damage
  if (isPhysical && attacker.status === 'brn' && attacker.ability !== 'guts') {
    dmg = Math.floor(dmg * 0.5);
  }

  // Screens (ignored by crits)
  if (!crit) {
    if (isPhysical && (defSide.screens.reflect > 0 || defSide.screens.auroraVeil > 0)) {
      dmg = Math.floor(dmg * 0.5);
    } else if (!isPhysical && (defSide.screens.lightScreen > 0 || defSide.screens.auroraVeil > 0)) {
      dmg = Math.floor(dmg * 0.5);
    }
  }

  // Defensive abilities
  if (defender.ability === 'thick-fat' && (move.type === 'fire' || move.type === 'ice')) {
    dmg = Math.floor(dmg * 0.5);
  }
  if ((defender.ability === 'filter' || defender.ability === 'solid-rock') && eff > 1) {
    dmg = Math.floor(dmg * 0.75);
  }

  // Held damage multipliers
  if (attacker.heldItem === 'expert-belt' && eff > 1) {
    dmg = Math.floor(dmg * 1.2);
  }
  if (attacker.heldItem === 'life-orb') {
    dmg = Math.floor(dmg * 1.3);
  }

  return { damage: Math.max(1, dmg), eff, crit, blocked: false };
}

function checkDefensiveAbilityImmunity(battle, defSideName, move, events) {
  const defender = getActive(battle, defSideName);
  if (!defender || !move.type) return false;
  if (move.category === 'status' && move.type !== 'ground') return false;

  if (move.type === 'ground' && defender.ability === 'levitate') {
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
    const heal = Math.max(1, Math.floor(defender.maxHp / 4));
    defender.hp = Math.min(defender.maxHp, defender.hp + heal);
    pushEvent(events, battle, {
      type: 'heal',
      side: defSideName,
      value: heal,
      hp: defender.hp,
      maxHp: defender.maxHp,
      text: `${withJosa(monLabel(defender, defSideName), '은', '는')} 물을 흡수해 체력을 ${heal} 회복했다!`,
    });
    return true;
  }
  if (move.type === 'electric' && defender.ability === 'volt-absorb') {
    const heal = Math.max(1, Math.floor(defender.maxHp / 4));
    defender.hp = Math.min(defender.maxHp, defender.hp + heal);
    pushEvent(events, battle, {
      type: 'heal',
      side: defSideName,
      value: heal,
      hp: defender.hp,
      maxHp: defender.maxHp,
      text: `${withJosa(monLabel(defender, defSideName), '은', '는')} 전기를 흡수해 체력을 ${heal} 회복했다!`,
    });
    return true;
  }
  return false;
}

function dealDamageWithSurvival(battle, sideName, rawDamage, events, extraEvt = {}) {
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
    if (mon.ability === 'sturdy') {
      dmg = mon.hp - 1;
      survivedMsg = `${withJosa(monLabel(mon, sideName), '은', '는')} 특성 옹골참으로 버텼다!`;
    } else if (mon.heldItem === 'focus-sash') {
      dmg = mon.hp - 1;
      mon.heldItem = null;
      survivedMsg = `${withJosa(monLabel(mon, sideName), '은', '는')} 기합의띠로 버텼다!`;
    }
  }
  if (dmg >= mon.hp && getSide(battle, sideName).volatile.endure) {
    dmg = mon.hp - 1;
    survivedMsg = `${withJosa(monLabel(mon, sideName), '은', '는')} 공격을 버텨냈다!`;
  }

  mon.hp = Math.max(0, mon.hp - dmg);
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
  if (mon.hp > 0) {
    checkHpBerry(battle, sideName, events);
  }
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
  if (battle.weather === 'rain' && (move.slug === 'thunder' || move.slug === 'hurricane')) return true;
  if (battle.weather === 'snow' && move.slug === 'blizzard') return true;
  const attSide = getSide(battle, attSideName);
  const defSide = getSide(battle, oppSideName(attSideName));
  const attacker = getActive(battle, attSideName);
  let acc = move.accuracy;
  if (attacker.ability === 'compound-eyes') acc *= 1.3;
  const stageDiff = clamp((attSide.stages.acc || 0) - (defSide.stages.eva || 0), -6, 6);
  acc *= accStageMult(stageDiff, null);
  return Math.random() * 100 < acc;
}

function applySecondaryEffect(db, battle, attSideName, defSideName, sec, events) {
  const defender = getActive(battle, defSideName);
  if (!defender || defender.hp <= 0) return;
  if (isDevPlayer(battle, defSideName)) return;
  const chance = sec.chance ?? 100;
  if (Math.random() * 100 >= chance) return;
  if (sec.status) {
    applyStatus(db, battle, defSideName, sec.status, events);
  }
  if (sec.volatileStatus === 'flinch') {
    getSide(battle, defSideName).volatile.flinch = true;
  } else if (sec.volatileStatus === 'confusion' && getSide(battle, defSideName).volatile.confusion <= 0) {
    getSide(battle, defSideName).volatile.confusion = 1 + Math.floor(Math.random() * 4);
    pushEvent(events, battle, {
      type: 'status',
      side: defSideName,
      value: 'confusion',
      text: `${withJosa(monLabel(defender, defSideName), '은', '는')} 혼란에 빠졌다!`,
    });
  }
  if (sec.boosts) {
    for (const [stat, delta] of Object.entries(sec.boosts)) {
      applyStatStage(battle, defSideName, stat, delta, events, true);
    }
  }
  if (sec.self?.boosts) {
    for (const [stat, delta] of Object.entries(sec.self.boosts)) {
      applyStatStage(battle, attSideName, stat, delta, events, false);
    }
  }
}

function executeMove(db, battle, attSideName, moveSlug, moveSlot, events) {
  const defSideName = oppSideName(attSideName);
  const attSide = getSide(battle, attSideName);
  const defSide = getSide(battle, defSideName);
  const attacker = getActive(battle, attSideName);
  const defender = getActive(battle, defSideName);
  if (!attacker || attacker.hp <= 0 || !defender || defender.hp <= 0) return;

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
      text: `${monLabel(defender, defSideName)}에게 ${dealt}의 피해! 일격에 쓰러뜨렸다!`,
    });
    return;
  }

  // Flinch check
  if (attSide.volatile.flinch) {
    attSide.volatile.flinch = false;
    pushEvent(events, battle, {
      type: 'text',
      side: attSideName,
      text: `${withJosa(monLabel(attacker, attSideName), '은', '는')} 풀이 죽어 움직일 수 없다!`,
    });
    return;
  }

  // Sleep check
  if (attacker.status === 'slp') {
    attacker.sleepTurns = (attacker.sleepTurns ?? 1) - (attacker.ability === 'early-bird' ? 2 : 1);
    if (attacker.sleepTurns <= 0) {
      attacker.status = null;
      attacker.sleepTurns = 0;
      pushEvent(events, battle, {
        type: 'status',
        side: attSideName,
        value: null,
        text: `${withJosa(monLabel(attacker, attSideName), '은', '는')} 잠에서 깨어났다!`,
      });
    } else {
      pushEvent(events, battle, {
        type: 'text',
        side: attSideName,
        text: `${withJosa(monLabel(attacker, attSideName), '은', '는')} 쿨쿨 자고 있다!`,
      });
      return;
    }
  }

  // Freeze check (20% thaw per turn, or fire move user thaws)
  if (attacker.status === 'frz') {
    const mvCheck = getMoveData(db, moveSlug);
    if (Math.random() < 0.2 || mvCheck?.type === 'fire') {
      attacker.status = null;
      pushEvent(events, battle, {
        type: 'status',
        side: attSideName,
        value: null,
        text: `${monLabel(attacker, attSideName)}의 얼음이 녹았다!`,
      });
    } else {
      pushEvent(events, battle, {
        type: 'text',
        side: attSideName,
        text: `${withJosa(monLabel(attacker, attSideName), '은', '는')} 얼어붙어 움직일 수 없다!`,
      });
      return;
    }
  }

  // Paralysis check (25% full para)
  if (attacker.status === 'par' && Math.random() < 0.25) {
    pushEvent(events, battle, {
      type: 'text',
      side: attSideName,
      text: `${withJosa(monLabel(attacker, attSideName), '은', '는')} 몸이 저려서 움직일 수 없다!`,
    });
    return;
  }

  // Confusion check
  if (attSide.volatile.confusion > 0) {
    attSide.volatile.confusion -= 1;
    if (attSide.volatile.confusion === 0) {
      pushEvent(events, battle, {
        type: 'text',
        side: attSideName,
        text: `${monLabel(attacker, attSideName)}의 혼란이 풀렸다!`,
      });
    } else if (Math.random() < 0.33) {
      pushEvent(events, battle, {
        type: 'text',
        side: attSideName,
        text: `${withJosa(monLabel(attacker, attSideName), '은', '는')} 영문도 모르고 자신을 공격했다!`,
      });
      const selfDmg = Math.max(
        1,
        Math.floor(Math.floor((Math.floor((2 * attacker.level) / 5 + 2) * 40 * attacker.stats.atk) / Math.max(1, attacker.stats.def)) / 50) + 2
      );
      dealDamageWithSurvival(battle, attSideName, selfDmg, events, { ignoreSash: true, text: `${withJosa(monLabel(attacker, attSideName), '은', '는')} ${selfDmg}의 피해를 입었다!` });
      return;
    }
  }

  const move = getMoveData(db, moveSlug) || STRUGGLE_MOVE;
  const ppCost = defender.ability === 'pressure' && move.target !== 'self' ? 2 : 1;
  if (moveSlot && moveSlug !== 'struggle') {
    moveSlot.pp = Math.max(0, moveSlot.pp - ppCost);
    if (moveSlot.pp === 0 && attacker.heldItem === 'leppa-berry') {
      moveSlot.pp = Math.min(moveSlot.maxPp, 10);
      attacker.heldItem = null;
      pushEvent(events, battle, {
        type: 'text',
        side: attSideName,
        text: `${withJosa(monLabel(attacker, attSideName), '은', '는')} 과사열매로 ${move.nameKo}의 PP를 10 회복했다!`,
      });
    }
  }

  // Choice lock
  if (['choice-band', 'choice-specs', 'choice-scarf'].includes(attacker.heldItem) && !attSide.volatile.choiceLock) {
    attSide.volatile.choiceLock = move.slug;
  }
  attSide.volatile.lastMove = move.slug;

  pushEvent(events, battle, {
    type: 'move',
    side: attSideName,
    moveNameKo: move.nameKo,
    value: move.slug,
    text: `${monLabel(attacker, attSideName)}의 ${move.nameKo}!`,
  });

  // Protect / Detect
  if (move.volatileStatus === 'protect' && move.target === 'self') {
    const chance = Math.pow(0.5, attSide.volatile.protectStreak || 0);
    if (Math.random() < chance) {
      attSide.volatile.protect = true;
      attSide.volatile.protectStreak = (attSide.volatile.protectStreak || 0) + 1;
      pushEvent(events, battle, {
        type: 'text',
        side: attSideName,
        text: `${withJosa(monLabel(attacker, attSideName), '은', '는')} 방어 자세를 취했다!`,
      });
    } else {
      attSide.volatile.protectStreak = 0;
      pushEvent(events, battle, { type: 'text', side: attSideName, text: '하지만 실패했다!' });
    }
    return;
  }
  attSide.volatile.protectStreak = 0;

  // Target is protected?
  const targetsOpponent = move.target !== 'self' && move.target !== 'allySide' && move.target !== 'all';
  if (targetsOpponent && defSide.volatile.protect) {
    pushEvent(events, battle, {
      type: 'text',
      side: defSideName,
      text: `${withJosa(monLabel(defender, defSideName), '은', '는')} 공격을 막아냈다!`,
    });
    return;
  }

  // Status category moves
  if (move.category === 'status') {
    // Weather moves
    if (move.weather) {
      setWeather(battle, move.weather, 5, events);
      return;
    }
    // Screens / team effects
    if (SCREEN_MOVES.has(move.slug)) {
      if (move.slug === 'reflect') {
        attSide.screens.reflect = 5;
        pushEvent(events, battle, { type: 'text', side: attSideName, text: `${attSideName === 'player' ? '우리 편' : '상대 편'}의 물리 방어가 강해졌다! (리플렉터)` });
      } else if (move.slug === 'light-screen') {
        attSide.screens.lightScreen = 5;
        pushEvent(events, battle, { type: 'text', side: attSideName, text: `${attSideName === 'player' ? '우리 편' : '상대 편'}의 특수 방어가 강해졌다! (빛의장막)` });
      } else if (move.slug === 'aurora-veil') {
        attSide.screens.auroraVeil = 5;
        pushEvent(events, battle, { type: 'text', side: attSideName, text: `오로라베일이 펼쳐졌다!` });
      } else if (move.slug === 'mist') {
        attSide.screens.mist = 5;
        pushEvent(events, battle, { type: 'text', side: attSideName, text: `흰안개에 감싸였다!` });
      } else if (move.slug === 'tailwind') {
        attSide.screens.tailwind = 4;
        pushEvent(events, battle, { type: 'text', side: attSideName, text: `순풍이 불어오기 시작했다!` });
      }
      return;
    }

    // Heal moves
    if (move.slug === 'rest') {
      if (attacker.hp >= attacker.maxHp) {
        pushEvent(events, battle, { type: 'text', side: attSideName, text: '하지만 실패했다!' });
        return;
      }
      const heal = attacker.maxHp - attacker.hp;
      attacker.hp = attacker.maxHp;
      attacker.status = 'slp';
      attacker.sleepTurns = 2;
      pushEvent(events, battle, {
        type: 'heal',
        side: attSideName,
        value: heal,
        hp: attacker.hp,
        maxHp: attacker.maxHp,
        text: `${withJosa(monLabel(attacker, attSideName), '은', '는')} 잠들어서 체력을 모두 회복했다!`,
      });
      checkStatusBerry(battle, attSideName, events);
      return;
    }
    if (move.heal || HEAL_MOVES_WEATHER.has(move.slug)) {
      let ratio = move.heal ? move.heal[0] / move.heal[1] : 0.5;
      if (HEAL_MOVES_WEATHER.has(move.slug)) {
        if (battle.weather === 'sun') ratio = 2 / 3;
        else if (battle.weather) ratio = 0.25;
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
        text: `${withJosa(monLabel(attacker, attSideName), '은', '는')} 체력을 ${actual} 회복했다!`,
      });
      return;
    }

    // Self volatile utility moves
    if (move.volatileStatus === 'focusenergy') {
      attSide.volatile.focusEnergy = true;
      pushEvent(events, battle, { type: 'text', side: attSideName, text: `${withJosa(monLabel(attacker, attSideName), '은', '는')} 기합을 모았다!` });
      return;
    }
    if (move.volatileStatus === 'endure') {
      attSide.volatile.endure = true;
      pushEvent(events, battle, { type: 'text', side: attSideName, text: `${withJosa(monLabel(attacker, attSideName), '은', '는')} 버티기 자세를 취했다!` });
      return;
    }
    if (move.volatileStatus === 'aquaring') {
      attSide.volatile.aquaRing = true;
      pushEvent(events, battle, { type: 'text', side: attSideName, text: `${monLabel(attacker, attSideName)}의 주위를 물의 베일이 감쌌다!` });
      return;
    }
    if (move.volatileStatus === 'ingrain') {
      attSide.volatile.ingrain = true;
      pushEvent(events, battle, { type: 'text', side: attSideName, text: `${withJosa(monLabel(attacker, attSideName), '은', '는')} 뿌리를 내렸다!` });
      return;
    }

    // Self boosts
    if (move.selfBoosts || (move.boosts && move.target === 'self')) {
      const b = move.selfBoosts || move.boosts;
      for (const [stat, delta] of Object.entries(b)) {
        applyStatStage(battle, attSideName, stat, delta, events, false);
      }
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
    if (!checkAccuracy(battle, attSideName, move)) {
      pushEvent(events, battle, { type: 'text', side: attSideName, text: '하지만 빗나갔다!' });
      return;
    }
    if (move.volatileStatus === 'leechseed') {
      const defTypes = getSpecies(db, defender.key)?.types || [];
      if (defTypes.includes('grass') || defSide.volatile.leechSeed) {
        pushEvent(events, battle, { type: 'text', side: defSideName, text: '하지만 효과가 없는 것 같다...' });
      } else {
        defSide.volatile.leechSeed = true;
        pushEvent(events, battle, { type: 'text', side: defSideName, text: `${monLabel(defender, defSideName)}에게 씨를 뿌렸다!` });
      }
      return;
    }
    if (move.volatileStatus === 'confusion') {
      if (defSide.volatile.confusion > 0) {
        pushEvent(events, battle, { type: 'text', side: defSideName, text: '이미 혼란 상태다!' });
      } else {
        defSide.volatile.confusion = 1 + Math.floor(Math.random() * 4);
        pushEvent(events, battle, { type: 'status', side: defSideName, value: 'confusion', text: `${withJosa(monLabel(defender, defSideName), '은', '는')} 혼란에 빠졌다!` });
      }
      return;
    }
    if (move.status) {
      const eff = getTypeEffectiveness(move.type, getSpecies(db, defender.key)?.types || [], db.rules);
      if (eff === 0 && move.type === 'electric') {
        pushEvent(events, battle, { type: 'text', side: defSideName, text: '효과가 없는 것 같다...' });
        return;
      }
      const applied = applyStatus(db, battle, defSideName, move.status, events);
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
    pushEvent(events, battle, { type: 'text', side: attSideName, text: `${move.nameKo}의 효과가 나타났다!` });
    return;
  }

  // Damaging move checks
  if (checkDefensiveAbilityImmunity(battle, defSideName, move, events)) return;

  if (move.ohko) {
    if (attacker.level < defender.level) {
      pushEvent(events, battle, { type: 'text', side: attSideName, text: '하지만 전혀 통하지 않았다!' });
      return;
    }
    const ohkoAcc = 30 + (attacker.level - defender.level);
    if (Math.random() * 100 >= ohkoAcc) {
      pushEvent(events, battle, { type: 'text', side: attSideName, text: '하지만 빗나갔다!' });
      return;
    }
    if (getTypeEffectiveness(move.type, getSpecies(db, defender.key)?.types || [], db.rules) === 0) {
      pushEvent(events, battle, { type: 'text', side: defSideName, text: '효과가 없는 것 같다...' });
      return;
    }
    dealDamageWithSurvival(battle, defSideName, defender.hp, events, {
      effectiveness: 1,
      crit: false,
      text: '일격필살!',
    });
    return;
  }

  if (!checkAccuracy(battle, attSideName, move)) {
    pushEvent(events, battle, { type: 'text', side: attSideName, text: '하지만 빗나갔다!' });
    return;
  }

  const hits = rollHitCount(move.multihit);
  let totalDamage = 0;
  let lastEff = 1;
  let hitsLanded = 0;

  for (let h = 0; h < hits; h++) {
    if (defender.hp <= 0) break;
    const crit = rollCrit(move, attacker, attSide, defender);
    const calc = computeDamage(db, battle, attSideName, move, {
      crit,
      forceNeutralType: move.slug === 'struggle',
    });
    if (calc.eff === 0) {
      pushEvent(events, battle, {
        type: 'damage',
        side: defSideName,
        value: 0,
        effectiveness: 0,
        hp: defender.hp,
        maxHp: defender.maxHp,
        text: '효과가 없는 것 같다...',
      });
      return;
    }
    lastEff = calc.eff;
    const dealt = dealDamageWithSurvival(battle, defSideName, calc.damage, events, {
      effectiveness: calc.eff,
      crit: calc.crit,
      moveNameKo: move.nameKo,
      text: `${monLabel(defender, defSideName)}에게 ${calc.damage}의 피해!${calc.crit ? ' 급소에 맞았다!' : ''}${
        calc.eff >= 2 ? ' 효과가 굉장했다!' : calc.eff > 0 && calc.eff < 1 ? ' 효과가 별로인 듯하다...' : ''
      }`,
    });
    totalDamage += dealt;
    hitsLanded += 1;

    // Fire move thaws frozen defender
    if (move.type === 'fire' && defender.status === 'frz' && defender.hp > 0) {
      defender.status = null;
      pushEvent(events, battle, {
        type: 'status',
        side: defSideName,
        value: null,
        text: `${monLabel(defender, defSideName)}의 얼음이 녹았다!`,
      });
    }
  }

  if (hits > 1 && hitsLanded > 0) {
    pushEvent(events, battle, { type: 'text', side: defSideName, text: `${hitsLanded}번 맞았다!` });
  }

  if (totalDamage > 0) {
    // Drain
    if (move.drain && attacker.hp > 0) {
      const heal = Math.max(1, Math.floor((totalDamage * move.drain[0]) / move.drain[1]));
      const actual = Math.min(attacker.maxHp - attacker.hp, heal);
      if (actual > 0) {
        attacker.hp += actual;
        pushEvent(events, battle, {
          type: 'heal',
          side: attSideName,
          value: actual,
          hp: attacker.hp,
          maxHp: attacker.maxHp,
          text: `${withJosa(monLabel(attacker, attSideName), '은', '는')} 체력을 ${actual} 흡수했다!`,
        });
      }
    }
    // Shell Bell
    if (attacker.heldItem === 'shell-bell' && attacker.hp > 0) {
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
          text: `${withJosa(monLabel(attacker, attSideName), '은', '는')} 조개껍질방울로 체력을 ${actual} 회복했다!`,
        });
      }
    }
    // Recoil
    if (move.recoil && attacker.hp > 0) {
      const recoilDmg = Math.max(1, Math.floor((totalDamage * move.recoil[0]) / move.recoil[1]));
      dealDamageWithSurvival(battle, attSideName, recoilDmg, events, {
        ignoreSash: true,
        text: `${withJosa(monLabel(attacker, attSideName), '은', '는')} 반동으로 ${recoilDmg}의 피해를 입었다!`,
      });
    }
    // Life Orb recoil
    if (attacker.heldItem === 'life-orb' && attacker.hp > 0) {
      const loDmg = Math.max(1, Math.floor(attacker.maxHp / 10));
      dealDamageWithSurvival(battle, attSideName, loDmg, events, {
        ignoreSash: true,
        text: `${withJosa(monLabel(attacker, attSideName), '은', '는')} 생명의구슬의 반동으로 체력을 ${loDmg} 잃었다!`,
      });
    }

    // Contact reactions (Rocky Helmet, Static, Flame Body, Poison Point)
    const isContact = Array.isArray(move.flags) && move.flags.includes('contact');
    if (isContact && attacker.hp > 0) {
      if (defender.heldItem === 'rocky-helmet') {
        const rhDmg = Math.max(1, Math.floor(attacker.maxHp / 6));
        dealDamageWithSurvival(battle, attSideName, rhDmg, events, {
          ignoreSash: true,
          text: `${withJosa(monLabel(attacker, attSideName), '은', '는')} 울퉁불퉁멧으로 ${rhDmg}의 피해를 입었다!`,
        });
      }
      const contactAb = STATUS_ABILITY_CONTACT[defender.ability];
      if (contactAb && attacker.hp > 0 && Math.random() * 100 < contactAb.chance) {
        applyStatus(db, battle, attSideName, contactAb.status, events, contactAb.text);
      }
    }

    // Self boosts from attacking move (e.g. Close Combat, Leaf Storm)
    if (move.selfBoosts && attacker.hp > 0) {
      for (const [stat, delta] of Object.entries(move.selfBoosts)) {
        applyStatStage(battle, attSideName, stat, delta, events, false);
      }
    }

    // Secondaries
    if (defender.hp > 0 && Array.isArray(move.secondaries)) {
      for (const sec of move.secondaries) {
        applySecondaryEffect(db, battle, attSideName, defSideName, sec, events);
      }
    }
    // Razor Fang 10% flinch
    if (
      defender.hp > 0 &&
      attacker.heldItem === 'razor-fang' &&
      !(move.secondaries || []).some((s) => s.volatileStatus === 'flinch') &&
      Math.random() < 0.1 &&
      !isDevPlayer(battle, defSideName)
    ) {
      defSide.volatile.flinch = true;
    }
  }
  void lastEff;
}

/** Eggs (`mon.isEgg`) never battle: no lead, no switch-in, no EXP / EVs, no damage. */
const canBattle = (m) => Boolean(m) && m.isEgg !== true && m.hp > 0;

function findNextHealthyIndex(team, excludeIdx = -1) {
  return team.findIndex((m, idx) => idx !== excludeIdx && canBattle(m));
}

/** EV yield of a defeated species: its highest base stat(s), +1 / +2 / +3 by base-stat total (<450 / <530 / ≥530). */
export function getEvYield(species) {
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
  const stats = calcStats(species, mon.level, mon.ivs || {}, mon.evs, mon.nature, db?.rules);
  mon.stats = stats;
  mon.maxHp = stats.hp;
  if ((mon.hp ?? 0) <= 0) mon.hp = 0;
  else mon.hp = clamp(mon.hp + Math.max(0, stats.hp - oldMax), 1, stats.hp);
  return gained;
}

/** Gives EVs to the living participants (or the first living party member) of the region party. Never in dev mode. */
function awardEnemyFaintEvs(db, battle, defeatedEnemy, regionState, events) {
  if (battle?.devMode === true || regionState?.devMode === true) return;
  if (!regionState || !Array.isArray(regionState.party)) return;
  const yieldMap = getEvYield(getSpecies(db, defeatedEnemy?.key));
  if (!Object.keys(yieldMap).length) return;
  const participants = Array.isArray(battle.participants) && battle.participants.length ? new Set(battle.participants) : null;
  const firstLivingIdx = regionState.party.findIndex(canBattle);
  regionState.party.forEach((mon, i) => {
    if (!canBattle(mon)) return;
    if (participants ? !participants.has(mon.uid) : i !== firstLivingIdx) return;
    const gained = applyEvGain(db, mon, yieldMap);
    if (Object.keys(gained).length) {
      if (!Array.isArray(battle.evGains)) battle.evGains = [];
      battle.evGains.push({ uid: mon.uid, gained });
    }
  });
}

function awardEnemyFaintExp(db, battle, defeatedEnemy, regionState, events) {
  syncPlayerTeamToRegion(battle, regionState);
  // Developer mode never grants EXP, so no level-up, move or evolution can follow either.
  if (battle.devMode === true || regionState?.devMode === true) return;
  awardEnemyFaintEvs(db, battle, defeatedEnemy, regionState, events);
  const isTrainer = battle.kind === 'trainer' || battle.kind === 'boss';
  const isWildBoss = battle.kind === 'wildBoss';
  // Eggs are left out of the EXP share (the party list itself is never reordered).
  const party = Array.isArray(regionState?.party) ? regionState.party : [];
  const expView = party.some((m) => m?.isEgg === true)
    ? { ...regionState, party: party.filter((m) => m?.isEgg !== true) }
    : regionState;
  const expRes = grantExpToParty(db, expView, defeatedEnemy, isTrainer, isWildBoss, battle.participants);
  pullNewStatsIntoBattleMon(regionState, battle);
  for (const g of expRes.gains) {
    battle.expGains.push(g);
    let txt = `${withJosa(g.nameKo, '은', '는')} 경험치 ${withJosa(String(g.expGained), '을', '를')} 얻었다!`;
    if (g.leveledUp) txt += ` (Lv.${g.oldLevel} → Lv.${g.newLevel})`;
    pushEvent(events, battle, {
      type: 'text',
      side: 'player',
      value: g,
      text: txt,
    });
  }
}

function computePrizeMoney(battle, regionState) {
  if (battle.kind !== 'trainer' && battle.kind !== 'boss') return 0;
  const mult = battle.enemyTrainer?.prizeMult ?? 4;
  const maxLv = Math.max(1, ...battle.enemySide.team.map((m) => m.level || 1));
  let prize = mult * 4 * maxLv;
  const hasAmulet = (battle.participants || []).some((uid) => {
    const mon =
      battle.playerSide.team.find((m) => m.uid === uid) ||
      regionState?.party?.find((m) => m.uid === uid);
    return mon?.heldItem === 'amulet-coin';
  });
  if (hasAmulet) prize *= 2;
  return prize;
}

function checkFaintsAndOutcome(db, battle, regionState, events) {
  if (battle.outcome) return true;

  const pActive = getActive(battle, 'player');
  const eActive = getActive(battle, 'enemy');

  if (eActive && eActive.hp <= 0) {
    pushEvent(events, battle, {
      type: 'faint',
      side: 'enemy',
      hp: 0,
      maxHp: eActive.maxHp,
      text: `${withJosa(monLabel(eActive, 'enemy'), '은', '는')} 쓰러졌다!`,
    });
    awardEnemyFaintExp(db, battle, eActive, regionState, events);

    const nextE = findNextHealthyIndex(battle.enemySide.team, battle.enemySide.activeIdx);
    if (nextE !== -1) {
      battle.enemySide.activeIdx = nextE;
      battle.enemySide.stages = createEmptyStages();
      battle.enemySide.volatile = createEmptyVolatile();
      const nextMon = battle.enemySide.team[nextE];
      pushEvent(events, battle, {
        type: 'switch',
        side: 'enemy',
        value: nextE,
        hp: nextMon.hp,
        maxHp: nextMon.maxHp,
        text: `${withJosa(trainerLabel(battle.enemyTrainer), '은', '는')} ${withJosa(nextMon.nickname, '을', '를')} 내보냈다!`,
      });
      applySwitchInAbility(db, battle, 'enemy', events);
    } else {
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
            ? `승부에서 이겼다! 상금 ${battle.prizeMoney.toLocaleString()}원을 받았다!`
            : `야생 포켓몬을 물리쳤다!`,
      });
      return true;
    }
  }

  if (pActive && pActive.hp <= 0) {
    pushEvent(events, battle, {
      type: 'faint',
      side: 'player',
      hp: 0,
      maxHp: pActive.maxHp,
      text: `${withJosa(monLabel(pActive, 'player'), '은', '는')} 쓰러졌다!`,
    });
    const nextP = findNextHealthyIndex(battle.playerSide.team, battle.playerSide.activeIdx);
    if (nextP !== -1) {
      battle.forcedSwitch = true;
      pushEvent(events, battle, {
        type: 'text',
        side: 'player',
        text: '다음에 내보낼 포켓몬을 선택하세요!',
      });
    } else {
      battle.outcome = 'lose';
      pushEvent(events, battle, {
        type: 'lose',
        text: '눈앞이 깜깜해졌다... 포켓몬센터에서 회복하세요!',
      });
      return true;
    }
  }

  return false;
}

function runEndOfTurn(db, battle, events) {
  if (battle.outcome || battle.forcedSwitch) return;

  // Reset single-turn volatiles
  battle.playerSide.volatile.protect = false;
  battle.enemySide.volatile.protect = false;
  battle.playerSide.volatile.flinch = false;
  battle.enemySide.volatile.flinch = false;
  battle.playerSide.volatile.endure = false;
  battle.enemySide.volatile.endure = false;

  // Weather chip & countdown (Gen 9: Snow does NOT chip damage!)
  if (battle.weather) {
    if (battle.weather === 'sand') {
      for (const sideName of ['player', 'enemy']) {
        const mon = getActive(battle, sideName);
        if (!mon || mon.hp <= 0) continue;
        const types = getSpecies(db, mon.key)?.types || [];
        if (types.includes('rock') || types.includes('ground') || types.includes('steel')) continue;
        const chip = Math.max(1, Math.floor(mon.maxHp / 16));
        dealDamageWithSurvival(battle, sideName, chip, events, {
          ignoreSash: true,
          text: `${withJosa(monLabel(mon, sideName), '은', '는')} 모래바람에 피해를 ${chip} 입었다!`,
        });
      }
    }
    battle.weatherTurns = Math.max(0, (battle.weatherTurns || 1) - 1);
    if (battle.weatherTurns === 0) {
      const oldW = WEATHER_KO[battle.weather] || battle.weather;
      battle.weather = null;
      pushEvent(events, battle, { type: 'weather', value: null, text: `${withJosa(oldW, '이', '가')} 그쳤다.` });
    }
  }

  // Residual heal / damage per active mon
  for (const sideName of ['player', 'enemy']) {
    const side = getSide(battle, sideName);
    const mon = getActive(battle, sideName);
    if (!mon || mon.hp <= 0) continue;

    if (mon.heldItem === 'leftovers' && mon.hp < mon.maxHp) {
      const heal = Math.max(1, Math.floor(mon.maxHp / 16));
      const actual = Math.min(mon.maxHp - mon.hp, heal);
      mon.hp += actual;
      pushEvent(events, battle, {
        type: 'heal',
        side: sideName,
        value: actual,
        hp: mon.hp,
        maxHp: mon.maxHp,
        text: `${withJosa(monLabel(mon, sideName), '은', '는')} 먹다남은음식으로 체력을 ${actual} 회복했다!`,
      });
    }

    if ((side.volatile.aquaRing || side.volatile.ingrain) && mon.hp < mon.maxHp) {
      const heal = Math.max(1, Math.floor(mon.maxHp / 16));
      const actual = Math.min(mon.maxHp - mon.hp, heal);
      mon.hp += actual;
      pushEvent(events, battle, {
        type: 'heal',
        side: sideName,
        value: actual,
        hp: mon.hp,
        maxHp: mon.maxHp,
        text: `${withJosa(monLabel(mon, sideName), '은', '는')} 체력을 ${actual} 회복했다!`,
      });
    }

    if (side.volatile.leechSeed) {
      const oppName = oppSideName(sideName);
      const opp = getActive(battle, oppName);
      const chip = Math.max(1, Math.floor(mon.maxHp / 8));
      const dealt = dealDamageWithSurvival(battle, sideName, chip, events, {
        ignoreSash: true,
        text: `${monLabel(mon, sideName)}의 체력이 씨뿌리기로 ${chip} 흡수되었다!`,
      });
      if (opp && opp.hp > 0 && opp.hp < opp.maxHp) {
        opp.hp = Math.min(opp.maxHp, opp.hp + dealt);
      }
    }

    if (mon.hp > 0) {
      if (mon.status === 'brn') {
        const chip = Math.max(1, Math.floor(mon.maxHp / 16));
        dealDamageWithSurvival(battle, sideName, chip, events, {
          ignoreSash: true,
          text: `${withJosa(monLabel(mon, sideName), '은', '는')} 화상으로 ${chip}의 피해를 입었다!`,
        });
      } else if (mon.status === 'psn') {
        const chip = Math.max(1, Math.floor(mon.maxHp / 8));
        dealDamageWithSurvival(battle, sideName, chip, events, {
          ignoreSash: true,
          text: `${withJosa(monLabel(mon, sideName), '은', '는')} 독으로 ${chip}의 피해를 입었다!`,
        });
      } else if (mon.status === 'tox') {
        mon.toxCounter = Math.max(1, (mon.toxCounter || 0) + 1);
        const chip = Math.max(1, Math.floor((mon.maxHp * mon.toxCounter) / 16));
        dealDamageWithSurvival(battle, sideName, chip, events, {
          ignoreSash: true,
          text: `${withJosa(monLabel(mon, sideName), '은', '는')} 맹독으로 ${chip}의 피해를 입었다!`,
        });
      }
    }
  }

  // Decrement screens
  for (const sideName of ['player', 'enemy']) {
    const s = getSide(battle, sideName).screens;
    for (const k of ['reflect', 'lightScreen', 'auroraVeil', 'mist', 'tailwind']) {
      if (s[k] > 0) s[k] -= 1;
    }
  }
}

function chooseEnemyMove(db, battle) {
  const enemy = getActive(battle, 'enemy');
  const player = getActive(battle, 'player');
  const enemySide = battle.enemySide;
  if (!enemy || !player) return { moveIdx: -1, moveSlug: 'struggle', slot: null };

  const locked = enemySide.volatile.choiceLock;
  const available = enemy.moves
    .map((slot, idx) => ({ slot, idx, move: getMoveData(db, slot.slug) }))
    .filter((entry) => entry.slot.pp > 0 && entry.move && (!locked || entry.slot.slug === locked));

  if (available.length === 0) {
    return { moveIdx: -1, moveSlug: 'struggle', slot: null };
  }

  let bestScore = -9999;
  let best = available[0];
  const playerTypes = getSpecies(db, player.key)?.types || [];

  for (const entry of available) {
    const m = entry.move;
    let score = 0;
    if (m.category === 'status') {
      if (m.heal || m.slug === 'rest' || HEAL_MOVES_WEATHER.has(m.slug)) {
        const hpRatio = enemy.hp / enemy.maxHp;
        score = hpRatio < 0.45 ? 110 : hpRatio < 0.65 ? 45 : -20;
      } else if (m.status) {
        score = !player.status && !isStatusImmune(db, player, m.status) ? 62 : -40;
      } else if (m.slug === 'reflect' && enemySide.screens.reflect === 0) {
        score = enemy.hp / enemy.maxHp > 0.6 ? 55 : 10;
      } else if (m.slug === 'light-screen' && enemySide.screens.lightScreen === 0) {
        score = enemy.hp / enemy.maxHp > 0.6 ? 55 : 10;
      } else if (m.selfBoosts || (m.boosts && m.target === 'self')) {
        score = enemy.hp / enemy.maxHp > 0.6 ? 48 : 5;
      } else {
        score = 22;
      }
    } else {
      const eff = getTypeEffectiveness(m.type, playerTypes, db.rules);
      const abilityImmune =
        (m.type === 'ground' && player.ability === 'levitate') ||
        (m.type === 'fire' && player.ability === 'flash-fire') ||
        (m.type === 'water' && (player.ability === 'water-absorb' || player.ability === 'dry-skin')) ||
        (m.type === 'electric' && player.ability === 'volt-absorb');
      if (eff === 0 || abilityImmune) {
        score = -100;
      } else {
        const est = computeDamage(db, battle, 'enemy', m, { crit: false, fixedRandom: 0.92 });
        score = est.damage * 1.6;
        if (est.damage >= player.hp) score += 180; // lethal preference
        if (eff >= 2) score += 25;
        if (m.priority > 0 && est.damage >= player.hp) score += 60;
        if (m.accuracy != null && m.accuracy < 80) score -= 12;
      }
    }
    score += Math.random() * 8;
    if (score > bestScore) {
      bestScore = score;
      best = entry;
    }
  }

  return { moveIdx: best.idx, moveSlug: best.slot.slug, slot: best.slot };
}

const ENEMY_HEAL_AMOUNTS = Object.freeze({
  potion: 20,
  'super-potion': 60,
  'hyper-potion': 120,
});

/** Enemy turn decision: a trainer with heal items left uses one when its active mon is below 25% HP. */
function chooseEnemyAction(db, battle) {
  const enemy = getActive(battle, 'enemy');
  if (
    Array.isArray(battle.enemyHealItems) &&
    battle.enemyHealItems.length > 0 &&
    enemy &&
    enemy.hp > 0 &&
    enemy.hp < enemy.maxHp * 0.25
  ) {
    return { healItem: battle.enemyHealItems[0], moveIdx: -1, moveSlug: null, slot: null };
  }
  return chooseEnemyMove(db, battle);
}

function useEnemyHealItem(db, battle, events) {
  const enemy = getActive(battle, 'enemy');
  const itemSlug = battle.enemyHealItems.shift();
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
      ? `${monLabel(enemy, 'enemy')}의 체력과 상태이상이 회복되었다!`
      : `${monLabel(enemy, 'enemy')}의 체력이 회복되었다!`,
  });
}

function runEnemyAction(db, battle, choice, events) {
  if (choice.healItem) useEnemyHealItem(db, battle, events);
  else executeMove(db, battle, 'enemy', choice.moveSlug, choice.slot, events);
}

function getMovePriority(db, moveSlug) {
  const m = getMoveData(db, moveSlug);
  return m?.priority ?? 0;
}

function storeCaughtMon(regionState, caughtMon) {
  if (!regionState) return 'party';
  if (!Array.isArray(regionState.party)) regionState.party = [];
  if (regionState.party.length < PARTY_CAPACITY) {
    regionState.party.push(caughtMon);
    return 'party';
  }
  storeMonInPC(regionState, caughtMon);
  return 'pc';
}

function tryCatchBall(db, battle, itemSlug, regionState, events) {
  const item = db?.items?.[itemSlug];
  if (!item || item.pocket !== 'balls') {
    return { invalid: true, msg: '사용할 수 없는 볼입니다.' };
  }
  if (!battle.catchable) {
    return { invalid: true, msg: '트레이너의 포켓몬은 잡을 수 없어요!' };
  }
  const qty = regionState?.bag?.[itemSlug] || 0;
  if (qty <= 0) {
    return { invalid: true, msg: `${withJosa(item.nameKo || itemSlug, '이', '가')} 부족해요.` };
  }

  // Consume ball
  regionState.bag[itemSlug] = qty - 1;
  if (regionState.bag[itemSlug] <= 0) delete regionState.bag[itemSlug];

  const target = getActive(battle, 'enemy');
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
      case 'dusk-ball': ballBonus = battle.bg && /cave|distortion|night/i.test(battle.bg) ? 3.0 : 1.0; break;
      case 'net-ball': ballBonus = targetTypes.some((t) => t === 'water' || t === 'bug') ? 3.5 : 1.0; break;
      case 'dive-ball': ballBonus = battle.bg && /water/i.test(battle.bg) ? 3.5 : 1.0; break;
      case 'nest-ball': ballBonus = target.level < 30 ? Math.max(1, (41 - target.level) / 10) : 1.0; break;
      case 'repeat-ball': ballBonus = (regionState.pokedexCaught || []).includes(String(target.key)) ? 3.5 : 1.0; break;
      case 'timer-ball': ballBonus = Math.min(4.0, 1 + Math.max(0, battle.turn - 1) * (1229 / 4096)); break;
      default: ballBonus = item.ballBonus ?? 1.0; break;
    }

    let statusBonus = 1.0;
    if (target.status === 'slp' || target.status === 'frz') statusBonus = 2.5;
    else if (target.status === 'par' || target.status === 'brn' || target.status === 'psn' || target.status === 'tox') statusBonus = 1.5;

    const captureRate = species?.captureRate ?? 45;
    const maxHp = Math.max(1, target.maxHp);
    const curHp = clamp(target.hp, 1, maxHp);
    const a = (((3 * maxHp - 2 * curHp) * captureRate * ballBonus) / (3 * maxHp)) * statusBonus;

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
    text: `${withJosa(item.nameKo || itemSlug, '을', '를')} 던졌다! (${shakes}번 흔들림)`,
  });

  if (caught) {
    const caughtMon = clone(target);
    if (itemSlug === 'heal-ball' || item.healOnCatch) healMon(caughtMon);
    if (itemSlug === 'luxury-ball') caughtMon.happiness = Math.min(255, (caughtMon.happiness ?? 70) + 15);
    const storedIn = storeCaughtMon(regionState, caughtMon);
    markCaught(regionState, caughtMon.key);
    awardEnemyFaintExp(db, battle, target, regionState, events);
    battle.outcome = 'caught';
    if (regionState) regionState.battlesWon = (regionState.battlesWon || 0) + 1;
    pushEvent(events, battle, {
      type: 'caught',
      side: 'enemy',
      ballSlug: itemSlug,
      shakes,
      caught: true,
      value: { mon: caughtMon, storedIn },
      text: `신난다! ${withJosa(caughtMon.nickname, '을', '를')} 잡았다!${storedIn === 'pc' ? ' (PC 박스로 전송됨)' : ''}`,
    });
  } else {
    pushEvent(events, battle, {
      type: 'text',
      side: 'enemy',
      text: shakes === 3 ? '아깝다! 조금만 더 하면 잡을 수 있었는데!' : '야생 포켓몬이 볼에서 튀어나왔다!',
    });
  }

  return { invalid: false, caught, shakes };
}

function useBattleItem(db, battle, itemSlug, partyIdx, regionState, events) {
  const item = db?.items?.[itemSlug];
  if (!item) return { invalid: true, msg: '알 수 없는 도구입니다.' };
  const qty = regionState?.bag?.[itemSlug] || 0;
  if (qty <= 0) return { invalid: true, msg: `${withJosa(item.nameKo || itemSlug, '이', '가')} 부족해요.` };

  if (item.flee) {
    if (!battle.canRun) return { invalid: true, msg: '트레이너 배틀에서는 도망칠 수 없어요!' };
    regionState.bag[itemSlug] = qty - 1;
    if (regionState.bag[itemSlug] <= 0) delete regionState.bag[itemSlug];
    battle.outcome = 'ran';
    pushEvent(events, battle, {
      type: 'ran',
      text: `${withJosa(item.nameKo, '을', '를')} 사용해 무사히 도망쳤다!`,
    });
    return { invalid: false, fled: true };
  }

  const targetIdx = partyIdx != null ? partyIdx : battle.playerSide.activeIdx;
  const mon = battle.playerSide.team[targetIdx];
  if (!mon) return { invalid: true, msg: '대상 포켓몬을 찾을 수 없어요.' };
  if (mon.isEgg === true) return { invalid: true, msg: '알에게는 사용할 수 없어요.' };
  const sideTag = targetIdx === battle.playerSide.activeIdx ? 'player' : undefined;

  if (item.statBoost) {
    if (targetIdx !== battle.playerSide.activeIdx || mon.hp <= 0) {
      return { invalid: true, msg: '전투 중인 포켓몬에게만 사용할 수 있어요.' };
    }
    regionState.bag[itemSlug] = qty - 1;
    if (regionState.bag[itemSlug] <= 0) delete regionState.bag[itemSlug];
    for (const [stat, delta] of Object.entries(item.statBoost)) {
      applyStatStage(battle, 'player', stat, delta, events, false);
    }
    return { invalid: false };
  }

  if (item.critBoost) {
    if (targetIdx !== battle.playerSide.activeIdx || mon.hp <= 0) {
      return { invalid: true, msg: '전투 중인 포켓몬에게만 사용할 수 있어요.' };
    }
    regionState.bag[itemSlug] = qty - 1;
    if (regionState.bag[itemSlug] <= 0) delete regionState.bag[itemSlug];
    battle.playerSide.stages.crit = clamp((battle.playerSide.stages.crit || 0) + item.critBoost, 0, 3);
    pushEvent(events, battle, {
      type: 'stat',
      side: 'player',
      text: `${mon.nickname}의 급소율이 크게 올랐다!`,
    });
    return { invalid: false };
  }

  if (item.mist) {
    regionState.bag[itemSlug] = qty - 1;
    if (regionState.bag[itemSlug] <= 0) delete regionState.bag[itemSlug];
    battle.playerSide.screens.mist = 5;
    pushEvent(events, battle, {
      type: 'text',
      side: 'player',
      text: '이펙트가드로 능력이 떨어지지 않게 되었다!',
    });
    return { invalid: false };
  }

  if (item.revivePct) {
    if (mon.hp > 0) return { invalid: true, msg: '쓰러진 포켓몬에게만 사용할 수 있어요.' };
    regionState.bag[itemSlug] = qty - 1;
    if (regionState.bag[itemSlug] <= 0) delete regionState.bag[itemSlug];
    mon.hp = Math.max(1, Math.floor((mon.maxHp * item.revivePct) / 100));
    mon.status = null;
    mon.sleepTurns = 0;
    mon.toxCounter = 0;
    pushEvent(events, battle, {
      type: 'heal',
      side: sideTag,
      value: mon.hp,
      hp: mon.hp,
      maxHp: mon.maxHp,
      text: `${withJosa(item.nameKo, '을', '를')} 사용해 ${withJosa(mon.nickname, '이', '가')} 기운을 차렸다!`,
    });
    return { invalid: false };
  }

  if (item.healHp || item.healPct || item.cures) {
    if (mon.hp <= 0) return { invalid: true, msg: '쓰러진 포켓몬에게는 기력의조각을 사용하세요.' };
    const needsHp = Boolean((item.healHp || item.healPct) && mon.hp < mon.maxHp);
    const needsCure = Boolean(
      item.cures && mon.status && (item.cures.includes('all') || item.cures.includes(mon.status))
    );
    if (!needsHp && !needsCure) {
      return { invalid: true, msg: '지금은 사용해도 효과가 없어요.' };
    }
    regionState.bag[itemSlug] = qty - 1;
    if (regionState.bag[itemSlug] <= 0) delete regionState.bag[itemSlug];
    let msg = `${withJosa(item.nameKo, '을', '를')} 사용했다!`;
    if (needsHp) {
      const healAmt = item.healPct ? Math.floor((mon.maxHp * item.healPct) / 100) : item.healHp;
      const actual = Math.min(mon.maxHp - mon.hp, healAmt);
      mon.hp += actual;
      msg = `${mon.nickname}의 체력이 ${actual} 회복되었다!`;
      pushEvent(events, battle, { type: 'heal', side: sideTag, value: actual, hp: mon.hp, maxHp: mon.maxHp, text: msg });
    }
    if (needsCure) {
      const prev = STATUS_KO[mon.status] || mon.status;
      mon.status = null;
      mon.sleepTurns = 0;
      mon.toxCounter = 0;
      pushEvent(events, battle, {
        type: 'status',
        side: sideTag,
        value: null,
        hp: mon.hp,
        maxHp: mon.maxHp,
        text: `${mon.nickname}의 ${prev} 상태가 회복되었다!`,
      });
    }
    return { invalid: false };
  }

  if (item.ppRestore) {
    const targets = item.allMoves ? mon.moves : [mon.moves.find((m) => m.pp < m.maxPp)].filter(Boolean);
    if (targets.length === 0 || targets.every((m) => m.pp >= m.maxPp)) {
      return { invalid: true, msg: 'PP가 이미 가득해요.' };
    }
    regionState.bag[itemSlug] = qty - 1;
    if (regionState.bag[itemSlug] <= 0) delete regionState.bag[itemSlug];
    for (const slot of targets) {
      slot.pp = Math.min(slot.maxPp, slot.pp + item.ppRestore);
    }
    pushEvent(events, battle, { type: 'text', side: sideTag, text: `${mon.nickname}의 기술 PP가 회복되었다!` });
    return { invalid: false };
  }

  return { invalid: true, msg: '배틀 중에는 사용할 수 없는 도구예요.' };
}

function finalizeResult(db, battle, events, outcome, turnCost, regionState) {
  // Developer mode turns are always free (the caller never spends study points).
  const result = { battle, events, outcome, turnCost: battle.devMode === true ? 0 : turnCost };
  if (outcome === 'win' || outcome === 'caught') {
    result.reward = {
      money: battle.prizeMoney || 0,
      expGains: battle.expGains || [],
    };
  }
  if (regionState) {
    if (battle.devMode === true) {
      normalizeDevPlayerSide(battle);
      refillDevBag(db, regionState);
    }
    syncPlayerTeamToRegion(battle, regionState);
    if (outcome) {
      stampStageResult(db, battle, regionState, outcome);
      regionState.activeBattle = null;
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
    const stage = (db?.story?.stages || []).find((s) => s.id === battle.stageId);
    if (Array.isArray(stage?.encounters?.pool) && stage.encounters.pool.length > 0) {
      prog.wildSteps = (prog.wildSteps || 0) + 1;
    }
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
  const catchable = opts.catchable ?? !isTrainer;

  const playerTeam = (regionState?.party || []).map((m) => clone(m));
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
    enemyTeam = (enemyTrainer.party || []).map((p) => {
      const m = createMon(db, p.key, p.level, {
        originRegion: 'sinnoh',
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
      }
      if (regionState) markSeen(regionState, m.key);
      return m;
    });
  } else if (wildMon) {
    const m = clone(wildMon);
    if (regionState) markSeen(regionState, m.key);
    enemyTeam = [m];
  } else {
    throw new Error('상대 포켓몬 정보가 없습니다.');
  }

  const battle = {
    kind,
    stageId,
    bg,
    enemyGround,
    playerGround,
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
  if (opts.devMode === true) {
    battle.devMode = true;
    normalizeDevPlayerSide(battle);
  }

  if (isTrainer && Array.isArray(enemyTrainer?.healItems) && enemyTrainer.healItems.length > 0) {
    battle.enemyHealItems = [...enemyTrainer.healItems];
  }

  const introEvents = [];
  const pSpe = calcEffectiveSpeed(battle, 'player');
  const eSpe = calcEffectiveSpeed(battle, 'enemy');
  const order = pSpe >= eSpe ? ['player', 'enemy'] : ['enemy', 'player'];
  for (const s of order) {
    applySwitchInAbility(db, battle, s, introEvents);
  }
  battle.introEvents = introEvents;

  if (regionState) {
    regionState.activeBattle = battle;
  }

  return battle;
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
      text: '이미 종료된 배틀입니다.',
    });
    return { battle, events, outcome: battle?.outcome ?? null, turnCost: 0 };
  }
  if (!action || !action.type) {
    pushEvent(events, battle, { type: 'text', invalid: true, text: '올바른 행동을 선택하세요.' });
    return finalizeResult(db, battle, events, battle.outcome, 0, regionState);
  }

  // Forced switch after faint (turnCost = 0, enemy does not act)
  if (battle.forcedSwitch) {
    if (action.type !== 'switch') {
      pushEvent(events, battle, { type: 'text', invalid: true, text: '쓰러진 포켓몬을 대신할 포켓몬을 선택하세요.' });
      return finalizeResult(db, battle, events, null, 0, regionState);
    }
    const idx = action.partyIdx;
    const nextMon = battle.playerSide.team[idx];
    if (!canBattle(nextMon) || idx === battle.playerSide.activeIdx) {
      pushEvent(events, battle, { type: 'text', invalid: true, text: nextMon?.isEgg ? '알은 싸울 수 없어요!' : '전투할 수 있는 다른 포켓몬을 선택하세요.' });
      return finalizeResult(db, battle, events, null, 0, regionState);
    }
    battle.playerSide.activeIdx = idx;
    battle.playerSide.stages = createEmptyStages();
    battle.playerSide.volatile = createEmptyVolatile();
    battle.forcedSwitch = false;
    addParticipant(battle, nextMon.uid);
    pushEvent(events, battle, {
      type: 'switch',
      side: 'player',
      value: idx,
      hp: nextMon.hp,
      maxHp: nextMon.maxHp,
      text: `가랏! ${nextMon.nickname}!`,
    });
    applySwitchInAbility(db, battle, 'player', events);
    return finalizeResult(db, battle, events, battle.outcome, 0, regionState);
  }

  // Run (turnCost = 0)
  if (action.type === 'run') {
    if (!battle.canRun) {
      pushEvent(events, battle, { type: 'text', invalid: true, text: '트레이너 배틀에서는 도망칠 수 없어요!' });
      return finalizeResult(db, battle, events, null, 0, regionState);
    }
    const pSpe = calcEffectiveSpeed(battle, 'player');
    const eSpe = calcEffectiveSpeed(battle, 'enemy');
    battle.escapeAttempts = (battle.escapeAttempts || 0) + 1;
    const odds = ((pSpe * 128) / Math.max(1, eSpe) + 30 * battle.escapeAttempts) % 256;
    if (pSpe >= eSpe || Math.floor(Math.random() * 256) < odds || battle.escapeAttempts >= 3) {
      battle.outcome = 'ran';
      pushEvent(events, battle, { type: 'ran', text: '무사히 도망쳤다!' });
    } else {
      pushEvent(events, battle, { type: 'text', text: '도망칠 수 없었다!' });
    }
    return finalizeResult(db, battle, events, battle.outcome, 0, regionState);
  }

  // Voluntary switch (turnCost = 1)
  if (action.type === 'switch') {
    const idx = action.partyIdx;
    const nextMon = battle.playerSide.team[idx];
    if (!canBattle(nextMon) || idx === battle.playerSide.activeIdx) {
      pushEvent(events, battle, { type: 'text', invalid: true, text: nextMon?.isEgg ? '알은 싸울 수 없어요!' : '교체할 수 있는 다른 포켓몬을 선택하세요.' });
      return finalizeResult(db, battle, events, null, 0, regionState);
    }
    const prevMon = getActive(battle, 'player');
    battle.playerSide.activeIdx = idx;
    battle.playerSide.stages = createEmptyStages();
    battle.playerSide.volatile = createEmptyVolatile();
    addParticipant(battle, nextMon.uid);
    pushEvent(events, battle, {
      type: 'switch',
      side: 'player',
      value: idx,
      hp: nextMon.hp,
      maxHp: nextMon.maxHp,
      text: `${prevMon.nickname}, 돌아와! 가랏! ${nextMon.nickname}!`,
    });
    applySwitchInAbility(db, battle, 'player', events);

    const enemyChoice = chooseEnemyAction(db, battle);
    runEnemyAction(db, battle, enemyChoice, events);
    checkFaintsAndOutcome(db, battle, regionState, events);
    if (!battle.outcome && !battle.forcedSwitch) {
      runEndOfTurn(db, battle, events);
      checkFaintsAndOutcome(db, battle, regionState, events);
    }
    if (!battle.outcome) battle.turn += 1;
    return finalizeResult(db, battle, events, battle.outcome, 1, regionState);
  }

  // Throw Poké Ball (turnCost = 1)
  if (action.type === 'ball') {
    const ballRes = tryCatchBall(db, battle, action.itemSlug, regionState, events);
    if (ballRes.invalid) {
      pushEvent(events, battle, { type: 'text', invalid: true, text: ballRes.msg });
      return finalizeResult(db, battle, events, null, 0, regionState);
    }
    if (!ballRes.caught) {
      const enemyChoice = chooseEnemyAction(db, battle);
      runEnemyAction(db, battle, enemyChoice, events);
      checkFaintsAndOutcome(db, battle, regionState, events);
      if (!battle.outcome && !battle.forcedSwitch) {
        runEndOfTurn(db, battle, events);
        checkFaintsAndOutcome(db, battle, regionState, events);
      }
      if (!battle.outcome) battle.turn += 1;
    }
    return finalizeResult(db, battle, events, battle.outcome, 1, regionState);
  }

  // Use battle item (turnCost = 1)
  if (action.type === 'item') {
    const itemRes = useBattleItem(db, battle, action.itemSlug, action.partyIdx, regionState, events);
    if (itemRes.invalid) {
      pushEvent(events, battle, { type: 'text', invalid: true, text: itemRes.msg });
      return finalizeResult(db, battle, events, null, 0, regionState);
    }
    if (!itemRes.fled) {
      const enemyChoice = chooseEnemyAction(db, battle);
      runEnemyAction(db, battle, enemyChoice, events);
      checkFaintsAndOutcome(db, battle, regionState, events);
      if (!battle.outcome && !battle.forcedSwitch) {
        runEndOfTurn(db, battle, events);
        checkFaintsAndOutcome(db, battle, regionState, events);
      }
      if (!battle.outcome) battle.turn += 1;
    }
    return finalizeResult(db, battle, events, battle.outcome, 1, regionState);
  }

  // Move action (turnCost = 1)
  if (action.type === 'move') {
    const pActive = getActive(battle, 'player');
    const usableMoves = pActive.moves.filter((m) => m.pp > 0);
    let pSlug = 'struggle';
    let pSlot = null;

    if (usableMoves.length === 0) {
      pSlug = 'struggle';
    } else {
      const idx = action.moveIdx;
      const slot = pActive.moves[idx];
      if (!slot || slot.pp <= 0) {
        pushEvent(events, battle, { type: 'text', invalid: true, text: '사용할 수 있는 기술을 선택하세요.' });
        return finalizeResult(db, battle, events, null, 0, regionState);
      }
      if (
        battle.playerSide.volatile.choiceLock &&
        slot.slug !== battle.playerSide.volatile.choiceLock &&
        pActive.moves.some((m) => m.slug === battle.playerSide.volatile.choiceLock && m.pp > 0)
      ) {
        pushEvent(events, battle, { type: 'text', invalid: true, text: '구애 도구 효과로 같은 기술만 쓸 수 있어요!' });
        return finalizeResult(db, battle, events, null, 0, regionState);
      }
      pSlug = slot.slug;
      pSlot = slot;
    }

    const enemyChoice = chooseEnemyAction(db, battle);
    const pPrio = getMovePriority(db, pSlug);
    const ePrio = enemyChoice.healItem ? 0 : getMovePriority(db, enemyChoice.moveSlug);

    let first = 'player';
    if (enemyChoice.healItem) {
      // Trainer items are used before any move, as in the main series.
      first = 'enemy';
    } else if (pPrio !== ePrio) {
      first = pPrio > ePrio ? 'player' : 'enemy';
    } else {
      const pQC = pActive.heldItem === 'quick-claw' && Math.random() < 0.2;
      const eQC = getActive(battle, 'enemy').heldItem === 'quick-claw' && Math.random() < 0.2;
      if (pQC !== eQC) {
        first = pQC ? 'player' : 'enemy';
        pushEvent(events, battle, {
          type: 'text',
          side: first,
          text: `${monLabel(getActive(battle, first), first)}의 선제공격손톱이 빛났다!`,
        });
      } else {
        const pSpe = calcEffectiveSpeed(battle, 'player');
        const eSpe = calcEffectiveSpeed(battle, 'enemy');
        first = pSpe > eSpe ? 'player' : eSpe > pSpe ? 'enemy' : Math.random() < 0.5 ? 'player' : 'enemy';
      }
    }

    const second = oppSideName(first);
    const runSide = (sideName) => {
      if (sideName === 'player') executeMove(db, battle, 'player', pSlug, pSlot, events);
      else runEnemyAction(db, battle, enemyChoice, events);
    };

    // A replacement cannot execute the fainted Pokémon's queued move.
    const secondActive = getActive(battle, second);
    runSide(first);
    const endedAfterFirst = checkFaintsAndOutcome(db, battle, regionState, events);
    if (!endedAfterFirst && !battle.forcedSwitch) {
      if (secondActive?.hp > 0 && getActive(battle, second) === secondActive) {
        runSide(second);
        checkFaintsAndOutcome(db, battle, regionState, events);
      }
    }

    if (!battle.outcome && !battle.forcedSwitch) {
      runEndOfTurn(db, battle, events);
      checkFaintsAndOutcome(db, battle, regionState, events);
    }
    if (!battle.outcome) battle.turn += 1;
    return finalizeResult(db, battle, events, battle.outcome, 1, regionState);
  }

  pushEvent(events, battle, { type: 'text', invalid: true, text: `알 수 없는 행동입니다: ${action.type}` });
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
        ? `DEV 배틀 스킵! 상금 ${battle.prizeMoney.toLocaleString()}원을 받았다!`
        : 'DEV 배틀 스킵!',
  });
  return finalizeResult(db, battle, events, 'win', 0, regionState);
}
