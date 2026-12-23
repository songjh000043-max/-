import { STARTER_SLUGS } from '../engine/story.mjs';
import { getDaycareCompatibility } from '../engine/daycare.mjs';
import { ROTOM_FORMS } from '../engine/gifts.mjs';
import { SAFARI_MAX_LV, SAFARI_MIN_LV, SAFARI_PLACE, SAFARI_RARES, SAFARI_ZONES } from '../engine/safari.mjs';
import { POND_TABLE, RESORT_PLACE } from '../engine/resort.mjs';
import { HONEY_COMMON, HONEY_MAX_LV, HONEY_MIN_LV, HONEY_RARE, honeyTrees, MUNCHLAX_KEY, MUNCHLAX_TREES } from '../engine/honey.mjs';

function evolutionLine(db, parent, rule) {
  const item = db.items?.[rule.heldItem ?? rule.item]?.nameKo;
  const conditions = [
    rule.gender && (rule.gender === 'female' ? '암컷' : '수컷'),
    rule.timeOfDay && (rule.timeOfDay === 'day' ? '낮' : '밤'),
    rule.happiness && `친밀도 ${rule.happiness} 이상`,
    rule.knownMove && `${db.moves[rule.knownMove].nameKo} 습득`,
    rule.partyKey && `${db.pokedex.species[rule.partyKey].nameKo} 동행`,
    rule.stageId && db.story.stages.find(s => s.id === rule.stageId)?.locationKo,
    item && `${item} ${rule.trigger === 'use-item' ? '사용' : '지니기'}`,
    rule.trigger === 'level-up' && (rule.minLevel ? `Lv.${rule.minLevel} 이상` : '레벨업'),
  ];
  return `진화 · ${parent.nameKo} (${conditions.filter(Boolean).join(' · ')})`;
}

// Only index game data. Roaming progress belongs to the current save.
const indexes = new WeakMap();

function buildIndex(db) {
  const species = db.pokedex.species;
  const lines = new Map(Object.keys(species).map(key => [key, new Set()]));
  const add = (key, line) => lines.get(String(key))?.add(line);
  for (const stage of db.story.stages) {
    const place = stage.locationKo || stage.nameKo;
    for (const { key, minLv = 2, maxLv = minLv, championOnly } of stage.encounters?.pool || []) {
      add(key, `${championOnly ? '챔피언 이후 ' : ''}야생 · ${place} (Lv.${minLv}${maxLv === minLv ? '' : '~' + maxLv})`);
    }
    const boss = stage.wildBoss;
    if (boss) add(boss.key, `${stage.side ? '이벤트' : '야생 보스'} · ${place} (Lv.${boss.level})`);
    if (stage.type === 'starter') {
      for (const key of Object.keys(STARTER_SLUGS)) add(key, `스타팅 · ${place}에서 선택 (Lv.5)`);
    }
  }
  const safariZones = new Map();
  SAFARI_ZONES.forEach((pool, i) => pool.forEach(([key]) => safariZones.set(key, [...(safariZones.get(key) || []), i + 1])));
  const safariLv = `(Lv.${SAFARI_MIN_LV}~${SAFARI_MAX_LV})`;
  for (const [key, zones] of safariZones) {
    add(key, `사파리 · ${SAFARI_PLACE} ${zones.length === SAFARI_ZONES.length ? '모든 구역' : `${zones.join('·')}구역`} ${safariLv}`);
  }
  for (const key of SAFARI_RARES) add(key, `사파리 · ${SAFARI_PLACE} 오늘의 희귀종, 구역은 매일 바뀜 ${safariLv}`);
  const trees = honeyTrees(db).length;
  if (trees) {
    const honeyLv = `(Lv.${HONEY_MIN_LV}~${HONEY_MAX_LV})`;
    for (const [key] of [...HONEY_COMMON, ...HONEY_RARE]) add(key, `달콤한꿀 나무 · 신오 ${trees}곳 ${honeyLv}`);
    add(MUNCHLAX_KEY, `달콤한꿀 나무 · ${trees}곳 중 ${MUNCHLAX_TREES}그루에서만 아주 드물게 ${honeyLv}`);
  }
  for (const key of new Set(POND_TABLE.map((p) => p.key))) {
    const rows = POND_TABLE.filter((p) => p.key === key);
    add(key, `연못 낚시 · ${RESORT_PLACE} (Lv.${Math.min(...rows.map((p) => p.minLv))}~${Math.max(...rows.map((p) => p.maxLv))})`);
  }
  for (const item of Object.values(db.items || {})) {
    if (item.fossilSpecies) add(item.fossilSpecies, `화석 복원 · 무쇠시티 (${item.nameKo}, Lv.20)`);
  }

  for (const gift of db.world?.gifts || []) {
    add(gift.key, `선물 · ${gift.placeKo} ${gift.giverKo} (${gift.egg ? '알' : `Lv.${gift.level}`})`);
  }
  for (const form of ROTOM_FORMS) {
    if (form.move) add(form.key, `폼 체인지 · 영원시티 로토무의 방 (${form.appliance})`);
  }
  add('shaymin-sky', '폼 체인지 · 쉐이미에게 그라시데아꽃 사용 (낮, 꽃향기마을 플라워숍에서 받음)');

  // Start with obtainable parents so an egg cannot be its own only source.
  const parents = new Set([...lines].filter(([, entries]) => entries.size).map(([key]) => key));
  let previousSize;
  do {
    previousSize = parents.size;
    addFamilyLines(db, parents, add);
  } while (parents.size !== previousSize);
  return lines;
}

function addFamilyLines(db, parents, add) {
  const species = db.pokedex.species;
  for (const key of parents) {
    for (const rule of species[key].evolutions || []) {
      if (rule.trigger === 'trade' || rule.minBeauty || !species[rule.toKey]) continue;
      add(rule.toKey, evolutionLine(db, species[key], rule));
      parents.add(String(rule.toKey));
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
      add(eggSpeciesKey, `알 · 신수마을 키우미집 (${species[key].nameKo} 암컷과 호환되는 수컷)`);
      break;
    }
  }
}

export function habitatLines(db, regionState, key) {
  key = String(key);
  if (!db.pokedex.species[key]) return [];
  if (!indexes.has(db)) indexes.set(db, buildIndex(db));
  const result = [...indexes.get(db).get(key)];
  for (const stage of db.story.stages) {
    if (stage.roamer?.key !== key) continue;
    const status = regionState?.pokedexCaught?.includes(key) ? '포획 완료'
      : regionState?.championCleared && regionState.roamers?.[key] ? '이벤트 완료, 야생에서 출현 중' : '이벤트 후 야생에서 출현';
    result.push(`떠돌이 · ${stage.locationKo} ${status} (Lv.${stage.roamer.level})`);
  }
  return result.length ? result : ['신오지방에서 확인된 획득처 없음'];
}
