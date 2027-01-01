/**
 * Unova, Wave 1-A: the shared data of the fifth generation — species, forms, looks, moves, abilities, items — and what must not move for the
 * regions that are open. Data and engine only, no page; the pictures are looked at elsewhere.
 */
import { test, expect } from '@playwright/test';
import { dexSeen } from '../../public/v2/games/pokemon/engine/charms.mjs';
import { machineCatalog } from '../../public/v2/games/pokemon/engine/machines.mjs';
import { formsFor, megaFormsActive } from '../../public/v2/games/pokemon/engine/mega.mjs';
import { arceusLock, calcStats, createMon } from '../../public/v2/games/pokemon/engine/pokemon.mjs';
import { settleFusion, fuse, unfuse } from '../../public/v2/games/pokemon/engine/form_change.mjs';
import { megaSeenAll } from '../../public/v2/games/pokemon/engine/region_hoenn.mjs';
import { dexGoalOf, dexOrderOf, otherHomeKo, regionRule, registerRegions } from '../../public/v2/games/pokemon/engine/region.mjs';
import { createEmptyRegionState, depositToCrossRegionBank, depositToPC, normalizeRegionState, releasePokemon } from '../../public/v2/games/pokemon/engine/state.mjs';
import { formatStoryText } from '../../public/v2/games/pokemon/engine/story.mjs';
import { depositToDaycare } from '../../public/v2/games/pokemon/engine/daycare.mjs';
import { checkTrade } from '../../public/v2/games/pokemon/engine/people.mjs';
import { gameData, readCensus, startedRegions } from './games-kit.mjs';

const span = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => String(a + i));
const table = (text) => text.split('|').map((r) => r.trim().split(' '));
const shared = Object.fromEntries(['pokedex', 'moves', 'abilities', 'items', 'rules', 'regions'].map((name) => [name, gameData(name)]));
const { abilities, items, moves, pokedex, regions, rules } = shared;
const { battleForms, looks, megaForms, otherRegionKo, species } = pokedex;
registerRegions(regions);
const open = (id) => ({ ...shared, region: regions.find((r) => r.id === id), story: gameData(`${id}_story`), world: gameData(`${id}_world`), rules: { ...rules, ...gameData(`${id}_rules`) } });
const STARTED = Object.fromEntries(startedRegions().map((id) => [id, open(id)]));
const HOME = '하나지방';
const BASE = span(494, 649);
const FORMS = `550-blue 배쓰나이 청색근의_모습 water 70/92/65/80/55/98|641-therian 토네로스 영물폼 flying 79/100/80/110/90/121|642-therian 볼트로스 영물폼 electric·flying 79/105/70/145/80/101
  |645-therian 랜드로스 영물폼 ground·flying 89/145/90/105/80/91|646-black 큐레무 블랙큐레무 dragon·ice 125/170/100/120/90/95|646-white 큐레무 화이트큐레무 dragon·ice 125/120/90/170/100/95
  |647-resolute 케르디오 각오의_모습 water·fighting 91/72/90/129/90/108`;
const NEW = [...BASE, ...table(FORMS).map(([key]) => key)];
const steps = (key) => species[key].evolutions.map((e) => `${e.toKey} ${e.minLevel ?? e.item ?? `♥${e.happiness}`}`);

/* ------------------------------------------------------------------ species */

