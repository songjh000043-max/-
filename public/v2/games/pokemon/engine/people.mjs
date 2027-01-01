/**
 * People of the region (`world.people`): the ones in the houses and on the roads who hand something over, swap a
 * Pokémon or have a small job every day. Pure, no DOM. What was received is kept in `rs.people`.
 *
 * kinds: `gift` (once; `appKo` = a gadget instead of items; `pay` = `[{ slug, qty }]` handed over for it; `allTrainers` as below) · `shop` (sells `stock`, `prices` = its own) · `daily` (one of `pool` a day) · `trade` · `shards` (Star Pieces for the four shards; `allTrainers` = not before every trainer of the place is beaten)
 *        `press` (bring the wanted species) · `level` (bring the level of the day) · `lottery` · `size` (a bigger one of the species `key`,
 *        `dm` = its height, Remoraid without it) · `mon` (hands over the Pokémon `gift` of `world.gifts`) · `julia` (a ribbon for every weekday) · `footstep` (what a Pokémon thinks, a ribbon for a true friend)
 *        `dex` (wants to see the Pokédex full: `steps` = `{ dex: <region id> | 'national', slug, waitKo, lineKo }`, one after the other)
 *        `bond` (how the first Pokémon feels) · `hand` (guess the hand that holds the coin) · `coins` (coins for the Game Corner, once)
 * `trade`: `want` = the species, without one any Pokémon will do but those of `refuse` (forms of their own); `wantGender` = 'm' | 'f'
 *         `options` = several `{ want, give }`, whichever is brought: still one trade with this person
 * `allTrainers`: true = not before every trainer of the place (in a town: of all its stages) is beaten; a name = not before that rule of the region holds
 * `after` = only there once that stage is over; `when` = only there after that choice (`fitsWhen`); `own` = a key item that may already have come from the story
 */
import { dexSeen, hasCharm } from './charms.mjs';
import { dayPartIndex } from './clock.mjs';
import { withJosa } from './josa.mjs';
import { addCoins, canAddCoins } from './game_corner.mjs';
import { catchMon } from './looks.mjs';
import { createMon } from './pokemon.mjs';
import { firstRegionId, hasHM, regionOf, regionRule, regionShortKo } from './region.mjs';
import { giveRibbon } from './resort.mjs';
import { contestHoldKo } from './state.mjs';
import { trainersLeft } from './trainers.mjs';

const isObject = (v) => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
const text = (v) => (typeof v === 'string' ? v : '');
const whole = (v) => Math.max(0, Math.floor(Number(v)) || 0);

/** The value at `path` (`johto.cover`) of the save, as text; null = not there yet. */
export function savedAt(rs, path) {
  const value = String(path).split('.').reduce((at, key) => at?.[key], rs);
  return value == null ? null : String(value);
}

/** `when: { path, equals }` / `{ path, not }` of a line, a gate, a person or a gift. Without one it is always there. */
export function fitsWhen(when, rs) {
  if (!when) return true;
  const value = savedAt(rs, when.path);
  return 'equals' in when ? value === String(when.equals) : value !== String(when.not);
}

