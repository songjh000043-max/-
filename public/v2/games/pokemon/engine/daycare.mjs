/**
 * Solaceon Pokémon Day Care (Platinum rules) and egg hatching. Pure, no DOM.
 * State lives in `rs.daycare = { slots: [slot|null, slot|null], egg: eggMon|null, stepCounter }`,
 * slot = `{ mon, depositedLevel, depositedExp, depositedAt }`.
 * One "tick" is one unit of play (a battle turn or a stage step, chosen by the caller).
 * A region may have a house (`DAYCARES.raise`) that looks after one Pokémon and never has an egg: `rs.daycareSolo` = slot or null,
 * and a second one like the first (`DAYCARES.second`): `rs.daycareSecond`, of the same shape as `rs.daycare`. Neither is there before it is used.
 * Developer mode never uses the Day Care: deposits / withdrawals are refused and ticks do nothing.
 */

import { LEGACY_ORIGIN } from './migrate.mjs';
import { regionOf, seasonNow } from './region.mjs';
import { hasCharm, OVAL_CHARM, shinyRolls } from './charms.mjs';
import { applyLevelUpStatsAndMoves, createMon, expForLevel, isHiddenAbility, learnOrReplaceMove } from './pokemon.mjs';
import { withJosa } from './josa.mjs';
import { catchMon, turnLook } from './looks.mjs';
import { contestHoldKo, createEmptyDaycare, PARTY_CAPACITY, STAT_KEYS, storeMonInPC } from './state.mjs';

export const DAYCARE_BASE_FEE = 100;
export const DAYCARE_FEE_PER_LEVEL = 100;
/** Ticks between two egg checks (each check succeeds with the pair's compatibility chance). */
export const DAYCARE_EGG_INTERVAL = 4;
export const DITTO_KEY = '132';
/** The kinds of Day Care: where its Pokémon are kept, how many, and whether they may lay an egg. The first one is the default. */
export const DAYCARES = Object.freeze({
  breed: Object.freeze({ store: 'daycare', slots: 2, breed: true }),
  raise: Object.freeze({ store: 'daycareSolo', slots: 1, breed: false }),
  second: Object.freeze({ store: 'daycareSecond', slots: 2, breed: true }),
});
const UNDISCOVERED = 'undiscovered';
const EGG_NAME = '알';

const DEV_REASON = '개발자 모드에서는 키우미집을 이용할 수 없어요.';

/** Platinum compatibility lines, best first. */
export const DAYCARE_COMPAT_MESSAGES = Object.freeze({
  3: '서로 아주 사이가 좋은 것 같다!',
  2: '사이좋게 지내고 있는 것 같다.',
  1: '그다지 사이가 좋지 않은 것 같다.',
  0: '따로따로 놀고 있는 것 같다.',
});
const COMPAT_CHANCE = Object.freeze({ 3: 0.7, 2: 0.5, 1: 0.2, 0: 0 });
/** With the Oval Charm of this region in the bag. */
const CHARMED_CHANCE = Object.freeze({ 3: 0.88, 2: 0.8, 1: 0.4, 0: 0 });

const isDev = (rs, opts) => opts?.devMode === true || rs?.devMode === true;
const speciesOf = (db, key) => db?.pokedex?.species?.[String(key)] || null;
const randInt = (rng, n) => Math.min(n - 1, Math.floor(rng() * n));