test('새 종 156과 지속 폼 7: 다른 종과 같은 칸을 모두 채우고, 적힌 기술·특성·도구가 모두 있다', () => {
  expect(Object.keys(species).filter((k) => species[k].dexId >= 494).sort()).toEqual([...NEW].sort());
  const optional = new Set(['heldItems', 'ptTutor', 'eggMoves']);
  const columns = (key) => Object.keys(species[key]).filter((f) => !optional.has(f));
  for (const key of NEW) {
    const sp = species[key];
    const base = species[sp.dexId];
    expect(columns(key), key).toEqual(columns('1'));
    expect(sp, key).toMatchObject({ key, dexId: Number.parseInt(key, 10), sinnohNo: null, nameKo: base.nameKo, genusKo: base.genusKo, flavorKo: base.flavorKo });
    expect(sp.genusKo, key).toMatch(/^[가-힣]+포켓몬$/);
    expect(sp.flavorKo.length > 15 && sp.flavorKo.length <= 56 && !/[\r\n\\]/.test(sp.flavorKo), key).toBe(true);
    for (const f of ['baseExp', 'captureRate', 'heightM', 'weightKg']) expect(sp[f], `${key} ${f}`).toBeGreaterThan(0);
    expect(sp.types.every((t) => rules.typesKo[t]) && Boolean(rules.expTables[sp.growthRate]), key).toBe(true);
    expect([...sp.abilities, sp.hiddenAbility].filter(Boolean).filter((a) => !abilities[a]), key).toEqual([]);
    expect(Object.values(sp.evYield).reduce((a, b) => a + b, 0), key).toBeGreaterThan(0);
    const lists = [sp.levelUpMoves.map(([, slug]) => slug), sp.tmMoves, sp.eggMoves || []];
    expect(lists.flat().filter((slug) => !moves[slug]), key).toEqual([]);
    for (const list of lists.slice(1)) expect(new Set(list).size, key).toBe(list.length);
    expect(sp.levelUpMoves.length, key).toBeGreaterThan(3);
    expect(sp.levelUpMoves.some(([lv]) => lv <= 1), key).toBe(true);
    expect(Object.values(sp.heldItems || {}).filter((slug) => !items[slug]), key).toEqual([]);
    const file = `${key.replaceAll('-', '_')}.png`;
    expect(sp.sprites, key).toMatchObject({ front: `pokemon/front/${file}`, back: `pokemon/back/${file}`, box: `pokemon/box/${file}` });
    expect(createMon(shared, key, 50).moves.length, key).toBeGreaterThan(0);
  }
  for (const [key, nameKo, formKo, types, stats] of table(FORMS)) {
    expect(species[key], key).toMatchObject({ nameKo, formKo: formKo.replace('_', ' '), types: types.split('·'), evolutions: [] });
    expect(Object.values(species[key].baseStats).join('/'), key).toBe(stats);
  }
  // Exact, not "some": a number that moves is a change somebody has to mean (L-121).
  const own = NEW.map((k) => species[k]);
  expect(['hiddenAbility', 'heldItems', 'eggMoves'].map((f) => own.filter((sp) => sp[f]).length)).toEqual([133, 59, 62]);
  expect(BASE.filter((k) => species[k].isLegendary || species[k].isMythical)).toEqual(['494', ...span(638, 649)]);
});

test('9세대의 수치와 진화: 다부니는 페어리가 아니고, 소미안은 페어리이며, 통신 진화는 연결의끈으로 한다', () => {
  expect(['531', '546', '547'].map((k) => species[k].types.join('·'))).toEqual(['normal', 'grass·fairy', 'grass·fairy']);
  expect(Object.values(species['528'].baseStats).join('/')).toBe('67/57/55/77/55/114');
  expect([species['613'].abilities, species['614'].abilities].map((a) => a.includes('slush-rush'))).toEqual([true, true]);
  expect(Object.fromEntries(['495', '554', '541', '527', '525', '533', '588', '616', '511', '513', '515', '546', '548', '517', '572', '603', '608', '635'].map((k) => [k, steps(k).join()]))).toEqual({
    495: '496 17', 554: '555 35', 541: '542 ♥160', 527: '528 ♥160', 525: '526 linking-cord', 533: '534 linking-cord', 588: '589 linking-cord', 616: '617 linking-cord',
    511: '512 leaf-stone', 513: '514 fire-stone', 515: '516 water-stone', 546: '547 sun-stone', 548: '549 sun-stone', 517: '518 moon-stone', 572: '573 shiny-stone', 603: '604 thunder-stone', 608: '609 dusk-stone', 635: '',
  });
  expect(NEW.flatMap((k) => species[k].evolutions.map((e) => e.toKey)).filter((to) => !BASE.includes(to))).toEqual([]);
});

