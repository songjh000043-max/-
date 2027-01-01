/**
 * Items lying on the ground and hidden ones (`world.routeItems`, read off Platinum's own maps). Pure, no DOM.
 *
 * `routeItems[placeId] = { field: [{ id, item, qty, labelKo, afterTrainerIdx?, hm? }], hidden: [{ id, item, qty, labelKo, hm?, for? }], from? }`
 *   placeId          a stage, or a town (its id in `world.towns`)
 *   labelKo          the part of the place it lies in
 *   hm               HMs it takes to get there
 *   bike             the bicycle it takes: `mach` | `acro` (`mach-bike` / `acro-bike` in the bag); `requireItem` = a key item (or the other bicycle as well)
 *   after            stage that has to be over before it can be found
 *   afterTrainerIdx  road: found on the way past that trainer
 *   allTrainers      true: only once every trainer of its stage is beaten (`trainersLeft`), handed over with the last win
 *   for              somebody's lost thing (`world.people` id): nothing left to find once that person has been helped
 *   item             `coins`: `qty` coins for the Coin Case (engine/game_corner.mjs), out of reach without one that has room
 *   story            handed over by the story of its stage (`rewardItems`): it never lies here for the player
 *   when             `{ season: ['winter'] }`: only then can it be reached; `{ variant }`: it lies there on that side of the story only
 *   from             places that are over once the story has passed them: what was left there turns up here
 *
 * A road hands its lying items out after its trainers; anywhere the player looks around for what is in reach (`lookAround`).
 * Whoever has the Dowsing Machine finds the hidden ones there as well, each for the same look. `rs.dowsing` = the place it was used in,
 * until the player goes somewhere else.
 */
import { addCoins, canAddCoins, COIN_CASE } from './game_corner.mjs';
import { withJosa } from './josa.mjs';
import { hasHM, hmBadgeLockKo, onSide, ownOf, seasonNow } from './region.mjs';
import { trainersLeft } from './trainers.mjs';

export const DOWSER = 'dowsing-machine';
export const hasDowser = (rs) => rs?.devMode === true || Number(rs?.bag?.[DOWSER]) > 0;

/** A stage in a town is that town. */
const placeId = (world, stageId) => world?.stageToTownId?.[world.sceneOf?.[stageId] || stageId] || stageId;
/** Where the player is: the town flown to, or the one (or the road) of the stage. */
const placeNow = (world, rs) => (rs.currentFlyId
  ? world?.towns?.find((t) => t.mapId === rs.currentFlyId)?.id || rs.currentFlyId : placeId(world, rs.stageId));

/** Has the machine been used at this place (a stage or a town) since the player came? */
export const dowsingAt = (world, rs, id) => Boolean(rs?.dowsing) && rs.dowsing === placeId(world, id);
/** Forgotten as soon as the player is somewhere else. */
export function dropDowsingElsewhere(world, rs) {
  if (rs.dowsing && rs.dowsing !== placeNow(world, rs)) rs.dowsing = null;
}

/** Bonus finds once every hidden item of a road is picked up (Mr. Goods style leftovers), for who has the machine. */
export const BONUS_HIDDEN_ITEMS = Object.freeze(['oran-berry', 'heart-scale']);
const BONUS_RATE = 0.1;
const QUEST_ITEM_RATE = 0.5;

/** Lost by somebody who has it back already (an older save got the reward without it). */
const isReturned = (rs, e) => Boolean(e.for && rs?.people?.done?.includes(e.for) && !rs.collectedHiddenItems?.includes(e.id));
const isOver = (rs, stageId) => Boolean(rs?.completedStages?.includes(stageId));

/** What lies here, with what was left in places the story has passed (`over: true`). `db` = the region of `world`: it knows which spots are shut. */
function findsOf(db, world, rs, placeId) {
  const read = (id, over) => {
    const entry = world?.routeItems?.[id];
    const list = (kind) => (entry?.[kind] || []).filter((e) => e?.id && e.item && !e.story && onSide(rs, e.when) && !isReturned(rs, e) && !ownOf(db).spotShut?.(rs, id, e.spot)).map((e) => (over || e.allTrainers ? { ...e, over, place: id } : e));
    return { field: list('field'), hidden: list('hidden') };
  };
  const all = [read(placeId, false), ...(world?.routeItems?.[placeId]?.from || []).filter((id) => isOver(rs, id)).map((id) => read(id, true))];
  return { field: all.flatMap((x) => x.field), hidden: all.flatMap((x) => x.hidden) };
}

const missingHm = (rs, entry) => (rs?.devMode === true ? null : (entry.hm || []).find((id) => !hasHM(rs, id)) || null);

/** The bicycle or the key item it takes to get there and that is not in the bag yet, or null. */
const missingItem = (rs, entry) => (rs?.devMode === true ? null
  : [entry.bike && `${entry.bike}-bike`, entry.requireItem].find((slug) => slug && !(Number(rs?.bag?.[slug]) > 0)) || null);
