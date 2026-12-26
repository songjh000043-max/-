/**
 * Poffins (Platinum): cooking one Berry in the pot, the Poffin Case and what eating one does. Pure, no DOM.
 * The numbers and the order of the sums are the original's (`src/poffin.c`, `applications/poffin_cooking`, `poffin_case`).
 *
 * A Poffin is `{ type, f: [spicy, dry, sweet, bitter, sour], smooth }`; the case is `rs.poffins`. Only two of the values it
 * raises matter here and are kept on the Pokémon: `sheen` (255 = it eats no more) and `beauty` (Feebas evolves by it).
 */

import { gainFriendship } from './pokemon.mjs';

export const POFFIN_CASE = 'poffin-case';
export const CASE_MAX = 100;
export const POFFIN_PRICE = 6400;
export const STAT_MAX = 255;
export const FEEBAS = '349';
export const FLAVORS = Object.freeze(['spicy', 'dry', 'sweet', 'bitter', 'sour']);
export const FLAVOR_KO = Object.freeze(['매운맛', '떫은맛', '단맛', '쓴맛', '신맛']);
export const TYPE = Object.freeze({ RICH: 25, OVERRIPE: 26, FOUL: 27, MILD: 28 });

/** By type: `strongest flavour * 5 + second flavour`, then the four special ones. */
export const POFFIN_KO = Object.freeze([
  '매운 포핀', '맵고 떫은 포핀', '매콤달콤 포핀', '맵고 쓴 포핀', '매콤새콤 포핀',
  '떫고 매운 포핀', '떫은 포핀', '떫고 단 포핀', '떫고 쓴 포핀', '떫고 신 포핀',
  '달콤매콤 포핀', '달고 떫은 포핀', '달콤한 포핀', '달고 쓴 포핀', '달콤새콤 포핀',
  '쓰고 매운 포핀', '쓰고 떫은 포핀', '쓰고 단 포핀', '쓴 포핀', '쓰고 신 포핀',
  '새콤매콤 포핀', '시고 떫은 포핀', '새콤달콤 포핀', '시고 쓴 포핀', '신 포핀',
  '진한 맛 포핀', '느끼한 포핀', '맛없는 포핀', '순한 맛 포핀',
]);

const isObject = (v) => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
const byte = (v) => Math.max(0, Math.min(255, Math.floor(Number(v)) || 0));

/* ------------------------------------------------------------------ */
/* One Poffin                                                          */
/* ------------------------------------------------------------------ */

function foul(smooth, rng) {
  const f = [0, 0, 0, 0, 0];
  for (let n = 0; n < 3;) {
    const i = Math.min(4, Math.floor(rng() * 5));
    if (!f[i]) { f[i] = 2; n += 1; }
  }
  return { type: TYPE.FOUL, f, smooth };
}

/** `Poffin_MakePoffin`: the name comes from which flavours are left; 50 or more of one makes it mild. */
export function makePoffin(flavors, smooth, { isFoul = false, rng = Math.random } = {}) {
  const has = [0, 1, 2, 3, 4].filter((i) => flavors[i] > 0);
  if (isFoul || !has.length) return foul(smooth, rng);
  let type;
  if (has.length === 1) type = has[0] * 6;
  else if (has.length === 2) type = flavors[has[0]] >= flavors[has[1]] ? has[0] * 5 + has[1] : has[1] * 5 + has[0];
  else type = has.length === 3 ? TYPE.RICH : TYPE.OVERRIPE;
  if (flavors.some((v) => v >= 50)) type = TYPE.MILD;
  return { type, f: flavors.map(byte), smooth };
}

export const poffinNameKo = (p) => POFFIN_KO[p.type];

/** `Poffin_CalcLevel`: its main flavour, or the strongest one of a special Poffin. */
export const poffinLevel = (p) => Math.min(99, p.type < 25 ? p.f[Math.floor(p.type / 5)] : Math.max(...p.f));

/** Frames (30 a second) the original gives a pot: the plain result. A faster cook makes a stronger Poffin. */
export const FULL_TIME = 1800;

const half = (n, d) => Math.trunc((Math.abs(n % d) >= d / 2 && n > 0 ? n + d : n) / d);

