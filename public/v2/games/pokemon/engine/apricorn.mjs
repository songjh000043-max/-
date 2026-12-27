/**
 * Apricorns: the trees by the road (`world.apricornTrees`), the Apricorn Box, Kurt's workshop and the Aprijuice shaker.
 * A tree gives one apricorn and is ripe again on the next day or after 12 turns, whichever comes first; Kurt hands the balls over
 * on the spot. Everything is kept in `rs.apricorn`. Pure ES module, no DOM; time comes in as `now`.
 */
import { withJosa } from './josa.mjs';
import { configOf, hasHM, regionOf } from './region.mjs';
import { flyHubStage, getStage } from './story.mjs';
import { safariDateStamp } from './safari.mjs';

/** In the order of the box: `ball` is what Kurt makes of it, `strong` / `weak` the flavours of the juice (2 points / 1 point). */
export const APRICORNS = Object.freeze([
  { color: 'red', item: 'red-apricorn', ball: 'level-ball', strong: ['spicy'], weak: ['sour'] },
  { color: 'yellow', item: 'yellow-apricorn', ball: 'moon-ball', strong: ['sour'], weak: ['dry'] },
  { color: 'blue', item: 'blue-apricorn', ball: 'lure-ball', strong: ['dry'], weak: ['bitter'] },
  { color: 'green', item: 'green-apricorn', ball: 'friend-ball', strong: ['bitter'], weak: ['sweet'] },
  { color: 'pink', item: 'pink-apricorn', ball: 'love-ball', strong: ['sweet'], weak: ['spicy'] },
  { color: 'white', item: 'white-apricorn', ball: 'fast-ball', strong: ['spicy', 'sour', 'dry', 'bitter', 'sweet'], weak: [] },
  { color: 'black', item: 'black-apricorn', ball: 'heavy-ball', strong: [], weak: ['spicy', 'sour', 'dry', 'bitter', 'sweet'] },
].map((a) => Object.freeze(a)));
export const COLORS = Object.freeze(APRICORNS.map((a) => a.color));
export const apricornOf = (color) => APRICORNS.find((a) => a.color === color) || null;

export const BOX_ITEM = 'apricorn-box';
export const BOX_MAX = 99;
export const BAG_MAX = 999;
export const REGROW_TURNS = 12;
export const JUICE_TURNS = 4;
export const JUICE_MAX = 5;
export const JUICE_SERVINGS = 3;

const isObject = (v) => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
const whole = (v, max) => Math.max(0, Math.min(max, Math.floor(Number(v) || 0)));
const STAMP = /^\d{4}-\d{2}-\d{2}$/;

/* ------------------------------------------------------------------ */
/* The save                                                            */
/* ------------------------------------------------------------------ */

function normalizeBlender(raw) {
  if (!isObject(raw)) return null;
  const colors = (Array.isArray(raw.colors) ? raw.colors : []).filter((c) => COLORS.includes(c)).slice(0, JUICE_MAX);
  return {
    colors,
    /** Turns until the juice is done, turns shaken since then (each four make it smoother), servings left of a finished one. */
    turnsLeft: colors.length ? whole(raw.turnsLeft, JUICE_TURNS) : 0,
    extraTurns: colors.length ? whole(raw.extraTurns, 9999) : 0,
    servings: colors.length ? whole(raw.servings, JUICE_SERVINGS) : 0,
  };
}

/** Always a new, detached object; safe with missing or broken values. */
export function normalizeApricorn(raw) {
  const r = isObject(raw) ? raw : {};
  const trees = {};
  for (const [id, t] of Object.entries(isObject(r.trees) ? r.trees : {})) {
    if (/^\w+:[a-z]+$/.test(id) && STAMP.test(t?.stamp)) trees[id] = { stamp: t.stamp, turns: whole(t.turns, REGROW_TURNS) };
  }
  return {
    /** Trees picked bare: `{ [treeId]: { stamp: the day it was, turns: how many are left } }`. A tree not listed is ripe. */
    trees,
    box: Object.fromEntries(COLORS.map((c) => [c, whole(r.box?.[c], BOX_MAX)])),
    /** Balls Kurt has made so far. */
    made: whole(r.made, 999999),
    /** The shaker, once the player owns one. */
    blender: normalizeBlender(r.blender),
  };
}

const stateOf = (rs) => {
  rs.apricorn = normalizeApricorn(rs.apricorn);
  return rs.apricorn;
};
/** The same to read only: nothing is written into the save. */
export const apricornState = (rs) => normalizeApricorn(rs?.apricorn);

/* ------------------------------------------------------------------ */
/* What is open                                                        */
/* ------------------------------------------------------------------ */

