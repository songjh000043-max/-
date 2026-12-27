/**
 * Speed mode: pure, headless auto-play on top of the regular battle/story engine. Every study point earned is spent at once
 * on the next turn, so the game goes on by itself beside the cards.
 * No DOM, no persistence — the caller saves and renders the final state once.
 * Study points are spent only through `api.points` (turns) and usePokemonCenter (heals).
 */

import { ownOf, regionOf } from './region.mjs';
import { battleItemBlock, busyWithMove, canEscapeOrSwitch, computeDamage, createBattle, estimateMoveDamage, stepBattle, usableMoves } from './battle.mjs';
import { isDarkBattle } from './clock.mjs';
import { tickDaycareProgress } from './daycare.mjs';
import { catchMon } from './looks.mjs';
import {
  createMon,
  evolveMon,
  evolutionContext,
  expShareOn,
  getLevelUpEvolutionCandidates,
  getTypeEffectiveness,
  healParty,
  learnOrReplaceMove,
} from './pokemon.mjs';
import {
  advanceStage,
  buyItem,
  canUsePokemonCenter,
  enterVisit,
  findWild,
  makeWildBoss,
  mustCatch,
  getBossBattle,
  getTownForStage,
  getTrainerBattle,
  getMartStock,
  getStage,
  getStageProgressSummary,
  nextStoryHop,
  placeOf,
  settleBattleWin,
  settleChoice,
  settleLoss,
  skipCurrentDialogues,
  travelThroughGate,
  usePokemonCenter,
  whiteoutToCenter,
} from './story.mjs';
import { markSeen, PARTY_CAPACITY } from './state.mjs';
import { meetOptions, waitingTrainers } from './trainers.mjs';
import { drawWild, MAIN_SPOT, spotOf, wildBattleOpts, wildPool } from './wild.mjs';

const POTION_ORDER = ['full-restore', 'max-potion', 'hyper-potion', 'super-potion', 'potion'];
const LOW_HP_RATIO = 0.35;
const CENTER_HP_RATIO = 0.45;
const ACE_HP_RATIO = 0.3;
// Balls speed mode may throw on its own, cheapest first. The Master Ball must never be in this list.
const CATCH_BALLS = ['poke-ball', 'great-ball', 'dusk-ball', 'ultra-ball', 'quick-ball'];
const MART_BALLS = ['poke-ball', 'great-ball', 'ultra-ball'];
const MAX_THROWS = 3;
const MAX_WEAKEN_TURNS = 2;
const GOOD_CATCH_CHANCE = 0.5;
const MIN_CATCH_CHANCE = 0.05;
const SUPPLY_MIN_MONEY = 1500;
const SUPPLY_QTY = 5;
const TRAIN_AFTER_LOSSES = 2;
const TRAIN_BATTLES = 10;
const SELF_KO_MOVES = new Set(['explosion', 'self-destruct', 'memento', 'misty-explosion']);
// No power in the data because the weights or the target's HP decide it: a middling one for the matchup.
const VARIABLE_POWER = new Set(['heat-crash', 'hard-press']);
const FIRST_TURN = new Set(['fake-out', 'first-impression']);
const FUTURE = new Set(['future-sight', 'doom-desire']);
const PIVOT_MOVES = new Set(['u-turn', 'volt-switch', 'flip-turn']);
const ABILITY_IMMUNITY = {
  levitate: 'ground',
  'flash-fire': 'fire',
  'water-absorb': 'water',
  'dry-skin': 'water',
  'volt-absorb': 'electric',
};

const speciesOf = (db, mon) => db?.pokedex?.species?.[String(mon?.key)] || null;
const typesOf = (db, mon) => speciesOf(db, mon)?.types || [];
const hpRatio = (mon) => (mon?.hp > 0 ? mon.hp / Math.max(1, mon.maxHp || 1) : 0);
/** Eggs never battle (and never count as party health). */
const isFighter = (mon) => Boolean(mon) && mon.isEgg !== true;
const aceOf = (party) => party.reduce((top, m) => (m.level > top.level ? m : top));
/** Under a quarter of the PP of its attacks is left. */
const outOfPp = (db, mon) => {
  const attacks = (mon.moves || []).filter((s) => db.moves?.[s.slug] && db.moves[s.slug].category !== 'status');
  const sum = (k) => attacks.reduce((n, s) => n + (s[k] ?? db.moves[s.slug].pp ?? 0), 0);
  return attacks.length > 0 && sum('pp') * 4 < sum('maxPp');
};
/** Time for the Pokémon Center: half of the team is down, what is left of it is worn out, or its strongest one is. */
const needsRest = (db, party) => party.filter((m) => !(m.hp > 0)).length * 2 >= party.length
  || party.reduce((sum, m) => sum + hpRatio(m), 0) / party.length < CENTER_HP_RATIO
  || hpRatio(aceOf(party)) < ACE_HP_RATIO || outOfPp(db, aceOf(party));

