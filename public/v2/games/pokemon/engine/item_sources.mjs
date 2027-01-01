/**
 * Where every item comes from, read off the very data and constants that hand the items out: shop stock,
 * road items, stage rewards, facilities. Pure, no DOM. Nothing found = no lines (the Pokédex writes 미발견).
 */
import { berryFieldLines } from './berries.mjs';
import { MEISTER_GIFT, MEISTER_TRADE } from './battlezone.mjs';
import { bpShop, placeKo } from './frontier.mjs';
import { goodsEver } from './exchange.mjs';
import { BONUS_HIDDEN_ITEMS } from './finds.mjs';
import { gameCornerLines } from './game_corner.mjs';
import { GRACIDEA } from './gifts.mjs';
import { HONEY_COMMON, HONEY_PRICE, HONEY_RARE, honeyTrees, MUNCHLAX_KEY } from './honey.mjs';
import { withJosa } from './josa.mjs';
import { machineCatalog, TM_PRICE } from './machines.mjs';
import { peopleItemLines } from './people.mjs';
import { GUESTS, POND_TABLE, RESORT_PLACE } from './resort.mjs';
import { configOf, firstRegionId, hasFeature, ownOf, regionById, regionOf } from './region.mjs';
import { safariHabitats, safariPlace } from './safari.mjs';
import { FREE_BERRIES, getStage, LEAGUE_PRIZE, MART_BONUS, onSale } from './story.mjs';
import { COURSES, TOWER_KIND } from './trainer_tower.mjs';
import { EXPLORER_KIT, TRADE_ROWS, TREASURES, slugOf } from './underground.mjs';
import { wildPool } from './wild.mjs';

/* ------------------------------------------------------------------ */
/* Shop stock (the shops sell from these same lists)                   */
/* ------------------------------------------------------------------ */

export const HERB_STOCK = Object.freeze(['energy-powder', 'energy-root', 'heal-powder', 'revival-herb']);

/** Department store: `[floor, label, slugs]`, unless the region has its own (`config.departmentStore.floors`); `deptStock` adds the goods that are chosen by kind. */
export const DEPT_FLOORS = Object.freeze([
  ['1F', '기본', ['poke-ball', 'great-ball', 'ultra-ball', 'heal-ball', 'net-ball', 'nest-ball', 'dive-ball', 'dusk-ball', 'quick-ball', 'repeat-ball', 'timer-ball', 'luxury-ball', 'potion', 'super-potion', 'hyper-potion', 'full-heal', 'revive', 'escape-rope', 'repel', 'super-repel', 'max-repel', 'poke-doll']],
  ['2F', '배틀 · 회복', ['x-attack', 'x-defense', 'x-sp-atk', 'x-sp-def', 'x-speed', 'x-accuracy', 'dire-hit', 'guard-spec', 'max-potion', 'full-restore', 'max-revive', 'ether', 'max-ether', 'elixir']],
  ['3F', '기술머신 · 타입 강화', ['silk-scarf', 'charcoal', 'mystic-water', 'miracle-seed', 'magnet', 'never-melt-ice', 'black-belt', 'poison-barb', 'soft-sand', 'sharp-beak', 'spell-tag', 'dragon-fang', 'black-glasses']],
  ['4F', '영양제 · 진화 도구', ['hp-up', 'protein', 'iron', 'calcium', 'zinc', 'carbos', 'fresh-start-mochi', 'ability-capsule', 'bottle-cap', 'gold-bottle-cap']],
  ['5F', '음료 자판기', ['fresh-water', 'soda-pop', 'lemonade']],
  ['B1F', '명물 · 민트 · 포핀', ['lava-cookie', 'figy-berry', 'wiki-berry', 'mago-berry', 'aguav-berry', 'iapapa-berry']],
]);
export const TM_FLOOR = '3F';
/** The floor of the region's department store that sells TMs (`5F`), '' when none does. A store kept in the facilities file tells it by its `tms`. */
export const machineFloor = (db) => (db.facilities ? db.facilities.departmentStore?.floors?.find((f) => f.tms?.length)?.id || '' : TM_FLOOR);
export const deptFloors = (db) => configOf(db).departmentStore?.floors || DEPT_FLOORS;
const DEPT_EXTRA = {
  '3F': (item) => item.numbers?.arceus_type,
  '4F': (item) => item.evoItem,
  B1F: (item) => item.mint,
};

