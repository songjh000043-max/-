/** Release 406·407: 원작 신오 야생에 나오는데 게임에 없던 42종과 그 진화 계열 = 61종, 뒤뜰의 날마다 바뀌는 포켓몬 9종, 대량발생·포켓트레의 93종, 전국도감 뒤 대습초원의 10종, 떠도는 새와 레지 6종, 화석에서 되살리는 9종, GBA 카트리지로 나오던 24종과 그 진화 7종(422). 데이터·그림·진화·새 특성과 기술의 효과. */
import { test, expect } from '@playwright/test';
import { existsSync, readFileSync } from 'node:fs';
import { createBattle, computeDamage, stepBattle } from '../../public/v2/games/pokemon/engine/battle.mjs';
import { getDaycareCompatibility, tickDaycareProgress } from '../../public/v2/games/pokemon/engine/daycare.mjs';
import { arceusLock, createMon, evolutionNote, evolveMon, getLevelUpEvolutionCandidates, getUsableEvoTargets } from '../../public/v2/games/pokemon/engine/pokemon.mjs';
import { useFieldItem } from '../../public/v2/games/pokemon/engine/story.mjs';
import { chooseSmartPlayerAction, settleExpGains } from '../../public/v2/games/pokemon/engine/speed.mjs';
import { tutorMoves } from '../../public/v2/games/pokemon/engine/frontier.mjs';
import { shownGender } from '../../public/v2/games/pokemon/ui/pt_kit.mjs';
import { itemSources } from '../../public/v2/games/pokemon/engine/item_sources.mjs';
import { safariHabitats } from '../../public/v2/games/pokemon/engine/safari.mjs';
import { drawWild, wildPool } from '../../public/v2/games/pokemon/engine/wild.mjs';
import { readCensus } from './games-kit.mjs';

const ROOT = new URL('../../public/v2/games/pokemon/', import.meta.url);
const load = (name) => JSON.parse(readFileSync(new URL(`data/${name}.json`, ROOT)));
const db = Object.fromEntries(['pokedex', 'moves', 'abilities', 'items', 'rules'].map((name) => [name, load(name)]));
Object.assign(db, { story: load('sinnoh_story'), world: load('sinnoh_world') });
const metrics = load('sprite_metrics');
const species = db.pokedex.species;

const NEW = `구구 피죤 피죤투 꼬렛 레트라 깨비참 뚜벅쵸 냄새꼬 라플레시아 디그다 닥트리오 발챙이 슈륙챙이 강챙이 모다피 우츠동 우츠보트 쥬쥬 쥬레곤 셀러 파르셀
  또가스 쏘드라 시드라 별가사리 아쿠스타 루주라 라프라스 미뇽 신뇽 망나뇽 레디바 레디안 페이검 아리아도스 초라기 랜턴 아르코 왕구리 침바루 킹드라 뽀뽀라 비구술 비나방
  볼비트 네오비트 샤프니아 샤크니아 고래왕자 고래왕 선인왕 밤선인 가재군 가재장군 어둠대신 다크펫 대굴레오 씨레오 씨카이저 시라칸 사랑동이
  나옹 페르시온 푸푸린 푸린 푸크린 플러시 마이농 메타몽 캐스퐁`.split(/\s+/);
const RADAR = `
  니드런♀ 니드리나 니드퀸 니드런♂ 니드리노 니드킹 콘팡 도나리 망키 성원숭 야돈 야도란 파오리 두두 두트리오 질퍽이 슬리프 슬리퍼 크랩 킹크랩 찌리리공 붐볼 탕구리 텅구리 시라소몬 홍수몬 쁘사이저 켄타로스 꼬리선 다꼬리 네이티 네이티오 메리프 보송송 전룡 통통코
  두코 솜솜코 해너츠 해루미 야도킹 마자용 노고치 블루 그랑블루 코산호 딜리버드 코코리 코리갑 노라키 루브도 배루키 카포에라 밀탱크 애버라스 데기라스 마기라스 포챠나 지그제구리 직구리 테일로 스왈로 게을로 발바로 게을킹 토중몬 아이스크 껍질몬 소곤룡 노공룡 폭음룡
  마크탕 하리뭉 에나비 델케티 가보리 갱도라 보스로라 썬더라이 썬더볼트 코터스 피그점프 피그킹 얼루기 오뚝군 점토도리 마자 아공이 쉘곤 보만다 메탕 메탕구 메타그로스`.trim().split(/\s+/);
const MARSH = '파라스 파라섹트 아라리 나시 캥카 버섯꼬 버섯모 꼴깍몬 꿀꺽몬 켈리몬'.split(' ');
const LEGENDS = '프리져 썬더 파이어 레지락 레지아이스 레지스틸'.split(' ');
const FOSSIL = '암나이트 암스타 투구 투구푸스 프테라 릴링 릴리요 아노딥스 아말도'.split(' ');
const DUAL = `캐터피 단데기 버터플 뿔충이 딱충이 독침붕 아보 아보크 모래두지 고지 식스테일 나인테일 가디 윈디 피콘 쏘콘 단단지 깜지곰 링곰 연꽃몬 로토스 로파파 도토링 잎새코 다탱구
  깜까미 입치트 쟝고 세비퍼 루나톤 솔록`.split(/\s+/);
// 성도 Wave 1: 관동·성도 스타팅 계열, 뮤츠·뮤, 성도 전설 6종, 톱치 계열. 신오에서는 얻을 수 없다(games-pokemon-johto-data.spec.mjs).
const JOHTO = `이상해씨 이상해풀 이상해꽃 파이리 리자드 리자몽 꼬부기 어니부기 거북왕 뮤츠 뮤 치코리타 베이리프 메가니움 브케인 마그케인 블레이범 리아코 엘리게이 장크로다일
  라이코 앤테이 스이쿤 루기아 칠색조 세레비 톱치 비브라바 플라이곤`.split(/\s+/);
// 호연 Wave 1의 19종: 호연 스타팅 계열 9, 진주몽 계열 3, 호연 전설 7
const HOENN = `나무지기 나무돌이 나무킹 아차모 영치코 번치코 물짱이 늪짱이 대짱이 진주몽 헌테일 분홍장이 라티아스 라티오스 가이오가 그란돈 레쿠쟈 지라치 테오키스`.split(' ');
// 하나 Wave 1의 163: 종 156과 지속 폼 7. 폼은 원종과 이름이 같아 이름이 아니라 키로 견준다(games-pokemon-unova-data.spec.mjs).
const UNOVA_KEYS = [...Array.from({ length: 156 }, (_, i) => String(494 + i)), '550-blue', '641-therian', '642-therian', '645-therian', '646-black', '646-white', '647-resolute'];
const ADDED = [...NEW, ...RADAR, ...MARSH, ...LEGENDS, ...FOSSIL, ...DUAL, ...JOHTO, ...HOENN];
const byName = Object.fromEntries(Object.values(species).map((sp) => [sp.nameKo, sp]));

test('새 종은 모두 데이터가 빠짐없고 기존 종과 같은 칸을 쓴다', () => {
  expect([NEW.length, RADAR.length]).toEqual([70, 93]);
  expect(ADDED.filter((n) => !byName[n])).toEqual([]);
  expect(Object.keys(species)).toHaveLength(readCensus().species);
  expect(db.pokedex.sinnohOrder).toHaveLength(210);
  // Only some species hold something in the wild or have a Platinum tutor move.
  const OWN = ['heldItems', 'ptTutor', 'eggMoves'];
  const columns = (sp) => Object.keys(sp).filter((k) => !OWN.includes(k));
  const fields = columns(species[25]);
  for (const name of ADDED) {
    const sp = byName[name];
    expect(columns(sp), name).toEqual(fields);
    expect(db.pokedex.trainerSpecies[sp.key], name).toBeUndefined();
    expect(sp.sinnohNo, name).toBeNull();
    for (const stat of ['hp', 'atk', 'def', 'spa', 'spd', 'spe']) expect(sp.baseStats[stat], name).toBeGreaterThan(0);
    for (const type of sp.types) expect(db.rules.typesKo[type], name).toBeTruthy();
    expect(db.rules.expTables[sp.growthRate], name).toBeTruthy();
    for (const f of ['baseExp', 'captureRate', 'heightM', 'weightKg']) expect(sp[f], `${name} ${f}`).toBeGreaterThan(0);
    expect(sp.genusKo, name).toMatch(/포켓몬$/);
    expect(sp.flavorKo.length, name).toBeGreaterThan(15);
    expect(sp.flavorKo, name).not.toMatch(/[\r\n]/);
    expect(sp.eggGroups.length, name).toBeGreaterThan(0);
    expect(sp.abilities.filter((a) => !db.abilities[a]), name).toEqual([]);
    expect(sp.abilities.length, name).toBeGreaterThan(0);
    expect(sp.levelUpMoves.some(([lv]) => lv <= 1), name).toBe(true);
    expect([...sp.levelUpMoves.map(([, m]) => m), ...sp.tmMoves].filter((m) => !db.moves[m]), name).toEqual([]);
    for (const side of ['front', 'back', 'box']) expect(existsSync(new URL(`assets/${sp.sprites[side]}`, ROOT)), `${name} ${side}`).toBe(true);
    for (const side of ['front', 'back']) expect(existsSync(new URL(`assets/pokemon/${side}/${sp.key}_shiny.png`, ROOT)), `${name} 이로치 ${side}`).toBe(true);
    expect(metrics.bottomTrim[sp.sprites.front], name).toBeGreaterThanOrEqual(0);
    expect(metrics.pose[sp.sprites.front], name).toMatchObject({ shadow: expect.stringMatching(/none|small|medium|large/) });
    for (const lv of [1, 30, 100]) {
      const mon = createMon(db, sp.key, lv);
      expect(mon.moves.length, `${name} Lv.${lv}`).toBeGreaterThan(0);
      expect(Object.values(mon.stats).every((v) => v > 0), name).toBe(true);
    }
  }
});