/** Expected power of a damaging move (average hits for multi-hit moves). 0 for status / fixed-damage moves. */
function movePower(move) {
  if (VARIABLE_POWER.has(move?.slug)) return 60;
  if (!move || move.category === 'status' || !(move.power > 0)) return 0;
  const mh = move.multihit;
  if (typeof mh === 'number') return move.power * mh;
  if (Array.isArray(mh)) return move.power * (mh[0] === 2 && mh[1] === 5 ? 3 : (mh[0] + mh[1]) / 2);
  return move.power;
}

function moveEffectiveness(db, move, target) {
  if (ABILITY_IMMUNITY[target?.ability] === move.type) return 0;
  return getTypeEffectiveness(move.type, typesOf(db, target), db.rules);
}

/** Type matchup of `mon` against `enemy`: best attacking multiplier and worst multiplier taken from its types. */
function matchup(db, mon, enemy) {
  let offense = 0;
  for (const slot of mon?.moves || []) {
    const move = db?.moves?.[slot.slug];
    if (slot.pp > 0 && movePower(move) > 0) offense = Math.max(offense, moveEffectiveness(db, move, enemy));
  }
  const myTypes = typesOf(db, mon);
  const taken = typesOf(db, enemy).map((t) => getTypeEffectiveness(t, myTypes, db.rules));
  const incoming = taken.length ? Math.max(...taken) : 1;
  return { offense, incoming, score: offense / Math.max(0.25, incoming) };
}

function pickForcedSwitch(db, team, activeIdx, enemy) {
  let best = null;
  team.forEach((mon, idx) => {
    if (idx === activeIdx || !isFighter(mon) || !(mon.hp > 0)) return;
    const score = matchup(db, mon, enemy).score;
    const bulk = mon.level * hpRatio(mon);
    if (!best || score > best.score || (score === best.score && bulk > best.bulk)) best = { idx, score, bulk };
  });
  return best ? best.idx : -1;
}

/** A move that takes two turns or the user itself costs that also when it finishes the foe. */
function priceAlways(battle, active, move) {
  if (SELF_KO_MOVES.has(move.slug)) return 0.1;
  const sunny = battle.weather === 'sun' && (move.slug === 'solar-beam' || move.slug === 'solar-blade');
  return move.flags?.includes('charge') && !sunny && active.heldItem !== 'power-herb' ? 0.5 : 1;
}

/** Whether `move` takes the last Pokémon that can fight down with it: the battle is lost then, also when the foe falls. */
function endsUs(side, active, move, dealt) {
  if (side.team.some((mon, idx) => idx !== side.activeIdx && isFighter(mon) && mon.hp > 0)) return false;
  if (SELF_KO_MOVES.has(move.slug) || move.slug === 'final-gambit') return true;
  if (active.ability === 'magic-guard') return false;
  const recoil = move.recoil && active.ability !== 'rock-head' ? Math.max(1, Math.floor((dealt * move.recoil[0]) / move.recoil[1])) : 0;
  return recoil + (active.heldItem === 'life-orb' ? Math.max(1, Math.floor(active.maxHp / 10)) : 0) >= active.hp;
}

/** Attacks that would only fail right now, whatever their power. */
function failsNow(battle, active, enemy, move) {
  const v = battle.playerSide.volatile || {};
  if (FIRST_TURN.has(move.slug)) return (v.movedCount || 0) > 0;
  if (move.slug === 'dream-eater') return enemy.status !== 'slp';
  if (move.slug === 'snore') return active.status !== 'slp';
  if (move.slug === 'fling') return !active.heldItem;
  if (move.slug === 'spit-up') return !(v.stockpile > 0);
  if (FUTURE.has(move.slug)) return Boolean(battle.enemySide.future);
  return (move.slug === 'false-swipe' || move.slug === 'hold-back') && enemy.hp <= 1;
}

/** What `slot` of the one at `idx` is expected to do to the foe. A Pokémon on the bench comes in fresh. */
function dealtBy(db, battle, idx, slot) {
  const move = db.moves?.[slot.slug];
  const side = battle.playerSide;
  if (!move || move.category === 'status') return 0;
  const view = idx === side.activeIdx ? battle : { ...battle, playerSide: { ...side, activeIdx: idx, volatile: {}, stages: {} } };
  return failsNow(view, side.team[idx], battle.enemySide.team[battle.enemySide.activeIdx], move) ? 0 : estimateMoveDamage(db, view, 'player', move).damage;
}

/** How much the price of a move takes off its worth when it does not finish the foe. */
function costOfMove(battle, side, active, move, fit) {
  if (move.slug === 'steel-beam') return active.hp * 2 <= active.maxHp ? 0.2 : 0.6;
  // Nobody fit to come in: going back would only bring out a weak one.
  if (PIVOT_MOVES.has(move.slug)) return side.team.some((mon, idx) => idx !== side.activeIdx && isFighter(mon) && mon.hp > 0) && !side.team.some(fit) ? 0.4 : 1;
  return 1;
}

