/**
 * Where every item comes from, read off the very data and constants that hand the items out: shop stock,
 * road items, stage rewards, facilities. Pure, no DOM. Nothing found = no lines (the Pokédex writes 미발견).
 */
import { MEISTER_GIFT, MEISTER_TRADE } from './battlezone.mjs';
import { BP_SHOP } from './frontier.mjs';
import { GRACIDEA } from './gifts.mjs';
import { HONEY_PRICE } from './honey.mjs';
import { withJosa } from './josa.mjs';
import { machineCatalog, TM_PRICE } from './machines.mjs';
import { peopleItemLines } from './people.mjs';
import { GUESTS, RESORT_PLACE } from './resort.mjs';
import { BONUS_HIDDEN_ITEMS, getStage, MART_BONUS } from './story.mjs';
import { EXPLORER_KIT, TRADE_ROWS, TREASURES } from './underground.mjs';

/* ------------------------------------------------------------------ */
/* Shop stock (the shops sell from these same lists)                   */
/* ------------------------------------------------------------------ */

export const HERB_STOCK = Object.freeze(['energy-powder', 'energy-root', 'heal-powder', 'revival-herb']);

/** Veilstone Department Store: `[floor, label, slugs]`; `deptStock` adds the goods that are chosen by kind. */
export const DEPT_FLOORS = Object.freeze([
  ['1F', '기본', ['poke-ball', 'great-ball', 'ultra-ball', 'potion', 'super-potion', 'hyper-potion', 'full-heal', 'revive', 'escape-rope', 'repel', 'super-repel', 'max-repel', 'poke-doll']],
  ['2F', '배틀 · 회복', ['x-attack', 'x-defense', 'x-sp-atk', 'x-sp-def', 'x-speed', 'x-accuracy', 'dire-hit', 'guard-spec', 'max-potion', 'full-restore', 'max-revive', 'ether', 'max-ether', 'elixir']],
  ['3F', '기술머신 · 타입 강화', ['silk-scarf', 'charcoal', 'mystic-water', 'miracle-seed', 'magnet', 'never-melt-ice', 'black-belt', 'poison-barb', 'soft-sand', 'sharp-beak', 'spell-tag', 'dragon-fang', 'black-glasses']],
  ['4F', '영양제 · 진화 도구', ['hp-up', 'protein', 'iron', 'calcium', 'zinc', 'carbos', 'fresh-start-mochi']],
  ['5F', '음료 자판기', ['fresh-water', 'soda-pop', 'lemonade']],
  ['B1F', '성격 민트', []],
]);
export const TM_FLOOR = '3F';
const DEPT_EXTRA = {
  '3F': (item) => item.numbers?.arceus_type,
  '4F': (item) => item.evoItem,
  B1F: (item) => item.mint,
};

export function deptStock(db, floor) {
  const slugs = DEPT_FLOORS.find(([f]) => f === floor)?.[2] || [];
  const extra = DEPT_EXTRA[floor] ? Object.values(db.items).filter(DEPT_EXTRA[floor]).map((item) => item.slug) : [];
  return [...new Set([...slugs, ...extra])];
}

export const flowerStock = (db) => Object.values(db?.items || {})
  .filter((item) => item.pocket === 'berries' && Number(item.buyPrice) > 0).map((item) => item.slug);

/* ------------------------------------------------------------------ */
/* Names and the full list                                             */
/* ------------------------------------------------------------------ */

export function itemNameKo(db, slug) {
  const move = String(slug).startsWith('tm-') && db?.moves?.[slug.slice(3)];
  return move ? `기술머신 「${move.nameKo}」` : db?.items?.[slug]?.nameKo || slug;
}

