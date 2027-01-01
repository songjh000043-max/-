/**
 * The avenue the player runs: visitors look for a shop, every shop they are shown to grows, and the avenue rises with it. Pure, no DOM, no clock:
 * visitors come with battles, never with days.
 * Data: `db.facilities.avenue = { openAfter, slots, every, waiting, nameMax, defaultKo, swapRank, kinds, points, ranks, goods, shelf, raffles, people }`.
 *   every    battles to the next visitor; `waiting` of them stand in line at most
 *   ranks    `{ from, to, tiers, need, ko, raffle, chance }`: who comes (`tiers`, in a hundred), what the next rank takes, how often a guided visitor
 *            leaves a present (`chance`, in a hundred) and out of which `raffle`
 *   shelf    [kind][variant][level 0–9] = `{ ko, next, goods }`, `next` = points of its next level (0 = the highest)
 *   goods    what is sold, by index: an item, a draw, or something done for one Pokémon
 *   people   [name, class, sprite, kind of the shop they would open, 1 = a Gym Leader]
 * `rs.<region>.joinAvenue = { nameKo, rank, popularity, shops: [{ kind, variant, level, exp, who, drew }], visits, beats, waiting: [{ who, ask, tier, variant }] }`,
 * levels counted from 0. `visits` counts visitors that came; a draw, a hatching and a find are had once for each of them (`drew`).
 */
import { applyLevelUpStatsAndMoves, calcStats, evTotal, expForLevel, gainFriendship, statIvs, statNature } from './pokemon.mjs';
import { withJosa } from './josa.mjs';
import { bumpMedal } from './medals.mjs';
import { regionOf } from './region.mjs';
import { facilitiesOf, giveItem, heldOf } from './town_services.mjs';

const isObj = (v) => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
const int = (v) => Math.max(0, Math.floor(Number(v)) || 0);
const fail = (reason) => ({ ok: false, reason });
const MAX_RANK = 100;
const EV_ONE = 252;
const EV_ALL = 510;
/** Every step of `egg` takes a fifth off what is left. */
const EGG_SHARE = 0.2;
/** The line there is on the first day. */
const FIRST_LINE = 2;
/** Shops that serve once per visitor: the draw, the nursery and the finds. */
const ONCE = Object.freeze([0, 5, 6]);
const LEADER_TIER = 2;
const STAT_KO = Object.freeze({ hp: 'HP', atk: '공격', def: '방어', spa: '특수공격', spd: '특수방어', spe: '스피드' });

export const avenueData = (db) => facilitiesOf(db)?.avenue || null;

function validShop(data, shop) {
  return isObj(shop) && Number.isInteger(shop.kind) && Boolean(data.shelf[shop.kind]?.[shop.variant]?.[shop.level]) && Boolean(data.people[shop.who]);
}
const validVisitor = (data, v) => isObj(v) && Boolean(data.people[v.who]) && Number.isInteger(v.ask) && v.ask >= 0 && v.ask < data.kinds.length && Boolean(data.points.byTier[v.tier]);

/** The corner of the save. What is broken in it is gone, the rest stays. */
export function avenueOf(db, rs) {
  const { id } = regionOf(db);
  const data = avenueData(db);
  if (!isObj(rs[id])) rs[id] = {};
  if (!isObj(rs[id].joinAvenue)) rs[id].joinAvenue = {};
  const own = rs[id].joinAvenue;
  own.nameKo = typeof own.nameKo === 'string' ? own.nameKo : '';
  own.rank = Math.min(MAX_RANK, int(own.rank));
  for (const key of ['popularity', 'visits', 'beats']) own[key] = int(own[key]);
  own.shops = (Array.isArray(own.shops) ? own.shops : []).filter((s) => validShop(data, s)).slice(0, data.slots);
  own.waiting = (Array.isArray(own.waiting) ? own.waiting : []).filter((v) => validVisitor(data, v)).slice(0, data.waiting);
  return own;
}

export const isAvenueOpen = (db, rs) => rs?.devMode === true || Boolean(rs?.completedStages?.includes(avenueData(db)?.openAfter));
export const avenueName = (db, own) => own.nameKo || avenueData(db).defaultKo;
export const rankRow = (db, rank) => avenueData(db).ranks.find((r) => rank >= r.from && rank <= r.to) || avenueData(db).ranks.at(-1);

/** 1–`nameMax` letters, no line breaks. */
export function nameAvenue(db, rs, raw) {
  const own = avenueOf(db, rs);
  const name = String(raw ?? '').replace(/\s+/g, ' ').trim();
  if (!name) return fail('이름을 적어 주세요.');
  if ([...name].length > avenueData(db).nameMax) return fail(`이름은 ${avenueData(db).nameMax}글자까지 지을 수 있어요.`);
  own.nameKo = name;
  return { ok: true, nameKo: name };
}