/** `rs`: only what is sold to this player now; without it the whole shelf. */
export function deptStock(db, floor, rs = null) {
  const slugs = deptFloors(db).find(([f]) => f === floor)?.[2] || [];
  const extra = DEPT_EXTRA[floor] ? Object.values(db.items).filter(DEPT_EXTRA[floor]).map((item) => item.slug) : [];
  return [...new Set([...slugs, ...extra])].filter((slug) => !rs || onSale(db.items[slug], rs));
}

export const flowerStock = (db) => FREE_BERRIES.filter((slug) => Number(db?.items?.[slug]?.buyPrice) > 0);

/* ------------------------------------------------------------------ */
/* Names and the full list                                             */
/* ------------------------------------------------------------------ */

export function itemNameKo(db, slug) {
  const move = String(slug).startsWith('tm-') && db?.moves?.[slug.slice(3)];
  return move ? `기술머신 「${move.nameKo}」` : db?.items?.[slug]?.nameKo || slug;
}

/** Everything the item dex lists: the items, the TMs (`tm-<move>`) and the HMs (`hm-<id>`). */
export function allDexItems(db) {
  // `distributionOnly`: known to the rules, handed out nowhere, so nobody is told of it.
  const tms = [...machineCatalog(db)].map((slug) => ({ slug: `tm-${slug}`, nameKo: db.moves[slug].nameKo, pocket: 'tms', move: db.moves[slug] }))
    .sort((a, b) => a.nameKo.localeCompare(b.nameKo, 'ko'));
  const hms = (db.rules?.hms || []).map((hm) => ({ slug: `hm-${hm.id}`, nameKo: hm.nameKo, pocket: 'hms', effectKo: hm.fieldEffectKo, move: db.moves[hm.id] || null }));
  return [...Object.values(db.items).filter((item) => !item.distributionOnly), ...tms, ...hms];
}

/* ------------------------------------------------------------------ */
/* Index                                                               */
/* ------------------------------------------------------------------ */

const won = (n) => `${Number(n).toLocaleString('ko-KR')}원`;
const many = (qty) => (qty > 1 ? ` (${qty}개)` : '');

function stageLine(stage, clear) {
  const place = stage.locationKo || stage.nameKo;
  const boss = stage.boss?.nameKo;
  if (stage.type === 'gym' && boss) return `${place} 체육관을 이기면 ${withJosa(boss, '이', '가')} 줘요`;
  if (boss) return `${place}에서 ${boss}에게 이기면 받아요`;
  const wild = stage.wildBoss?.nameKo?.replace(/\(.*\)/, '');
  const later = stage.postgame ? ' · 챔피언 이후' : '';
  if (wild && clear) return `${place}에서 ${withJosa(wild, '과', '와')}의 만남을 마치면 받아요${later}`;
  if (wild) return `${place}에서 ${withJosa(wild, '을', '를')} 만나기 전에 받아요${later}`;
  return `${place}에서 이야기를 진행하면 받아요${later}`;
}

/** The stage as each of its variants makes it (`variants.map`), itself first: what is handed out or met can hang on a choice. */
const everyForm = (stage) => [stage, ...Object.values(stage.variants?.map || {}).map((v) => ({ ...stage, ...v }))];

