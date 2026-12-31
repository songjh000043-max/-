/** Battle Zone roads: the Meister's house (Route 226) and the ultimate-move house (Route 228). Pure functions, no DOM; state lives in `rs.battlezone`. */

import { withJosa } from './josa.mjs';
import { catchMon } from './looks.mjs';
import { createMon, learnOrReplaceMove } from './pokemon.mjs';
import { dexOrderOf, otherHomeKo } from './region.mjs';

/** Handed over once, on the first visit to the Meister. */
export const MEISTER_GIFT = Object.freeze([{ slug: 'rare-candy', qty: 3 }, { slug: 'luxury-ball', qty: 5 }]);
/** One trade per save: any of `take` for a Magikarp with perfect IVs and an item; it keeps the level of the one handed over. */
export const MEISTER_TRADE = Object.freeze({
  take: Object.freeze(['55', '54', '456']), give: '129', nickname: 'Karpador', heldItem: 'mystic-water', nature: 'adamant',
});
/** Final partner evolution → its ultimate move. */
export const ULTIMATE_MOVES = Object.freeze({ 389: 'frenzy-plant', 392: 'blast-burn', 395: 'hydro-cannon' });

/** Always a new, detached object; safe with missing or broken values. */
export function normalizeBattlezone(raw) {
  const src = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  return { meisterGift: src.meisterGift === true, meisterTrade: src.meisterTrade === true };
}

const stateOf = (rs) => {
  rs.battlezone = normalizeBattlezone(rs.battlezone);
  return rs.battlezone;
};

/** Is the Meister's welcome gift still there? */
export const meisterWaits = (rs) => !stateOf(rs).meisterGift;

/** The Meister's welcome gift: `[{ slug, qty }]` the first time, empty afterwards. */
export function claimMeisterGift(rs) {
  const state = stateOf(rs);
  if (state.meisterGift) return [];
  state.meisterGift = true;
  if (!rs.bag) rs.bag = {};
  for (const { slug, qty } of MEISTER_GIFT) rs.bag[slug] = (rs.bag[slug] || 0) + qty;
  return MEISTER_GIFT.map((g) => ({ ...g }));
}

/** Can this party slot go to the Meister? `{ ok, label }` (`label` = why not, or that it fits). */
export function checkMeisterTrade(rs, idx) {
  const mon = rs?.party?.[idx];
  if (!mon) return { ok: false, label: '포켓몬이 없어요' };
  if (mon.isEgg) return { ok: false, label: '알이에요' };
  if (!MEISTER_TRADE.take.includes(String(mon.key))) return { ok: false, label: '안 받아요' };
  if (!rs.party.some((m, i) => i !== idx && m && !m.isEgg && m.hp > 0)) return { ok: false, label: '마지막 한 마리예요' };
  return { ok: true, label: '바꿀 수 있어요' };
}

/** Swaps the party slot for the Meister's Magikarp; an item held by the one handed over goes back to the bag. */
export function tradeWithMeister(db, rs, idx) {
  if (stateOf(rs).meisterTrade) return { ok: false, reason: '이미 교환을 마쳤어요.' };
  const check = checkMeisterTrade(rs, idx);
  if (!check.ok) return { ok: false, reason: check.label };
  const gave = rs.party[idx];
  const mon = createMon(db, MEISTER_TRADE.give, gave.level, {
    ivs: { hp: 31, atk: 31, def: 31, spa: 31, spd: 31, spe: 31 },
    nature: MEISTER_TRADE.nature,
    nickname: MEISTER_TRADE.nickname,
    heldItem: db.items?.[MEISTER_TRADE.heldItem] ? MEISTER_TRADE.heldItem : null,
    metLocation: '226번수로 마이스터의 집',
  });
  mon.ot = { name: '마이스터', no: '53277', foreign: true }; // from a far country: 1.7 times the experience
  if (gave.heldItem) {
    if (!rs.bag) rs.bag = {};
    rs.bag[gave.heldItem] = (rs.bag[gave.heldItem] || 0) + 1;
  }
  rs.party[idx] = mon;
  rs.battlezone.meisterTrade = true;
  catchMon(db, rs, mon);
  return { ok: true, gave, mon };
}

/**
 * Species worth looking for next: `[{ key, nameKo, line }]`, at most `n`. Wild ones already seen come first, then
 * other wild ones, then what needs evolving, eggs or gifts; legendaries last. `linesOf(key)` = its habitat lines.
 */
export function nextDexTargets(db, rs, linesOf, n = 3) {
  const caught = new Set((rs?.pokedexCaught || []).map(String));
  const seen = new Set((rs?.pokedexSeen || []).map(String));
  const regional = dexOrderOf(db);
  const all = rs?.nationalDex ? [...new Set([...regional, ...Object.keys(db.pokedex.species)])] : regional;
  const picks = [];
  all.forEach((key, order) => {
    const sp = db.pokedex.species[key];
    if (!sp || caught.has(key)) return;
    if (otherHomeKo(db, key)) return; // lives in another region
    const lines = linesOf(key).filter((line) => line !== '미발견');
    if (!lines.length) return;
    const wild = lines.find((line) => line.startsWith('야생 · '));
    const rank = (sp.isLegendary || sp.isMythical ? 8 : 0) + (wild ? 0 : 2) + (seen.has(key) ? 0 : 1);
    picks.push({ key, nameKo: sp.nameKo, line: wild || lines[0], rank, order });
  });
  return picks.sort((a, b) => a.rank - b.rank || a.order - b.order).slice(0, n)
    .map(({ key, nameKo, line }) => ({ key, nameKo, line }));
}

/** Can this Pokémon learn its ultimate move? `{ ok, label, move }`. */
export function checkUltimate(db, mon) {
  if (!mon) return { ok: false, label: '포켓몬이 없어요', move: null };
  if (mon.isEgg) return { ok: false, label: '알이에요', move: null };
  const move = ULTIMATE_MOVES[mon.key];
  if (!move || !db.moves?.[move]) return { ok: false, label: '못 배워요', move: null };
  if ((mon.moves || []).some((m) => m.slug === move)) return { ok: false, label: `${db.moves[move].nameKo} 배웠어요`, move };
  return { ok: true, label: db.moves[move].nameKo, move };
}

/** Teaches it for free; `replaceIdx` is needed when four moves are known (`needsReplace`). */
export function teachUltimate(db, mon, replaceIdx = null) {
  const check = checkUltimate(db, mon);
  if (!check.ok) return { ok: false, reason: check.label };
  const full = (mon.moves || []).length >= 4;
  if (full && replaceIdx == null) return { ok: false, needsReplace: true, move: check.move, reason: '잊을 기술을 골라 주세요.' };
  const res = learnOrReplaceMove(db, mon, check.move, full ? replaceIdx : null);
  if (!res.ok) return res;
  return { ...res, move: check.move, msg: `${withJosa(mon.nickname, '은', '는')} ${withJosa(db.moves[check.move].nameKo, '을', '를')} 배웠다!` };
}
