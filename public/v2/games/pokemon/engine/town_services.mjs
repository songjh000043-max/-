/**
 * The houses and shops of a region that need no rules of their own elsewhere: department store, underground passage, prize Pokémon, name rater,
 * radio quiz, … Everything about them is data (`data/<region>_facilities.json`); this module reads it and does the buying and giving.
 *
 * The file is read on its own (`loadFacilities`), unless the region's loader already put it in `db.facilities`. Pure ES module, no DOM.
 */
import { coinsOf, hasCoinCase } from './game_corner.mjs';
import { catchMon } from './looks.mjs';
import { withJosa } from './josa.mjs';
import { createMon, gainFriendship, healParty, learnOrReplaceMove, settleForms } from './pokemon.mjs';
import { ownOf, readJson, regionOf } from './region.mjs';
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
    loading.set(id, readJson(new URL(`../data/${id}_facilities.json`, import.meta.url).href).then((data) => {
      files.set(id, data);
      return data;
    }).catch((err) => {
      loading.delete(id);
      throw err;
    }));
  }
  return loading.get(id);
}

/** Is this condition of the story met (`gates` of the file: a stage, or `{ stage, item }` with an item, or one of a list, that has to be at hand)? No key = always. */
export function gateOpen(data, rs, key) {
  if (!key) return true;
  if (key === 'nationalDex' && hasNationalDex(rs)) return true;
  if (key === 'league' && rs.championCleared === true) return true;
  const gate = data.gates?.[key];
  const { stage, item } = gate?.stage ? gate : { stage: gate };
  return Boolean(stage) && (rs.completedStages || []).includes(stage) && (!item || [item].flat().some((slug) => heldOf(rs, slug) > 0));
}

/** Does the player stand at one of these places: on a road or in a dungeon (`stages`, never after flying away from it), or in a town (`towns`, `town` = the one around the player)? */
export const standsAt = (rs, town, { stages = [], towns = [] } = {}) => (!rs?.currentFlyId && stages.includes(rs?.stageId)) || Boolean(town && towns.includes(town.id));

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
export const cornerPrizes = (data, rs, shared = []) => (data.gameCorner?.prizes || []).filter((p) => gateOpen(data, rs, p.gate) && !shared.includes(p.slug));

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

/** Times the League was won: the entries of the Hall of Fame. */
export const hallWins = (rs) => (Array.isArray(rs?.hallOfFame) ? rs.hallOfFame.length : 0);

/** What the person says today: the first set whose condition holds (`wins` = that many entries in the Hall of Fame). */
export const houseLines = (data, rs, house) => house.lines.find((l) => gateOpen(data, rs, l.gate) && (!l.item || heldOf(rs, l.item) > 0) && hallWins(rs) >= (l.wins || 0))?.pages || house.lines.at(-1).pages;

/**
 * Houses with a button here: `{ town }` = in this town, `{ stage }` = on this road (`at`). A house whose books are another part of the file waits
 * for them, and one with `after` for that stage to be over (`done` = the completed ones): until then the door of the story leads there.
 */
export const housesAt = (data, { town = null, stage = null, done = [] }) => (data.houses || []).filter((h) => (h.at ? h.at === stage : Boolean(town) && h.town === town)
  && (!h.after || done.includes(h.after)) && (!h.booksFrom || data[h.booksFrom]?.books?.length));
/** What can be read in a house: `[{ id?, labelKo, pages }]`, its own or those of `booksFrom`. */
export const houseBooks = (data, house) => (house.booksFrom ? (data[house.booksFrom]?.books || []).map((b, i) => ({ ...b, labelKo: b.labelKo || `${b.floorKo ? `${b.floorKo}의 ` : ''}일지 ${i + 1}` })) : house.books || []);
/** A book with an `id` is remembered by the region (`onClear.readDiary`), any other one is only read. */
export const bookRead = (db, rs, book) => Boolean(book.id && rs?.[regionOf(db).id]?.diaries?.includes(book.id));
export function readBook(db, rs, book) {
  if (!book.id || bookRead(db, rs, book)) return false;
  ownOf(db).onClear?.readDiary?.(db, rs, book.id);
  return bookRead(db, rs, book);
}
/** A bath, a dance, a cup of tea: the whole party is well again, as often as wanted. */
export const restAt = (rs, house) => (house.heal ? (healParty(rs), true) : false);
/** The dolls on the shelf: one more with each entry in the Hall of Fame. */
export const dollsOf = (rs, house) => (house.dolls?.keys || []).slice(0, hallWins(rs));

/** What a shop has on its shelf: `items`, or the last of its `stages` that is open. */
export const shopItems = (data, rs, house) => (house.stages ? house.stages.filter((s) => gateOpen(data, rs, s.gate)).at(-1)?.items || house.stages[0].items : house.items || []);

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
  settleForms(mon);
  return { ok: true, mon, forgot: moveSlug };
}

/* ------------------------------------------------------------------ */
/* Moves for a fee, and move tutors                                    */
/* ------------------------------------------------------------------ */

/** What the move maniac takes for one move: any one of these. A Heart Scale where the house says nothing. */
const SCALE_FEE = Object.freeze([Object.freeze({ slug: 'heart-scale', qty: 1 })]);
export const remindFees = (house) => (house.fee?.length ? house.fee : SCALE_FEE);
export const feesHeld = (rs, house) => remindFees(house).filter((f) => heldOf(rs, f.slug) >= f.qty);

