/** Hoenn, Wave 1: regional Pokédex, new species, forms of one battle, moves, abilities, items, rules, the entry of `regions.json` and the files that let `loadRegion` run. Data and engine only; the pictures are `hoenn-sprites`. */
import { test, expect } from '@playwright/test';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dexSeen } from '../../public/v2/games/pokemon/engine/charms.mjs';
import { itemSources } from '../../public/v2/games/pokemon/engine/item_sources.mjs';
import { machineCatalog } from '../../public/v2/games/pokemon/engine/machines.mjs';
import { arceusLock, createMon } from '../../public/v2/games/pokemon/engine/pokemon.mjs';
import { assetOf, canEnterRegion, dexGoalOf, dexOrderOf, itemEffectKo, otherHomeKo, ownOf, regionRule, registerRegions, textOf } from '../../public/v2/games/pokemon/engine/region.mjs';
import { createEmptyRegionState, normalizeRegionState } from '../../public/v2/games/pokemon/engine/state.mjs';
import { brokenImages, closedRegions, gameData, openGame, openRegions, othersOf, readCensus, readState } from './games-kit.mjs';

const GAME = new URL('../../public/v2/games/pokemon/', import.meta.url);
const span = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => String(a + i));
const table = (text) => text.split('|').map((r) => r.trim().split(' '));
const shared = Object.fromEntries(['pokedex', 'moves', 'abilities', 'items', 'rules', 'regions'].map((name) => [name, gameData(name)]));
const { abilities, items, moves, pokedex, regions } = shared;
const { megaForms, species } = pokedex;
const region = (id) => regions.find((r) => r.id === id);
registerRegions(regions);
const open = (id) => ({
  ...shared, region: region(id), story: gameData(`${id}_story`), world: gameData(`${id}_world`), rules: { ...shared.rules, ...gameData(`${id}_rules`) }, rematches: gameData(`${id}_rematches`),
  ...Object.fromEntries((region(id).files || []).map((kind) => [kind, gameData(`${id}_${kind}`)])),
});
const [sinnoh, johto, kanto, hoenn] = ['sinnoh', 'johto', 'kanto', 'hoenn'].map(open);
const own = gameData('hoenn_rules');
const HOME = '호연지방';
const NEW = [...span(252, 260), ...span(366, 368), ...span(380, 386)];

/* ------------------------------------------------------------------ Pokédex */

test('호연도감 211칸: ORAS의 순서, 완성은 지라치와 테오키스를 뺀 209종', () => {
  const order = dexOrderOf(hoenn);
  expect([order.length, new Set(order).size]).toEqual([211, 211]);
  expect(order.filter((key) => !species[key])).toEqual([]);
  const no = (n) => order[n - 1];
  expect([1, 4, 7, 32, 40, 101, 185, 187, 202, 205, 209, 210, 211].map(no)).toEqual(['252', '255', '258', '475', '63', '317', '366', '368', '377', '380', '384', '385', '386']);
  expect(dexGoalOf(hoenn)).toEqual(order.slice(0, 209));
  expect(dexSeen(hoenn, { pokedexSeen: order.slice(0, 209) }, 'region')).toEqual({ seen: 209, total: 209, full: true });
});

test('전국 분모는 그대로: 신오 434·성도 460·관동 447, 호연 457, 시작의 방 225', () => {
  const total = (db) => dexSeen(db, {}, 'national').total;
  expect([sinnoh, johto, kanto, hoenn].map(total)).toEqual([434, 460, 447, 457]);
  expect([sinnoh, johto, kanto].map((db) => dexOrderOf(db).length)).toEqual([210, 256, 151]);
  expect(arceusLock(sinnoh, { pokedexCaught: NEW })).toContain('(0/225종)');
  expect(NEW.filter((k) => !pokedex.arceusExempt.includes(k))).toEqual([]);
});

test('고향: 새 종 19는 호연의 종이고, 있던 35줄은 그대로다. 톱치 계열은 호연에서도 제 고향이다', () => {
  const home = pokedex.otherRegionKo;
  expect(Object.keys(home)).toHaveLength(readCensus().otherRegionKoTotal);
  expect(Object.keys(home).filter((k) => home[k] === HOME)).toEqual([...span(252, 260), '366', '367', '368', ...span(377, 386)]);
  // The 35 lines that were there before Hoenn.
  const before = Object.fromEntries([...span(1, 9), ...span(152, 160), '243', '244', '245', '249', '250', '251', '328', '329', '330'].map((k) => [k, '성도지방'])
    .concat(['144', '145', '146', '150', '151'].map((k) => [k, '관동지방']), ['377', '378', '379'].map((k) => [k, HOME])));
  expect(Object.keys(before)).toHaveLength(35);
  expect(home).toMatchObject(before);
  for (const key of [...NEW, '328', '329', '330', '377']) expect(otherHomeKo(hoenn, key), key).toBe('');
  for (const key of NEW) expect([sinnoh, johto, kanto].map((db) => otherHomeKo(db, key)), key).toEqual([HOME, HOME, HOME]);
  expect(['1', '144', '250'].map((key) => otherHomeKo(hoenn, key))).toEqual(['성도지방', '관동지방', '성도지방']);
});

