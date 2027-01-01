/** Kanto, Wave 1: regional Pokédex, items, rules, the entry of `regions.json` and the files that let `loadRegion` run. Data and engine only; the pictures are `kanto-sprites`. */
import { test, expect } from '@playwright/test';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dexSeen } from '../../public/v2/games/pokemon/engine/charms.mjs';
import { itemSources } from '../../public/v2/games/pokemon/engine/item_sources.mjs';
import { machineCatalog } from '../../public/v2/games/pokemon/engine/machines.mjs';
import { lookHow } from '../../public/v2/games/pokemon/engine/looks.mjs';
import { arceusLock } from '../../public/v2/games/pokemon/engine/pokemon.mjs';
import { canEnterRegion, dexGoalOf, dexOrderOf, itemEffectKo, ownOf, regionRule, registerRegions, otherHomeKo } from '../../public/v2/games/pokemon/engine/region.mjs';
import { createEmptyRegionState, normalizeRegionState } from '../../public/v2/games/pokemon/engine/state.mjs';
import { evaluatePokedex } from '../../public/v2/games/pokemon/engine/story.mjs';
import { brokenImages, closedRegions, gameData, openGame, openRegions, othersOf, readCensus, readState, startedRegions } from './games-kit.mjs';

const GAME = new URL('../../public/v2/games/pokemon/', import.meta.url);
const span = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => String(a + i));
const shared = Object.fromEntries(['pokedex', 'moves', 'abilities', 'items', 'rules', 'regions'].map((name) => [name, gameData(name)]));
const { items, moves, pokedex, regions } = shared;
const region = (id) => regions.find((r) => r.id === id);
registerRegions(regions);
const open = (id) => ({
  ...shared, region: region(id), story: gameData(`${id}_story`), world: gameData(`${id}_world`), rules: { ...shared.rules, ...gameData(`${id}_rules`) }, rematches: gameData(`${id}_rematches`),
  ...Object.fromEntries((region(id).files || []).map((kind) => [kind, gameData(`${id}_${kind}`)])),
});
const DB = Object.fromEntries(startedRegions().map((id) => [id, open(id)]));
const { sinnoh, johto, kanto } = DB;
const others = othersOf('kanto').map((id) => DB[id]);
const own = gameData('kanto_rules');

/* ------------------------------------------------------------------ Pokédex */

test('관동도감 151칸: 전국번호 순서, 완성은 뮤를 뺀 150종', () => {
  expect(dexOrderOf(kanto)).toEqual(span(1, 151));
  expect(dexOrderOf(kanto).filter((key) => !pokedex.species[key])).toEqual([]);
  expect(dexGoalOf(kanto)).toEqual(span(1, 150));
  expect(dexSeen(kanto, { pokedexSeen: span(1, 150) }, 'region')).toEqual({ seen: 150, total: 150, full: true });
});

test('신오와 성도의 도감은 그대로: 210·256칸, 시작의 방 225종', () => {
  expect(Object.keys(pokedex.dexes).sort()).toEqual(startedRegions().map((id) => region(id).dexId).sort());
  expect([dexOrderOf(sinnoh).length, dexOrderOf(johto).length, Object.keys(pokedex.species).length]).toEqual([210, 256, readCensus().species]);
  expect([pokedex.arceusExempt.length, new Set(pokedex.arceusExempt).size]).toEqual([readCensus().arceusExempt, readCensus().arceusExempt]);
  expect(arceusLock(sinnoh, { pokedexCaught: [] })).toContain('(0/225종)');
});

test('1~9는 관동에서도 제 고향이다: 전국 분모 신오 434·성도 460·관동 447', () => {
  const total = (db) => dexSeen(db, {}, 'national').total;
  expect([total(sinnoh), total(johto), total(kanto)]).toEqual([434, 460, 447]);
  expect(Object.values(pokedex.otherRegionKo).reduce((n, ko) => ({ ...n, [ko]: (n[ko] || 0) + 1 }), {})).toEqual(readCensus().otherRegionKoByRegion);
  expect([sinnoh, johto, kanto].map((db) => db.world.config.homeToo)).toEqual([undefined, undefined, span(1, 9)]);
  const homes = (db, keys) => [...new Set(keys.map((key) => otherHomeKo(db, key)))];
  expect([sinnoh, johto, kanto].map((db) => homes(db, span(1, 9)))).toEqual([['성도지방'], [''], ['']]);
  expect(otherHomeKo(kanto, 1)).toBe(''); // a number does as well as a key
  expect([sinnoh, johto, kanto].map((db) => homes(db, ['144', '145', '146', '150', '151']))).toEqual([['관동지방'], ['관동지방'], ['']]);
  expect([homes(kanto, span(152, 160)), homes(kanto, ['377', '378', '379'])]).toEqual([['성도지방'], ['호연지방']]);
});

