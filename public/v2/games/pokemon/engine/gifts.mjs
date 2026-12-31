/**
 * Gift Pokémon (`gifts` of the world file) and form changes (Rotom's room, Gracidea). Pure, no DOM.
 * A gift hangs on a cleared stage (`stageId`, an egg handed over in the story) or on a town facility (`facility`).
 * Received ids are kept in `rs.giftsClaimed`.
 * `after` = only once that stage is over, `when` = only after that choice, `need` = what is asked for (`needMet`; an item is handed over,
 * `waitKo` is said without it), `price` = what it costs. A person of `world.people` can hand one over as well (`meetGift`). Several gifts at one facility: eggs come one after the other, the next once the last has hatched;
 * others are chosen from, and with `redWins: 'each'` every win over Red is good for one.
 */

import { DAYTIME_KO, hourNow, isNight } from './clock.mjs';
import { makeGiftEgg } from './daycare.mjs';
import { withJosa } from './josa.mjs';
import { catchMon } from './looks.mjs';
import { fitsWhen, needMet, spendOne } from './people.mjs';
import { calcStats, carryAbility, createMon, learnOrReplaceMove, statIvs, statNature } from './pokemon.mjs';
import { ownOf, regionOf } from './region.mjs';
import { PARTY_CAPACITY, storeMonInPC } from './state.mjs';

const speciesOf = (db, key) => db?.pokedex?.species?.[String(key)] || null;

export function isGiftClaimed(rs, id) {
  return Array.isArray(rs?.giftsClaimed) && rs.giftsClaimed.includes(id);
}

const holdsEgg = (rs, gift) => [...(rs.party || []), ...(rs.boxes || []).flat(), ...(rs.pcOverflow || [])]
  .some((m) => m?.isEgg && String(m.speciesKey) === gift.key);

/**
 * What can be had at a facility now: `{ open, last, waitKo }`, null = nobody gives anything here (yet). `open` = gifts to take or to
 * choose from, `last` = the one received last (or the first), `waitKo` = why nothing is handed over although something is left.
 */
export function giftOffer(db, world, rs, facility) {
  const all = (world?.gifts || []).filter((g) => g.facility === facility && fitsWhen(g.when, rs));
  if (!all.length || all.some((g) => g.after && !rs?.completedStages?.includes(g.after))) return null;
  const left = all.filter((g) => !isGiftClaimed(rs, g.id));
  const got = all.filter((g) => isGiftClaimed(rs, g.id));
  const last = got.sort((a, b) => rs.giftsClaimed.indexOf(a.id) - rs.giftsClaimed.indexOf(b.id)).at(-1) || all[0];
  if (left[0]?.redWins === 'each' && (ownOf(db).redWins?.(rs) || 0) <= got.length) {
    return { open: [], last, waitKo: left[0].waitKo || '' };
  }
  if (left[0]?.egg && got.length) {
    return holdsEgg(rs, last) ? { open: [], last, waitKo: '지난번에 받은 알이 부화하면 다음 알을 받을 수 있어요.' } : { open: [left[0]], last, waitKo: '' };
  }
  const ready = left.filter((g) => needMet(rs, g));
  if (left.length && !ready.length) return { open: [], last: { ...last, thanksKo: left[0].waitKo }, waitKo: '' };
  return { open: ready[0]?.egg ? [ready[0]] : ready, last, waitKo: '' };
}