/* ------------------------------------------------------------------ species */

const SPECIES = `252 나무지기 treecko grass 40/45/35/65/55/70|253 나무돌이 grovyle grass 50/65/45/85/65/95|254 나무킹 sceptile grass 70/85/65/105/85/120|255 아차모 torchic fire 45/60/40/70/50/45
  |256 영치코 combusken fire·fighting 60/85/60/85/60/55|257 번치코 blaziken fire·fighting 80/120/70/110/70/80|258 물짱이 mudkip water 50/70/50/50/50/40|259 늪짱이 marshtomp water·ground 70/85/70/60/70/50
  |260 대짱이 swampert water·ground 100/110/90/85/90/60|366 진주몽 clamperl water 35/64/85/74/55/32|367 헌테일 huntail water 55/104/105/94/75/52|368 분홍장이 gorebyss water 55/84/105/114/75/52
  |380 라티아스 latias dragon·psychic 80/80/90/110/130/110|381 라티오스 latios dragon·psychic 80/90/80/130/110/110|382 가이오가 kyogre water 100/100/90/150/140/90|383 그란돈 groudon ground 100/150/140/100/90/90
  |384 레쿠쟈 rayquaza dragon·flying 105/150/90/150/90/95|385 지라치 jirachi steel·psychic 100/100/100/100/100/100|386 테오키스 deoxys psychic 50/150/50/150/50/150`;

test('새 종 19: 이름·타입·종족값이 맞고, 다른 종과 같은 칸을 모두 채운다', () => {
  expect(Object.keys(species)).toHaveLength(readCensus().species);
  expect(table(SPECIES).map(([key]) => key)).toEqual(NEW);
  const optional = new Set(['heldItems', 'ptTutor', 'eggMoves']);
  const fields = Object.keys(species['1']).filter((f) => !optional.has(f));
  for (const [key, nameKo, slug, types, stats] of table(SPECIES)) {
    const sp = species[key];
    expect(sp, key).toMatchObject({ key, dexId: Number(key), nameKo, slug, sinnohNo: null, formKo: null, types: types.split('·') });
    expect(Object.values(sp.baseStats).join('/'), key).toBe(stats);
    expect(Object.keys(sp).filter((f) => !optional.has(f)), key).toEqual(fields);
    for (const ability of [...sp.abilities, sp.hiddenAbility].filter(Boolean)) expect(abilities[ability]?.nameKo, `${key} ${ability}`).toBeTruthy();
    const learnt = [...sp.levelUpMoves.map(([, slug]) => slug), ...sp.tmMoves, ...(sp.ptTutor || []), ...(sp.eggMoves || [])];
    expect(learnt.filter((slug) => !moves[slug]), key).toEqual([]);
    expect(sp.levelUpMoves.some(([lv]) => lv === 1), key).toBe(true);
    for (const item of Object.values(sp.heldItems || {})) expect(items[item], `${key} ${item}`).toBeTruthy();
    expect(shared.rules.expTables[sp.growthRate], key).toBeTruthy();
    expect(sp.flavorKo.length > 15 && sp.flavorKo.length <= 56 && !sp.flavorKo.includes('\n'), key).toBe(true);
    expect(createMon(hoenn, key, 50).moves.length, key).toBeGreaterThan(0);
  }
  expect(['380', '381', '382', '383', '384'].map((k) => species[k].isLegendary)).toEqual([true, true, true, true, true]);
  expect(NEW.filter((k) => species[k].isMythical)).toEqual(['385', '386']);
});