const cleared = (rs, stageId) => Boolean(rs?.completedStages?.includes(stageId));
/** Stages of `config.gates` this module waits for, as long as the region's file does not name them. */
const GATES = Object.freeze({ kurt: 'jh03_slowpoke_well' });

export const hasBox = (rs) => rs?.devMode === true || rs?.bag?.[BOX_ITEM] > 0;
/** Kurt works for the player once the well is free again. */
export const kurtOpen = (db, rs) => rs?.devMode === true || cleared(rs, configOf(db).gates?.kurt || GATES.kurt);

/* ------------------------------------------------------------------ */
/* Trees                                                               */
/* ------------------------------------------------------------------ */

const shortColor = (slug) => String(slug || '').replace(/-apricorn$/, '');

/** Every tree of the region: `[{ id, color, placeKo, at, hm }]`, `at` = the town or stage it stands in. */
export const apricornTrees = (db) => Object.entries(db?.world?.apricornTrees || {})
  .flatMap(([at, list]) => list.map((t) => ({ id: t.id, color: shortColor(t.color), placeKo: t.placeKo, at, hm: t.hm || [] })));

/** Is the tree bare? Ripe again on another day or after the turns. A clock set back counts from today: that day goes into the save too. */
function bare(rs, id, today) {
  const tree = apricornState(rs).trees[id];
  if (!tree || tree.turns <= 0) return false;
  if (tree.stamp > today) rs.apricorn.trees[id].stamp = today;
  return tree.stamp >= today;
}

/** `{ ripe, turns, lockKo }`: `turns` until it is ripe, `lockKo` = why the player cannot get there. */
export function treeState(db, rs, tree, now = Date.now()) {
  const saved = apricornState(rs).trees[tree.id];
  const off = !bare(rs, tree.id, safariDateStamp(now));
  const need = rs?.devMode === true ? null : tree.hm.find((id) => !hasHM(rs, id, db));
  const hmKo = need && db?.rules?.hms?.find((h) => h.id === need)?.nameKo;
  return { ripe: off, turns: off ? 0 : saved.turns, lockKo: need ? `${withJosa(hmKo || '비전기술', '으로', '로')} 갈 수 있어요` : '' };
}

/** The trees at the place on screen: of `town`, or of every stage of the same road. */
export function treesHere(db, world, rs, town = null) {
  const all = apricornTrees(db);
  if (!all.length) return [];
  const stage = rs.currentFlyId ? flyHubStage(db, world, rs) : getStage(db, rs.stageId);
  return all.filter((t) => t.at === town?.id || t.at === stage?.id || (stage?.locationKo && getStage(db, t.at)?.locationKo === stage.locationKo));
}

/** Why nothing can be picked: '' = go ahead. */
export function pickBlock(db, rs, tree, now = Date.now()) {
  if (!tree) return '규토리 나무가 없어요.';
  if (!hasBox(rs)) return '규토리케이스가 있어야 담을 수 있어요.';
  const state = treeState(db, rs, tree, now);
  if (state.lockKo) return state.lockKo;
  if (!state.ripe) return `아직 열매가 없어요. 내일 또는 ${state.turns}턴 뒤에 다시 열려요.`;
  return apricornState(rs).box[tree.color] >= BOX_MAX ? `${withJosa(nameOfColor(db, tree.color), '은', '는')} 더 담을 수 없어요 (${BOX_MAX}개)` : '';
}

const nameOfColor = (db, color) => db?.items?.[apricornOf(color)?.item]?.nameKo || '규토리';

/** One apricorn into the box; the tree is bare from then on. A full box leaves it as it is. `{ ok, reason?, color }`. */
export function pickApricorn(db, rs, treeId, { now = Date.now() } = {}) {
  const tree = apricornTrees(db).find((t) => t.id === treeId);
  const reason = pickBlock(db, rs, tree, now);
  if (reason) return { ok: false, reason };
  const s = stateOf(rs);
  s.box[tree.color] += 1;
  s.trees[tree.id] = { stamp: safariDateStamp(now), turns: REGROW_TURNS };
  return { ok: true, color: tree.color };
}

/** Apricorns from elsewhere (prizes, a shop). Returns how many went into the box. */
export function addApricorns(rs, color, n = 1) {
  if (!COLORS.includes(color)) return 0;
  const s = stateOf(rs);
  const added = Math.min(whole(n, BOX_MAX), BOX_MAX - s.box[color]);
  s.box[color] += added;
  return added;
}

