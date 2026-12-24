/**
 * Items lying on the ground and hidden ones (`world.routeItems`, read off Platinum's own maps). Pure, no DOM.
 *
 * `routeItems[placeId] = { field: [{ id, item, qty, labelKo, afterTrainerIdx?, hm? }], hidden: [{ id, item, qty, labelKo, hm?, for? }], from? }`
 *   placeId          a stage, or a town (its id in `world.towns`)
 *   labelKo          the part of the place it lies in
 *   hm               HMs it takes to get there
 *   afterTrainerIdx  road: found on the way past that trainer
 *   for              somebody's lost thing (`world.people` id): nothing left to find once that person has been helped
 *   from             places that are over once the story has passed them: what was left there turns up here
 *
 * A road hands them out as it is walked: lying items after its trainers, hidden ones after wild wins. In a town the
 * player looks around (`lookAround`).
 */
import { withJosa } from './josa.mjs';

/** Bonus finds once every hidden item of a road is picked up (Mr. Goods style leftovers). */
export const BONUS_HIDDEN_ITEMS = Object.freeze(['oran-berry', 'heart-scale']);
const BONUS_RATE = 0.1;
const QUEST_ITEM_RATE = 0.5;
/** Chance after a wild win to find a hidden item, by how many are still there. */
const hiddenRate = (left) => Math.min(0.6, 0.25 + 0.05 * left);

/** Lost by somebody who has it back already (an older save got the reward without it). */
const isReturned = (rs, e) => Boolean(e.for && rs?.people?.done?.includes(e.for) && !rs.collectedHiddenItems?.includes(e.id));
const isOver = (rs, stageId) => Boolean(rs?.completedStages?.includes(stageId));

/** What lies here, with what was left in places the story has passed (`left: true`). */
function findsOf(world, rs, placeId) {
  const read = (id, over) => {
    const entry = world?.routeItems?.[id];
    const list = (kind) => (entry?.[kind] || []).filter((e) => e?.id && e.item && !isReturned(rs, e)).map((e) => (over ? { ...e, over: true } : e));
    return { field: list('field'), hidden: list('hidden') };
  };
  const all = [read(placeId, false), ...(world?.routeItems?.[placeId]?.from || []).filter((id) => isOver(rs, id)).map((id) => read(id, true))];
  return { field: all.flatMap((x) => x.field), hidden: all.flatMap((x) => x.hidden) };
}

const missingHm = (rs, entry) => (rs?.devMode === true ? null : (entry.hm || []).find((id) => !rs?.hms?.includes(id)) || null);

function lockKo(db, rs, entry) {
  const hm = missingHm(rs, entry);
  const ko = hm && (db?.rules?.hms?.find((h) => h.id === hm)?.nameKo || hm);
  return ko ? `${withJosa(ko, '이', '가')} 있으면 닿을 수 있어요` : '';
}

const nameOf = (db, slug) => (slug.startsWith('tm-') && db?.moves?.[slug.slice(3)] ? `기술머신 「${db.moves[slug.slice(3)].nameKo}」` : db?.items?.[slug]?.nameKo || slug);

function pickUp(db, rs, entry, hidden = false) {
  const qty = entry.qty || 1;
  rs.bag ??= {};
  rs.bag[entry.item] = (Number(rs.bag[entry.item]) || 0) + qty;
  rs[hidden ? 'collectedHiddenItems' : 'collectedItems'].push(entry.id);
  return { id: entry.id, slug: entry.item, qty, nameKo: nameOf(db, entry.item), labelKo: entry.labelKo || '', ...(hidden ? { hidden: true, bonus: false } : {}) };
}

function ready(rs) {
  if (!Array.isArray(rs.collectedItems)) rs.collectedItems = [];
  if (!Array.isArray(rs.collectedHiddenItems)) rs.collectedHiddenItems = [];
}

/** Gives every not-yet-picked lying item of the place unlocked by beating trainer `trainerIdx` (and earlier). */
export function collectTrainerFinds(db, world, rs, stageId, trainerIdx) {
  if (!rs) return [];
  ready(rs);
  return findsOf(world, rs, stageId).field
    .filter((e) => !e.over && !rs.collectedItems.includes(e.id) && !missingHm(rs, e) && (e.afterTrainerIdx ?? 0) <= trainerIdx)
    .map((e) => pickUp(db, rs, e));
}

/** The next lying item the player has already walked past (an HM learned since, a road cleared before): one or none. */
export function pickUpPassed(db, world, rs, stageId, beaten = 0) {
  if (!rs) return [];
  ready(rs);
  const cleared = isOver(rs, stageId);
  const next = findsOf(world, rs, stageId).field
    .find((e) => !rs.collectedItems.includes(e.id) && !missingHm(rs, e) && (e.over || cleared || (e.afterTrainerIdx ?? -1) < beaten));
  return next ? [pickUp(db, rs, next)] : [];
}