test('기본 친밀도: 이어롤과 신오의 전설은 0에서 시작한다', () => {
  for (const key of ['427', '483', '484', '486', '487', '487-origin', '491', '493']) {
    expect(species[key].baseHappiness, key).toBe(0);
    expect(createMon(db, key, 20).happiness, key).toBe(0);
  }
  expect(createMon(db, '387', 20).happiness).toBe(species[387].baseHappiness);
  expect(species[387].baseHappiness).toBeGreaterThan(0);
});

test('노력치: 모든 종이 원작 값을 갖고, 종족값 어림과 다른 종도 원작대로다', () => {
  const STATS = ['hp', 'atk', 'def', 'spa', 'spd', 'spe'];
  const all = Object.values(species);
  const sum = (o) => Object.values(o || {}).reduce((a, b) => a + b, 0);
  const bad = all.filter(({ evYield: y }) => !y || sum(y) < 1 || sum(y) > 3 || Object.entries(y).some(([k, n]) => !STATS.includes(k) || !Number.isInteger(n) || n < 1));
  expect(bad.map((sp) => sp.nameKo)).toEqual([]);
  // The guess used before the data was there: the highest base stat(s), 1 to 3 by the base-stat total.
  const guess = ({ baseStats: b }) => {
    const total = sum(b);
    const top = Math.max(...Object.values(b));
    return Object.fromEntries(STATS.filter((k) => b[k] === top).map((k) => [k, total >= 530 ? 3 : total >= 450 ? 2 : 1]));
  };
  const same = (a, b) => STATS.every((k) => (a[k] || 0) === (b[k] || 0));
  expect(all.filter((sp) => !same(sp.evYield, guess(sp)))).toHaveLength(readCensus().evExceptions);
  expect(Object.fromEntries(STATS.map((k) => [k, all.reduce((n, sp) => n + (sp.evYield[k] || 0), 0)]))).toEqual(readCensus().evTotals);
  const KNOWN = { 세레비: { hp: 3 }, 뮤: { hp: 3 }, 아르세우스: { hp: 3 }, 잠만보: { hp: 2 }, 피카츄: { spe: 2 }, 후딘: { spa: 3 }, 킹드라: { atk: 1, spa: 1, spd: 1 }, 얼루기: { spa: 1 }, 이상해꽃: { spa: 2, spd: 1 } };
  for (const [name, evs] of Object.entries(KNOWN)) expect(byName[name].evYield, name).toEqual(evs);
});

test('진화 전부: 원작 레벨과 돌, 통신교환 종은 다른 통신교환 종처럼 도구를 쓴다', () => {
  const LEVEL = `구구 18 피죤|피죤 36 피죤투|꼬렛 20 레트라|깨비참 20 깨비드릴조|뚜벅쵸 21 냄새꼬|디그다 26 닥트리오|발챙이 25 슈륙챙이|모다피 21 우츠동|쥬쥬 34 쥬레곤|또가스 35 또도가스|쏘드라 32 시드라
    |미뇽 30 신뇽|신뇽 55 망나뇽|레디바 18 레디안|페이검 22 아리아도스|초라기 27 랜턴|뽀뽀라 30 루주라|비구술 22 비나방|샤프니아 30 샤크니아|고래왕자 40 고래왕|선인왕 32 밤선인|가재군 30 가재장군
    |어둠대신 37 다크펫|대굴레오 32 씨레오|씨레오 44 씨카이저|나옹 28 페르시온`.split('|').map((r) => r.trim().split(' '));
  const ITEM = `냄새꼬 leaf-stone 라플레시아|냄새꼬 sun-stone 아르코|슈륙챙이 water-stone 강챙이|슈륙챙이 kings-rock 왕구리|우츠동 leaf-stone 우츠보트|셀러 water-stone 파르셀|시드라 dragon-scale 킹드라
    |별가사리 water-stone 아쿠스타|푸린 moon-stone 푸크린`.split('|').map((r) => r.trim().split(' '));
  let edges = 0;
  for (const name of [...NEW]) edges += new Set(byName[name].evolutions.map((e) => e.toKey)).size;
  expect(edges).toBe(LEVEL.length + ITEM.length + 1); // 푸푸린은 친밀도
  const goes = (key, level) => getLevelUpEvolutionCandidates(db, { key, level, moves: [] }, { hour: 12 }).map((x) => x.toKey);
  for (const [from, lv, to] of LEVEL) {
    expect(goes(byName[from].key, +lv), `${from} Lv.${lv}`).toEqual([byName[to].key]);
    expect(goes(byName[from].key, lv - 1), `${from} Lv.${lv - 1}`).toEqual([]);
  }
  const baby = (happiness) => getLevelUpEvolutionCandidates(db, { key: byName['푸푸린'].key, level: 10, moves: [], happiness }, { hour: 12 }).map((x) => x.toKey);
  expect([baby(160), baby(159)]).toEqual([[byName['푸린'].key], []]);
  expect(db.items['moon-stone'].effectKo).toContain('푸린');
  for (const [from, slug, to] of ITEM) {
    const mon = createMon(db, byName[from].key, 40);
    expect(getUsableEvoTargets(db, mon, slug).map((t) => t.toKey), from).toEqual([byName[to].key]);
    const rs = { party: [mon], bag: { [slug]: 1 }, hour: 12, pokedexSeen: [], pokedexCaught: [] };
    expect(useFieldItem(db, rs, slug).ok, `${from} ${slug}`).toBe(true);
    expect([mon.key, rs.bag[slug] || 0], from).toEqual([byName[to].key, 0]);
    expect(itemSources(db, slug).join(), slug).toContain('장막 백화점 4F');
  }
});

test('대습초원의 새 종: 파라섹트·버섯모·꿀꺽몬은 레벨로, 나시는 리프의돌로 진화하고 챔피언로드의 무길이 파라섹트를 데리고 있다', () => {
  for (const [from, lv, to] of [['파라스', 24, '파라섹트'], ['버섯꼬', 23, '버섯모'], ['꼴깍몬', 26, '꿀꺽몬']]) {
    const goes = (level) => getLevelUpEvolutionCandidates(db, { key: byName[from].key, level, moves: [] }, { hour: 12 }).map((x) => x.toKey);
    expect([goes(lv - 1), goes(lv)], from).toEqual([[], [byName[to].key]]);
  }
  expect(getUsableEvoTargets(db, createMon(db, byName['아라리'].key, 30), 'leaf-stone').map((t) => t.toKey)).toEqual([byName['나시'].key]);
  const party = db.story.stages.find((s) => s.id === 'pg_victory_road_marley').trainers.find((t) => t.id === 'veteran_terrell').party;
  expect(party.map((m) => [species[m.key].nameKo, m.level])).toEqual([['파라섹트', 53], ['코뿌리', 54], ['마그마', 55]]);
});

/* 원작에서 GBA 카트리지를 꽂으면 풀숲의 4% 칸 둘(8·9번)에 들어오던 종. 여기서는 처음부터 산다. [종, 곳, 자리, 레벨, 레벨] */
const HOMES = `가디 ch01_starter_pick - 2 2|가디 ch01_route_202 - 2 2|피콘 ch02_route_203 - 6 6|연꽃몬 ch02_route_203 - 6 6|도토링 ch02_route_203 - 6 6
  |캐터피 ch03_route_204_south - 5 5|뿔충이 ch03_route_204_south - 5 5|피콘 ch03_route_204_south - 5 5|연꽃몬 ch03_route_204_south - 5 5|도토링 ch03_route_204_south - 5 5
  |캐터피 ch03_route_204 - 10 10|뿔충이 ch03_route_204 - 10 10|피콘 ch03_route_204 - 10 10|연꽃몬 ch03_route_204 - 10 10|도토링 ch03_route_204 - 10 10|연꽃몬 rt_route_205_north - 13 14
  |캐터피 ch04_eterna_forest - 13 13|단데기 ch04_eterna_forest - 13 13|뿔충이 ch04_eterna_forest - 13 13|딱충이 ch04_eterna_forest - 13 13|피콘 ch04_eterna_forest - 13 13|도토링 ch04_eterna_forest - 13 13
  |모래두지 ch05_wayward_cave - 17 20|쟝고 rt_route_208 - 20 20|세비퍼 rt_route_208 - 20 20|식스테일 ch06_route_209 - 17 19|피콘 rt_route_210 - 19 21|도토링 rt_route_210 - 21 21|잎새코 rt_route_210 - 19 19
  |쟝고 rt_route_210_north - 29 30|세비퍼 rt_route_210_north - 29 30|깜지곰 rt_route_211 - 15 16|아보 rt_route_212 - 23 26|연꽃몬 rt_route_212 - 26 26|로토스 rt_route_212 - 23 23|식스테일 ch07_route_214 - 24 24
  |깜까미 ch09_iron_island - 30 32|입치트 ch09_iron_island - 30 32|루나톤 ch10_lake_verity - 4 4|솔록 ch10_lake_verity - 4 4|루나톤 ch10_lake_valor - 40 41|솔록 ch10_lake_valor - 40 41|깜지곰 ch11_lake_acuity - 40 41|루나톤 ch11_lake_acuity - 40 41|솔록 ch11_lake_acuity - 40 41
  |링곰 ch11_route_216 - 35 35|링곰 ch11_route_216_217 - 35 35|링곰 rt_acuity_lakefront - 35 35|루나톤 ch13_mt_coronet_climb - 38 40|솔록 ch13_mt_coronet_climb - 38 40|루나톤 ch13_mt_coronet_climb snow 38 39|솔록 ch13_mt_coronet_climb snow 38 39
  |루나톤 pg_giratina - 18 38|솔록 pg_giratina - 18 38|루나톤 rt_sendoff_spring - 39 40|솔록 rt_sendoff_spring - 39 40|단단지 bz_route_224 - 52 52|고지 bz_route_228 - 49 50|피콘 bz_route_229 - 48 48|로토스 bz_route_229 - 48 48|잎새코 bz_route_229 - 48 48`.split('|').map((r) => r.trim().split(/\s+/));