test('진화와 전용 기술: 스타팅은 16·36, 진주몽은 지닌 도구로 갈리고, 화룡점정은 레벨로 배우지 않는다', () => {
  const steps = (key) => species[key].evolutions.map((e) => [e.toKey, e.trigger, e.minLevel ?? e.item, ...(e.heldItem ? [e.heldItem] : [])].join(' '));
  expect(['252', '253', '254', '255', '256', '258', '259'].map(steps)).toEqual([
    ['253 level-up 16'], ['254 level-up 36'], [], ['256 level-up 16'], ['257 level-up 36'], ['259 level-up 16'], ['260 level-up 36']]);
  expect(steps('366')).toEqual(['367 use-item linking-cord deep-sea-tooth', '368 use-item linking-cord deep-sea-scale']);
  const at = (key, slug) => species[key].levelUpMoves.filter(([, s]) => s === slug).map(([lv]) => lv);
  expect([at('382', 'origin-pulse'), at('383', 'precipice-blades'), at('384', 'dragon-ascent')]).toEqual([[45], [45], []]);
  // Kept for later: nobody learns these.
  const reserved = ['hyperspace-hole', 'hyperspace-fury', 'thousand-arrows', 'diamond-storm', 'steam-eruption'];
  const all = Object.values(species).flatMap((sp) => [...sp.levelUpMoves.map(([, s]) => s), ...sp.tmMoves, ...(sp.ptTutor || []), ...(sp.eggMoves || [])]);
  expect(reserved.filter((slug) => all.includes(slug))).toEqual([]);
  expect(all).not.toContain('dragon-ascent');
  // No machine is sold that was not sold before.
  expect([...machineCatalog(sinnoh)]).toHaveLength(297);
});

/* ------------------------------------------------------------------ forms of one battle */

const FORMS = `3-mega venusaurite|6-mega-x charizardite-x|6-mega-y charizardite-y|9-mega blastoisinite|15-mega beedrillite|18-mega pidgeotite|65-mega alakazite|80-mega slowbronite|94-mega gengarite|115-mega kangaskhanite
  |127-mega pinsirite|130-mega gyaradosite|142-mega aerodactylite|150-mega-x mewtwonite-x|150-mega-y mewtwonite-y|181-mega ampharosite|208-mega steelixite|212-mega scizorite|214-mega heracronite|229-mega houndoominite
  |248-mega tyranitarite|254-mega sceptilite|257-mega blazikenite|260-mega swampertite|282-mega gardevoirite|302-mega sablenite|303-mega mawilite|306-mega aggronite|308-mega medichamite|310-mega manectite
  |319-mega sharpedonite|323-mega cameruptite|334-mega altarianite|354-mega banettite|359-mega absolite|362-mega glalitite|373-mega salamencite|376-mega metagrossite|380-mega latiasite|381-mega latiosite
  |382-primal blue-orb|383-primal red-orb|384-mega dragon-ascent|428-mega lopunnite|445-mega garchompite|448-mega lucarionite|460-mega abomasite|475-mega galladite|531-mega audinite|719-mega diancite`;

test('메가·원시 폼: 도구·기술과 1:1이고, HP는 원종과 같고, 그림 이름은 밑줄로 잇는다', () => {
  const plan = table(FORMS);
  expect(Object.keys(megaForms)).toEqual(plan.map(([key]) => key));
  expect(Object.values(megaForms).filter((f) => !f.pending && species[f.base])).toHaveLength(readCensus().megaFormsActive);
  for (const [key, by] of plan) {
    const form = megaForms[key];
    expect(form.base, key).toBe(key.split('-')[0]);
    expect(form.item || form.orb || form.move, key).toBe(by);
    expect(['item', 'orb', 'move'].filter((k) => k in form), key).toEqual([key === '384-mega' ? 'move' : key.endsWith('-primal') ? 'orb' : 'item']);
    expect((form.move ? moves : items)[by], by).toBeTruthy();
    expect(abilities[form.ability]?.nameKo, key).toBeTruthy();
    expect(form.types.every((t) => shared.rules.typesKo[t]), key).toBe(true);
    expect(form.nameKo, key).toMatch(key.endsWith('-primal') ? /^원시/ : /^메가/);
    expect(form.heightM > 0 && form.weightKg > 0, key).toBe(true);
    const file = key.replaceAll('-', '_');
    expect(form.sprites, key).toEqual({ front: `pokemon/front/${file}.png`, back: `pokemon/back/${file}.png` });
    if (species[form.base]) {
      expect(form.baseStats.hp, key).toBe(species[form.base].baseStats.hp);
      const sum = (s) => Object.values(s).reduce((a, b) => a + b, 0);
      expect(sum(form.baseStats) - sum(species[form.base].baseStats), key).toBe(100);
    }
  }
  // A form is no species of its own, or every national Pokédex would grow.
  expect(Object.keys(megaForms).filter((key) => species[key])).toEqual([]);
  // Numbers of the ninth generation.
  expect(megaForms['65-mega'].baseStats).toEqual({ hp: 55, atk: 50, def: 65, spa: 175, spd: 105, spe: 150 });
  expect([megaForms['382-primal'], megaForms['383-primal'], megaForms['384-mega']].map((f) => f.ability)).toEqual(['primordial-sea', 'desolate-land', 'delta-stream']);
});

