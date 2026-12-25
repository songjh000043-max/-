/**
 * The houses and shops of a region that need no rules of their own elsewhere: department store, underground passage, prize Pokémon, name rater,
 * radio quiz, … Everything about them is data (`data/<region>_facilities.json`); this module reads it and does the buying and giving.
 *
 * The file is read on its own (`loadFacilities`), unless the region's loader already put it in `db.facilities`. Pure ES module, no DOM.
 */
import { coinsOf, hasCoinCase } from './game_corner.mjs';
import { catchMon } from './looks.mjs';
import { createMon, gainFriendship } from './pokemon.mjs';
import { regionOf } from './region.mjs';
import { safariDateStamp } from './safari.mjs';
import { hasNationalDex, PARTY_CAPACITY, PC_BOX_CAPACITY, PC_BOX_COUNT, storeMonInPC } from './state.mjs';

const BAG_MAX = 999;
const files = new Map(); // region id → what was read
const loading = new Map();

/** Facilities of the region of `db`, null until they were read. */
export const facilitiesOf = (db) => db?.facilities || files.get(regionOf(db).id) || null;

/** Reads them once. A failed read is tried again with the next call. */
export function loadFacilities(db) {
  const ready = facilitiesOf(db);
  if (ready) return Promise.resolve(ready);
  const { id } = regionOf(db);
  if (!loading.has(id)) {
    loading.set(id, fetch(new URL(`../data/${id}_facilities.json`, import.meta.url)).then(async (res) => {
      if (!res.ok) throw new Error(`데이터를 불러오지 못했어요: ${id}_facilities.json`);
      files.set(id, await res.json());
      return files.get(id);
    }).catch((err) => {
      loading.delete(id);
      throw err;
    }));
  }
  return loading.get(id);
}

/** Is this condition of the story met (`gates` of the file)? No key = always. */
export function gateOpen(data, rs, key) {
  if (!key) return true;
  if (key === 'nationalDex' && hasNationalDex(rs)) return true;
  if (key === 'league' && rs.championCleared === true) return true;
  const stage = data.gates[key];
  return Boolean(stage) && (rs.completedStages || []).includes(stage);
}

export const heldOf = (rs, slug) => Number(rs?.bag?.[slug]) || 0;
export function giveItem(rs, slug, qty = 1) {
  if (heldOf(rs, slug) + qty > BAG_MAX) return false;
  rs.bag ??= {};
  rs.bag[slug] = heldOf(rs, slug) + qty;
  return true;
}

/** `{ ok, reason }` of taking money. */
function pay(rs, price) {
  if ((rs.money || 0) < price) return { ok: false, reason: '돈이 모자라요.' };
  rs.money -= price;
  return { ok: true };
}

/* ------------------------------------------------------------------ */
/* Department store                                                    */
/* ------------------------------------------------------------------ */

/** What a floor sells to this player now: `{ items, tms }`. */
export function floorStock(data, rs, floor) {
  const later = floor.later && gateOpen(data, rs, floor.later.gate) ? floor.later : {};
  return { items: [...(floor.items || []), ...(later.items || [])], tms: [...(floor.tms || []), ...(later.tms || [])] };
}

/* ------------------------------------------------------------------ */
/* Underground passage                                                 */
/* ------------------------------------------------------------------ */

/** Both brothers share the one haircut of the day. */
export const hairDone = (rs, now = Date.now()) => rs.massageStamp === safariDateStamp(now);

export function cutHair(under, rs, barberId, partyIdx, { now = Date.now(), rng = Math.random } = {}) {
  const barber = under.barbers.find((b) => b.id === barberId);
  const mon = rs.party?.[partyIdx];
  if (!barber || !mon || mon.isEgg) return { ok: false, reason: '다듬을 포켓몬을 골라 주세요.' };
  if (hairDone(rs, now)) return { ok: false, reason: barber.lines.closed };
  if (!pay(rs, barber.price).ok) return { ok: false, reason: barber.lines.poor };
  let roll = rng() * 100;
  const [base] = barber.odds.find(([, rate]) => (roll -= rate) < 0) || barber.odds.at(-1);
  const gained = gainFriendship(mon, base); // a Soothe Bell counts, 255 is the most
  rs.massageStamp = safariDateStamp(now);
  return { ok: true, mon, base, gained, textKo: under.moods[base] };
}

const isObject = (v) => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
/** Goods of the bargain counter bought today. */
export function bargainBought(rs, now = Date.now()) {
  const saved = rs.daily?.bargain;
  return isObject(saved) && saved.stamp === safariDateStamp(now) && Array.isArray(saved.items) ? saved.items : [];
}
/** Below the shelf price, above what a shop pays for it: nothing to earn by reselling. */
export const bargainPrice = (db, under, slug) => Math.floor(db.items[slug].buyPrice * under.bargain.rate);
export function buyBargain(db, under, rs, slug, { now = Date.now() } = {}) {
  if (!under.bargain.items.includes(slug)) return { ok: false, reason: '팔지 않는 도구예요.' };
  const items = bargainBought(rs, now);
  if (items.includes(slug)) return { ok: false, reason: under.bargain.soldOut };
  if (heldOf(rs, slug) >= BAG_MAX) return { ok: false, reason: '더 이상 담을 수 없어요.' };
  const paid = pay(rs, bargainPrice(db, under, slug));
  if (!paid.ok) return paid;
  giveItem(rs, slug);
  rs.daily = { ...(isObject(rs.daily) ? rs.daily : {}), bargain: { stamp: safariDateStamp(now), items: [...items, slug] } };
  return { ok: true };
}