test('GBA 카트리지의 24종은 엔딩 전에도 원작의 길·레벨 그대로 나오고, 7종은 진화로만 얻는다', () => {
  const found = [];
  for (const place of [...db.story.stages, ...db.world.towns]) for (const e of wildPool(place)) {
    if (!DUAL.includes(species[e.key]?.nameKo)) continue;
    expect([e.championOnly, e.daily], place.id).toEqual([undefined, undefined]);
    expect(e.rate, `${place.id} ${e.key}`).toBeGreaterThanOrEqual(4);
    expect(e.rate, `${place.id} ${e.key}`).toBeLessThanOrEqual(8);
    expect(e.guest, place.id).toBe(true);
    found.push([species[e.key].nameKo, place.id, e.spot || '-', String(e.minLv), String(e.maxLv)].join(' '));
  }
  expect(found.sort()).toEqual(HOMES.map((h) => h.join(' ')).sort());
  const marsh = safariHabitats().filter((h) => h.key === byName['아보크'].key);
  expect(marsh).toEqual([{ key: '24', spot: '', zones: [1, 2, 3, 4, 5, 6], minLv: 28, maxLv: 30, rare: false }]);
  const wild = new Set([...HOMES.map(([name]) => name), '아보크']);
  expect(wild.size).toBe(24);
  expect(DUAL.filter((n) => !wild.has(n))).toEqual('버터플 독침붕 나인테일 윈디 쏘콘 로파파 다탱구'.split(' '));
  // Met on the very first road, by a save that has done nothing yet.
  const rs = { party: [], hms: [], bag: {}, pokedexSeen: [], pokedexCaught: [], completedStages: [] };
  const road = db.story.stages.find((s) => s.id === 'ch01_starter_pick');
  const met = new Set(Array.from({ length: 200 }, (_, i) => drawWild(db, road, rs, { rng: () => (i + 0.5) / 200 })?.mon.key));
  expect(met.has(byName['가디'].key)).toBe(true);
});

test('GBA 카트리지 종의 진화: 원작 레벨과 돌', () => {
  const goes = (key, level) => getLevelUpEvolutionCandidates(db, { key, level, moves: [] }, { hour: 12 }).map((x) => x.toKey);
  for (const [from, lv, to] of [['캐터피', 7, '단데기'], ['단데기', 10, '버터플'], ['뿔충이', 7, '딱충이'], ['딱충이', 10, '독침붕'], ['아보', 22, '아보크'], ['모래두지', 22, '고지'], ['피콘', 31, '쏘콘'], ['깜지곰', 30, '링곰'], ['연꽃몬', 14, '로토스'], ['도토링', 14, '잎새코']]) {
    expect([goes(byName[from].key, lv - 1), goes(byName[from].key, lv)], from).toEqual([[], [byName[to].key]]);
  }
  for (const [from, slug, to] of [['식스테일', 'fire-stone', '나인테일'], ['가디', 'fire-stone', '윈디'], ['로토스', 'water-stone', '로파파'], ['잎새코', 'leaf-stone', '다탱구']]) {
    expect(getUsableEvoTargets(db, createMon(db, byName[from].key, 30), slug).map((t) => t.toKey), from).toEqual([byName[to].key]);
    expect(db.items[slug].effectKo, slug).toContain(from);
  }
});

test('알: 새 종은 자기 계열의 첫 모습으로 태어나고 네오비트는 두 종을 반반 낳는다', () => {
  const pair = (mother, father = mother) => ({ slots: [{ mon: createMon(db, mother, 30, { gender: 'f' }) }, { mon: createMon(db, father, 30, { gender: 'm' }) }], egg: null, stepCounter: 0 });
  for (const [from, egg] of [['피죤투', '구구'], ['아르코', '뚜벅쵸'], ['왕구리', '발챙이'], ['킹드라', '쏘드라'], ['망나뇽', '미뇽'], ['씨카이저', '대굴레오'], ['깨비드릴조', '깨비참'], ['또도가스', '또가스'], ['시라칸', '시라칸']]) {
    expect(getDaycareCompatibility(db, { daycare: pair(byName[from].key) }).eggSpeciesKey, from).toBe(byName[egg].key);
  }
  expect(getDaycareCompatibility(db, { daycare: pair(byName['뽀뽀라'].key) }).compatible).toBe(false);
  const kinds = [0.1, 0.45].map((roll) => {
    const rs = { party: [], daycare: pair(byName['네오비트'].key, byName['볼비트'].key) };
    rs.daycare.slots[0].mon.otId = 'someone';
    let first = true;
    tickDaycareProgress(db, rs, null, 4, { rng: () => { if (first) { first = false; return 0; } return roll === 0.1 ? 0.1 : 0.9; } });
    return rs.daycare.egg?.speciesKey;
  });
  expect(kinds).toEqual([byName['볼비트'].key, byName['네오비트'].key]);
});

test('메타몽을 맡기면 무성별도 알을 낳고, 메타몽끼리와 알미발견은 낳지 못한다', () => {
  const egg = (a, b = '132') => getDaycareCompatibility(db, { daycare: { slots: [a, b].map((key) => ({ mon: createMon(db, key, 30) })) } }).eggSpeciesKey;
  for (const [from, to] of [['페르시온', '나옹'], ['코일', '코일'], ['푸크린', '푸푸린'], ['마나피', '피오네'], ['피오네', '피오네'], ['캐스퐁', '캐스퐁']]) {
    expect(egg(byName[from].key), from).toBe(byName[to].key);
    expect(egg('132', byName[from].key), from).toBe(byName[to].key);
  }
  expect(egg('rotom-heat')).toBe('479');
  expect([egg('132'), egg('174'), egg('493')]).toEqual([null, null, null]);
  const rs = { party: [], daycare: { slots: [{ mon: createMon(db, '132', 30, { gender: null }) }, { mon: createMon(db, '81', 30) }], egg: null, stepCounter: 0 } };
  tickDaycareProgress(db, rs, null, 4, { rng: () => 0 });
  expect(rs.daycare.egg?.speciesKey).toBe('81');
});

test('알의 볼: 같은 종끼리면 부모 둘 중 하나, 아니면 종을 정하는 쪽의 것이고, 마스터볼은 물려주지 않는다', () => {
  const eggBall = (a, b, roll) => {
    const mons = [[a, 'm'], [b, 'f']].map(([[key, ball], gender]) => ({ mon: { ...createMon(db, key, 30, { gender }), ball } }));
    const rs = { party: [], daycare: { slots: mons, egg: null, stepCounter: 0 } };
    let first = true;
    tickDaycareProgress(db, rs, null, 4, { rng: () => { if (first) { first = false; return 0; } return roll; } });
    return rs.daycare.egg.ball;
  };
  expect([0, 0.9].map((roll) => eggBall(['25', 'dusk-ball'], ['25', 'net-ball'], roll))).toEqual(['dusk-ball', 'net-ball']);
  expect([0, 0.9].map((roll) => eggBall(['25', 'master-ball'], ['25', 'net-ball'], roll))).toEqual([undefined, 'net-ball']);
  expect([0, 0.9].map((roll) => eggBall(['25', 'dusk-ball'], ['26', 'net-ball'], roll))).toEqual(['net-ball', 'net-ball']);
});

test('시작의방은 새 종을 세지 않아 이미 열린 저장이 그대로 열려 있다', () => {
  const later = new Set(db.pokedex.arceusExempt);
  expect(new Set([...ADDED.map((n) => byName[n].key), ...UNOVA_KEYS])).toEqual(later);
  const before = Object.keys(species).filter((k) => !later.has(k) && k !== '493');
  expect(arceusLock(db, { pokedexCaught: before })).toBe('');
  expect(arceusLock(db, { pokedexCaught: [...later] })).toContain('(0/225종)');
  expect(arceusLock(db, { pokedexCaught: before.filter((k) => k !== '25') })).toContain('(224/225종)');
});

/* ---- 배틀: 새 특성·기술·도구의 효과 ---- */

const fighter = (over = {}) => ({
  uid: over.uid || 'a', key: '399', nickname: over.nickname || '비버니', level: 50, ability: 'none', gender: 'm', hp: 400, maxHp: 400, status: null, heldItem: null,
  stats: { hp: 400, atk: 100, def: 100, spa: 100, spd: 100, spe: 100 }, ...over,
  moves: (over.moves || ['splash']).map((slug) => ({ slug, pp: 20, maxPp: 20 })),
});
/** One battle with a fixed dice roll. Player is faster unless said otherwise. */
function duel(me, foe, roll = 0.5) {
  const real = Math.random;
  const rs = { party: [fighter({ uid: 'me', stats: { hp: 400, atk: 100, def: 100, spa: 100, spd: 100, spe: 120 }, ...me })], bag: {} };
  Math.random = () => roll;
  const log = [];
  try {
    const battle = createBattle(db, { kind: 'wild', regionState: rs, wildMon: fighter({ uid: 'foe', nickname: '상대편', ...foe }) });
    const act = (action, r = roll) => {
      Math.random = () => r;
      try {
        const res = stepBattle(db, battle, action, rs);
        log.push(...res.events.map((e) => e.text).filter(Boolean));
        return res;
      } finally { Math.random = real; }
    };
    const intro = JSON.stringify(battle);
    return { rs, battle, log, intro, act, use: (i = 0, r) => act({ type: 'move', moveIdx: i }, r), me: battle.playerSide, foe: battle.enemySide, A: battle.playerSide.team[0], B: battle.enemySide.team[0] };
  } finally { Math.random = real; }
}

test('개미지옥: 땅에 있는 상대는 도망도 교체도 못 하고, 비행·부유·고스트·도주는 빠져나간다', () => {
  const run = (me) => {
    const d = duel(me, { ability: 'arena-trap' });
    d.act({ type: 'run' });
    return d.battle.outcome || 'stay';
  };
  expect(run({})).toBe('stay');
  expect(run({ key: '16' })).toBe('ran');
  expect(run({ key: '92' })).toBe('ran');
  expect(run({ ability: 'levitate' })).toBe('ran');
  expect(run({ ability: 'run-away' })).toBe('ran');
});