/* ------------------------------------------------------------------ moves, abilities, items */

test('새 기술 8과 새 특성 12: 다른 것과 같은 칸을 채우고, 이름이 겹치지 않는다', () => {
  expect([Object.keys(moves).length, Object.keys(abilities).length]).toEqual([readCensus().moves, readCensus().abilities]);
  const MOVES = table('dragon-ascent 화룡점정 flying 120 100 5|precipice-blades 단애의칼 ground 120 85 10|origin-pulse 근원의파동 water 110 85 10|hyperspace-hole 다른차원홀 psychic 80 - 5|hyperspace-fury 다른차원러시 dark 100 - 5|thousand-arrows 사우전드애로 ground 90 100 10|diamond-storm 다이아스톰 rock 100 95 5|steam-eruption 스팀버스트 water 110 95 5');
  for (const [slug, nameKo, type, power, accuracy, pp] of MOVES) {
    expect(Object.keys(moves[slug]), slug).toEqual(Object.keys(moves.tackle));
    expect(moves[slug], slug).toMatchObject({ slug, nameKo, type, power: Number(power), accuracy: accuracy === '-' ? null : Number(accuracy), pp: Number(pp) });
    expect(moves[slug].descKo, slug).toMatch(/다\.$/);
  }
  expect(moves['dragon-ascent'].selfBoosts).toEqual({ def: -1, spd: -1 });
  const ABILITIES = table('desolate-land 끝의대지|primordial-sea 시작의바다|delta-stream 델타스트림|tough-claws 단단한발톱|mega-launcher 메가런처|parental-bond 부자유친|pixilate 페어리스킨|aerilate 스카이스킨|refrigerate 프리즈스킨|aura-break 오라브레이크|strong-jaw 옹골찬턱|air-lock 에어록');
  for (const [slug, nameKo] of ABILITIES) {
    expect(Object.keys(abilities[slug]), slug).toEqual(Object.keys(abilities.overgrow));
    expect(abilities[slug], slug).toMatchObject({ slug, nameKo });
    expect(abilities[slug].descKo, slug).toMatch(/다\.$/);
  }
  for (const all of [moves, abilities]) {
    const names = Object.values(all).map((x) => x.nameKo);
    expect(names.filter((n, i) => names.indexOf(n) !== i)).toEqual([]);
  }
});

const OTHERS = `red-orb 주홍구슬|blue-orb 쪽빛구슬|devon-parts 데봉화물|letter 성호에게줄편지|mach-bike 마하자전거|acro-bike 더트자전거|soot-sack 재주머니|go-goggles 고고고글|mega-bracelet 메가뱅글|devon-scope 데봉스코프|devon-scuba-gear 데봉봄베
  |magma-suit 마그마슈트|aqua-suit 아쿠아슈트|eon-flute 무한의피리|storage-key 창고열쇠|intriguing-stone 대단할듯한돌|pair-of-tickets 페어티켓|meteorite-shard 운석조각|eon-ticket 무한티켓|wailmer-pail 고래왕자물뿌리개|safety-goggles 방진고글
  |eviolite 진화의휘석|float-stone 가벼운돌|roseli-berry 로셀열매|blue-flute 파랑비드로|red-flute 빨강비드로|shoal-salt 여울소금|shoal-shell 여울조개껍질|poke-toy 포켓풀|big-nugget 큰금구슬|pearl-string 경단진주|balm-mushroom 향기버섯
  |comet-shard 혜성조각|casteliacone 구름아이스|lumiose-galette 미르갈레트|shalour-sable 사라사블레`;

