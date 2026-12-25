/**
 * Honey trees (Platinum): slather honey on one of 21 trees, wait six hours (or 12 battle / study turns),
 * and a wild Pokémon shakes it for a day. Pure ES module, no DOM; chance and time come in as `rng` / `now`.
 */
import { regionOf } from './region.mjs';
import { shinyRolls } from './charms.mjs';
import { createMon, giveWildItem } from './pokemon.mjs';

export const HONEY_PRICE = 100;
export const HONEY_TURNS = 12;
export const HONEY_WAIT_MS = 6 * 3600 * 1000;
export const HONEY_SHAKE_MS = 24 * 3600 * 1000;
export const HONEY_MIN_LV = 5;
export const HONEY_MAX_LV = 15;
export const MUNCHLAX_KEY = '446';
export const MUNCHLAX_TREES = 4;
export const MUNCHLAX_RATE = 0.01;
const MISS_RATE = 0.1;
const RARE_RATE = 0.2;

/** `[species key, weight]`: Wurmple, Burmy, Combee, Cherubi, Aipom, Heracross. */
export const HONEY_COMMON = Object.freeze([['265', 30], ['412', 20], ['415', 20], ['420', 20], ['190', 7], ['214', 3]]);
export const HONEY_RARE = Object.freeze([['415', 20], ['412', 15], ['420', 15], ['190', 25], ['214', 25]]);

const STATUSES = ['empty', 'coated', 'shaking', 'expired'];
const isObject = (v) => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
const num = (v) => Math.max(0, Math.floor(Number(v) || 0));

function normalizeTree(raw) {
  const r = isObject(raw) ? raw : {};
  let status = STATUSES.includes(r.status) ? r.status : 'empty';
  const pendingSpecies = r.pendingSpecies != null ? String(r.pendingSpecies) : null;
  if (status === 'shaking' && !pendingSpecies) status = 'empty';
  return {
    status,
    appliedAt: num(r.appliedAt),
    shakingAt: num(r.shakingAt),
    turnsLeft: Math.min(HONEY_TURNS, num(r.turnsLeft)),
    pendingSpecies: status === 'shaking' ? pendingSpecies : null,
    pendingLevel: status === 'shaking' ? Math.min(HONEY_MAX_LV, Math.max(HONEY_MIN_LV, num(r.pendingLevel))) : 0,
    lastShaking: r.lastShaking === true,
    /** `expired` because nothing came at all (not because the visitor left). */
    missed: r.missed === true,
  };
}

export function normalizeHoney(raw) {
  const r = isObject(raw) ? raw : {};
  const trees = {};
  for (const [id, tree] of Object.entries(isObject(r.trees) ? r.trees : {})) trees[id] = normalizeTree(tree);
  const ids = Array.isArray(r.munchlaxTreeIds) ? r.munchlaxTreeIds.filter((id) => typeof id === 'string') : [];
  return { munchlaxTreeIds: [...new Set(ids)].slice(0, MUNCHLAX_TREES), trees };
}

export const honeyTrees = (db) => db?.world?.honeyTrees || [];

function honeyOf(rs) {
  if (!isObject(rs.honeyTrees) || !isObject(rs.honeyTrees.trees)) rs.honeyTrees = normalizeHoney(rs.honeyTrees);
  return rs.honeyTrees;
}

/** Saved state of a tree (a tree never touched reads as empty, without being written). */
export const honeyTreeState = (rs, id) => rs?.honeyTrees?.trees?.[id] || normalizeTree();

function pick(list, rng) {
  let roll = rng() * list.reduce((sum, [, w]) => sum + w, 0);
  return (list.find(([, w]) => (roll -= w) < 0) || list[list.length - 1])[0];
}

/** The save's own four Munchlax trees, drawn the first time they matter. */
export function ensureMunchlaxTrees(db, rs, rng = Math.random) {
  const honey = honeyOf(rs);
  const all = honeyTrees(db).map((t) => t.id);
  const kept = honey.munchlaxTreeIds.filter((id) => all.includes(id));
  const left = all.filter((id) => !kept.includes(id));
  while (kept.length < MUNCHLAX_TREES && left.length) {
    kept.push(left.splice(Math.min(left.length - 1, Math.floor(rng() * left.length)), 1)[0]);
  }
  honey.munchlaxTreeIds = kept;
  return kept;
}

/** Species that comes to a tree, or null when nothing does. */
export function rollHoneySpecies({ munchlax = false, noMiss = false } = {}, rng = Math.random) {
  if (munchlax && rng() < MUNCHLAX_RATE) return MUNCHLAX_KEY;
  const roll = noMiss ? MISS_RATE + rng() * (1 - MISS_RATE) : rng();
  if (roll < MISS_RATE) return null;
  return pick(roll < MISS_RATE + RARE_RATE ? HONEY_RARE : HONEY_COMMON, rng);
}