/** Where each species is met in the wild, by place name. */
function wildPlaces(db) {
  const at = new Map();
  const put = (key, place) => {
    if (!at.has(String(key))) at.set(String(key), new Set());
    at.get(String(key)).add(place);
  };
  for (const p of [...(db.story?.stages || []), ...Object.values(db.world?.towns || {})]) {
    const { swarms = [], radar = {} } = p.encounters || {};
    const rows = [...wildPool(p), ...swarms.flatMap((s) => s.pool), ...Object.values(radar).flat()];
    for (const e of rows) if (!(e.rate <= 0)) put(e.key, p.locationKo || p.nameKo);
    // The Pokémon a stage is about holds what its species holds.
    for (const f of everyForm(p)) if (f.wildBoss?.catchable) put(f.wildBoss.key, f.locationKo || f.nameKo);
  }
  if (hasFeature(db, 'safari')) for (const { key } of safariHabitats(db)) put(key, safariPlace(db));
  if (hasFeature(db, 'resort')) for (const { key } of POND_TABLE) put(key, `${RESORT_PLACE} 연못`);
  if (honeyTrees(db).length) for (const key of [...HONEY_COMMON.map(([k]) => k), ...HONEY_RARE.map(([k]) => k), MUNCHLAX_KEY]) put(key, '달콤한꿀을 바른 나무');
  return at;
}

const few = (names, max, unit) => (names.length > max ? `${names.slice(0, max).join('·')} 등 ${names.length}${unit}` : names.join('·'));
const OFTEN = { always: '늘', common: '자주', rare: '가끔' };

/** Items wild Pokémon hold: one line for each item and how often, with a few of the species and places. */
function addWildHeld(db, add) {
  const at = wildPlaces(db);
  const rows = new Map();
  for (const sp of Object.values(db.pokedex.species)) {
    const places = at.get(String(sp.key));
    if (!sp.heldItems || !places) continue;
    const { common, rare } = sp.heldItems;
    for (const [slug, often] of common === rare ? [[common, 'always']] : [[common, 'common'], [rare, 'rare']]) {
      if (!slug) continue;
      const id = `${slug}|${often}`;
      if (!rows.has(id)) rows.set(id, { slug, often, names: [], places: new Set() });
      rows.get(id).names.push(sp.nameKo);
      for (const p of places) rows.get(id).places.add(p);
    }
  }
  for (const { slug, often, names, places } of rows.values()) {
    add(slug, `야생 ${withJosa(few(names, 2, '종'), '이', '가')} ${OFTEN[often]} 지니고 있어요 · ${few([...places], 3, '곳')}`);
  }
}

/** Pickup: the levels at which an item of `rules.pickup` can turn up. */
function addPickup(db, add) {
  const table = db.rules?.pickup;
  if (!table) return;
  const line = (slug, i, reach) => {
    const lo = Math.max(0, i - reach) * 10 + 1;
    const hi = Math.min(9, i) * 10 + 10;
    if (lo <= 100) add(slug, `픽업 특성의 포켓몬이 배틀 뒤에 가끔 주워 와요 · Lv.${lo}~${hi}`);
  };
  table.common.forEach((slug, i) => line(slug, i, table.below.length - 1));
  table.rare.forEach((slug, i) => line(slug, i, 1));
}

const LATER = { league: '챔피언이 된 뒤부터', nationalDex: '전국도감을 받은 뒤부터' };
const laterKo = (gate) => (gate ? LATER[gate] || '이야기를 더 진행한 뒤부터' : '');