test('호연 도구 83: 메가스톤 47과 나머지 36, 번호가 이어지고 겹치지 않는다', () => {
  expect(Object.keys(items)).toHaveLength(readCensus().items);
  const mine = Object.values(items).filter((i) => i.regionKo === HOME);
  expect(mine.map((i) => i.id)).toEqual(Array.from({ length: 83 }, (_, i) => 90040 + i));
  const ids = Object.values(items).map((i) => i.id).filter((id) => id != null);
  expect(mine.filter((i) => ids.filter((id) => id === i.id).length !== 1)).toEqual([]);
  const stones = Object.values(megaForms).filter((f) => f.item);
  expect(mine.slice(0, 47).map((i) => i.slug).sort()).toEqual(stones.map((f) => f.item).sort());
  for (const { item, nameKo } of stones) {
    expect(items[item], item).toMatchObject({ slug: item, pocket: 'held', category: '특정 포켓몬 전용 도구', buyPrice: 0, sellPrice: 0 });
    expect(items[item].nameKo, nameKo).toMatch(/나이트[XY]?$/);
  }
  expect(mine.slice(47).map((i) => [i.slug, i.nameKo])).toEqual(table(OTHERS));
  const fields = ['slug', 'id', 'nameKo', 'nameEn', 'pocket', 'category', 'buyPrice', 'sellPrice', 'effectKo', 'numbers', 'icon'];
  for (const i of mine) {
    expect(Object.keys(i).slice(0, fields.length), i.slug).toEqual(fields);
    expect(i.icon, i.slug).toBe(`items/${i.slug}.png`);
    expect(i.effectKo, i.slug).toMatch(/[.]$/);
    expect(i.effectKo.length, i.slug).toBeGreaterThan(10);
  }
  // One stone is only for a Pokémon that is not here: later counts leave it out.
  expect(Object.values(items).filter((i) => i.distributionOnly).map((i) => i.slug)).toEqual(['diancite']);
  const names = Object.values(items).map((i) => i.nameKo);
  expect(mine.filter((i) => names.filter((n) => n === i.nameKo).length > 1).map((i) => i.nameKo)).toEqual([]);
});

test('획득처와 글: 다른 지방에는 호연의 도구라 알리고, 다시 쓰는 도구 셋은 호연의 글이 있다', () => {
  for (const slug of ['venusaurite', 'mach-bike', 'eviolite']) for (const db of [sinnoh, johto, kanto]) expect(itemSources(db, slug), slug).toEqual(['호연지방에서 얻을 수 있어요']);
  for (const slug of ['ss-ticket', 'meteorite', 'basement-key']) {
    const text = itemEffectKo(hoenn, items[slug]);
    expect(text, slug).toBe(items[slug].effectKoBy.hoenn);
    expect(`${text} ${items[slug].effectKo}`, slug).not.toMatch(/신오|성도|관동|갈색|달맞이|2섬|금빛/);
  }
  // Word for word what they said before.
  expect([itemEffectKo(kanto, items['ss-ticket']), itemEffectKo(kanto, items.meteorite), itemEffectKo(johto, items['basement-key'])]).toEqual([
    '갈색시티 항구의 상트앙느호에 타기 위한 승선권.', '달맞이산 부근에서 찾은 운석. 2섬의 마요 아빠에게 전한다.', '금빛지하통로 안쪽에 있는 문을 여는 열쇠.']);
});

/* ------------------------------------------------------------------ rules of the region */

test('호연 규칙: 배지 8, 비전머신 7, 공중날기 18, 관동과 같은 공용 판매대', () => {
  expect(Object.keys(own)).toEqual(['badges', 'hms', 'martCommon', 'flyLocations']);
  expect(own.badges.map((b) => [b.index, b.id, b.nameKo, b.leaderNameKo, b.cityKo, b.type].join(' '))).toEqual([
    '1 stone 스톤배지 원규 금탄도시 rock', '2 knuckle 너클배지 철구 무로마을 fighting', '3 dynamo 다이나모배지 암페어 보라시티 electric', '4 heat 히트배지 민지 용암마을 fire',
    '5 balance 밸런스배지 종길 등화도시 normal', '6 feather 깃털배지 은송 검방울시티 flying', '7 mind 마인드배지 풍&란 이끼시티 psychic', '8 rain 레인배지 윤진 루네시티 water']);
  expect(own.badges.map((b) => b.icon)).toEqual(own.badges.map((b) => `ui/hoenn/badge_${b.index}.png`));
  expect(own.hms.map((h) => [h.code, h.id, h.needBadge, h.unlockStageId].join(' '))).toEqual([
    'HM01 cut 1 hn_tw_rustboro', 'HM06 rock-smash 3 hn03_wally_mauville', 'HM04 strength 4 hn04_rival_strength', 'HM03 surf 5 hn05_surf_gift',
    'HM02 fly 6 hn05_rival_rt119', 'HM07 dive 7 hn07_steven_dive', 'HM05 waterfall 8 hn_gym_sootopolis']);
  for (const h of own.hms) {
    expect(h.nameKo, h.id).toBe(moves[h.id].nameKo);
    expect(h.fieldEffectKo && h.fromKo, h.id).toBeTruthy();
  }
  expect(own.flyLocations.map((f) => f.id)).toEqual(['LITTLEROOT_TOWN', 'OLDALE_TOWN', 'PETALBURG_CITY', 'RUSTBORO_CITY', 'DEWFORD_TOWN', 'SLATEPORT_CITY', 'MAUVILLE_CITY', 'VERDANTURF_TOWN', 'FALLARBOR_TOWN',
    'LAVARIDGE_TOWN', 'FORTREE_CITY', 'LILYCOVE_CITY', 'MOSSDEEP_CITY', 'SOOTOPOLIS_CITY', 'PACIFIDLOG_TOWN', 'EVER_GRANDE_CITY', 'POKEMON_LEAGUE', 'BATTLE_RESORT']);
  for (const f of own.flyLocations) expect(f.nameKo && f.x > 0 && f.x < 240 && f.y > 0 && f.y < 160, f.id).toBe(true);
  expect(own.martCommon).toEqual(gameData('kanto_rules').martCommon);
  // Who shows a hidden move when the party cannot: it can learn it.
  const { fallbackFlyKey, fieldMons } = hoenn.world.config;
  expect(Object.keys(fieldMons).sort()).toEqual(own.hms.map((h) => h.id).filter((id) => id !== 'fly').sort());
  for (const [hm, key] of [...Object.entries(fieldMons), ['fly', fallbackFlyKey]]) expect([...species[key].tmMoves, ...(species[key].ptTutor || [])], `${species[key].nameKo} ${hm}`).toContain(hm);
});

