/**
 * Amity Square (상호교류광장, north of Hearthome): a stroll with one cute Pokémon past five spots, four of them
 * with something lying there. Pure, no DOM. Places, guests and items are `world.amitySquare`; what was picked up
 * is kept with the road items (`rs.collectedItems`).
 */
import { itemNameKo } from './item_sources.mjs';
import { withJosa } from './josa.mjs';

const square = (db) => db?.world?.amitySquare;

/** Why this Pokémon cannot come along ('' = it can). Platinum lets in the cute ones and the Sinnoh starters' lines. */
export function amityBlock(db, mon) {
  if (!mon) return '포켓몬 없음';
  if (mon.isEgg) return '알은 산책할 수 없어요';
  if (!square(db).allowed.includes(String(mon.key))) return '들어갈 수 없어요';
  return mon.hp > 0 ? '' : '기절해 있어요';
}

/** Spots of the square: `{ id, nameKo, x, lineKo, item, left }`, `left` = its item still lies there. */
export function amitySpots(db, rs) {
  return square(db).spots.map((s) => ({ ...s, left: Boolean(s.item) && !(rs?.collectedItems || []).includes(s.item.id) }));
}

/** Walks to a spot. An item lying there is picked up, once per save. */
export function walkAmity(db, rs, mon, spotId) {
  const reason = amityBlock(db, mon);
  if (reason) return { ok: false, reason };
  const spot = amitySpots(db, rs).find((s) => s.id === spotId);
  if (!spot) return { ok: false, reason: '갈 수 없는 곳이에요.' };
  const name = withJosa(mon.nickname, '은', '는');
  if (!spot.left) return { ok: true, spot, found: null, msg: `${name} ${spot.lineKo}` };
  const { id, item, qty } = spot.item;
  rs.bag ??= {};
  rs.bag[item] = (Number(rs.bag[item]) || 0) + qty;
  rs.collectedItems = [...(rs.collectedItems || []), id];
  return { ok: true, spot, found: { slug: item, qty }, msg: `${name} 무언가를 발견했다! ${withJosa(itemNameKo(db, item), '을', '를')} 주웠다!` };
}
