/** Johto, Wave 1: species, regional Pokédex, items, rules of the region and Kurt's balls. Data and engine only; the pictures are `johto-sprites`. */
import { test, expect } from '@playwright/test';
import { battleItemKind, createBattle, stepBattle } from '../../public/v2/games/pokemon/engine/battle.mjs';
import { dexSeen } from '../../public/v2/games/pokemon/engine/charms.mjs';
import { itemSources } from '../../public/v2/games/pokemon/engine/item_sources.mjs';
import { machineCatalog } from '../../public/v2/games/pokemon/engine/machines.mjs';
import { arceusLock, createMon, getLevelUpEvolutionCandidates } from '../../public/v2/games/pokemon/engine/pokemon.mjs';
import { canEnterRegion, dexOrderOf } from '../../public/v2/games/pokemon/engine/region.mjs';
import { chooseCatchAction } from '../../public/v2/games/pokemon/engine/speed.mjs';
import { gameData } from './games-kit.mjs';

const span = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => String(a + i));
const shared = Object.fromEntries(['pokedex', 'moves', 'abilities', 'items', 'rules'].map((name) => [name, gameData(name)]));
const regions = gameData('regions');
const region = (id) => regions.find((r) => r.id === id);
const sinnoh = { ...shared, region: region('sinnoh'), story: gameData('sinnoh_story'), world: gameData('sinnoh_world') };
Object.assign(sinnoh, { rules: { ...shared.rules, ...gameData('sinnoh_rules') } });
const own = gameData('johto_rules');
const johto = { ...shared, region: region('johto'), rules: { ...shared.rules, ...own }, story: { stages: [] }, world: { config: { dexCompleteExempt: ['144', '145', '146', '150', '151'] } } };
const { pokedex, moves, abilities, items } = shared;
const { species } = pokedex;

const NEW = [...span(1, 9), '150', '151', ...span(152, 160), '243', '244', '245', '249', '250', '251'];
const UP = ['328', '329', '330'];
const ALL = [...NEW, ...UP];

/* ------------------------------------------------------------------ species */

test('새 종 26과 승격 3: 다른 종과 같은 칸을 모두 채우고, 기술·특성·성장이 실제로 있다', () => {
  expect([NEW.length, ALL.length, Object.keys(species).length]).toEqual([26, 29, 483]);
  expect(pokedex.trainerSpecies).toEqual({});
  const OWN = ['heldItems', 'ptTutor', 'eggMoves'];
  const columns = (sp) => Object.keys(sp).filter((k) => !OWN.includes(k));
  for (const key of ALL) {
    const sp = species[key];
    expect(columns(sp), key).toEqual(columns(species[25]));
    expect(sp, key).toMatchObject({ key, dexId: Number(key), sinnohNo: null, formKo: null, sprites: { front: `pokemon/front/${key}.png`, back: `pokemon/back/${key}.png`, box: `pokemon/box/${key}.png` } });
    expect(sp.nameKo, key).toMatch(/^[가-힣]+$/);
    expect(sp.genusKo, key).toMatch(/포켓몬$/);
    expect(sp.flavorKo, key).toMatch(/^[^\r\n]{16,}$/);
    expect(Object.keys(sp.baseStats), key).toEqual(['hp', 'atk', 'def', 'spa', 'spd', 'spe']);
    for (const f of ['baseExp', 'captureRate', 'heightM', 'weightKg']) expect(sp[f], `${key} ${f}`).toBeGreaterThan(0);
    expect(shared.rules.expTables[sp.growthRate], key).toBeTruthy();
    expect(sp.types.every((t) => shared.rules.typesKo[t]), key).toBe(true);
    expect([...sp.abilities, sp.hiddenAbility].filter((a) => a && !abilities[a]), key).toEqual([]);
    expect(sp.abilities.length, key).toBeGreaterThan(0);
    const learns = [...sp.levelUpMoves.map(([, m]) => m), ...sp.tmMoves, ...(sp.ptTutor || []), ...(sp.eggMoves || [])];
    expect(learns.filter((m) => !moves[m]), key).toEqual([]);
    for (const list of [sp.tmMoves, sp.ptTutor || [], sp.eggMoves || []]) expect(new Set(list).size, key).toBe(list.length);
    expect(Object.values(sp.heldItems || {}).filter((slug) => !items[slug]), key).toEqual([]);
    for (const lv of [1, 50, 100]) {
      const mon = createMon(sinnoh, key, lv);
      expect(mon.moves.length, `${key} Lv.${lv}`).toBeGreaterThan(0);
      expect(Object.values(mon.stats).every((v) => v > 0), key).toBe(true);
    }
  }
  expect(ALL.filter((k) => species[k].isLegendary)).toEqual(['150', '243', '244', '245', '249', '250']);
  expect(ALL.filter((k) => species[k].isMythical)).toEqual(['151', '251']);
});

