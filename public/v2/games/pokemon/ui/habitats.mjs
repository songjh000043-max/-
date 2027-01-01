import { roamersOf, starterSlugs, veilHidden } from '../engine/story.mjs';
import { getDaycareCompatibility } from '../engine/daycare.mjs';
import { evolutionNote } from '../engine/pokemon.mjs';
import { ROTOM_FORMS } from '../engine/gifts.mjs';
import { dexKeyOf, dexLooks, lookTarget } from '../engine/looks.mjs';
import { withJosa } from '../engine/josa.mjs';
import { otherHomeKo, regionOf } from '../engine/region.mjs';
import { placeNameOf, tradeWantKo } from '../engine/people.mjs';
import { hasFeature, onSide, regionShortKo, textOf } from '../engine/region.mjs';
import { hasSafariAreas, loadSafariAreas, safariAreas, safariPlace, SAFARI_SPOTS, SAFARI_ZONES, safariHabitats } from '../engine/safari.mjs';
import { facilitiesOf } from '../engine/town_services.mjs';
import { partsOf, spotOf, spotsOf, swarmPools, wildPool } from '../engine/wild.mjs';
import { DAY_PARTS, SEASONS, seasonKo } from '../engine/clock.mjs';
import { POND_TABLE, RESORT_PLACE } from '../engine/resort.mjs';
import { facilityTownKo } from './menu_kit.mjs';
import { HONEY_COMMON, HONEY_MAX_LV, HONEY_MIN_LV, HONEY_RARE, honeyTrees, MUNCHLAX_KEY, MUNCHLAX_TREES } from '../engine/honey.mjs';

function evolutionLine(db, parent, rule) {
  const item = db.items?.[rule.heldItem ?? rule.item]?.nameKo;
  const conditions = [
    rule.gender && (rule.gender === 'female' ? '암컷' : '수컷'),
    rule.timeOfDay && (rule.timeOfDay === 'day' ? '낮' : '밤'),
    evolutionNote(rule),
    rule.happiness && `친밀도 ${rule.happiness} 이상`,
    rule.knownMove && `${db.moves[rule.knownMove].nameKo} 습득`,
    rule.partyKey && `${db.pokedex.species[rule.partyKey].nameKo} 동행`,
    rule.stageId && db.story.stages.find(s => s.id === rule.stageId)?.locationKo,
    item && `${item} ${rule.trigger === 'use-item' ? '사용' : '지니기'}`,
    rule.trigger === 'level-up' && (rule.minLevel ? `Lv.${rule.minLevel} 이상` : '레벨업'),
  ];
  return `진화 · ${parent.nameKo} (${conditions.filter(Boolean).join(' · ')})`;
}

const levels = (lo, hi, parts = null, seasons = null) => `(Lv.${lo}${hi === lo ? '' : `~${hi}`}${seasons ? `, ${seasons.map(seasonKo).join('·')}에만` : ''}${whenKo(parts)})`;
const WATER_NAMED = 3;
const widen = (map, id, row, lo, hi, parts = null, seasons = null) => {
  const at = map.get(id) || { ...row, lo, hi, parts, seasons };
  map.set(id, { ...at, lo: Math.min(at.lo, lo), hi: Math.max(at.hi, hi), parts: joinParts(at.parts, parts), seasons: joinSeasons(at.seasons, seasons) });
};

/** `아침·밤에` for what is not there all day; `parts` = indices of `DAY_PARTS`, null = always. */
const whenKo = (parts) => (parts ? `, ${parts.map((i) => DAY_PARTS[i].nameKo).join('·')}에만` : '');
const joinParts = (a, b) => {
  if (!a || !b) return null;
  const all = [...new Set([...a, ...b])].sort();
  return all.length === DAY_PARTS.length ? null : all;
};
/** The same for `season` of an entry: null = the whole year. */
const joinSeasons = (a, b) => {
  if (!a || !b) return null;
  const all = SEASONS.filter((id) => a.includes(id) || b.includes(id));
  return all.length === SEASONS.length ? null : all;
};

/** A species that changes its coat: one line for each, with every place it is met at. */
function addCoats(db, places, add) {
  const coats = new Map();
  for (const place of places) {
    for (const e of wildPool(place)) {
      if (!e.season || e.looks?.length !== 1) continue;
      const id = `${e.key}|${e.looks[0]}`;
      const at = coats.get(id) || { key: e.key, look: e.looks[0], in: new Set() };
      at.in.add(place.locationKo || place.nameKo);
      coats.delete(id);
      widen(coats, id, at, e.minLv, e.maxLv, partsOf(e), e.season);
    }
  }
  for (const { key, look, in: where, lo, hi, parts, seasons } of coats.values()) add(key, `야생 · ${dexLooks(db, key).find((l) => l.id === look).ko} · ${[...where].join(', ')} ${levels(lo, hi, parts, seasons)}`);
}