/** `n` battle / study turns went by: trees ripen and the shaker is shaken. `{ changed, juice }`, `juice` = it was finished now. */
export function tickApricorn(rs, n = 1) {
  const turns = whole(n, 9999);
  if (!turns || !isObject(rs?.apricorn)) return { changed: false, juice: false };
  const s = stateOf(rs);
  let changed = false;
  for (const [id, tree] of Object.entries(s.trees)) {
    tree.turns -= turns;
    if (tree.turns <= 0) delete s.trees[id];
    changed = true;
  }
  const b = s.blender;
  if (!b?.colors.length) return { changed, juice: false };
  const left = b.turnsLeft;
  if (left > 0) {
    b.turnsLeft = Math.max(0, left - turns);
    if (b.turnsLeft === 0) Object.assign(b, { servings: JUICE_SERVINGS, extraTurns: turns - left });
  } else b.extraTurns += turns;
  return { changed: true, juice: left > 0 && b.turnsLeft === 0 };
}

/* ------------------------------------------------------------------ */
/* Kurt                                                                */
/* ------------------------------------------------------------------ */

/** Why Kurt cannot make them: '' = he can. */
export function craftBlock(rs, color, qty, db = null) {
  const kind = apricornOf(color);
  const n = Math.floor(Number(qty) || 0);
  if (!kind || n < 1) return '규토리를 골라 주세요.';
  if (!kurtOpen(db, rs)) return '강집은 지금 볼을 만들 겨를이 없어요.';
  if (apricornState(rs).box[color] < n) return `${withJosa(nameOfColor(db, color), '이', '가')} 모자라요.`;
  return (rs.bag?.[kind.ball] || 0) + n > BAG_MAX && rs.devMode !== true ? `${withJosa(db?.items?.[kind.ball]?.nameKo || '볼', '은', '는')} ${BAG_MAX}개까지만 가질 수 있어요.` : '';
}

/** `qty` apricorns become as many balls, at once and for no money. Points are the caller's: `craftBlock`, pay, then this. */
export function craftBalls(rs, color, qty, db = null) {
  const reason = craftBlock(rs, color, qty, db);
  if (reason) return { ok: false, reason };
  const n = Math.floor(Number(qty));
  const { ball } = apricornOf(color);
  const s = stateOf(rs);
  s.box[color] -= n;
  s.made = Math.min(999999, s.made + n);
  rs.bag = { ...rs.bag, [ball]: Math.min(BAG_MAX, (rs.bag?.[ball] || 0) + n) };
  return { ok: true, ball, qty: n };
}

/* ------------------------------------------------------------------ */
/* Aprijuice                                                           */
/* ------------------------------------------------------------------ */

/** The five flavours, each with the performance it raises, in the order of `mon.aprijuice`. */
export const FLAVORS = Object.freeze([
  { id: 'sweet', statKo: '스피드' }, { id: 'spicy', statKo: '파워' }, { id: 'dry', statKo: '테크닉' }, { id: 'sour', statKo: '스태미나' }, { id: 'bitter', statKo: '점프' },
]);
export const PLAIN_JUICE = '무미드링크';

/** The drinks of the shop: `effect` as `mon.aprijuice` (speed, power, technique, stamina, jump). */
export const DRINKS = Object.freeze([
  { id: 'speed', nameKo: '스피드드링크', makerKo: '대희', price: 100, effect: [1, 1, 0, 0, 0] },
  { id: 'power', nameKo: '파워드링크', makerKo: '태국', price: 100, effect: [0, 1, 0, 1, 0] },
  { id: 'technique', nameKo: '테크닉드링크', makerKo: '길모어', price: 150, effect: [0, 0, 2, 0, 0] },
  { id: 'stamina', nameKo: '스태미나드링크', makerKo: '리사', price: 100, effect: [0, 0, 1, 1, 0] },
  { id: 'jump', nameKo: '점프드링크', makerKo: '희아', price: 100, effect: [1, 0, 0, 0, 1] },
]);

/** Points of the five flavours, in the order of `FLAVORS`. */
export const juiceFlavors = (colors) => FLAVORS.map(({ id }) => colors.reduce((sum, c) => {
  const kind = apricornOf(c);
  return sum + (kind?.strong.includes(id) ? 2 : kind?.weak.includes(id) ? 1 : 0);
}, 0));

/** Smoothness: how many colours are in it, and one more for every four turns it was carried on after it was done. */
export const juiceSmooth = (colors, extraTurns = 0) => new Set(colors).size + Math.floor(extraTurns / JUICE_TURNS);