test('9세대 기준: 종족값·타입·특성·기술의 표본', () => {
  const of = (key) => { const s = species[key]; return [s.nameKo, s.types.join('·'), Object.values(s.baseStats).join('/'), s.abilities.join('·'), s.hiddenAbility]; };
  expect([3, 6, 9, 150, 151, 154, 157, 160, 243, 244, 245, 249, 250, 251, 328, 330].map((k) => of(k))).toEqual([
    ['이상해꽃', 'grass·poison', '80/82/83/100/100/80', 'overgrow', 'chlorophyll'],
    ['리자몽', 'fire·flying', '78/84/78/109/85/100', 'blaze', 'solar-power'],
    ['거북왕', 'water', '79/83/100/85/105/78', 'torrent', 'rain-dish'],
    ['뮤츠', 'psychic', '106/110/90/154/90/130', 'pressure', 'unnerve'],
    ['뮤', 'psychic', '100/100/100/100/100/100', 'synchronize', null],
    ['메가니움', 'grass', '80/82/100/83/100/80', 'overgrow', 'leaf-guard'],
    ['블레이범', 'fire', '78/84/78/109/85/100', 'blaze', 'flash-fire'],
    ['장크로다일', 'water', '85/105/100/79/83/78', 'torrent', 'sheer-force'],
    ['라이코', 'electric', '90/85/75/115/100/115', 'pressure', 'inner-focus'],
    ['앤테이', 'fire', '115/115/85/90/75/100', 'pressure', 'inner-focus'],
    ['스이쿤', 'water', '100/75/115/90/115/85', 'pressure', 'inner-focus'],
    ['루기아', 'psychic·flying', '106/90/130/90/154/110', 'pressure', 'multiscale'],
    ['칠색조', 'fire·flying', '106/130/90/110/154/90', 'pressure', 'regenerator'],
    ['세레비', 'psychic·grass', '100/100/100/100/100/100', 'natural-cure', null],
    ['톱치', 'ground', '45/100/45/45/45/10', 'hyper-cutter·arena-trap', 'sheer-force'],
    ['플라이곤', 'ground·dragon', '80/100/80/80/80/100', 'levitate', null],
  ]);
  // Species that were there before stand on the same generation.
  expect([species[18].baseStats.spe, species[184].types, species[25].baseStats.def]).toEqual([101, ['water', 'fairy'], 40]);
  const at = (key, slug) => species[key].levelUpMoves.filter(([, m]) => m === slug).map(([lv]) => lv);
  expect([at(249, 'aeroblast'), at(250, 'sacred-fire'), at(152, 'razor-leaf'), at(157, 'eruption'), at(251, 'leaf-storm')]).toEqual([[54], [54], [6], [1], [90]]);
  expect(species[250].heldItems).toEqual({ common: 'sacred-ash', rare: 'sacred-ash' });
  expect(moves.psystrike).toMatchObject({ nameKo: '사이코브레이크', type: 'psychic', category: 'special', power: 100, accuracy: 100, pp: 10 });
  expect(moves['first-impression']).toMatchObject({ nameKo: '만나자마자', type: 'bug', category: 'physical', power: 90, accuracy: 100, pp: 10, priority: 2 });
  for (const slug of ['psystrike', 'first-impression']) expect(Object.keys(moves[slug])).toEqual(Object.keys(moves.tackle));
});

