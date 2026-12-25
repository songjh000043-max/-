/**
 * Resort Area (Platinum): the villa with its furniture and guests, the Ribbon Syndicate and the fishing pond.
 * Pure ES module, no DOM. Chance and time come in as `rng` / `now`; everything lives in `rs.resort`
 * (bought ribbons in `mon.ribbons`). It sits in an import cycle with state.mjs: use its values inside functions only.
 */
import { shinyRolls } from './charms.mjs';
import { createMon, giveWildItem } from './pokemon.mjs';
import { withJosa } from './josa.mjs';
import { safariDateStamp } from './safari.mjs';
import { DEFAULT_RIVAL_NAME, EV_TOTAL_MAX, STAT_KEYS } from './state.mjs';

export const RESORT_PLACE = '리조트에리어';

/** Shop order = price order. */
export const FURNITURE = Object.freeze([
  ['vase', '장식 꽃병', 5000],
  ['clock', '벽시계', 8000],
  ['plant', '관엽식물', 10000],
  ['shelf', '선반', 12000],
  ['teaset', '티세트', 15000],
  ['table', '테이블', 20000],
  ['carpet', '카펫', 25000],
  ['rug', '거실 러그', 30000],
  ['bookshelf', '책장', 35000],
  ['sofa', '소파', 40000],
  ['audio', '오디오', 50000],
  ['archlamp', '아치 조명', 60000],
  ['bed', '침대', 70000],
  ['tv', 'TV', 80000],
  ['guestset', '게스트 세트', 100000],
  ['bigsofa', '큰 소파', 120000],
  ['cabinet', '기념 진열장', 150000],
  ['statue', '포켓몬 조각상', 180000],
  ['chandelier', '샹들리에', 200000],
  ['piano', '그랜드피아노', 250000],
].map(([id, nameKo, price]) => Object.freeze({ id, nameKo, price })));
const FURNITURE_BY_ID = new Map(FURNITURE.map((f) => [f.id, f]));

/** Placed pieces needed for 1, 2 and 3 guests a day. */
export const GUEST_STEPS = Object.freeze([1, 5, 12]);
export const GUEST_FRIENDSHIP = 5;

/**
 * `gift`: 'friend' = the lead Pokémon grows fonder, a number = pocket money, `[item, qty]` = an item.
 * `fav`: the piece of furniture they remark on while it stands in the room.
 */