let eggCounter = 0;
function makeEggUid() {
  eggCounter += 1;
  return `egg_${Date.now().toString(36)}_${eggCounter.toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

function ensureDaycare(rs, store = DAYCARES.breed.store) {
  const d = rs[store];
  if (!d || typeof d !== 'object' || !Array.isArray(d.slots)) {
    rs[store] = createEmptyDaycare();
    return rs[store];
  }
  if (d.slots.length !== 2) d.slots = [d.slots[0] || null, d.slots[1] || null];
  if (d.egg === undefined) d.egg = null;
  if (!Number.isFinite(d.stepCounter)) d.stepCounter = 0;
  return d;
}

/** A slot of the save, detached, or null. Safe with missing or broken values. */
export function normalizeDaycareSolo(raw) {
  if (!raw || typeof raw !== 'object' || !raw.mon || typeof raw.mon !== 'object' || raw.mon.key == null) return null;
  const { mon, depositedLevel, depositedExp, depositedAt } = JSON.parse(JSON.stringify(raw));
  const level = Math.floor(Number(depositedLevel));
  return { mon, depositedLevel: level >= 1 && level <= 100 ? level : mon.level || 1, depositedExp: Number(depositedExp) || 0, depositedAt: Number(depositedAt) || 0 };
}

/** The slots of a house and how to put one back: the same code serves every kind. */
function slotsOf(rs, { store, breed }) {
  if (breed !== false) {
    const daycare = ensureDaycare(rs, store);
    return { slots: daycare.slots, put: (i, slot) => { daycare.slots[i] = slot; }, daycare };
  }
  return { slots: [rs[store]?.mon ? rs[store] : null], put: (_, slot) => { rs[store] = slot; }, daycare: null };
}

const canBattle = (m) => Boolean(m) && m.isEgg !== true && m.hp > 0;

/** Puts a Pokémon (or egg) into the party, or the PC when the party is full. */
function receive(rs, mon) {
  if (!Array.isArray(rs.party)) rs.party = [];
  if (rs.party.length < PARTY_CAPACITY) {
    rs.party.push(mon);
    return { destination: 'party', partyIdx: rs.party.length - 1 };
  }
  const placed = storeMonInPC(rs, mon);
  return { destination: 'box', boxIdx: placed.boxIdx, slotIdx: placed.slotIdx };
}

/* ------------------------------------------------------------------ */
/* Deposit / withdraw                                                  */
/* ------------------------------------------------------------------ */

/** Leaves party Pokémon `partyIdx` at the Day Care (at least one battle-ready non-egg stays). `house` = one of `DAYCARES`. */
export function depositToDaycare(db, rs, partyIdx, { devMode = false, ...house } = {}) {
  const at = { ...DAYCARES.breed, ...house };
  if (!rs) return { ok: false, reason: '저장된 모험을 읽지 못했어요.' };
  if (isDev(rs, { devMode })) return { ok: false, reason: DEV_REASON };
  if (rs.activeBattle && !rs.activeBattle.outcome) return { ok: false, reason: '배틀 중에는 맡길 수 없어요.' };
  const party = Array.isArray(rs.party) ? rs.party : [];
  const mon = party[partyIdx];
  if (!mon) return { ok: false, reason: '맡길 포켓몬을 선택해 주세요.' };
  if (mon.isEgg) return { ok: false, reason: '알은 맡길 수 없어요.' };
  const { slots, put, daycare } = slotsOf(rs, at);
  const slotIdx = slots.findIndex((s) => !s);
  if (slotIdx === -1) return { ok: false, reason: at.slots === 1 ? '이 키우미집에는 1마리만 맡길 수 있어요.' : '키우미집에는 2마리까지만 맡길 수 있어요.' };
  if (!party.some((m, i) => i !== partyIdx && canBattle(m))) {
    return { ok: false, reason: '싸울 수 있는 포켓몬이 파티에 1마리는 남아 있어야 해요.' };
  }
  const held = contestHoldKo(rs, mon);
  if (held) return { ok: false, reason: held };
  party.splice(partyIdx, 1);
  put(slotIdx, {
    mon,
    depositedLevel: mon.level || 1,
    depositedExp: mon.exp || 0,
    depositedAt: Date.now(),
  });
  if (daycare && daycare.slots.filter(Boolean).length < 2) daycare.stepCounter = 0;
  const nameKo = mon.nickname || speciesOf(db, mon.key)?.nameKo || '포켓몬';
  return { ok: true, slotIdx, mon, msg: `${withJosa(nameKo, '을', '를')} 맡았단다. 소중히 키워 줄게!` };
}

/** Fee to take a slot back: 100 + 100 per level gained. */
export function getDaycareFee(slot) {
  if (!slot?.mon) return 0;
  return DAYCARE_BASE_FEE + Math.max(0, (slot.mon.level || 1) - (slot.depositedLevel || 1)) * DAYCARE_FEE_PER_LEVEL;
}

/** Takes a Pokémon back (party, or the PC when the party is full) for the Day Care fee. */
export function withdrawFromDaycare(db, rs, slotIdx, { devMode = false, ...house } = {}) {
  if (!rs) return { ok: false, reason: '저장된 모험을 읽지 못했어요.' };
  if (isDev(rs, { devMode })) return { ok: false, reason: DEV_REASON };
  const { slots, put, daycare } = slotsOf(rs, { ...DAYCARES.breed, ...house });
  const slot = slots[slotIdx];
  if (!slot?.mon) return { ok: false, reason: '그 자리에는 맡긴 포켓몬이 없어요.' };
  const fee = getDaycareFee(slot);
  if ((rs.money || 0) < fee) return { ok: false, reason: `돈이 모자라요. (필요: ${fee.toLocaleString('ko-KR')}원)`, fee };
  rs.money -= fee;
  put(slotIdx, null);
  if (daycare) daycare.stepCounter = 0;
  const placed = receive(rs, slot.mon);
  const levelsGained = Math.max(0, (slot.mon.level || 1) - (slot.depositedLevel || 1));
  const nameKo = slot.mon.nickname || speciesOf(db, slot.mon.key)?.nameKo || '포켓몬';
  return {
    ok: true,
    mon: slot.mon,
    fee,
    levelsGained,
    ...placed,
    msg: `${withJosa(nameKo, '을', '를')} 돌려받았다! (${fee.toLocaleString('ko-KR')}원 지불${levelsGained ? ` · ${levelsGained}레벨 성장` : ''})`,
  };
}

/* ------------------------------------------------------------------ */
/* Compatibility & eggs                                                */
/* ------------------------------------------------------------------ */

const baseFormCache = new WeakMap();

/** Lowest pre-evolution of `key` (walks `evolutions[].toKey` backwards). */
export function getBaseFormKey(db, key) {
  const species = db?.pokedex?.species;
  if (!species) return String(key);
  let parents = baseFormCache.get(species);
  if (!parents) {
    parents = new Map();
    for (const [k, sp] of Object.entries(species)) {
      for (const evo of sp?.evolutions || []) {
        if (evo?.toKey != null && !parents.has(String(evo.toKey))) parents.set(String(evo.toKey), k);
      }
    }
    baseFormCache.set(species, parents);
  }
  // Forms (Rotom's appliances) hatch as the plain species, and Manaphy lays Phione.
  let cur = String(key);
  if (!/^\d+$/.test(cur) && species[species[cur]?.dexId]) cur = String(species[cur].dexId);
  if (cur === '490' && species['489']) return '489';
  for (let guard = 0; guard < 5 && parents.has(cur); guard += 1) cur = parents.get(cur);
  return cur;
}

const eggGroupsOf = (db, mon) => speciesOf(db, mon?.key)?.eggGroups || [];
const isDitto = (mon) => String(mon?.key) === DITTO_KEY;
const trainerOf = (mon) => mon?.otId || mon?.originRegion || LEGACY_ORIGIN;

/**
 * Platinum compatibility of the two deposited Pokémon:
 * `{ ok, pair, compatible, level (0..3), chance, messageKo, eggSpeciesKey }`.
 * Same species → 2 (3 from another trainer) · different species → 1 (2 from another trainer) ·
 * Ditto pairs with anything breedable as a different species. Undiscovered, two Ditto, same gender,
 * genderless without Ditto and no shared egg group → 0.
 */
export function getDaycareCompatibility(db, rs, house = DAYCARES.breed) {
  const daycare = rs?.[house.store];
  const mons = (daycare?.slots || []).filter((s) => s?.mon).map((s) => s.mon);
  if (mons.length < 2) {
    return { ok: true, pair: false, compatible: false, level: 0, chance: 0, messageKo: null, eggSpeciesKey: null };
  }
  const [a, b] = mons;
  const result = (level, eggSpeciesKey = null) => ({
    ok: true,
    pair: true,
    compatible: level > 0,
    level,
    chance: (hasCharm(rs, OVAL_CHARM) ? CHARMED_CHANCE : COMPAT_CHANCE)[level],
    messageKo: DAYCARE_COMPAT_MESSAGES[level],
    eggSpeciesKey: level > 0 ? eggSpeciesKey : null,
  });
  const ga = eggGroupsOf(db, a);
  const gb = eggGroupsOf(db, b);
  if (ga.includes(UNDISCOVERED) || gb.includes(UNDISCOVERED) || !ga.length || !gb.length) return result(0);
  const otherTrainer = trainerOf(a) !== trainerOf(b);
  if (isDitto(a) && isDitto(b)) return result(0);
  if (isDitto(a) || isDitto(b)) {
    const parent = isDitto(a) ? b : a;
    return result(otherTrainer ? 2 : 1, getBaseFormKey(db, parent.key));
  }
  const genders = [a.gender, b.gender];
  if (!(genders.includes('m') && genders.includes('f'))) return result(0);
  if (!ga.some((g) => gb.includes(g))) return result(0);
  const mother = a.gender === 'f' ? a : b;
  const sameSpecies = String(a.key) === String(b.key);
  const level = sameSpecies ? (otherTrainer ? 3 : 2) : (otherTrainer ? 2 : 1);
  return result(level, getBaseFormKey(db, mother.key));
}

/** Illumise and Nidoran♀ lay an egg of their own kind or of the male one's (Volbeat, Nidoran♂), half and half. So do the males beside a Ditto. */
const EITHER_EGG = Object.freeze({
  314: ['313', '314'], 29: ['29', '32'],
  313: ['313', '314'], 32: ['29', '32'],
});
function layWhich(db, key, rng) {
  const kinds = (EITHER_EGG[key] || []).filter((k) => speciesOf(db, k));
  return kinds.length ? kinds[randInt(rng, kinds.length)] : key;
}

/** Egg hatch length in ticks, from the base form's base EXP (bigger / rarer → longer). */
function eggStepsFor(db, key) {
  const sp = speciesOf(db, key);
  const base = Math.round((sp?.baseExp || 64) / 6);
  return Math.min(30, Math.max(8, base));
}

function randomNature(db, rng) {
  const natures = db?.rules?.natures || [];
  if (!natures.length) return 'hardy';
  return natures[randInt(rng, natures.length)].slug || 'hardy';
}

/** The parent the baby's species comes from: the mother, or the one beside a Ditto. */
const parentOfKind = (parents) => (parents.some(isDitto) ? parents.find((p) => !isDitto(p)) : parents.find((p) => p.gender === 'f'));

/** Whose ball the baby comes in: two of one species, either's (Gen 7 on); else the one that decides the species. */
const ballParent = (parents, rng) => (parents.length === 2 && String(parents[0].key) === String(parents[1].key) ? parents[randInt(rng, 2)] : parentOfKind(parents));

/** Chance that the baby gets the ability slot of that parent: hidden, or one of the usual two. */
const HIDDEN_PASS = 0.6;
const SLOT_PASS = 0.8;

/** `'hidden'`, 0 or 1 = the slot handed on by the parent that decides the species, null = left to chance (one of the usual ones). */
function inheritedSlot(db, parents, rng) {
  const parent = parentOfKind(parents);
  if (!parent) return null;
  if (isHiddenAbility(db, parent)) return rng() < HIDDEN_PASS ? 'hidden' : null;
  const own = speciesOf(db, parent.key)?.abilities || [];
  const slot = own.indexOf(parent.ability);
  return own.length < 2 || slot < 0 ? null : rng() < SLOT_PASS ? slot : 1 - slot;
}

/**
 * Moves the baby is born with on top of its own: level-up moves both parents know, then its egg moves
 * (`species.eggMoves`, Platinum's lists) one of them knows, and Volt Tackle when a parent holds the Light Ball.
 */
export function inheritedMoves(db, parents, eggSpeciesKey) {
  const baby = speciesOf(db, eggSpeciesKey);
  const [a, b] = parents.map((p) => new Set((p?.moves || []).map((m) => m.slug)));
  if (!baby || !a || !b) return [];
  const both = baby.levelUpMoves.filter(([level, slug]) => level > 1 && a.has(slug) && b.has(slug)).map(([, slug]) => slug);
  const own = (baby.eggMoves || []).filter((slug) => a.has(slug) || b.has(slug));
  const volt = String(eggSpeciesKey) === '172' && parents.some((p) => p.heldItem === 'light-ball') ? ['volt-tackle'] : [];
  return [...new Set([...both, ...own, ...volt])].filter((slug) => db.moves?.[slug]);
}

/**
 * Builds the egg (Gen 9): three stats inherit one parent's IV — five with a Destiny Knot — and a Power item always
 * passes its own stat. An Everstone holder's nature goes on for sure.
 */
function makeEgg(db, rs, eggSpeciesKey, rng, house = DAYCARES.breed) {
  const parents = (rs?.[house.store]?.slots || []).filter((s) => s?.mon).map((s) => s.mon);
  const ivs = {};
  for (const k of STAT_KEYS) ivs[k] = randInt(rng, 32);
  const pool = [...STAT_KEYS];
  const inherited = [];
  const holds = (slug) => parents.some((p) => p.heldItem === slug);
  const powers = parents.map((p) => ({ parent: p, stat: db?.items?.[p.heldItem]?.numbers?.ev_bonus ? db.items[p.heldItem].numbers.ev_stat : null })).filter((x) => x.stat);
  const forced = powers.length > 1 && powers[0].stat === powers[1].stat ? [powers[randInt(rng, 2)]] : powers;
  for (let i = 0; i < (holds('destiny-knot') ? 5 : 3) && pool.length; i += 1) {
    const stat = forced[i] ? pool.splice(pool.indexOf(forced[i].stat), 1)[0] : pool.splice(randInt(rng, pool.length), 1)[0];
    const parent = forced[i] ? forced[i].parent : parents[randInt(rng, parents.length)];
    const iv = Math.floor(Number(parent?.ivs?.[stat]));
    if (Number.isFinite(iv)) ivs[stat] = Math.min(31, Math.max(0, iv));
    inherited.push(stat);
  }
  const everstone = parents.filter((p) => p.heldItem === 'everstone' && p.nature);
  const nature = everstone.length
    ? everstone[randInt(rng, everstone.length)].nature
    : randomNature(db, rng);
  const abilitySlot = inheritedSlot(db, parents, rng);
  const steps = eggStepsFor(db, eggSpeciesKey);
  const ball = ballParent(parents, rng)?.ball;
  return {
    uid: makeEggUid(),
    isEgg: true,
    speciesKey: String(eggSpeciesKey),
    nameKo: EGG_NAME,
    nickname: EGG_NAME,
    eggStepsLeft: steps,
    eggStepsMax: steps,
    ivs,
    evs: { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 },
    inheritedIvs: inherited,
    nature,
    level: 1,
    exp: 0,
    hp: 1,
    maxHp: 1,
    stats: { hp: 1, atk: 1, def: 1, spa: 1, spd: 1, spe: 1 },
    status: null,
    heldItem: null,
    moves: [],
    // The one that decides the species hands on its look (Burmy's cloak, Shellos' sea).
    ...(parentOfKind(parents)?.look ? { look: parentOfKind(parents).look } : {}),
    // …and its ball, all but the Master Ball.
    ...(ball && ball !== 'master-ball' ? { ball } : {}),
    eggMoves: inheritedMoves(db, parents, eggSpeciesKey),
    ...(abilitySlot == null ? {} : { abilitySlot }),
    originRegion: regionOf(db).id,
    metLocation: '키우미집',
    metLevel: 1,
  };
}

/** Egg given by someone in the story: no parents, random IVs and nature. */
export function makeGiftEgg(db, key, hatchedKo, rng = Math.random) {
  const egg = makeEgg(db, { daycare: { slots: [] } }, key, rng);
  return { ...egg, inheritedIvs: [], metLocation: hatchedKo, hatchedKo };
}

/** Collects the waiting egg from the Day Care man (party, or the PC when the party is full). */
export function collectDaycareEgg(db, rs, house = DAYCARES.breed) {
  if (!rs) return { ok: false, reason: '저장된 모험을 읽지 못했어요.' };
  const daycare = ensureDaycare(rs, house.store);
  if (!daycare.egg) return { ok: false, reason: '아직 알이 없어요.' };
  const egg = daycare.egg.isEgg ? daycare.egg : makeEgg(db, rs, daycare.egg.speciesKey, Math.random, house);
  daycare.egg = null;
  const placed = receive(rs, egg);
  return { ok: true, egg, ...placed, msg: '키우미집 할아버지에게서 알을 받았다!' };
}

/* ------------------------------------------------------------------ */
/* Ticks: Day Care growth, egg laying, hatching                        */
/* ------------------------------------------------------------------ */

function daycareExpPerTick(mon) {
  return Math.max(10, (mon.level || 1) * 3);
}

/** Day Care growth: EXP and levels, and level-up moves pushing the oldest move out (no evolution). */
function growDaycareMon(db, slot, ticks) {
  const mon = slot.mon;
  const species = speciesOf(db, mon.key);
  if (!species || (mon.level || 1) >= 100) return null;
  const maxExp = expForLevel(species.growthRate, 100, db.rules);
  mon.exp = Math.min(maxExp, (mon.exp || 0) + daycareExpPerTick(mon) * ticks);
  const oldLevel = mon.level || 1;
  let level = oldLevel;
  while (level < 100 && mon.exp >= expForLevel(species.growthRate, level + 1, db.rules)) level += 1;
  if (level === oldLevel) return null;
  mon.level = level;
  const happiness = mon.happiness;
  const up = applyLevelUpStatsAndMoves(db, mon, oldLevel, level);
  mon.happiness = happiness;
  const learned = [...up.newMoves];
  for (const slug of up.pendingMoves || []) {
    if (mon.moves.some((m) => m.slug === slug)) continue;
    const maxPp = db?.moves?.[slug]?.pp ?? 35;
    mon.moves.shift();
    mon.moves.push({ slug, pp: maxPp, maxPp });
    learned.push(slug);
  }
  return { oldLevel, newLevel: level, learned };
}

function hatchEgg(db, rs, egg, makeMon) {
  const key = String(egg.speciesKey);
  const make = typeof makeMon === 'function' ? makeMon : (k, lv, o) => createMon(db, k, lv, o);
  const mon = make(key, 1, {
    uid: egg.uid,
    ivs: egg.ivs,
    nature: egg.nature,
    originRegion: egg.originRegion || LEGACY_ORIGIN,
    metLocation: egg.hatchedKo || '키우미집에서 부화',
    metLevel: 1,
    shinyRolls: shinyRolls(rs),
    happiness: 120,
  });
  if (!mon) return null;
  const sp = speciesOf(db, key);
  if (egg.abilitySlot === 'hidden') {
    if (sp?.hiddenAbility) mon.ability = sp.hiddenAbility;
    else mon.hiddenSlot = true;
  } else if (sp?.abilities?.[egg.abilitySlot]) mon.ability = sp.abilities[egg.abilitySlot];
  // `eggMove`: eggs laid before every egg move was handed on. With four moves the first one makes room.
  for (const slug of [...(egg.eggMoves || []), egg.eggMove]) {
    if (!db?.moves?.[slug] || mon.moves.some((m) => m.slug === slug)) continue;
    if (mon.moves.length >= 4) mon.moves.shift();
    learnOrReplaceMove(db, mon, slug, null);
  }
  mon.hatched = true;
  turnLook(db, mon, seasonNow(db, rs));
  if (egg.look) mon.look = egg.look;
  if (egg.ball) mon.ball = egg.ball;
  if (egg.pokerus) mon.pokerus = egg.pokerus;
  catchMon(db, rs, mon);
  return mon;
}

/** One house with room for two over `n` ticks: both grow, and a pair that gets along may lay an egg. Written into `out`. */
function tickPair(db, rs, house, n, rng, out) {
  const daycare = ensureDaycare(rs, house.store);
  const where = house.store === DAYCARES.breed.store ? {} : { store: house.store };
  daycare.slots.forEach((slot, slotIdx) => {
    if (!slot?.mon) return;
    const grown = growDaycareMon(db, slot, n);
    if (grown) out.leveled.push({ slotIdx, ...grown, ...where });
  });
  const compat = getDaycareCompatibility(db, rs, house);
  if (compat.compatible && !daycare.egg) {
    daycare.stepCounter = (daycare.stepCounter || 0) + n;
    while (daycare.stepCounter >= DAYCARE_EGG_INTERVAL && !daycare.egg) {
      daycare.stepCounter -= DAYCARE_EGG_INTERVAL;
      if (rng() < compat.chance) {
        daycare.egg = makeEgg(db, rs, layWhich(db, compat.eggSpeciesKey, rng), rng, house);
        out.eggCreated = true;
        out.egg ||= daycare.egg;
      }
    }
    if (daycare.egg) daycare.stepCounter = 0;
  } else if (!compat.compatible) {
    daycare.stepCounter = 0;
  }
}

/**
 * Advances the Day Care and party eggs by `ticks`:
 * deposited Pokémon of every house gain EXP / levels / moves, a compatible pair lays an egg (one check every
 * 4 ticks, compatibility chance), and party eggs count down and hatch into Lv.1 base forms.
 * Returns `{ ok, skipped, leveled: [{ slotIdx, oldLevel, newLevel, learned, store? }], eggCreated, hatched: [mon] }`.
 * `opts.rng` is for tests. Dev mode: nothing happens.
 */
export function tickDaycareProgress(db, rs, makeMon, ticks = 1, opts = {}) {
  const out = { ok: true, skipped: false, leveled: [], eggCreated: false, egg: null, hatched: [] };
  if (!rs) return { ...out, ok: false };
  if (isDev(rs, opts)) return { ...out, skipped: true };
  const n = Math.max(0, Math.floor(Number(ticks) || 0));
  if (n === 0) return out;
  const rng = typeof opts.rng === 'function' ? opts.rng : Math.random;
  tickPair(db, rs, DAYCARES.breed, n, rng, out);
  // Only a region with one of the other houses ever has something here: a save without it stays without it.
  if (rs[DAYCARES.second.store]) tickPair(db, rs, DAYCARES.second, n, rng, out);
  const { store } = DAYCARES.raise;
  const alone = rs[store]?.mon ? growDaycareMon(db, rs[store], n) : null;
  if (alone) out.leveled.push({ slotIdx: 0, ...alone, store });

  (rs.party || []).forEach((egg, idx) => {
    if (egg?.isEgg !== true) return;
    egg.eggStepsLeft = (Number(egg.eggStepsLeft) || 0) - n;
    if (egg.eggStepsLeft > 0) return;
    const mon = hatchEgg(db, rs, egg, makeMon);
    if (!mon) {
      egg.eggStepsLeft = 1;
      return;
    }
    rs.party[idx] = mon;
    out.hatched.push(mon);
  });
  return out;
}

/** Day Care status for the UI: slots with fee / levels gained, egg waiting, compatibility line, moves the baby would be handed (`handedOn`). */
export function getDaycareStatus(db, rs, house = DAYCARES.breed) {
  const daycare = house.breed === false ? { slots: [rs?.[house.store] || null], egg: null } : rs?.[house.store] || createEmptyDaycare();
  const compatibility = house.breed === false ? getDaycareCompatibility(db, { daycare }) : getDaycareCompatibility(db, rs, house);
  return {
    slots: (daycare.slots || [null, null]).map((slot) => (slot?.mon
      ? {
        mon: slot.mon,
        depositedLevel: slot.depositedLevel,
        levelsGained: Math.max(0, (slot.mon.level || 1) - (slot.depositedLevel || 1)),
        fee: getDaycareFee(slot),
      }
      : null)),
    hasEgg: Boolean(daycare.egg),
    compatibility,
    handedOn: compatibility.compatible ? inheritedMoves(db, daycare.slots.map((slot) => slot.mon), compatibility.eggSpeciesKey) : [],
  };
}