test('발광: 명중률이 떨어지지 않고 상대의 회피율을 무시한다', () => {
  const d = duel({ ability: 'illuminate' }, { moves: ['sand-attack'] });
  d.use();
  expect(d.me.stages.acc).toBe(0);
  expect(d.log.join()).toContain('발광으로 능력이 떨어지지 않았다');
  const plain = duel({}, { moves: ['sand-attack'] });
  plain.use();
  expect(plain.me.stages.acc).toBe(-1);
  for (const [ability, hit] of [['illuminate', true], ['none', false]]) {
    const e = duel({ ability, moves: ['tackle'] }, {});
    e.foe.stages.eva = 6;
    e.use(0, 0.9);
    expect(e.B.hp < 400, ability).toBe(hit);
  }
});

test('예지몽과 통찰: 나올 때 가장 센 기술과 지닌 도구를 알려 준다', () => {
  const fore = duel({ ability: 'forewarn' }, { moves: ['tackle', 'hyper-beam', 'growl'] });
  expect(fore.intro).toContain('파괴광선을 간파했다!');
  expect(duel({ ability: 'forewarn' }, { moves: ['hyper-beam', 'guillotine'] }).intro).toMatch(/간파했다!/);
  expect(duel({ ability: 'frisk' }, { heldItem: 'leftovers' }).intro).toContain('먹다남은음식을 통찰했다!');
  expect(duel({ ability: 'frisk' }, {}).intro).not.toContain('통찰했다');
});

test('조가비갑옷은 급소를 막고, 스킬링크는 다섯 번, 까칠한피부는 닿은 상대의 8분의 1', () => {
  for (const [ability, crit] of [['shell-armor', false], ['none', true]]) {
    const d = duel({ moves: ['tackle'] }, { ability });
    d.use(0, 0);
    expect(d.log.join().includes('급소에 맞았다'), ability).toBe(crit);
  }
  for (const [ability, hits] of [['skill-link', 5], ['none', 2]]) {
    const d = duel({ ability, moves: ['icicle-spear'] }, {});
    d.use(0, 0.1);
    expect(d.log.join(), ability).toContain(`${hits}번 맞았다`);
  }
  const rough = duel({ moves: ['tackle', 'water-gun'] }, { ability: 'rough-skin' });
  rough.use(1);
  expect(rough.A.hp).toBe(400);
  rough.use(0);
  expect(rough.A.hp).toBe(350);
});

test('포자는 닿은 상대를 잠듦·마비·독으로, 포이즌힐은 독으로 회복, 변색은 맞은 기술의 타입으로', () => {
  const touched = (roll, me = {}) => { const d = duel({ moves: ['tackle', 'water-gun'], ...me }, { ability: 'effect-spore' }); d.use(me.far ? 1 : 0, roll); return d.A.status; };
  expect([touched(0.05), touched(0.15), touched(0.25), touched(0.35)]).toEqual(['slp', 'par', 'psn', null]);
  expect([touched(0.15, { key: '43' }), touched(0.15, { far: true })]).toEqual([null, null]);
  for (const status of ['psn', 'tox']) {
    const d = duel({ ability: 'poison-heal', status, hp: 200 }, {});
    d.use();
    expect([d.A.hp, d.A.status], status).toEqual([250, status]);
    expect(d.log.join()).toContain('포이즌힐로 체력을 회복했다!');
  }
  const d = duel({ moves: ['water-gun', 'thunder-shock', 'growl'] }, { ability: 'color-change' });
  d.use(2);
  expect(d.foe.volatile.typeOverride).toBeNull();
  d.use(0);
  expect(d.foe.volatile.typeOverride).toEqual(['water']);
  expect(d.log.join()).toContain('변색으로 물타입이 되었다!');
  d.log.length = 0;
  d.use(1);
  expect(d.log.join()).toContain('효과가 굉장했다!');
  expect(d.foe.volatile.typeOverride).toEqual(['electric']);
});

test('바람타기: 바람 기술을 맞지 않고 공격이 오르며, 순풍이 불 때와 순풍 속에 나올 때도 오른다', () => {
  const hit = (slug, me = {}) => { const d = duel({ moves: [slug], ...me }, { ability: 'wind-rider' }); d.use(); return [d.B.hp < 400, d.foe.stages.atk]; };
  expect(hit('gust')).toEqual([false, 1]);
  expect(hit('air-slash')).toEqual([true, 0]);
  expect(hit('gust', { ability: 'mold-breaker' })).toEqual([true, 0]);
  const blown = duel({ moves: ['whirlwind'] }, { ability: 'wind-rider' });
  blown.use();
  expect([blown.battle.outcome ?? null, blown.foe.stages.atk]).toEqual([null, 1]);
  expect(blown.log.join()).toContain('특성 바람타기!');
  const wind = duel({ ability: 'wind-rider', moves: ['tailwind'] }, {});
  wind.use();
  expect(wind.me.stages.atk).toBe(1);
  const real = Math.random;
  Math.random = () => 0.5;
  try {
    const rs = { party: [fighter({ uid: 'a', moves: ['tailwind'] }), fighter({ uid: 'b', ability: 'wind-rider' })], bag: {} };
    const battle = createBattle(db, { kind: 'wild', regionState: rs, wildMon: fighter({ uid: 'foe' }) });
    stepBattle(db, battle, { type: 'move', moveIdx: 0 }, rs);
    stepBattle(db, battle, { type: 'switch', partyIdx: 1 }, rs);
    expect(battle.playerSide.stages.atk).toBe(1);
  } finally { Math.random = real; }
});

test('시간벌기: 같은 우선도에서는 느린 상대보다도 나중에, 느림보꼬리보다는 먼저 움직인다', () => {
  const first = (me, foe = {}, moves = ['tackle']) => {
    const d = duel({ moves, stats: { hp: 400, atk: 100, def: 100, spa: 100, spd: 100, spe: 200 }, ...me }, { moves: ['tackle'], stats: { hp: 400, atk: 100, def: 100, spa: 100, spd: 100, spe: 10 }, ...foe });
    d.use();
    return d.log.findIndex((t) => t.startsWith('비버니')) < d.log.findIndex((t) => t.includes('상대편')) ? 'me' : 'foe';
  };
  expect(first({})).toBe('me');
  expect(first({ ability: 'stall' })).toBe('foe');
  expect(first({ ability: 'stall' }, {}, ['quick-attack'])).toBe('me');
  expect(first({ ability: 'stall' }, { heldItem: 'lagging-tail' })).toBe('me');
  expect(first({ ability: 'stall' }, { ability: 'stall' })).toBe('me');
});

test('독폭주는 독일 때 물리 기술만 1.5배, 모래헤치기는 모래바람에서 스피드가 두 배이고 다치지 않는다', () => {
  const dmg = (slug, me) => { const d = duel({ moves: [slug], ...me }, {}); return computeDamage(db, d.battle, 'player', db.moves[slug], { fixedRandom: 1 }).damage; };
  for (const status of ['psn', 'tox']) {
    expect(dmg('tackle', { ability: 'toxic-boost', status }) / dmg('tackle', { status }), status).toBeCloseTo(1.5, 1);
    expect(dmg('water-gun', { ability: 'toxic-boost', status }), status).toBe(dmg('water-gun', { status }));
  }
  expect(dmg('tackle', { ability: 'toxic-boost' })).toBe(dmg('tackle', {}));
  const sand = duel({ ability: 'sand-rush', moves: ['sandstorm', 'tackle'] }, { stats: { hp: 400, atk: 100, def: 100, spa: 100, spd: 100, spe: 200 }, moves: ['tackle'] });
  sand.use(0);
  const before = sand.A.hp;
  sand.log.length = 0;
  sand.use(1);
  expect(sand.log[0]).toContain('비버니');
  expect(before - sand.A.hp).toBeLessThan(40);
});

test('반동과 흡수는 실제로 줄어든 HP만큼만: 체력 10인 상대를 쓰러뜨리면 3만 다치고 5만 회복한다', () => {
  const after = (slug, hp) => { const d = duel({ moves: [slug], hp: 100 }, { hp }); d.use(); return [d.A.hp, d.B.hp]; };
  expect(after('double-edge', 10)).toEqual([97, 0]);
  expect(after('giga-drain', 10)).toEqual([105, 0]);
});

test('예민해지기: 다음 턴의 공격만 급소에 맞는다', () => {
  const d = duel({ moves: ['laser-focus', 'tackle'] }, {});
  d.use(0, 0.9);
  d.log.length = 0;
  d.use(1, 0.9);
  expect(d.log.join()).toContain('급소에 맞았다');
  d.log.length = 0;
  d.use(1, 0.9);
  expect(d.log.join()).not.toContain('급소에 맞았다');
});

test('위액: 특성이 사라지고, 물러나면 돌아온다', () => {
  const d = duel({ moves: ['gastro-acid', 'mud-shot'] }, { ability: 'levitate' });
  d.use(1);
  expect(d.B.hp).toBe(400);
  d.use(0);
  expect(d.B.ability).toBeNull();
  d.use(1);
  expect(d.B.hp).toBeLessThan(400);
  expect(d.B.originalMoveAbility).toBe('levitate');
  const arceus = duel({ moves: ['gastro-acid'] }, { key: '493', ability: 'multitype' });
  arceus.use();
  expect(arceus.B.ability).toBe('multitype');
});

test('독실과 목화포자, 괴전파, 부르짖기, 악마의키스', () => {
  const after = (slug, foe = {}) => { const d = duel({ moves: [slug] }, foe, 0.5); d.use(); return [d.B.status, d.foe.stages.spe, d.foe.stages.atk, d.foe.stages.spa]; };
  expect(after('toxic-thread')).toEqual(['psn', -1, 0, 0]);
  expect(after('toxic-thread', { key: '81' })).toEqual([null, -1, 0, 0]);
  expect(after('toxic-thread', { status: 'par' })).toEqual(['par', -1, 0, 0]);
  expect(after('cotton-spore')).toEqual([null, -2, 0, 0]);
  expect(after('cotton-spore', { key: '43' })).toEqual([null, 0, 0, 0]);
  expect(after('sleep-powder', { key: '43' })[0]).toBeNull();
  expect(after('eerie-impulse')).toEqual([null, 0, 0, -2]);
  expect(after('noble-roar')).toEqual([null, 0, -1, -1]);
  expect(after('noble-roar', { ability: 'soundproof' })).toEqual([null, 0, 0, 0]);
  expect(after('lovely-kiss')[0]).toBe('slp');
});

