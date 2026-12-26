/**
 * Speed mode: pure, headless auto-play on top of the regular battle/story engine.
 * No DOM, no persistence — the caller saves and renders the final state once.
 * Study points are spent only through `api.points` (turns) and usePokemonCenter (heals).
 */

import { regionOf } from './region.mjs';
import { canEscapeOrSwitch, computeDamage, createBattle, estimateMoveDamage, moveBlockReason, stepBattle } from './battle.mjs';
import { isDarkBattle } from './clock.mjs';
import { tickDaycareProgress } from './daycare.mjs';
import { catchMon } from './looks.mjs';
import {
  createMon,
  evolveMon,
  evolutionContext,
  getLevelUpEvolutionCandidates,
  getTypeEffectiveness,
  healParty,
  learnOrReplaceMove,
} from './pokemon.mjs';
import {
  buyItem,
  canUsePokemonCenter,
  findWild,
  makeWildBoss,
  mustCatch,
  getBossBattle,
  getTownForStage,
  getTrainerBattle,
  getMartStock,
  getStage,
  getStageGates,
  getStageProgressSummary,
  nextStoryHop,
  placeOf,
  settleBattleWin,
  settleLoss,
  travelThroughGate,
  usePokemonCenter,
  whiteoutToCenter,
} from './story.mjs';
import { markSeen, PARTY_CAPACITY } from './state.mjs';
import { meetOptions, waitingTrainers } from './trainers.mjs';
import { wildBattleOpts } from './wild.mjs';

const POTION_ORDER = ['full-restore', 'max-potion', 'hyper-potion', 'super-potion', 'potion'];
const LOW_HP_RATIO = 0.35;
const CENTER_HP_RATIO = 0.45;
// Balls speed mode may throw on its own, cheapest first. The Master Ball must never be in this list.
const CATCH_BALLS = ['poke-ball', 'great-ball', 'dusk-ball', 'ultra-ball', 'quick-ball'];
const MART_BALLS = ['poke-ball', 'great-ball', 'ultra-ball'];
const MAX_THROWS = 3;
const MAX_WEAKEN_TURNS = 2;
const GOOD_CATCH_CHANCE = 0.5;
const MIN_CATCH_CHANCE = 0.05;
const SUPPLY_MIN_MONEY = 1500;
const SUPPLY_QTY = 3;
const SELF_KO_MOVES = new Set(['explosion', 'self-destruct', 'memento', 'misty-explosion']);
// No power in the data because the weights or the target's HP decide it: a middling one for the matchup.
const VARIABLE_POWER = new Set(['heat-crash', 'hard-press']);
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

/** How much the price of a move takes off its worth when it does not finish the foe. */
function costOfMove(battle, side, active, move, fit) {
  if (move.slug === 'misty-explosion') return 0.2;
  if (move.slug === 'steel-beam') return active.hp * 2 <= active.maxHp ? 0.2 : 0.6;
  if (move.slug === 'meteor-beam' || (move.slug === 'solar-blade' && battle.weather !== 'sun')) return active.heldItem === 'power-herb' ? 1 : 0.6;
  // Nobody fit to come in: going back would only bring out a weak one.
  if (PIVOT_MOVES.has(move.slug)) return side.team.some((mon, idx) => idx !== side.activeIdx && isFighter(mon) && mon.hp > 0) && !side.team.some(fit) ? 0.4 : 1;
  return 1;
}

/** Picks the next `stepBattle` action for the player's side. Never mutates the battle. */
export function chooseSmartPlayerAction(db, battle, regionState) {
  const side = battle.playerSide;
  const active = side.team[side.activeIdx];
  const enemy = battle.enemySide.team[battle.enemySide.activeIdx];

  if (battle.askSwitch) return { type: 'stay' }; // asked before speed mode took over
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
    const slug = POTION_ORDER.find((s) => (regionState?.bag?.[s] || 0) > 0);
    if (slug) return { type: 'item', itemSlug: slug, partyIdx: side.activeIdx };
  }

  // 2. Switch out of a bad matchup when someone clearly better is available.
  const cur = matchup(db, active, enemy);
  const trapped = !canEscapeOrSwitch(db, battle, 'player');
  if (!trapped && (cur.incoming > 1 || cur.offense <= 0.5)) {
    let best = null;
    side.team.forEach((mon, idx) => {
      if (idx === side.activeIdx || !isFighter(mon) || hpRatio(mon) <= LOW_HP_RATIO || mon.level < active.level * 0.7) return;
      const m = matchup(db, mon, enemy);
      if (m.incoming > 1 || m.offense < 1 || m.score < Math.max(0.5, cur.score * 2)) return;
      if (!best || m.score > best.score) best = { idx, score: m.score };
    });
    if (best) return { type: 'switch', partyIdx: best.idx };
  }

  // 3. Strongest expected damage; a status move only when no attack can hurt the target.
  const lock = side.volatile?.choiceLock;
  const locked = lock && active.moves.some((m) => m.slug === lock && m.pp > 0);
  let attack = null;
  let status = null;
  let any = -1;
  active.moves.forEach((slot, idx) => {
    if (!(slot.pp > 0) || (locked && slot.slug !== lock)) return;
    if (moveBlockReason(db, battle, 'player', slot.slug)) return; // Taunt / Disable / Torment
    if (any < 0) any = idx;
    const move = db.moves?.[slot.slug];
    const dealt = move && move.category !== 'status' ? estimateMoveDamage(db, battle, 'player', move).damage : 0;
    const score = dealt * (typeof move?.accuracy === 'number' ? move.accuracy / 100 : 1)
      * (dealt < enemy.hp ? costOfMove(battle, side, active, move, fit) : 1);
    if (score > 0 && (!attack || score > attack.score)) attack = { idx, score };
    if (db.moves?.[slot.slug]?.category === 'status' && (!status || slot.pp > status.pp)) status = { idx, pp: slot.pp };
  });
  // No PP left at all: any index makes the engine use Struggle.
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
  return Math.min(1, (a / 255) ** 0.75);
}