/* ------------------------------------------------------------------ the region */

test('지방 목록: 호연은 값이 채워졌고 정식 공개되어 일반 계정도 들어간다', () => {
  const r = region('hoenn');
  expect(r).toMatchObject({ playable: true, status: '플레이 가능', storyRev: 1, storyExpRate: 0.55, startStageId: 'hn01_littleroot_intro', startFlyId: 'LITTLEROOT_TOWN', starterIds: ['252', '255', '258'], rivalStarter: { 252: '255', 255: '258', 258: '252' },
    totalBadges: 8, dexId: 'hoenn', dexNameKo: '호연도감', playerNames: { m: '휘웅', f: '봄이' }, rivalNamesKo: { m: '봄이', f: '휘웅' }, professor: { nameKo: '털보박사' }, roamAfterStageId: null });
  expect(r.leagueStageIds).toHaveLength(5);
  // L-121: `mechanics` was [] in Wave 1; Wave 2 (H-1) turns Mega Evolution on.
  expect([r.files, r.mechanics, r.features]).toEqual([['facilities', 'gym_puzzles', 'frontier'], ['mega'], [
    'trainers', 'wild', 'people', 'finds', 'daycare', 'townServices', 'rematch', 'dungeonPuzzle', 'frontier', 'gymPuzzle', 'mega', 'soaring', 'dive', 'sootGlass', 'trickHouse', 'regiSeal', 'berries',
  ]]);
  expect([canEnterRegion(r), canEnterRegion(r, true)]).toEqual([true, true]);
  expect(openRegions()).toContain('hoenn'); // open since its Wave 5; the whole list is `census`
});

test('storyRev는 자료와 엔진이 같은 수이고, 깨진 저장도 제 모양을 되찾는다. 다른 지방의 저장에는 호연의 칸이 없다', () => {
  const code = readFileSync(new URL('engine/migrate_hoenn.mjs', GAME), 'utf8');
  expect(Number(code.match(/const STORY_REV = (\d+);/)[1])).toBe(region('hoenn').storyRev);
  const fresh = createEmptyRegionState('hoenn');
  expect(fresh).toMatchObject({ stageId: 'hn01_littleroot_intro', rivalName: '봄이', visitedFlyIds: ['LITTLEROOT_TOWN'] });
  const once = normalizeRegionState(fresh, 'hoenn');
  const empty = { soot: 0, regiSeal: false, trick: [], tutors: [], megaSeen: [], mirage: null, fossil: null };
  expect([once.storyRev, once.variant]).toEqual([1, null]);
  expect(once.hoenn).toEqual(empty);
  expect(normalizeRegionState(once, 'hoenn')).toEqual(once);
  const load = (raw) => normalizeRegionState({ ...once, ...raw }, 'hoenn');
  expect(load({ hoenn: null, variant: 'emerald' })).toMatchObject({ hoenn: empty, variant: null });
  expect(load({ variant: 'sapphire', leagueStrongWins: '2', hoenn: { soot: '12.7', regiSeal: 1, trick: ['room_3', 'room_1', 'room_9', 'room_1'], tutors: ['a', 'a', 3], megaSeen: ['3-mega', null], mirage: { kind: 'island', spot: 2, more: 1 }, other: 1 } })).toMatchObject({
    variant: 'sapphire', leagueStrongWins: 2, hoenn: { soot: 12, regiSeal: false, trick: ['room_1', 'room_3'], tutors: ['a'], megaSeen: ['3-mega'], mirage: { kind: 'island', spot: 2 } } });
  expect(Object.keys(load({ hoenn: { other: 1 } }).hoenn)).toEqual(Object.keys(empty));
  expect([{ soot: -5 }, { soot: 'x' }].map((raw) => load({ hoenn: raw }).hoenn.soot)).toEqual([0, 0]);
  expect([{}, { kind: 'cave' }, 'cave', []].map((mirage) => load({ hoenn: { mirage } }).hoenn.mirage)).toEqual([null, null, null, null]);
  for (const id of othersOf('hoenn')) {
    const rs = normalizeRegionState(createEmptyRegionState(id), id);
    expect(['variant', 'hoenn'].filter((k) => k in rs), id).toEqual([]);
  }
});