test('고속스핀은 함정을 걷고 스피드를 올리며, 니트로차지도 같은 규칙으로 오른다', () => {
  const d = duel({ moves: ['rapid-spin'] }, {});
  Object.assign(d.me.hazards, { stealthRock: true, spikes: 2 });
  d.me.volatile.leechSeed = true;
  d.use();
  expect([d.me.hazards.stealthRock, d.me.hazards.spikes, d.me.volatile.leechSeed, d.me.stages.spe]).toEqual([false, 0, false, 1]);
  const flame = duel({ moves: ['flame-charge'] }, {});
  flame.use();
  expect(flame.me.stages.spe).toBe(1);
  for (const [roll, up] of [[0.05, 1], [0.5, 0]]) {
    const claw = duel({ moves: ['metal-claw'] }, {}, roll);
    claw.use();
    expect(claw.me.stages.atk, String(roll)).toBe(up);
  }
});

test('명중률·회피율 기술이 실제로 단계를 바꾼다', () => {
  const step = (slug, side, stat) => { const d = duel({ moves: [slug] }, {}); d.use(); expect(d.log.join()).not.toMatch(/accuracy|evasion/); return d[side].stages[stat]; };
  expect([step('sand-attack', 'foe', 'acc'), step('smokescreen', 'foe', 'acc'), step('double-team', 'me', 'eva'), step('hone-claws', 'me', 'acc')]).toEqual([-1, -1, 1, 1]);
});

test('니들가드: 막아 내고 닿은 상대만 다친다', () => {
  for (const [slug, left] of [['tackle', 350], ['water-gun', 400]]) {
    const d = duel({ moves: ['spiky-shield'] }, { moves: [slug] });
    d.use();
    expect([d.A.hp, d.B.hp], slug).toEqual([400, left]);
    expect(d.me.volatile.protect || d.me.volatile.spikyShield).toBe(false);
  }
});

test('셸블레이드·고드름떨구기·왕의징표석의 확률, 해수스파우팅·기어오르기의 위력, 가위자르기', () => {
  const hit = (me, roll) => { const d = duel(me, { stats: { hp: 400, atk: 100, def: 200, spa: 100, spd: 200, spe: 10 } }, 0.5); d.use(0, roll); return d; };
  expect(hit({ moves: ['razor-shell'] }, 0.4).foe.stages.def).toBe(-1);
  expect(hit({ moves: ['razor-shell'] }, 0.6).foe.stages.def).toBe(0);
  const flinched = (me, roll) => hit(me, roll).log.join().includes('풀');
  expect(flinched({ moves: ['icicle-crash'] }, 0.2)).toBe(true);
  expect(flinched({ moves: ['icicle-crash'] }, 0.4)).toBe(false);
  expect(flinched({ moves: ['tackle'], heldItem: 'kings-rock' }, 0.05)).toBe(true);
  expect(flinched({ moves: ['tackle'] }, 0.05)).toBe(false);
  const dmg = (d, slug) => computeDamage(db, d.battle, 'player', db.moves[slug], { fixedRandom: 1 }).damage;
  const d = duel({ moves: ['water-spout', 'power-trip'] }, {});
  const full = dmg(d, 'water-spout');
  d.A.hp = 100;
  expect(dmg(d, 'water-spout')).toBeLessThan(full / 3);
  const calm = dmg(d, 'power-trip');
  d.me.stages.spe = 4;
  expect(dmg(d, 'power-trip')).toBeGreaterThan(calm * 4);
  const cut = duel({ moves: ['guillotine'] }, {}, 0.1);
  cut.use();
  expect(cut.B.hp).toBe(0);
  const higher = duel({ moves: ['guillotine'] }, { level: 60 }, 0.1);
  higher.use();
  expect(higher.B.hp).toBe(400);
});

const GYARADOS = { key: '130', nickname: '갸라도스', ability: 'intimidate', moves: ['waterfall', 'dragon-dance'], stats: { hp: 400, atk: 250, def: 90, spa: 60, spd: 110, spe: 130 } };
const ditto = (over = {}) => ({ key: '132', nickname: '메타몽', ability: 'limber', moves: ['transform'], ...over });

test('변신: 모습·타입·능력치(HP 빼고)·단계·특성·기술 5번을 따라 하고, 저장되는 포켓몬은 그대로다', () => {
  const d = duel(ditto(), { ...GYARADOS, shiny: true, moves: ['dragon-dance', 'waterfall'] });
  d.foe.stages.atk = 2;
  const res = d.use();
  const form = res.events.find((e) => e.type === 'form');
  expect(form).toMatchObject({ side: 'player', from: '132', fromShiny: false, value: '130', shiny: true });
  expect(form.text).toContain('갸라도스로 변신했다!');
  expect(d.A).toMatchObject({ key: '132', looksKey: '130', looksShiny: true, types: ['water', 'flying'], ability: 'intimidate', maxHp: 400 });
  expect(d.A.stats).toEqual({ ...GYARADOS.stats, hp: 400 });
  expect(d.A.moves).toEqual([{ slug: 'dragon-dance', pp: 5, maxPp: 5 }, { slug: 'waterfall', pp: 5, maxPp: 5 }]);
  expect(d.me.stages.atk).toBe(2);
  expect(d.me.volatile.typeOverride).toEqual(['water', 'flying']);
  expect(d.log.join()).toContain('위협');
  const own = d.rs.party[0];
  const saved = () => [own.key, own.stats.atk, own.ability, own.moves.map((m) => m.slug).join(), own.looksKey, own.preTransform];
  expect(saved()).toEqual(['132', 100, 'limber', 'transform', undefined, undefined]);
  expect(own.moves[0].pp).toBe(19);
  d.use(1);
  expect(d.A.moves[1].pp).toBe(4);
  expect(d.B.hp).toBeLessThan(400);
  expect(saved()).toEqual(['132', 100, 'limber', 'transform', undefined, undefined]);
  Object.assign(d.A, { hp: 400 });
  d.B.hp = 1;
  d.use(1);
  expect(d.battle.outcome).toBe('win');
  expect(saved()).toEqual(['132', own.stats.atk, 'limber', 'transform', undefined, undefined]);
  expect(own.stats.atk).toBeLessThan(200);
});

test('변신은 물러나면 풀리고, 이미 변신했거나 대타출동·숨은 상대에게는 실패한다', () => {
  const real = Math.random;
  Math.random = () => 0.5;
  try {
    const rs = { party: [fighter(ditto({ uid: 'd' })), fighter({ uid: 'x' })], bag: {} };
    const battle = createBattle(db, { kind: 'wild', regionState: rs, wildMon: fighter({ uid: 'foe', ...GYARADOS, moves: ['splash'] }) });
    stepBattle(db, battle, { type: 'move', moveIdx: 0 }, rs);
    const mon = battle.playerSide.team[0];
    expect(mon.looksKey).toBe('130');
    stepBattle(db, battle, { type: 'switch', partyIdx: 1 }, rs);
    expect(battle.playerSide.activeIdx).toBe(1);
    expect(mon).toMatchObject({ key: '132', ability: 'limber', moves: [{ slug: 'transform', pp: 19 }] });
    expect(mon.stats.atk).toBe(100);
    expect([mon.looksKey, mon.types, mon.preTransform]).toEqual([undefined, undefined, undefined]);
  } finally { Math.random = real; }
  for (const block of ['substitute', 'dig', 'transformed']) {
    const d = duel(ditto(), { ...GYARADOS, stats: { ...GYARADOS.stats, spe: 10 } });
    if (block === 'substitute') d.foe.volatile.substituteHp = 50;
    if (block === 'dig') d.foe.volatile.semiInvuln = 'dig';
    if (block === 'transformed') d.B.preTransform = { stats: d.B.stats, moves: d.B.moves, ability: d.B.ability };
    d.use();
    expect(d.A.looksKey, block).toBeUndefined();
  }
});

test('괴짜: 나오자마자 변신하고, 야생 메타몽도 변신하며, 잡으면 메타몽으로 들어온다', () => {
  const imposter = duel(ditto({ ability: 'imposter' }), GYARADOS);
  expect(imposter.battle.introEvents.some((e) => e.type === 'form' && e.value === '130')).toBe(true);
  expect(imposter.A.ability).toBe('intimidate');
  const wild = duel({ ...GYARADOS, moves: ['splash'] }, ditto({ status: 'slp' }));
  wild.B.status = null;
  wild.use();
  expect(wild.B.looksKey).toBe('130');
  wild.rs.bag = { 'master-ball': 1 };
  wild.act({ type: 'ball', itemSlug: 'master-ball' });
  expect(wild.battle.outcome, wild.log.join('/')).toBe('caught');
  const got = wild.rs.party[1];
  expect([got.key, got.ability, got.moves.map((m) => m.slug).join(), got.stats.atk, got.looksKey, got.preTransform, got.types]).toEqual(['132', 'limber', 'transform', 100, undefined, undefined, undefined]);
  // 특성을 베끼는 기술은 괴짜와 기분파를 옮기지 못한다.
  const trace = duel({ ability: 'trace' }, { key: '351', ability: 'forecast' });
  expect(trace.A.ability).toBe('trace');
});

test('기분파: 날씨 따라 모습과 타입이 바뀌고, 날씨가 끝나거나 물러나면 돌아온다', () => {
  for (const [move, form, type] of [['sunny-day', 'castform-sunny', 'fire'], ['rain-dance', 'castform-rainy', 'water'], ['snowscape', 'castform-snowy', 'ice'], ['hail', 'castform-snowy', 'ice']]) {
    if (!db.moves[move]) continue;
    const d = duel({ key: '351', nickname: '캐스퐁', ability: 'forecast', moves: [move, 'splash'] }, {});
    d.use();
    expect([d.A.looksKey, d.A.types.join(), d.me.volatile.typeOverride.join()], move).toEqual([form, type, type]);
    expect(existsSync(new URL(`assets/${db.pokedex.battleForms[form].sprites.front}`, ROOT))).toBe(true);
    for (let i = 0; i < 6; i += 1) d.use(1);
    expect([d.A.looksKey, d.A.types, d.me.volatile.typeOverride], move).toEqual([undefined, undefined, null]);
    expect(d.rs.party[0].looksKey).toBeUndefined();
  }
  const sand = duel({ key: '351', ability: 'forecast', moves: ['sandstorm'] }, {});
  sand.use();
  expect(sand.A.looksKey).toBeUndefined();
  const lost = duel({ key: '351', ability: 'forecast', moves: ['rain-dance', 'splash'] }, {});
  lost.use();
  expect(lost.A.looksKey).toBe('castform-rainy');
  lost.A.ability = null;
  lost.use(1);
  expect(lost.A.looksKey).toBeUndefined();
});

