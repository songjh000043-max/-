/** Unova, Wave 2-C: who lives where, on both sides of the story and in all four seasons. Data against the engine that reads it; no page. */
import { test, expect } from '@playwright/test';
import { existsSync } from 'node:fs';
import { setSeason, SEASONS } from '../../public/v2/games/pokemon/engine/clock.mjs';
import { hollowNow, hollowsAt, searchHollow, takeHollow } from '../../public/v2/games/pokemon/engine/hollow.mjs';
import { createMon } from '../../public/v2/games/pokemon/engine/pokemon.mjs';
import { createEmptyRegionState } from '../../public/v2/games/pokemon/engine/state.mjs';
import { drawWild, spotOf, VIA_KO, wildSpots } from '../../public/v2/games/pokemon/engine/wild.mjs';
import { gameData, openGame, patchState, readState } from './games-kit.mjs';

const shared = Object.fromEntries(['pokedex', 'moves', 'abilities', 'items'].map((name) => [name, gameData(name)]));
const story = gameData('unova_story');
const db = { ...shared, region: gameData('regions').find((r) => r.id === 'unova'), rules: { ...gameData('rules'), ...gameData('unova_rules') }, story, world: gameData('unova_world') };
const { species, looks } = shared.pokedex;
const wild = story.stages.filter((s) => s.encounters);
const stage = (id) => story.stages.find((s) => s.id === id);
const asset = (path) => existsSync(new URL(`../../public/v2/games/pokemon/assets/${path}`, import.meta.url));
const SIDES = ['black2', 'white2'];
const WATER = ['surf', 'super'];
const BASS = ['550', '550-blue'];
const nameOf = (key) => species[key].nameKo;

/** The rows of a spot that count in one season on one side. */
const rowsAt = (id, spot, season, side = 'black2') => stage(id).encounters.pool
  .filter((e) => spotOf(e) === spot && (!e.season || e.season.includes(season)) && (!e.variant || e.variant === side));
const shareOf = (rows) => rows.reduce((sum, e) => sum + e.rate, 0);
/** `{ name: share }` of those met without anything stirring. */
const met = (id, spot, season, side) => Object.fromEntries(rowsAt(id, spot, season, side).filter((e) => !e.via).map((e) => [nameOf(e.key), e.rate]));

/** A save that gets everywhere on the water, on one side. */
const save = (variant, done = []) => Object.assign(createEmptyRegionState('unova'), {
  started: true, variant, party: [createMon(db, '495', 60)], completedStages: done,
  badges: db.rules.badges.map((b) => b.id), hms: db.rules.hms.map((h) => h.id), bag: { 'super-rod': 1 },
});
/** An even row of numbers in place of chance. */
const evenly = (n) => { let i = 0; return () => ((i++ * 0.61803398875) % 1) * (1 - 1 / n); };

test.afterEach(() => setSeason(null));

/* ------------------------------------------------------------------ the tables */