/** Wild Pokémon of every road, cave and waterside: a line for each spot on foot, and one for each way over the water. */
function addWild(db, side, add) {
  const walks = new Map();
  const places = [...db.story.stages, ...(db.world?.towns || [])].filter((p) => wildPool(p).length);
  const water = new Map();
  addCoats(db, places, add);
  for (const place of places) {
    const placeKo = place.locationKo || place.nameKo;
    for (const spot of spotsOf(place)) {
      const rows = new Map();
      for (const e of wildPool(place).filter((x) => (x.spot || 'main') === spot.id && onSide(side, x) && !(x.season && x.looks))) {
        widen(rows, `${e.key}|${e.championOnly ? 1 : ''}`, { key: e.key, late: e.championOnly, daily: e.daily }, e.minLv ?? 2, e.maxLv ?? e.minLv ?? 2, partsOf(e), e.season);
      }
      if (spot.kind === 'walk') {
        const nameKo = /번도로/.test(spot.nameKo) || spot.nameKo.startsWith(placeKo) || !placeKo ? spot.nameKo : `${placeKo} ${spot.nameKo}`;
        // Two roads of the same name (the two ends of Route 211) share one line.
        for (const r of rows.values()) {
          widen(walks, `${r.key}|${r.late ? 1 : ''}|${nameKo}`, { key: r.key, textKo: `${r.late ? '챔피언 이후 ' : ''}야생 · ${nameKo}${r.daily ? ' 날마다 바뀜' : ''}${spot.letters ? ', 안농의 글자를 모두 만난 뒤' : ''}` }, r.lo, r.hi, r.parts, r.seasons);
        }
        addSpecial(place, spot, nameKo, add);
        continue;
      }
      addSpecial(place, spot, `${placeKo} ${spot.nameKo}`, add);
      const way = water.get(spot.id) || { nameKo: spot.nameKo, all: new Set(), keys: new Map() };
      water.set(spot.id, way);
      way.all.add(placeKo);
      for (const { key, lo, hi, seasons } of rows.values()) {
        const at = way.keys.get(key) || { in: new Set(), lo: Infinity, hi: 0, seasons };
        at.in.add(placeKo);
        way.keys.set(key, { in: at.in, lo: Math.min(at.lo, lo), hi: Math.max(at.hi, hi), seasons: joinSeasons(at.seasons, seasons) });
      }
    }
  }
  for (const { key, textKo, lo, hi, parts, seasons } of walks.values()) add(key, `${textKo} ${levels(lo, hi, parts, seasons)}`);
  for (const { nameKo, all, keys } of water.values()) {
    for (const [key, at] of keys) {
      const names = [...at.in];
      const rest = names.length - WATER_NAMED;
      const where = names.length === all.size ? '할 수 있는 모든 곳' : names.slice(0, WATER_NAMED).join(', ') + (rest > 0 ? ` 외 ${rest}곳` : '');
      add(key, `${nameKo} · ${where} ${levels(at.lo, at.hi, null, at.seasons)}`);
    }
  }
}

/** What only a mass outbreak or the Poké Radar brings to a spot. */
function addSpecial(place, spot, nameKo, add) {
  const { swarms = [], radar } = place.encounters;
  const usual = new Set(wildPool(place).filter((e) => spotOf(e) === spot.id).map((e) => e.key));
  for (const swarm of swarms) {
    for (const r of swarmPools(swarm)[spot.id] || []) if (r.rate > 0) add(r.key, `대량발생 · ${nameKo}, 전국도감을 받은 뒤 ${levels(r.minLv, r.maxLv)}`);
  }
  for (const r of radar?.[spot.id] || []) if (r.rate > 0 && !usual.has(r.key)) add(r.key, `포켓트레 · ${nameKo}의 세게 흔들리는 풀숲 ${levels(r.minLv, r.maxLv)}`);
}

// Only index game data. Roaming progress belongs to the current save.
// A region whose roads differ by an earlier choice (`variant` of a pool) has one for each side.
const indexes = new WeakMap();