/** Picks the next `stepBattle` action for the player's side. Never mutates the battle. */
export function chooseSmartPlayerAction(db, battle, regionState) {
  const side = battle.playerSide;
  const active = side.team[side.activeIdx];
  const enemy = battle.enemySide.team[battle.nextFoe ?? battle.enemySide.activeIdx];

  if (battle.askSwitch) return { type: 'stay' }; // asked in a battle fought by hand
  // After U-turn & co. the one that went back is still fine: no weakling takes its place while a fit one waits.
  const fit = (mon, idx) => idx !== side.activeIdx && isFighter(mon) && hpRatio(mon) > LOW_HP_RATIO && mon.level >= active.level * 0.7;
  if (battle.forcedSwitch && battle.pivot && side.team.some(fit)) {
    return { type: 'switch', partyIdx: pickForcedSwitch(db, side.team.map((mon, idx) => (fit(mon, idx) ? mon : null)), side.activeIdx, enemy) };
  }
  if (battle.forcedSwitch) {
    return { type: 'switch', partyIdx: pickForcedSwitch(db, side.team, side.activeIdx, enemy) };
  }

  // 1. Heal — never twice in a row, so a weak potion cannot stall the battle and drain points.
  if (hpRatio(active) <= LOW_HP_RATIO && !(battle.speedHealTurn >= battle.turn - 1)) {
    const slug = POTION_ORDER.find((s) => (regionState?.bag?.[s] || 0) > 0 && !battleItemBlock(db, battle, s, side.activeIdx));
    if (slug) return { type: 'item', itemSlug: slug, partyIdx: side.activeIdx };
  }

  // 2. Switch out of a bad matchup when someone clearly better is available.
  const cur = matchup(db, active, enemy);
  const canHurt = (mon, idx) => mon.moves.some((slot) => slot.pp > 0 && dealtBy(db, battle, idx, slot) > 0);
  const trapped = busyWithMove(battle, 'player') || !canEscapeOrSwitch(db, battle, 'player');
  if (!trapped && (cur.incoming > 1 || cur.offense <= 0.5)) {
    let best = null;
    side.team.forEach((mon, idx) => {
      if (idx === side.activeIdx || !isFighter(mon) || hpRatio(mon) <= LOW_HP_RATIO || mon.level < active.level * 0.7) return;
      const m = matchup(db, mon, enemy);
      if (m.incoming > 1 || m.offense < 1 || m.score < Math.max(0.5, cur.score * 2)) return;
      if (!canHurt(mon, idx)) return; // or the next step sends it straight back
      if (!best || m.score > best.score) best = { idx, score: m.score };
    });
    if (best) return { type: 'switch', partyIdx: best.idx };
  }

  const usable = usableMoves(db, battle, 'player'); // Taunt / Disable / Torment / a Choice item
  // Nothing it can use hurts the foe: anybody who can comes in, also into a bad matchup.
  if (!trapped && !usable.some((slot) => dealtBy(db, battle, side.activeIdx, slot) > 0)) {
    const able = side.team.map((mon, idx) => (idx !== side.activeIdx && isFighter(mon) && mon.hp > 0
      && canHurt(mon, idx) ? mon : null));
    const idx = pickForcedSwitch(db, able, side.activeIdx, enemy);
    if (idx >= 0) return { type: 'switch', partyIdx: idx };
  }

  // 3. Strongest expected damage; a status move only when no attack can hurt the target.
  let attack = null;
  let status = null;
  let any = -1;
  active.moves.forEach((slot, idx) => {
    if (!usable.includes(slot)) return;
    if (any < 0) any = idx;
    const move = db.moves?.[slot.slug];
    const dealt = dealtBy(db, battle, side.activeIdx, slot);
    const score = dealt * (typeof move?.accuracy === 'number' ? move.accuracy / 100 : 1)
      * priceAlways(battle, active, move || {}) * (dealt < enemy.hp ? costOfMove(battle, side, active, move, fit) : 1)
      * (move && endsUs(side, active, move, Math.min(dealt, enemy.hp)) ? 0.01 : 1);
    if (score > 0 && (!attack || score > attack.score)) attack = { idx, score };
    if (db.moves?.[slot.slug]?.category === 'status' && (!status || slot.pp > status.pp)) status = { idx, pp: slot.pp };
  });
  // Nothing can be used at all: any index makes the engine use Struggle.
  return { type: 'move', moveIdx: attack?.idx ?? status?.idx ?? Math.max(0, any) };
}

/** Approximate chance (0..1) that one throw catches the target at its current HP — same formula as the battle engine. */
function catchChance(db, battle, target, slug) {
  let bonus = db.items?.[slug]?.ballBonus ?? 1;
  if (slug === 'quick-ball') bonus = battle.turn === 1 ? 5 : 1;
  if (slug === 'dusk-ball') bonus = isDarkBattle(battle) ? 3 : 1;
  const status = ['slp', 'frz'].includes(target.status) ? 2.5 : target.status ? 1.5 : 1;
  const rate = speciesOf(db, target)?.captureRate ?? 45;
  const a = (1 - (2 * hpRatio(target)) / 3) * rate * bonus * status;
  const low = target.level <= 13 ? (36 - 2 * target.level) / 10 : 1;
  return Math.min(1, (a * low / 255) ** 0.75);
}

