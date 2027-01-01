/**
 * Looks of one species that share every number: the female picture, Burmy's cloak, Shellos' sea, Unown's letter and
 * the colour of Arceus' plate, the coat of the season and the drive of Genesect. `pokedex.looks[key][look]` lists the pictures a look has of its own ('f' front, 'b' back,
 * 'x' box); '' is the plain look. What a Pokémon was met or born with is kept in `mon.look`; the female, the plate and the drive look
 * follow from the Pokémon itself. Forms with other numbers (Wormadam's cloaks, Rotom) are species of their own.
 * Pure ES module, no DOM.
 */
import { carryAbility } from './pokemon.mjs';
import { configOf } from './region.mjs';
import { markCaught, markSeen } from './state.mjs';

export const UNOWN = '201';
const BURMY = '412';
const WORMADAM = '413';
const ARCEUS = '493';
const SEA = Object.freeze({ '': '서쪽바다', east: '동쪽바다' });
const CLOAK = Object.freeze({ '': '초목도롱', sandy: '모래땅도롱', trash: '슈레도롱' });
const GENESECT = '649';
const COAT = Object.freeze({ '': '봄의 모습', summer: '여름의 모습', autumn: '가을의 모습', winter: '겨울의 모습' });
const DRIVE = Object.freeze({ '': '게노세크트의 모습', douse: '아쿠아카세트', shock: '번개카세트', burn: '블레이즈카세트', chill: '프리즈카세트' });
/** The species that change their coat with the season, and the look of each season. */
const COATED = Object.freeze(['585', '586']);
const COAT_OF = Object.freeze({ spring: '', summer: 'summer', autumn: 'autumn', winter: 'winter' });
const NAMES = Object.freeze({ [BURMY]: CLOAK, 422: SEA, 423: SEA, 585: COAT, 586: COAT, [GENESECT]: DRIVE });
/** Species whose look comes from what they hold, and the number of the item that names it. */
const WORN = Object.freeze({ [ARCEUS]: 'arceus_type', [GENESECT]: 'look' });

const keyOf = (mon) => String(mon?.key ?? mon?.speciesKey ?? '');
const looksOf = (db, key) => db?.pokedex?.looks?.[key] || null;

/** The look `mon` has now ('' = plain, also for a species with one look only). */
export function lookOf(db, mon) {
  const key = keyOf(mon);
  const own = looksOf(db, key);
  if (!own) return '';
  const look = WORN[key] ? db.items?.[mon.heldItem]?.numbers?.[WORN[key]] : own.female ? (mon.gender === 'f' ? 'female' : '') : mon.look;
  return own[look] ? look : '';
}

/** Pokédex entry of a species: a form with numbers of its own stands under the plain one. */
export function dexKeyOf(db, key) {
  const species = db?.pokedex?.species || {};
  const base = String(species[key]?.dexId ?? key);
  return species[base] ? base : String(key);
}

const dexLookCache = new WeakMap();

/**
 * Every look of a Pokédex entry: `{ id, look, species, ko }`, the plain one first; [] when there is only one.
 * `species` = the one whose numbers and pictures count (a form's own, or the entry's with `look`). Arceus' plates are left out.
 */
export function dexLooks(db, key) {
  const { pokedex } = db;
  let all = dexLookCache.get(pokedex);
  if (!all) {
    all = new Map();
    dexLookCache.set(pokedex, all);
  }
  const base = dexKeyOf(db, key);
  if (!all.has(base)) {
    const sp = pokedex.species[base];
    const drawn = base === ARCEUS ? [] : Object.keys(looksOf(db, base) || {}).map((look) => ({ id: look, look, species: sp, ko: drawnKo(base, look) }));
    const forms = [...Object.values(pokedex.species), ...Object.values(pokedex.battleForms || {})]
      .filter((f) => String(f.dexId) === base && String(f.key) !== base)
      .map((f) => ({ id: f.key, look: '', species: f, ko: f.formKo || f.nameKo }));
    const others = [...drawn, ...forms];
    all.set(base, others.length ? [{ id: '', look: '', species: sp, ko: sp.formKo || drawnKo(base, '') }, ...others] : []);
  }
  return all.get(base);
}