/** The shops of a region with a facilities file: store, underground passage, houses, prizes and the counters of the Pokéathlon Dome. */
function addFacilities(db, add) {
  const { departmentStore: store, undergroundPath: under, gameCorner, houses = [], apricorn, bugContest: contest, alphRuins: ruins, sootGlass: glass, trickHouse: maze } = db.facilities;
  const line = (...parts) => parts.filter(Boolean).join(' · ');
  const townKo = (id) => Object.values(db.world?.towns || {}).find((t) => t.id === id)?.nameKo || '';
  const priceOf = (slug) => (slug.startsWith('tm-') ? TM_PRICE : db.items[slug]?.buyPrice);
  for (const floor of store?.floors || []) for (const [part, gate] of [[floor, ''], [floor.later || {}, floor.later?.gate]]) {
    for (const slug of [...(part.items || []), ...(part.tms || [])]) add(slug, line(`${store.placeKo} ${floor.id}`, laterKo(gate), won(priceOf(slug))));
  }
  if (under) {
    for (const shop of [under.herb, under.tools]) for (const slug of shop.items) add(slug, line(`${under.placeKo} ${shop.nameKo}`, won(priceOf(slug))));
    for (const slug of under.bargain.items) add(slug, line(`${under.placeKo} ${under.bargain.nameKo}`, '하루에 하나', won(Math.floor(priceOf(slug) * under.bargain.rate))));
  }
  for (const h of houses) {
    for (const slug of h.items || []) add(slug, line(h.title, won(h.prices?.[slug] ?? priceOf(slug))));
    for (const slug of h.tms || []) add(slug, line(h.title, won(TM_PRICE)));
    if (h.gift) add(h.gift.slug, line(`${townKo(h.town)} ${h.label}에서 받아요`, laterKo(h.gift.gate)));
  }
  for (const g of glass?.goods || []) add(g.slug, line(`${glass.placeKo} ${glass.titleKo}`, `화산재 ${g.grams.toLocaleString('ko-KR')}g`));
  for (const room of maze?.rooms || []) for (const [slug] of room.prizes) add(slug, `${maze.titleKo} ${withJosa(room.nameKo, '을', '를')} 풀면 받아요`);
  for (const p of gameCorner?.prizes || []) if (p.kind === 'item' && p.gate) add(p.slug, line('게임코너 경품', laterKo(p.gate), `${p.coins.toLocaleString('ko-KR')}코인`));
  const ap = (n) => `${n.toLocaleString('ko-KR')}포인트`;
  for (const r of db.pokeathlon?.shop || []) add(r.slug, line('포켓슬론돔 슬론숍', r.national ? LATER.nationalDex : '', ap(r.ap), r.daily ? `하루에 ${r.daily}개` : ''));
  const trees = Object.values(apricorn?.trees || {}).flat();
  for (const [color, ball] of Object.entries(apricorn?.balls || {})) {
    const fruit = `${color}-apricorn`;
    add(fruit, `규토리나무에서 따요 · ${few([...new Set(trees.filter((t) => t.color === fruit).map((t) => t.placeKo))], 3, '곳')}`);
    add(ball, `${townKo(apricorn.town)} 강집에게 ${withJosa(itemNameKo(db, fruit), '을', '를')} 맡기면 만들어 줘요`);
  }
  if (contest) {
    const { first, firstNational, second, third, rest } = contest.prizes;
    add(contest.ball, `${contest.placeKo} 곤충채집 대회에 나가면 받아서 그 안에서만 써요`);
    for (const slug of new Set([...first, ...firstNational])) add(slug, line(`${contest.placeKo} 곤충채집 대회 1등`, first.includes(slug) ? '' : LATER.nationalDex));
    for (const [slug, rank] of [[second, '2등'], [third, '3등'], [rest, '참가상']]) add(slug, `${contest.placeKo} 곤충채집 대회 ${rank}`);
  }
  if (ruins) {
    for (const room of ruins.rooms) for (const slug of room.items) add(slug, `${ruins.placeKo} ${room.nameKo} 석실의 숨은 방에 있어요`);
    for (const f of ruins.fossils) add(f.item, `${ruins.placeKo}의 바위를 깨면 가끔 나와요`);
    add(ruins.note, `${ruins.placeKo} 연구소에서 받아요`);
  }
  if (hasFeature(db, TOWER_KIND)) for (const [course, slugs] of Object.entries(db.facilities[TOWER_KIND]?.prizes || {})) {
    for (const slug of slugs) add(slug, `${db.facilities[TOWER_KIND].placeKo} · ${COURSES[course].nameKo} 상품`);
  }
  for (const r of db.pokeathlon?.vending || []) add(r.slug, line('포켓슬론돔 자동판매기', ap(r.ap)));
  addHollows(db, add);
  addSights(db, add);
}