test('바꿔치기는 도구를 맞바꾸고, 자기장조작은 플러스·마이너스에게 통한다', () => {
  const d = duel({ key: '53', moves: ['switcheroo'], heldItem: 'leftovers' }, { heldItem: 'kings-rock' });
  d.use();
  expect([d.A.heldItem, d.B.heldItem]).toEqual(['kings-rock', 'leftovers']);
  for (const [ability, up] of [['plus', 1], ['minus', 1], ['none', 0]]) {
    const m = duel({ ability, moves: ['magnetic-flux'] }, {});
    m.use();
    expect([m.me.stages.def, m.me.stages.spd], ability).toEqual([up, up]);
  }
});

/* ---- 화면 ---- */

const PORT = process.env.PK_PORT || '4173';
const SHOTS = process.env.PK_SHOTS_DIR;

test('화면: 새 종의 앞·뒤·아이콘이 모두 그려지고 전국도감이 금방 열린다', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(`http://127.0.0.1:${PORT}/v2/games/pokemon/data/regions.json`);
  const keys = ADDED.map((n) => byName[n].key);
  const out = await page.evaluate(async (list) => {
    const root = '/v2/games/pokemon/';
    const [{ getPokemonSprite }, dexUi, { createEmptyRegionState }, { ensureMenuStyles }] = await Promise.all([
      import(root + 'ui/assets.mjs'), import(root + 'ui/menus.mjs'), import(root + 'engine/state.mjs'), import(root + 'ui/menus.mjs')]);
    const get = (n) => fetch(`${root}data/${n}.json`).then((r) => r.json());
    const db = Object.fromEntries(await Promise.all(['pokedex', 'moves', 'abilities', 'items', 'rules'].map(async (n) => [n, await get(n)])));
    Object.assign(db, { story: await get('sinnoh_story'), world: await get('sinnoh_world') });
    const bad = [];
    await Promise.all(list.flatMap((key) => [['front', 80], ['back', 80], ['box', 32]].map(async ([side, size]) => {
      const img = new Image();
      img.src = getPokemonSprite(db.pokedex.species[key], side);
      await img.decode().catch(() => {});
      if (img.naturalWidth !== size || img.naturalHeight !== size) bad.push([key, side, img.naturalWidth]);
    })));
    ensureMenuStyles?.();
    const all = Object.keys(db.pokedex.species);
    const rs = Object.assign(createEmptyRegionState('sinnoh'), { nationalDex: true, championCleared: true, pokedexSeen: all, pokedexCaught: all });
    const host = document.createElement('div');
    host.className = 'game-host';
    host.dataset.game = 'pokemon';
    document.body.replaceChildren(host);
    const t = performance.now();
    host.append(dexUi.renderPokedex(db, rs, {}));
    host.querySelector('[data-pk-dex-mode="national"]').click();
    host.getBoundingClientRect();
    const ms = performance.now() - t;
    const rows = host.querySelectorAll('.pk-dexx-row').length;
    host.querySelector('[data-pk-dex-key="230"]').click();
    return { bad, rows, ms, name: host.querySelector('.pk-dexx-name').textContent, desc: host.querySelector('.pk-dexx-desc').textContent };
  }, keys);
  expect(out.bad).toEqual([]);
  expect(out.rows).toBe(readCensus().baseSpecies); // 다른 모습은 한 줄 안의 '모습' 칸에 모인다
  expect(out.name).toBe('킹드라');
  expect(out.desc).toBe(species[230].flavorKo);
  expect(out.ms).toBeLessThan(1500);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/dex_kingdra.png` });
});

/* ---- Release 407: 대량발생·포켓트레 93종 ---- */

test('407 진화 전부: 레벨과 돌, 야도킹은 왕의징표석, 포챠나와 질퍽이는 있던 종으로', () => {
  const LEVEL = `니드런♀ 16 니드리나|니드런♂ 16 니드리노|콘팡 31 도나리|망키 28 성원숭|야돈 37 야도란|두두 31 두트리오|질퍽이 38 질뻐기|슬리프 26 슬리퍼|크랩 28 킹크랩|찌리리공 30 붐볼|탕구리 28 텅구리
    |꼬리선 15 다꼬리|네이티 25 네이티오|메리프 15 보송송|보송송 30 전룡|통통코 18 두코|두코 27 솜솜코|블루 23 그랑블루|코코리 25 코리갑|애버라스 30 데기라스|데기라스 55 마기라스|포챠나 18 그라에나
    |지그제구리 20 직구리|테일로 22 스왈로|게을로 18 발바로|발바로 36 게을킹|토중몬 20 아이스크|소곤룡 20 노공룡|노공룡 40 폭음룡|마크탕 24 하리뭉|가보리 32 갱도라|갱도라 42 보스로라|썬더라이 26 썬더볼트
    |피그점프 32 피그킹|오뚝군 36 점토도리|마자 15 마자용|아공이 30 쉘곤|쉘곤 50 보만다|메탕 20 메탕구|메탕구 45 메타그로스`.split('|').map((r) => r.trim().split(' '));
  const ITEM = `니드리나 moon-stone 니드퀸|니드리노 moon-stone 니드킹|에나비 moon-stone 델케티|해너츠 sun-stone 해루미|야돈 kings-rock 야도킹`.split('|').map((r) => r.split(' '));
  let edges = 0;
  for (const name of RADAR) edges += new Set(byName[name].evolutions.map((e) => e.toKey)).size;
  expect(edges).toBe(LEVEL.length + ITEM.length + 4); // 배루키 셋과 껍질몬
  const goes = (key, level) => getLevelUpEvolutionCandidates(db, { key, level, moves: [] }, { hour: 12 }).map((x) => x.toKey);
  for (const [from, lv, to] of LEVEL) {
    expect(goes(byName[from].key, +lv), `${from} Lv.${lv}`).toEqual([byName[to].key]);
    expect(goes(byName[from].key, lv - 1), `${from} Lv.${lv - 1}`).toEqual([]);
  }
  for (const [from, slug, to] of ITEM) {
    const mon = createMon(db, byName[from].key, 40);
    const rs = { party: [mon], bag: { [slug]: 1 }, hour: 12, pokedexSeen: [], pokedexCaught: [] };
    expect(useFieldItem(db, rs, slug).ok, `${from} ${slug}`).toBe(true);
    expect(mon.key, from).toBe(byName[to].key);
    expect(db.items[slug].effectKo, slug).toContain(from);
  }
});

test('배루키: 공격과 방어를 견주어 세 갈래, 도감에도 조건이 적힌다', () => {
  const at = (atk, def, level = 20) => getLevelUpEvolutionCandidates(db, { key: '236', level, moves: [], stats: { atk, def } }, { hour: 12 }).map((x) => x.nameKo);
  expect([at(30, 20), at(20, 30), at(25, 25), at(30, 20, 19)]).toEqual([['시라소몬'], ['홍수몬'], ['카포에라'], []]);
  expect(byName['배루키'].evolutions.map(evolutionNote)).toEqual(['공격이 방어보다 높으면', '방어가 공격보다 높으면', '공격과 방어가 같으면']);
  expect(evolutionNote(byName['구구'].evolutions[0])).toBe('');
});

test('토중몬: 빈자리와 몬스터볼이 있으면 껍질몬이 따라오고 볼 하나를 쓴다', () => {
  const evolve = (over = {}, extra = 0) => {
    const mon = createMon(db, '290', 20, { nature: 'adamant', shiny: true, heldItem: 'leftovers', nickname: '굼실이', evs: { hp: 8, atk: 100 } });
    const rs = { party: [mon, ...Array.from({ length: extra }, () => createMon(db, '399', 5))], bag: { 'poke-ball': 2 }, ...over };
    return { rs, mon, res: evolveMon(db, mon, '291', { regionState: rs }) };
  };
  const { rs, mon, res } = evolve();
  expect([mon.key, rs.party.length, rs.bag['poke-ball']]).toEqual(['291', 2, 1]);
  const shell = rs.party[1];
  expect(res.shed).toBe(shell);
  expect(shell).toMatchObject({ key: '292', nickname: '껍질몬', level: 20, hp: 1, maxHp: 1, ability: 'wonder-guard', gender: 'genderless', nature: 'adamant', shiny: true, heldItem: null, ivs: mon.ivs, evs: mon.evs });
  expect(shell.uid).not.toBe(mon.uid);
  expect(shell.moves.map((m) => m.slug)).toEqual(createMon(db, '290', 20).moves.map((m) => m.slug));
  expect(shell.moves[0]).not.toBe(mon.moves[0]);
  expect(evolve({ bag: { 'poke-ball': 1 } }).rs.bag).toEqual({});
  expect(evolve({ bag: { 'great-ball': 3 } }).rs.party).toHaveLength(1);
  expect(evolve({}, 5).rs).toMatchObject({ bag: { 'poke-ball': 2 }, party: { length: 6 } });
  for (const lv of [1, 50, 100]) expect(createMon(db, '292', lv, { evs: { hp: 252 } }).maxHp).toBe(1);
  // 스피드 모드도 같은 규칙.
  const quick = { party: [createMon(db, '290', 20, { uid: 'n' })], bag: { 'poke-ball': 1 }, pokedexSeen: [], pokedexCaught: [] };
  settleExpGains(db, quick, [{ uid: 'n', leveledUp: true }], { evolved: [], learned: [] });
  expect([quick.party.map((m) => m.key), quick.pokedexCaught.sort()]).toEqual([['291', '292'], ['291', '292']]);
});

test('407 알: 무사태평향로 없이도 마자가 나오고 니드런♀는 두 종을 낳는다', () => {
  const egg = (a, b = '132') => getDaycareCompatibility(db, { daycare: { slots: [a, b].map((key) => ({ mon: createMon(db, key, 30) })) } }).eggSpeciesKey;
  for (const [from, to] of [['마자용', '마자'], ['아이스크', '토중몬'], ['껍질몬', '토중몬'], ['야도킹', '야돈'], ['카포에라', '배루키'], ['시라소몬', '배루키'], ['그라에나', '포챠나'], ['질뻐기', '질퍽이'], ['메타그로스', '메탕'], ['니드킹', '니드런♂'], ['켄타로스', '켄타로스']]) {
    expect(egg(byName[from].key), from).toBe(byName[to].key);
  }
  expect([egg('360'), egg('236'), egg('31')]).toEqual([null, null, null]);
  const lay = (roll, a = '29', b = '32') => {
    const rs = { party: [], daycare: { slots: [a, b].map((key) => ({ mon: createMon(db, key, 30, key === '19' ? { gender: 'f' } : {}) })), egg: null, stepCounter: 0 } };
    let first = true;
    tickDaycareProgress(db, rs, null, 4, { rng: () => { if (first) { first = false; return 0; } return roll; } });
    return rs.daycare.egg?.speciesKey;
  };
  expect([lay(0.1), lay(0.9)]).toEqual(['29', '32']);
  // Beside a Ditto the males (and Nidoking, whose egg is his first form's) find either of the two as well.
  for (const [father, pair] of [['32', ['29', '32']], ['34', ['29', '32']], ['313', ['313', '314']], ['314', ['313', '314']]]) {
    expect([lay(0.1, father, '132'), lay(0.9, father, '132')], father).toEqual(pair);
  }
  // With a mother of another kind the egg is hers alone.
  expect([lay(0.1, '19', '32'), lay(0.9, '19', '32')]).toEqual(['19', '19']);
});

test('스케치: 상대가 마지막으로 쓴 기술이 스케치 자리에 남고 배틀 뒤에도 그대로다', () => {
  const d = duel({ key: '235', nickname: '루브도', moves: ['sketch', 'tackle'], stats: { hp: 400, atk: 100, def: 100, spa: 100, spd: 100, spe: 10 } }, { moves: ['flamethrower'] });
  d.use(0);
  const got = { slug: 'flamethrower', pp: db.moves.flamethrower.pp, maxPp: db.moves.flamethrower.pp };
  expect(d.log.join()).toContain('화염방사를 스케치했다!');
  expect(d.rs.party[0].moves).toEqual([got, { slug: 'tackle', pp: 20, maxPp: 20 }]);
  d.use(0);
  expect(d.B.hp).toBeLessThan(400);
  d.B.hp = 1;
  d.use(1);
  expect(d.battle.outcome).toBe('win');
  expect(d.rs.party[0].moves.map((m) => m.slug)).toEqual(['flamethrower', 'tackle']);
  // 아직 아무것도 안 썼거나, 이미 아는 기술, 스케치·발버둥은 베끼지 못한다.
  const fails = (last, moves = ['sketch', 'tackle']) => {
    const e = duel({ moves }, {});
    e.foe.volatile.lastMove = last;
    e.use(0);
    return [e.log.join().includes('실패했다'), e.rs.party[0].moves[0].slug];
  };
  for (const last of [null, 'tackle', 'sketch', 'struggle']) expect(fails(last), String(last)).toEqual([true, 'sketch']);
  // 야생 루브도도 배틀에서 익힌 채로 잡힌다.
  const wild = duel({ moves: ['growl'] }, { key: '235', nickname: '루브도', moves: ['sketch'] });
  wild.use();
  expect(wild.B.moves[0].slug).toBe('growl');
});

test('불가사의부적: 효과가 굉장한 공격만 맞고, 틀깨기·발버둥·날씨는 통한다', () => {
  const shell = { key: '292', nickname: '껍질몬', ability: 'wonder-guard', hp: 1, maxHp: 1, stats: { hp: 1, atk: 90, def: 45, spa: 30, spd: 30, spe: 40 } };
  const down = (moves, over = {}, foe = {}) => { const d = duel({ moves, ...over }, { ...shell, ...foe }); d.use(); return d.B.hp === 0; };
  for (const [slug, hit] of [['water-gun', false], ['earthquake', false], ['seismic-toss', false], ['guillotine', false], ['ember', true], ['rock-throw', true], ['shadow-ball', true], ['bite', true]]) {
    expect(down([slug]), slug).toBe(hit);
  }
  expect(down(['water-gun'], { ability: 'mold-breaker' })).toBe(true);
  expect(down(['toxic', 'water-gun'])).toBe(true); // 맹독은 능력과 상관없이 듣는다
  const sand = duel({ moves: ['sandstorm'] }, shell);
  sand.use();
  expect(sand.B.hp).toBe(0);
  // 스피드 모드는 통하지 않는 기술을 고르지 않는다.
  const quick = duel({ moves: ['earthquake', 'ember'] }, shell);
  expect(chooseSmartPlayerAction(db, quick.battle, quick.rs)).toEqual({ type: 'move', moveIdx: 1 });
});

test('그림자밟기: 도망도 교체도 못 하고, 고스트·도주·서로 그림자밟기면 빠져나간다', () => {
  const run = (me) => { const d = duel(me, { ability: 'shadow-tag' }); d.act({ type: 'run' }); return d.battle.outcome || 'stay'; };
  expect([run({}), run({ key: '16' }), run({ key: '92' }), run({ ability: 'run-away' }), run({ ability: 'shadow-tag' })]).toEqual(['stay', 'stay', 'ran', 'ran', 'ran']);
  const rs = { party: [fighter({ uid: 'a', moves: ['splash'] }), fighter({ uid: 'b', key: '6', moves: ['ember'] })], bag: {} };
  const battle = createBattle(db, { kind: 'wild', regionState: rs, wildMon: fighter({ uid: 'w', key: '43', ability: 'shadow-tag' }) });
  expect(stepBattle(db, battle, { type: 'switch', partyIdx: 1 }, rs).events[0].invalid).toBe(true);
  expect(chooseSmartPlayerAction(db, battle, rs).type).toBe('move');
});

test('게으름: 한 턴 움직이면 다음 턴은 쉰다', () => {
  const d = duel({ key: '289', nickname: '게을킹', ability: 'truant', moves: ['tackle'] }, {});
  const turns = [];
  for (let i = 0; i < 4; i += 1) { d.log.length = 0; d.use(0, 0.9); turns.push(d.log.join().includes('게으름을 피우고 있다')); }
  expect(turns).toEqual([false, true, false, true]);
  const seed = duel({ moves: ['worry-seed'] }, { ability: 'truant' });
  seed.use();
  expect(seed.B.ability).toBe('truant');
});

test('배짱·노말스킨·철주먹·이판사판·분노의경혈·하얀연기·가뭄', () => {
  const dmg = (me, foe, slug) => { const d = duel({ moves: [slug], ...me }, foe); return computeDamage(db, d.battle, 'player', db.moves[slug], { fixedRandom: 1 }).damage; };
  const ghost = { key: '92' };
  expect([dmg({}, ghost, 'tackle'), dmg({ ability: 'scrappy' }, ghost, 'tackle') > 0, dmg({ ability: 'scrappy' }, ghost, 'low-kick') > 0]).toEqual([0, true, true]);
  const cat = duel({ key: '300', ability: 'normalize', moves: ['ember'] }, { key: '43' });
  cat.use();
  expect(cat.log.join()).not.toContain('굉장');
  expect(cat.me.volatile.lastMoveType).toBe('normal');
  const normal = duel({ ability: 'normalize', moves: ['shadow-ball'] }, {});
  normal.use();
  expect(normal.B.hp).toBeLessThan(400); // 노말타입에게도 통한다
  const up = (ability, slug) => dmg({ ability }, {}, slug) / dmg({}, {}, slug);
  expect(up('iron-fist', 'mach-punch')).toBeGreaterThan(1.1);
  expect(up('iron-fist', 'tackle')).toBe(1);
  expect(up('reckless', 'double-edge')).toBeGreaterThan(1.1);
  expect(up('reckless', 'high-jump-kick')).toBeGreaterThan(1.1);
  expect(up('reckless', 'tackle')).toBe(1);
  const angry = duel({ moves: ['storm-throw'] }, { ability: 'anger-point' });
  angry.use();
  expect(angry.foe.stages.atk).toBe(6);
  expect(angry.log.join()).toContain('분노의경혈');
  const smoke = duel({ moves: ['growl'] }, { ability: 'white-smoke' });
  smoke.use();
  expect([smoke.foe.stages.atk, smoke.log.join().includes('하얀연기로')]).toEqual([0, true]);
  expect(duel({}, { ability: 'drought' }).battle.weather).toBe('sun');
  const brave = duel({ ability: 'intimidate' }, { ability: 'scrappy' });
  expect(brave.foe.stages.atk).toBe(0);
});

test('마자용: 카운터·미러코트·길동무·신비의부적', () => {
  const wob = (slug, foeMove, over = {}) => { const d = duel({ key: '202', moves: [slug], ability: 'shadow-tag' }, { moves: [foeMove], ...over }); d.use(); return d; };
  const c = wob('counter', 'tackle');
  expect(400 - c.B.hp).toBe(2 * (400 - c.A.hp));
  expect(wob('counter', 'water-gun').B.hp).toBe(400);
  const m = wob('mirror-coat', 'water-gun');
  expect(400 - m.B.hp).toBe(2 * (400 - m.A.hp));
  const bond = duel({ key: '202', hp: 1, moves: ['destiny-bond'] }, { moves: ['tackle'] });
  bond.use();
  expect([bond.A.hp, bond.B.hp]).toEqual([0, 0]);
  expect(wob('safeguard', 'thunder-wave').A.status).toBeNull();
});

test('힘껏펀치는 먼저 맞으면 못 쓰고, 트리플킥은 점점 세지고, 분노의주먹은 맞은 만큼 세진다', () => {
  const punch = duel({ moves: ['focus-punch'] }, { moves: ['tackle'] });
  punch.use();
  expect([punch.B.hp, punch.log.some((t) => t.includes('정신을 집중하고')), punch.log.some((t) => t.includes('집중이 흐트러져'))]).toEqual([400, true, true]);
  const calm = duel({ moves: ['focus-punch'] }, {});
  calm.use();
  expect(calm.B.hp).toBeLessThan(400);
  const kick = duel({ moves: ['triple-kick'] }, {});
  const hits = kick.act({ type: 'move', moveIdx: 0 }).events.filter((e) => e.type === 'damage').map((e) => e.value);
  expect(hits).toHaveLength(3);
  expect(hits[0] < hits[1] && hits[1] < hits[2]).toBe(true);
  const fist = duel({ moves: ['rage-fist'] }, { key: '25', moves: ['tackle'] });
  const at = () => computeDamage(db, fist.battle, 'player', db.moves['rage-fist'], { fixedRandom: 1 }).damage;
  const cool = at();
  fist.use();
  expect(at()).toBeGreaterThan(cool * 1.8);
  expect(duel({ moves: ['bonemerang'] }, {}).act({ type: 'move', moveIdx: 0 }).events.filter((e) => e.type === 'damage')).toHaveLength(2);
});

test('프레젠트·우유마시기·사이코시프트·원념·파워셰어·가드셰어·마음의눈', () => {
  const gift = duel({ moves: ['present'] }, { hp: 200 });
  gift.use(0, 0.85);
  expect(gift.B.hp).toBe(300);
  const by = [0.1, 0.5, 0.75].map((roll) => { const d = duel({ moves: ['present'] }, {}); d.use(0, roll); return 400 - d.B.hp; });
  expect(by[0] > 0 && by[0] < by[1] && by[1] < by[2]).toBe(true);
  const milk = duel({ hp: 100, moves: ['milk-drink'] }, {});
  milk.use();
  expect(milk.A.hp).toBe(300);
  const shift = duel({ status: 'brn', moves: ['psycho-shift'] }, {});
  shift.use();
  expect([shift.A.status, shift.B.status]).toEqual([null, 'brn']);
  const grudge = duel({ hp: 1, moves: ['grudge'] }, { moves: ['tackle'] });
  grudge.use();
  expect([grudge.A.hp, grudge.B.moves[0].pp]).toEqual([0, 0]);
  const split = duel({ moves: ['power-split', 'guard-split', 'tackle'] }, { stats: { hp: 400, atk: 300, def: 20, spa: 100, spd: 100, spe: 100 } });
  split.use(0);
  expect([split.me.volatile.split.atk, split.foe.volatile.split.atk]).toEqual([200, 200]);
  split.use(1);
  expect(split.foe.volatile.split.def).toBe(60);
  split.B.hp = 1;
  split.use(2);
  expect(split.rs.party[0].stats.atk).toBe(split.A.stats.atk);
  expect(split.rs.party[0].stats.atk).toBeLessThan(150);
  const eye = duel({ moves: ['mind-reader', 'tackle'] }, {});
  eye.foe.stages.eva = 6;
  eye.use(0);
  eye.use(1, 0.95);
  expect(eye.B.hp).toBeLessThan(400);
});

test('방어를 뚫는 하이퍼드릴, 벽을 부수는 레이징불, 실패 뒤의 분함의발구르기, 구르기와 연속자르기', () => {
  const guard = (slug) => { const d = duel({ moves: [slug] }, { moves: ['protect'] }); d.foe.volatile.protect = true; d.use(0, 0.1); return d.B.hp < 400; };
  expect([guard('hyper-drill'), guard('tackle')]).toEqual([true, false]);
  for (const slug of ['raging-bull', 'brick-break']) {
    const d = duel({ moves: [slug] }, {});
    Object.assign(d.foe.screens, { reflect: 5, lightScreen: 5 });
    d.use();
    expect([d.foe.screens.reflect, d.foe.screens.lightScreen], slug).toEqual([0, 0]);
  }
  const lost = (d) => { const before = d.B.hp; d.use(1); return before - d.B.hp; };
  const good = duel({ moves: ['splash', 'stomping-tantrum'] }, {});
  const plain = lost(good);
  const bad = duel({ moves: ['splash', 'stomping-tantrum'] }, {});
  bad.use(0); // 튀어오르기는 아무 일도 일어나지 않는다
  expect(lost(bad)).toBeGreaterThan(plain * 1.8);
  for (const [slug, turns] of [['rollout', 5], ['fury-cutter', 3]]) {
    const d = duel({ moves: [slug] }, { hp: 4000, maxHp: 4000 });
    const each = [];
    for (let i = 0; i < turns; i += 1) { const was = d.B.hp; d.use(0, 0.5); each.push(was - d.B.hp); }
    expect(each.every((v, i) => !i || v > each[i - 1] * 1.7), `${slug} ${each}`).toBe(true);
    if (slug === 'rollout') expect([d.A.moves[0].pp, d.me.volatile.lockedMove]).toEqual([19, null]);
  }
});

test('소란피기·미래예지·추억의선물·벌레먹음·트림', () => {
  const noisy = duel({ moves: ['uproar'] }, { status: 'slp', sleepTurns: 5, hp: 4000, maxHp: 4000 });
  noisy.use(0, 0.9);
  expect([noisy.B.status, noisy.me.volatile.lockedMove]).toEqual([null, 'uproar']);
  noisy.use(0, 0.9);
  noisy.use(0, 0.9);
  expect([noisy.me.volatile.lockedMove, noisy.me.volatile.confusion]).toEqual([null, 0]);
  const seer = duel({ key: '178', moves: ['future-sight', 'splash'] }, {});
  seer.use(0);
  seer.use(1);
  expect(seer.B.hp).toBe(400);
  seer.use(1);
  expect(seer.B.hp).toBeLessThan(400);
  const gone = duel({ moves: ['memento'] }, {});
  gone.use();
  expect([gone.A.hp, gone.foe.stages.atk, gone.foe.stages.spa]).toEqual([0, -2, -2]);
  const bug = duel({ hp: 100, moves: ['bug-bite'] }, { heldItem: 'sitrus-berry' });
  bug.use();
  expect([bug.B.heldItem, bug.A.hp]).toEqual([null, 200]);
  const belch = duel({ moves: ['belch', 'tackle'] }, {});
  expect(belch.act({ type: 'move', moveIdx: 0 }).events[0].text).toContain('나무열매를 먹지 않아서');
  belch.A.ateBerry = true;
  belch.use(0);
  expect(belch.B.hp).toBeLessThan(400);
});

test('기술 사범에게 새 종도 원작에서 배우는 기술을 배운다', () => {
  const data = load('frontier');
  const taught = (nameKo) => tutorMoves(db, data, { ...createMon(db, Object.keys(species).find((k) => species[k].nameKo === nameKo), 50), moves: [] }).map((m) => m.slug);
  expect(taught('두두')).toContain('knock-off');
  expect(taught('메탕구')).toEqual(expect.arrayContaining(['iron-head', 'zen-headbutt', 'icy-wind']));
  expect(taught('메타몽')).toEqual([]);
});

test('니드런은 이름에 성별 표시가 있어서 옆에 한 번 더 쓰지 않는다', () => {
  expect(shownGender({ key: '29', nickname: '니드런♀', gender: 'f' })).toBe('');
  expect(shownGender({ key: '32', gender: 'm' })).toBe('');
  expect(shownGender({ key: '32', nickname: '콩이', gender: 'm' })).toBe('m');
  expect(shownGender({ key: '30', nickname: '니드리나', gender: 'f' })).toBe('f');
});

test('화면: 토중몬이 사탕으로 진화하면 창이 닫힌 뒤 껍질몬 알림이 뜨고 파티에 남는다', async ({ page }) => {
  await page.goto(`http://127.0.0.1:${process.env.PK_PORT || '4173'}/v2/games/pokemon/data/regions.json`);
  await page.addStyleTag({ url: '/v2/style.css' });
  await page.evaluate(async () => {
    window.__pkFastAnim = true;
    document.body.innerHTML = '<div class="game-host"></div><div id="toast" hidden></div>';
    const { mount } = await import('/v2/games/pokemon/main.mjs');
    await mount(document.querySelector('.game-host'), { store: { key: 'dc-game:pokemon:shed', set() {} }, points: { balance: () => 500, spend: () => true } });
    const d = window.__pkDebug;
    const { createEmptySave } = await import('/v2/games/pokemon/engine/state.mjs');
    const { createMon } = await import('/v2/games/pokemon/engine/pokemon.mjs');
    const s = createEmptySave();
    s.currentRegion = 'sinnoh';
    Object.assign(s.regions.sinnoh, { started: true, playerName: '가나다', starterKey: '387', stageId: 'ch01_route_202', stageProgress: { dialogueIdx: 100, trainerIdx: 100 },
      completedStages: d.getDb().story.stages.slice(0, 20).map((x) => x.id), party: [createMon(d.getDb(), '290', 19)], bag: { 'rare-candy': 1, 'poke-ball': 2 } });
    await d.setState(s);
    d.openMenu('bag');
  });
  await page.locator('[data-pk-bag-peek="item:rare-candy"]').first().click();
  await page.getByText('사용한다').click();
  await page.getByText('토중몬').last().click();
  await expect(page.getByText('축하합니다! 토중몬은 아이스크로 진화했다!')).toBeVisible();
  await expect(page.getByText('몬스터볼 안에')).toHaveCount(0);
  await page.getByRole('button', { name: '확인' }).click();
  await expect(page.getByText('몬스터볼 안에 껍질몬이 들어 있었다!').first()).toBeVisible();
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/shed.png` });
  const state = await page.evaluate(() => {
    const rs = window.__pkDebug.getState().regions.sinnoh;
    return [rs.party.map((m) => [m.key, m.maxHp > 1]), rs.bag['poke-ball'], rs.pokedexCaught.filter((k) => ['291', '292'].includes(k)).sort()];
  });
  expect(state).toEqual([[['291', true], ['292', false]], 1, ['291', '292']]);
});