test('배틀 폼 2와 모습 6: 능력치와 타입이 폼의 것이고, 그림 글자는 계절만 상자 그림까지 셋이다', () => {
  const mine = Object.entries(battleForms).filter(([, f]) => f.dexId >= 494);
  expect(mine.map(([key, f]) => [key, f.nameKo, f.formKo, f.types.join('·'), Object.values(f.baseStats).join('/')].join(' '))).toEqual([
    '555-zen 불비달마 달마모드 fire·psychic 105/30/105/140/105/55', '648-pirouette 메로엣타 스텝폼 normal·fighting 100/128/90/77/77/128']);
  for (const [key, f] of mine) {
    const file = `${key.replaceAll('-', '_')}.png`;
    expect([f.key, f.baseStats.hp, f.sprites], key).toEqual([key, species[f.dexId].baseStats.hp, { front: `pokemon/front/${file}`, back: `pokemon/back/${file}` }]);
  }
  const season = { summer: 'fbx', autumn: 'fbx', winter: 'fbx' };
  const female = { female: 'fb' };
  expect(Object.fromEntries(Object.entries(looks).filter(([key]) => Number(key) >= 494))).toEqual({
    521: female, 592: female, 593: female, 585: season, 586: season, 649: { douse: 'fb', shock: 'fb', burn: 'fb', chill: 'fb' } });
});

/* ------------------------------------------------------------------ moves, abilities, items */

const MOVES = `telekinesis 텔레키네시스 psychic status - - 15|flame-burst 불꽃튀기기 fire special 70 100 15|synchronoise 싱크로노이즈 psychic special 120 100 10|simple-beam 심플빔 normal status - 100 15
  |chip-away 야금야금 normal physical 70 100 20|sky-drop 프리폴 flying physical 60 100 10|shift-gear 기어체인지 steel status - - 10|circle-throw 배대뒤치기 fighting physical 60 90 10|bestow 기프트패스 normal status - - 15
  |heart-stamp 하트스탬프 psychic physical 60 100 25|horn-leech 우드혼 grass physical 75 100 10|steamroller 하드롤러 bug physical 65 100 20|night-daze 나이트버스트 dark special 85 95 10|head-charge 아프로브레이크 normal physical 120 100 15
  |gear-grind 기어소서 steel physical 50 85 15|searing-shot 화염탄 fire special 100 100 5|techno-blast 테크노버스터 normal special 120 100 5|relic-song 옛노래 normal special 75 100 10|secret-sword 신비의칼 fighting special 85 100 10
  |glaciate 얼어붙은세계 ice special 65 95 10|bolt-strike 뇌격 electric physical 130 85 5|blue-flare 푸른불꽃 fire special 130 85 5|fiery-dance 불꽃춤 fire special 80 100 10|freeze-shock 프리즈볼트 ice physical 140 90 5
  |ice-burn 콜드플레어 ice special 140 90 5|v-create V제너레이트 fire physical 180 95 5|fusion-flare 크로스플레임 fire special 100 100 5|fusion-bolt 크로스썬더 electric physical 100 100 5`;
const ABILITIES = 'defeatist 무기력|illusion 일루전|mummy 미라|iron-barbs 철가시|zen-mode 달마모드|victory-star 승리의별|turboblaze 터보블레이즈|teravolt 테라볼티지|slush-rush 눈치우기';

test('새 기술 28과 새 특성 9: 이름·타입·수치가 9세대의 것이고, 다른 것과 같은 칸을 쓴다', () => {
  const rows = table(MOVES);
  expect([rows.length, new Set(rows.map(([slug]) => slug)).size]).toEqual([28, 28]);
  for (const [slug, nameKo, type, category, power, accuracy, pp] of rows) {
    const n = (x) => (x === '-' ? null : Number(x));
    expect(moves[slug], slug).toMatchObject({ slug, nameKo, type, category, power: n(power), accuracy: n(accuracy), pp: n(pp) });
    expect(Object.keys(moves[slug]), slug).toEqual(Object.keys(moves.tackle));
    expect(moves[slug].descKo, slug).toMatch(/[가-힣].*\.$/);
  }
  const side = (slug) => moves[slug].secondaries;
  expect(side('night-daze')).toEqual([{ chance: 40, boosts: { acc: -1 } }]);
  expect(side('fiery-dance')).toEqual([{ chance: 50, self: { boosts: { spa: 1 } } }]);
  expect([moves['circle-throw'].priority, moves['horn-leech'].drain, moves['head-charge'].recoil, moves['gear-grind'].multihit, moves['shift-gear'].boosts, moves['v-create'].selfBoosts])
    .toEqual([-6, [1, 2], [1, 4], 2, { spe: 2, atk: 1 }, { spe: -1, def: -1, spd: -1 }]);
  expect(table(ABILITIES)).toHaveLength(9);
  for (const [slug, nameKo] of table(ABILITIES)) {
    expect(abilities[slug], slug).toMatchObject({ slug, nameKo });
    expect(Object.keys(abilities[slug]), slug).toEqual(Object.keys(abilities.overgrow));
    expect(abilities[slug].descKo, slug).toMatch(/[가-힣].*\.$/);
  }
});