/** What lies in a hidden hollow, the same in all of them (`THINGS` of hollow.mjs). */
export const HOLLOW_THINGS = Object.freeze([
  'poke-ball', 'great-ball', 'ultra-ball', 'potion', 'super-potion', 'hyper-potion', 'repel', 'super-repel', 'max-repel', 'pp-up', 'pp-max', 'rare-candy',
  'red-shard', 'blue-shard', 'yellow-shard', 'green-shard', 'tiny-mushroom', 'big-mushroom', 'growth-mulch', 'damp-mulch', 'stable-mulch', 'gooey-mulch',
]);
function addHollows(db, add) {
  const { places = [] } = db.facilities.hiddenHollows || {};
  if (!places.length) return;
  for (const slug of HOLLOW_THINGS) add(slug, '은혈을 살펴보면 가끔 나와요');
  const at = new Map();
  for (const p of places) for (const slug of p.stones || []) at.set(slug, (at.get(slug) || new Set()).add(placeNameOf(db, p.placeId)));
  for (const [slug, names] of at) add(slug, `은혈을 살펴보면 드물게 나와요 · ${few([...names], 3, '곳')}`);
}
const placeNameOf = (db, id) => getStage(db, id)?.locationKo || getStage(db, id)?.nameKo || id;

/** The towers, the avenue and the sea ruins of a region: prizes, goods and what waits at the very end. */
function addSights(db, add) {
  const { tower, avenue, abyssalRuins: ruins } = db.facilities;
  if (tower?.rewards) {
    const names = Object.values(tower.sides).map((side) => side.nameKo).join('·');
    const { vitaminItems, featherItems, berries, candy } = tower.rewards;
    for (const [slugs, areas, rare = ''] of [[vitaminItems, '1~5구역'], [featherItems, '6~9구역'], [berries, '10구역'], [[candy], '6~10구역', '가끔 주는 ']]) {
      for (const slug of slugs) add(slug, `${names} · ${areas} ${rare}상품`);
    }
  }
  if (avenue) {
    // The same thing in bigger and bigger bundles: the smallest one tells it.
    const least = new Map();
    for (const good of avenue.goods) if (good.t === 'item' && !(least.get(good.slug)?.qty <= good.qty)) least.set(good.slug, good);
    for (const good of least.values()) add(good.slug, `${avenue.defaultKo} ${avenue.kinds[shopOfGood(avenue, good.id)] || '가게'} · ${good.qty > 1 ? `${good.qty}개 ` : ''}${won(good.price)}부터`);
    for (const slug of new Set(Object.values(avenue.raffles).flatMap((lots) => lots.map(([, prize]) => prize)))) add(slug, `${avenue.defaultKo} ${avenue.kinds[0]} 상품이나 손님의 선물로 가끔 나와요`);
  }
  for (const floor of ruins?.floors || []) if (floor.item) add(floor.item, `${placeNameOf(db, ruins.stage)} 가장 깊은 곳에 있어요`);
}
/** Which of the eight kinds of shops sells one of the goods. */
const shopOfGood = (avenue, id) => avenue.shelf.findIndex((variants) => variants.some((levels) => levels.some((level) => level.goods.includes(id))));