function drawnKo(key, look) {
  if (key === UNOWN) return { '': 'A', exc: '!', que: '?' }[look] || look.toUpperCase();
  return NAMES[key]?.[look] ?? (look === 'female' ? '암컷' : '수컷');
}

/** How the looks of an entry come about, one line for the Pokédex ('' for ♀ / ♂). Where a place has a part in it: `config.lookPlaces`. */
const HOW = Object.freeze({
  [BURMY]: '배틀한 곳에서 도롱이를 새로 엮어요. 풀밭·물가는 초목, 땅·동굴은 모래땅, 건물 안은 슈레.',
  [WORMADAM]: '진화할 때 두르고 있던 도롱이가 그대로 남아요.',
  423: '깝질무 때의 모습 그대로 자라요.',
  351: '배틀 중 날씨에 따라 바뀌어요.',
  421: '배틀 중 햇살이 강하면 꽃을 피워요.',
  487: '백금옥을 지니면 오리진폼이 돼요.',
  492: '그라시데아꽃을 쓰면 바뀌고, 밤이 되면 돌아와요.',
  555: '달마모드 특성이면 배틀 중 HP가 절반 이하가 된 턴의 끝에 바뀌어요.',
  585: '계절에 따라 바뀌어요.',
  586: '계절에 따라 바뀌어요.',
  641: '비추는거울을 쓰면 바뀌어요.',
  642: '비추는거울을 쓰면 바뀌어요.',
  645: '비추는거울을 쓰면 바뀌어요.',
  646: '유전자쐐기로 레시라무나 제크로무와 합치면 바뀌어요.',
  647: '신비의칼을 알고 있으면 바뀌어요.',
  648: '배틀에서 옛노래를 맞히면 바뀌어요.',
  [GENESECT]: '카세트를 지니면 바뀌어요.',
});
export const lookHow = (db, key) => configOf(db).lookPlaces?.[dexKeyOf(db, key)] || HOW[dexKeyOf(db, key)] || '';

/** Name of the look `mon` has: `모래땅도롱`, `동쪽바다`, `히트로토무`, `B`. '' for a species with one look and for ♀ / ♂. */
export function lookKo(db, mon) {
  const key = keyOf(mon);
  const sp = db?.pokedex?.species?.[key];
  if (NAMES[key]) return drawnKo(key, lookOf(db, mon));
  if (sp?.formKo) return sp.formKo;
  return key === UNOWN ? drawnKo(key, lookOf(db, mon)) : '';
}

/* ------------------------------------------------------------------ */
/* Pokédex: which looks were met                                       */
/* ------------------------------------------------------------------ */

const lookId = (db, mon) => (dexKeyOf(db, keyOf(mon)) === keyOf(mon) ? lookOf(db, mon) : keyOf(mon));

/** Writes a look down; `id` as in `dexLooks`. */
export function noteLook(db, rs, key, id) {
  const base = dexKeyOf(db, key);
  if (!rs || !dexLooks(db, base).length) return;
  rs.looksSeen ??= {};
  // Met before the looks were written down: the plain one was shown.
  const list = rs.looksSeen[base] ??= rs.pokedexSeen?.includes(base) ? [''] : [];
  if (!list.includes(id)) list.push(id);
}

const mark = (how) => (db, rs, mon) => {
  if (!rs || !mon) return false;
  const key = keyOf(mon);
  const base = dexKeyOf(db, key);
  noteLook(db, rs, key, lookId(db, mon));
  if (base !== key) how(rs, base);
  return how(rs, key);
};
/** Pokédex "seen" / "caught" of a Pokémon in front of the player, with its look. */
export const seeMon = mark(markSeen);
export const catchMon = mark(markCaught);

/** Ids of the looks of `key` met so far. What the player owns counts too. */
export function seenLooks(db, rs, key) {
  const base = dexKeyOf(db, key);
  const met = new Set(rs?.looksSeen?.[base] || (rs?.pokedexSeen?.includes(base) ? [''] : []));
  for (const k of rs?.pokedexSeen || []) if (k !== base && dexKeyOf(db, k) === base) met.add(k);
  for (const mon of [...(rs?.party || []), ...(rs?.boxes || []).flat()]) if (mon && !mon.isEgg && dexKeyOf(db, keyOf(mon)) === base) met.add(lookId(db, mon));
  return dexLooks(db, base).map((l) => l.id).filter((id) => met.has(id));
}