/* ------------------------------------------------------------------ items */

const KEY_ITEMS = `secret-key 비밀의열쇠|silph-scope 실프스코프|lift-key 엘리베이터열쇠|gold-teeth 금틀니|tea 차|sapphire 사파이어|poke-flute 포켓몬피리|ruby 루비|meteorite 운석|tri-pass 트라이패스
  |rainbow-pass 레인보우패스|ss-ticket 승선티켓|bike-voucher 교환권|oaks-parcel 전해줄물건`.split('|').map((r) => r.trim().split(' '));
const NEW = [...KEY_ITEMS.map(([slug]) => slug), 'yellow-flute'];

test('관동 도구 15: 이름·번호·주머니·그림 자리', () => {
  expect(Object.keys(items)).toHaveLength(readCensus().items);
  expect(Object.values(items).filter((i) => i.regionKo === '관동지방').map((i) => i.slug)).toEqual(NEW);
  const fields = ['slug', 'id', 'nameKo', 'nameEn', 'pocket', 'category', 'buyPrice', 'sellPrice', 'effectKo', 'numbers', 'icon', 'regionKo'];
  KEY_ITEMS.forEach(([slug, nameKo], i) => {
    // The two that Hoenn hands out as well have words of their own there (`effectKoBy`).
    expect(Object.keys(items[slug]), slug).toEqual(['ss-ticket', 'meteorite'].includes(slug) ? [...fields, 'effectKoBy'] : fields);
    expect(items[slug], slug).toMatchObject({ slug, id: 90025 + i, nameKo, pocket: 'key', category: '이벤트 도구', buyPrice: 0, sellPrice: 0, icon: `items/${slug}.png` });
    expect(items[slug].effectKo.length, slug).toBeGreaterThan(10);
  });
  expect(items['yellow-flute']).toMatchObject({ id: 90039, nameKo: '노랑비드로', pocket: 'medicine', buyPrice: 0, cures: ['confusion'], icon: 'items/yellow-flute.png' });
  const mine = NEW.map((slug) => items[slug].id);
  expect(Object.values(items).filter((i) => mine.includes(i.id)).map((i) => i.slug)).toEqual(NEW); // no number used twice
  for (const slug of ['fame-checker', 'powder-jar', 'teachy-tv', 'retro-mail', 'dream-mail', 'tm-case', 'berry-pouch']) expect(items[slug], slug).toBeUndefined();
});

