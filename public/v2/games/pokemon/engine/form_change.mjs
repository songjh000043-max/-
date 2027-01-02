/**
 * Forms a Pokémon keeps (`mon.key` changes, so party, PC and save hold them) and the two dragons that merge with Kyurem. Pure, no DOM.
 * What only lasts for a battle is in battle.mjs, what only looks different in looks.mjs. Rotom, Shaymin and Giratina (gifts.mjs) turn with the
 * same `changeForm`.
 * The dragon that waits inside Kyurem is kept whole in `rs.unova.fusion`; a save in which only one of the two is left is put right while it is
 * read (migrate_unova.mjs) and by `settleFusion`.
 */
import { withJosa } from './josa.mjs';
import { catchMon } from './looks.mjs';
import { calcStats, carryAbility, settleForms, statIvs, statNature } from './pokemon.mjs';
import { PARTY_CAPACITY } from './state.mjs';

export { settleForms };

export const REVEAL_GLASS = 'reveal-glass';
export const DNA_SPLICERS = 'dna-splicers';

const NO_EFFECT = '써도 효과가 없어요';
const IN_BATTLE = '배틀이 끝난 뒤에 할 수 있어요';
const FAINTED = '기절한 포켓몬에게는 쓸 수 없어요';

/** The pairs the mirror turns, both ways. */
const MIRRORED = Object.freeze(Object.fromEntries(['641', '642', '645'].flatMap((key) => [[key, `${key}-therian`], [`${key}-therian`, key]])));

const KYUREM = '646';
/** Its look follows the drive it holds (looks.mjs). */
const DRIVEN = '649';
/** What Kyurem becomes, by the dragon it takes in, and the two moves that go with the form. */
const FUSIONS = Object.freeze({
  643: Object.freeze({ key: '646-white', moves: Object.freeze([['scary-face', 'fusion-flare'], ['glaciate', 'ice-burn']]) }),
  644: Object.freeze({ key: '646-black', moves: Object.freeze([['scary-face', 'fusion-bolt'], ['glaciate', 'freeze-shock']]) }),
});
const fusedAs = (mon) => Object.values(FUSIONS).find((f) => f.key === String(mon?.key)) || null;

const speciesOf = (db, key) => db?.pokedex?.species?.[String(key)] || null;
const inBattle = (rs) => Boolean(rs?.activeBattle && !rs.activeBattle.outcome);
const nameOf = (db, mon) => (mon.nickname && mon.nickname !== speciesOf(db, mon.key).nameKo ? mon.nickname : speciesOf(db, mon.key).nameKo);
const no = (why) => ({ ok: false, why });
const YES = Object.freeze({ ok: true, why: '' });

/** `mon` stands in form `toKey` from now on: numbers, ability, name and pictures. What it lost of its HP stays lost. */
export function changeForm(db, rs, mon, toKey) {
  const from = speciesOf(db, mon.key);
  const to = speciesOf(db, toKey);
  const renamed = mon.nickname && mon.nickname !== from.nameKo;
  mon.key = String(toKey);
  carryAbility(mon, from, to);
  if (!renamed) mon.nickname = to.nameKo;
  const lost = Math.max(0, (mon.maxHp || 0) - (mon.hp || 0));
  const fainted = !(mon.hp > 0);
  mon.stats = calcStats(to, mon.level, statIvs(mon), mon.evs, statNature(mon), db.rules);
  mon.maxHp = mon.stats.hp;
  mon.hp = fainted ? 0 : Math.max(1, mon.maxHp - lost);
  catchMon(db, rs, mon);
  return to;
}

/**
 * The forms an item of the bag turns `mon` into: `[{ key, item, ok, why }]`, the one it stands in first (without an item). [] = there is only one.
 * Whether the partner is there and the bag holds the item is asked of `canFuse` / `canUnfuse` and the bag.
 */
