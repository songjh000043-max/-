/**
 * Wild Pokémon of a place: its grass or cave, the spots beside it, the water (surfing and the three rods).
 * Data: `place.encounters = { targetWins?, landKo?, spots?: [{ id, nameKo, kind, bg?, enemyGround?, playerGround?, hm? }],
 * pool: [{ key, minLv, maxLv, rate, spot?, championOnly?, daily? }] }` on a stage or a town. An entry without `spot` lives in
 * the place itself; of the `daily` ones a single species is there each day. `targetWins` makes the place a road (wild Pokémon step in between its trainers); without it they are
 * only met by looking for them. Pure ES module, no DOM.
 */
import { withJosa } from './josa.mjs';
import { createMon } from './pokemon.mjs';
import { markSeen } from './state.mjs';

const WATER = { bg: 'bg/water_day.png', enemyGround: 'grounds/water_enemy_day.png', playerGround: 'grounds/water_player_day.png' };
/** Water spots are the same everywhere, so the data only names them in `entry.spot`. */
const WATER_SPOTS = Object.freeze({
  surf: { id: 'surf', nameKo: '파도타기', kind: 'surf', hm: 'surf' },
  old: { id: 'old', nameKo: '낡은낚싯대', kind: 'rod', item: 'old-rod' },
  good: { id: 'good', nameKo: '좋은낚싯대', kind: 'rod', item: 'good-rod' },
  super: { id: 'super', nameKo: '대단한낚싯대', kind: 'rod', item: 'super-rod' },
});
export const MAIN_SPOT = 'main';

export const wildPool = (place) => (Array.isArray(place?.encounters?.pool) ? place.encounters.pool : []);
const spotOf = (entry) => entry.spot || MAIN_SPOT;

/** Entries that can turn up in this save (species in the game, post-game ones after the Hall of Fame). */
function entriesNow(db, place, rs, now = Date.now()) {
  const list = wildPool(place).filter((e) => (e.rate ?? 1) > 0 && (!e.championOnly || rs?.championCleared)
    && (!db?.pokedex || db.pokedex.species[e.key]));
  const today = dailyOf(list, now);
  return list.filter((e) => !e.daily || e === today);
}

/** The entry of the day; the next one takes its place at local midnight. */
function dailyOf(list, now) {
  const daily = list.filter((e) => e.daily);
  const day = Math.floor((now - new Date(now).getTimezoneOffset() * 60000) / 86400000);
  return daily[day % daily.length] || null;
}

/** Every spot of a place by its data: `{ id, nameKo, kind: 'walk' | 'surf' | 'rod', bg, enemyGround, playerGround }`. */
export function spotsOf(place) {
  const ids = [...new Set(wildPool(place).map(spotOf))];
  const named = new Map((place?.encounters?.spots || []).map((s) => [s.id, s]));
  const own = { bg: place?.bg, enemyGround: place?.enemyGround, playerGround: place?.playerGround };
  // In a cave the water keeps the cave's walls behind it.
  const water = /cave/.test(place?.bg || '') ? { ...WATER, bg: place.bg } : WATER;
  const order = [MAIN_SPOT, ...named.keys(), ...Object.keys(WATER_SPOTS)];
  return ids.sort((a, b) => order.indexOf(a) - order.indexOf(b)).map((id) => {
    if (WATER_SPOTS[id]) return { ...water, ...WATER_SPOTS[id] };
    const given = named.get(id);
    return { ...own, id, nameKo: place?.encounters?.landKo || place?.locationKo || place?.nameKo || '', ...given, kind: 'walk' };
  });
}

/** The spots of a place for this save: `open`, else why not. Rods not owned yet are left out. */
export function wildSpots(db, place, rs) {
  const live = new Set(entriesNow(db, place, rs).map(spotOf));
  return spotsOf(place).filter((s) => live.has(s.id) && (!s.item || rs?.devMode === true || rs?.bag?.[s.item] > 0)).map((s) => {
    const open = !s.hm || rs?.devMode === true || Boolean(rs?.hms?.includes(s.hm));
    const hmKo = db?.rules?.hms?.find((h) => h.id === s.hm)?.nameKo;
    const today = entriesNow(db, place, rs).find((e) => e.daily && spotOf(e) === s.id);
    return { ...s, open, todayKo: today ? `오늘은 ${db.pokedex.species[today.key].nameKo}` : '', lockKo: open ? '' : `${withJosa(hmKo && hmKo !== s.nameKo ? hmKo : '비전기술', '을', '를')} 얻으면 열려요` };
  });
}

/** The spot the player chose here, or null for "anywhere on foot". */
export function chosenSpot(db, place, rs) {
  const id = rs?.stageProgress?.spot;
  return (id && wildSpots(db, place, rs).find((s) => s.id === id && s.open)) || null;
}

const pickBy = (list, weight, rng) => {
  let roll = rng() * list.reduce((sum, x) => sum + weight(x), 0);
  for (const x of list) {
    roll -= weight(x);
    if (roll < 0) return x;
  }
  return list.at(-1);
};

/**
 * One wild Pokémon of `place`: `{ mon, spot }`, or null when nothing lives in the open spots.
 * `spotId` looks in that spot only; otherwise one of the open spots on foot, each as likely as the other.
 */
export function drawWild(db, place, rs, { spotId = null, rng = Math.random } = {}) {
  const spots = wildSpots(db, place, rs).filter((s) => s.open && (spotId ? s.id === spotId : s.kind === 'walk'));
  if (!spots.length) return null;
  const spot = pickBy(spots, () => 1, rng);
  const entry = pickBy(entriesNow(db, place, rs).filter((e) => spotOf(e) === spot.id), (e) => e.rate ?? 1, rng);
  const lo = entry.minLv ?? 2;
  const hi = entry.maxLv ?? lo;
  const level = lo + Math.floor(rng() * (hi - lo + 1));
  const mon = createMon(db, entry.key, level, {
    originRegion: 'sinnoh',
    metLocation: (spot.kind === 'walk' && spot.nameKo) || place.locationKo || place.nameKo || '야생',
    metLevel: level,
  });
  if (rs) markSeen(rs, mon.key);
  return { mon, spot };
}

/** `createBattle` options of a wild Pokémon found at `spot`. */
export const wildBattleOpts = ({ mon, spot }, stageId = null) => ({
  kind: 'wild',
  wildMon: mon,
  catchable: true,
  bg: spot?.bg,
  enemyGround: spot?.enemyGround,
  playerGround: spot?.playerGround,
  stageId,
});

/** First line of the battle ('' = the usual one). */
export const wildIntroKo = ({ mon, spot }) => (spot?.kind === 'rod' ? `낚아 올린 야생 ${withJosa(mon.nickname, '이', '가')} 나타났다!` : '');