test('하나 야생 59곳 282자리: 두 갈래 네 계절 모두 자리마다 몫의 합이 100이고 종·레벨·자리 이름이 실제로 있다', () => {
  expect(wild).toHaveLength(59);
  const all = wild.flatMap((s) => s.encounters.pool.map((e) => ({ at: s.id, ...e })));
  // Counted in spring, as the original's tables are: what stirs in the light and in the dark grass is one table there, deep in a cave it is another.
  const tableOf = (e) => (e.via === 'rustle' && spotOf(e) !== 'land-deep' ? 'main' : spotOf(e));
  const spots = new Set(all.filter((e) => !e.season || e.season.includes('spring')).map((e) => `${e.at} ${tableOf(e)} ${e.via || ''}`));
  expect([all.length, new Set(all.map((e) => e.key)).size, spots.size]).toEqual([1702, 252, 282]);
  const bad = [];
  for (const { id, encounters } of wild) {
    const { pool, spots: named = [] } = encounters;
    for (const e of pool) {
      const at = `${id} ${spotOf(e)} ${e.key}`;
      if (!species[e.key]) bad.push(`${at}: 없는 종`);
      if (!(e.rate > 0)) bad.push(`${at}: 몫 ${e.rate}`);
      // The rods of the Nature Preserve pull up Magikarp and Gyarados of any level, as in the original.
      const any = id === 'un_nature_preserve' && e.spot === 'super' && e.minLv === 1 && e.maxLv === 100;
      if (!any && !(e.minLv >= 2 && e.maxLv >= e.minLv && e.maxLv <= 70)) bad.push(`${at}: 레벨 ${e.minLv}-${e.maxLv}`);
      if (e.variant && !SIDES.includes(e.variant)) bad.push(`${at}: 갈래 ${e.variant}`);
      if (e.season && !(e.season.length && e.season.every((s) => SEASONS.includes(s)))) bad.push(`${at}: 계절 ${e.season}`);
      if (e.via !== undefined && e.via !== (WATER.includes(spotOf(e)) ? 'ripple' : 'rustle')) bad.push(`${at}: ${e.via}`);
    }
    for (const spot of new Set(pool.map(spotOf))) {
      if (!['main', ...WATER].includes(spot) && !named.some((s) => s.id === spot && s.nameKo)) bad.push(`${id} ${spot}: 이름 없는 자리`);
      for (const season of SEASONS) for (const side of SIDES) {
        const rows = rowsAt(id, spot, season, side);
        if (rows.length && Math.abs(shareOf(rows) - 100) > 1e-6) bad.push(`${id} ${spot} ${season} ${side}: ${shareOf(rows)}`);
        const keys = rows.map((e) => `${e.key} ${e.via || ''}`);
        if (new Set(keys).size !== keys.length) bad.push(`${id} ${spot} ${season} ${side}: 두 번 적힘`);
        const stirs = shareOf(rows.filter((e) => e.via));
        // On the two bridges nothing but shadows is met.
        const share = ['un_driftveil_drawbridge', 'un_marvelous_bridge'].includes(id) ? 100 : 10;
        if (rows.length && stirs && Math.abs(stirs - share) > 1e-6) bad.push(`${id} ${spot} ${season} ${side}: 흔들리는 몫 ${stirs}`);
      }
    }
    for (const s of named) {
      if (!pool.some((e) => e.spot === s.id)) bad.push(`${id} ${s.id}: 빈 자리`);
      for (const path of [s.bg, s.enemyGround, s.playerGround]) if (path && !asset(path)) bad.push(`${id} ${s.id}: ${path}`);
    }
    for (const kind of ['radio', 'headbutt', 'radar']) if (kind in encounters) bad.push(`${id}: ${kind}`);
  }
  expect(bad).toEqual([]);
});

test('원작의 표 129장은 한 번씩만 쓰이고, 손님 전설의 방 여섯 장은 없다', () => {
  const src = wild.flatMap((s) => s.encounters.src);
  expect([src.length, new Set(src).size]).toEqual([129, 129]);
  expect(src.filter((x) => !/^b2w2:\w+$/.test(x) || /underground_ruins|rock_peak_chamber|iceberg_chamber|iron_chamber/.test(x))).toEqual([]);
});

test('길 사이에 끼어드는 수: 0·2·3뿐이고, 둘 이상과 겨루는 길에는 반드시 끼어들며, 마을에서는 야생이 이야기를 막지 않는다', () => {
  const wins = Object.groupBy(wild, (s) => s.encounters.targetWins);
  expect(Object.fromEntries(Object.entries(wins).map(([n, list]) => [n, list.length]))).toEqual({ 0: 14, 2: 31, 3: 14 });
  // A town has no road to walk: with a number here its story would wait for wild Pokémon that need surf, or are not there in winter.
  expect(wild.filter((s) => s.type === 'town' && s.encounters.targetWins).map((s) => s.id)).toEqual([]);
  const folk = (s) => s.trainers.length + (s.extraTrainers || []).length;
  expect(wild.filter((s) => folk(s) >= 2 && s.type !== 'town' && !(s.encounters.targetWins >= 2)).map((s) => s.id)).toEqual([]);
  expect(wild.filter((s) => folk(s) >= 10 && s.encounters.targetWins !== 3).map((s) => s.id)).toEqual([]);
});