test('공용 도구의 글에는 지방 이름이 없다: 지방마다 다른 글은 effectKoBy, 이름만 다른 글은 {region}', () => {
  const REGIONS = Object.values(DB).map((db) => [db, db.region.nameKo]);
  const NAMES = new RegExp([...regions.map((r) => r.nameKo), '\\{region\\}'].join('|'), 'g');
  // The two charms work in the region that gave them, and the map shows the one being played: only the name differs.
  const named = Object.values(items).filter((i) => i.effectKo.includes('{region}'));
  expect(named.map((i) => i.slug).sort()).toEqual(['oval-charm', 'shiny-charm', 'town-map']);
  for (const item of named) {
    expect(item.effectKoBy, item.slug).toBeUndefined();
    for (const [db, nameKo] of REGIONS) expect(itemEffectKo(db, item).match(NAMES), `${item.slug} ${nameKo}`).toEqual([nameKo]);
    if (item.slug !== 'town-map') expect(itemEffectKo(johto, item), item.slug).toContain('다른 지방에서는 효과가 없다');
  }
  const local = Object.values(items).filter((i) => i.effectKoBy);
  expect(Object.fromEntries(local.map((i) => [i.slug, Object.keys(i.effectKoBy)]))).toEqual({
    bicycle: ['sinnoh', 'kanto'], 'old-rod': ['sinnoh', 'kanto'], 'good-rod': ['sinnoh', 'kanto'], 'super-rod': ['sinnoh'], 'card-key': ['johto', 'kanto'],
    'basement-key': ['johto', 'hoenn'], meteorite: ['kanto', 'hoenn'], 'ss-ticket': ['kanto', 'hoenn'], // 호연에서도 쓰는 도구 셋
  });
  const PLACES = /신오|성도|관동|축복|연고|영원|파이트|갈색|연분홍|라디오|실프|미라클/;
  for (const item of local) {
    expect(item.effectKo, item.slug).not.toMatch(PLACES);
    for (const [db] of REGIONS) expect(itemEffectKo(db, item), item.slug).toBe(item.effectKoBy[db.region.id] ?? item.effectKo);
    if (item.effectKoBy.kanto) expect(item.effectKoBy.kanto, item.slug).not.toMatch(/신오|성도|축복|연고|영원|라디오/);
  }
  // What the first region said is kept word for word.
  expect(['bicycle', 'old-rod', 'good-rod', 'super-rod', 'town-map', 'oval-charm', 'shiny-charm'].map((slug) => itemEffectKo(sinnoh, items[slug]))).toEqual([
    '영원시티 자전거 가게의 최고급 접이식 자전거. 영원시티 남쪽 사이클링로드를 시원하게 달릴 수 있다.',
    '축복시티 낚시꾼에게 받은 낡은 낚싯대. 물가에서 낚시를 할 수 있다.',
    '연고시티 낚시꾼에게 받은 좋은 낚싯대. 물가에서 낚시를 할 수 있다.',
    '파이트에리어 낚시꾼에게 받은 최신식 낚싯대. 물가에서 낚시를 할 수 있다.',
    '신오지방의 마을과 도로가 그려진 지도. 지금 있는 곳도 알 수 있다.',
    '신오지방의 키우미집에서 알이 더 잘 발견된다. 다른 지방에서는 효과가 없다.',
    '신오지방에서 색이 다른 포켓몬이 세 배 더 잘 나온다. 다른 지방에서는 효과가 없다.',
  ]);
  expect([johto, kanto].map((db) => itemEffectKo(db, items['card-key']))).toEqual(['라디오타워 3층의 셔터를 여는 카드식 열쇠.', '실프주식회사의 잠긴 문을 여는 카드식 열쇠.']);
  expect(itemEffectKo(johto, items['old-rod'])).toBe('낡은 낚싯대. 물가에서 낚시를 할 수 있다.');
  // A region nobody has written for yet reads no other region's places.
  const hoenn = { region: { id: 'hoenn', nameKo: '호연지방' } };
  for (const item of [...local, ...named]) expect(itemEffectKo(hoenn, item), item.slug).not.toMatch(/\{region\}|신오|성도|관동/);
  expect([itemEffectKo(kanto, items.potion), itemEffectKo(kanto, undefined)]).toEqual([items.potion.effectKo, '']);
});

test('지방 설정의 글: 도감 평가 다섯 단계, 완성 안내, 안농, 다우징머신을 주는 사람, 전설이 열리는 때', () => {
  const { config, people } = kanto.world;
  expect(config.dexRating.map((r) => r.seen)).toEqual([150, 100, 50, 10, 0]);
  const said = [config.dexCompleteKo, ...config.dexRating.map((r) => r.textKo)];
  expect(said.filter((t) => !t || t.length > 56)).toEqual([]);
  const director = people.find((p) => p.kind === 'dex');
  expect(config.dexCompleteKo).toContain(director.placeKo);
  expect(config.dexCompleteKo).toContain(director.nameKo);
  expect(director.steps[1].waitKo).toContain('전국 PC');
  expect(evaluatePokedex(kanto, { pokedexSeen: span(1, 150) }).commentKo).toBe(config.dexCompleteKo);
  expect(evaluatePokedex(kanto, { pokedexSeen: span(1, 150), bag: { 'oval-charm': 1 } }).commentKo).toBe(config.dexRating[0].textKo);
  expect(evaluatePokedex(kanto, {}).commentKo).toBe(config.dexRating.at(-1).textKo);
  expect(lookHow(kanto, '201')).toBe('아스카나 석실마다 만나는 글자가 달라요.');
  expect([kanto, johto].map((db) => db.world.config.finds)).toEqual([{ giverPlaceKo: '11번도로 관문 2층', giverKo: '오박사의 조수' }, { giverPlaceKo: '인주시티', giverKo: '보물을 좋아하는 남성' }]);
  // `town_map.mjs` cuts the last word off, so the sentence has to end in it.
  for (const db of [sinnoh, johto, kanto]) expect(db.world.config.legendsLockKo).toMatch(/열려요$/);
});