/** After a road wild win: a hidden item the story needs (`world.questItems`), else maybe the next one; once all in reach are found, rarely a bonus. Returns the grant or null. */
export function rollHiddenFind(db, world, rs, stageId, rng = Math.random) {
  if (!rs) return null;
  ready(rs);
  const quest = world?.questItems?.[stageId];
  if (quest && isOver(rs, quest.afterStage) && !isOver(rs, quest.untilStage) && !rs.bag?.[quest.item]) {
    if (rng() >= QUEST_ITEM_RATE) return null;
    rs.bag ??= {};
    rs.bag[quest.item] = 1;
    return { id: quest.id, slug: quest.item, qty: 1, nameKo: nameOf(db, quest.item), labelKo: '숨은 도구', hidden: true, bonus: false };
  }
  const left = findsOf(world, rs, stageId).hidden.filter((e) => !rs.collectedHiddenItems.includes(e.id) && !missingHm(rs, e));
  if (left.length) return rng() < hiddenRate(left.length) ? pickUp(db, rs, left[0], true) : null;
  if (rng() >= BONUS_RATE) return null;
  const slug = BONUS_HIDDEN_ITEMS[rng() < 0.5 ? 0 : 1];
  if (!db?.items?.[slug]) return null;
  rs.bag ??= {};
  rs.bag[slug] = (Number(rs.bag[slug]) || 0) + 1;
  return { id: null, slug, qty: 1, nameKo: nameOf(db, slug), labelKo: '숨은 도구', hidden: true, bonus: true };
}

/** Looking around a town, or a place whose story is over: the next item in reach, lying ones first. The grant or null. */
export function lookAround(db, world, rs, placeId) {
  if (!rs) return null;
  ready(rs);
  const { field, hidden } = findsOf(world, rs, placeId);
  const lying = field.find((e) => !rs.collectedItems.includes(e.id) && !missingHm(rs, e));
  if (lying) return pickUp(db, rs, lying);
  const secret = hidden.find((e) => !rs.collectedHiddenItems.includes(e.id) && !missingHm(rs, e));
  return secret ? pickUp(db, rs, secret, true) : null;
}

/**
 * Item status of a place: `{ fieldDone, fieldTotal, hiddenDone, hiddenTotal }` plus
 * - `items`: every item `[{ id, slug, nameKo, displayNameKo, labelKo, qty, hidden, collected, order, icon, tmType, afterTrainerIdx, lockKo }]`
 *   (lying ones first; `order` = when it was picked up, -1 = not yet; `displayNameKo` is `'???'` for a hidden item not found yet; `lockKo` = the HM still missing),
 * - `collected`: only the picked-up entries of `items`,
 * - `missing`: `{ field, hidden, total, open }` counts still to find (`open`: within reach now), `allDone`.
 * `db` (optional) resolves `nameKo` / `icon` / `lockKo`; without it the slug is used.
 */
export function countFinds(world, rs, placeId, db = null) {
  const { field, hidden } = findsOf(world, rs, placeId);
  const got = new Map((rs?.collectedItems || []).map((id, i) => [id, i]));
  const gotHidden = new Map((rs?.collectedHiddenItems || []).map((id, i) => [id, i]));
  const describe = (entry, isHidden) => {
    const order = (isHidden ? gotHidden : got).get(entry.id) ?? -1;
    const collected = order >= 0;
    const nameKo = nameOf(db, entry.item);
    return {
      id: entry.id,
      slug: entry.item,
      nameKo,
      displayNameKo: isHidden && !collected ? '???' : nameKo,
      labelKo: entry.labelKo || '',
      qty: entry.qty || 1,
      hidden: isHidden,
      collected,
      order,
      icon: db?.items?.[entry.item]?.icon || `items/${entry.item}.png`,
      tmType: entry.item.startsWith('tm-') ? db?.moves?.[entry.item.slice(3)]?.type || 'normal' : '',
      afterTrainerIdx: isHidden ? null : (entry.afterTrainerIdx ?? 0),
      lockKo: collected ? '' : lockKo(db, rs, entry),
    };
  };
  const items = [...field.map((e) => describe(e, false)), ...hidden.map((e) => describe(e, true))];
  const fieldDone = field.filter((e) => got.has(e.id)).length;
  const hiddenDone = hidden.filter((e) => gotHidden.has(e.id)).length;
  const missing = {
    field: field.length - fieldDone,
    hidden: hidden.length - hiddenDone,
    total: items.filter((i) => !i.collected).length,
    open: items.filter((i) => !i.collected && !i.lockKo).length,
  };
  return {
    fieldDone, fieldTotal: field.length, hiddenDone, hiddenTotal: hidden.length,
    items, collected: items.filter((i) => i.collected), missing, allDone: missing.total === 0,
  };
}