test('손님 전설 11종, 다른 지방의 첫 포켓몬, 전설은 풀숲에도 물에도 없다', () => {
  const GUESTS = ['377', '378', '379', '380', '381', '480', '481', '482', '485', '486', '488'];
  const FIRST = [1, 152, 252, 387, 495].flatMap((n) => Array.from({ length: 9 }, (_, i) => String(n + i)));
  const keys = [...new Set(wild.flatMap((s) => s.encounters.pool.map((e) => e.key)))];
  expect(keys.filter((k) => GUESTS.includes(k) || FIRST.includes(k) || species[k].isLegendary || species[k].isMythical)).toEqual([]);
});

/* ------------------------------------------------------------------ the two sides */

test('배쓰나이 두 모습: 어느 자리에나 둘 다 있고 제 갈래의 줄무늬가 세 배쯤 많다(물결에서는 거꾸로)', () => {
  let seen = 0;
  for (const { id, encounters } of wild) {
    for (const spot of new Set(encounters.pool.filter((e) => BASS.includes(e.key)).map(spotOf))) {
      for (const via of [undefined, 'ripple']) for (const season of SEASONS) {
        const rate = (key, side) => shareOf(rowsAt(id, spot, season, side).filter((e) => e.key === key && e.via === via));
        const [red, blue] = BASS.map((key) => rate(key, 'black2'));
        if (!red && !blue) continue;
        seen += 1;
        // Whole per cents of the merged table: three to one, give or take the rounding. In a ripple the original swaps the two.
        const ratio = via ? blue / red : red / blue;
        expect(ratio, `${id} ${spot} ${via} ${season}`).toBeGreaterThan(2.7);
        expect(ratio, `${id} ${spot} ${via} ${season}`).toBeLessThan(4.1);
        expect(BASS.map((key) => rate(key, 'white2')), `${id} ${spot} ${via} ${season}`).toEqual([blue, red]);
      }
    }
  }
  expect(seen).toBeGreaterThan(100);
  for (const key of BASS) expect(asset(species[key].sprites.front), key).toBe(true);
});

test('갈래가 다른 줄: 한쪽에만 나오는 종은 없고, 몫만 다르다', () => {
  const bad = [];
  for (const { id, encounters } of wild) {
    for (const spot of new Set(encounters.pool.map(spotOf))) for (const season of SEASONS) {
      const keys = (side) => [...new Set(rowsAt(id, spot, season, side).map((e) => e.key))].sort().join();
      if (keys('black2') !== keys('white2')) bad.push(`${id} ${spot} ${season}`);
    }
  }
  expect(bad).toEqual([]);
});

/* ------------------------------------------------------------------ the four seasons */

const SEASONAL = {
  un_rt020: 1, un_rt006: 1, un_rt007: 1, un_dragonspiral_tower: 2, un_undella_bay: 1, un_twist_mountain: 4, un_tw_icirrus: 1, un_rt008: 1, un_icirrus_moor: 1,
};

test('계절 표 13장은 아홉 곳에만 있고, 그 밖의 곳은 네 계절이 같다', () => {
  expect(wild.filter((s) => s.encounters.pool.some((e) => e.season)).map((s) => s.id).sort()).toEqual(Object.keys(SEASONAL).sort());
  expect(Object.values(SEASONAL).reduce((a, b) => a + b)).toBe(13);
  for (const [id, n] of Object.entries(SEASONAL)) expect(stage(id).encounters.src.length, id).toBeGreaterThanOrEqual(n);
});

test('겨울에는 8번도로·설화시티·습지초원의 걷는 자리에 아무도 없고, 물가에는 있다', () => {
  for (const id of ['un_rt008', 'un_tw_icirrus', 'un_icirrus_moor']) {
    for (const side of SIDES) {
      expect(rowsAt(id, 'main', 'winter', side), id).toEqual([]);
      for (const season of ['spring', 'summer', 'autumn']) expect(Object.keys(met(id, 'main', season, side)), id).toEqual(expect.arrayContaining(['두까비', '메더', '삐딱구리']));
      const rs = save(side);
      setSeason('winter');
      expect(wildSpots(db, stage(id), rs).map((s) => s.id), id).toEqual(['surf', 'super']);
      // Nothing walks there, so the way in is the water, never an empty fight.
      expect(drawWild(db, stage(id), rs, { rng: evenly(7) })?.spot.kind ?? 'none', id).toMatch(/surf|none/);
      setSeason('spring');
      expect(wildSpots(db, stage(id), rs).map((s) => s.id), id).toEqual(['main', 'surf', 'super']);
      expect(drawWild(db, stage(id), rs, { rng: evenly(7) }).spot.kind, id).toBe('walk');
    }
  }
});