/** An item of a house or counter at its own price (`prices`), or that of the shop. */
export function buyAt(db, rs, slug, qty, price = db.items[slug]?.buyPrice) {
  if (!(price > 0) || !(qty > 0)) return { ok: false, reason: '팔지 않는 도구예요.' };
  if (heldOf(rs, slug) + qty > BAG_MAX) return { ok: false, reason: '더 이상 담을 수 없어요.' };
  const paid = pay(rs, price * qty);
  if (paid.ok) giveItem(rs, slug, qty);
  return paid;
}

/* ------------------------------------------------------------------ */
/* Prizes                                                              */
/* ------------------------------------------------------------------ */

const roomForMon = (rs) => (rs.party || []).length < PARTY_CAPACITY || (rs.boxes || []).flat().filter(Boolean).length < PC_BOX_COUNT * PC_BOX_CAPACITY;
/** A Pokémon handed over: the party, or the PC. */
export function receive(db, rs, mon) {
  catchMon(db, rs, mon);
  if (rs.party.length < PARTY_CAPACITY) {
    rs.party.push(mon);
    return 'party';
  }
  storeMonInPC(rs, mon);
  return 'pc';
}

const prizeId = (p) => p.key || p.slug;
/** Prizes on show. `shared` = slugs the exchange of the Game Corner itself already has. */
export const cornerPrizes = (data, rs, shared = []) => data.gameCorner.prizes.filter((p) => gateOpen(data, rs, p.gate) && !shared.includes(p.slug));

export function takePrize(db, data, rs, id) {
  const prize = cornerPrizes(data, rs).find((p) => prizeId(p) === id);
  if (!prize) return { ok: false, reason: '지금은 없는 경품이에요.' };
  if (!hasCoinCase(rs)) return { ok: false, reason: '코인케이스가 없어요.' };
  if (coinsOf(rs) < prize.coins) return { ok: false, reason: '코인이 모자라요.' };
  if (prize.kind === 'item') {
    if (!giveItem(rs, prize.slug)) return { ok: false, reason: '더 이상 담을 수 없어요.' };
    rs.gameCorner.coins -= prize.coins;
    return { ok: true, prize };
  }
  if (!roomForMon(rs)) return { ok: false, reason: '지닌 포켓몬과 PC 박스가 모두 가득 찼어요.' };
  const mon = createMon(db, prize.key, prize.level, { originRegion: regionOf(db).id, metLocation: data.gameCorner.placeKo, metLevel: prize.level });
  rs.gameCorner.coins -= prize.coins;
  return { ok: true, prize, mon, storedIn: receive(db, rs, mon) };
}

/* ------------------------------------------------------------------ */
/* Houses                                                              */
/* ------------------------------------------------------------------ */

/** What the person says today: the first set whose condition holds. */
export const houseLines = (data, rs, house) => house.lines.find((l) => gateOpen(data, rs, l.gate) && (!l.item || heldOf(rs, l.item) > 0))?.pages || house.lines.at(-1).pages;

/** The present of a house is still there for the player. */
export const houseGift = (data, rs, house) => (house.gift && gateOpen(data, rs, house.gift.gate) && !heldOf(rs, house.gift.slug) ? house.gift : null);

const flagAt = (rs, path) => path.reduce((o, k) => o?.[k], rs) === true;
export const quizDone = (rs, quiz) => flagAt(rs, quiz.flag);
export function finishQuiz(rs, quiz) {
  let at = rs;
  for (const key of quiz.flag.slice(0, -1)) at = at[key] ??= {};
  at[quiz.flag.at(-1)] = true;
}

/** First Pokémon that could fight: the one whose heart is read. */
export const friendLead = (rs) => (rs.party || []).find((m) => m && !m.isEgg && m.hp > 0) || null;
export const friendLine = (house, mon) => house.steps.find((s) => Number(mon.happiness ?? 70) >= s.min).textKo;

/** Why the name rater leaves this name alone ('' = it may be changed). */
export const nameBlock = (mon) => (!mon || mon.isEgg ? '알이에요' : mon.ot ? '받은 포켓몬' : '');

/** Why nothing can be forgotten here ('' = it can): the last move always stays. */
export const forgetBlock = (mon) => (!mon || mon.isEgg ? '알이에요' : (mon.moves || []).length < 2 ? '기술이 하나뿐이에요' : '');

/** The move deleter: one move is gone for good, one of a hidden machine too. */
export function forgetMove(rs, partyIdx, moveSlug) {
  const mon = rs.party?.[partyIdx];
  const reason = forgetBlock(mon);
  if (reason) return { ok: false, reason: `${reason}.` };
  if (rs.activeBattle && !rs.activeBattle.outcome) return { ok: false, reason: '배틀이 끝난 뒤에 할 수 있어요.' };
  const at = mon.moves.findIndex((m) => m.slug === moveSlug);
  if (at < 0) return { ok: false, reason: '모르는 기술이에요.' };
  mon.moves.splice(at, 1);
  return { ok: true, mon, forgot: moveSlug };
}

/** Fills `{key}` and `{key|은|는}` of a line. `josa` = withJosa. */
export const fillLine = (text, values, josa) => text.replace(/\{(\w+)(?:\|([^|}]*)\|([^}]*))?\}/g, (_, key, a, b) => (a === undefined ? values[key] : josa(values[key], a, b)));