/** Strongest attack that cannot knock the target out even with a critical hit and the best roll, or -1. */
function pickWeakeningMove(db, battle, active, target) {
  const usable = usableMoves(db, battle, 'player');
  let best = { idx: -1, damage: 0 };
  active.moves.forEach((slot, idx) => {
    const move = db.moves?.[slot.slug];
    if (!usable.includes(slot) || SELF_KO_MOVES.has(slot.slug)) return;
    if (movePower(move) <= 0 || !estimateMoveDamage(db, battle, 'player', move).damage) return;
    const hits = Array.isArray(move.multihit) ? move.multihit[1] : move.multihit || 1;
    const damage = computeDamage(db, battle, 'player', move, { crit: true, fixedRandom: 1 }).damage * hits;
    if (damage < target.hp && damage > best.damage) best = { idx, damage };
  });
  return best.idx;
}

/**
 * Catch attempt for a regular wild battle while the party has room: weaken first when that is safe, then throw.
 * Returns null when this battle should simply be fought (legendaries, known species, no balls, in danger…).
 */
export function chooseCatchAction(db, battle, regionState) {
  const party = regionState?.party || [];
  if (battle.kind !== 'wild' || !battle.catchable || battle.forcedSwitch || busyWithMove(battle, 'player') || party.length >= PARTY_CAPACITY) return null;
  const active = battle.playerSide.team[battle.playerSide.activeIdx];
  const target = battle.enemySide.team[battle.enemySide.activeIdx];
  const species = speciesOf(db, target);
  if (!species || species.isLegendary || species.isMythical) return null;
  if (party.some((m) => String(m.key) === String(target.key))) return null;
  if ((battle.speedThrows || 0) >= MAX_THROWS || hpRatio(active) <= LOW_HP_RATIO) return null;

  const balls = CATCH_BALLS.filter((slug) => (regionState.bag?.[slug] || 0) > 0)
    .map((slug) => ({ slug, chance: catchChance(db, battle, target, slug) }));
  if (balls.length === 0) return null;
  const pick = balls.find((b) => b.chance >= GOOD_CATCH_CHANCE)
    || balls.reduce((best, b) => (b.chance > best.chance ? b : best));
  if (pick.chance < GOOD_CATCH_CHANCE && (battle.speedWeakenTurns || 0) < MAX_WEAKEN_TURNS) {
    const moveIdx = pickWeakeningMove(db, battle, active, target);
    if (moveIdx !== -1) return { type: 'move', moveIdx };
  }
  return pick.chance >= MIN_CATCH_CHANCE ? { type: 'ball', itemSlug: pick.slug } : null;
}

/** Buys a few potions (the best a third of the money is enough for) / Poké Balls when one of them has run out. Returns the number of items bought. */
function buySupplies(db, rs) {
  if ((rs.money || 0) < SUPPLY_MIN_MONEY) return 0;
  const noneOf = (slugs) => slugs.every((slug) => !((rs.bag?.[slug] || 0) > 0));
  const stock = new Map(getMartStock(db, rs).map((e) => [e.slug, e.buyPrice]));
  const buy = (slug) => {
    const price = stock.get(slug);
    const qty = price > 0 ? Math.min(SUPPLY_QTY, Math.floor((rs.money || 0) / price)) : 0;
    return qty > 0 && buyItem(db, rs, slug, qty).ok ? qty : 0;
  };
  let bought = 0;
  // Balls first: they are cheap, and a fuller party is worth more than a better potion.
  if ((rs.party || []).length < PARTY_CAPACITY && noneOf(MART_BALLS)) bought += buy('poke-ball');
  if (noneOf(POTION_ORDER)) {
    const best = POTION_ORDER.find((slug) => stock.get(slug) * SUPPLY_QTY <= rs.money / 3);
    bought += buy(best || 'potion');
  }
  return bought;
}

/** What an attack is worth to `mon` whoever the foe is: power, accuracy, its own type, the better of the two attack stats. */
function moveWorth(db, mon, move) {
  const stat = move?.category === 'special' ? 'spa' : 'atk';
  const best = Math.max(mon.stats?.atk || 1, mon.stats?.spa || 1);
  return movePower(move) * (typeof move?.accuracy === 'number' ? move.accuracy / 100 : 1)
    * (typesOf(db, mon).includes(move?.type) ? 1.5 : 1) * ((mon.stats?.[stat] || 1) / best);
}

