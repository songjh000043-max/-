/**
 * Mega Evolution and Primal Reversion: which form a Pokémon may take, and putting it on and off again.
 * Pure and without a word of its own: `battle.mjs` writes the lines and the events. A form exists only on the battle's copy
 * of a Pokémon (`mon.megaKey`, with what it really is in `mon.preMega`), never in the party or the PC.
 * Every function does nothing in a region whose `mechanics` do not name `mega`.
 */

import { calcStats, statIvs, statNature } from './pokemon.mjs';

const BRACELET = 'mega-bracelet';
const GENESECT = '649';

const formsOf = (db) => db?.pokedex?.megaForms || {};
const activeOf = (battle, sideName) => {
  const side = sideName === 'player' ? battle?.playerSide : battle?.enemySide;
  return side?.team?.[side.activeIdx] || null;
};

/** Whether the rules of this region know Mega Evolution. */
export const megaOn = (db) => db?.region?.mechanics?.includes('mega') === true;

/** Whether the Mega Bracelet is in the bag. */
export const hasKeystone = (rs) => rs?.bag?.[BRACELET] > 0;

/** The species a Mega Stone or orb belongs to, or null. Known in every region: a stone keeps its name wherever it is carried. */
export function stoneOwner(db, slug) {
  const form = Object.values(formsOf(db)).find((f) => slug && (f.item === slug || f.orb === slug));
  return (form && db.pokedex.species?.[form.base]) || null;
}

/** Every form in use, `[key, form]`. A `pending` form has its species but not its pictures yet: nobody can take it. */
export const megaFormsActive = (db) => Object.entries(formsOf(db)).filter(([, form]) => !form.pending && Boolean(db?.pokedex?.species?.[form.base]));

/** Every form the species of `mon` can take here, `[key, form]`; what it holds does not matter. */
export const formsFor = (db, mon) => (megaOn(db) && mon ? Object.entries(formsOf(db)).filter(([, form]) => !form.pending && form.base === String(mon.key)) : []);

/** The stats `mon` would have in `form`. */
export const statsIn = (db, mon, form) => formStats(db, mon, form);

/** The form `mon` is in right now, or null. */
export const formOf = (db, mon) => (megaOn(db) && mon?.megaKey && formsOf(db)[mon.megaKey]) || null;

/** Own moves only: what Mimic borrowed does not count. */
const knows = (mon, slug) => (mon.moves || []).some((slot) => slot.slug === slug && !slot.mimicOriginal);

const findForm = (db, mon, fits) => Object.keys(formsOf(db)).find((key) => {
  const form = formsOf(db)[key];
  return !form.pending && form.base === String(mon?.key) && fits(form);
}) || null;

/** The Mega form `mon` could take with what it holds or knows. The held item counts even while it does not work. */
export function megaFormFor(db, mon) {
  if (!megaOn(db) || !mon) return null;
  return findForm(db, mon, (form) => (form.item ? form.item === mon.heldItem : Boolean(form.move) && knows(mon, form.move)));
}

/** In the middle of a move that goes on by itself (Encore still leaves the moment open). */
const midMove = (v = {}) => Boolean(v.recharge || v.charging || (v.lockedMove && v.lockedTurns > 0) || v.bide);

const NOT_NOW_KO = '지금은 메가진화할 수 없어요';

/**
 * May the active Pokémon of `sideName` mega evolve this turn: `{ ok, key, why }`.
 * `hidden` = there is no switch at all (no such rule here, or no Mega Bracelet yet).
 */
export function canMega(db, rs, battle, sideName) {
  const no = (why = '', more = {}) => ({ ok: false, key: null, why, ...more });
  if (!megaOn(db)) return no('', { hidden: true });
  const isPlayer = sideName === 'player';
  if (isPlayer && !hasKeystone(rs)) return no('', { hidden: true });
  if (battle?.megaUsed?.[sideName]) return no('이번 배틀에서는 이미 메가진화했어요', { used: true });
  const mon = activeOf(battle, sideName);
  if (!(mon?.hp > 0) || mon.isEgg || mon.preTransform || mon.megaKey) return no(NOT_NOW_KO);
  if (!isPlayer && mon.megaPlan !== true) return no();
  const key = megaFormFor(db, mon);
  if (!key) return no('메가스톤을 지닌 포켓몬이 아니에요');
  const side = isPlayer ? battle.playerSide : battle.enemySide;
  if (midMove(side.volatile)) return no(NOT_NOW_KO);
  return { ok: true, key, why: '' };
}

