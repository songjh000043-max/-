/**
 * People of the region (`world.people`): the ones in the houses and on the roads who hand something over, swap a
 * Pokémon or have a small job every day. Pure, no DOM. What was received is kept in `rs.people`.
 *
 * kinds: `gift` (once; `appKo` = a gadget instead of items) · `shop` (sells `stock`) · `daily` (one of `pool` a day) · `trade` · `shards` (Star Pieces for the four shards)
 *        `press` (bring the wanted species) · `level` (bring the level of the day) · `lottery` · `size` (a bigger
 *        Remoraid) · `julia` (a ribbon for every weekday) · `footstep` (what a Pokémon thinks, a ribbon for a true friend)
 *        `dex` (wants to see the Pokédex full: `steps` = `{ dex: <region id> | 'national', slug, waitKo, lineKo }`, one after the other)
 *        `bond` (how the first Pokémon feels) · `hand` (guess the hand that holds the coin) · `coins` (coins for the Game Corner, once)
 * `trade`: `want` = the species, without one any Pokémon will do but those of `refuse` (forms of their own); `wantGender` = 'm' | 'f'
 * `after` = only there once that stage is over; `own` = a key item that may already have come from the story
 */
import { dexSeen, hasCharm } from './charms.mjs';
import { dayPartIndex } from './clock.mjs';
import { withJosa } from './josa.mjs';
import { addCoins, canAddCoins } from './game_corner.mjs';
import { catchMon } from './looks.mjs';
import { createMon } from './pokemon.mjs';
import { hasHM, regionOf, regionShortKo } from './region.mjs';
import { giveRibbon } from './resort.mjs';

const isObject = (v) => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
const text = (v) => (typeof v === 'string' ? v : '');
const whole = (v) => Math.max(0, Math.floor(Number(v)) || 0);

/** Always a new, detached object; safe with missing or broken values. */
export function normalizePeople(raw) {
  const r = isObject(raw) ? raw : {};
  const daily = Object.fromEntries(Object.entries(isObject(r.daily) ? r.daily : {}).filter(([, v]) => typeof v === 'string' && v));
  const press = isObject(r.press) && text(r.press.key) ? { key: r.press.key, stamp: text(r.press.stamp) } : null;
  const day = isObject(r.day) && text(r.day.stamp) ? { stamp: r.day.stamp, level: whole(r.day.level), lottery: whole(r.day.lottery) % 65536 } : null;
  return { done: [...new Set((Array.isArray(r.done) ? r.done : []).filter((id) => typeof id === 'string'))], daily, press, day, belts: whole(r.belts), size: whole(r.size) };
}

const stateOf = (rs) => { rs.people = normalizePeople(rs.people); return rs.people; };