test('계절마다 달라지는 이들: 태엽산의 얼음, 용나선탑의 바닐리치, 부흐미라만의 대굴레오', () => {
  expect(['spring', 'summer', 'autumn', 'winter'].map((s) => met('un_twist_mountain', 'main', s).툰베어)).toEqual([9, 4.5, 9, 18]);
  expect(SEASONS.map((s) => met('un_twist_mountain', 'main', s).암트르)).toEqual(SEASONS.map((s) => (['summer', 'winter'].includes(s) ? 18 : 36)));
  expect(met('un_twist_mountain', 'main', 'winter').프리지오).toBe(13.5);
  for (const season of SEASONS) {
    const cold = season === 'winter';
    expect(['바닐리치', '툰베어', '유토브'].map((n) => n in met('un_dragonspiral_tower', 'main', season)), season).toEqual([cold, cold, !cold]);
    expect(['대굴레오', '타만타'].map((n) => n in met('un_undella_bay', 'surf', season)), season).toEqual([cold, !cold]);
  }
  const few = met('un_rt020', 'main', 'winter');
  expect([met('un_rt020', 'main', 'summer').해너츠, few.해너츠]).toEqual([23.4, 4.5]);
});

test('사철록·바라철록: 네 계절에 저마다의 모습으로, 늘 같은 몫으로 나온다', () => {
  const LOOK = { spring: '', summer: 'summer', autumn: 'autumn', winter: 'winter' };
  const rows = wild.flatMap((s) => s.encounters.pool.filter((e) => ['585', '586'].includes(e.key)).map((e) => ({ at: s.id, ...e })));
  expect([...new Set(rows.map((e) => e.at))].sort()).toEqual(['un_dragonspiral_tower', 'un_rt006', 'un_rt007']);
  expect(rows.filter((e) => e.season?.length !== 1 || e.looks?.length !== 1 || e.looks[0] !== LOOK[e.season[0]])).toEqual([]);
  for (const key of ['585', '586']) expect(Object.keys(looks[key]).sort()).toEqual(['autumn', 'summer', 'winter']);
  for (const season of SEASONS) {
    setSeason(season);
    const rng = evenly(997);
    const seen = new Set();
    for (let i = 0; i < 400; i += 1) {
      const { mon } = drawWild(db, stage('un_rt007'), save('black2'), { rng });
      if (mon.key === '585') seen.add(mon.look || '');
    }
    expect([...seen], season).toEqual([LOOK[season]]);
  }
});

/* ------------------------------------------------------------------ what stirs */

test('흔들리는 자리: 동굴의 먼지구름, 다리의 그림자, 조각, 나머지는 풀숲과 물결', () => {
  expect(Object.fromEntries(wild.filter((s) => s.encounters.rustle).map((s) => [s.id.slice(3), s.encounters.rustle]))).toEqual({
    driftveil_drawbridge: 'shadow', marvelous_bridge: 'shadow', reversal_mountain: 'shards', relic_passage: 'shards',
    chargestone_cave: 'dust', seaside_cave: 'dust', victory_road: 'dust', mistralton_cave: 'dust', guidance_chamber: 'dust', twist_mountain: 'dust', clay_tunnel: 'dust', wellspring_cave: 'dust',
  });
  for (const s of wild) if (s.encounters.rustle) expect(s.encounters.pool.some((e) => e.via === 'rustle'), s.id).toBe(true);
  const draw = (id, spotId, n = 600) => {
    const rng = evenly(1009);
    const rs = save('white2', story.stages.map((s) => s.id));
    return Array.from({ length: n }, () => drawWild(db, stage(id), rs, { spotId, rng, items: true }));
  };
  const cave = draw('un_wellspring_cave', 'main').filter((x) => x.via);
  expect([...new Set(cave.map((x) => x.via))]).toEqual(['dust']);
  expect(cave.some((x) => x.item) && cave.some((x) => x.mon)).toBe(true);
  for (const x of cave) if (x.item) expect(shared.items[x.item], x.item).toBeTruthy();
  const sea = draw('un_undella_bay', 'surf').filter((x) => x.via);
  expect([...new Set(sea.map((x) => VIA_KO[x.via]))]).toEqual(['물결이 일어요!']);
});