function takeItems(rs, slug, qty) {
  const left = heldOf(rs, slug) - qty;
  if (left > 0) rs.bag[slug] = left;
  else delete rs.bag[slug];
}
/** What a collector gives for one of `slug`; 0 for what is no relic. */
export const collectorPrice = (db, slug) => Number(db.items?.[slug]?.numbers?.collector_price) || 0;
/** Sells `qty` relics to a collector, for his own price. `{ ok, money }`, or `{ ok: false, reason }` with nothing changed. */
export function sellToCollector(db, rs, slug, qty = 1) {
  const price = collectorPrice(db, slug);
  if (!price) return { ok: false, reason: '수집가가 찾는 도구가 아니에요.' };
  if (rs.activeBattle && !rs.activeBattle.outcome) return { ok: false, reason: '배틀이 끝난 뒤에 할 수 있어요.' };
  if (!Number.isInteger(qty) || qty < 1 || heldOf(rs, slug) < qty) return { ok: false, reason: '가진 개수가 모자라요.' };
  takeItems(rs, slug, qty);
  rs.money = (Number(rs.money) || 0) + price * qty;
  return { ok: true, money: price * qty };
}

/* ------------------------------------------------------------------ */
/* The film studio                                                     */
/* ------------------------------------------------------------------ */

/** The studio is open and the player is there: `data.pokestar`. */
export const studioHere = (data, rs, town) => Boolean(data?.pokestar) && standsAt(rs, town, { stages: [data.pokestar.stage] })
  && (rs.devMode === true || (rs.completedStages || []).includes(data.pokestar.openAfter));
/** The end of a film by the moves played, one for each cut: a film always comes to its end. Returns `{ good, endKo, first }`; the first one is remembered. */
export function wrapFilm(db, data, rs, moves) {
  const { cuts, ends } = data.pokestar;
  const good = cuts.filter((cut, i) => cut.move === moves[i]).length;
  const { id } = regionOf(db);
  const first = rs[id]?.pokestarDone !== true;
  rs[id] = { ...rs[id], pokestarDone: true };
  return { good, endKo: ends[Math.min(good, ends.length - 1)], first };
}

/** Teaches `slug`, in place of the move at `slot` where four are known, and takes `qty` of the item `fee.slug` for it. Nothing is taken when it fails. */
function teachFor(db, rs, mon, slug, slot, fee) {
  if (rs.activeBattle && !rs.activeBattle.outcome) return { ok: false, reason: '배틀이 끝난 뒤에 할 수 있어요.' };
  if (fee && heldOf(rs, fee.slug) < fee.qty) return { ok: false, reason: `${withJosa(db.items[fee.slug]?.nameKo || fee.slug, '이', '가')} 모자라요.` };
  const res = learnOrReplaceMove(db, mon, slug, (mon.moves || []).length >= 4 ? slot : null);
  if (res.ok && fee) takeItems(rs, fee.slug, fee.qty);
  return res;
}
/** The move reminder for another fee than a Heart Scale. `moves` = what this Pokémon can remember (`getLearnablePastMoves`). */
export function remindForFee(db, rs, partyIdx, slug, slot, fee, moves) {
  const mon = rs.party?.[partyIdx];
  if (!mon || mon.isEgg || !moves.some((m) => m.slug === slug)) return { ok: false, reason: '그 기술은 떠올릴 수 없어요.' };
  const res = teachFor(db, rs, mon, slug, slot, fee);
  return res.ok ? { ...res, msg: `${withJosa(mon.nickname, '은', '는')} ${withJosa(db.moves[slug].nameKo, '을', '를')} 떠올렸다!` } : res;
}

/** Tutors to be met at this town or on this road now. */
export const tutorsAt = (data, rs, places) => (data?.tutors || []).filter((t) => places.includes(t.at) && gateOpen(data, rs, t.gate));

const taughtOf = (db, rs) => rs?.[regionOf(db).id]?.tutors;
/** Moves the tutors of the region taught at least once. Only counted: every one of them teaches as often as wanted. */
export const taughtMoves = (db, rs) => (Array.isArray(taughtOf(db, rs)) ? taughtOf(db, rs) : []);

/** Why this Pokémon learns nothing from the tutor ('' = it can). */
export function tutorBlock(db, rs, tutor, mon) {
  if (!mon || mon.isEgg) return '알이에요';
  if (!tutor.who.includes(String(mon.key))) return '배울 수 없어요';
  if ((mon.moves || []).some((m) => m.slug === tutor.move)) return '이미 알아요';
  const { lead, happiness } = tutor.need || {};
  if (lead && rs.party?.[0] !== mon) return '맨 앞에 있어야 해요';
  if (happiness && Number(mon.happiness ?? 70) < happiness) return `친밀도 ${Number(mon.happiness ?? 70)}/${happiness}`;
  return '';
}
/** The tutor gives the move for free; what is asked for (`need.item`) is taken only once it is learnt. */
export function learnFromTutor(db, data, rs, tutorId, partyIdx, slot = null) {
  const tutor = data?.tutors?.find((t) => t.id === tutorId);
  if (!tutor || !gateOpen(data, rs, tutor.gate)) return { ok: false, reason: '지금은 배울 수 없어요.' };
  const mon = rs.party?.[partyIdx];
  const reason = tutorBlock(db, rs, tutor, mon);
  if (reason) return { ok: false, reason: `${reason}.` };
  const { item, qty = 1 } = tutor.need || {};
  const res = teachFor(db, rs, mon, tutor.move, slot, item ? { slug: item, qty } : null);
  if (!res.ok) return res;
  const { id } = regionOf(db);
  rs[id] = { ...rs[id], tutors: [...new Set([...taughtMoves(db, rs), tutor.move])] };
  return { ...res, mon };
}

/** Fills `{key}` and `{key|은|는}` of a line. `josa` = withJosa. */
export const fillLine = (text, values, josa) => text.replace(/\{(\w+)(?:\|([^|}]*)\|([^}]*))?\}/g, (_, key, a, b) => (a === undefined ? values[key] : josa(values[key], a, b)));