export function peopleStamp(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

const pick = (list, rng) => list[Math.min(list.length - 1, Math.floor(rng() * list.length))];
const fit = (rs) => (rs?.party || []).filter((m) => m && !m.isEgg);
const lead = (rs) => fit(rs)[0] || null;

function give(rs, items) {
  rs.bag ??= {};
  for (const { slug, qty } of items) rs.bag[slug] = Math.min(999, (Number(rs.bag[slug]) || 0) + qty);
  return items.map((i) => ({ ...i }));
}

/* ------------------------------------------------------------------ */
/* Who is here                                                         */
/* ------------------------------------------------------------------ */

/** Is what this person waits for here? (`need`: a hidden move or several, a lost thing that is handed back, a species, a pair of both genders, a fond lead Pokémon) */
export function needMet(rs, { need = null } = {}) {
  if (!need) return true;
  if (need.hm && [].concat(need.hm).some((hm) => !hasHM(rs, hm))) return false;
  if (need.item && !(rs?.bag?.[need.item] > 0)) return false;
  if (need.party && !fit(rs).some((m) => String(m.key) === need.party)) return false;
  if (need.pair && !['m', 'f'].every((g) => fit(rs).some((m) => String(m.key) === need.pair && m.gender === g))) return false;
  return !(need.happiness && !((lead(rs)?.happiness ?? 0) >= need.happiness));
}

/** Will this person take `mon` for the trade? */
const fitsTrade = (p, mon) => !mon.isEgg && (p.want ? String(mon.key) === p.want : !p.refuse?.includes(String(mon.key))) && (!p.wantGender || mon.gender === p.wantGender);
/** Who is asked for: `모다피`, `신뇽♀`, `어떤 포켓몬이든`. */
export const tradeWantKo = (db, p) => (p.want ? `${db.pokedex.species[p.want].nameKo}${{ m: '♂', f: '♀' }[p.wantGender] || ''}` : '어떤 포켓몬이든');

/** People at a place (`at` = town id or stage id). The ironworks lie behind the water: nobody to meet before Surf. */
export function peopleAt(db, rs, at, { hour } = {}) {
  return (db?.world?.people || []).filter((p) => p.at === at
    && (!p.after || rs?.completedStages?.includes(p.after))
    && (p.part == null || p.part === dayPartIndex(hour))
    && !(p.kind === 'shards' && !needMet(rs, p)));
}

const owned = (rs, p) => Boolean(p.own) && Number(rs?.bag?.[p.own]) > 0;

/** `new` = something can be had right now, `wait` = this person asked for something, `done` = nothing more (today). */
export function personState(rs, p, stamp = peopleStamp(), db = null) {
  const s = normalizePeople(rs?.people);
  const today = s.daily[p.id] === stamp;
  if (p.kind === 'gift' || p.kind === 'trade') {
    if (s.done.includes(p.id) || owned(rs, p)) return 'done';
    if (p.kind === 'trade') return fit(rs).some((m) => fitsTrade(p, m)) ? 'new' : 'wait';
    return needMet(rs, p) ? 'new' : 'wait';
  }
  if (p.kind === 'dex') {
    const step = dexStep(rs, p);
    return !step ? 'done' : db && dexSeen(db, rs, step.dex).full ? 'new' : 'wait';
  }
  if (p.kind === 'hand') return s.done.includes(p.id) ? 'done' : 'new';
  if (p.kind === 'coins') return !s.done.includes(p.id) && canAddCoins(rs, p.coins) ? 'new' : 'done';
  if (p.kind === 'shop') return 'shop';
  if (p.kind === 'bond') return 'talk';
  if (p.kind === 'daily') return today ? 'done' : needMet(rs, p) ? 'new' : 'wait';
  if (p.kind === 'lottery') return today ? 'done' : 'new';
  if (p.kind === 'shards') return !s.done.includes(p.id) || rs?.bag?.['star-piece'] > 0 ? 'new' : 'wait';
  if (p.kind === 'press') return today ? 'done' : s.press && !fit(rs).some((m) => String(m.key) === s.press.key) ? 'wait' : 'new';
  if (p.kind === 'level') return today ? 'done' : s.day?.stamp === stamp && !fit(rs).some((m) => m.level === s.day.level) ? 'wait' : 'new';
  if (p.kind === 'size') return fit(rs).some((m) => String(m.key) === p.key && sizeMm(REMORAID_DM, m) > recordMm(s)) ? 'new' : 'wait';
  if (p.kind === 'julia') return today ? 'done' : 'new';
  return 'new';
}

/* ------------------------------------------------------------------ */
/* Gifts                                                               */
/* ------------------------------------------------------------------ */

/** Talks to a `gift` / `daily` person: `{ ok, items, lineKo }`; `ok` = something was handed over. */
export function meetGiver(rs, p, { stamp = peopleStamp(), rng = Math.random } = {}) {
  const s = stateOf(rs);
  const had = p.kind === 'daily' ? s.daily[p.id] === stamp : s.done.includes(p.id) || owned(rs, p);
  if (had) return { ok: false, items: [], lineKo: p.afterKo };
  if (!needMet(rs, p)) return { ok: false, items: [], lineKo: p.waitKo };
  if (p.need?.item) delete rs.bag[p.need.item];
  const items = give(rs, p.kind === 'daily' ? [{ slug: pick(p.pool, rng), qty: p.qty }] : p.items);
  if (p.kind === 'daily') s.daily[p.id] = stamp;
  else s.done.push(p.id);
  return { ok: true, items, lineKo: p.lineKo };
}

/** What the game director waits for now; null = everything was handed over. */
const dexStep = (rs, p) => p.steps.find((step) => !hasCharm(rs, step.slug)) || null;

/** Shows the Pokédex to the game director: `{ items, lineKo, step }`; `step` = what is still to be shown, with `seen` / `total`. */
export function showDex(db, rs, p) {
  const items = [];
  let lineKo = '';
  for (let step = dexStep(rs, p); step && dexSeen(db, rs, step.dex).full; step = dexStep(rs, p)) {
    items.push(...give(rs, [{ slug: step.slug, qty: 1 }]));
    lineKo = step.lineKo;
  }
  const step = dexStep(rs, p);
  return { items, lineKo: lineKo || step?.waitKo || p.afterKo, step: step && { ...step, ...dexSeen(db, rs, step.dex) } };
}

/** The clown of Veilstone: whichever hand is named, the coin is in it half of the time; the winner gets the prize. */
export function guessHand(rs, p, { rng = Math.random } = {}) {
  const s = stateOf(rs);
  if (s.done.includes(p.id)) return { ok: false, won: false, items: [] };
  if (rng() < 0.5) return { ok: true, won: false, items: [] };
  s.done.push(p.id);
  return { ok: true, won: true, items: give(rs, p.items) };
}

/** Coins from a player of the Game Corner: once, with a Coin Case that has room for all of them. */
export function takeCoins(rs, p) {
  const s = stateOf(rs);
  if (s.done.includes(p.id)) return { ok: false, lineKo: p.afterKo };
  if (!(rs?.bag?.['coin-case'] > 0)) return { ok: false, lineKo: p.waitKo };
  if (!canAddCoins(rs, p.coins)) return { ok: false, lineKo: p.afterKo };
  s.done.push(p.id);
  addCoins(rs, p.coins);
  return { ok: true, lineKo: p.lineKo };
}

const SHARDS = Object.freeze(['red-shard', 'blue-shard', 'yellow-shard', 'green-shard']);

/** Fuego Ironworks: one Star Piece for one shard of each colour. */
export function tradeShards(rs, count = 1) {
  const have = Number(rs?.bag?.['star-piece']) || 0;
  const n = Math.floor(count);
  if (!(n > 0) || have < n) return { ok: false, reason: '별의조각이 없어요.' };
  if (have > n) rs.bag['star-piece'] = have - n;
  else delete rs.bag['star-piece'];
  return { ok: true, items: give(rs, SHARDS.map((slug) => ({ slug, qty: n }))) };
}

/* ------------------------------------------------------------------ */
/* Trades                                                              */
/* ------------------------------------------------------------------ */

export function checkTrade(db, rs, p, idx) {
  const mon = rs?.party?.[idx];
  if (!mon) return { ok: false, label: '포켓몬이 없어요' };
  if (mon.isEgg) return { ok: false, label: '알이에요' };
  if (!fitsTrade(p, mon)) return { ok: false, label: p.want ? `${tradeWantKo(db, p)}만 돼요` : '받을 수 없대요' };
  // The one that comes is healthy, so a team is never left without a fighter.
  return { ok: true, label: '바꿀 수 있어요' };
}

/** Swaps the party slot: the new one keeps the level, brings its own item and its first Trainer (`ot`). */
export function tradeWith(db, rs, p, idx) {
  const s = stateOf(rs);
  if (s.done.includes(p.id)) return { ok: false, reason: '이미 교환을 마쳤어요.' };
  const check = checkTrade(db, rs, p, idx);
  if (!check.ok) return { ok: false, reason: check.label };
  const gave = rs.party[idx];
  const g = p.give;
  const mon = createMon(db, g.key, gave.level, {
    ivs: g.ivs, nature: g.nature, gender: g.gender, nickname: g.nickname, shiny: false,
    ability: db.pokedex.species[g.key].abilities[g.abilitySlot], heldItem: db.items[g.heldItem] ? g.heldItem : null,
    metLocation: `${placeNameOf(db, p)}에서 교환`, metLevel: gave.level,
  });
  mon.ot = { ...g.ot };
  if (gave.heldItem) give(rs, [{ slug: gave.heldItem, qty: 1 }]);
  rs.party[idx] = mon;
  s.done.push(p.id);
  catchMon(db, rs, mon);
  return { ok: true, gave, mon };
}

export function placeNameOf(db, p) {
  const town = (db.world.towns || []).find((t) => t.id === p.at);
  if (town) return town.nameKo;
  return p.placeKo.match(/^\d+번(?:도로|수로)/)?.[0] || db.story.stages.find((st) => st.id === p.at)?.locationKo || '';
}

/* ------------------------------------------------------------------ */
/* Every day                                                           */
/* ------------------------------------------------------------------ */

/** The numbers of the day: the level the old man of Route 221 asks for (2–99) and the lottery number. */
function dayOf(s, stamp, rng) {
  if (s.day?.stamp !== stamp) s.day = { stamp, level: 2 + Math.floor(rng() * 98), lottery: Math.floor(rng() * 65536) };
  return s.day;
}

const PRESS_BALLS = Object.freeze(['ultra-ball', 'great-ball', 'poke-ball', 'net-ball', 'dive-ball', 'nest-ball', 'repeat-ball', 'timer-ball', 'luxury-ball', 'dusk-ball', 'heal-ball', 'quick-ball']);

/** Pokémon News Press: today's wanted species (one the player has seen); bringing it pays three Balls and a Heart Scale. */
export function meetPress(db, rs, { stamp = peopleStamp(), rng = Math.random } = {}) {
  const s = stateOf(rs);
  if (s.daily.press === stamp) return { state: 'done', key: null, items: [] };
  const fresh = !s.press || s.press.stamp !== stamp;
  if (fresh) {
    const seen = (rs.pokedexSeen || []).map(String).filter((k) => db.pokedex.species[k] && !db.pokedex.species[k].isMythical);
    const key = pick(seen.length ? seen : [String(lead(rs)?.key || '399')], rng);
    s.press = { key, stamp };
    return { state: 'asked', key, items: [] };
  }
  if (!fit(rs).some((m) => String(m.key) === s.press.key)) return { state: 'wait', key: s.press.key, items: [] };
  const { key } = s.press;
  s.press = null;
  s.daily.press = stamp;
  return { state: 'paid', key, items: give(rs, [{ slug: pick(PRESS_BALLS, rng), qty: 3 }, { slug: 'heart-scale', qty: 1 }]) };
}

/** Route 221: a Pokémon of exactly the level of the day earns the next of the three prizes. */
export function meetLevelMan(rs, p, { stamp = peopleStamp(), rng = Math.random } = {}) {
  const s = stateOf(rs);
  const { level } = dayOf(s, stamp, rng);
  if (s.daily[p.id] === stamp) return { state: 'done', level, items: [] };
  const mon = fit(rs).find((m) => m.level === level);
  if (!mon) return { state: 'wait', level, items: [] };
  const slug = p.rewards[s.belts % p.rewards.length];
  s.belts = (s.belts + 1) % p.rewards.length;
  s.daily[p.id] = stamp;
  return { state: 'paid', level, mon, items: give(rs, [{ slug, qty: 1 }]) };
}

/** The save has no trainer ID, so a fixed five-digit one comes from the name and gender. */
export function trainerNo(name, gender) {
  let h = 7;
  for (const ch of `${name}|${gender}`) h = (h * 31 + ch.codePointAt(0)) % 65536;
  return String(h).padStart(5, '0');
}

/** Prizes by how many digits match, counted from the last one. */
export const LOTTERY_PRIZES = Object.freeze([null, 'ultra-ball', 'pp-up', 'exp-share', 'max-revive', 'master-ball']);

function sameDigits(a, b) {
  let n = 0;
  while (n < 5 && a[4 - n] === b[4 - n]) n += 1;
  return n;
}

/** Jubilife TV: today's number against the ID of every Pokémon of the party and the PC. */
export function drawLottery(rs, playerNo, { stamp = peopleStamp(), rng = Math.random } = {}) {
  const s = stateOf(rs);
  const number = String(dayOf(s, stamp, rng).lottery).padStart(5, '0');
  if (s.daily.lottery === stamp) return { state: 'done', number, digits: 0, items: [] };
  s.daily.lottery = stamp;
  let best = { digits: 0, mon: null, inBox: false };
  const all = [...fit(rs).map((mon) => [mon, false]), ...(rs.boxes || []).flat().filter((m) => m && !m.isEgg).map((mon) => [mon, true])];
  for (const [mon, inBox] of all) {
    const digits = sameDigits(number, String(mon.ot?.no || playerNo).padStart(5, '0'));
    if (digits > best.digits) best = { digits, mon, inBox };
  }
  const slug = LOTTERY_PRIZES[best.digits];
  return { state: slug ? 'won' : 'lost', number, ...best, items: slug ? give(rs, [{ slug, qty: 1 }]) : [] };
}

/* ------------------------------------------------------------------ */
/* Size contest                                                        */
/* ------------------------------------------------------------------ */

/** Platinum's own steps from an even spread to a bell curve: `[from, base, divisor]`, 1000 = the size in the Pokédex. */
const SIZE_STEPS = [[0, 290, 1], [10, 300, 1], [110, 400, 2], [310, 500, 4], [710, 600, 20], [2710, 700, 50], [7710, 800, 100], [17710, 900, 150],
  [32710, 1000, 150], [47710, 1100, 100], [57710, 1200, 50], [62710, 1300, 20], [64710, 1400, 5], [65210, 1500, 2], [65410, 1600, 1], [65510, 1700, 1]];
const REMORAID_DM = 6;

/** Size of one Pokémon in mm. It comes from its IVs and its own id, so it never changes. */
export function sizeMm(heightDm, mon) {
  let h = 2166136261;
  for (const ch of String(mon.uid || '')) h = Math.imul(h ^ ch.codePointAt(0), 16777619) >>> 0;
  const iv = (k) => (mon.ivs?.[k] || 0) & 15;
  const factor = ((((iv('atk') ^ iv('def')) * iv('hp')) ^ (h & 255)) & 255) * 256 + ((((iv('spa') ^ iv('spd')) * iv('spe')) ^ ((h >>> 8) & 255)) & 255);
  const [from, base, div] = SIZE_STEPS.findLast(([start]) => factor >= start);
  return Math.floor((heightDm * (base + Math.floor((factor - from) / div))) / 10);
}

/** The record to beat; the fisherman starts from an ordinary Remoraid. */
const recordMm = (s) => s.size || REMORAID_DM * 100;
export const sizeRecord = (rs) => recordMm(normalizePeople(rs?.people));

/** Shows a Remoraid: a bigger one than ever before earns a Net Ball. */
export function measure(rs, p, idx) {
  const mon = rs?.party?.[idx];
  if (!mon || mon.isEgg || String(mon.key) !== p.key) return { ok: false, reason: '총어를 보여 주세요.' };
  const s = stateOf(rs);
  const mm = sizeMm(REMORAID_DM, mon);
  const before = recordMm(s);
  if (mm <= before) return { ok: true, state: mm === before ? 'same' : 'smaller', mm, before, mon, items: [] };
  s.size = mm;
  return { ok: true, state: 'bigger', mm, before, mon, items: give(rs, p.items) };
}

/* ------------------------------------------------------------------ */
/* Ribbons                                                             */
/* ------------------------------------------------------------------ */

/** Julia's ribbons, Sunday first (`Date.getDay()`). */
export const JULIA_RIBBONS = Object.freeze(['smile', 'alert', 'shock', 'downcast', 'careless', 'relax', 'snooze']);

export function giveJuliaRibbon(rs, p, idx, { now = new Date() } = {}) {
  const s = stateOf(rs);
  const stamp = peopleStamp(now);
  if (s.daily[p.id] === stamp) return { ok: false, reason: '오늘은 이미 리본을 받았어요. 내일 또 오세요.' };
  const res = giveRibbon(rs, idx, JULIA_RIBBONS[now.getDay()]);
  if (res.ok) s.daily[p.id] = stamp;
  return res;
}

const BONDS = [[255, 4], [200, 3], [150, 2], [70, 1], [0, 0]];

/** Dr. Footstep reads a Pokémon: `{ ok, bond 0–4, ribbon }`; the ribbon comes once, at the closest bond. */
export function readFootstep(rs, idx) {
  const mon = rs?.party?.[idx];
  if (!mon || mon.isEgg) return { ok: false, reason: '포켓몬을 골라 주세요.' };
  const bond = BONDS.find(([min]) => (mon.happiness ?? 70) >= min)[1];
  const res = bond === 4 ? giveRibbon(rs, idx, 'footprint') : { ok: false };
  return { ok: true, mon, bond, ribbon: res.ok ? res.ribbon : null };
}

/* ------------------------------------------------------------------ */
/* Where things come from (item dex, Pokédex)                          */
/* ------------------------------------------------------------------ */

/** `[slug, line]` of everything the people hand out. */
export function peopleItemLines(db) {
  const out = [];
  const many = (qty) => (qty > 1 ? ` (${qty}개)` : '');
  for (const p of db.world?.people || []) {
    const at = placeNameOf(db, p);
    const where = p.placeKo.startsWith(at) ? p.placeKo : `${at} ${p.placeKo}`;
    const who = `${where}의 ${p.nameKo}`;
    if (p.kind === 'gift' || p.kind === 'shards') for (const { slug, qty } of p.items) out.push([slug, `${withJosa(who, '이', '가')} 줘요${many(qty)}`]);
    if (p.kind === 'hand') for (const { slug } of p.items) out.push([slug, `${withJosa(who, '이', '가')} 동전을 쥔 손을 맞히면 줘요`]);
    if (p.kind === 'shop') for (const slug of p.stock) out.push([slug, `${where} · ${db.items[slug].buyPrice.toLocaleString('ko-KR')}원`]);
    if (p.kind === 'daily') for (const slug of p.pool) out.push([slug, `${withJosa(who, '이', '가')} 매일 하나 골라 줘요${many(p.qty)}`]);
    if (p.kind === 'shards') for (const slug of SHARDS) out.push([slug, `${withJosa(who, '이', '가')} 별의조각과 바꿔 줘요`]);
    if (p.kind === 'level') for (const slug of p.rewards) out.push([slug, `${who}에게 그날 말한 레벨의 포켓몬을 보여 주면 차례대로 줘요`]);
    if (p.kind === 'dex') for (const { slug, dex } of p.steps) out.push([slug, `${who}에게 ${dex === 'national' ? `환상의 포켓몬을 뺀, ${regionShortKo(db)}에서 만날 수 있는 모두를` : `${regionOf(db).dexNameKo}의 포켓몬을`} 만난 도감을 보여 주면 줘요`]);
    if (p.kind === 'press') for (const slug of [...PRESS_BALLS, 'heart-scale']) out.push([slug, `${who}에게 오늘 찾는 포켓몬을 보여 주면 줘요`]);
    if (p.kind === 'lottery') LOTTERY_PRIZES.forEach((slug, n) => { if (slug) out.push([slug, `${where} 복권 · 끝 ${n}자리가 맞으면`]); });
    if (p.kind === 'size') for (const { slug } of p.items) out.push([slug, `${who}에게 더 큰 총어를 보여 줄 때마다 줘요`]);
    if (p.kind === 'trade') out.push([p.give.heldItem, `${withJosa(db.pokedex.species[p.give.key].nameKo, '이', '가')} 지니고 와요 · ${where} ${p.nameKo}의 교환`]);
  }
  return out;
}