/* ------------------------------------------------------------------ hidden hollows, and the fourteen of N */

const FOUR = ['fire-stone', 'water-stone', 'thunder-stone', 'leaf-stone'];
const SKY = ['moon-stone', 'sun-stone', 'shiny-stone', 'dusk-stone'];
/** `[place, lowest, highest, 1 %, 4 %, 15 %, females, stones]`; `a/b`: a on the black side, b on the white one. */
const HOLLOWS = [
  ['floccesy_ranch', 10, 14, '206', '507', '183', [30, 30, 30]],
  ['rt005', 20, 24, '572', '510', '590', [60, 30, 30]],
  ['lostlorn_forest', 20, 24, '127 214', '542', '415', [30, 30, 5]],
  ['rt006', 25, 29, '206', '527', '590', [30, 30, 30]],
  ['rt006', 25, 29, '299', '527', '590', [30, 30, 30], SKY],
  ['rt007', 30, 34, '613', '505', '335 336', [30, 30, 30]],
  ['rt013', 35, 39, '451', '114', '590', [30, 30, 30]],
  ['rt013', 35, 39, '363', '425', '590', [30, 30, 30], SKY],
  ['rt009', 35, 39, '626', '89 569', '510', [30, 30, 30]],
  ['giant_chasm', 45, 49, '132', '375 215', '35', [0, 0, 60]],
  ['rt022', 40, 44, '619', '279', '591', [30, 30, 30]],
  ['rt023', 50, 54, '207', '55 359', '335 336', [30, 30, 30]],
  ['abundant_shrine', 35, 39, '37', '436', '591', [10, 30, 30]],
  ['abundant_shrine', 35, 39, '333', '55', '591', [30, 30, 30], SKY],
  ['pinwheel_forest', 55, 59, '198', '15/12', '591 286', [30, 30, 30]],
  ['pinwheel_forest', 55, 59, '61', '371 308/371 297', '297/308', [10, 30, 30]],
  ['rt003', 55, 59, '523', '310', '417', [30, 30, 60]],
  ['rt003', 55, 59, '271', '48', '400', [30, 30, 30], ['dawn-stone']],
  ['rt002', 55, 59, '210', '32 29', '505', [30, 0, 30]],
  ['rt018', 55, 59, '149', '441', '99 222', [10, 30, 30]],
];
const HIDDEN = {
  206: '주눅', 507: '배짱', 183: '초식', 572: '스킬링크', 510: '짓궂은마음', 590: '재생력', 127: '자기과신', 214: '자기과신', 542: '방진', 415: '의욕', 527: '단순', 299: '모래의힘',
  613: '주눅', 505: '애널라이즈', 335: '독폭주', 336: '틈새포착', 451: '날카로운눈', 114: '재생력', 363: '둔감', 425: '열폭주', 626: '방음', 89: '독수', 569: '유폭', 132: '괴짜',
  375: '라이트메탈', 215: '나쁜손버릇', 35: '프렌드가드', 619: '이판사판', 279: '젖은접시', 591: '재생력', 207: '면역', 55: '쓱쓱', 359: '정의의마음', 37: '가뭄', 436: '헤비메탈',
  333: '날씨부정', 198: '짓궂은마음', 15: '스나이퍼', 286: '테크니션', 12: '색안경', 61: '쓱쓱', 371: '우격다짐', 308: '텔레파시', 297: '우격다짐', 523: '초식', 310: '마이너스',
  417: '축전', 271: '마이페이스', 48: '도주', 400: '변덕쟁이', 210: '주눅', 32: '의욕', 29: '의욕', 149: '멀티스케일', 441: '부풀린가슴', 99: '우격다짐', 222: '재생력',
};
const lotOf = (cell) => {
  const [black, white] = cell.split('/').map((half) => half.split(' '));
  if (!white) return black;
  return [...black.map((key) => (white.includes(key) ? key : { key, variant: 'black2' })), ...white.filter((key) => !black.includes(key)).map((key) => ({ key, variant: 'white2' }))];
};
const places = HOLLOWS.map(([at, minLv, maxLv, one, four, many, female, stones = FOUR], i) => ({
  id: `hollow_${String(i + 1).padStart(2, '0')}`, placeId: `un_${at}`, minLv, maxLv, pokemon: [one, four, many].map(lotOf), female, stones,
}));