function shake(db, rs, id, tree, at, rng, noMiss = false) {
  const munchlax = ensureMunchlaxTrees(db, rs, rng).includes(id);
  const key = rollHoneySpecies({ munchlax, noMiss: noMiss || tree.lastShaking }, rng);
  Object.assign(tree, { turnsLeft: 0, shakingAt: at, lastShaking: false, missed: !key, pendingSpecies: key, status: key ? 'shaking' : 'expired' });
  tree.pendingLevel = key ? HONEY_MIN_LV + Math.min(HONEY_MAX_LV - HONEY_MIN_LV, Math.floor(rng() * (HONEY_MAX_LV - HONEY_MIN_LV + 1))) : 0;
}

/** Moves every tree to its state at `now`. True when a tree changed (the save should be written). */
export function refreshHoney(db, rs, { now = Date.now(), rng = Math.random } = {}) {
  let changed = false;
  for (const [id, tree] of Object.entries(honeyOf(rs).trees)) {
    if (tree.status === 'coated') {
      // A clock set back must not leave the honey waiting for days.
      if (tree.appliedAt > now) { tree.appliedAt = now; changed = true; }
      const ripeAt = tree.appliedAt + HONEY_WAIT_MS;
      if (now >= ripeAt || tree.turnsLeft <= 0) {
        shake(db, rs, id, tree, Math.min(now, ripeAt), rng);
        changed = true;
      }
    }
    if (tree.status === 'shaking') {
      if (tree.shakingAt > now) { tree.shakingAt = now; changed = true; }
      if (now - tree.shakingAt > HONEY_SHAKE_MS) {
        Object.assign(tree, { status: 'expired', pendingSpecies: null, pendingLevel: 0, missed: false });
        changed = true;
      }
    }
  }
  return changed;
}

/** `n` battle / study turns went by. True when a tree changed. */
export function tickHoneyTurns(db, rs, n = 1, opts = {}) {
  const turns = num(n);
  let changed = false;
  if (turns > 0) {
    for (const tree of Object.values(honeyOf(rs).trees)) {
      if (tree.status !== 'coated') continue;
      tree.turnsLeft = Math.max(0, tree.turnsLeft - turns);
      changed = true;
    }
  }
  return refreshHoney(db, rs, opts) || changed;
}

export function applyHoney(db, rs, id, { now = Date.now(), rng = Math.random } = {}) {
  if (!honeyTrees(db).some((t) => t.id === id)) return { ok: false, reason: '그런 나무는 없어요.' };
  refreshHoney(db, rs, { now, rng });
  const before = honeyTreeState(rs, id);
  if (before.status === 'coated') return { ok: false, reason: '이미 꿀을 발라 둔 나무예요.' };
  if (before.status === 'shaking') return { ok: false, reason: '나무가 흔들리고 있어요!' };
  if (!(rs.bag?.honey > 0)) return { ok: false, reason: '달콤한꿀이 없어요. 꽃향기의 꽃밭에서 살 수 있어요.' };
  rs.bag.honey -= 1;
  if (rs.bag.honey <= 0) delete rs.bag.honey;
  ensureMunchlaxTrees(db, rs, rng);
  honeyOf(rs).trees[id] = { ...normalizeTree(), status: 'coated', appliedAt: now, turnsLeft: HONEY_TURNS, lastShaking: before.lastShaking };
  return { ok: true };
}

/** Developer mode: the tree shakes at once, whatever its state. */
export function forceHoneyShake(db, rs, id, { now = Date.now(), rng = Math.random } = {}) {
  if (!honeyTrees(db).some((t) => t.id === id)) return false;
  const tree = { ...honeyTreeState(rs, id) };
  honeyOf(rs).trees[id] = tree;
  shake(db, rs, id, tree, now, rng, true);
  return true;
}

/** The waiting Pokémon steps out: the tree is empty from this moment, whatever happens in the battle. */
export function takeHoneyMon(db, rs, id, { now = Date.now(), rng = Math.random } = {}) {
  refreshHoney(db, rs, { now, rng });
  const def = honeyTrees(db).find((t) => t.id === id);
  const tree = honeyTreeState(rs, id);
  if (!def || tree.status !== 'shaking') return null;
  const mon = createMon(db, tree.pendingSpecies, tree.pendingLevel, {
    originRegion: regionOf(db).id, metLocation: def.nameKo, metLevel: tree.pendingLevel, shinyRolls: shinyRolls(rs),
  });
  giveWildItem(db, mon, rs);
  honeyOf(rs).trees[id] = { ...normalizeTree(), lastShaking: true };
  return mon;
}

/** `{ ms, turns }` until a coated tree shakes. */
export function honeyTimeLeft(tree, now = Date.now()) {
  return { ms: Math.min(HONEY_WAIT_MS, Math.max(0, tree.appliedAt + HONEY_WAIT_MS - now)), turns: tree.turnsLeft };
}