test('진화: 레벨이 원작과 같고, 전설은 진화하지 않는다', () => {
  const LEVEL = { 1: 16, 2: 32, 4: 16, 5: 36, 7: 16, 8: 36, 152: 16, 153: 32, 155: 14, 156: 36, 158: 18, 159: 30, 328: 35, 329: 45 };
  const goes = (key, level) => getLevelUpEvolutionCandidates(sinnoh, { key, level, moves: [] }, { hour: 12 }).map((x) => x.toKey);
  for (const key of ALL) {
    const lv = LEVEL[key];
    if (!lv) { expect(species[key].evolutions, key).toEqual([]); continue; }
    expect([goes(key, lv - 1), goes(key, lv)], key).toEqual([[], [String(Number(key) + 1)]]);
  }
});

/* ------------------------------------------------------------------ Pokédex */

test('성도도감 256칸: 1~251 전부와 신오에서 진화하는 5종, 원작 순서', () => {
  const order = dexOrderOf(johto);
  expect(order).toHaveLength(256);
  expect([...order].sort((a, b) => a - b)).toEqual([...span(1, 251), '424', '463', '465', '469', '473']);
  expect(order.filter((k) => !species[k])).toEqual([]);
  const no = (n) => order[n - 1];
  expect([1, 9, 10, 61, 122, 192, 230, 231, 239, 240, 243, 251, 252, 253, 254, 255, 256].map(no))
    .toEqual(['152', '160', '16', '201', '101', '230', '143', '1', '9', '144', '243', '248', '249', '250', '150', '151', '251']);
  expect(dexSeen(johto, { pokedexSeen: ['152'] }, 'region')).toEqual({ seen: 1, total: 251, full: false });
});

test('신오는 그대로: 도감 210, 시작의 방의 225종, 빛나는부적의 434종, 기술머신 진열', () => {
  expect(pokedex.sinnohOrder).toHaveLength(210);
  expect(pokedex.dexes.sinnoh).toEqual(pokedex.sinnohOrder);
  expect(ALL.filter((k) => !pokedex.arceusExempt.includes(k))).toEqual([]);
  expect([pokedex.arceusExempt.length, new Set(pokedex.arceusExempt).size]).toEqual([248, 248]);
  const before = Object.keys(species).filter((k) => !pokedex.arceusExempt.includes(k));
  expect(arceusLock(sinnoh, { pokedexCaught: before })).toBe('');
  expect(arceusLock(sinnoh, { pokedexCaught: ALL })).toContain('(0/225종)');
  expect(dexSeen(sinnoh, { pokedexSeen: ALL }, 'national')).toEqual({ seen: 0, total: 434, full: false });
  const old = new Set(Object.keys(species).filter((k) => !ALL.includes(k)).flatMap((k) => species[k].tmMoves));
  expect([...machineCatalog(sinnoh)].filter((m) => !old.has(m))).toEqual([]);
});

test('다른 지방에 사는 종: 신오에는 사는 지방을 알리고, 성도에서는 성도의 종으로 센다', () => {
  for (const key of ALL) expect(pokedex.otherRegionKo[key], key).toBe(['150', '151'].includes(key) ? '관동지방' : '성도지방');
  const counted = (db) => dexSeen(db, { pokedexSeen: ALL }, 'national').seen;
  // Without Mewtwo (Kanto) and the two Mythical ones.
  expect([counted(sinnoh), counted(johto)]).toEqual([0, ALL.length - 3]);
});

/* ------------------------------------------------------------------ items */

const ITEMS = `red-apricorn 458 빨간규토리 berries|blue-apricorn 459 파란규토리 berries|yellow-apricorn 460 노랑규토리 berries|green-apricorn 461 초록규토리 berries|pink-apricorn 462 담홍규토리 berries
  |white-apricorn 463 하얀규토리 berries|black-apricorn 464 검은규토리 berries|fast-ball 453 스피드볼 balls|level-ball 450 레벨볼 balls|lure-ball 449 루어볼 balls|heavy-ball 452 헤비볼 balls
  |love-ball 455 러브러브볼 balls|friend-ball 454 프렌드볼 balls|moon-ball 451 문볼 balls|sport-ball 457 콤페볼 balls|rainbow-wing 482 무지갯빛날개 key|silver-wing 481 은빛날개 key
  |clear-bell 474 크리스탈방울 key|tidal-bell 485 해명의방울 key|squirt-bottle 448 꼬부기물뿌리개 key|secret-potion 441 비전신약 key|red-scale 477 빨간비늘 key|basement-key 476 지하의열쇠 key
  |card-key 475 카드키 key|mystery-egg 483 이상한알 key|gs-ball null GS볼 key|unown-report 471 안농노트 key|apricorn-box 446 규토리케이스 key|rage-candy-bar 466 분노의호두과자 medicine
  |sacred-ash 44 성스러운분말 medicine|slowpoke-tail 473 맛있는꼬리 held|safari-ball 5 사파리볼 balls|berry-juice 43 나무열매쥬스 medicine`.split('|').map((r) => r.trim().split(' '));