export const GUESTS = Object.freeze([
  { id: 'cynthia', nameKo: '난천', roleKo: '챔피언', sprite: 'trainers/champion_cynthia.png', gift: 'friend',
    lines: ['바닷바람이 좋은 곳이네. 네 포켓몬도 편안해 보여.', '다음에 만날 땐 또 얼마나 강해져 있을지 기대할게.'],
    fav: ['piano', '피아노 소리를 들으면 옛 신화가 떠오르곤 해.'] },
  { id: 'roark', nameKo: '강석', roleKo: '무쇠시티 관장', sprite: 'trainers/leader_roark.png', gift: ['stardust', 1],
    lines: ['바닷가 바위도 꽤 재미있더라. 이건 산책길에 주웠어.', '탄갱 먼지는 털고 왔으니까 걱정하지 마!'],
    fav: ['cabinet', '진열장에 화석도 놓으면 정말 근사할 거야.'] },
  { id: 'gardenia', nameKo: '유채', roleKo: '영원시티 관장', sprite: 'trainers/leader_gardenia.png', gift: ['lum-berry', 2],
    lines: ['햇볕이 잘 드는 방이네! 풀포켓몬이 좋아하겠어.', '이 열매 받아! 영원의숲에서 막 따 온 거야.'],
    fav: ['plant', '이 화분 잎이 반짝반짝해! 물을 잘 주고 있구나?'] },
  { id: 'maylene', nameKo: '자두', roleKo: '장막시티 관장', sprite: 'trainers/leader_maylene.png', gift: 'friend',
    lines: ['아침 훈련으로 해변을 열 바퀴 돌고 왔어요!', '저… 간식이 있으면 조금만 나눠 주실래요?'],
    fav: ['teaset', '와, 과자까지 있네요! 잘 먹겠습니다!'] },
  { id: 'wake', nameKo: '맥실러', roleKo: '들판시티 관장', sprite: 'trainers/leader_wake.png', gift: ['fresh-water', 3],
    lines: ['으하하! 바다가 코앞이라니 최고의 별장이군!', '목이 마르면 언제든 말하게! 물이라면 넉넉하다네!'],
    fav: ['tv', '이 TV로 내 레슬링 경기를 꼭 봐 주게나!'] },
  { id: 'fantina', nameKo: '멜리사', roleKo: '연고시티 관장', sprite: 'trainers/leader_fantina.png', gift: 3000,
    lines: ['오~ 정말 뷰티풀한 방이에요! 춤추고 싶어져요!', '멋진 초대의 답례예요. 메르시 보쿠~!'],
    fav: ['chandelier', '샹들리에가 반짝! 무대에 선 기분이에요~!'] },
  { id: 'byron', nameKo: '동관', roleKo: '운하시티 관장', sprite: 'trainers/leader_byron.png', gift: ['revive', 1],
    lines: ['으하하하! 튼튼하게 잘 지은 집이로구나!', '강석이 녀석도 이런 데서 좀 쉬어야 할 텐데 말이다.'],
    fav: ['statue', '오오, 이 조각상! 강철처럼 당당한 자세로군!'] },
  { id: 'candice', nameKo: '무청', roleKo: '선단시티 관장', sprite: 'trainers/leader_candice.png', gift: 'friend',
    lines: ['따뜻하다~! 선단시티랑은 완전 딴 세상이야!', '멋도 포켓몬도 기합이 중요해! 알지?'],
    fav: ['rug', '러그가 폭신폭신해! 여기서 뒹굴어도 돼?'] },
  { id: 'volkner', nameKo: '전진', roleKo: '물가시티 관장', sprite: 'trainers/leader_volkner.png', gift: 2000,
    lines: ['조용해서 좋군. 가끔은 이런 곳도 나쁘지 않아.', '대엽이 자꾸 바람 좀 쐬라고 해서 와 봤어.'],
    fav: ['audio', '이 오디오, 배선을 손보면 소리가 더 좋아질 거야.'] },
  { id: 'rowan', nameKo: '마박사', roleKo: '포켓몬 박사', sprite: 'trainers/rowan.png', gift: ['ultra-ball', 2],
    lines: ['으흠! 자네가 이런 집을 얻다니 나도 기쁘구먼.', '도감 조사는 쉬엄쉬엄 하게. 이건 연구에 보태고.'],
    fav: ['bookshelf', '좋은 책이 많군. 진화 연구서도 한 권 두게나.'] },
  { id: 'barry', nameKo: '라이벌', roleKo: '라이벌', sprite: 'trainers/rival.png', gift: 1000,
    lines: ['뭐야 뭐야! 이런 별장이 있으면 빨리 말했어야지!', '1분만 쉬고 다시 수행하러 갈 거야! 진짜야!'],
    fav: ['bigsofa', '이 소파, 뛰어들어도 돼? 벌써 뛰어들었지만!'] },
  { id: 'partner', nameKo: '빛나', roleKo: '박사님의 조수', sprite: 'trainers/dawn_pt.png', gift: ['hyper-potion', 1],
    lines: ['박사님 심부름 왔다가 들렀어! 바다가 정말 예뻐!', '모험하다 지치면 여기서 꼭 쉬어 가. 약속이야!'],
    fav: ['bed', '이런 침대라면 늦잠을 자 버릴 것 같아.'] },
].map(Object.freeze));
const GUEST_BY_ID = new Map(GUESTS.map((g) => [g.id, g]));
const LUCAS = Object.freeze({ nameKo: '광휘', sprite: 'trainers/lucas_pt.png' });