function buildIndex(db, side) {
  const species = db.pokedex.species;
  const lines = new Map(Object.keys(species).map(key => [key, new Set()]));
  const add = (key, line) => lines.get(String(key))?.add(line);
  for (const stage of db.story.stages) {
    const place = stage.locationKo || stage.nameKo;
    // Whoever is waited for there, whichever way the story went (`variants`).
    const waiting = new Map();
    for (const boss of [stage.wildBoss, ...Object.values(stage.variants?.map || {}).map((v) => v.wildBoss)]) if (boss) widen(waiting, boss.key, {}, boss.level, boss.level);
    for (const [key, { lo, hi }] of waiting) add(key, `이벤트 · ${place} ${levels(lo, hi)}`);
    if (stage.type === 'starter') {
      for (const key of Object.keys(starterSlugs(db))) add(key, `첫 파트너 · ${place}, ${textOf(db, 'starterTitleKo')} (Lv.5)`);
    }
  }
  addWild(db, side, add);
  for (const { placeId, minLv, maxLv, pokemon } of hasFeature(db, 'hiddenGrotto') ? db.facilities?.hiddenHollows?.places || [] : []) {
    const at = db.story.stages.find((s) => s.id === placeId);
    for (const key of pokemon.flat()) add(key, `은혈 · ${at?.locationKo || at?.nameKo || ''} ${levels(minLv, maxLv)}`);
  }
  for (const { key, spot, zones, minLv, maxLv, rare, when, national } of hasFeature(db, 'safari') ? safariHabitats(db) : []) {
    const where = zones.length === SAFARI_ZONES.length ? '모든 구역' : `${zones.join('·')}구역`;
    const how = SAFARI_SPOTS.find((x) => x.id === spot)?.nameKo;
    add(key, `사파리 · ${safariPlace(db)} ${rare ? `오늘의 희귀종, ${national ? '전국도감을 받은 뒤 ' : ''}구역은 매일 바뀜` : `${where}${how ? ` ${how}` : ''}`} ${levels(minLv, maxLv, when)}`);
  }
  const trees = honeyTrees(db).length;
  if (trees) {
    const honeyLv = `(Lv.${HONEY_MIN_LV}~${HONEY_MAX_LV})`;
    for (const [key] of [...HONEY_COMMON, ...HONEY_RARE]) add(key, `달콤한꿀 나무 · ${regionShortKo(db)} ${trees}곳 ${honeyLv}`);
    add(MUNCHLAX_KEY, `달콤한꿀 나무 · ${trees}곳 중 ${MUNCHLAX_TREES}그루에서만 아주 드물게 ${honeyLv}`);
  }
  if (hasFeature(db, 'resort')) for (const key of new Set(POND_TABLE.map((p) => p.key))) {
    const rows = POND_TABLE.filter((p) => p.key === key);
    add(key, `연못 낚시 · ${RESORT_PLACE} (Lv.${Math.min(...rows.map((p) => p.minLv))}~${Math.max(...rows.map((p) => p.maxLv))})`);
  }
  const fossilTown = facilityTownKo(db, 'fossil');
  if (fossilTown) for (const item of Object.values(db.items || {})) {
    if (item.fossilSpecies) add(item.fossilSpecies, `화석 복원 · ${fossilTown} (${item.nameKo}, Lv.20)`);
  }

  for (const gift of db.world?.gifts || []) {
    add(gift.key, `선물 · ${gift.placeKo} ${gift.giverKo} (${gift.egg ? '알' : `Lv.${gift.level}`})`);
  }
  for (const p of db.world?.people || []) {
    if (p.kind === 'trade') add(p.give.key, `교환 · ${placeNameOf(db, p)} ${withJosa(p.nameKo, '이', '가')} ${p.want ? withJosa(tradeWantKo(db, p), '과', '와') : '어떤 포켓몬이든'} 바꿔 줘요`);
  }
  const corner = facilitiesOf(db)?.gameCorner;
  for (const p of corner?.prizes || []) {
    if (p.kind === 'mon') add(p.key, `경품 · ${corner.placeKo} (Lv.${p.level}, ${p.coins.toLocaleString('ko-KR')}코인)`);
  }
  const rotomTown = facilityTownKo(db, 'rotom_room');
  if (rotomTown) for (const form of ROTOM_FORMS) {
    if (form.move) add(form.key, `폼 체인지 · ${rotomTown} 로토무의 방 (${form.appliance})`);
  }
  const flowerTown = facilityTownKo(db, 'flower');
  if (flowerTown) add('shaymin-sky', `폼 체인지 · 쉐이미에게 그라시데아꽃 사용 (낮, ${flowerTown} 플라워숍에서 받음)`);

  // Start with obtainable parents so an egg cannot be its own only source.
  const parents = new Set([...lines].filter(([, entries]) => entries.size).map(([key]) => key));
  let previousSize;
  do {
    previousSize = parents.size;
    addFamilyLines(db, parents, add);
  } while (parents.size !== previousSize);
  addRest(db, lines, parents, add);
  return lines;
}