/** What one cook makes of one Berry: `time` in frames, how often it burned and spilled over. */
export function cookPoffin(berry, { time = FULL_TIME, burned = 0, spilled = 0, rng = Math.random } = {}) {
  const taste = FLAVORS.map((k) => Number(berry?.numbers?.flavors?.[k]) || 0);
  // Every flavour is weakened by the next one round the ring, and all of them by how many fell below zero.
  const left = taste.map((v, i) => v - taste[(i + 1) % 5]);
  const below = left.filter((v) => v < 0).length;
  const speed = half(Math.trunc((FULL_TIME * 1000) / Math.max(1, time)), 10);
  const flavors = left.map((v) => Math.max(0, half((v - below) * speed, 100) - burned - spilled));
  const smooth = Math.max(15, (Number(berry?.numbers?.smoothness) || 0) - 1);
  return makePoffin(flavors, smooth, { isFoul: below >= 4, rng });
}

/* ------------------------------------------------------------------ */
/* The pot                                                             */
/* ------------------------------------------------------------------ */

// Two halves of the original (20 seconds, 16 turns a step), so one Poffin takes 10–30 seconds; `time` counts double for it.
export const POT_FPS = 30;
export const STEP_FRAMES = 300;
export const STEP_TURNS = 8;
const TIME_SCALE = 2;
const SPEED_MAX = 3640;
const SLOW = 910;
const BURN_FRAMES = 90;
const SPILL_FRAMES = 30;
const PUSH = [8, 7, 7];
const DRAG = [64, 72, 80];
const TURN_FRAMES = [150, 120, 90];
const RADIUS = 68;
const ARC = Math.trunc(2 * RADIUS * 3.14);
const HAND = 1.25; // a mouse or a finger on glass turns less easily than the stylus did

export function createPot({ rng = Math.random } = {}) {
  const pot = { step: 0, frame: 0, turns: 0, angle: 0, speed: 0, dir: 0, lean: 2, wait: -1, slow: 0, fast: 0, warned: false, burned: 0, spilled: 0, time: 0, done: false };
  turnArrow(pot, rng);
  return pot;
}

const against = (pot) => (pot.speed < 0 && pot.dir === 0) || (pot.speed > 0 && pot.dir === 1);

/** The arrow (`dir` 0 = clockwise) changes after a while, but never while the pot still turns the other way. */
function turnArrow(pot, rng) {
  if (against(pot)) return;
  if (pot.wait < 0) {
    const roll = Math.floor(rng() * 0x7fffffff);
    const dir = roll % 5 <= pot.lean ? 1 : 0;
    if (dir === pot.dir) pot.lean = dir ? Math.max(0, pot.lean - 1) : Math.min(4, pot.lean + 1);
    else Object.assign(pot, { dir, lean: 2 });
    pot.wait = TURN_FRAMES[pot.step] + (roll % 60);
  }
  pot.wait -= 1;
}

export const tooSlow = (pot) => Math.abs(pot.speed) <= SLOW;
export const tooFast = (pot) => pot.step < 2 && Math.abs(pot.speed) >= SPEED_MAX;

/**
 * One frame. `turn` = how far the hand went round since the last one, in whole turns (clockwise is positive).
 * Returns what happened: '' | 'warn' (about to burn) | 'burn' | 'spill' | 'step' | 'done'.
 */