test('성도 도구 33개: 이름·번호·주머니·그림 자리, 상점에서 사지 못하는 값', () => {
  expect(ITEMS).toHaveLength(33);
  expect(Object.keys(items)).toHaveLength(381); // 366 + 관동 Wave 1의 15개(중요한 물건 14, 노랑비드로). 까닭 있는 개수 변경이라 정확한 값으로 고침(L-121)
  const fields = ['slug', 'id', 'nameKo', 'nameEn', 'pocket', 'category', 'buyPrice', 'sellPrice', 'effectKo', 'numbers', 'icon'];
  for (const [slug, id, nameKo, pocket] of ITEMS) {
    const it = items[slug];
    expect(it, slug).toMatchObject({ slug, id: id === 'null' ? null : Number(id), nameKo, pocket, icon: `items/${slug}.png`, buyPrice: 0 });
    expect(fields.filter((f) => !(f in it)), slug).toEqual([]);
    expect(it.effectKo.length, slug).toBeGreaterThan(10);
  }
  const kurt = ['fast-ball', 'level-ball', 'lure-ball', 'heavy-ball', 'love-ball', 'friend-ball', 'moon-ball'];
  expect(kurt.map((slug) => items[slug].sellPrice)).toEqual(kurt.map(() => 150));
  expect(ITEMS.filter(([slug]) => /apricorn$/.test(slug)).map(([slug]) => items[slug].sellPrice)).toEqual(Array(7).fill(0));
  expect([items['rage-candy-bar'].healHp, items['berry-juice'].healHp].concat(battleItemKind(items['rage-candy-bar']))).toEqual([20, 20, 'heal']);
  // Later names only help the search; the point-card trade is left out, so its item is too.
  expect(items['rainbow-wing'].aliasKo).toContain('무지갯빛깃털');
  expect(items['sport-ball'].aliasKo).toContain('컴퍼티션볼');
  expect(items['blue-card']).toBeUndefined();
  expect(Object.values(items).filter((i) => /규셰이커/.test(i.nameKo))).toEqual([]);
});

test('도구의 획득처는 지방별이다: 신오에서는 성도의 것이라 알리고, 성도에서 빠진 곳은 숨기지 않는다', () => {
  for (const [slug] of ITEMS.filter(([s]) => s !== 'safari-ball')) {
    expect(itemSources(sinnoh, slug), slug).toEqual(['성도지방에서 얻을 수 있어요']);
    expect(itemSources(johto, slug), slug).toEqual([]);
  }
  expect(itemSources(sinnoh, 'safari-ball')).toEqual(['대습초원에 들어가면 받아서 그 안에서만 써요']);
  expect(itemSources(sinnoh, 'potion').join()).not.toContain('성도');
});

/* ------------------------------------------------------------------ rules of the region */