const DITTO = '132';
/** For who has no line of its own yet: another form of it that is met (it fills the same entry), or the egg of a grown one without a gender, which only Ditto brings. */
function addRest(db, lines, parents, add) {
  const species = db.pokedex.species;
  const bare = (key) => key != null && lines.get(String(key))?.size === 0;
  for (const key of parents) {
    const base = dexKeyOf(db, key);
    if (base !== key && bare(base)) for (const line of [...lines.get(key)].filter((l) => l.startsWith('이벤트 · '))) add(base, `${line.replace(/ \(/, ` ${species[key].formKo || species[key].nameKo} (`)}`);
    if (species[key].genderRate !== -1 || !parents.has(DITTO)) continue;
    const slots = [{ mon: { key, gender: null } }, { mon: { key: DITTO, gender: null } }];
    const { eggSpeciesKey } = getDaycareCompatibility(db, { daycare: { slots } });
    if (bare(eggSpeciesKey)) add(eggSpeciesKey, `알 · ${`${facilityTownKo(db, 'daycare')} 키우미집`.trim()} (${withJosa(species[key].nameKo, '과', '와')} 메타몽)`);
  }
}

function addFamilyLines(db, parents, add) {
  const species = db.pokedex.species;
  for (const key of parents) {
    for (const rule of species[key].evolutions || []) {
      if (rule.trigger === 'trade' || !species[rule.toKey]) continue;
      add(rule.toKey, evolutionLine(db, species[key], rule));
      parents.add(String(rule.toKey));
      // Wormadam keeps the cloak Burmy wore.
      for (const { look, ko } of dexLooks(db, key)) {
        const toKey = lookTarget(db, { look }, rule.toKey);
        if (toKey === String(rule.toKey)) continue;
        add(toKey, evolutionLine(db, { nameKo: `${ko} ${species[key].nameKo}` }, rule));
        parents.add(toKey);
      }
    }
  }
  const males = [...parents].filter(key => species[key].genderRate >= 0 && species[key].genderRate < 8);
  for (const key of parents) {
    if (!(species[key].genderRate > 0)) continue;
    for (const male of males) {
      const slots = [{ mon: { key, gender: 'f' } }, { mon: { key: male, gender: 'm' } }];
      const { eggSpeciesKey } = getDaycareCompatibility(db, { daycare: { slots } });
      if (!eggSpeciesKey) continue;
      parents.add(eggSpeciesKey);
      add(eggSpeciesKey, `알 · ${`${facilityTownKo(db, 'daycare')} 키우미집`.trim()} (${species[key].nameKo} 암컷과 호환되는 수컷)`);
      break;
    }
  }
}

export function habitatLines(db, regionState, key) {
  key = String(key);
  if (!db.pokedex.species[key]) return [];
  const made = indexes.get(db) || new Map();
  const index = made.get(regionState?.variant) || buildIndex(db, regionState);
  // The areas of a Safari Zone are read on their own: without them the list is not finished yet.
  if (hasSafariAreas(db) && !safariAreas(db)) loadSafariAreas(db).catch(() => {});
  else indexes.set(db, made.set(regionState?.variant, index));
  const result = veilHidden(db, regionState, [...index.get(key)]);
  for (const stage of db.story.stages) {
    const roamer = roamersOf(stage).find((r) => r.key === key);
    if (!roamer) continue;
    const status = regionState?.pokedexCaught?.includes(key) ? '포획 완료'
      : (regionState?.championCleared || regionState?.completedStages?.includes(regionOf(db).roamAfterStageId)) && regionState.roamers?.[key] ? '이벤트 완료, 야생에서 출현 중' : '이벤트 후 야생에서 출현';
    result.push(`떠돌이 · ${stage.locationKo} ${status} (Lv.${roamer.level})`);
  }
  // Legends of another region: this one has no place for them, so the Pokédex names the region they live in.
  const elsewhere = otherHomeKo(db, key);
  if (!result.length && elsewhere) return [`${elsewhere}에서 만날 수 있다`];
  return result.length ? result : ['미발견'];
}