/** Always a new, detached object; safe with missing or broken values. */
export function normalizePeople(raw) {
  const r = isObject(raw) ? raw : {};
  const daily = Object.fromEntries(Object.entries(isObject(r.daily) ? r.daily : {}).filter(([, v]) => typeof v === 'string' && v));
  const press = isObject(r.press) && text(r.press.key) ? { key: r.press.key, stamp: text(r.press.stamp) } : null;
  const day = isObject(r.day) && text(r.day.stamp) ? { stamp: r.day.stamp, level: whole(r.day.level), lottery: whole(r.day.lottery) % 65536 } : null;
  const sizes = Object.fromEntries(Object.entries(isObject(r.sizes) ? r.sizes : {}).map(([id, mm]) => [id, whole(mm)]).filter(([, mm]) => mm));
  return {
    done: [...new Set((Array.isArray(r.done) ? r.done : []).filter((id) => typeof id === 'string'))], daily, press, day, belts: whole(r.belts), size: whole(r.size),
    ...(Object.keys(sizes).length ? { sizes } : {}),
  };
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

/** Is what this person waits for here? (`need`: a hidden move or several, a lost thing that is handed back, a species, a pair of both genders, a fond lead Pokémon, so many species caught) */
export function needMet(rs, { need = null, pay = null } = {}) {
  if (pay?.some(({ slug, qty }) => !((Number(rs?.bag?.[slug]) || 0) >= qty))) return false;
  if (!need) return true;
  if (need.hm && [].concat(need.hm).some((hm) => !hasHM(rs, hm))) return false;
  if (need.item && !(rs?.bag?.[need.item] > 0)) return false;
  if (need.party && !fit(rs).some((m) => String(m.key) === need.party)) return false;
  if (need.pair && !['m', 'f'].every((g) => fit(rs).some((m) => String(m.key) === need.pair && m.gender === g))) return false;
  if (need.caught && !((rs?.pokedexCaught?.length || 0) >= need.caught)) return false;
  return !(need.happiness && !((lead(rs)?.happiness ?? 0) >= need.happiness));
}

/** Will this person take `mon` for the trade? */
const fitsWish = (p, want, mon) => !mon.isEgg && (want ? String(mon.key) === want : !p.refuse?.includes(String(mon.key))) && (!p.wantGender || mon.gender === p.wantGender);
/** What this person would swap: `[{ want, give }]`, mostly one. */
export const tradeOptions = (p) => p.options || [{ want: p.want, give: p.give }];
/** What comes back for `mon`, null = it is not wanted. */
export const tradeFor = (p, mon) => (mon && tradeOptions(p).find((o) => fitsWish(p, o.want, mon))) || null;
/** Who is asked for: `모다피`, `신뇽♀`, `어떤 포켓몬이든`, `고라파덕 · 야돈`. */
export const tradeWantKo = (db, p, options = tradeOptions(p)) => options
  .map(({ want }) => (want ? `${db.pokedex.species[want].nameKo}${{ m: '♂', f: '♀' }[p.wantGender] || ''}` : '어떤 포켓몬이든')).join(' · ');

/** People at a place (`at` = town id or stage id). The ironworks lie behind the water: nobody to meet before Surf. */
export function peopleAt(db, rs, at, { hour } = {}) {
  return (db?.world?.people || []).filter((p) => p.at === at
    && (!p.after || rs?.completedStages?.includes(p.after))
    && fitsWhen(p.when, rs)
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
    if (p.kind === 'trade') return fit(rs).some((m) => tradeFor(p, m)) ? 'new' : 'wait';
    return needMet(rs, p) && !guardsLeft(db, rs, p) ? 'new' : 'wait';
  }
  if (p.kind === 'mon') return rs?.giftsClaimed?.includes(p.gift) ? 'done' : needMet(rs, p) ? 'new' : 'wait';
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
  if (p.kind === 'shards') return !s.done.includes(p.id) || (rs?.bag?.['star-piece'] > 0 && !guardsLeft(db, rs, p)) ? 'new' : 'wait';
  if (p.kind === 'press') return today ? 'done' : s.press && !fit(rs).some((m) => String(m.key) === s.press.key) ? 'wait' : 'new';
  if (p.kind === 'level') return today ? 'done' : s.day?.stamp === stamp && !fit(rs).some((m) => m.level === s.day.level) ? 'wait' : 'new';
  if (p.kind === 'size') return fit(rs).some((m) => String(m.key) === p.key && sizeMm(heightOf(p), m) > recordMm(s, p)) ? 'new' : 'wait';
  if (p.kind === 'julia') return today ? 'done' : 'new';
  return 'new';
}

/* ------------------------------------------------------------------ */
/* Gifts                                                               */
/* ------------------------------------------------------------------ */

/** What somebody asked for (one of it, or `qty`) is handed over; the others of its kind stay in the bag. */
export function spendOne(rs, slug, qty = 1) {
  const left = (Number(rs?.bag?.[slug]) || 0) - qty;
  if (left > 0) rs.bag[slug] = left;
  else delete rs.bag[slug];
}

/*
 * Everything below that hands something over has `take`: false = only the talk. The answer is the same (`ok`, `state`, the line), but
 * `items` is empty and the present stays where it is, until it is taken for a point (ui/present.mjs).
 */

/** Talks to a `gift` / `daily` person: `{ ok, items, lineKo }`; `ok` = there is something to hand over. `db` knows who is still to be beaten (`allTrainers`). */
export function meetGiver(rs, p, { stamp = peopleStamp(), rng = Math.random, take = true, db = null } = {}) {
  const s = stateOf(rs);
  const had = p.kind === 'daily' ? s.daily[p.id] === stamp : s.done.includes(p.id) || owned(rs, p);
  if (had) return { ok: false, items: [], lineKo: p.afterKo };
  if (!needMet(rs, p) || (p.kind === 'gift' && guardsLeft(db, rs, p))) return { ok: false, items: [], lineKo: p.waitKo };
  if (!take) return { ok: true, items: [], lineKo: p.lineKo };
  if (p.pay) for (const { slug, qty } of p.pay) spendOne(rs, slug, qty);
  else if (p.need?.item) spendOne(rs, p.need.item);
  const items = give(rs, p.kind === 'daily' ? [{ slug: pick(p.pool, rng), qty: p.qty }] : p.items);
  if (p.kind === 'daily') s.daily[p.id] = stamp;
  else s.done.push(p.id);
  return { ok: true, items, lineKo: p.lineKo };
}

/** What the game director waits for now; null = everything was handed over. */
const dexStep = (rs, p) => p.steps.find((step) => !hasCharm(rs, step.slug)) || null;

/** Shows the Pokédex to the game director: `{ ok, items, lineKo, step }`; `step` = what is still to be shown, with `seen` / `total`. */
export function showDex(db, rs, p, { take = true } = {}) {
  if (!take) return { ...showDex(db, { ...rs, bag: { ...rs.bag } }, p), items: [] };
  const items = [];
  let lineKo = '';
  for (let step = dexStep(rs, p); step && dexSeen(db, rs, step.dex).full; step = dexStep(rs, p)) {
    items.push(...give(rs, [{ slug: step.slug, qty: 1 }]));
    lineKo = step.lineKo;
  }
  const step = dexStep(rs, p);
  return { ok: items.length > 0, items, lineKo: lineKo || step?.waitKo || p.afterKo, step: step && { ...step, ...dexSeen(db, rs, step.dex) } };
}

/** The clown of Veilstone: whichever hand is named, the coin is in it half of the time; the winner gets the prize. */
export function guessHand(rs, p, { rng = Math.random, take = true } = {}) {
  const s = stateOf(rs);
  if (s.done.includes(p.id)) return { ok: false, won: false, items: [] };
  if (rng() < 0.5) return { ok: true, won: false, items: [] };
  if (!take) return { ok: true, won: true, items: [] };
  s.done.push(p.id);
  return { ok: true, won: true, items: give(rs, p.items) };
}

/** Coins from a player of the Game Corner: once, with a Coin Case that has room for all of them. */
export function takeCoins(rs, p, { take = true } = {}) {
  const s = stateOf(rs);
  if (s.done.includes(p.id)) return { ok: false, lineKo: p.afterKo };
  if (!(rs?.bag?.['coin-case'] > 0)) return { ok: false, lineKo: p.waitKo };
  if (!canAddCoins(rs, p.coins)) return { ok: false, lineKo: p.afterKo };
  if (!take) return { ok: true, lineKo: p.lineKo };
  s.done.push(p.id);
  addCoins(rs, p.coins);
  return { ok: true, lineKo: p.lineKo };
}

const SHARDS = Object.freeze(['red-shard', 'blue-shard', 'yellow-shard', 'green-shard']);

/** Trainers still to be beaten before this person hands something over or swaps shards (`allTrainers`); 1 while a rule of the region is not met. */
export function guardsLeft(db, rs, p) {
  if (!p?.allTrainers || !db || rs?.devMode === true) return 0;
  if (typeof p.allTrainers === 'string') return regionRule(db, rs, p.allTrainers) ? 0 : 1;
  const town = db.world?.towns?.find((t) => t.id === p.at);
  return (town?.stageIds || [p.at]).reduce((sum, id) => sum + trainersLeft(db, rs, id), 0);
}

/** Fuego Ironworks: one Star Piece for one shard of each colour. */
export function tradeShards(rs, count = 1, { db = null, p = null } = {}) {
  if (guardsLeft(db, rs, p)) return { ok: false, reason: p.waitKo };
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
  if (!tradeFor(p, mon)) return { ok: false, label: tradeOptions(p)[0].want ? `${tradeWantKo(db, p)}만 돼요` : '받을 수 없대요' };
  const held = contestHoldKo(rs, mon);
  if (held) return { ok: false, label: held };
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
  const g = tradeFor(p, gave).give;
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
export function meetPress(db, rs, { stamp = peopleStamp(), rng = Math.random, take = true } = {}) {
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
  if (!take) return { ok: true, state: 'paid', key, items: [] };
  s.press = null;
  s.daily.press = stamp;
  return { ok: true, state: 'paid', key, items: give(rs, [{ slug: pick(PRESS_BALLS, rng), qty: 3 }, { slug: 'heart-scale', qty: 1 }]) };
}

/** Route 221: a Pokémon of exactly the level of the day earns the next of the three prizes. */
export function meetLevelMan(rs, p, { stamp = peopleStamp(), rng = Math.random, take = true } = {}) {
  const s = stateOf(rs);
  const { level } = dayOf(s, stamp, rng);
  if (s.daily[p.id] === stamp) return { state: 'done', level, items: [] };
  const mon = fit(rs).find((m) => m.level === level);
  if (!mon) return { state: 'wait', level, items: [] };
  if (!take) return { ok: true, state: 'paid', level, mon, items: [] };
  const slug = p.rewards[s.belts % p.rewards.length];
  s.belts = (s.belts + 1) % p.rewards.length;
  s.daily[p.id] = stamp;
  return { ok: true, state: 'paid', level, mon, items: give(rs, [{ slug, qty: 1 }]) };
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

/** Jubilife TV: today's number against the ID of every Pokémon of the party and the PC. A prize that is not taken yet can still be fetched today. */
export function drawLottery(rs, playerNo, { stamp = peopleStamp(), rng = Math.random, take = true } = {}) {
  const s = stateOf(rs);
  const number = String(dayOf(s, stamp, rng).lottery).padStart(5, '0');
  if (s.daily.lottery === stamp) return { state: 'done', number, digits: 0, items: [] };
  let best = { digits: 0, mon: null, inBox: false };
  const all = [...fit(rs).map((mon) => [mon, false]), ...(rs.boxes || []).flat().filter((m) => m && !m.isEgg).map((mon) => [mon, true])];
  for (const [mon, inBox] of all) {
    const digits = sameDigits(number, String(mon.ot?.no || playerNo).padStart(5, '0'));
    if (digits > best.digits) best = { digits, mon, inBox };
  }
  const slug = LOTTERY_PRIZES[best.digits];
  if (slug && !take) return { ok: true, state: 'won', number, ...best, items: [] };
  s.daily.lottery = stamp;
  return { ok: Boolean(slug), state: slug ? 'won' : 'lost', number, ...best, items: slug ? give(rs, [{ slug, qty: 1 }]) : [] };
}

/* ------------------------------------------------------------------ */
/* Size contest                                                        */
/* ------------------------------------------------------------------ */

/** Platinum's own steps from an even spread to a bell curve: `[from, base, divisor]`, 1000 = the size in the Pokédex. */
const SIZE_STEPS = [[0, 290, 1], [10, 300, 1], [110, 400, 2], [310, 500, 4], [710, 600, 20], [2710, 700, 50], [7710, 800, 100], [17710, 900, 150],
  [32710, 1000, 150], [47710, 1100, 100], [57710, 1200, 50], [62710, 1300, 20], [64710, 1400, 5], [65210, 1500, 2], [65410, 1600, 1], [65510, 1700, 1]];
const REMORAID_DM = 6;
const heightOf = (p) => p?.dm || REMORAID_DM;

/** Size of one Pokémon in mm. It comes from its IVs and its own id, so it never changes. */
export function sizeMm(heightDm, mon) {
  let h = 2166136261;
  for (const ch of String(mon.uid || '')) h = Math.imul(h ^ ch.codePointAt(0), 16777619) >>> 0;
  const iv = (k) => (mon.ivs?.[k] || 0) & 15;
  const factor = ((((iv('atk') ^ iv('def')) * iv('hp')) ^ (h & 255)) & 255) * 256 + ((((iv('spa') ^ iv('spd')) * iv('spe')) ^ ((h >>> 8) & 255)) & 255);
  const [from, base, div] = SIZE_STEPS.findLast(([start]) => factor >= start);
  return Math.floor((heightDm * (base + Math.floor((factor - from) / div))) / 10);
}

/** The record to beat; everybody starts from an ordinary one. Those with a height of their own (`dm`) keep a record of their own. */
const recordMm = (s, p) => (p?.dm ? s.sizes?.[p.id] : s.size) || heightOf(p) * 100;
export const sizeRecord = (rs, p = null) => recordMm(normalizePeople(rs?.people), p);

/** Shows one of the species: a bigger one than ever before earns `items`. */
export function measure(rs, p, idx, { take = true } = {}) {
  const mon = rs?.party?.[idx];
  if (!mon || mon.isEgg || String(mon.key) !== p.key) return { ok: false, reason: '다른 포켓몬이에요.' };
  const s = stateOf(rs);
  const mm = sizeMm(heightOf(p), mon);
  const before = recordMm(s, p);
  if (mm <= before) return { ok: true, state: mm === before ? 'same' : 'smaller', mm, before, mon, items: [] };
  if (!take) return { ok: true, state: 'bigger', mm, before, mon, items: [] };
  if (p.dm) s.sizes = { ...s.sizes, [p.id]: mm };
  else s.size = mm;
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

/** What one of its `stock` costs at a `shop` person: a price of their own (`prices`) or the one of every mart. */
export const priceAt = (db, p, slug) => p.prices?.[slug] ?? db.items[slug]?.buyPrice ?? 0;

/** `[slug, line]` of everything the people hand out. */
export function peopleItemLines(db) {
  const out = [];
  const many = (qty) => (qty > 1 ? ` (${qty}개)` : '');
  const first = regionOf(db).id === firstRegionId();
  for (const p of db.world?.people || []) {
    const at = placeNameOf(db, p);
    const where = p.placeKo.startsWith(at) ? p.placeKo : `${at} ${p.placeKo}`;
    const who = `${where}의 ${p.nameKo}`;
    if (p.kind === 'gift' || p.kind === 'shards') for (const { slug, qty } of p.items) out.push([slug, `${withJosa(who, '이', '가')} 줘요${many(qty)}${p.kind === 'gift' && p.allTrainers === true ? ' · 그곳 트레이너를 모두 이긴 뒤' : ''}`]);
    if (p.kind === 'hand') for (const { slug } of p.items) out.push([slug, `${withJosa(who, '이', '가')} 동전을 쥔 손을 맞히면 줘요`]);
    if (p.kind === 'shop') for (const slug of p.stock) out.push([slug, `${where} · ${priceAt(db, p, slug).toLocaleString('ko-KR')}원`]);
    if (p.kind === 'daily') for (const slug of p.pool) out.push([slug, `${withJosa(who, '이', '가')} 매일 하나 골라 줘요${many(p.qty)}`]);
    if (p.kind === 'shards') for (const slug of SHARDS) out.push([slug, `${withJosa(who, '이', '가')} 별의조각과 바꿔 줘요${p.allTrainers ? ' · 그곳 트레이너를 모두 이긴 뒤' : ''}`]);
    if (p.kind === 'level') for (const slug of p.rewards) out.push([slug, `${who}에게 그날 말한 레벨의 포켓몬을 보여 주면 차례대로 줘요`]);
    if (p.kind === 'dex') for (const { slug, dex } of p.steps) out.push([slug, `${who}에게 ${dex === 'national' ? `환상의 포켓몬을 뺀, ${first ? `${regionShortKo(db)}에서 만날 수 있는` : '전국도감의 포켓몬'} 모두를` : `${regionOf(db).dexNameKo}의 포켓몬을`} 만난 도감을 보여 주면 줘요${dex === 'national' && !first ? ' · 전국 PC로 다른 지방 포켓몬도 데려와야 해요' : ''}`]);
    if (p.kind === 'press') for (const slug of [...PRESS_BALLS, 'heart-scale']) out.push([slug, `${who}에게 오늘 찾는 포켓몬을 보여 주면 줘요`]);
    if (p.kind === 'lottery') LOTTERY_PRIZES.forEach((slug, n) => { if (slug) out.push([slug, `${where} 복권 · 끝 ${n}자리가 맞으면`]); });
    if (p.kind === 'size') for (const { slug } of p.items) out.push([slug, `${who}에게 더 큰 ${withJosa(db.pokedex.species[p.key].nameKo, '을', '를')} 보여 줄 때마다 줘요`]);
    if (p.kind === 'trade') for (const { give: g } of tradeOptions(p)) if (g.heldItem) out.push([g.heldItem, `${withJosa(db.pokedex.species[g.key].nameKo, '이', '가')} 지니고 와요 · ${where} ${p.nameKo}의 교환`]);
  }
  return out;
}