export function formsOf(db, mon) {
  if (!mon || mon.isEgg) return [];
  const now = String(mon.key);
  const others = MIRRORED[now] ? [[MIRRORED[now], REVEAL_GLASS]]
    : now === KYUREM ? Object.values(FUSIONS).map((f) => [f.key, DNA_SPLICERS])
      : fusedAs(mon) ? [[KYUREM, DNA_SPLICERS]] : [];
  const there = others.filter(([key]) => speciesOf(db, key));
  if (!there.length) return [];
  const why = mon.hp > 0 || fusedAs(mon) ? '' : FAINTED;
  return [{ key: now, item: null, ok: false, why: '지금 모습이에요' }, ...there.map(([key, item]) => ({ key, item, ok: !why, why }))];
}

/** The six numbers `mon` would have as `toKey`. */
export const statsAs = (db, mon, toKey) => calcStats(speciesOf(db, toKey), mon.level, statIvs(mon), mon.evs, statNature(mon), db.rules);

/** What `slug` does to a form: 'mirror', 'splice', 'drive', or '' for every other item. */
export const formToolOf = (db, slug) => (slug === REVEAL_GLASS ? 'mirror' : slug === DNA_SPLICERS ? 'splice' : db?.items?.[slug]?.numbers?.techno_blast_type ? 'drive' : '');

/** Those of the party `slug` works on. An egg never tells what is in it. */
export function formTargets(db, rs, slug) {
  const kind = formToolOf(db, slug);
  const fits = { mirror: (key) => Boolean(MIRRORED[key]), splice: (key, mon) => key === KYUREM || Boolean(fusedAs(mon)), drive: (key) => key === DRIVEN }[kind];
  return fits ? (rs?.party || []).filter((mon) => mon && !mon.isEgg && fits(String(mon.key), mon)) : [];
}

/** The dragon of the party that turns Kyurem into `toKey`, or null. */
export const partnerFor = (rs, toKey) => (rs?.party || []).find((mon) => !mon.isEgg && FUSIONS[String(mon.key)]?.key === String(toKey)) || null;
/** Species key of the dragon a fused form has in it ('' = it has none). */
export const dragonIn = (key) => Object.keys(FUSIONS).find((dragon) => FUSIONS[dragon].key === String(key)) || '';

/** The Reveal Glass. It is never used up. */
export function useRevealGlass(db, rs, mon) {
  const toKey = MIRRORED[String(mon?.key)];
  if (!mon || mon.isEgg || !toKey || !speciesOf(db, toKey)) return { ok: false, msg: NO_EFFECT };
  if (inBattle(rs)) return { ok: false, msg: IN_BATTLE };
  if (!(mon.hp > 0)) return { ok: false, msg: FAINTED };
  const name = nameOf(db, mon);
  const to = changeForm(db, rs, mon, toKey);
  return { ok: true, mon, msg: `${withJosa(name, '이', '가')} ${withJosa(to.formKo, '으로', '로')} 모습을 바꿨다!` };
}

/* ------------------------------------------------------------------ */
/* Kyurem and the dragons                                              */
/* ------------------------------------------------------------------ */

/**
 * `[from, to]` of both moves: the slot changes, but no PP comes back that way, and no move is known twice.
 * `drop`: a move whose other half was learned again meanwhile is forgotten, as it belongs to the form that is left. One move always stays.
 */
function swapMoves(db, mon, pairs, { drop = false } = {}) {
  for (const [from, to] of pairs) {
    const slot = mon.moves?.find((m) => m.slug === from);
    const move = db.moves?.[to];
    if (!slot || !move) continue;
    if (mon.moves.some((m) => m.slug === to)) {
      if (drop && mon.moves.length > 1) mon.moves.splice(mon.moves.indexOf(slot), 1);
      continue;
    }
    slot.slug = to;
    slot.maxPp = move.pp + Math.floor(move.pp / 5) * (slot.ppUps || 0);
    slot.pp = Math.min(slot.pp ?? slot.maxPp, slot.maxPp);
  }
}

/** Kyurem as it was alone. */
function standAlone(db, rs, mon) {
  const { moves } = fusedAs(mon);
  const to = changeForm(db, rs, mon, KYUREM);
  swapMoves(db, mon, moves.map(([plain, fused]) => [fused, plain]), { drop: true });
  return to;
}