function buildIndex(db) {
  const lines = new Map();
  const add = (slug, line) => {
    if (!lines.has(slug)) lines.set(slug, new Set());
    lines.get(slug).add(line);
  };
  const w = db.world || {};
  const towns = Object.values(w.towns || {});
  const townOf = (facility) => towns.find((t) => t.facilities?.includes(facility))?.nameKo || '';
  const placeOf = (id) => getStage(db, id)?.locationKo || getStage(db, id)?.nameKo || id;

  // Shops first (always open), then the ground, then people and the story.
  for (const entry of db.rules?.martCommon || []) {
    add(entry.slug, ['프렌들리숍', entry.requiredBadges ? `배지 ${entry.requiredBadges}개부터` : '', won(entry.price)].filter(Boolean).join(' · '));
  }
  add(MART_BONUS.gives, `프렌들리숍에서 ${withJosa(db.items[MART_BONUS.buys]?.nameKo, '을', '를')} ${MART_BONUS.per}개 살 때마다 1개를 덤으로 줘요`);
  for (const town of towns) for (const slug of town.mints || []) add(slug, `${town.nameKo} 프렌들리숍 · ${won(db.items[slug].buyPrice)}`);
  if (db.facilities) addFacilities(db, add);
  else if (townOf('dept_store')) {
    const store = configOf(db).departmentStore?.placeKo || '백화점';
    for (const [f] of deptFloors(db)) for (const slug of deptStock(db, f)) add(slug, [`${store} ${f}`, db.items[slug].afterChampion ? '챔피언이 된 뒤부터' : '', won(db.items[slug].buyPrice)].filter(Boolean).join(' · '));
    for (const slug of machineCatalog(db)) add(`tm-${slug}`, `${store} ${TM_FLOOR} · ${won(TM_PRICE)}`);
  }
  if (townOf('herb') && !db.facilities) for (const slug of HERB_STOCK) add(slug, `${townOf('herb')} 한방약 상점 · ${won(db.items[slug].buyPrice)}`);
  if (townOf('flower')) {
    for (const slug of flowerStock(db)) add(slug, `${townOf('flower')} 플라워숍 · ${won(db.items[slug].buyPrice)}`);
    for (const slug of FREE_BERRIES) add(slug, `${townOf('flower')} 플라워숍의 오늘의 무료 열매`);
  }
  if (hasFeature(db, 'safari')) add('safari-ball', `${safariPlace(db)}에 들어가면 받아서 그 안에서만 써요`);
  if (townOf('game_corner')) for (const [slug, line] of gameCornerLines(db)) add(slug, line);
  if (hasFeature(db, 'honey')) add('honey', `꽃향기의 꽃밭 꿀 가게 · ${won(HONEY_PRICE)}`);
  add('honey', '꿀모으기 특성의 포켓몬이 배틀 뒤에 가끔 모아 와요');
  addPickup(db, add);
  addWildHeld(db, add);
  if (hasFeature(db, 'frontier')) for (const [slug, bp] of bpShop(db.frontier)) add(slug, `${placeKo(db.frontier)} 교환소 · ${bp} BP`);
  add(LEAGUE_PRIZE, '챔피언이 된 뒤 포켓몬리그에 다시 도전해서 이기면 줘요');
  const { leaguePrizes = [] } = ownOf(db);
  for (const slug of leaguePrizes) add(slug, '강해진 포켓몬리그를 처음 이기면 줘요');

  if (hasFeature(db, 'underground')) {
    for (const [slug, t] of Object.entries(TREASURES)) if (!t.sphere) add(slug, '지하통로 채굴');
    for (const slug of new Set(TRADE_ROWS.flatMap((row) => row.map(slugOf)))) add(slug, '지하통로 교역상 · 구슬과 교환');
  }
  for (const slug of BONUS_HIDDEN_ITEMS) add(slug, '숨은 도구를 다 찾은 도로에서 야생 포켓몬을 이기면 다우징머신이 가끔 찾아내요');

  for (const stage of db.story?.stages || []) {
    for (const f of everyForm(stage)) for (const r of f.rewardItems || []) {
      // Handed over whatever was chosen: said once, by the stage itself.
      const chosen = f.rewardItems !== stage.rewardItems;
      if (chosen && stage.rewardItems?.some((own) => own.slug === r.slug && own.qty === r.qty)) continue;
      add(r.slug, stageLine(f, false) + many(r.qty) + (chosen ? ' · 앞의 선택에 따라 달라요' : ''));
    }
    for (const r of stage.clearRewards || []) add(r.slug, stageLine(stage, true) + many(r.qty));
    if (stage.unlockHm) {
      const place = placeOf(stage.id);
      add(`hm-${stage.unlockHm}`, stage.type === 'gym' ? `${place} 체육관을 이기면 쓸 수 있어요` : `${place}의 이야기를 마치면 쓸 수 있어요`);
    }
    const wild = [...(stage.encounters?.pool || []), stage.wildBoss].filter((e) => e?.heldItem);
    for (const e of wild) add(e.heldItem, `야생 ${withJosa(db.pokedex.species[e.key]?.nameKo || e.nameKo, '이', '가')} 지니고 있어요 · ${placeOf(stage.id)}`);
  }
  for (const g of w.gifts || []) if (g.heldItem) {
    add(g.heldItem, `${g.placeKo}에서 ${g.giverKo}에게 받는 ${withJosa(db.pokedex.species[g.key]?.nameKo, '이', '가')} 지니고 있어요`);
  }
  const hmKo = (id) => db.rules?.hms?.find((h) => h.id === id)?.nameKo || id;
  for (const { field = [], hidden = [] } of Object.values(w.routeItems || {})) {
    const how = (e) => many(e.qty) + (e.hm ? ` · ${withJosa(e.hm.map(hmKo).join('·'), '이', '가')} 있어야 닿아요` : '') + [e.bike && `${e.bike}-bike`, e.requireItem].filter(Boolean).map((slug) => ` · ${withJosa(db.items[slug].nameKo, '이', '가')} 있어야 닿아요`).join('') + (e.after ? ' · 이야기가 더 나아간 뒤' : '') + (e.allTrainers ? ' · 그곳 트레이너를 모두 이기면 얻어요' : '');
    for (const e of field) if (!(e.story && leaguePrizes.includes(e.item))) add(e.item, `${e.labelKo}에 떨어져 있어요${how(e)}`);
    for (const e of hidden) add(e.item, `${e.labelKo}의 숨은 도구${how(e)}`);
  }
  for (const [slug, line] of berryFieldLines(db)) add(slug, line);
  for (const [id, q] of Object.entries(w.questItems || {})) { // one handed over (`by`) lies nowhere: whoever gives it says so, or `sourceKo`
    if (q.sourceKo || !q.by) add(q.item, q.sourceKo || `${placeOf(id)}의 숨은 도구 · ${placeOf(q.afterStage)}에 다녀온 뒤`);
  }
  for (const s of w.amitySquare?.spots || []) if (s.item) add(s.item.item, `${townOf('amity_square')} ${w.amitySquare.nameKo}에 떨어져 있어요`);

  if (townOf('flower')) add(GRACIDEA, `${townOf('flower')} 플라워숍에 쉐이미를 데려가면 줘요`);
  if (townOf('underground_man')) add(EXPLORER_KIT, `${townOf('underground_man')} 지하 아저씨가 줘요`);
  if (hasFeature(db, 'battlezone')) {
    for (const { slug, qty } of MEISTER_GIFT) add(slug, `${placeOf('bz_route_226')} 마이스터의 집에 처음 찾아가면 줘요${many(qty)}`);
    add(MEISTER_TRADE.heldItem, `마이스터와 교환한 ${withJosa(db.pokedex.species[MEISTER_TRADE.give]?.nameKo, '이', '가')} 지니고 있어요`);
  }
  for (const [slug, line] of peopleItemLines(db)) add(slug, line);
  if (hasFeature(db, 'resort')) for (const g of GUESTS) {
    if (Array.isArray(g.gift)) add(g.gift[0], `${RESORT_PLACE} 별장에 놀러 온 ${g.id === 'partner' ? g.roleKo : g.nameKo}의 선물${many(g.gift[1])}`);
  }
  // Last: it only has a few of them a day.
  for (const [slug, cost, later] of goodsEver(db)) add(slug, ['포인트 상점에 가끔 나와요', later ? LATER.league : '', `${cost} P`].filter(Boolean).join(' · '));
  return lines;
}

const indexes = new WeakMap();
const sourcesHere = (db, slug) => {
  if (!indexes.has(db)) indexes.set(db, buildIndex(db));
  return [...(indexes.get(db).get(slug) || [])];
};
/** Can it be had in this region at all? */
export const isFoundHere = (db, slug) => sourcesHere(db, slug).length > 0;

/**
 * Every way to get `slug`, one line each; an empty list = nowhere yet. What this region does not hand out names the item's home
 * (`regionKo`; without one it is the first region, a TM as well); at home a missing source stays missing.
 */
export function itemSources(db, slug) {
  const lines = sourcesHere(db, slug);
  const home = db.items?.[slug]?.regionKo || regionById(firstRegionId())?.nameKo;
  return !lines.length && home && home !== regionOf(db).nameKo ? [`${home}에서 얻을 수 있어요`] : lines;
}