/** Gives the gift once: party first, PC when the party is full. */
export function claimGift(db, rs, gift) {
  if (!rs || !gift) return { ok: false, reason: '받을 수 있는 포켓몬이 없어요.' };
  if (isGiftClaimed(rs, gift.id)) return { ok: false, reason: '이미 받았어요.' };
  if (!fitsWhen(gift.when, rs) || !needMet(rs, gift)) return { ok: false, reason: gift.waitKo || '아직 받을 수 없어요.' };
  if (gift.price > (Number(rs.money) || 0)) return { ok: false, reason: '돈이 모자라요.' };
  if (gift.price) rs.money -= gift.price;
  if (gift.need?.item) spendOne(rs, gift.need.item);
  const mon = gift.egg
    ? makeGiftEgg(db, gift.key, `${gift.placeKo}에서 받은 알`)
    : createMon(db, gift.key, gift.level, { originRegion: regionOf(db).id, metLocation: gift.placeKo, metLevel: gift.level });
  // `moves`: what it brings along, taught over its oldest moves, unless the save says otherwise (`movesUnless: 'corner.flag'`).
  const [corner, flag] = String(gift.movesUnless || '').split('.');
  if (!(flag && rs[corner]?.[flag])) for (const [i, slug] of (gift.moves || []).entries()) learnOrReplaceMove(db, mon, slug, mon.moves.length < 4 ? null : i);
  if (gift.heldItem && db.items?.[gift.heldItem]) mon.heldItem = gift.heldItem;
  if (!Array.isArray(rs.party)) rs.party = [];
  const toBox = rs.party.length >= PARTY_CAPACITY;
  if (toBox) storeMonInPC(rs, mon);
  else rs.party.push(mon);
  if (!gift.egg) catchMon(db, rs, mon);
  rs.giftsClaimed = [...(rs.giftsClaimed || []), gift.id];
  const name = gift.egg ? '포켓몬의 알' : speciesOf(db, gift.key).nameKo;
  return {
    ok: true,
    mon,
    destination: toBox ? 'box' : 'party',
    msg: `${gift.giverKo}에게서 ${withJosa(name, '을', '를')} 받았다!${toBox ? ' 지닌 포켓몬이 가득 차서 PC로 보냈어요.' : ''}`,
  };
}

/** Talks to a person who has a Pokémon to give (`kind: 'mon'`): the result of `claimGift` with `lineKo`, `ok: false` = nothing was handed over. */
export function meetGift(db, world, rs, p) {
  const gift = (world?.gifts || []).find((g) => g.id === p.gift);
  if (isGiftClaimed(rs, p.gift)) return { ok: false, lineKo: p.afterKo };
  if (!needMet(rs, p)) return { ok: false, lineKo: p.waitKo };
  const res = claimGift(db, rs, gift);
  return { ...res, gift, lineKo: res.ok ? p.lineKo : p.waitKo };
}

/** Story gifts of cleared stages not received yet — also for saves that cleared them before gifts existed. */
export function claimStageGifts(db, world, rs) {
  return (world?.gifts || [])
    .filter((g) => g.stageId && rs?.completedStages?.includes(g.stageId) && !isGiftClaimed(rs, g.id) && fitsWhen(g.when, rs) && needMet(rs, g))
    .map((g) => claimGift(db, rs, g))
    .filter((res) => res.ok);
}

/* ------------------------------------------------------------------ */
/* Forms                                                               */
/* ------------------------------------------------------------------ */

/** Appliance forms and the move each one brings (`479` = the normal Rotom, no extra move). */
export const ROTOM_FORMS = Object.freeze([
  { key: '479', appliance: '원래 모습', move: null },
  { key: 'rotom-heat', appliance: '전자레인지', move: 'overheat' },
  { key: 'rotom-wash', appliance: '세탁기', move: 'hydro-pump' },
  { key: 'rotom-frost', appliance: '냉장고', move: 'blizzard' },
  { key: 'rotom-fan', appliance: '선풍기', move: 'air-slash' },
  { key: 'rotom-mow', appliance: '잔디깎이', move: 'leaf-storm' },
]);
const ROTOM_KEYS = new Set(ROTOM_FORMS.map((f) => f.key));
const ROTOM_MOVES = new Set(ROTOM_FORMS.map((f) => f.move).filter(Boolean));

export const isRotom = (mon) => Boolean(mon) && !mon.isEgg && ROTOM_KEYS.has(String(mon.key));
export const isShaymin = (mon) => Boolean(mon) && !mon.isEgg && ['492', 'shaymin-sky'].includes(String(mon.key));