test('새 도구 55: 번호가 이어지고, 주얼은 영원한 강화 도구가 아니며, 유물은 수집가만 산다', () => {
  const mine = Object.values(items).filter((i) => i.regionKo === HOME);
  expect(mine.map((i) => i.id)).toEqual(Array.from({ length: 55 }, (_, i) => 90123 + i));
  for (const item of mine) {
    expect(item.icon, item.slug).toBe(`items/${item.slug}.png`);
    expect(item.effectKo, item.slug).toMatch(/[가-힣].*\.$/);
    expect(item.sellPrice * 2, item.slug).toBe(item.buyPrice);
  }
  const end = (tail) => mine.filter((i) => i.slug.endsWith(tail));
  expect(end('-gem').map((i) => i.numbers.gem_type).sort()).toEqual(Object.keys(rules.typesKo).filter((t) => t !== 'fairy').sort());
  for (const gem of end('-gem')) expect(gem.numbers, gem.slug).toEqual({ gem_type: gem.slug.slice(0, -4), gem_mult: 1.3 });
  expect(Object.fromEntries(end('-drive').map((i) => [i.numbers.look, i.numbers.techno_blast_type]))).toEqual({ douse: 'water', shock: 'electric', burn: 'fire', chill: 'ice' });
  expect(end('-drive').every((i) => i.numbers.look in looks[649])).toBe(true);
  expect(['cover-fossil', 'plume-fossil'].map((slug) => species[items[slug].fossilSpecies].nameKo)).toEqual(['프로토가', '아켄']);
  // 엔진이 ev_delta를 읽으므로(Wave 2-A) 깃털도 영양제다: 한 번에 1. 양과 상한은 items 스펙이 본다.
  expect(end('-wing').filter((i) => i.numbers.ev_stat).map((i) => [i.numbers.ev_stat, i.numbers.ev_delta, i.vitamin])).toEqual(['hp', 'atk', 'def', 'spa', 'spd', 'spe'].map((s) => [s, 1, s]));
  const relics = mine.filter((i) => i.slug.startsWith('relic-'));
  expect(relics.map((i) => i.numbers.collector_price)).toEqual([1000, 5000, 10000, 50000, 100000, 200000, 300000]);
  expect(relics.every((i) => i.sellPrice === 0 && i.buyPrice === 0)).toBe(true);
  expect(mine.filter((i) => i.pocket === 'key')).toHaveLength(11);
  expect([items.stick, items.leek?.nameKo]).toEqual([undefined, '대파']); // Farfetch'd keeps the one it has
});

/* ------------------------------------------------------------------ what must not move */