/** Every ribbon a Pokémon can show, in the order of `ui/resort/ribbons.png`. The first two are worked out, the others stored (`mon.ribbons`). */
export const RIBBONS = Object.freeze([
  { id: 'champion', nameKo: '챔피언 리본', descKo: '함께 포켓몬리그를 제패한 증표' },
  { id: 'effort', nameKo: '노력 리본', descKo: '더는 오르지 않을 만큼 노력한 증표' },
  { id: 'gorgeous', nameKo: '고저스리본', descKo: '화려하고 사치스러운 리본', price: 10000 },
  { id: 'royal', nameKo: '로열리본', descKo: '왕족의 기품이 감도는 리본', price: 100000 },
  { id: 'gorgeous-royal', nameKo: '고저스로열리본', descKo: '세상에서 가장 사치스러운 리본', price: 999999 },
  { id: 'alert', nameKo: '상쾌리본', descKo: '월요일, 정신이 번쩍 드는 이야기의 추억' },
  { id: 'shock', nameKo: '두근리본', descKo: '화요일, 가슴이 철렁하는 이야기의 추억' },
  { id: 'downcast', nameKo: '시무룩리본', descKo: '수요일, 조금 쓸쓸한 이야기의 추억' },
  { id: 'careless', nameKo: '깜빡리본', descKo: '목요일, 깜빡 실수한 이야기의 추억' },
  { id: 'relax', nameKo: '개운리본', descKo: '금요일, 피로가 풀리는 이야기의 추억' },
  { id: 'snooze', nameKo: '쿨쿨리본', descKo: '토요일, 잠이 솔솔 오는 이야기의 추억' },
  { id: 'smile', nameKo: '방긋리본', descKo: '일요일, 웃음이 나는 이야기의 추억' },
  { id: 'footprint', nameKo: '발자국리본', descKo: '트레이너와 마음이 통하는 발자국의 증표' },
].map(Object.freeze));
export const RIBBON_SHOP = Object.freeze(RIBBONS.filter((r) => r.price));

export const SPA_FRIENDSHIP = 30;
export const SPA_BATTLES = 5;
const HAPPINESS_MAX = 255;

/** Pond table of the 대단한낚싯대 in percent: 85 Magikarp (76 / 8 / 1), 10 Gyarados, 5 Golduck. */
export const POND_TABLE = Object.freeze([
  { id: 'normal', key: '129', rate: 76, minLv: 1, maxLv: 79 },
  { id: 'high', key: '129', rate: 8, minLv: 80, maxLv: 99 },
  { id: 'legend', key: '129', rate: 1, minLv: 100, maxLv: 100 },
  { id: 'gyarados', key: '130', rate: 10, minLv: 40, maxLv: 60 },
  { id: 'golduck', key: '55', rate: 5, minLv: 40, maxLv: 55 },
].map(Object.freeze));
/** The other two rods only ever pull out Magikarp here, at the levels of the original. */
const POND_BY_ROD = Object.freeze({
  old: Object.freeze([Object.freeze({ id: 'normal', key: '129', rate: 100, minLv: 3, maxLv: 15 })]),
  good: Object.freeze([Object.freeze({ id: 'normal', key: '129', rate: 100, minLv: 10, maxLv: 35 })]),
  super: POND_TABLE,
});

/* ------------------------------------------------------------------ */
/* Save shape                                                          */
/* ------------------------------------------------------------------ */

const isObject = (v) => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
const text = (v) => (typeof v === 'string' ? v : '');
const idList = (raw, known) => [...new Set((Array.isArray(raw) ? raw : []).filter((id) => known.has(id)))];

/** Bought ribbons of one Pokémon: unique ids, always a new array. */
export function normalizeRibbons(raw) {
  return [...new Set((Array.isArray(raw) ? raw : []).filter((id) => typeof id === 'string' && id))];
}

/** Always a new, detached object; safe with missing or broken values. */
export function normalizeResort(raw) {
  const r = isObject(raw) ? raw : {};
  const furnitureOwned = idList(r.furnitureOwned, FURNITURE_BY_ID);
  const battles = Math.floor(Number(r.spaBattles));
  const fish = isObject(r.hooked) && POND_TABLE.some((p) => p.key === r.hooked.key) && r.hooked.level >= 1
    && isObject(r.hooked.stats) && Array.isArray(r.hooked.moves) ? structuredClone(r.hooked) : null;
  return {
    villaOwned: r.villaOwned === true,
    furnitureOwned,
    furniturePlaced: idList(r.furniturePlaced, FURNITURE_BY_ID).filter((id) => furnitureOwned.includes(id)),
    /** Day the guest fields belong to; `guestSalt` is only set by the developer's redraw. */
    guestDay: text(r.guestDay),
    guestSalt: text(r.guestSalt),
    /** Guests who already left something today. */
    guestThanked: idList(r.guestThanked, GUEST_BY_ID),
    spaDay: text(r.spaDay),
    /** Battles fought since the last spa visit. */
    spaBattles: battles > 0 ? Math.min(SPA_BATTLES, battles) : 0,
    /** A Pokémon on the hook whose battle has not started: closing or reloading cannot redraw it. */
    hooked: fish,
  };
}