test('은혈 20곳: 열다섯 길과 숲에 있고, 종마다 9세대의 숨겨진 특성이 명세와 같다', () => {
  expect([places.length, new Set(places.map((p) => p.placeId)).size]).toEqual([20, 15]);
  expect(places.filter((p) => !stage(p.placeId)).map((p) => p.placeId)).toEqual([]);
  const keys = [...new Set(places.flatMap((p) => p.pokemon.flat().map((e) => e.key ?? e)))].sort((a, b) => a - b);
  expect(keys).toEqual(Object.keys(HIDDEN));
  expect(Object.fromEntries(keys.map((k) => [k, shared.abilities[species[k].hiddenAbility]?.nameKo]))).toEqual(HIDDEN);
  expect(places.flatMap((p) => p.stones).filter((slug) => !shared.items[slug])).toEqual([]);
  // Once Wave 3 brings the table itself, it is this one.
  const given = db.region.features?.includes('hiddenHollows') && existsSync(new URL('../../public/v2/games/pokemon/data/unova_facilities.json', import.meta.url)) ? gameData('unova_facilities').hiddenHollows : null;
  if (given) expect(given.places).toEqual(places);
});

test('은혈 20곳: 그 표로 찾으면 레벨과 숨겨진 특성이 그대로 나오고, 반대쪽 갈래의 종도 만난다', () => {
  const full = { ...db, facilities: { hiddenHollows: { afterStage: 'un04_bianca_fly', places } } };
  expect(stage('un04_bianca_fly')).toBeTruthy();
  const done = story.stages.map((s) => s.id);
  const found = new Map(places.map((p) => [p.id, new Set()]));
  for (const p of places) {
    expect(hollowsAt(full, p.placeId).map((x) => x.id), p.id).toContain(p.id);
    for (const side of SIDES) for (let seed = 1; seed <= 300; seed += 1) {
      const rs = save(side, done);
      expect(searchHollow(full, rs, p.id, seed * 7919).ok).toBe(true);
      const now = hollowNow(full, rs, p.id).found;
      if (now.kind !== 'mon') continue;
      const { mon } = takeHollow(full, rs, p.id);
      found.get(p.id).add(mon.key);
      if (!(mon.level >= p.minLv && mon.level <= p.maxLv && mon.ability === species[mon.key].hiddenAbility)) throw new Error(`${p.id} ${mon.key} Lv.${mon.level} ${mon.ability}`);
    }
  }
  const all = (p) => new Set(p.pokemon.flat().map((e) => e.key ?? e));
  expect(places.filter((p) => [...found.get(p.id)].some((k) => !all(p).has(k))).map((p) => p.id)).toEqual([]);
  expect([...found.get('hollow_15')]).toEqual(expect.arrayContaining(['15', '12']));
});