export function stirPot(pot, turn = 0, rng = Math.random) {
  if (pot.done) return 'done';
  let event = '';
  if (pot.frame >= STEP_FRAMES || pot.turns >= STEP_TURNS) {
    Object.assign(pot, { step: pot.step + 1, frame: 0, turns: 0 });
    if (pot.step >= 3) {
      pot.done = true;
      return 'done';
    }
    event = 'step';
  }
  pot.frame += 1;

  const push = Math.trunc((turn * ARC * HAND * 160 * PUSH[pot.step]) / 204);
  pot.speed += push;
  pot.speed = Math.sign(pot.speed) * Math.min(SPEED_MAX, Math.max(0, Math.abs(pot.speed) - DRAG[pot.step]));
  const before = pot.angle;
  const raw = before + Math.trunc((Math.trunc(pot.speed / 160) * 0xffff) / ARC);
  pot.angle = ((raw % 65536) + 65536) % 65536;
  if (pot.dir === 0 ? raw >= 65536 : raw < 0) pot.turns += 1;

  if (tooFast(pot)) {
    pot.fast += 1;
    pot.warned = false;
    if (pot.fast >= SPILL_FRAMES) {
      pot.fast = 0;
      pot.spilled += 1;
      event = 'spill';
    }
  } else if (tooSlow(pot)) {
    pot.slow += 1;
    if (pot.slow >= BURN_FRAMES) {
      pot.slow = 0;
      event = pot.warned ? 'burn' : 'warn';
      if (pot.warned) pot.burned += 1;
      pot.warned = true;
    }
  } else pot.warned = false;

  turnArrow(pot, rng);
  pot.time += TIME_SCALE;
  return event;
}

/* ------------------------------------------------------------------ */
/* The case                                                            */
/* ------------------------------------------------------------------ */

/** Always a new list; broken entries are left out. */
export function normalizePoffins(raw) {
  return (Array.isArray(raw) ? raw : [])
    .filter((p) => isObject(p) && Number.isInteger(p.type) && POFFIN_KO[p.type] && Array.isArray(p.f) && p.f.length === 5)
    .slice(0, CASE_MAX)
    .map((p) => ({ type: p.type, f: p.f.map(byte), smooth: byte(p.smooth) }));
}

const caseOf = (rs) => { if (!Array.isArray(rs.poffins)) rs.poffins = []; return rs.poffins; };
export const hasCase = (rs) => Number(rs?.bag?.[POFFIN_CASE]) > 0;
export const poffinCount = (rs) => (Array.isArray(rs?.poffins) ? rs.poffins.length : 0);
export const caseRoom = (rs) => (hasCase(rs) ? CASE_MAX - poffinCount(rs) : 0);
export const samePoffin = (a, b) => a.type === b.type && a.smooth === b.smooth && a.f.every((v, i) => v === b.f[i]);

/** The case as rows: Poffins that are alike share one, `{ poffin, count }`, in the order they came. */
export function caseRows(rs) {
  const rows = [];
  for (const poffin of rs?.poffins || []) {
    const row = rows.find((r) => samePoffin(r.poffin, poffin));
    if (row) row.count += 1;
    else rows.push({ poffin, count: 1 });
  }
  return rows;
}

export function addPoffin(rs, poffin) {
  if (caseRoom(rs) <= 0) return false;
  caseOf(rs).push({ type: poffin.type, f: [...poffin.f], smooth: poffin.smooth });
  return true;
}

export function dropPoffin(rs, poffin) {
  const i = caseOf(rs).findIndex((p) => samePoffin(p, poffin));
  if (i >= 0) rs.poffins.splice(i, 1);
  return i >= 0;
}

/** Why nothing can be cooked now, '' when it can. */
export function cookBlock(db, rs) {
  if (!hasCase(rs)) return 'case';
  if (caseRoom(rs) <= 0) return 'full';
  return berriesOf(db, rs).length ? '' : 'berry';
}

/** Berries to cook: the pocket also holds Apricorns, which have no flavour. */
export const berriesOf = (db, rs) => Object.values(db.items).filter((i) => i.pocket === 'berries' && i.numbers?.flavors && Number(rs?.bag?.[i.slug]) > 0).sort((a, b) => a.id - b.id);

/** Puts one Berry into the pot and the Poffin into the case. `run` = `{ time, burned, spilled }` of the pot. */
export function bake(db, rs, slug, run = {}, rng = Math.random) {
  if (cookBlock(db, rs) || !(Number(rs.bag[slug]) > 0) || db.items[slug]?.pocket !== 'berries') return { ok: false };
  const poffin = cookPoffin(db.items[slug], { ...run, rng });
  if (rs.bag[slug] > 1) rs.bag[slug] -= 1;
  else delete rs.bag[slug];
  addPoffin(rs, poffin);
  return { ok: true, poffin };
}