test('열린 지방은 그대로: 전국 분모 434·447·460·457, 시작의 방 225, 기술머신 297', () => {
  expect(Object.fromEntries(Object.entries(STARTED).map(([id, db]) => [id, dexSeen(db, {}, 'national').total]))).toMatchObject({ sinnoh: 434, kanto: 447, johto: 460, hoenn: 457 });
  for (const id of ['sinnoh', 'kanto', 'johto', 'hoenn']) {
    expect(machineCatalog(STARTED[id]).size ?? [...machineCatalog(STARTED[id])].length, id).toBe(297);
    expect(NEW.filter((key) => otherHomeKo(STARTED[id], key) !== HOME), id).toEqual([]);
  }
  expect(arceusLock(STARTED.sinnoh, { pokedexCaught: NEW })).toContain('(0/225종)');
  expect(NEW.filter((key) => !pokedex.arceusExempt.includes(key))).toEqual([]);
  expect(Object.keys(otherRegionKo).filter((key) => otherRegionKo[key] === HOME).sort()).toEqual([...NEW].sort());
  // Four attacks the ninth generation teaches by machine and this game sells as none: no new species lists them, and the level-up ones stay.
  expect(NEW.filter((key) => species[key].tmMoves.some((slug) => ['blaze-kick', 'fake-out', 'headbutt', 'skull-bash'].includes(slug)))).toEqual([]);
  expect(NEW.some((key) => species[key].levelUpMoves.some(([, slug]) => slug === 'fake-out'))).toBe(true);
});

test('호연 메가 48: 다부니가 들어와도 메가다부니는 나오지 않고, 호연 카드의 별은 48로 받는다', () => {
  const { hoenn } = STARTED;
  const active = megaFormsActive(hoenn).map(([key]) => key);
  expect([active.length, readCensus().megaFormsActive]).toEqual([48, 48]);
  expect(active.filter((key) => megaForms[key].pending)).toEqual([]);
  expect(Boolean(species['531'])).toBe(true);
  expect(formsFor(hoenn, { key: '531', heldItem: 'audinite' })).toEqual([]);
  expect(formsFor(hoenn, { key: '3' }).map(([key]) => key)).toEqual(['3-mega']);
  expect([megaSeenAll(hoenn, { hoenn: { megaSeen: active } }), megaSeenAll(hoenn, { hoenn: { megaSeen: active.slice(1) } })]).toEqual([true, false]);
});

/* ------------------------------------------------------------------ Wave 2-A */

test('하나도감: 전국번호로 301칸(000~300)이고, 환상 넷을 뺀 297종이 완성과 허가증의 기준이다', () => {
  const { unova } = STARTED;
  const order = dexOrderOf(unova);
  expect([order.length, new Set(order).size, order[0], order[297], order[300]]).toEqual([301, 301, '494', '646', '649']);
  expect(order.filter((key) => !species[key])).toEqual([]);
  const goal = dexGoalOf(unova);
  expect([goal.length, order.filter((key) => !goal.includes(key))]).toEqual([297, ['494', '647', '648', '649']]);
  const ready = (rs) => regionRule(unova, rs, 'unovaDexReady');
  expect([ready({ pokedexSeen: goal.slice(1) }), ready({ pokedexSeen: goal }), ready({ pokedexSeen: [...goal.slice(1), '494'] })]).toEqual([false, true, false]);
});

const read = (rs) => normalizeRegionState(JSON.parse(JSON.stringify(rs)), 'unova');
/** A party of `extra` more, the two about to merge in front. */
const pair = (dragon = '643', extra = 0) => {
  const { unova } = STARTED;
  const kyurem = createMon(unova, '646', 70, { ivs: { hp: 31, atk: 3, def: 8, spa: 20, spd: 11, spe: 30 } });
  kyurem.moves = ['glaciate', 'scary-face', 'dragon-pulse', 'slash'].map((slug) => ({ slug, pp: 5, maxPp: moves[slug].pp })); // 5: what the smaller move can hold
  kyurem.evs = { hp: 4, atk: 252, def: 0, spa: 252, spd: 0, spe: 0 };
  kyurem.stats = calcStats(species['646'], 70, kyurem.ivs, kyurem.evs, kyurem.nature, rules);
  kyurem.hp = kyurem.maxHp = kyurem.stats.hp;
  const partner = Object.assign(createMon(unova, dragon, 70, { nickname: '흰둥이', shiny: true }), { happiness: 201, heldItem: 'leftovers', hp: 9, status: 'par' });
  const rs = Object.assign(createEmptyRegionState('unova'), { started: true, party: [kyurem, partner, ...Array.from({ length: extra }, () => createMon(unova, '495', 20))] });
  return read(rs);
};
const dragonsOf = (rs) => [...rs.party, ...rs.boxes.flat(), ...(rs.pcOverflow || []), rs.unova.fusion].filter((m) => ['643', '644'].includes(m?.key)).length;