test('성도 규칙: 배지 8, 비전머신 8, 공중날기 15, 공용 판매대, 기술 가르침 51', () => {
  expect(Object.keys(own)).toEqual(['badges', 'hms', 'martCommon', 'flyLocations', 'tutors']);
  expect(own.badges.map((b) => [b.index, b.id, b.nameKo, b.leaderNameKo, b.cityKo, b.type].join(' '))).toEqual([
    '1 zephyr 윙배지 비상 도라지시티 flying', '2 hive 인섹트배지 호일 고동마을 bug', '3 plain 레귤러배지 꼭두 금빛시티 normal', '4 fog 팬텀배지 유빈 인주시티 ghost',
    '5 storm 쇼크배지 사도 진청시티 fighting', '6 mineral 스틸배지 규리 담청시티 steel', '7 glacier 아이스배지 류옹 황토마을 ice', '8 rising 라이징배지 이향 검은먹시티 dragon']);
  expect(own.badges.map((b) => b.icon)).toEqual(own.badges.map((b) => `ui/johto/badge_${b.index}.png`));
  expect(own.hms.map((h) => [h.code, h.id, h.needBadge, h.unlockStageId].join(' '))).toEqual([
    'HM06 rock-smash 1 jh05_route_36', 'HM01 cut 2 jh04_ilex_forest', 'HM04 strength 3 jh07_route_42', 'HM03 surf 4 jh05_ecruteak_city',
    'HM02 fly 5 jh06_cianwood_gym', 'HM05 whirlpool 7 jh07_rocket_hideout', 'HM07 waterfall 8 jh09_ice_path', 'HM08 rock-climb 8 jpg_oak_silver']);
  for (const h of own.hms) {
    expect(h.nameKo, h.id).toBe(moves[h.id].nameKo); // shared names, `록클라임` too
    expect(h.fieldEffectKo && h.fromKo, h.id).toBeTruthy();
    expect(h, h.id).not.toHaveProperty('unlockBadge'); // a full badge case alone gives no HM
  }
  expect(own.flyLocations.map((f) => f.id)).toEqual(['NEW_BARK_TOWN', 'CHERRYGROVE_CITY', 'VIOLET_CITY', 'AZALEA_TOWN', 'GOLDENROD_CITY', 'ECRUTEAK_CITY', 'OLIVINE_CITY', 'CIANWOOD_CITY',
    'MAHOGANY_TOWN', 'BLACKTHORN_CITY', 'LAKE_OF_RAGE', 'SAFARI_ZONE_GATE', 'BATTLE_FRONTIER', 'INDIGO_PLATEAU', 'MT_SILVER']);
  for (const f of own.flyLocations) expect(f.nameKo && f.x > 0 && f.x < 240 && f.y > 0 && f.y < 160, f.id).toBe(true);
  for (const e of own.martCommon) {
    expect(items[e.slug]?.buyPrice, e.slug).toBe(e.price);
    expect(items[e.slug].regionKo, e.slug).toBeUndefined();
  }
  expect(['timer-ball', 'repeat-ball', 'luxury-ball'].map((s) => own.martCommon.find((e) => e.slug === s).requiredBadges)).toEqual([4, 4, 5]);
  expect(Object.keys(own.tutors)).toHaveLength(51);
  for (const [slug, t] of Object.entries(own.tutors)) {
    expect(moves[slug], slug).toBeTruthy();
    expect([4, 5, 6, 8], slug).toContain(t.bp);
    expect(t.also.length, slug).toBeGreaterThan(0);
    expect(t.also.filter((k) => !species[k]), slug).toEqual([]);
  }
  expect(own.tutors['heal-bell'].also).toContain('251');
});

test('지방 목록: 성도의 값이 채워졌고 아직 열리지 않았다', () => {
  const r = region('johto');
  expect(r).toMatchObject({ playable: true, status: '플레이 가능', totalBadges: 8, starterIds: ['152', '155', '158'], rivalStarter: { 152: '155', 155: '158', 158: '152' }, dexId: 'johto', dexNameKo: '성도도감',
    playerNames: { m: '심향', f: '금선' }, rivalNameKo: '실버', professor: { nameKo: '공박사' }, storyRev: 2, nationalDexStageId: 'jpg_home', roamAfterStageId: 'jh05_burned_tower' });
  expect(r.leagueStageIds).toHaveLength(5);
  expect(r.features).toEqual(['trainers', 'wild', 'people', 'finds', 'daycare', 'townServices', 'rocketTrap', 'fieldTools', 'apricorn', 'bugContest', 'alphRuins', 'pokeathlon', 'safari', 'gameCorner', 'frontier', 'rematch', 'phone']);
  // The story has a beginning (`startStageId`): a developer gets in, nobody else does.
  expect([canEnterRegion(r), canEnterRegion(r, true)]).toEqual([true, true]);
  // Wave 5: Kanto is now playable (listed between Sinnoh and Johto in regions.json).
  expect(regions.filter((x) => x.playable).map((x) => x.id)).toEqual(['sinnoh', 'kanto', 'johto']);
});