function resortOf(rs) {
  if (!isObject(rs.resort) || !Array.isArray(rs.resort.furnitureOwned)) rs.resort = normalizeResort(rs.resort);
  return rs.resort;
}

/** Why the Resort's houses are closed (`''` = open). */
export function resortLock(rs, dev = false) {
  return dev || rs?.championCleared === true ? '' : '포켓몬리그 챔피언이 되면 열려요.';
}

const no = (reason) => ({ ok: false, reason });
const POOR = '돈이 부족해요.';

function pay(rs, price, dev) {
  if (dev) return true;
  if (!(Number(rs.money) >= price)) return false;
  rs.money -= price;
  return true;
}

/* ------------------------------------------------------------------ */
/* Villa                                                               */
/* ------------------------------------------------------------------ */

/** The first visit hands over the keys. True = just received. */
export function claimVilla(rs) {
  const r = resortOf(rs);
  if (r.villaOwned) return false;
  r.villaOwned = true;
  return true;
}

/** Buys a piece; it is put in its place at once. */
export function buyFurniture(rs, id, { dev = false } = {}) {
  const item = FURNITURE_BY_ID.get(id);
  const r = resortOf(rs);
  if (!item) return no('없는 가구예요.');
  if (r.furnitureOwned.includes(id)) return no('이미 가지고 있는 가구예요.');
  if (!pay(rs, item.price, dev)) return no(POOR);
  r.furnitureOwned.push(id);
  r.furniturePlaced.push(id);
  return { ok: true, item };
}

export function toggleFurniture(rs, id) {
  const r = resortOf(rs);
  if (!r.furnitureOwned.includes(id)) return no('아직 없는 가구예요.');
  const placed = !r.furniturePlaced.includes(id);
  r.furniturePlaced = placed ? [...r.furniturePlaced, id] : r.furniturePlaced.filter((x) => x !== id);
  return { ok: true, placed, item: FURNITURE_BY_ID.get(id) };
}

export const guestCount = (placed) => GUEST_STEPS.filter((n) => placed >= n).length;