/** The story has not come far enough for it (`after`). */
const isTooEarly = (rs, entry) => Boolean(entry.after) && rs?.devMode !== true && !isOver(rs, entry.after);

const COINS = 'coins';
/** Coins need the case, and room in it. */
const noRoom = (rs, entry) => entry.item === COINS && !(rs?.bag?.[COIN_CASE] > 0 && canAddCoins(rs, entry.qty || 1));
/** Something nobody gets past the trainers of its place for. */
const isGuarded = (db, rs, entry) => Boolean(entry.allTrainers && db) && trainersLeft(db, rs, entry.place) > 0;
/** The seasons it waits for, when it is another one now. */
const SEASONS_KO = Object.freeze({ spring: '봄', summer: '여름', autumn: '가을', winter: '겨울' });
function outOfSeason(db, rs, { when }) {
  const now = when?.season && rs?.devMode !== true && seasonNow(db, rs);
  return now && !when.season.includes(now) ? when.season : null;
}
const outOfReach = (db, rs, entry) => Boolean(outOfSeason(db, rs, entry)) || Boolean(missingHm(rs, entry) || missingItem(rs, entry)) || isTooEarly(rs, entry) || noRoom(rs, entry) || isGuarded(db, rs, entry);

function lockKo(db, rs, entry) {
  if (noRoom(rs, entry)) return rs?.bag?.[COIN_CASE] > 0 ? '코인케이스에 자리가 있으면 주울 수 있어요' : '코인케이스가 있으면 주울 수 있어요';
  const hm = missingHm(rs, entry);
  const badge = hm && hmBadgeLockKo(db, rs, hm);
  if (badge) return badge;
  if (!hm && isTooEarly(rs, entry)) return '이야기가 더 나아가면 얻을 수 있어요';
  const item = !hm && missingItem(rs, entry);
  if (item) return (item === `${entry.bike}-bike` && db?.world?.config?.finds?.bikeLockKo) || `${withJosa(nameOf(db, item), '이', '가')} 있으면 닿을 수 있어요`;
  if (!hm && isGuarded(db, rs, entry)) return '트레이너를 모두 이기면 얻을 수 있어요';
  const seasons = !hm && outOfSeason(db, rs, entry);
  if (seasons) return `${seasons.map((s) => SEASONS_KO[s]).join('·')}에 갈 수 있는 곳이에요`;
  const ko = hm && (db?.rules?.hms?.find((h) => h.id === hm)?.nameKo || hm);
  return ko ? `${withJosa(ko, '이', '가')} 있으면 닿을 수 있어요` : '';
}

const nameOf = (db, slug) => (slug === COINS ? '코인' : slug.startsWith('tm-') && db?.moves?.[slug.slice(3)] ? `기술머신 「${db.moves[slug.slice(3)].nameKo}」` : db?.items?.[slug]?.nameKo || slug);

/** What stands for it on screen: coins have no picture of their own. */
const shownSlug = (slug) => (slug === COINS ? COIN_CASE : slug);

function pickUp(db, rs, entry, hidden = false) {
  const qty = entry.qty || 1;
  rs.bag ??= {};
  if (entry.item === COINS) addCoins(rs, qty);
  else rs.bag[entry.item] = (Number(rs.bag[entry.item]) || 0) + qty;
  rs[hidden ? 'collectedHiddenItems' : 'collectedItems'].push(entry.id);
  return { id: entry.id, slug: shownSlug(entry.item), qty, nameKo: nameOf(db, entry.item), labelKo: entry.labelKo || '', ...(hidden ? { hidden: true, bonus: false } : {}) };
}

function ready(rs) {
  if (!Array.isArray(rs.collectedItems)) rs.collectedItems = [];
  if (!Array.isArray(rs.collectedHiddenItems)) rs.collectedHiddenItems = [];
}

/** Gives every not-yet-picked lying item of the place unlocked by beating trainer `trainerIdx` (and earlier). */
export function collectTrainerFinds(db, world, rs, stageId, trainerIdx) {
  if (!rs) return [];
  ready(rs);
  return findsOf(db, world, rs, stageId).field
    .filter((e) => !e.over && !rs.collectedItems.includes(e.id) && !outOfReach(db, rs, e) && (e.afterTrainerIdx ?? 0) <= trainerIdx)
    .map((e) => pickUp(db, rs, e));
}

/** What the last trainer of a place was in the way of (`allTrainers`), whoever that was. */
export function collectGuarded(db, world, rs, stageId) {
  if (!rs) return [];
  ready(rs);
  return findsOf(db, world, rs, stageId).field.filter((e) => e.allTrainers && !rs.collectedItems.includes(e.id) && !outOfReach(db, rs, e)).map((e) => pickUp(db, rs, e));
}