/* ---------------- visitors ---------------- */

const pick = (list, rng) => list[Math.floor(rng() * list.length)];
/** `[[weight, value]…]`. */
function draw(rows, rng) {
  let roll = rng() * rows.reduce((sum, [n]) => sum + n, 0);
  for (const [n, value] of rows) {
    roll -= n;
    if (roll < 0) return value;
  }
  return rows.at(-1)[1];
}

/** Somebody who neither waits nor runs a shop joins the line. Leaders come once the avenue is known. */
function arrive(db, own, rng) {
  const data = avenueData(db);
  if (own.waiting.length >= data.waiting) return false;
  const busy = new Set([...own.waiting, ...own.shops].map((x) => x.who));
  const tier = draw(rankRow(db, own.rank).tiers.map((n, i) => [n, i]), rng);
  const free = data.people.map((_, i) => i).filter((i) => !busy.has(i));
  const leaders = free.filter((i) => data.people[i][4]);
  const others = free.filter((i) => !data.people[i][4]);
  const from = tier === LEADER_TIER && own.rank >= data.swapRank && leaders.length ? leaders : others.length ? others : leaders;
  if (!from.length) return false;
  own.waiting.push({ who: pick(from, rng), ask: Math.floor(rng() * data.kinds.length), tier, variant: Math.floor(rng() * 4) });
  own.visits += 1;
  return true;
}

/** The first visitors, as soon as the avenue is the player's. */
export function openAvenue(db, rs, rng = Math.random) {
  const own = avenueOf(db, rs);
  if (!isAvenueOpen(db, rs)) return own;
  own.rank = Math.max(1, own.rank);
  if (!own.visits) for (let i = 0; i < FIRST_LINE; i += 1) arrive(db, own, rng);
  return own;
}

/** `n` battles were fought to the end: returns how many visitors came. With a full line the count waits just before the next one. */
export function battlesPass(db, rs, n = 1, rng = Math.random) {
  if (!avenueData(db) || !isAvenueOpen(db, rs)) return 0;
  const own = openAvenue(db, rs, rng);
  const { every } = avenueData(db);
  own.beats += int(n);
  let came = 0;
  while (own.beats >= every) {
    if (!arrive(db, own, rng)) {
      own.beats = every - 1;
      break;
    }
    own.beats -= every;
    came += 1;
  }
  return came;
}
/** Battles to the next visitor, 0 while the line is full. */
export const battlesLeft = (db, own) => (own.waiting.length >= avenueData(db).waiting ? 0 : avenueData(db).every - own.beats);

/* ---------------- growing ---------------- */

/** The avenue gets better known: `rank` = the new rank, or 0. */
function popular(db, own, points) {
  let up = 0;
  own.popularity += points;
  for (;;) {
    const { need } = rankRow(db, own.rank);
    if (!need || own.rank >= MAX_RANK) {
      own.popularity = 0;
      return up;
    }
    if (own.popularity < need) return up;
    own.popularity -= need;
    own.rank += 1;
    up = own.rank;
  }
}

/** A shop gets better: `level` = its new level counted from 1, or 0. */
function grow(db, shop, points) {
  const levels = avenueData(db).shelf[shop.kind][shop.variant];
  let up = 0;
  shop.exp = int(shop.exp) + points;
  while (levels[shop.level].next && shop.exp >= levels[shop.level].next) {
    shop.exp -= levels[shop.level].next;
    shop.level += 1;
    up = shop.level + 1;
  }
  if (!levels[shop.level].next) shop.exp = 0;
  return up;
}

/** A shop as the screens show it. */
export function shopRow(db, rs, i) {
  const data = avenueData(db);
  const own = avenueOf(db, rs);
  const shop = own.shops[i];
  if (!shop) return null;
  const level = data.shelf[shop.kind][shop.variant][shop.level];
  const [who, classKo, sprite] = data.people[shop.who];
  return {
    i, kind: shop.kind, kindKo: data.kinds[shop.kind], nameKo: level.ko.replaceAll('{who}', who), who, classKo, sprite, level: shop.level + 1, exp: int(shop.exp), next: level.next,
    once: ONCE.includes(shop.kind), used: ONCE.includes(shop.kind) && shop.drew === own.visits,
    goods: level.goods.map((id) => ({ ...data.goods[id], id })),
  };
}

const visitorAt = (own, i) => (Number.isInteger(i) ? own.waiting[i] : null) || null;