const formStats = (db, mon, form) => calcStats(form, mon.level, statIvs(mon) || {}, mon.evs, statNature(mon), db.rules);

/** Puts form `key` on `mon`: stats (HP stay), ability, and whatever had changed either before is gone. */
function wear(db, mon, volatile, key) {
  const form = formsOf(db)[key];
  const own = mon.originalMoveAbility !== undefined ? mon.originalMoveAbility : mon.suppressedAbility || mon.ability;
  mon.preMega = { stats: { ...mon.stats }, ability: own ?? null };
  mon.megaKey = key;
  mon.stats = { ...formStats(db, mon, form), hp: mon.stats.hp };
  delete mon.originalMoveAbility;
  delete mon.suppressedAbility;
  mon.ability = form.ability;
  delete volatile.split;
  volatile.typeOverride = null;
  return form;
}

/**
 * The active Pokémon of `sideName` takes form `key`. Returns `{ key, cause, form }` for the event, or null.
 * Only a Mega Evolution uses up the side's one chance.
 */
export function applyMega(db, battle, sideName, key) {
  const mon = activeOf(battle, sideName);
  const form = megaOn(db) ? formsOf(db)[key] : null;
  if (!form || !mon || mon.megaKey || form.base !== String(mon.key)) return null;
  const side = sideName === 'player' ? battle.playerSide : battle.enemySide;
  const cause = form.orb ? 'primal' : 'mega';
  wear(db, mon, side.volatile, key);
  if (cause === 'mega') {
    battle.megaUsed = { player: false, enemy: false, ...battle.megaUsed, [sideName]: true };
    if (sideName === 'player') battle.megaQueued = false;
  }
  if (!battle.megaMet?.includes(key)) (battle.megaMet ??= []).push(key);
  return { key, cause, form };
}

/** Kyogre and Groudon with their orb (`mon.primal`: a wild one needs none) take their old form by themselves. As `applyMega`. */
export function primalOnEntry(db, battle, sideName) {
  if (!megaOn(db)) return null;
  const mon = activeOf(battle, sideName);
  if (!(mon?.hp > 0) || mon.isEgg || mon.preTransform || mon.megaKey) return null;
  const key = findForm(db, mon, (form) => Boolean(form.orb) && (mon.primal === true || form.orb === mon.heldItem));
  return key ? applyMega(db, battle, sideName, key) : null;
}

/** `mon` just got the stats of its own species again (a level gained): the form's are worked out anew. */
export function refreshForm(db, mon) {
  const form = formOf(db, mon);
  if (!form || !mon.preMega) return;
  const now = mon.preTransform || mon;
  mon.preMega.stats = { ...now.stats };
  now.stats = { ...formStats(db, mon, form), hp: now.stats.hp };
}

/** Itself again: fainted, caught, or the battle is over. */
export function revertMon(mon) {
  if (!mon?.megaKey) return;
  const own = mon.preTransform || mon;
  if (mon.preMega) {
    own.stats = { ...mon.preMega.stats };
    own.ability = mon.preMega.ability;
    if (own === mon) {
      delete mon.originalMoveAbility;
      delete mon.suppressedAbility;
    }
  }
  delete mon.megaKey;
  delete mon.preMega;
}

/** Both teams. Safe to call again. */
export function revertForms(battle) {
  for (const side of [battle?.playerSide, battle?.enemySide]) for (const mon of side?.team || []) revertMon(mon);
}

/** Whether `slug` cannot leave the hands of `mon`: its own Mega Stone or orb, a drive of Genesect. */
export function keepsItem(db, mon, slug) {
  if (String(mon?.key) === GENESECT && db?.items?.[slug]?.numbers?.techno_blast_type) return true;
  if (!megaOn(db) || !slug || !mon) return false;
  return Boolean(findForm(db, mon, (form) => form.item === slug || form.orb === slug));
}

/**
 * The battle as it would be with the active Pokémon of `sideName` in form `key`, to weigh moves with.
 * Shares everything else with the real one, which stays as it is.
 */
export function viewMega(db, battle, sideName, key) {
  if (!megaOn(db) || !key) return battle;
  const name = sideName === 'player' ? 'playerSide' : 'enemySide';
  const side = { ...battle[name], team: [...battle[name].team], volatile: { ...battle[name].volatile } };
  const mon = { ...side.team[side.activeIdx] };
  side.team[side.activeIdx] = mon;
  wear(db, mon, side.volatile, key);
  return { ...battle, [name]: side };
}