/** A new move takes the place of the one the team member misses least: a second attack of a type counts for a third. */
function autoLearnMove(db, mon, slug, learned) {
  let res;
  if ((mon.moves || []).length < 4) {
    res = learnOrReplaceMove(db, mon, slug);
  } else {
    const all = [...mon.moves.map((m) => m.slug), slug].map((id, idx) => ({ idx, type: db.moves[id]?.type, worth: moveWorth(db, mon, db.moves[id]) }));
    if (!(all[4].worth > 0)) return;
    const kept = [];
    for (const m of [...all].sort((x, y) => y.worth - x.worth)) kept.push({ ...m, worth: kept.some((k) => k.type === m.type) ? m.worth / 3 : m.worth });
    const out = kept.reduce((low, m) => (m.worth < low.worth ? m : low)).idx;
    if (out === 4) return;
    res = learnOrReplaceMove(db, mon, slug, out);
  }
  if (res.ok) learned.push({ uid: mon.uid, slug, replaced: res.replaced });
}

/** Level-up follow-ups without any modal: new moves first, then evolution (and its own moves). */
export function settleExpGains(db, rs, gains, out) {
  for (const gain of gains || []) {
    const mon = rs.party.find((m) => m.uid === gain.uid);
    if (!mon) continue;
    for (const slug of gain.pendingMoves || []) autoLearnMove(db, mon, slug, out.learned);
  }
  const leveled = new Set(gains?.filter((g) => g.leveledUp).map((g) => g.uid));
  for (const mon of rs.party) {
    if (!leveled.has(mon.uid)) continue;
    const candidates = getLevelUpEvolutionCandidates(db, mon, rs);
    if (candidates.length > 1) {
      (out.evolutionChoices ??= []).push({ uid: mon.uid, context: evolutionContext(rs) });
      continue;
    }
    if (!candidates.length) continue;
    const [{ toKey }] = candidates;
    const before = { ...mon };
    const evo = evolveMon(db, mon, toKey, { regionState: rs });
    if (!evo.ok) continue;
    catchMon(db, rs, mon);
    if (evo.shed) catchMon(db, rs, evo.shed);
    out.evolved.push({ uid: mon.uid, from: evo.oldNameKo, to: evo.newNameKo, before, toKey: evo.newKey });
    for (const slug of evo.pendingMoves || []) autoLearnMove(db, mon, slug, out.learned);
  }
}

const opponentOf = (battle) => battle.enemyTrainer?.id || battle.enemyTrainer?.nameKo || '';

/** Lost again to the same trainer: some wild Pokémon first (`left` battles), then another try. `rs.speedTrain` holds the count. */
function noteLoss(rs, battle) {
  const who = opponentOf(battle);
  if (!who) return;
  const losses = rs.speedTrain?.who === who ? rs.speedTrain.losses + 1 : 1;
  rs.speedTrain = { who, losses, left: Math.min(3, Math.max(0, losses + 1 - TRAIN_AFTER_LOSSES)) * TRAIN_BATTLES };
}

/** The strongest grass the player has been to that the team can take on. */
function trainingGround(db, rs) {
  const fighters = rs.party.filter(isFighter);
  if (!fighters.length) return null;
  if (fighters[0].level >= 100 && (!expShareOn(rs) || fighters.every((m) => m.level >= 100))) return null;
  const top = Math.max(...fighters.map((m) => m.level));
  let best = null;
  for (const id of rs.completedStages) {
    const place = getStage(db, id);
    const pool = wildPool(place).filter((e) => spotOf(e) === MAIN_SPOT);
    if (!pool.length || place.battleZone || ownOf(db).disguise?.(db, rs, place)) continue;
    const level = pool.reduce((sum, e) => sum + e.minLv + e.maxLv, 0) / pool.length / 2;
    if (level <= top + 2 && (!best || level > best.level)) best = { place, level };
  }
  return best?.place || null;
}

/** Battle options for the battle waiting on this stage, or null when the wild part was skipped (repel / wild block). */
function nextBattleOptions(db, rs, summary) {
  const { stage, phase } = summary;
  const base = {
    bg: stage.bg,
    enemyGround: stage.enemyGround,
    playerGround: stage.playerGround,
    stageId: stage.id,
  };
  if (phase === 'wild') {
    const found = findWild(db, stage, rs, { roamers: false });
    return found && wildBattleOpts(found, stage.id);
  }
  if (phase === 'trainer') {
    return getTrainerBattle(db, rs, summary);
  }
  if (phase === 'boss') {
    return getBossBattle(rs, summary);
  }
  if (phase === 'town') {
    // Those in the streets who still have to be beaten.
    const next = waitingTrainers(db, rs, { stage, town: getTownForStage(db.world, stage.id) }).find((x) => x.must);
    return next && meetOptions(db, rs, next.trainer, next.place);
  }
  const wb = stage.wildBoss;
  markSeen(rs, wb.key);
  return {
    ...base,
    kind: 'wildBoss',
    catchable: Boolean(wb.catchable),
    wildMon: makeWildBoss(db, stage, rs),
  };
}

/** One automatic action of the player's side. Changes the battle; the caller pays `res.turnCost`. */
function playTurn(db, rs, battle, dev) {
  // Dev mode wins in one hit and keeps its party as it is, so it never catches or shops.
  const catchAction = dev ? null : chooseCatchAction(db, battle, rs);
  const action = catchAction || chooseSmartPlayerAction(db, battle, rs);
  if (action.type === 'item') battle.speedHealTurn = battle.turn;
  else if (action.type === 'ball') battle.speedThrows = (battle.speedThrows || 0) + 1;
  else if (catchAction) battle.speedWeakenTurns = (battle.speedWeakenTurns || 0) + 1;
  return stepBattle(db, battle, action, rs, { devMode: dev });
}