/** Strongest attack that cannot knock the target out even with a critical hit and the best roll, or -1. */
function pickWeakeningMove(db, battle, active, target) {
  const lock = battle.playerSide.volatile?.choiceLock;
  const locked = lock && active.moves.some((m) => m.slug === lock && m.pp > 0);
  let best = { idx: -1, damage: 0 };
  active.moves.forEach((slot, idx) => {
    const move = db.moves?.[slot.slug];
    if (!(slot.pp > 0) || (locked && slot.slug !== lock) || SELF_KO_MOVES.has(slot.slug)) return;
    if (movePower(move) <= 0 || moveBlockReason(db, battle, 'player', slot.slug)
        || !estimateMoveDamage(db, battle, 'player', move).damage) return;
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
  if (battle.kind !== 'wild' || !battle.catchable || battle.forcedSwitch || party.length >= PARTY_CAPACITY) return null;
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

/** Buys a few potions / Poké Balls when one of them has run out. Returns the number of items bought. */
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
    const canAffordSuper = stock.has('super-potion') && rs.money >= stock.get('super-potion') * SUPPLY_QTY;
    bought += buy(canAffordSuper ? 'super-potion' : 'potion');
  }
  return bought;
}

function autoLearnMove(db, mon, slug, learned) {
  let res;
  if ((mon.moves || []).length < 4) {
    res = learnOrReplaceMove(db, mon, slug);
  } else {
    let weakest = 0;
    const powers = mon.moves.map((m) => movePower(db.moves[m.slug]));
    powers.forEach((p, i) => { if (p < powers[weakest]) weakest = i; });
    if (movePower(db.moves[slug]) <= powers[weakest]) return;
    res = learnOrReplaceMove(db, mon, slug, weakest);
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
    wildMon: makeWildBoss(db, stage),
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

/** Pays one step of a battle; false when the wallet refused. */
function payTurn(rs, api, cost) {
  if (!(cost > 0)) return true;
  if (api?.points?.spend?.(cost, '포켓몬 배틀 턴') === false) return false;
  rs.playTurns = (rs.playTurns || 0) + cost;
  rs.pointsSpent = (rs.pointsSpent || 0) + cost;
  return true;
}

/**
 * Speed mode for a battle the player opened: fights `battle` (from wherever it is) to its end at once, with the
 * rules and the price of a battle fought by hand. EXP follow-ups, story progress and whiteout stay with the caller.
 * Returns `{ reason, res }`: 'done' | 'budget' (no points for the next turn) | 'max_turns' | 'stuck', and the last step.
 */
export function finishBattle(db, rs, battle, api, { devMode = false, maxTurns = 200 } = {}) {
  let res = null;
  for (let turns = 0; !battle.outcome;) {
    const forced = battle.forcedSwitch || Boolean(battle.askSwitch); // a free step
    if (!forced) {
      if (!devMode && !(Number(api?.points?.balance?.()) >= 1)) return { reason: 'budget', res };
      if (turns >= maxTurns) return { reason: 'max_turns', res };
      turns += 1;
    }
    const step = playTurn(db, rs, battle, devMode);
    if (step.events?.[0]?.invalid) return { reason: 'stuck', res };
    res = step;
    if (!payTurn(rs, api, step.turnCost)) return { reason: 'budget', res };
  }
  return { reason: 'done', res };
}

/** Battles of their own that are still plain wild Pokémon: the waterside of a town, a patch of the Poké Radar. */
const WILD_SPECIALS = new Set(['wild', 'radar', 'rocket_trap']);

const BY_HAND = '이 승부는 직접 싸워 주세요';
/** The one who waits at the end of everything (`boss.again: 'daily'`), the first time and every day after. */
const isLastBoss = (stage, trainer) => stage?.boss?.again === 'daily' && (!trainer || trainer.id === stage.boss.id);

/** Why a battle must be fought by hand although speed mode is on ('' = it may be skipped). */
export function speedHoldReason(db, rs, battle) {
  if (battle.special && !WILD_SPECIALS.has(battle.special.kind)) return BY_HAND;
  if (battle.kind === 'boss' && battle.enemyTrainer && isLastBoss(getStage(db, battle.stageId, rs), battle.enemyTrainer)) return BY_HAND;
  if (battle.kind === 'wildBoss' && mustCatch(getStage(db, battle.stageId, rs), rs)) return '여기 포켓몬은 직접 만나 보세요';
  const foe = battle.enemySide?.team?.[0];
  if (battle.kind === 'wild' && foe && rs?.roamers?.[foe.key]?.uid === foe.uid) return '떠돌아다니는 포켓몬은 직접 만나 보세요';
  if (!battle.enemyTrainer && foe?.shiny === true) return '이로치 포켓몬은 직접 만나 보세요';
  return '';
}

/**
 * What the story asks of the player right now ('' = nothing). Speed mode shortens battles only: lines, questions,
 * places to visit and the starter are always the player's own.
 */
export function storyHoldReason(db, rs) {
  if (rs.activeBattle && !rs.activeBattle.outcome) return '';
  const { phase, lines, current, waiting } = getStageProgressSummary(db, rs);
  if (waiting) return 'errand';
  if (phase === 'dialogue' || phase === 'afterDialogue') return lines[current].ask ? 'need_answer' : 'story';
  return phase === 'visit' ? 'visit' : phase === 'starter' ? 'need_starter' : '';
}

/**
 * Plays on automatically until the budget runs out, the party is wiped out, a starter must be
 * picked, or the story ends. Mutates `regionState` only.
 *
 * `budget`: most study points this run may spend (null = whole balance). In dev mode nothing is
 * spent and the budget counts battle turns instead.
 * `reason`: 'budget' | 'max_turns' | 'whiteout' | 'need_starter' | 'need_answer' | 'story' | 'visit' | 'errand' | 'story_complete' | 'no_party' | 'legendary' | 'by_hand' | 'stuck'
 * A cleared place is left through its unlocked story gate (`world` option or `db.world`); repel expiry
 * prompts are ignored, and the Day Care / party eggs advance one tick per battle turn (`hatched`).
 * Totals: `wins` (catches included, they clear the encounter too), `caught`, `heals`, `stagesCleared`,
 * `pointsSpent`, `bought`. `spent` and `centerHeals` are the older names of `pointsSpent` and `heals`.
 */
export async function runSpeedMode(db, regionState, api, { budget = null, devMode = false, maxTurns = 200, world = null } = {}) {
  const rs = regionState;
  const dev = devMode === true;
  const balance = () => Math.max(0, Math.floor(Number(api?.points?.balance?.()) || 0));
  const limit = budget == null ? Infinity : Math.max(0, Math.floor(Number(budget) || 0));
  const centerCost = db?.rules?.pointCosts?.pokemonCenter ?? 5;
  const out = {
    ok: true,
    reason: 'stuck',
    spent: 0,
    turns: 0,
    wins: 0,
    caught: 0,
    heals: 0,
    stagesCleared: 0,
    pointsSpent: 0,
    bought: 0,
    centerHeals: 0,
    evolved: [],
    learned: [],
    hatched: [],
    gatesUsed: 0,
    badges: [],
    gifts: [],
    hallOfFame: false,
    locationKo: '',
    stageId: null,
    progressed: false,
  };
  const pointsLeft = () => (dev ? limit - out.turns : Math.min(limit - out.spent, balance()));
  const makeMon = (key, level, opts) => createMon(db, key, level, opts);
  const tickDaycare = (ticks) => {
    if (dev) return;
    const res = tickDaycareProgress(db, rs, makeMon, ticks);
    for (const mon of res.hatched || []) out.hatched.push({ uid: mon.uid, key: mon.key, nameKo: mon.nickname });
  };
  const walled = (stage) => ((world || db.world)?.gates?.[placeOf(world || db.world, stage.id)] || []).length > 0;
  /** Finished place: walk through the exit toward the next story place, one neighbour at a time. */
  const leavePlace = (stage) => {
    const gate = getStageGates(db, world, rs, stage.id, dev).find((g) => g.isStoryNext && g.unlocked);
    // The Battle Zone roads are the player's own to explore.
    if (!gate || stage.battleZone || getStage(db, gate.to).battleZone) return false;
    if (!travelThroughGate(db, world, rs, gate.to, dev).ok) return false;
    out.gatesUsed += 1;
    out.progressed = true;
    return true;
  };

  const advance = (won = null) => {
    const doneBefore = rs.completedStages.length;
    const res = settleBattleWin(db, rs, won, { world });
    if (res.unlocked?.badge) out.badges.push(res.unlocked.badge.nameKo || res.unlocked.badge.id);
    if (res.unlocked?.hallOfFame) out.hallOfFame = true;
    for (const gift of res.unlocked?.gifts || []) out.gifts.push(gift.msg);
    if (rs.completedStages.length > doneBefore) out.stagesCleared += 1;
    if (res.ok) out.progressed = true;
    return res.ok;
  };
  const heal = async (whiteout) => {
    // A wipe-out never spends past this run's budget: without 5 P left it is the free emergency heal.
    const wallet = !dev && pointsLeft() < centerCost ? { points: { spend: () => false } } : api;
    const res = await usePokemonCenter(db, rs, wallet, { whiteout, devMode: dev });
    if (!res.ok) return false;
    out.spent += res.cost || 0;
    out.centerHeals += 1;
    out.progressed = true;
    return true;
  };

  // Free steps (towns, gates) are finite; the cap only protects against broken data.
  for (let guard = maxTurns * 4 + 4000; guard > 0; guard -= 1) {
    const battle = rs.activeBattle && !rs.activeBattle.outcome ? rs.activeBattle : null;
    // A legendary that must be caught is left to the player: speed mode would only knock it out again and again.
    const here = getStageProgressSummary(db, rs);
    if (here.phase === 'wildBoss' && mustCatch(here.stage, rs)) { out.reason = 'legendary'; break; }
    if (isLastBoss(here.stage, battle?.enemyTrainer) && (battle ? battle.kind === 'boss' : here.phase === 'boss')) { out.reason = 'by_hand'; break; }

    if (battle) {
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
      if (!payTurn(rs, api, res.turnCost)) { out.reason = 'budget'; break; }
      out.spent += res.turnCost || 0;
      if (res.outcome === 'win' || res.outcome === 'caught') {
        out.wins += 1;
        if (res.outcome === 'caught') out.caught += 1;
        settleExpGains(db, rs, res.battle.expGains, out);
        advance(res.battle);
        if (out.evolutionChoices?.length) { out.reason = 'evolution'; break; }
      } else if (res.outcome === 'lose') {
        // Whiteout: free heal at the last visited Pokémon Center (0 P), the road keeps its progress.
        const loss = settleLoss(db, rs, battle, world);
        if (loss.goesOn) continue;
        out.paidKo = loss.paidKo;
        out.centerHeals += 1;
        out.progressed = true;
        out.reason = 'whiteout';
        break;
      }
      continue;
    }

    rs.activeBattle = null;
    const summary = getStageProgressSummary(db, rs);
    const { stage, phase } = summary;
    if (!stage) { out.reason = 'story_complete'; break; }

    const party = (rs.party || []).filter(isFighter);
    if (party.length > 0) {
      if (!party.some((m) => m.hp > 0) && !summary.lines) {
        // Reloaded on the whiteout screen: recover first (free, at the last Pokémon Center), then play on.
        whiteoutToCenter(db, rs, world);
        out.centerHeals += 1;
        out.progressed = true;
        continue;
      }
      const avg = party.reduce((sum, m) => sum + hpRatio(m), 0) / party.length;
      const inTown = canUsePokemonCenter(db, rs, world);
      if (inTown && (avg < CENTER_HP_RATIO || party.some((m) => !(m.hp > 0)))
        && (dev || pointsLeft() >= centerCost) && await heal(false)) continue;
      if (inTown && !dev) out.bought += buySupplies(db, rs);
    }

    const hold = storyHoldReason(db, rs);
    if (hold) { out.reason = hold; break; }
    if (phase === 'town' && (dev || !summary.must.left)) {
      advance();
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
      continue;
    }

    // Only battles are left from here on.
    if (party.length === 0) { out.reason = 'no_party'; break; }
    if (pointsLeft() < 1) { out.reason = 'budget'; break; }
    if (out.turns >= maxTurns) { out.reason = 'max_turns'; break; }
    const opts = nextBattleOptions(db, rs, summary);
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
  out.heals = out.centerHeals;
  out.pointsSpent = out.spent;
  out.ok = out.reason !== 'stuck';
  out.summary = `${out.locationKo} · ${out.wins}번 이겼어요${out.caught ? ` · ${out.caught}마리 잡았어요` : ''} · ${out.spent} P 썼어요${out.reason === 'by_hand' ? ` · ${BY_HAND}` : ''}`;
  return out;
}