/* ------------------------------------------------------------------ balls */

/** One throw at a full, healthy target, every die of that turn showing `roll`. */
function thrown(ball, { me = {}, foe = {}, roll = 0.999999, spotKind, bag = { [ball]: 1 } } = {}) {
  const mon = (o, fallback) => { const { key = fallback, level = 20, ...rest } = o; return Object.assign(createMon(sinnoh, key, level, { gender: 'm', ivs: { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 }, ability: 'none' }), rest); };
  const rs = { party: [mon(me, '143')], bag, badges: [], pokedexSeen: [], pokedexCaught: [], boxes: [Array(30).fill(null)] };
  const battle = createBattle(sinnoh, { kind: 'wild', regionState: rs, wildMon: mon({ moves: [{ slug: 'splash', pp: 40, maxPp: 40 }], ...foe }, '399'), spotKind });
  const real = Math.random;
  Math.random = () => roll;
  try {
    const { events } = stepBattle(sinnoh, battle, { type: 'ball', itemSlug: ball }, rs);
    return { caught: events.some((e) => e.type === 'caught'), shakes: events.find((e) => e.type === 'ball')?.shakes, rs, battle };
  } finally { Math.random = real; }
}
/** The value `a` of the capture formula, found by halving: the roll at which the first shake stops. 255 = caught for sure. */
function rate(ball, setup) {
  if (thrown(ball, setup).caught) return 255;
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 22; i++) {
    const mid = (lo + hi) / 2;
    if (thrown(ball, { ...setup, roll: mid }).shakes > 0) lo = mid; else hi = mid;
  }
  return 255 * lo ** (1 / 0.1875);
}
/** At full HP `a` = rate × bonus ÷ 3. */
const expectRate = (ball, setup, captureRate, bonus) => {
  const want = Math.min(255, (captureRate * bonus) / 3);
  const got = rate(ball, setup);
  expect(Math.abs(got - want) / want, `${ball} ${JSON.stringify(setup)} ${got} / ${want}`).toBeLessThan(0.01);
};

test('레벨볼: 상대 레벨의 1·2·4배를 경계로 1·2·4·8배', () => {
  for (const [mine, bonus] of [[19, 1], [20, 1], [21, 2], [39, 2], [40, 4], [79, 4], [80, 8]]) expectRate('level-ball', { me: { level: mine }, foe: { key: '143', level: 20 } }, 25, bonus);
});

test('루어볼·문볼·러브러브볼·스피드볼: 조건이 맞을 때만 4·4·8·4배', () => {
  const snorlax = { foe: { key: '143' } }; // capture rate 25
  expectRate('lure-ball', { ...snorlax, spotKind: 'rod' }, 25, 4);
  for (const spotKind of ['surf', 'walk', undefined]) expectRate('lure-ball', { ...snorlax, spotKind }, 25, 1);

  // The whole family of a Moon Stone evolution: babies and later stages as well.
  for (const key of ['29', '30', '31', '32', '33', '34', '35', '36', '39', '40', '173', '174', '300', '301']) expectRate('moon-ball', { foe: { key } }, species[key].captureRate, 4);
  for (const key of ['143', '25', '133']) expectRate('moon-ball', { foe: { key } }, species[key].captureRate, 1);

  const pair = (a, b, foe = '143') => ({ me: { key: '143', gender: a }, foe: { key: foe, gender: b } });
  expectRate('love-ball', pair('m', 'f'), 25, 8);
  expectRate('love-ball', pair('f', 'm'), 25, 8);
  expectRate('love-ball', pair('m', 'm'), 25, 1);
  expectRate('love-ball', pair('m', 'f', '6'), 45, 1);
  for (const none of ['genderless', null]) expectRate('love-ball', { me: { key: '374', gender: none }, foe: { key: '374', gender: none } }, 3, 1);

  expect([species[6].baseStats.spe, species[38].baseStats.spe, species[250].baseStats.spe]).toEqual([100, 100, 90]);
  expectRate('fast-ball', { foe: { key: '6' } }, 45, 4);
  expectRate('fast-ball', { foe: { key: '250' } }, 3, 1);
  expectRate('fast-ball', { foe: { key: '445' } }, 45, species[445].baseStats.spe >= 100 ? 4 : 1);
});