test('합체와 분리: 저장을 다시 읽어도 안에 든 용과 큐레무가 모든 칸까지 처음 그대로 나온다', () => {
  const { unova } = STARTED;
  for (const [dragon, key] of [['643', '646-white'], ['644', '646-black']]) {
    const rs = pair(dragon);
    const before = structuredClone(rs.party);
    expect(fuse(unova, rs, rs.party[0], rs.party[1]).ok).toBe(true);
    const again = read(rs);
    expect(settleFusion(unova, again)).toEqual([]);
    expect([again.party.map((m) => m.key), again.unova.fusion]).toEqual([[key], before[1]]);
    expect(unfuse(unova, again, again.party[0]).ok).toBe(true);
    expect([again.party, again.unova.fusion, dragonsOf(again)]).toEqual([before, null, 1]);
  }
});

test('합친 큐레무: 파티가 여섯이면 나누지 못하고, 놓아주기·교환·전국 PC·상자·키우미집은 까닭을 말하며 막힌다', () => {
  const { unova } = STARTED;
  const rs = pair('643', 4);
  fuse(unova, rs, rs.party[0], rs.party[1]);
  rs.party.push(createMon(unova, '498', 20));
  rs.championCleared = true;
  const before = structuredClone(rs);
  expect(unfuse(unova, rs, rs.party[0])).toEqual({ ok: false, msg: '지닌 포켓몬이 가득 차서 나눌 수 없어요' });
  const why = '먼저 유전자쐐기로 나눠 주세요.';
  const state = { regions: { unova: rs }, crossRegionBank: [] };
  expect(releasePokemon(rs, { area: 'party', idx: 0 })).toMatchObject({ ok: false, reason: why });
  expect(depositToPC(rs, 0)).toMatchObject({ ok: false, reason: why });
  expect(depositToCrossRegionBank(state, 'unova', 'party', 0)).toMatchObject({ ok: false, reason: why });
  expect(depositToDaycare(unova, rs, 0)).toMatchObject({ ok: false, reason: why });
  expect(checkTrade(unova, rs, { id: 'x', kind: 'trade', give: { key: '504' } }, 0)).toEqual({ ok: false, label: why });
  expect(rs).toEqual(before);
});

test('짝이 어긋난 저장: 어느 쪽만 남았든 용은 한 마리이고, 혼자 남은 큐레무는 능력치·특성·기술까지 본디로 돌아온다', () => {
  const { unova } = STARTED;
  const rs = pair('643');
  const [alone, dragon] = structuredClone(rs.party);
  fuse(unova, rs, rs.party[0], rs.party[1]);
  // Only the dragon that waits is left: it goes to the PC.
  const waiting = read({ ...rs, party: [alone] });
  expect([waiting.party, waiting.boxes[0][0], waiting.unova.fusion, dragonsOf(waiting), settleFusion(unova, waiting)]).toEqual([[alone], dragon, null, 1, []]);
  // Only the merged one is left.
  const merged = read({ ...rs, unova: { ...rs.unova, fusion: null } });
  expect(settleFusion(unova, merged)).toEqual(['큐레무가 원래 모습으로 돌아왔다!']);
  expect([merged.party, dragonsOf(merged), merged.unova.fusionDirty, settleFusion(unova, merged)]).toEqual([[alone], 0, undefined, []]);
  expect(read(merged).party).toEqual([alone]);
});

test('짝이 어긋난 저장: PC가 가득 차면 용은 그대로 기다리고, 한 칸이 비면 그 칸으로 간다', () => {
  const { unova } = STARTED;
  const rs = pair('644');
  const [alone, dragon] = structuredClone(rs.party);
  const filler = (n) => Object.assign(createMon(unova, '504', 5), { uid: `full-${n}` });
  const full = read({ ...rs, party: [alone], unova: { ...rs.unova, fusion: dragon }, boxes: Array.from({ length: 18 }, (_, b) => Array.from({ length: 30 }, (__, i) => filler(b * 30 + i))), pcOverflow: [filler('over')] });
  expect([full.unova.fusion, dragonsOf(full)]).toEqual([dragon, 1]);
  full.pcOverflow = [];
  full.boxes[7][11] = null;
  const freed = read(full);
  expect([freed.boxes[7][11], freed.unova.fusion, dragonsOf(freed)]).toEqual([dragon, null, 1]);
});