/** Veilstone Department Store B1F: every pair of flavours, 32 each and smoothness 20. */
export const STORE_POFFINS = Object.freeze([[0, 1], [0, 2], [0, 3], [0, 4], [1, 2], [1, 3], [1, 4], [2, 3], [2, 4], [3, 4]].map((pair) => {
  const poffin = makePoffin(FLAVORS.map((_, i) => (pair.includes(i) ? 32 : 0)), 20);
  return Object.freeze({ ...poffin, f: Object.freeze(poffin.f) });
}));

export function buyPoffin(rs, poffin, qty = 1) {
  const n = Math.floor(qty);
  if (!(n > 0)) return { ok: false, reason: '살 개수를 정해 주세요.' };
  if (!hasCase(rs)) return { ok: false, reason: '포핀을 담을 포핀케이스가 없어요.' };
  if (caseRoom(rs) < n) return { ok: false, reason: '포핀케이스에 자리가 모자라요.' };
  if (!(rs.money >= POFFIN_PRICE * n)) return { ok: false, reason: '돈이 모자라요.' };
  rs.money -= POFFIN_PRICE * n;
  for (let i = 0; i < n; i += 1) addPoffin(rs, poffin);
  return { ok: true };
}

/* ------------------------------------------------------------------ */
/* Eating                                                              */
/* ------------------------------------------------------------------ */

// A nature likes the flavour of the stat it raises and dislikes the one of the stat it lowers.
const STAT_FLAVOR = { atk: 0, spa: 1, spe: 2, spd: 3, def: 4 };

/** `[liked, disliked]` flavour of a Pokémon, null for a nature that favours nothing. A mint never changes its taste. */
export function tasteOf(db, mon) {
  const n = (db.rules?.natures || []).find((x) => x.slug === mon?.nature);
  return n?.boost && n.boost !== n.drop ? [STAT_FLAVOR[n.boost], STAT_FLAVOR[n.drop]] : null;
}

/** 'like' | 'dislike' | 'plain' */
export function preference(db, mon, poffin) {
  const taste = tasteOf(db, mon);
  const gap = taste ? poffin.f[taste[0]] - poffin.f[taste[1]] : 0;
  return gap > 0 ? 'like' : gap < 0 ? 'dislike' : 'plain';
}

export const isFull = (mon) => byte(mon?.sheen) >= STAT_MAX;

export function canEat(mon) {
  if (!mon || mon.isEgg) return { ok: false, label: '알이에요' };
  return isFull(mon) ? { ok: false, label: '더는 못 먹어요' } : { ok: true, label: '' };
}

/** Gives one Poffin of the case to a party member. Every one brings the two a little closer, liked or not. */
export function feed(db, rs, idx, poffin) {
  const mon = rs?.party?.[idx];
  if (!canEat(mon).ok || !dropPoffin(rs, poffin)) return { ok: false };
  const taste = tasteOf(db, mon);
  const single = (v, rate) => Math.trunc(Math.fround(v * Math.fround(rate)));
  const dry = poffin.f[1];
  const gain = taste?.[0] === 1 ? single(dry, 1.1) : taste?.[1] === 1 ? single(dry, 0.9) : dry;
  const beauty = byte(mon.beauty);
  const happy = mon.happiness ?? 70;
  mon.sheen = Math.min(STAT_MAX, byte(mon.sheen) + poffin.smooth);
  mon.beauty = Math.min(STAT_MAX, beauty + gain);
  gainFriendship(mon, 1);
  return { ok: true, mon, preference: preference(db, mon, poffin), closer: mon.happiness > happy, prettier: mon.beauty > beauty };
}

/** How far Feebas has come, 0–3; from 3 on it evolves when it grows a level (`minBeauty` in the Pokédex). */
export const beautyStep = (mon) => [50, 110, 170].filter((n) => byte(mon?.beauty) >= n).length;

/* ------------------------------------------------------------------ */
/* The Fan Club                                                        */
/* ------------------------------------------------------------------ */

/** How the first Pokémon feels, 0 (not at all) – 6 (adores): the seven steps of the club's Beauty. */
export const bondStep = (mon) => [1, 50, 100, 150, 200, 255].filter((n) => (mon?.happiness ?? 70) >= n).length;