/** The same `seed` text always gives the same order, so a guest never swaps out when furniture is added. */
function guestOrder(seed) {
  let h = 2166136261;
  for (const ch of String(seed)) h = Math.imul(h ^ ch.codePointAt(0), 16777619) >>> 0;
  const next = () => {
    h = (h + 0x6d2b79f5) >>> 0;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const out = GUESTS.map((g) => g.id);
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(next() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

function syncGuestDay(r, now) {
  const today = safariDateStamp(now);
  if (r.guestDay === today) return;
  r.guestDay = today;
  r.guestSalt = '';
  r.guestThanked = [];
}

/** Dawn visits a boy, Lucas visits a girl. */
export function guestInfo(rs, id) {
  const base = GUEST_BY_ID.get(id);
  const girl = ['f', 'female', 'girl'].includes(String(rs?.playerGender || '').toLowerCase());
  if (id === 'barry') return { ...base, nameKo: rs?.rivalName || DEFAULT_RIVAL_NAME };
  return id === 'partner' && girl ? { ...base, ...LUCAS } : base;
}

/** Today's guests, in the order they came: `{ …guest, lines, thanked }`. */
export function todaysGuests(rs, now = Date.now()) {
  const r = resortOf(rs);
  syncGuestDay(r, now);
  const order = guestOrder(`${r.guestDay}|villa|${r.guestSalt}`);
  return order.slice(0, guestCount(r.furniturePlaced.length)).map((id) => {
    const g = guestInfo(rs, id);
    const fav = r.furniturePlaced.includes(g.fav[0]) ? [g.fav[1]] : [];
    return { ...g, lines: [...g.lines, ...fav], thanked: r.guestThanked.includes(id) };
  });
}

/** Developer mode: other guests today, each with a fresh gift. */
export function rerollGuests(rs, { now = Date.now(), rng = Math.random } = {}) {
  const before = todaysGuests(rs, now).map((g) => g.id).join();
  const r = resortOf(rs);
  for (let i = 0; i < 20; i += 1) {
    r.guestSalt = String(Math.floor(rng() * 1e9));
    if (!before || todaysGuests(rs, now).map((g) => g.id).join() !== before) break;
  }
  r.guestThanked = [];
}

const addFriendship = (mon, n) => {
  const before = Number(mon.happiness ?? 70);
  mon.happiness = Math.max(before, Math.min(HAPPINESS_MAX, before + n));
  return mon.happiness - before;
};

/** The thank-you of one of today's guests, once a day each. */
export function thankGuest(db, rs, id, { now = Date.now() } = {}) {
  const guest = todaysGuests(rs, now).find((g) => g.id === id);
  if (!guest) return no('지금은 별장에 없는 손님이에요.');
  if (guest.thanked) return no('오늘은 이미 선물을 받았어요.');
  resortOf(rs).guestThanked.push(id);
  let gift = guest.gift;
  if (gift === 'friend') {
    const lead = (rs.party || []).find((m) => m && !m.isEgg);
    const gained = lead ? addFriendship(lead, GUEST_FRIENDSHIP) : 0;
    if (gained) return { ok: true, mon: lead, gained, msg: `${withJosa(lead.nickname, '과', '와')} 조금 더 친해졌어요!` };
    gift = 1000;
  }
  if (typeof gift === 'number') {
    rs.money = Number(rs.money || 0) + gift;
    return { ok: true, money: gift, msg: `용돈 ${gift.toLocaleString('ko-KR')}원을 받았어요!` };
  }
  const [slug, qty] = gift;
  if (!isObject(rs.bag)) rs.bag = {};
  rs.bag[slug] = Number(rs.bag[slug] || 0) + qty;
  const nameKo = db.items[slug].nameKo;
  return { ok: true, slug, qty, msg: `${qty > 1 ? `${nameKo} ${qty}개를` : withJosa(nameKo, '을', '를')} 받았어요!` };
}

/* ------------------------------------------------------------------ */
/* Ribbons                                                             */
/* ------------------------------------------------------------------ */

const evTotal = (mon) => STAT_KEYS.reduce((sum, k) => sum + (Number(mon?.evs?.[k]) || 0), 0);
const inHall = (rs, uid) => Boolean(uid) && (Array.isArray(rs?.hallOfFame) ? rs.hallOfFame : [])
  .some((entry) => (Array.isArray(entry) ? entry : entry?.party || []).some((m) => m?.uid === uid));

/** Ribbons of a Pokémon in `RIBBONS` order: earned ones are worked out, bought and given ones are read. */
export function ribbonsOf(rs, mon) {
  if (!mon || mon.isEgg) return [];
  const own = Array.isArray(mon.ribbons) ? mon.ribbons : [];
  return RIBBONS.filter((r) => (r.id === 'champion' ? inHall(rs, mon.uid)
    : r.id === 'effort' ? evTotal(mon) >= EV_TOTAL_MAX : own.includes(r.id)));
}

const printCount = (rs) => Object.values(rs?.frontier?.prints || {}).filter((p) => p === 'silver' || p === 'gold').length;

/** Ribbon Syndicate door: party ribbons + commemorative prints, at least one, champions only. */
export function syndicateEntry(rs, dev = false) {
  const ribbons = (rs.party || []).reduce((sum, m) => sum + ribbonsOf(rs, m).length, 0);
  const prints = printCount(rs);
  const count = ribbons + prints;
  const lock = resortLock(rs, dev);
  return { ok: dev || (!lock && count >= 1), count, ribbons, prints, reason: lock || (count || dev ? '' : '리본이 하나도 없어요.') };
}

/** Puts an unsold ribbon on a party Pokémon: `{ ok, mon, ribbon }`. */
export function giveRibbon(rs, partyIdx, id) {
  const ribbon = RIBBONS.find((r) => r.id === id);
  const mon = rs?.party?.[partyIdx];
  if (!ribbon || !mon || mon.isEgg) return no('리본을 달아 줄 포켓몬을 골라 주세요.');
  if (normalizeRibbons(mon.ribbons).includes(id)) return no('이미 달고 있는 리본이에요.');
  mon.ribbons = [...normalizeRibbons(mon.ribbons), id];
  return { ok: true, mon, ribbon };
}

export function buyRibbon(rs, partyIdx, id, { dev = false } = {}) {
  const ribbon = RIBBON_SHOP.find((r) => r.id === id);
  const mon = rs.party?.[partyIdx];
  if (!ribbon) return no('팔지 않는 리본이에요.');
  if (!syndicateEntry(rs, dev).ok) return no('아직 들어갈 수 없어요.');
  if (!mon || mon.isEgg) return no('리본을 달아 줄 포켓몬을 골라 주세요.');
  if (normalizeRibbons(mon.ribbons).includes(id)) return no('이미 달고 있는 리본이에요.');
  if (!pay(rs, ribbon.price, dev)) return no(POOR);
  mon.ribbons = [...normalizeRibbons(mon.ribbons), id];
  return { ok: true, mon, ribbon };
}

/* ------------------------------------------------------------------ */
/* Spa                                                                 */
/* ------------------------------------------------------------------ */

/** Open once a day, and again after five battles (won, lost or ended by a catch). */
export function spaState(rs, { dev = false, now = Date.now() } = {}) {
  const r = resortOf(rs);
  const used = r.spaDay === safariDateStamp(now);
  const left = used ? Math.max(0, SPA_BATTLES - r.spaBattles) : 0;
  return { ready: dev || left === 0, left: dev ? 0 : left };
}

export function useSpa(rs, partyIdx, { dev = false, now = Date.now() } = {}) {
  const mon = rs.party?.[partyIdx];
  if (!syndicateEntry(rs, dev).ok) return no('아직 들어갈 수 없어요.');
  if (!mon || mon.isEgg) return no('스파를 받을 포켓몬을 골라 주세요.');
  if (!spaState(rs, { dev, now }).ready) return no('지금은 스파를 정리하고 있어요.');
  if (Number(mon.happiness ?? 70) >= HAPPINESS_MAX) return no('이미 더없이 친한 사이예요.');
  const gained = addFriendship(mon, SPA_FRIENDSHIP);
  Object.assign(resortOf(rs), { spaDay: safariDateStamp(now), spaBattles: 0 });
  return { ok: true, mon, gained };
}

/** `n` battles were fought to the end. */
export function countSpaBattles(rs, n = 1) {
  const r = resortOf(rs);
  if (r.spaDay) r.spaBattles = Math.min(SPA_BATTLES, r.spaBattles + Math.max(0, Math.floor(Number(n) || 0)));
}

/* ------------------------------------------------------------------ */
/* Pond                                                                */
/* ------------------------------------------------------------------ */

/** One draw from the pond: `{ id, key, level }`. */
export function rollPond(rng = Math.random, rod = 'super') {
  const table = POND_BY_ROD[rod];
  let at = rng() * table.reduce((sum, p) => sum + p.rate, 0);
  const row = table.find((p) => (at -= p.rate) < 0) || table[0];
  return { id: row.id, key: row.key, level: row.minLv + Math.floor(rng() * (row.maxLv - row.minLv + 1)) };
}

/** Pulls in the line. What hangs on it is saved in `rs.resort.hooked` until its battle starts; it cannot be redrawn. */
export function castLine(db, rs, { rng = Math.random, legend = false, rod = 'super' } = {}) {
  const r = resortOf(rs);
  if (r.hooked && !legend) return r.hooked;
  const roll = legend ? { key: '129', level: 100 } : rollPond(rng, rod);
  r.hooked = giveWildItem(db, createMon(db, roll.key, roll.level, { metLocation: RESORT_PLACE, metLevel: roll.level, shinyRolls: shinyRolls(rs) }), rs);
  return r.hooked;
}

/** Takes the Pokémon off the hook, right after its battle started. */
export function landFish(rs) {
  resortOf(rs).hooked = null;
}

export const isLegendKarp = (mon) => mon?.key === '129' && mon.level === 100;

/* ------------------------------------------------------------------ */
/* Trainer card                                                        */
/* ------------------------------------------------------------------ */

/** `null` until the villa belongs to the player or a Pokémon wears a ribbon. */
export function resortSummary(rs) {
  const r = isObject(rs?.resort) ? rs.resort : {};
  const mons = [...(rs?.party || []), ...(rs?.boxes || []).flat()].filter(Boolean);
  const ribbons = mons.reduce((sum, m) => sum + ribbonsOf(rs, m).length, 0);
  if (!r.villaOwned && !ribbons) return null;
  return { villa: r.villaOwned === true, placed: r.furniturePlaced?.length || 0, total: FURNITURE.length, ribbons };
}