test('N의 포켓몬 14마리: 여섯 곳의 야생이 있는 곳에서, 종이 지닐 수 있는 특성으로', () => {
  const FRIENDS = [
    ['rt002', 7, '509', '곡예'], ['pinwheel_forest', 13, '519', '대운'], ['pinwheel_forest', 13, '535', '촉촉바디'], ['pinwheel_forest', 13, '532', '근성'],
    ['desert_resort', 22, '551', '자기과신'], ['desert_resort', 22, '554', '의욕'], ['desert_resort', 22, '561', '매직가드'], ['desert_resort', 22, '559', '탈피'],
    ['chargestone_cave', 28, '525', '옹골참'], ['chargestone_cave', 28, '597', '철가시'], ['chargestone_cave', 28, '595', '긴장감'], ['chargestone_cave', 28, '599', '플러스'],
    ['wellspring_cave', 55, '527', '천진'], ['desert_resort', 35, '555', '달마모드'],
  ];
  expect([FRIENDS.length, new Set(FRIENDS.map((f) => f[2])).size]).toEqual([14, 14]);
  const bad = [];
  for (const [at, level, key, abilityKo] of FRIENDS) {
    const place = stage(`un_${at}`);
    if (!place?.encounters?.pool.some((e) => spotOf(e) === 'main')) bad.push(`${at}: 걷는 자리가 없음`);
    const slug = [...species[key].abilities, species[key].hiddenAbility].find((a) => shared.abilities[a]?.nameKo === abilityKo);
    if (!slug) bad.push(`${nameOf(key)}: ${abilityKo}`);
    else if (createMon(db, key, level, { ability: slug, gender: 'm' }).ability !== slug) bad.push(`${nameOf(key)}: 만들 수 없음`);
  }
  expect(bad).toEqual([]);
});

/* ------------------------------------------------------------------ what the player reads */

test('서식지와 자리의 이름에 버전 이름·시각·요일이 없다', () => {
  const words = wild.flatMap((s) => [s.nameKo, s.locationKo, s.encounters.landKo, ...(s.encounters.spots || []).map((x) => x.nameKo)]).filter(Boolean);
  expect(words.filter((w) => /블랙|화이트|버전|[월화수목금토일]요일|오전|오후|시간/.test(w) && !/블랙시티|화이트포레스트/.test(w))).toEqual([]);
  expect(wild.flatMap((s) => s.encounters.pool).filter((e) => Array.isArray(e.rate) || e.daily || e.guest || e.championOnly)).toEqual([]);
});

/* ------------------------------------------------------------------ on the page */
test('화면: 겨울의 8번도로와 습지초원 — 풀숲에 아무도 없어도 모험하기가 길의 트레이너로 이어지고, 다 지난 뒤에는 까닭을 말한다', async ({ page }) => {
  const open = JSON.stringify(gameData('regions').map((r) => (r.id === 'unova' ? { ...r, playable: true } : r)));
  await page.route(/\/data\/regions\.json$/, (r) => r.fulfill({ contentType: 'application/json', body: open }));
  await openGame(page, { key: 'dc-game:pokemon:unova-winter' });
  for (const id of ['un_rt008', 'un_icirrus_moor']) {
    const stand = (over) => patchState(page, async (whole, [id, over]) => {
      const { createMon } = await import('/v2/games/pokemon/engine/pokemon.mjs');
      const { createEmptyRegionState } = await import('/v2/games/pokemon/engine/state.mjs');
      const stages = (await (await fetch('/v2/games/pokemon/data/unova_story.json')).json()).stages;
      const rs = createEmptyRegionState('unova');
      whole.currentRegion = 'unova';
      whole.regions.unova = Object.assign(rs, {
        started: true, variant: 'black2', starterKey: '495', starterSlug: 'snivy', stageId: id, completedStages: stages.slice(0, stages.findIndex((s) => s.id === id)).map((s) => s.id),
        stageProgress: { dialogueIdx: 999, trainerIdx: 0, wildSteps: 0, wildNeed: 2 }, party: [createMon(window.__pkDebug.getDb(), '497', 70, { shiny: false })],
      }, over);
      rs.unova.seasonOverride = 'winter';
    }, [id, over]);
    await stand({});
    const wild = page.locator('[data-pk-action="wild"]').first();
    await wild.click();
    await expect.poll(async () => (await readState(page)).regions.unova.activeBattle?.kind, id).toBe('trainer');
    const { trainers } = stage(id);
    await stand({ championCleared: true, completedStages: story.stages.map((s) => s.id), stageProgress: { dialogueIdx: 999, afterDialogueIdx: 999, trainerIdx: trainers.length }, trainersBeaten: trainers.map((t) => t.id) });
    await wild.click();
    await expect(page.getByText(stage(id).encounters.emptyKo).first(), id).toBeVisible();
  }
});