test('획득처: 신오와 성도에는 관동의 것이라 알리고, 관동에서는 열다섯 모두 얻는 곳이 있다', () => {
  for (const slug of NEW) {
    for (const db of [sinnoh, johto]) expect(itemSources(db, slug), slug).toEqual(['관동지방에서 얻을 수 있어요']);
    // The people, gifts, finds and prizes of the region say where each comes from (L-121).
    expect(itemSources(kanto, slug).length, slug).toBeGreaterThan(0);
  }
  expect(itemSources(kanto, 'potion').join()).toContain('프렌들리숍');
});

/* ------------------------------------------------------------------ rules of the region */

test('관동 규칙: 배지 8, 비전머신 7, 공중날기 20, 성도와 같은 공용 판매대', () => {
  expect(Object.keys(own)).toEqual(['badges', 'hms', 'martCommon', 'flyLocations']);
  expect(own.badges.map((b) => [b.index, b.id, b.nameKo, b.leaderNameKo, b.cityKo, b.type].join(' '))).toEqual([
    '1 boulder 회색배지 웅 회색시티 rock', '2 cascade 블루배지 이슬 블루시티 water', '3 thunder 오렌지배지 마티스 갈색시티 electric', '4 rainbow 무지개배지 민화 무지개시티 grass',
    '5 soul 핑크배지 독수 연분홍시티 poison', '6 marsh 골드배지 초련 노랑시티 psychic', '7 volcano 진홍색배지 강연 홍련섬 fire', '8 earth 그린배지 비주기 상록시티 ground']);
  expect(own.badges.map((b) => b.icon)).toEqual(own.badges.map((b) => `ui/kanto/badge_${b.index}.png`));
  expect(own.hms.map((h) => [h.code, h.id, h.needBadge, h.unlockStageId].join(' '))).toEqual([
    'HM05 flash 1 krt_flash_aide', 'HM01 cut 2 kt05_ss_anne_captain', 'HM02 fly 3 krt_route_16_house', 'HM04 strength 4 kt10_warden',
    'HM03 surf 5 kt10_safari_zone', 'HM06 rock-smash 6 krt_ember_spa', 'HM07 waterfall 7 kpg_icefall_cave']);
  for (const h of own.hms) {
    expect(h.nameKo, h.id).toBe(moves[h.id].nameKo);
    expect(h.fieldEffectKo && h.fromKo, h.id).toBeTruthy();
  }
  expect(own.flyLocations.map((f) => f.id)).toEqual(['PALLET_TOWN', 'VIRIDIAN_CITY', 'PEWTER_CITY', 'ROUTE_4_POKECENTER', 'CERULEAN_CITY', 'VERMILION_CITY', 'ROUTE_10_POKECENTER', 'LAVENDER_TOWN', 'CELADON_CITY',
    'SAFFRON_CITY', 'FUCHSIA_CITY', 'CINNABAR_ISLAND', 'INDIGO_PLATEAU', 'ONE_ISLAND', 'TWO_ISLAND', 'THREE_ISLAND', 'FOUR_ISLAND', 'FIVE_ISLAND', 'SIX_ISLAND', 'SEVEN_ISLAND']);
  for (const f of own.flyLocations) expect(f.nameKo && f.x > 0 && f.x < 240 && f.y > 0 && f.y < 160, f.id).toBe(true);
  expect(own.martCommon).toEqual(gameData('johto_rules').martCommon);
  expect(JSON.stringify([own, shared.rules])).not.toContain('levelCap');
  expect([...machineCatalog(sinnoh)]).toHaveLength(297);
});

/* ------------------------------------------------------------------ the region */

test('지방 목록: 관동은 값이 채워졌고 정식 공개되어 일반 계정도 들어간다', () => {
  const r = region('kanto');
  // Wave 4: the level curve of one Pokémon was up to 11 ahead of the leaders (`L-140`); Johto's, up to 8, came down to 5 with a rate of its own.
  expect(Object.keys(r)).toEqual(Object.keys(region('johto')));
  expect(r).toMatchObject({ playable: true, status: '플레이 가능', storyRev: 1, startStageId: 'kt01_pallet_town', startFlyId: 'PALLET_TOWN', starterIds: ['1', '4', '7'], rivalStarter: { 1: '4', 4: '7', 7: '1' }, totalBadges: 8,
    dexId: 'kanto', dexNameKo: '관동도감', playerNames: { m: '레드', f: '리프' }, rivalNameKo: '그린', professor: { nameKo: '오박사' }, postgameFromStageId: 'kpg_celio_request', nationalDexStageId: 'kpg_national_dex', roamAfterStageId: null });
  expect(r.leagueStageIds).toHaveLength(5);
  expect([r.storyExpRate, region('johto').storyExpRate]).toEqual([0.5, 0.75]);
  expect([canEnterRegion(r), canEnterRegion(r, true)]).toEqual([true, true]);
  expect(openRegions()).toContain('kanto'); // the whole list is `census`
});