/**
 * The looks the detail page can turn to, where the region names them (`config.detailForms`: entry → look → short name):
 * `{ id, look, species, labelKo, ability, own, met }`, [] for everyone else. `own` = the one `mon` has now.
 */
export function detailLooks(db, rs, mon) {
  const names = configOf(db).detailForms?.[dexKeyOf(db, keyOf(mon))];
  if (!names || mon.isEgg) return [];
  const met = seenLooks(db, rs, keyOf(mon));
  return dexLooks(db, keyOf(mon)).filter((l) => names[l.id]).map((l) => {
    const own = l.id === lookId(db, mon);
    const as = { ability: mon.ability };
    if (!own) carryAbility(as, db.pokedex.species[keyOf(mon)], l.species);
    return { ...l, labelKo: names[l.id], ability: own ? mon.ability : l.species.ability || as.ability, own, met: own || met.includes(l.id) };
  });
}

/** Letters of Unown met, without ! and ?. All 26 (`spots[].letters`) open the last room of the Maniac Tunnel. */
export const lettersMet = (db, rs) => seenLooks(db, rs, UNOWN).filter((id) => id.length < 2).length;

export function normalizeLooksSeen(raw) {
  const out = {};
  for (const [key, list] of Object.entries(raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {})) {
    const looks = [...new Set(Array.isArray(list) ? list : [])].filter((id) => typeof id === 'string' && id.length < 16);
    if (looks.length) out[key] = looks;
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Where a look comes from                                             */
/* ------------------------------------------------------------------ */

/** A wild Pokémon takes one of the looks its place has (`entry.looks`, each as likely as the other). */
export function giveWildLook(mon, entry, rng = Math.random) {
  const looks = entry?.looks;
  if (!looks?.length) return mon;
  const look = looks[Math.floor(rng() * looks.length)];
  if (look) mon.look = look;
  return mon;
}

/** `mon` puts on the coat of `season`. True when it had another one. Nothing for other species, and where there are no seasons (null). */
export function turnLook(db, mon, season) {
  const look = COAT_OF[season];
  if (look == null || !mon || mon.isEgg || !COATED.includes(keyOf(mon)) || (mon.look || '') === look || (look && !looksOf(db, keyOf(mon))?.[look])) return false;
  if (look) mon.look = look;
  else delete mon.look;
  return true;
}

/** The season turned: everyone in the party and the PC changes the coat, and the Pokédex has seen it. True when one of them did. */
export function turnSeason(db, rs, season) {
  const turned = [...(rs?.party || []), ...(rs?.boxes || []).flat(), ...(rs?.pcOverflow || [])].filter((mon) => turnLook(db, mon, season));
  for (const mon of turned) noteLook(db, rs, mon.key, lookOf(db, mon));
  return turned.length > 0;
}

/** Platinum: grass, water, snow and mud give the plant cloak, bare ground and caves the sandy one, buildings the trash one. */
export function cloakOf(enemyGround) {
  const ground = String(enemyGround || '');
  if (/indoors|battle_|league_/.test(ground)) return 'trash';
  return /path_enemy|sand_|rocky_|cave_|distortion|giratina/.test(ground) ? 'sandy' : '';
}

/** End of a battle: every Burmy that was out changes its cloak for the place it fought in. */
export function changeCloaks(party, uids, enemyGround) {
  const look = cloakOf(enemyGround);
  for (const mon of party || []) {
    if (!mon || mon.isEgg || String(mon.key) !== BURMY || !uids?.includes(mon.uid)) continue;
    if (look) mon.look = look;
    else delete mon.look;
  }
}

/** Burmy → Wormadam keeps the cloak: the species Burmy with this look really becomes. */
export function lookTarget(db, mon, toKey) {
  const own = `${toKey}-${mon?.look}`;
  return String(toKey) === WORMADAM && db.pokedex.species[own] ? own : String(toKey);
}