test('갈래는 한 번만 정해지고, 호연의 규칙은 다른 지방에서 참이 되지 않는다', () => {
  const { choices, onLeagueWin } = ownOf(hoenn);
  const rs = { variant: null, bag: {} };
  expect([choices.variant(rs, 'emerald'), choices.variant(rs, 'ruby'), choices.variant(rs, 'sapphire'), rs.variant]).toEqual([false, true, false, 'ruby']);
  const every = (name, state) => [hoenn, kanto, johto, sinnoh].map((db) => regionRule(db, state, name));
  const goal = dexGoalOf(hoenn);
  expect(every('hoennDexReady', { pokedexCaught: goal })).toEqual([true, false, false, false]);
  expect(regionRule(hoenn, { pokedexSeen: goal, pokedexCaught: goal.slice(1) }, 'hoennDexReady')).toBe(false); // met is not enough
  // The seal: both of them in the party, fainted or not, no Eggs; Dive handed over and the seventh Badge.
  const seal = { party: [{ key: '321', hp: 0 }, { key: '369', hp: 5 }], hms: ['dive'], badges: own.badges.slice(0, 7).map((b) => b.id) };
  expect(every('regiSealed', seal)).toEqual([true, false, false, false]);
  for (const less of [{ party: seal.party.slice(1) }, { party: [seal.party[0], { key: '369', isEgg: true }] }, { hms: [] }, { badges: seal.badges.slice(1) }]) expect(regionRule(hoenn, { ...seal, ...less }, 'regiSealed')).toBe(false);
  onLeagueWin(rs, { stronger: false });
  expect(regionRule(hoenn, rs, 'leagueRematch')).toBe(false);
  onLeagueWin(rs, { stronger: true });
  expect(regionRule(hoenn, rs, 'leagueRematch')).toBe(true);
  const usable = Object.keys(megaForms).filter((key) => species[megaForms[key].base]);
  expect([usable, usable.slice(1)].map((megaSeen) => regionRule(hoenn, { hoenn: { megaSeen } }, 'megaSeenAll'))).toEqual([true, false]);
  expect([49, 50].map((best) => regionRule(hoenn, { frontier: { best: { maison_super: best } } }, 'maison50'))).toEqual([false, true]);
  expect(hoenn.world.config.cardStars.map((s) => s.rule)).toEqual(['championCleared', 'dexComplete', 'leagueRematch', 'maison50', 'megaSeenAll']);
  const known = new Set(['championCleared', 'dexComplete', ...Object.keys(ownOf(hoenn).rules)]);
  expect(hoenn.world.config.cardStars.filter((s) => !known.has(s.rule))).toEqual([]);
});

test('뼈대: 스테이지 둘이 이어지고, 이름을 묻는 줄과 지방 설정의 글이 있다', () => {
  const { stages } = hoenn.story;
  const { config, gates, stageToMapId, towns } = hoenn.world;
  expect(stages.slice(0, 2).map((s) => [s.id, s.type])).toEqual([['hn01_littleroot_intro', 'story'], ['hn_tw_littleroot', 'town']]);
  expect(stages[0].nextStageId).toBe('hn_tw_littleroot');
  expect(stages[0].dialogues.filter((d) => d.ask).map((d) => d.ask)).toEqual(config.intro.fields);
  const ids = new Set(stages.map((s) => s.id));
  for (const s of stages) {
    expect(s.goalKo, s.id).toBeTruthy();
    expect(stageToMapId[s.id], s.id).toBeTruthy();
    for (const d of [...s.dialogues, ...s.afterDialogues]) expect(Boolean(d.source || d.adapted) && d.text.length <= 56, d.text).toBe(true);
  }
  for (const [from, list] of Object.entries(gates)) for (const g of list) expect(ids.has(from) && ids.has(g.to), `${from} → ${g.to}`).toBe(true);
  for (const t of towns) expect(own.flyLocations.find((f) => f.id === t.mapId)?.nameKo, t.id).toBe(t.nameKo);
  for (const key of ['clearKo', 'championKo', 'regionDexKo', 'starterTitleKo', 'flyLockKo', 'rumourTitleKo', 'rumourHintKo', 'roamPlaceKo', 'starterAskKo', 'starterGuideKo', 'introRivalLabelKo']) expect(textOf(hoenn, key), key).toBeTruthy();
  expect(config.homeToo).toEqual(['328', '329', '330']);
  expect([config.dexCompleteExempt, config.berryPail, config.fallbackFlyKey]).toEqual([['385', '386'], 'wailmer-pail', '277']);
  for (const kind of ['front', 'back', 'head', 'ride', 'card', 'partner']) for (const who of ['Male', 'Female']) expect(assetOf(hoenn, kind + who), kind + who).toMatch(/^(?:ui|trainers)\/hoenn\/\w+\.png$/);
  expect(hoenn.rematches).toEqual(expect.objectContaining({ trainers: expect.any(Object), league: expect.any(Object) }));
});