/**
 * Pays one step of a battle; false when the wallet refused. With `over` (the step ended the battle) a wallet that fails
 * counts as one that refused: the caller settles the battle either way.
 */
export function payTurn(rs, api, cost, { over = false } = {}) {
  if (!(cost > 0)) return true;
  try {
    if (api?.points?.spend?.(cost, '포켓몬 배틀 턴') === false) return false;
  } catch (err) {
    if (!over) throw err;
    console.error('pokemon wallet error', err);
    return false;
  }
  rs.playTurns = (rs.playTurns || 0) + cost;
  rs.pointsSpent = (rs.pointsSpent || 0) + cost;
  return true;
}

/** Battles of their own that are still plain wild Pokémon: the waterside of a town, a patch of the Poké Radar. */
const WILD_SPECIALS = new Set(['wild', 'radar', 'rocket_trap', 'story']);

const BY_HAND = '이 승부는 직접 싸워 주세요';
/** The one who waits at the end of everything (`boss.again: 'daily'`, `boss.byHand`), the first time and every time after. */
const isLastBoss = (stage, trainer) => (stage?.boss?.again === 'daily' || stage?.boss?.byHand === true) && (!trainer || trainer.id === stage.boss.id);

/** Why speed mode leaves this battle to the player ('' = it plays the turns itself). */
export function speedHoldReason(db, rs, battle) {
  if (battle.disguise) return battle.disguise.holdKo;
  if (battle.special && !WILD_SPECIALS.has(battle.special.kind)) return BY_HAND;
  if (battle.kind === 'boss' && battle.enemyTrainer && isLastBoss(getStage(db, battle.stageId, rs), battle.enemyTrainer)) return BY_HAND;
  if (battle.kind === 'wildBoss' && mustCatch(getStage(db, battle.stageId, rs), rs)) return '여기 포켓몬은 직접 만나 보세요';
  if (battle.lure === true) return '불러낸 포켓몬은 직접 만나 보세요';
  const foe = battle.enemySide?.team?.[0];
  if (battle.kind === 'wild' && foe && rs?.roamers?.[foe.key]?.uid === foe.uid) return '떠돌아다니는 포켓몬은 직접 만나 보세요';
  if (!battle.enemyTrainer && foe?.shiny === true) return '이로치 포켓몬은 직접 만나 보세요';
  return '';
}

/** The answer speed mode gives by itself: the first one the story goes on with. null = it decides something (`set`), so the player answers. */
function autoChoice(line) {
  const goesOn = line.choices.filter((c) => typeof c === 'string' || !(c?.retry || c?.back));
  return goesOn.length && !goesOn.some((c) => c?.set) ? goesOn[0] : null;
}

/**
 * What only the player can settle right now ('' = nothing). Speed mode reads the lines, walks and enters places by itself;
 * a name, the partner and an answer that decides something for good are always the player's own.
 */
export function storyHoldReason(db, rs) {
  if (rs.activeBattle && !rs.activeBattle.outcome) return '';
  const { phase, lines, current, waiting } = getStageProgressSummary(db, rs);
  if (waiting) return 'errand';
  if (lines?.[current]?.ask) return 'need_answer';
  if (lines?.[current]?.choices?.length && !autoChoice(lines[current])) return 'need_choice';
  return phase === 'starter' ? 'need_starter' : '';
}

/** Reads on to the next battle, question or place. What the story handed over on the way, or null when it stands still. */
function readOn(db, rs, world) {
  const { lines, current } = getStageProgressSummary(db, rs);
  const line = lines[current];
  if (!line.choices?.length) {
    const res = skipCurrentDialogues(db, rs);
    return res.ok ? res : null;
  }
  if (line.healParty === true) healParty(rs);
  settleChoice(db, rs, autoChoice(line));
  const res = advanceStage(db, rs, null, { world });
  return res.ok ? res : null;
}

/**
 * Plays on by itself: one study point is one battle turn (or one rest at the Pokémon Center), and everything between two
 * of them — lines, walks, the next opponent stepping up — is passed at once. So a run ends where the next point is asked for.
 * Mutates `regionState` only.
 *
 * `budget`: most study points this run may spend (null = whole balance). In dev mode nothing is
 * spent and the budget counts battle turns instead.
 * `onTurn(battle, res, before)`: awaited after each turn, before anything follows from it (the screen plays it).
 * `onSpecialEnd(battle, res)`: a battle with a `special` is over; what its feature makes of it.
 * `goesOn()`: asked before each step; false = the player left or switched it off, so nothing more is spent.
 * `reason`: 'budget' | 'stopped' | 'max_turns' | 'need_starter' | 'need_answer' | 'need_choice' | 'errand' | 'hall_of_fame' | 'side_place' | 'story_complete' | 'no_party' | 'legendary' | 'by_hand' | 'evolution' | 'stuck'
 * A cleared place is left through its unlocked story gate (`world` option or `db.world`); repel expiry
 * prompts are ignored, and the Day Care / party eggs advance one tick per battle turn (`hatched`).
 * Totals: `wins` (catches included, they clear the encounter too), `caught`, `heals`, `losses`, `stagesCleared`,
 * `pointsSpent`, `bought`. `unlocks` = what the story handed over, in order.
 */