/** The next lying item the player has already walked past (an HM learned since, a road cleared before): one or none. */
export function pickUpPassed(db, world, rs, stageId, beaten = 0) {
  if (!rs) return [];
  ready(rs);
  const cleared = isOver(rs, stageId);
  const next = findsOf(db, world, rs, stageId).field
    .find((e) => !rs.collectedItems.includes(e.id) && !outOfReach(db, rs, e) && (e.over || cleared || (e.afterTrainerIdx ?? -1) < beaten));
  return next ? [pickUp(db, rs, next)] : [];
}

/** The hidden item the story sends the player here for (`world.questItems`), while it is still to be found. */
function questHere(world, rs, id) {
  const quest = world?.questItems?.[id];
  return quest && !quest.by && isOver(rs, quest.afterStage) && !isOver(rs, quest.untilStage) && !rs.bag?.[quest.item] ? quest : null;
}

function pickUpQuest(db, rs, quest) {
  rs.bag ??= {};
  rs.bag[quest.item] = 1;
  return { id: quest.id, slug: quest.item, qty: 1, nameKo: nameOf(db, quest.item), labelKo: '숨은 도구', hidden: true, bonus: false, quest: true };
}

/**
 * After a road wild win: a hidden item the story needs, machine or not. With the machine, rarely a bonus once all in reach are found
 * (those are looked for: `lookAround`). Returns the grant or null.
 */
export function rollHiddenFind(db, world, rs, stageId, rng = Math.random) {
  if (!rs) return null;
  ready(rs);
  const quest = questHere(world, rs, stageId);
  if (quest) return rng() < QUEST_ITEM_RATE ? pickUpQuest(db, rs, quest) : null;
  if (!hasDowser(rs)) return null;
  const left = findsOf(db, world, rs, stageId).hidden.some((e) => !rs.collectedHiddenItems.includes(e.id) && !outOfReach(db, rs, e));
  if (left || rng() >= BONUS_RATE) return null;
  const slug = BONUS_HIDDEN_ITEMS[rng() < 0.5 ? 0 : 1];
  if (!db?.items?.[slug]) return null;
  rs.bag ??= {};
  rs.bag[slug] = (Number(rs.bag[slug]) || 0) + 1;
  return { id: null, slug, qty: 1, nameKo: nameOf(db, slug), labelKo: '숨은 도구', hidden: true, bonus: true };
}

/**
 * What looking around can turn up here: `{ lying, hidden }`, lists of entries. `beaten`: trainers already behind the player on a road
 * they are still on (nothing further ahead is in reach); `db` knows who guards what (`allTrainers`) and which spots are shut. `hidden` takes the machine; `quest` stands among them.
 */
export function inReach(world, rs, id, beaten = Infinity, db = null) {
  const { field, hidden } = findsOf(db, world, rs, id);
  const quest = questHere(world, rs, id);
  return {
    lying: field.filter((e) => !rs.collectedItems?.includes(e.id) && !outOfReach(db, rs, e) && (e.over || (e.afterTrainerIdx ?? -1) < beaten)),
    hidden: [...(quest ? [quest] : []), ...hidden.filter((e) => !rs.collectedHiddenItems?.includes(e.id) && !outOfReach(db, rs, e))],
  };
}

/** Looking around: the next item in reach, lying ones first, hidden ones only with the machine. The grant or null. */
export function lookAround(db, world, rs, id, beaten = Infinity) {
  if (!rs) return null;
  ready(rs);
  const { lying: [lying], hidden: [secret] } = inReach(world, rs, id, beaten, db);
  if (hasDowser(rs) && (lying || secret)) rs.dowsing = placeId(world, id);
  if (lying) return pickUp(db, rs, lying);
  if (!secret || !hasDowser(rs)) return null;
  return secret === world.questItems?.[id] ? pickUpQuest(db, rs, secret) : pickUp(db, rs, secret, true);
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
  const { field, hidden } = findsOf(db, world, rs, placeId);
  const got = new Map((rs?.collectedItems || []).map((id, i) => [id, i]));
  const gotHidden = new Map((rs?.collectedHiddenItems || []).map((id, i) => [id, i]));
  const describe = (entry, isHidden) => {
    const order = (isHidden ? gotHidden : got).get(entry.id) ?? -1;
    const collected = order >= 0;
    const nameKo = nameOf(db, entry.item);
    return {
      id: entry.id,
      slug: shownSlug(entry.item),
      nameKo,
      displayNameKo: isHidden && !collected ? '???' : nameKo,
      labelKo: entry.labelKo || '',
      qty: entry.qty || 1,
      hidden: isHidden,
      collected,
      order,
      icon: db?.items?.[shownSlug(entry.item)]?.icon || `items/${shownSlug(entry.item)}.png`,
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