test('storyRev는 자료와 엔진이 같은 수이고, 새 저장을 다시 열어도 그대로다', () => {
  const code = readFileSync(new URL('engine/migrate_kanto.mjs', GAME), 'utf8');
  expect(Number(code.match(/const STORY_REV = (\d+);/)[1])).toBe(region('kanto').storyRev);
  const fresh = createEmptyRegionState('kanto');
  expect(fresh).toMatchObject({ stageId: 'kt01_pallet_town', rivalName: '그린', visitedFlyIds: ['PALLET_TOWN'] });
  const once = normalizeRegionState(fresh, 'kanto');
  expect(once).toMatchObject({ storyRev: 1, kanto: { fossil: null, dojo: null, tutors: [], diaries: [] } });
  expect(normalizeRegionState(once, 'kanto')).toEqual(once);
  expect(normalizeRegionState({ ...once, kanto: { fossil: '999', dojo: 106, tutors: ['a', 'a', 3], diaries: 'x' }, leagueStrongWins: '2' }, 'kanto'))
    .toMatchObject({ kanto: { fossil: null, dojo: '106', tutors: ['a'], diaries: [] }, leagueStrongWins: 2 });
});

test('관동의 고르기는 한 번뿐이고, 규칙 이름은 다른 지방에서 참이 되지 않는다', () => {
  const { choices, onLeagueWin } = ownOf(kanto);
  const rs = {};
  expect([choices['kanto.fossil'](rs, '142'), choices['kanto.fossil'](rs, '138'), choices['kanto.fossil'](rs, '140'), choices['kanto.dojo'](rs, 107)]).toEqual([false, true, false, true]);
  expect(rs.kanto).toMatchObject({ fossil: '138', dojo: '107' });
  const all = { pokedexCaught: span(1, 150) };
  expect([kanto, ...others].map((db) => regionRule(db, all, 'kantoDexCaught150'))).toEqual([true, ...others.map(() => false)]);
  expect(regionRule(kanto, { pokedexSeen: span(1, 151), pokedexCaught: span(2, 151) }, 'kantoDexCaught150')).toBe(false);
  onLeagueWin(rs, { champion: 'champion_green', stronger: false });
  expect(regionRule(kanto, rs, 'kantoLeagueCleared')).toBe(false);
  onLeagueWin(rs, { champion: 'champion_green', stronger: true });
  expect(regionRule(kanto, rs, 'kantoLeagueCleared')).toBe(true);
});

test('뼈대: 스테이지 둘이 게이트로 이어지고, goalKo가 제 이름을 두 번 말하지 않는다', () => {
  const { stages } = kanto.story;
  const { world } = kanto;
  expect(stages.slice(0, 2).map((s) => [s.id, s.type])).toEqual([['kt01_pallet_town', 'story'], ['kt01_oaks_lab', 'starter']]);
  expect(stages[0].nextStageId).toBe('kt01_oaks_lab');
  const ids = new Set(stages.map((s) => s.id));
  for (const s of stages) {
    expect(s.goalKo, s.id).toBeTruthy();
    expect(s.goalKo.split(s.nameKo).length - 1, s.id).toBeLessThan(2);
    expect(world.stageToMapId[s.id], s.id).toBeTruthy();
  }
  for (const [from, list] of Object.entries(world.gates)) for (const g of list) expect(ids.has(from) && ids.has(g.to), `${from} → ${g.to}`).toBe(true);
});