export async function runSpeedMode(db, regionState, api, { budget = null, devMode = false, maxTurns = 200, world = null, onTurn = null, onSpecialEnd = null, goesOn = null } = {}) {
  const rs = regionState;
  const dev = devMode === true;
  const balance = () => Math.max(0, Math.floor(Number(api?.points?.balance?.()) || 0));
  const limit = budget == null ? Infinity : Math.max(0, Math.floor(Number(budget) || 0));
  const centerCost = db?.rules?.pointCosts?.pokemonCenter ?? 1;
  const out = {
    ok: true,
    reason: 'stuck',
    holdKo: '',
    turns: 0,
    wins: 0,
    losses: 0,
    caught: 0,
    heals: 0,
    stagesCleared: 0,
    pointsSpent: 0,
    bought: 0,
    evolved: [],
    learned: [],
    hatched: [],
    unlocks: [],
    paidKo: '',
    trainKo: '',
    hallOfFame: false,
    fromStageId: rs.stageId,
    stageId: null,
    locationKo: '',
    progressed: false,
  };
  const pointsLeft = () => (dev ? limit - out.turns : Math.min(limit - out.pointsSpent, balance()));
  const makeMon = (key, level, opts) => createMon(db, key, level, opts);
  const tickDaycare = (ticks) => {
    if (dev) return;
    const res = tickDaycareProgress(db, rs, makeMon, ticks);
    for (const mon of res.hatched || []) out.hatched.push({ uid: mon.uid, key: mon.key, nameKo: mon.nickname });
  };
  const walled = (stage) => ((world || db.world)?.gates?.[placeOf(world || db.world, stage.id)] || []).length > 0;
  /** Writes down what a step of the story brought. */
  const note = (res) => {
    out.progressed = true;
    const got = res.unlocked || (res.earlyRewards?.length ? { rewards: res.earlyRewards } : null);
    if (!got) return;
    out.unlocks.push(got);
    if (got.hallOfFame) out.hallOfFame = true;
  };
  /** Finished place: walk through the exit toward the next story place, one neighbour at a time. */
  const leavePlace = (stage) => {
    const gate = nextStoryHop(db, world, rs, stage.id, dev)?.gate;
    // The Battle Zone roads are the player's own to explore.
    if (!gate?.unlocked || stage.battleZone || getStage(db, gate.to).battleZone) return false;
    const res = travelThroughGate(db, world, rs, gate.to, dev);
    if (res.ok) note(res);
    return res.ok;
  };
  const advance = (won = null) => {
    const doneBefore = rs.completedStages.length;
    const res = settleBattleWin(db, rs, won, { world });
    if (rs.completedStages.length > doneBefore) out.stagesCleared += 1;
    if (res.ok) note(res);
    return res.ok;
  };

  // Free steps (lines, towns, gates) are finite; the cap only protects against broken data.
  for (let guard = Math.min(maxTurns, 2000) * 4 + 4000; guard > 0; guard -= 1) {
    if (goesOn && !goesOn()) { out.reason = 'stopped'; break; }
    const battle = rs.activeBattle && !rs.activeBattle.outcome ? rs.activeBattle : null;
    if (battle) {
      out.holdKo = speedHoldReason(db, rs, battle);
      if (out.holdKo) { out.reason = 'by_hand'; break; }
      const forced = battle.forcedSwitch || Boolean(battle.askSwitch); // a free step
      if (!forced) {
        if (pointsLeft() < 1) { out.reason = 'budget'; break; }
        if (out.turns >= maxTurns) { out.reason = 'max_turns'; break; }
      }
      const res = playTurn(db, rs, battle, dev);
      if (res.events?.[0]?.invalid) break;
      out.progressed = true;
      if (!forced) {
        out.turns += 1;
        tickDaycare(1);
      }
      const paid = payTurn(rs, api, res.turnCost, { over: Boolean(res.outcome) });
      if (!paid && !res.outcome) { out.reason = 'budget'; break; }
      if (paid) out.pointsSpent += res.turnCost || 0;
      if (onTurn) await onTurn(battle, res);
      if (!res.outcome) continue;
      if (res.outcome === 'win' || res.outcome === 'caught') {
        out.wins += 1;
        if (res.outcome === 'caught') out.caught += 1;
        settleExpGains(db, rs, res.battle.expGains, out);
        if (opponentOf(battle) && rs.speedTrain?.who === opponentOf(battle)) delete rs.speedTrain;
      }
      if (battle.special && battle.special.kind !== 'story' && onSpecialEnd && res.outcome !== 'lose') { // 'story' = the first rival battle: only its loss is special
        rs.activeBattle = null;
        onSpecialEnd(battle, res);
      } else if (res.outcome === 'win' || res.outcome === 'caught') {
        advance(res.battle);
        if (paid && out.hallOfFame) { out.reason = 'hall_of_fame'; break; }
      } else if (res.outcome === 'lose') {
        settleExpGains(db, rs, res.battle.expGains, out);
        // Whiteout: free heal at the last visited Pokémon Center (0 P), the road keeps its progress.
        const loss = settleLoss(db, rs, battle, world);
        if (!loss.goesOn) {
          out.losses += 1;
          out.paidKo = loss.paidKo;
          noteLoss(rs, battle);
        }
      }
      if (!paid) { out.reason = 'budget'; break; } // settled all the same: its prize and EXP were in the save already
      if (out.evolutionChoices?.length) { out.reason = 'evolution'; break; }
      continue;
    }

    rs.activeBattle = null;
    const summary = getStageProgressSummary(db, rs);
    const { stage, phase } = summary;
    if (!stage) { out.reason = 'story_complete'; break; }

    // The lines come first: someone in them may look after the party.
    const hold = storyHoldReason(db, rs);
    if (hold) { out.reason = hold; break; }
    if (summary.lines) {
      const res = readOn(db, rs, world);
      if (!res) break;
      note(res);
      if (out.hallOfFame) { out.reason = 'hall_of_fame'; break; }
      continue;
    }
    if (phase === 'visit') {
      if (!enterVisit(db, rs)) break;
      out.progressed = true;
      continue;
    }

    const party = (rs.party || []).filter(isFighter);
    if (party.length > 0) {
      if (!party.some((m) => m.hp > 0)) {
        // Reloaded on the whiteout screen: recover first (free, at the last Pokémon Center), then play on.
        whiteoutToCenter(db, rs, world);
        out.progressed = true;
        continue;
      }
      if (canUsePokemonCenter(db, rs, world) && !dev) out.bought += buySupplies(db, rs);
      if (needsRest(db, party) && !rs.leagueRun) {
        // The walk to the Pokémon Center and back is passed like any other; the rest itself is this point's action.
        if (!dev && pointsLeft() < centerCost) { out.reason = 'budget'; break; }
        const res = await usePokemonCenter(db, rs, api, { devMode: dev });
        if (!res.ok) { out.reason = 'budget'; break; }
        out.pointsSpent += res.cost || 0;
        out.heals += 1;
        out.progressed = true;
        continue;
      }
    }

    const ground = !dev && rs.speedTrain?.left > 0 && party.length ? trainingGround(db, rs) : null;
    if (ground) {
      rs.speedTrain.left -= 1;
      const found = drawWild(db, ground, rs, { spotId: MAIN_SPOT });
      out.trainKo = ground.locationKo || ground.nameKo;
      if (found) createBattle(db, { ...wildBattleOpts(found, rs.stageId), regionState: rs });
      continue;
    }

    if (phase === 'town' && (dev || !summary.must.left)) {
      if (!advance()) break;
      continue;
    }
    if (phase === 'complete') {
      if (walled(stage) && rs.completedStages.includes(stage.id)) {
        if (leavePlace(stage)) continue;
        out.reason = nextStoryHop(db, world, rs, stage.id, dev) ? 'side_place' : 'story_complete';
        break;
      }
      if (!stage.nextStageId && !walled(stage)) { out.reason = 'story_complete'; break; }
      if (!advance()) break;
      if (out.hallOfFame) { out.reason = 'hall_of_fame'; break; }
      continue;
    }

    // Only battles are left from here on. The opponent steps up at once: the next point is for the first turn.
    if (party.length === 0) { out.reason = 'no_party'; break; }
    if (phase === 'wildBoss' && mustCatch(stage, rs)) { out.reason = 'legendary'; break; }
    if (phase === 'boss' && isLastBoss(stage)) { out.reason = 'by_hand'; out.holdKo = BY_HAND; break; }
    const opts = nextBattleOptions(db, rs, summary);
    if (opts?.disguise) { out.reason = 'by_hand'; out.holdKo = opts.disguise.holdKo; break; }
    out.progressed = true;
    if (opts) {
      const started = createBattle(db, { ...opts, regionState: rs, devMode: dev });
      if (opts.meet) started.meet = opts.meet;
    } else if (phase === 'town') break;
    else {
      // Wild part skipped (dev wild block): straight on to the next trainer.
      rs.stageProgress.wildWins = stage.encounters?.targetWins || 0;
      rs.stageProgress.wildSteps = Math.max(rs.stageProgress.wildSteps || 0, summary.total || 0);
    }
  }

  const last = getStageProgressSummary(db, rs).stage;
  out.stageId = rs.stageId;
  out.locationKo = last?.locationKo || last?.nameKo || regionOf(db).nameKo;
  out.ok = out.reason !== 'stuck';
  return out;
}