test('헤비볼: 100·200·300kg을 경계로 포획률에 −20·0·+20·+30을 더하고 1 아래로는 내려가지 않는다', () => {
  const was = species[143].weightKg;
  try {
    for (const [kg, add] of [[99.9, -20], [100, 0], [199.9, 0], [200, 20], [299.9, 20], [300, 30], [950, 30]]) {
      species[143].weightKg = kg;
      expectRate('heavy-ball', { foe: { key: '143' } }, 25 + add, 1);
    }
  } finally { species[143].weightKg = was; }
  // Capture rate 3 − 20 → 1, never nothing or less.
  expect([species[251].weightKg < 100, species[374].weightKg < 100, species[374].captureRate]).toEqual([true, true, 3]);
  expect(thrown('heavy-ball', { foe: { key: '374' }, roll: 0.0001 }).caught).toBe(true);
});

test('프렌드볼은 친밀도 150으로 잡히고, 콤페볼·사파리볼은 1.5배', () => {
  const got = thrown('friend-ball', { roll: 0 });
  expect(got.caught).toBe(true);
  expect(got.rs.party[1]).toMatchObject({ key: '399', happiness: 150 });
  expect(got.rs.bag['friend-ball']).toBeUndefined();
  expect(thrown('poke-ball', { roll: 0 }).rs.party[1].happiness).toBe(species[399].baseHappiness);
  expectRate('friend-ball', { foe: { key: '143' } }, 25, 1);
  for (const ball of ['sport-ball', 'safari-ball']) expectRate(ball, { foe: { key: '143' } }, 25, 1.5);
});

test('신오의 볼은 전과 같다', () => {
  const foe = { key: '143', level: 20 };
  for (const [ball, bonus] of [['poke-ball', 1], ['premier-ball', 1], ['heal-ball', 1], ['luxury-ball', 1], ['great-ball', 1.5], ['ultra-ball', 2], ['quick-ball', 5], ['timer-ball', 1], ['net-ball', 1], ['nest-ball', 2.1], ['repeat-ball', 1]]) expectRate(ball, { foe }, 25, bonus);
  expectRate('net-ball', { foe: { key: '245' } }, 3, 3.5);
  expect(thrown('master-ball', { foe }).caught).toBe(true);
});

test('Lv.13 이하의 야생은 9세대 보정 (36 - 2 × 레벨) ÷ 10만큼 잘 잡히고, Lv.14부터는 그대로다', () => {
  // Dratini, capture rate 45: low enough for the bonus to show as it is.
  for (const [level, bonus] of [[1, 3.4], [5, 2.6], [10, 1.6], [12, 1.2], [13, 1], [14, 1], [50, 1]]) {
    expectRate('poke-ball', { foe: { key: '147', level } }, species[147].captureRate, bonus);
  }
  expect(species[147].captureRate).toBe(45);
  // Pidgey (255) at Lv.3 cannot get away any more.
  expect(thrown('poke-ball', { foe: { key: '16', level: 3 } }).caught).toBe(true);
  expect(thrown('poke-ball', { foe: { key: '16', level: 14 } }).caught).toBe(false);
});

test('스피드 모드도 같은 보정으로 볼을 던질지 정한다', () => {
  // Beldum, capture rate 3: with 1 HP left one throw is hopeless at Lv.20 and worth a try at Lv.1.
  const choose = (level) => {
    const rs = { party: [createMon(sinnoh, '143', 30, { ability: 'none', moves: ['splash'] })], bag: { 'poke-ball': 5 }, badges: [], pokedexSeen: [], pokedexCaught: [], boxes: [Array(30).fill(null)] };
    const battle = createBattle(sinnoh, { kind: 'wild', regionState: rs, wildMon: Object.assign(createMon(sinnoh, '374', level, { ability: 'none' }), { hp: 1 }) });
    return chooseCatchAction(sinnoh, battle, rs)?.type ?? null;
  };
  expect([choose(1), choose(20)]).toEqual(['ball', null]);
});