/** What drinking does to the five performances: `[−1 … +2] × 5`. */
export function juiceEffect(colors, extraTurns = 0) {
  const points = juiceFlavors(colors);
  const most = Math.max(...points);
  const least = Math.min(...points);
  if (most === least) return points.map(() => (most >= 5 ? 1 : 0));
  const smooth = juiceSmooth(colors, extraTurns) >= 3;
  return points.map((p) => {
    if (p === most) return most >= 6 ? 2 : most >= 2 ? 1 : 0;
    const up = p >= 4 ? 1 : 0;
    return p === least && !smooth ? -1 : up;
  });
}

/** Its name: after the performance it raises most; several alike, or none, make it plain. */
export function juiceNameKo(effect) {
  const most = Math.max(...effect);
  const top = effect.filter((v) => v === most).length === 1 ? effect.indexOf(most) : -1;
  return most > 0 && top >= 0 ? `${FLAVORS[top].statKo}드링크` : PLAIN_JUICE;
}

/** The shaker, handed over once (the juice stand). False = the player has it already. */
export function giveBlender(rs) {
  const s = stateOf(rs);
  if (s.blender) return false;
  s.blender = normalizeBlender({});
  return true;
}
export const hasBlender = (rs) => Boolean(apricornState(rs).blender);

/** `{ colors, state: 'empty' | 'shaking' | 'ready', turnsLeft, servings, effect, nameKo, smooth, room }`, null without a shaker. */
export function juiceState(rs) {
  const b = apricornState(rs).blender;
  if (!b) return null;
  const effect = juiceEffect(b.colors, b.extraTurns);
  return {
    colors: b.colors,
    state: !b.colors.length ? 'empty' : b.turnsLeft > 0 ? 'shaking' : 'ready',
    turnsLeft: b.turnsLeft,
    servings: b.servings,
    effect,
    nameKo: juiceNameKo(effect),
    smooth: juiceSmooth(b.colors, b.extraTurns),
    room: JUICE_MAX - b.colors.length,
  };
}

/** One apricorn into the shaker. More into a finished juice makes it start over, without the smoothness it gained. */
export function addToBlender(db, rs, color) {
  const s = stateOf(rs);
  const b = s.blender;
  if (!b) return { ok: false, reason: '규셰이커가 없어요.' };
  if (b.colors.length >= JUICE_MAX) return { ok: false, reason: '규토리는 더 이상 들어갈 수 없어요.' };
  if (!(s.box[color] > 0)) return { ok: false, reason: `${withJosa(nameOfColor(db, color), '이', '가')} 없어요.` };
  s.box[color] -= 1;
  b.colors.push(color);
  Object.assign(b, { turnsLeft: JUICE_TURNS, extraTurns: 0, servings: 0 });
  return { ok: true };
}

export function emptyBlender(rs) {
  const s = stateOf(rs);
  if (!s.blender?.colors.length) return false;
  s.blender = normalizeBlender({});
  return true;
}

const drinkBlock = (mon) => (!mon ? '포켓몬이 없어요.' : mon.isEgg ? '알은 마실 수 없어요.' : '');

/** Gives a Pokémon a serving out of the shaker: `mon.aprijuice` takes the place of an earlier one. `{ ok, reason?, effect, nameKo }`. */
export function drinkJuice(rs, mon) {
  const now = juiceState(rs);
  const reason = drinkBlock(mon) || (now?.state !== 'ready' || !now.servings ? '먹일 규드링크가 없어요.' : '');
  if (reason) return { ok: false, reason };
  mon.aprijuice = [...now.effect];
  const s = stateOf(rs);
  s.blender.servings -= 1;
  if (!s.blender.servings) s.blender = normalizeBlender({});
  return { ok: true, effect: now.effect, nameKo: now.nameKo };
}

/** Buys a drink of the shop and gives it to a Pokémon. */
export function buyDrink(rs, mon, drinkId) {
  const drink = DRINKS.find((d) => d.id === drinkId);
  const reason = drinkBlock(mon) || (!drink ? '그런 드링크는 없어요.' : rs.devMode !== true && (rs.money || 0) < drink.price ? '돈이 모자라요.' : '');
  if (reason) return { ok: false, reason };
  if (rs.devMode !== true) rs.money -= drink.price;
  mon.aprijuice = [...drink.effect];
  return { ok: true, effect: drink.effect, nameKo: drink.nameKo };
}

/** `스피드 +1 · 파워 −1`, '' when nothing changes. */
export const effectKo = (effect) => (Array.isArray(effect) ? effect : []).map((v, i) => (v ? `${FLAVORS[i].statKo} ${v > 0 ? '+' : '−'}${Math.abs(v)}` : '')).filter(Boolean).join(' · ');

/** `성도지방 24그루` */
export const treesKo = (db) => `${regionOf(db).nameKo} ${apricornTrees(db).length}그루`;