function changeForm(db, rs, mon, toKey) {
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
 * Rotom's room: the old form's move gives way to the new one. With four other moves `replaceIdx` picks the one
 * to forget (`needsReplace` asks for it); going back to normal forgets the form move.
 */
export function changeRotomForm(db, rs, mon, toKey, replaceIdx = null) {
  const form = ROTOM_FORMS.find((f) => f.key === toKey);
  if (!form || !isRotom(mon)) return { ok: false, reason: '로토무를 골라 주세요.' };
  if (String(mon.key) === toKey) return { ok: false, reason: '이미 그 모습이에요.' };
  const old = mon.moves.findIndex((m) => ROTOM_MOVES.has(m.slug));
  if (form.move) {
    const slot = old >= 0 ? old : (mon.moves.length >= 4 ? replaceIdx : null);
    if (old < 0 && mon.moves.length >= 4 && !(slot >= 0 && slot < 4 && slot !== null)) {
      return { ok: false, needsReplace: true, move: form.move, reason: '잊을 기술을 골라 주세요.' };
    }
    learnOrReplaceMove(db, mon, form.move, slot);
  } else if (old >= 0) {
    if (mon.moves.length > 1) mon.moves.splice(old, 1);
    else learnOrReplaceMove(db, mon, 'thunder-shock', old);
  }
  const to = changeForm(db, rs, mon, toKey);
  return { ok: true, mon, msg: form.move ? `로토무가 ${withJosa(form.appliance, '으로', '로')} 들어가 ${withJosa(to.formKo, '이', '가')} 되었다!` : '로토무가 원래 모습으로 돌아왔다!' };
}

/** Why the Gracidea cannot be used on `mon` right now ('' = it can). Sky Forme always turns back. */
export function gracideaBlock(mon, hour = hourNow()) {
  if (!isShaymin(mon)) return '사용 불가';
  if (!(mon.hp > 0)) return '기절함';
  if (mon.key === 'shaymin-sky') return '';
  if (mon.status === 'frz') return '얼어 있어요';
  return isNight(hour) ? `낮(${DAYTIME_KO})에만 쓸 수 있어요` : '';
}

export function useGracidea(db, rs, mon, hour = hourNow()) {
  const reason = gracideaBlock(mon, hour);
  if (reason) return { ok: false, msg: reason === '사용 불가' ? '써도 효과가 없어요.' : reason };
  const to = changeForm(db, rs, mon, mon.key === 'shaymin-sky' ? '492' : 'shaymin-sky');
  return { ok: true, msg: `쉐이미가 ${withJosa(to.formKo, '으로', '로')} 모습을 바꿨다!` };
}

/** Night: every Sky Forme Shaymin of the party turns back. Returns one line for each. */
export function endSkyForme(db, rs, hour = hourNow()) {
  if (!isNight(hour)) return [];
  return (rs?.party || []).filter((mon) => isShaymin(mon) && mon.key === 'shaymin-sky').map((mon) => {
    const own = mon.nickname && mon.nickname !== speciesOf(db, mon.key).nameKo;
    const name = withJosa(own ? mon.nickname : speciesOf(db, '492').nameKo, '이', '가');
    return `밤이 되어 ${name} ${withJosa(changeForm(db, rs, mon, '492').formKo || '랜드폼', '으로', '로')} 돌아갔다!`;
  });
}

export const GRISEOUS_ORB = 'griseous-orb';
const GIRATINA = '487';
const ORIGIN = '487-origin';

/**
 * Giratina holding the Griseous Orb stands in its Origin Forme, without it in its Altered Forme.
 * Called when what `mon` holds changes. Returns the line to show, '' when nothing changed.
 * The party of a battle in progress is left alone (`wearOrbs` looks again when it ends).
 */
export function settleOrbForm(db, rs, mon) {
  if (!mon || mon.isEgg || ![GIRATINA, ORIGIN].includes(String(mon.key))) return '';
  const toKey = mon.heldItem === GRISEOUS_ORB ? ORIGIN : GIRATINA;
  if (toKey === String(mon.key)) return '';
  if (rs?.activeBattle && !rs.activeBattle.outcome && rs.party?.includes(mon)) return '';
  const own = mon.nickname && mon.nickname !== speciesOf(db, mon.key).nameKo;
  const name = withJosa(own ? mon.nickname : speciesOf(db, toKey).nameKo, '이', '가');
  return `${name} ${withJosa(changeForm(db, rs, mon, toKey).formKo, '으로', '로')} 모습을 바꿨다!`;
}

/** After a battle: an orb handed over while it went on works now. */
export const wearOrbs = (db, rs) => (rs?.party || []).filter((mon) => mon?.heldItem === GRISEOUS_ORB).forEach((mon) => settleOrbForm(db, rs, mon));

/** Out of the Distortion World the Origin Forme does not last by itself. */
export const leaveDistortion = (db, rs) => [...(rs?.party || []), ...(rs?.boxes || []).flat()].filter((mon) => String(mon?.key) === ORIGIN).forEach((mon) => settleOrbForm(db, rs, mon));

export const GRACIDEA = 'gracidea';

/** The flower shop has a Gracidea for a trainer who brings Shaymin along. */
export const gracideaWaits = (rs) => !(rs?.bag?.[GRACIDEA] > 0) && (rs?.party || []).some(isShaymin);
export function claimGracidea(rs) {
  if (!gracideaWaits(rs)) return false;
  rs.bag = { ...(rs.bag || {}), [GRACIDEA]: 1 };
  return true;
}