/**
 * The visitor at place `i` of the line is shown to shop `at`. The shop they asked for is worth all of it, any other one half.
 * `{ ok, points, liked, shopUp, rankUp, gift: { slug } | null }`.
 */
export function guideVisitor(db, rs, i, at, rng = Math.random) {
  const own = avenueOf(db, rs);
  const data = avenueData(db);
  const visitor = visitorAt(own, i);
  const shop = own.shops[at];
  if (!visitor) return fail('그 손님은 이미 떠났어요.');
  if (!shop) return fail('안내할 가게가 없어요.');
  const { byTier, mult, day } = data.points;
  const liked = visitor.ask === shop.kind;
  const points = Math.max(1, Math.floor((pick(byTier[visitor.tier], rng) * mult[shop.kind] + day) * (liked ? 1 : 0.5)));
  const row = rankRow(db, own.rank);
  own.waiting.splice(i, 1);
  const shopUp = grow(db, shop, points);
  const rankUp = popular(db, own, points);
  let gift = null;
  if (rng() * 100 < row.chance) {
    const slug = draw(data.raffles[row.raffle], rng);
    if (giveItem(rs, slug)) gift = { slug };
  }
  bumpMedal(db, rs, 'guide');
  if (gift) bumpMedal(db, rs, 'gift');
  return { ok: true, points, liked, shopUp, rankUp, gift };
}

/** Why the visitor cannot open a shop at place `at` (`shops.length` = the next empty one), or ''. */
export function openBlock(db, rs, at) {
  const own = avenueOf(db, rs);
  const data = avenueData(db);
  if (at === own.shops.length && at < data.slots) return '';
  if (!own.shops[at]) return '빈자리가 없어요.';
  return own.rank >= data.swapRank ? '' : `애버뉴 랭크가 ${withJosa(String(data.swapRank), '이', '가')} 되면 가게를 바꿀 수 있어요.`;
}

/** The visitor stays and opens the shop they dream of. A shop that stood there is gone with its level. */
export function openShop(db, rs, i, at) {
  const own = avenueOf(db, rs);
  const visitor = visitorAt(own, i);
  if (!visitor) return fail('그 손님은 이미 떠났어요.');
  const why = openBlock(db, rs, at);
  if (why) return fail(why);
  own.waiting.splice(i, 1);
  const shop = { kind: avenueData(db).people[visitor.who][3], variant: visitor.variant, level: 0, exp: 0, who: visitor.who, drew: -1 };
  own.shops[at] = shop;
  bumpMedal(db, rs, 'built');
  return { ok: true, at, kind: shop.kind };
}

/* ---------------- buying ---------------- */

/** `수행 Lv. 1`, or the item with its number. */
export const goodName = (db, good) => (good.t === 'item' ? `${db.items[good.slug].nameKo}${good.qty > 1 ? ` ${good.qty}개` : ''}` : good.ko || '제비뽑기');
/** What it does, in one line. */
export function goodDesc(db, good) {
  if (good.t === 'item') return db.items[good.slug].effectKo || '';
  if (good.t === 'lot') return good.price ? '무엇이 나올지는 열어 봐야 알아요' : '한 장을 뽑아 도구를 받아요';
  if (good.t === 'friend') return `친밀도가 ${good.n} 올라요`;
  if (good.t === 'level') return `레벨이 ${good.n} 올라요`;
  if (good.t === 'up') return `${STAT_KO[good.stat]} 노력치가 ${good.n}까지 올라요`;
  if (good.t === 'down') return `${STAT_KO[good.stat]} 노력치가 ${good.n}까지 내려가고 친밀도가 ${good.friend} 올라요`;
  return good.n >= 5 ? '알이 곧 깨어나요' : `알이 깨어날 때까지 남은 걸음이 ${good.n * 20}% 줄어요`;
}
export const needsMon = (good) => !['item', 'lot'].includes(good.t);

/** Why this Pokémon gets nothing out of it, or ''. */
export function goodBlock(db, good, mon) {
  if (!mon) return '포켓몬을 골라 주세요.';
  if (good.t === 'egg') return mon.isEgg ? (int(mon.eggStepsLeft) > 1 ? '' : '곧 깨어나요') : '알이 아니에요';
  if (mon.isEgg) return '알이에요';
  const ev = int(mon.evs?.[good.stat]);
  if (good.t === 'friend') return Number(mon.happiness ?? 70) >= 255 ? '더 친해질 수 없어요' : '';
  if (good.t === 'level') return mon.level >= 100 ? '레벨이 100이에요' : '';
  if (good.t === 'up') return ev >= EV_ONE || evTotal(mon) >= EV_ALL ? '노력치가 가득해요' : '';
  return ev ? '' : `${STAT_KO[good.stat]} 노력치가 없어요`;
}