/** May these two of the party merge: `{ ok, why }`. */
export function canFuse(db, rs, kyurem, partner) {
  const as = FUSIONS[String(partner?.key)];
  if (String(kyurem?.key) !== KYUREM || !as || kyurem.isEgg || partner.isEgg || !speciesOf(db, as.key)) return no(NO_EFFECT);
  if (!rs?.party?.includes(kyurem) || !rs.party.includes(partner)) return no('둘 다 데리고 있어야 해요');
  if (inBattle(rs)) return no(IN_BATTLE);
  if (!(kyurem.hp > 0)) return no(FAINTED);
  return rs.unova?.fusion || rs.unova?.fusionDirty ? no('이미 합친 큐레무가 있어요') : YES;
}

/** The dragon leaves the party and waits, whole, in the save. */
export function fuse(db, rs, kyurem, partner) {
  const can = canFuse(db, rs, kyurem, partner);
  if (!can.ok) return { ok: false, msg: can.why };
  const as = FUSIONS[String(partner.key)];
  const [name, other] = [nameOf(db, kyurem), nameOf(db, partner)];
  rs.unova = { ...rs.unova, fusion: JSON.parse(JSON.stringify(partner)) };
  rs.party.splice(rs.party.indexOf(partner), 1);
  const to = changeForm(db, rs, kyurem, as.key);
  swapMoves(db, kyurem, as.moves);
  return { ok: true, mon: kyurem, msg: `${withJosa(name, '이', '가')} ${withJosa(other, '과', '와')} 합쳐져 ${withJosa(to.formKo, '이', '가')} 되었다!` };
}

/** May the fused Kyurem of the party be parted again: `{ ok, why }`. */
export function canUnfuse(db, rs, kyurem) {
  if (!kyurem || kyurem.isEgg || !fusedAs(kyurem) || !rs?.unova?.fusion) return no(NO_EFFECT);
  if (!rs.party?.includes(kyurem)) return no('데리고 있어야 해요');
  if (inBattle(rs)) return no(IN_BATTLE);
  return rs.party.length >= PARTY_CAPACITY ? no('지닌 포켓몬이 가득 차서 나눌 수 없어요') : YES;
}

/** The dragon comes back just as it went in. */
export function unfuse(db, rs, kyurem) {
  const can = canUnfuse(db, rs, kyurem);
  if (!can.ok) return { ok: false, msg: can.why };
  const dragon = rs.unova.fusion;
  const name = nameOf(db, kyurem);
  standAlone(db, rs, kyurem);
  rs.party.push(dragon);
  rs.unova.fusion = null;
  return { ok: true, mon: kyurem, dragon, msg: `${withJosa(name, '이', '가')} ${withJosa(nameOf(db, dragon), '과', '와')} 나뉘어 원래 모습으로 돌아왔다!` };
}

const everyone = (rs) => [
  ...(rs.party || []), ...(rs.boxes || []).flat(), ...(rs.pcOverflow || []), ...[...(rs.daycare?.slots || []), ...(rs.daycareSecond?.slots || []), rs.daycareSolo].map((slot) => slot?.mon),
].filter(Boolean);

/** After a save with a fused Kyurem and no dragon was read (`fusionDirty`): it stands alone again. One line for each, [] without the mark. */
export function settleFusion(db, rs) {
  if (!rs?.unova?.fusionDirty) return [];
  const { fusion } = rs.unova;
  const fused = everyone(rs).filter((mon) => !mon.isEgg && fusedAs(mon));
  const paired = fusion && fused.find((mon) => fusedAs(mon) === FUSIONS[String(fusion.key)]);
  const lines = fused.filter((mon) => mon !== paired).map((mon) => {
    const name = nameOf(db, mon);
    standAlone(db, rs, mon);
    return `${withJosa(name, '이', '가')} 원래 모습으로 돌아왔다!`;
  });
  delete rs.unova.fusionDirty;
  return lines;
}