test('합체 중에 본디 기술을 다시 배워도, 나뉜 큐레무에는 합체 기술이 남지 않는다', () => {
  const { unova } = STARTED;
  const again = (slug) => ({ slug, pp: 3, maxPp: moves[slug].pp });
  for (const [dragon, fused] of [['643', ['ice-burn', 'fusion-flare']], ['644', ['freeze-shock', 'fusion-bolt']]]) {
    const after = (learn) => {
      const rs = pair(dragon);
      const [kyurem, partner] = rs.party;
      fuse(unova, rs, kyurem, partner);
      expect(kyurem.moves.map((m) => m.slug)).toEqual([...fused, 'dragon-pulse', 'slash']);
      learn(kyurem);
      expect(unfuse(unova, rs, kyurem).ok).toBe(true);
      return kyurem.moves.map((m) => m.slug);
    };
    expect(after((k) => { k.moves[2] = again('scary-face'); }), dragon).toEqual(['glaciate', 'scary-face', 'slash']);
    expect(after((k) => { k.moves[2] = again('glaciate'); }), dragon).toEqual(['scary-face', 'glaciate', 'slash']);
    expect(after((k) => { k.moves[2] = again('scary-face'); k.moves[3] = again('glaciate'); }), dragon).toEqual(['scary-face', 'glaciate']);
    expect(after((k) => { k.moves = [k.moves[1], again('scary-face')]; }), dragon).toEqual(['scary-face']);
    expect(after((k) => { k.moves = [k.moves[1]]; }), dragon).toEqual(['scary-face']);
  }
});

test('깨진 합체 값: 용이 아니거나 레벨·기술이 없으면 상자에 들어가지 않고, 합친 큐레무는 혼자로 돌아온다', () => {
  const { unova } = STARTED;
  const rs = pair('643');
  const [alone, dragon] = structuredClone(rs.party);
  fuse(unova, rs, rs.party[0], rs.party[1]);
  for (const fusion of [{}, { key: '999' }, { key: '643' }, { ...dragon, key: '504' }, { ...dragon, level: 0 }, { ...dragon, moves: null }]) {
    const said = JSON.stringify(fusion).slice(0, 60);
    const broken = read({ ...rs, party: [alone], unova: { ...rs.unova, fusion } });
    expect([broken.unova.fusion, broken.boxes.flat().filter(Boolean), broken.party], said).toEqual([null, [], [alone]]);
    const merged = read({ ...rs, unova: { ...rs.unova, fusion } });
    expect(settleFusion(unova, merged), said).toEqual(['큐레무가 원래 모습으로 돌아왔다!']);
    expect([merged.party, merged.unova.fusion, dragonsOf(merged)], said).toEqual([[alone], null, 0]);
  }
});

test('이름 뒤의 조사: 이라니·라니·이지도 받침을 따르고, 이지요는 그대로 이지요다', () => {
  const told = (rival) => formatStoryText('{rival}이라니! {rival}라니? {rival}이지. {rival}이지요.', { rivalName: rival }, STARTED.unova);
  expect([told('휴이'), told('용식')]).toEqual(['휴이라니! 휴이라니? 휴이지. 휴이지요.', '용식이라니! 용식이라니? 용식이지. 용식이지요.']);
});

test('이름 뒤의 조사: 이지만·지만도 받침을 따른다', () => {
  const told = (rival) => formatStoryText('{rival}이지만, {rival}지만. {rival}이지요. {rival}이지.', { rivalName: rival }, STARTED.unova);
  expect([told('휴이'), told('용식')]).toEqual(['휴이지만, 휴이지만. 휴이지요. 휴이지.', '용식이지만, 용식이지만. 용식이지요. 용식이지.']);
});
