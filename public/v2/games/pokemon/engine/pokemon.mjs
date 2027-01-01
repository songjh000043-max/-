/**
 * Pure Pokémon species, stat calculation, EXP, evolution, and move helpers.
 * Zero DOM dependency.
 */

import { configOf, regionOf } from './region.mjs';
import { hourNow, isNight } from './clock.mjs';
import { lookTarget } from './looks.mjs';
import { withJosa } from './josa.mjs';

const STAT_KEYS = ['hp', 'atk', 'def', 'spa', 'spd', 'spe'];
const IV_MAX = 31;
const HARDY_NATURE = {
  id: 1,
  slug: 'hardy',
  name_ko: '노력',
  name_en: 'Hardy',
  nameKo: '노력',
  nameEn: 'Hardy',
  boost: null,
  drop: null,
};

let uidCounter = 0;

function makeUid() {
  uidCounter += 1;
  return `mon_${Date.now().toString(36)}_${uidCounter.toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

function clamp(val, min, max) {
  return Math.max(min, Math.min(max, val));
}

function getSpecies(db, key) {
  const speciesMap = db?.pokedex?.species || db?.pokedex || {};
  return speciesMap[String(key)] || db?.pokedex?.trainerSpecies?.[String(key)] || null;
}

function normalizeGenderReq(req) {
  if (req == null || req === '') return null;
  if (req === 1 || req === 'f' || req === 'female') return 'f';
  if (req === 2 || req === 'm' || req === 'male') return 'm';
  return String(req);
}

export function getNatureInfo(natureKey, rules) {
  const list = rules?.natures || [];
  if (!natureKey) return { ...HARDY_NATURE };
  const target = String(natureKey).toLowerCase();
  const found = list.find(
    (n) =>
      String(n.slug).toLowerCase() === target ||
      String(n.name_en || '').toLowerCase() === target ||
      String(n.name_ko || '').toLowerCase() === target
  );
  if (!found) return { ...HARDY_NATURE };
  return {
    ...found,
    nameKo: found.name_ko ?? found.nameKo ?? found.slug,
    nameEn: found.name_en ?? found.nameEn ?? found.slug,
  };
}

/** The nature that shapes the stats: a mint overrides the born one (which breeding still passes on). */
export function statNature(mon) {
  return mon?.mint || mon?.nature;
}

/**
 * The IVs that shape the stats: a stat trained with a Bottle Cap (`mon.hyper`) counts as a perfect one.
 * `mon.ivs` stay as born, and breeding passes those on.
 */
export const statIvs = (mon) => (mon?.hyper?.length ? { ...mon.ivs, ...Object.fromEntries(mon.hyper.map((s) => [s, IV_MAX])) } : mon?.ivs);

/** Stats a Bottle Cap can still do something for. */
export const trainableStats = (mon) => (mon && !mon.isEgg ? STAT_KEYS.filter((s) => (mon.ivs?.[s] ?? 0) < IV_MAX && !mon.hyper?.includes(s)) : []);

export function calcStats(species, level, ivs = {}, evs = {}, natureKey = 'hardy', rules = null) {
  const lvl = clamp(Math.floor(level || 1), 1, 100);
  const base = species?.baseStats || { hp: 50, atk: 50, def: 50, spa: 50, spd: 50, spe: 50 };
  const nature = getNatureInfo(natureKey, rules);
  const stats = {};

  for (const s of STAT_KEYS) {
    const iv = clamp(Math.floor(ivs[s] ?? 0), 0, 31);
    const ev = clamp(Math.floor(evs[s] ?? 0), 0, 252);
    if (s === 'hp') {
      if (base.hp === 1) {
        stats.hp = 1; // Shedinja
      } else {
        stats.hp = Math.floor(((2 * base.hp + iv + Math.floor(ev / 4)) * lvl) / 100) + lvl + 10;
      }
    } else {
      let val = Math.floor(((2 * base[s] + iv + Math.floor(ev / 4)) * lvl) / 100) + 5;
      if (nature.boost === s) val = Math.floor(val * 1.1);
      else if (nature.drop === s) val = Math.floor(val * 0.9);
      stats[s] = val;
    }
  }
  return stats;
}

export function expForLevel(growthRate, level, rules) {
  const lvl = clamp(Math.floor(level || 1), 1, 100);
  if (lvl <= 1) return 0;
  const table = rules?.expTables?.[growthRate] || rules?.expTables?.medium;
  if (Array.isArray(table) && table.length >= lvl) {
    return table[lvl - 1];
  }
  // Fallback medium-fast cubic curve
  return lvl * lvl * lvl;
}

/** Percent (0–100) of the way from `level` to the next level for a given total EXP. */
export function expPctAt(growthRate, level, exp, rules) {
  const lv = clamp(Math.floor(level || 1), 1, 100);
  if (lv >= 100) return 100;
  const start = expForLevel(growthRate, lv, rules);
  const next = expForLevel(growthRate, lv + 1, rules);
  if (next <= start) return 100;
  return clamp(((exp ?? 0) - start) / (next - start) * 100, 0, 100);
}

export function getTypeEffectiveness(moveType, targetTypes, rules) {
  if (!moveType || !targetTypes) return 1;
  const types = Array.isArray(targetTypes) ? targetTypes : [targetTypes];
  const row = rules?.typeChart?.[String(moveType).toLowerCase()];
  if (!row) return 1;
  let mult = 1;
  for (const t of types) {
    if (!t) continue;
    const val = row[String(t).toLowerCase()];
    mult *= typeof val === 'number' ? val : 1;
  }
  return mult;
}

function buildMoveSlot(db, slug) {
  const move = db?.moves?.[slug];
  const maxPp = move?.pp ?? 35;
  return {
    slug,
    pp: maxPp,
    maxPp,
  };
}

export const PP_UPS_MAX = 3;

/** PP Up on one move slot: a fifth of the move's own PP each, three times at most. Returns what was added to the maximum. */
export function raiseMaxPp(db, slot, ups = 1) {
  const base = db?.moves?.[slot?.slug]?.pp ?? 0;
  const had = slot?.ppUps || 0;
  const now = Math.min(PP_UPS_MAX, had + ups);
  const add = Math.floor(base / 5) * (now - had);
  if (!(add > 0)) return 0;
  slot.ppUps = now;
  slot.maxPp += add;
  slot.pp += add;
  return add;
}

/** Items wild Pokémon carry: half of them the common one, one in twenty the rare one (Compound Eyes in front: 60 / 20). */
export function giveWildItem(db, mon, rs, rng = Math.random) {
  const held = getSpecies(db, mon?.key)?.heldItems;
  if (!held || mon.heldItem) return mon;
  const { common, rare } = held;
  if (common && common === rare) mon.heldItem = common;
  else {
    const eyes = rs?.party?.find((m) => m && !m.isEgg)?.ability === 'compound-eyes';
    const roll = rng() * 100;
    const [none, usual] = eyes ? [20, 80] : [45, 95];
    mon.heldItem = (roll < none ? null : roll < usual ? common : rare) || null;
  }
  return mon;
}

function pickInitialMoves(db, species, level, customMoves) {
  if (Array.isArray(customMoves) && customMoves.length > 0) {
    return customMoves.slice(0, 4).map((m) => {
      if (typeof m === 'string') return buildMoveSlot(db, m);
      const maxPp = m.maxPp ?? db?.moves?.[m.slug]?.pp ?? 35;
      return { slug: m.slug, pp: m.pp ?? maxPp, maxPp, ...(m.ppUps ? { ppUps: m.ppUps } : {}) };
    });
  }
  const learnset = (species?.levelUpMoves || [])
    .filter(([lv, slug]) => lv <= level && db?.moves?.[slug])
    .sort((a, b) => a[0] - b[0]);

  const dedup = [];
  for (const [, slug] of learnset) {
    const existingIdx = dedup.indexOf(slug);
    if (existingIdx !== -1) dedup.splice(existingIdx, 1);
    dedup.push(slug);
  }
  const chosen = dedup.slice(-4);
  if (chosen.length === 0) {
    chosen.push(db?.moves?.tackle ? 'tackle' : Object.keys(db?.moves || {})[0] || 'tackle');
  }
  return chosen.map((slug) => buildMoveSlot(db, slug));
}

function rollGender(species) {
  const rate = species?.genderRate;
  if (rate == null || rate < 0) return 'genderless';
  if (rate === 0) return 'm';
  if (rate >= 8) return 'f';
  return Math.random() * 8 < rate ? 'f' : 'm';
}

export function createMon(db, key, level, opts = {}) {
  const species = getSpecies(db, key);
  if (!species) {
    throw new Error(`알 수 없는 포켓몬 키입니다: ${key}`);
  }
  const rules = db.rules;
  const lvl = clamp(Math.floor(level || 5), 1, 100);
  const ivs = {};
  const evs = {};
  for (const s of STAT_KEYS) {
    ivs[s] = opts.ivs?.[s] != null ? clamp(Math.floor(opts.ivs[s]), 0, 31) : Math.floor(Math.random() * 32);
    evs[s] = opts.evs?.[s] != null ? clamp(Math.floor(opts.evs[s]), 0, 252) : 0;
  }

  const natures = rules?.natures || [HARDY_NATURE];
  const nature = opts.nature
    ? getNatureInfo(opts.nature, rules).slug
    : natures[Math.floor(Math.random() * natures.length)].slug;

  const abilities = Array.isArray(species.abilities) && species.abilities.length > 0 ? species.abilities : [];
  const ability =
    opts.ability !== undefined
      ? opts.ability
      : abilities.length > 0
      ? abilities[Math.floor(Math.random() * abilities.length)]
      : null;

  const gender = opts.gender ?? rollGender(species);
  const shiny = opts.shiny != null ? Boolean(opts.shiny) : Math.random() < (opts.shinyRolls || 1) / 4096;
  const stats = calcStats(species, lvl, ivs, evs, nature, rules);
  const moves = pickInitialMoves(db, species, lvl, opts.moves);
  const exp = opts.exp != null ? opts.exp : expForLevel(species.growthRate, lvl, rules);

  return {
    uid: opts.uid || makeUid(),
    key: String(species.key),
    nickname: opts.nickname || species.nameKo,
    level: lvl,
    exp,
    nature,
    ability,
    gender,
    shiny,
    ivs,
    evs,
    stats,
    hp: stats.hp,
    maxHp: stats.hp,
    status: null,
    sleepTurns: 0,
    toxCounter: 0,
    happiness: opts.happiness ?? species.baseHappiness ?? 70,
    heldItem: opts.heldItem ?? null,
    moves,
    originRegion: opts.originRegion ?? regionOf(db).id,
    metLocation: opts.metLocation ?? regionOf(db).nameKo,
    metLevel: opts.metLevel ?? lvl,
  };
}

// The morning counts as day for evolution.
export function evolutionContext({ stageId, party, hour = hourNow() } = {}) {
  return { stageId, party, hour };
}

function matchesTime(evo, hour) {
  return !evo.timeOfDay || evo.timeOfDay === (isNight(hour) ? 'night' : 'day');
}

/** Tyrogue: which of its Attack and Defense is higher ('>', '<' or '='). */
const atkAgainstDef = (mon) => (mon.stats?.atk > mon.stats?.def ? '>' : mon.stats?.atk < mon.stats?.def ? '<' : '=');

/** Words for the evolution conditions only one family has ('' for every other rule). */
export function evolutionNote(rule) {
  if (rule.trigger === 'shed') return '아이스크로 진화할 때 파티 빈자리와 몬스터볼이 있으면';
  if (rule.minBeauty) return '포핀을 먹여 아주 예뻐지면';
  return { '>': '공격이 방어보다 높으면', '<': '방어가 공격보다 높으면', '=': '공격과 방어가 같으면' }[rule.atkDef] || '';
}

/**
 * Nincada leaves its shell behind: with a free party place and a Poké Ball in the bag, Shedinja comes along in that ball.
 * It takes over everything Nincada was (nature, IVs, EVs, level, moves) but not the held item or the ailment.
 */
function shedShell(db, rs, before) {
  const rule = getSpecies(db, before.key)?.evolutions?.find((e) => e.trigger === 'shed');
  const shell = rule && getSpecies(db, rule.toKey);
  if (!shell || !Array.isArray(rs?.party) || rs.party.length >= 6 || !(rs.bag?.['poke-ball'] > 0)) return null;
  rs.bag['poke-ball'] -= 1;
  if (!rs.bag['poke-ball']) delete rs.bag['poke-ball'];
  const mon = createMon(db, shell.key, before.level, {
    ivs: before.ivs, evs: before.evs, nature: before.nature, exp: before.exp, shiny: before.shiny, happiness: before.happiness,
    moves: before.moves, originRegion: before.originRegion, metLocation: before.metLocation, metLevel: before.metLevel,
  });
  if (before.mint) mon.mint = before.mint;
  if (before.hyper) mon.hyper = [...before.hyper];
  if (before.pokerus) mon.pokerus = before.pokerus;
  mon.stats = calcStats(shell, mon.level, statIvs(mon), mon.evs, statNature(mon), db.rules);
  if (before.otId) mon.otId = before.otId;
  rs.party.push(mon);
  return mon;
}

export function getLevelUpEvolutionCandidates(db, mon, context) {
  if (mon?.isEgg || mon?.heldItem === 'everstone') return [];
  const { stageId, party, hour } = evolutionContext(context);
  const species = getSpecies(db, mon?.key);
  if (!species || !Array.isArray(species.evolutions)) return [];
  const out = [];
  for (const evo of species.evolutions) {
    if (evo.trigger !== 'level-up') continue;
    const toKey = lookTarget(db, mon, evo.toKey);
    const target = getSpecies(db, toKey);
    if (!target) continue;
    if (evo.minLevel != null && mon.level < evo.minLevel) continue;
    if (evo.atkDef && evo.atkDef !== atkAgainstDef(mon)) continue;
    if (evo.happiness != null && (mon.happiness ?? 0) < evo.happiness) continue;
    if (!matchesTime(evo, hour)) continue;
    if (evo.stageId && evo.stageId !== stageId) continue;
    if (evo.partyKey && !party?.some((m) => m && !m.isEgg && String(m.key) === evo.partyKey)) continue;
    if (evo.minBeauty && !(mon.beauty >= evo.minBeauty)) continue;
    const heldItem = evo.heldItem ?? evo.item;
    if (heldItem && mon.heldItem !== heldItem) continue;
    if (evo.gender != null) {
      const req = normalizeGenderReq(evo.gender);
      if (req && mon.gender !== req) continue;
    }
    if (evo.knownMove != null && !(mon.moves || []).some((m) => m.slug === evo.knownMove)) continue;
    out.push({
      toKey,
      nameKo: target.nameKo,
      trigger: evo.trigger,
      minLevel: evo.minLevel ?? null,
      happiness: evo.happiness ?? null,
      item: heldItem ?? null,
      timeOfDay: evo.timeOfDay || '',
      gender: evo.gender ?? null,
      knownMove: evo.knownMove ?? null,
    });
  }
  return out;
}

/** Grows closer by `n`: one more from a Luxury Ball, then half as much again with a Soothe Bell. Returns how much it really was. */
export function gainFriendship(mon, n) {
  const before = Number(mon.happiness ?? 70);
  const more = n > 0 && mon.ball === 'luxury-ball' ? n + 1 : n;
  mon.happiness = Math.max(before, Math.min(255, before + Math.trunc(more * (mon.heldItem === 'soothe-bell' ? 1.5 : 1))));
  return mon.happiness - before;
}

export function applyLevelUpStatsAndMoves(db, mon, oldLevel, newLevel, context) {
  const species = getSpecies(db, mon.key);
  const oldMaxHp = mon.maxHp ?? mon.stats?.hp ?? 1;
  const newStats = calcStats(species, newLevel, statIvs(mon), mon.evs, statNature(mon), db.rules);
  mon.stats = newStats;
  mon.maxHp = newStats.hp;
  const hpDiff = Math.max(0, newStats.hp - oldMaxHp);
  if (mon.hp > 0) {
    mon.hp = Math.min(mon.maxHp, mon.hp + hpDiff);
  }
  for (let lv = oldLevel; lv < newLevel; lv += 1) gainFriendship(mon, 2); // level by level: the Luxury Ball counts each time

  const newMoves = [];
  const pendingMoves = [];
  const known = new Set((mon.moves || []).map((m) => m.slug));
  const pendingSet = new Set();

  const learnedAtLevels = (species?.levelUpMoves || [])
    .filter(([lv, slug]) => lv > oldLevel && lv <= newLevel && db?.moves?.[slug])
    .sort((a, b) => a[0] - b[0]);

  for (const [, slug] of learnedAtLevels) {
    if (known.has(slug) || pendingSet.has(slug)) continue;
    if (mon.moves.length < 4) {
      mon.moves.push(buildMoveSlot(db, slug));
      known.add(slug);
      newMoves.push(slug);
    } else {
      pendingMoves.push(slug);
      pendingSet.add(slug);
    }
  }

  const evolutions = getLevelUpEvolutionCandidates(db, mon, context);
  return { newMoves, pendingMoves, evolutions };
}

/** Exp. Share: works from the moment it is in the bag, unless it was switched off there (`rs.expShareOff`). */
export function expShareOn(rs) {
  return Number(rs?.bag?.['exp-share']) > 0 && rs.expShareOff !== true;
}

/** Past the level it evolves at, and still not evolved (Gen 6 on: it gains 1.2× the EXP). */
const heldBack = (species, level) => (species.evolutions || []).some((evo) => evo.trigger === 'level-up' && evo.minLevel != null && evo.minLevel <= level);

/**
 * EXP of one Pokémon for one opponent, as in Gen 9: base × level ÷ 5, half of it through the Exp. Share, scaled by the
 * level gap, + 1, and then the multipliers one by one (every step rounded down). No bonus for trainers since Gen 7.
 * `rate`: the region's own share of it (`storyRate`).
 */
function expFor(baseExp, foeLv, mon, species, bench, rate) {
  if (mon.level >= 100) return 0;
  const base = Math.floor((baseExp * foeLv) / 5);
  const scaled = Math.floor((bench ? Math.floor(base / 2) : base) * ((2 * foeLv + 10) / (foeLv + mon.level + 10)) ** 2.5);
  let exp = Math.floor(scaled * rate) + 1;
  if (mon.ot) exp = Math.floor((exp * (mon.ot.foreign ? 17 : 15)) / 10); // a traded Pokémon grows faster
  if (mon.heldItem === 'lucky-egg') exp = Math.floor((exp * 15) / 10);
  if (heldBack(species, mon.level)) exp = Math.floor((exp * 4915) / 4096);
  return exp;
}

/**
 * `storyExpRate` of the region, until its Champion is beaten: every trainer of the story has to be fought here, and one Pokémon
 * that fights them all should still meet each leader at about the level of the leader's best.
 */
const storyRate = (db, rs) => (rs.championCleared ? 1 : regionOf(db).storyExpRate ?? 1);

/** Everyone who fought gets all of it, the others half with the Exp. Share on and nothing without. */
export function grantExpToParty(db, regionState, defeatedMon, participants = null) {
  const gains = [];
  if (!regionState || !Array.isArray(regionState.party) || regionState.party.length === 0) {
    return { gains };
  }
  const defeatedSpecies = getSpecies(db, defeatedMon?.key ?? defeatedMon);
  if (!defeatedSpecies) return { gains };
  const defeatedLv = clamp(Math.floor(defeatedMon?.level ?? 5), 1, 100);
  const baseExp = defeatedSpecies.baseExp ?? 64;

  const participantSet = Array.isArray(participants) && participants.length > 0 ? new Set(participants) : null;
  const firstLivingIdx = regionState.party.findIndex((m) => m && m.hp > 0);
  const sharing = expShareOn(regionState);

  for (let i = 0; i < regionState.party.length; i++) {
    const mon = regionState.party[i];
    if (!mon || mon.hp <= 0) continue;
    const species = getSpecies(db, mon.key);
    if (!species) continue;

    const isParticipant = participantSet ? participantSet.has(mon.uid) : i === firstLivingIdx;
    if (!isParticipant && !sharing) continue;
    const expGained = expFor(baseExp, defeatedLv, mon, species, !isParticipant, storyRate(db, regionState));
    const oldLevel = mon.level;
    const oldExp = mon.exp ?? 0;
    const maxExp = expForLevel(species.growthRate, 100, db.rules);
    mon.exp = Math.min(maxExp, (mon.exp ?? 0) + expGained);

    let newLevel = oldLevel;
    while (newLevel < 100 && mon.exp >= expForLevel(species.growthRate, newLevel + 1, db.rules)) {
      newLevel += 1;
    }

    let newMoves = [];
    let pendingMoves = [];
    let evolutions = [];
    if (newLevel > oldLevel) {
      mon.level = newLevel;
      const res = applyLevelUpStatsAndMoves(db, mon, oldLevel, newLevel, regionState);
      newMoves = res.newMoves;
      pendingMoves = res.pendingMoves;
      evolutions = res.evolutions;
    }

    gains.push({
      uid: mon.uid,
      nameKo: mon.nickname || species.nameKo,
      bench: !isParticipant,
      expGained,
      oldExp,
      newExp: mon.exp,
      growthRate: species.growthRate,
      leveledUp: newLevel > oldLevel,
      oldLevel,
      newLevel,
      newMoves,
      pendingMoves,
      evolutions,
    });
  }

  return { gains };
}

const KELDEO = Object.freeze({ plain: '647', resolute: '647-resolute', move: 'secret-sword' });
/** Forms that follow from what `mon` knows: Keldeo is resolute as long as it knows its own move. Nothing but the pictures differs. */
export function settleForms(mon) {
  const key = String(mon?.key ?? '');
  if (key !== KELDEO.plain && key !== KELDEO.resolute) return;
  mon.key = mon.moves?.some((m) => m.slug === KELDEO.move) ? KELDEO.resolute : KELDEO.plain;
}

export function learnOrReplaceMove(db, mon, newMoveSlug, replaceIdx) {
  const move = db?.moves?.[newMoveSlug];
  if (!move) {
    return { ok: false, reason: '존재하지 않는 기술이에요.' };
  }
  if (!Array.isArray(mon.moves)) mon.moves = [];
  if (mon.moves.some((m) => m.slug === newMoveSlug)) {
    return { ok: false, reason: '이미 배운 기술이에요.' };
  }
  const slot = buildMoveSlot(db, newMoveSlug);
  if (mon.moves.length < 4 && (replaceIdx == null || replaceIdx < 0)) {
    mon.moves.push(slot);
    settleForms(mon);
    return { ok: true, learned: newMoveSlug, replaced: null };
  }
  if (replaceIdx != null && replaceIdx >= 0 && replaceIdx < mon.moves.length) {
    const replaced = mon.moves[replaceIdx].slug;
    mon.moves[replaceIdx] = slot;
    settleForms(mon);
    return { ok: true, learned: newMoveSlug, replaced };
  }
  return { ok: false, reason: '잊을 기술을 골라 주세요.' };
}

/* ---------------- abilities ---------------- */

/** Its ability is the hidden one of its species (`hiddenAbility`). Nobody met by chance has it: an Ability Patch or a parent gives it, or the point exchange, where a wild Pokémon is called by name (`callWild`). */
export const isHiddenAbility = (db, mon) => {
  const sp = getSpecies(db, mon?.key);
  return Boolean(mon?.hiddenSlot || (sp?.hiddenAbility && mon.ability === sp.hiddenAbility));
};

/** `mon` becomes another species or form: it keeps the slot of its ability. `hiddenSlot` = hidden, but this species has none to show for it (Silcoon, Pupitar). */
export function carryAbility(mon, from, to) {
  const own = Array.isArray(to?.abilities) ? to.abilities : [];
  if (!own.length) return;
  const hidden = mon.hiddenSlot || (from?.hiddenAbility && mon.ability === from.hiddenAbility);
  const slot = Math.max(0, (from?.abilities || []).indexOf(mon.ability));
  delete mon.hiddenSlot;
  if (hidden && to.hiddenAbility) mon.ability = to.hiddenAbility;
  else mon.ability = own[Math.min(slot, own.length - 1)] || own[0];
  if (hidden && !to.hiddenAbility) mon.hiddenSlot = true;
}

/** What an Ability Capsule (`swap`) or an Ability Patch (`patch`) would make of `mon`'s ability, or null. The Patch also takes a hidden ability back. */
export function nextAbility(db, mon, kind) {
  const sp = getSpecies(db, mon?.key);
  if (!sp || mon.isEgg) return null;
  const hidden = isHiddenAbility(db, mon);
  if (kind === 'patch') return sp.hiddenAbility ? (hidden ? sp.abilities[0] : sp.hiddenAbility) : null;
  return hidden || sp.abilities.length < 2 ? null : sp.abilities.find((slug) => slug !== mon.ability);
}

/** `regionState` (party and bag) lets Nincada's shell join; it comes back as `shed`. */
export function evolveMon(db, mon, toKey, { usedItem, regionState } = {}) {
  const oldSpecies = getSpecies(db, mon?.key);
  const newSpecies = getSpecies(db, lookTarget(db, mon, toKey));
  if (!oldSpecies || !newSpecies) {
    return { ok: false, reason: '진화할 포켓몬 데이터를 찾을 수 없어요.' };
  }

  const before = { ...mon, moves: (mon.moves || []).map((slot) => ({ ...slot })) };
  const oldMaxHp = mon.maxHp ?? mon.stats?.hp ?? 1;
  const rule = oldSpecies.evolutions?.find((e) => e.trigger === 'level-up' && lookTarget(db, mon, e.toKey) === String(newSpecies.key));
  const required = rule?.heldItem ?? rule?.item;
  if (!usedItem && required && required === mon.heldItem) mon.heldItem = null;
  carryAbility(mon, oldSpecies, newSpecies);

  const hadDefaultName = !mon.nickname || mon.nickname === oldSpecies.nameKo;
  mon.key = String(newSpecies.key);
  if (hadDefaultName) {
    mon.nickname = newSpecies.nameKo;
  }

  const newStats = calcStats(newSpecies, mon.level, statIvs(mon), mon.evs, statNature(mon), db.rules);
  mon.stats = newStats;
  mon.maxHp = newStats.hp;
  const hpDiff = Math.max(0, newStats.hp - oldMaxHp);
  if (mon.hp > 0) {
    mon.hp = Math.min(mon.maxHp, mon.hp + hpDiff);
  }

  const newMoves = [];
  const pendingMoves = [];
  const known = new Set((mon.moves || []).map((m) => m.slug));
  const evoMoves = (newSpecies.levelUpMoves || []).filter(([lv, slug]) => (lv === 0 || lv === mon.level) && db?.moves?.[slug]);
  for (const [, slug] of evoMoves) {
    if (known.has(slug)) continue;
    if (mon.moves.length < 4) {
      mon.moves.push(buildMoveSlot(db, slug));
      known.add(slug);
      newMoves.push(slug);
    } else {
      pendingMoves.push(slug);
      known.add(slug);
    }
  }

  const shed = rule && regionState ? shedShell(db, regionState, before) : null;
  return {
    ok: true,
    mon,
    shed,
    oldKey: String(oldSpecies.key),
    newKey: String(newSpecies.key),
    oldNameKo: oldSpecies.nameKo,
    newNameKo: newSpecies.nameKo,
    newMoves,
    pendingMoves,
  };
}

export const evTotal = (mon) => STAT_KEYS.reduce((sum, s) => sum + (Number(mon?.evs?.[s]) || 0), 0);

/** Fresh-Start Mochi: every EV back to 0. The HP keeps its share of the (lower) maximum. */
export function resetEvs(db, mon) {
  const oldMax = mon.maxHp ?? mon.stats?.hp ?? 1;
  mon.evs = Object.fromEntries(STAT_KEYS.map((s) => [s, 0]));
  mon.stats = calcStats(getSpecies(db, mon.key), mon.level, statIvs(mon), mon.evs, statNature(mon), db.rules);
  mon.maxHp = mon.stats.hp;
  mon.hp = mon.hp > 0 ? clamp(Math.round((mon.hp * mon.maxHp) / oldMax), 1, mon.maxHp) : 0;
  return mon;
}

export function healMon(mon) {
  if (!mon) return mon;
  mon.maxHp = mon.stats?.hp ?? mon.maxHp ?? 1;
  mon.hp = mon.maxHp;
  mon.status = null;
  mon.sleepTurns = 0;
  mon.toxCounter = 0;
  for (const m of mon.moves || []) {
    m.pp = m.maxPp;
  }
  return mon;
}

export function healParty(regionState) {
  if (!regionState || !Array.isArray(regionState.party)) return [];
  for (const mon of regionState.party) {
    healMon(mon);
  }
  return regionState.party;
}

export function getUsableEvoTargets(db, mon, itemSlug, context) {
  if (mon?.isEgg) return [];
  const { hour } = evolutionContext(context);
  const species = getSpecies(db, mon?.key);
  if (!species || !Array.isArray(species.evolutions)) return [];
  const targets = [];
  for (const evo of species.evolutions) {
    if (evo.trigger !== 'use-item' || evo.item !== itemSlug || !matchesTime(evo, hour)) continue;
    if (evo.heldItem && evo.heldItem !== mon.heldItem) continue; // Clamperl: what it holds decides which one it becomes
    if (evo.gender != null) {
      const req = normalizeGenderReq(evo.gender);
      if (req && mon.gender !== req) continue;
    }
    const targetSpecies = getSpecies(db, evo.toKey);
    if (!targetSpecies) continue;
    targets.push({
      toKey: String(evo.toKey),
      nameKo: targetSpecies.nameKo,
      trigger: evo.trigger,
      item: evo.item,
      gender: evo.gender ?? null,
      ...(evo.heldItem ? { heldItem: evo.heldItem } : {}),
    });
  }
  return targets;
}

/** Why `itemSlug` does nothing yet for a Pokémon that has to hold something as well ('' = that is not it). */
function heldNeedKo(db, mon, itemSlug) {
  const held = (getSpecies(db, mon?.key)?.evolutions || []).filter((e) => e.trigger === 'use-item' && e.item === itemSlug && e.heldItem).map((e) => db?.items?.[e.heldItem]?.nameKo).filter(Boolean);
  const list = held.map((name, i) => (i < held.length - 1 ? withJosa(name, '이나', '나') : withJosa(name, '을', '를'))).join(' ');
  return list && !mon.isEgg ? `${list} 지니고 있어야 진화할 수 있어요.` : '';
}

export function applyEvoItem(db, mon, itemSlug, targetKey, context) {
  const targets = getUsableEvoTargets(db, mon, itemSlug, context);
  if (targets.length === 0) {
    const need = heldNeedKo(db, mon, itemSlug);
    if (need) return { ok: false, reason: need };
    return { ok: false, reason: '이 포켓몬에게는 사용할 수 없는 도구예요.' };
  }
  const chosen =
    targetKey != null ? targets.find((t) => String(t.toKey) === String(targetKey)) : targets[0];
  if (!chosen) {
    return { ok: false, reason: '선택한 진화 대상을 찾을 수 없어요.' };
  }
  const res = evolveMon(db, mon, chosen.toKey, { usedItem: itemSlug });
  if (res.ok && chosen.heldItem) mon.heldItem = null; // used up with the other one
  return { ...res, usedItem: itemSlug };
}

/**
 * Count registered species, not sightings or alternate forms (including Giratina). The species that joined the
 * game later (`pokedex.arceusExempt`) never count, so an Origin opened before them stays open; nor do the ones waited for
 * (`config.dexLock.except`).
 */
export function arceusLock(db, rs) {
  const lock = configOf(db).dexLock;
  if (!lock) return '';
  const { except = [], textKo } = lock;
  const species = db.pokedex.species;
  const exempt = new Set((db.pokedex.arceusExempt || []).map(String));
  const required = new Set(Object.values(species).filter(s => !exempt.has(String(s.key))).map(s => Number(s.dexId)).filter(id => id > 0 && !except.includes(String(id))));
  const total = required.size;
  for (const key of rs.pokedexCaught || []) required.delete(Number(species[key]?.dexId));
  return required.size || !total
    ? `${textKo} (${total - required.size}/${total}종)`
    : '';
}