/** Everything the item dex lists: the items, the TMs (`tm-<move>`) and the HMs (`hm-<id>`). */
export function allDexItems(db) {
  const tms = [...machineCatalog(db)].map((slug) => ({ slug: `tm-${slug}`, nameKo: db.moves[slug].nameKo, pocket: 'tms', move: db.moves[slug] }))
    .sort((a, b) => a.nameKo.localeCompare(b.nameKo, 'ko'));
  const hms = (db.rules?.hms || []).map((hm) => ({ slug: `hm-${hm.id}`, nameKo: hm.nameKo, pocket: 'hms', effectKo: hm.fieldEffectKo, move: db.moves[hm.id] || null }));
  return [...Object.values(db.items), ...tms, ...hms];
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
  if (townOf('dept_store')) {
    for (const [f] of DEPT_FLOORS) for (const slug of deptStock(db, f)) add(slug, `장막 백화점 ${f} · ${won(db.items[slug].buyPrice)}`);
    for (const slug of machineCatalog(db)) add(`tm-${slug}`, `장막 백화점 ${TM_FLOOR} · ${won(TM_PRICE)}`);
  }
  if (townOf('herb')) for (const slug of HERB_STOCK) add(slug, `${townOf('herb')} 한방약 상점 · ${won(db.items[slug].buyPrice)}`);
  if (townOf('flower')) {
    for (const slug of flowerStock(db)) add(slug, `${townOf('flower')} 플라워숍 · ${won(db.items[slug].buyPrice)}`);
    for (const item of Object.values(db.items)) if (item.pocket === 'berries') add(item.slug, `${townOf('flower')} 플라워숍의 오늘의 무료 열매`);
  }
  add('honey', `꽃향기의 꽃밭 꿀 가게 · ${won(HONEY_PRICE)}`);
  add('honey', '꿀모으기 특성의 포켓몬이 배틀 뒤에 가끔 모아 와요');
  for (const [slug, bp] of BP_SHOP) add(slug, `배틀프런티어 교환소 · ${bp}BP`);

  for (const [slug, t] of Object.entries(TREASURES)) if (!t.sphere) add(slug, '지하통로 채굴');
  for (const [slug] of TRADE_ROWS.flat()) add(slug, '지하통로 교역상 · 구슬과 교환');
  for (const slug of BONUS_HIDDEN_ITEMS) add(slug, '숨은 도구를 다 찾은 도로에서 야생 포켓몬을 이기면 가끔');

  for (const stage of db.story?.stages || []) {
    for (const r of stage.rewardItems || []) add(r.slug, stageLine(stage, false) + many(r.qty));
    for (const r of stage.clearRewards || []) add(r.slug, stageLine(stage, true) + many(r.qty));
    if (stage.unlockHm) {
      const place = placeOf(stage.id);
      add(`hm-${stage.unlockHm}`, stage.type === 'gym' ? `${place} 체육관을 이기면 쓸 수 있어요` : `${place}의 이야기를 마치면 쓸 수 있어요`);
    }
    const wild = [...(stage.encounters?.pool || []), stage.wildBoss].filter((e) => e?.heldItem);
    for (const e of wild) add(e.heldItem, `야생 ${withJosa(db.pokedex.species[e.key]?.nameKo || e.nameKo, '이', '가')} 지니고 있어요 · ${placeOf(stage.id)}`);
  }
  for (const [id, { field = [], hidden = [] }] of Object.entries(w.routeItems || {})) {
    for (const e of field) add(e.item, `${placeOf(id)}에 떨어져 있어요${many(e.qty)}`);
    for (const e of hidden) add(e.item, `${placeOf(id)}의 숨은 도구${many(e.qty)}`);
  }
  for (const [id, q] of Object.entries(w.questItems || {})) add(q.item, `${placeOf(id)}의 숨은 도구 · ${placeOf(q.afterStage)}에 다녀온 뒤`);
  for (const s of w.amitySquare?.spots || []) if (s.item) add(s.item.item, `${townOf('amity_square')} ${w.amitySquare.nameKo}에 떨어져 있어요`);

  add(GRACIDEA, `${townOf('flower')} 플라워숍에 쉐이미를 데려가면 줘요`);
  add(EXPLORER_KIT, `${townOf('underground_man')} 지하 아저씨가 줘요`);
  for (const { slug, qty } of MEISTER_GIFT) add(slug, `${placeOf('bz_route_226')} 마이스터의 집에 처음 찾아가면 줘요${many(qty)}`);
  add(MEISTER_TRADE.heldItem, `마이스터와 교환한 ${withJosa(db.pokedex.species[MEISTER_TRADE.give]?.nameKo, '이', '가')} 지니고 있어요`);
  for (const [slug, line] of peopleItemLines(db)) add(slug, line);
  for (const g of GUESTS) {
    if (Array.isArray(g.gift)) add(g.gift[0], `${RESORT_PLACE} 별장에 놀러 온 ${g.id === 'partner' ? g.roleKo : g.nameKo}의 선물${many(g.gift[1])}`);
  }
  return lines;
}

const indexes = new WeakMap();

/** Every way to get `slug`, one line each; an empty list = nowhere yet. */
export function itemSources(db, slug) {
  if (!indexes.has(db)) indexes.set(db, buildIndex(db));
  return [...(indexes.get(db).get(slug) || [])];
}