test('loadRegion이 관동의 파일을 모두 읽고, 관동의 글은 다른 지방에 새지 않는다', async () => {
  // A copy of the module of its own: each file is read once for as long as the worker lives, and another spec may have read them already.
  const { loadRegion } = await import('../../public/v2/games/pokemon/engine/region.mjs?kanto-data');
  const real = globalThis.fetch;
  const asked = [];
  globalThis.fetch = async (url) => {
    const name = new URL(url).pathname.split('/').at(-1);
    asked.push(name);
    const file = new URL(`data/${name}`, GAME);
    return { ok: existsSync(file), json: async () => JSON.parse(readFileSync(file, 'utf8')) };
  };
  try {
    for (const id of othersOf('kanto')) await loadRegion(id);
    const [a, b] = [await loadRegion('sinnoh'), await loadRegion('johto')];
    expect(asked.filter((name) => name.startsWith('kanto_'))).toEqual([]);
    const db = await loadRegion('kanto');
    expect(asked.filter((name) => name.startsWith('kanto_')).sort()).toEqual(['kanto_facilities.json', 'kanto_gym_puzzles.json', 'kanto_rematches.json', 'kanto_rules.json', 'kanto_story.json', 'kanto_world.json']);
    expect([db.region.id, db.story.stages[0].id, db.rules.badges.length]).toEqual(['kanto', 'kt01_pallet_town', 8]);
    // Only the entries a region reads in its own way are copies; everything else is the shared object.
    const own = (x) => Object.keys(x.items).filter((slug) => x.items[slug].effectKo !== items[slug].effectKo).sort();
    expect([a, b, db].map(own)).toEqual([
      ['bicycle', 'good-rod', 'old-rod', 'oval-charm', 'shiny-charm', 'super-rod', 'town-map'],
      ['basement-key', 'card-key', 'oval-charm', 'shiny-charm', 'town-map'],
      ['bicycle', 'card-key', 'good-rod', 'meteorite', 'old-rod', 'oval-charm', 'shiny-charm', 'ss-ticket', 'town-map'],
    ]);
    expect(Object.keys(a.items).filter((slug) => a.items[slug] !== b.items[slug]).sort()).toEqual([...new Set([...own(a), ...own(b)])].sort());
    expect([a, b, db].flatMap((x) => Object.values(x.items)).filter((i) => i.effectKo.includes('{region}'))).toEqual([]);
    expect([a, b, db].map((x) => x.items['card-key'].effectKo)).toEqual([items['card-key'].effectKo, items['card-key'].effectKoBy.johto, items['card-key'].effectKoBy.kanto]);
    expect(db.items.potion).toBe(a.items.potion);
    expect(Object.keys(db.items)).toEqual(Object.keys(a.items));
  } finally { globalThis.fetch = real; }
});

test('관동의 파일도 평면에 두고, 지방 모듈에 따옴표로 감싼 지방 id가 없다', () => {
  for (const dir of ['data', 'engine', 'ui']) expect(readdirSync(new URL(`${dir}/`, GAME), { withFileTypes: true }).filter((f) => f.isDirectory()).map((f) => f.name), dir).toEqual([]);
  for (const name of ['region_kanto', 'migrate_kanto']) expect(readFileSync(new URL(`engine/${name}.mjs`, GAME), 'utf8'), name).not.toMatch(/sinnoh|신오|['"`](?:johto|kanto|hoenn)['"`]/);
});

/* ------------------------------------------------------------------ in the browser */

test('일반 계정으로 관동지방에 들어가면 태초마을이 오류와 404 없이 열리고, 열지 않은 지방은 준비 중이다', async ({ page }) => {
  const wrong = [];
  page.on('pageerror', (e) => wrong.push(`page ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error' && !m.location().url.endsWith('/favicon.ico')) wrong.push(`console ${m.text()} ${m.location().url}`); });
  page.on('response', (r) => { if (r.status() >= 400) wrong.push(`${r.status()} ${r.url()}`); });
  const hub = page.locator('[data-pk-modal="region-hub"]');
  const button = hub.locator('.pk-region-card', { hasText: '관동지방' }).getByRole('button');
  const [shut] = closedRegions(); // whichever is still to come; none of them one day
  const shutButton = hub.locator('.pk-region-card', { hasText: region(shut)?.nameKo }).getByRole('button');

  await openGame(page); // a new save opens the list of regions by itself
  if (shut) {
    await expect(shutButton).toHaveText('준비 중');
    await expect(shutButton).toBeDisabled();
  }
  await expect(button).toHaveText('관동 모험 시작');
  await expect(button).toBeEnabled();
  await button.click();
  await expect.poll(async () => (await readState(page)).currentRegion).toBe('kanto');
  expect((await readState(page)).regions.kanto.stageId).toBe('kt01_pallet_town');
  await expect(page.locator('.pk-header')).toContainText('태초마을');
  await expect(page.locator('.pk-dialogue')).toBeVisible();
  await page.waitForLoadState('networkidle');
  expect(await brokenImages(page)).toEqual([]);
  expect(wrong).toEqual([]);
});