/** Numbers that follow from the EVs; the HP keeps its distance to the maximum, and nobody faints over it. */
function restat(db, mon) {
  const oldMax = mon.maxHp ?? mon.stats?.hp ?? 1;
  mon.stats = calcStats(db.pokedex.species[mon.key], mon.level, statIvs(mon), mon.evs, statNature(mon), db.rules);
  mon.maxHp = mon.stats.hp;
  if (mon.hp > 0) mon.hp = Math.max(1, Math.min(mon.maxHp, mon.hp + Math.max(0, mon.maxHp - oldMax)));
}

/** Done for one Pokémon: `{ textKo, pendingMoves?, evolutions?, newMoves? }`. */
function serve(db, rs, good, mon) {
  const name = mon.nickname;
  if (good.t === 'egg') {
    mon.eggStepsLeft = Math.max(1, good.n * EGG_SHARE >= 1 ? 1 : Math.ceil(int(mon.eggStepsLeft) * (1 - good.n * EGG_SHARE)));
    return { textKo: mon.eggStepsLeft > 1 ? '알이 기분 좋게 움직였다!' : '알이 당장이라도 깨어날 것 같다!' };
  }
  if (good.t === 'friend') {
    gainFriendship(mon, good.n);
    return { textKo: `${withJosa(name, '과', '와')} 더 친해졌다!` };
  }
  if (good.t === 'level') {
    const from = mon.level;
    mon.level = Math.min(100, from + good.n);
    mon.exp = expForLevel(db.pokedex.species[mon.key]?.growthRate || 'medium', mon.level, db.rules);
    const up = applyLevelUpStatsAndMoves(db, mon, from, mon.level, rs);
    return { textKo: `${name}의 레벨이 ${withJosa(String(mon.level), '으로', '로')} 올랐다!`, ...up };
  }
  mon.evs = { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0, ...mon.evs };
  const ev = int(mon.evs[good.stat]);
  const add = good.t === 'up' ? Math.min(good.n, EV_ONE - ev, EV_ALL - evTotal(mon)) : -Math.min(good.n, ev);
  mon.evs[good.stat] = ev + add;
  if (good.friend) gainFriendship(mon, good.friend);
  restat(db, mon);
  return { textKo: `${name}의 ${STAT_KO[good.stat]} 노력치가 ${Math.abs(add)} ${add > 0 ? '올랐다' : '내려갔다'}!` };
}

/**
 * Something is bought in shop `at`. Nothing is taken unless it is handed over. `{ ok, textKo, got: { slug, qty } | null, shopUp, rankUp, pendingMoves, evolutions }`.
 */
export function buyGood(db, rs, at, goodId, { partyIdx = null } = {}, rng = Math.random) {
  const own = avenueOf(db, rs);
  const data = avenueData(db);
  const row = shopRow(db, rs, at);
  const good = row?.goods.find((g) => g.id === goodId);
  if (!good) return fail('지금은 팔지 않아요.');
  if (rs.activeBattle && !rs.activeBattle.outcome) return fail('배틀이 끝난 뒤에 할 수 있어요.');
  if (row.used) return fail('다음 손님이 오면 또 할 수 있어요.');
  if ((Number(rs.money) || 0) < good.price) return fail('돈이 모자라요.');
  const mon = needsMon(good) ? rs.party?.[partyIdx] : null;
  const why = needsMon(good) ? goodBlock(db, good, mon) : '';
  if (why) return fail(why.endsWith('.') ? why : `${why}.`);
  let got = null;
  if (!mon) {
    got = good.t === 'item' ? { slug: good.slug, qty: good.qty } : { slug: draw(data.raffles[good.raffle], rng), qty: 1 };
    if (!giveItem(rs, got.slug, got.qty)) return fail('더 이상 담을 수 없어요.');
  }
  rs.money = (Number(rs.money) || 0) - good.price;
  const done = mon ? serve(db, rs, good, mon) : { textKo: `${withJosa(`${db.items[got.slug].nameKo}${got.qty > 1 ? ` ${got.qty}개` : ''}`, '을', '를')} 받았다!` };
  const shop = own.shops[at];
  if (row.once) shop.drew = own.visits;
  const points = Math.max(1, Math.floor((data.points.base[0] + data.points.day) * data.points.mult[shop.kind]));
  return { ok: true, got, ...done, held: got ? heldOf(rs, got.slug) : 0, shopUp: grow(db, shop, points), rankUp: popular(db, own, points) };
}