test('loadRegion이 호연의 파일을 모두 읽고, 다른 지방은 호연의 파일을 부르지 않는다', async () => {
  // A copy of the module of its own: each file is read once for as long as the worker lives, and another spec may have read them already.
  const { loadRegion } = await import('../../public/v2/games/pokemon/engine/region.mjs?hoenn-data');
  const real = globalThis.fetch;
  const asked = [];
  globalThis.fetch = async (url) => {
    const name = new URL(url).pathname.split('/').at(-1);
    asked.push(name);
    const file = new URL(`data/${name}`, GAME);
    return { ok: existsSync(file), json: async () => JSON.parse(readFileSync(file, 'utf8')) };
  };
  const mine = () => asked.filter((name) => name.startsWith('hoenn_')).sort();
  try {
    for (const id of othersOf('hoenn')) await loadRegion(id);
    expect(mine()).toEqual([]);
    const db = await loadRegion('hoenn');
    expect(mine()).toEqual(['story', 'world', 'rules', 'rematches', ...region('hoenn').files].map((f) => `hoenn_${f}.json`).sort());
    expect([db.region.id, db.story.stages[0].id, db.rules.badges.length]).toEqual(['hoenn', 'hn01_littleroot_intro', 8]);
    expect(db.items['town-map'].effectKo).toContain(HOME);
  } finally { globalThis.fetch = real; }
});

test('호연의 파일도 평면에 두고, 지방 모듈에 따옴표로 감싼 지방 id가 없다', () => {
  for (const dir of ['data', 'engine', 'ui']) expect(readdirSync(new URL(`${dir}/`, GAME), { withFileTypes: true }).filter((f) => f.isDirectory()).map((f) => f.name), dir).toEqual([]);
  for (const name of ['region_hoenn', 'migrate_hoenn']) expect(readFileSync(new URL(`engine/${name}.mjs`, GAME), 'utf8'), name).not.toMatch(/sinnoh|신오|['"`](?:johto|kanto|hoenn)['"`]/);
});

/* ------------------------------------------------------------------ in the browser */

test('일반 계정으로 호연지방에 들어가면 미로마을이 오류와 404 없이 열리고, 열지 않은 지방은 준비 중이다', async ({ page }) => {
  const wrong = [];
  page.on('pageerror', (e) => wrong.push(`page ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error' && !m.location().url.endsWith('/favicon.ico')) wrong.push(`console ${m.text()} ${m.location().url}`); });
  page.on('response', (r) => { if (r.status() >= 400 && !r.url().endsWith('/favicon.ico')) wrong.push(`${r.status()} ${r.url()}`); });
  const hub = page.locator('[data-pk-modal="region-hub"]');
  const button = hub.locator('.pk-region-card', { hasText: '호연지방' }).getByRole('button');
  const [shut] = closedRegions(); // whichever is still to come; none of them one day
  const shutButton = hub.locator('.pk-region-card', { hasText: region(shut)?.nameKo }).getByRole('button');

  await openGame(page); // the real regions.json and no developer mode: a new save opens the list of regions by itself
  if (shut) {
    await expect(shutButton).toHaveText('준비 중');
    await expect(shutButton).toBeDisabled();
  }
  await expect(button).toHaveText('호연 모험 시작');
  await expect(button).toBeEnabled();
  await button.click();
  await expect.poll(async () => (await readState(page)).currentRegion).toBe('hoenn');
  expect((await readState(page)).regions.hoenn.stageId).toBe('hn01_littleroot_intro');
  await expect(page.locator('.pk-header')).toContainText('미로마을');
  await expect(page.locator('.pk-dialogue')).toBeVisible();
  await page.waitForLoadState('networkidle');
  expect(await brokenImages(page)).toEqual([]);
  expect(wrong).toEqual([]);
});
