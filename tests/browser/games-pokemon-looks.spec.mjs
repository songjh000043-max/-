/** 모습: 암수 그림, 도롱충이의 도롱이, 깝질무의 바다, 안농의 글자, 아르세우스의 플레이트, 체리꼬의 포지폼, 도감의 '모습' 칸. */
import { test, expect } from '@playwright/test';
import { openFromMenu } from './games-kit.mjs';
import { existsSync, readFileSync, mkdirSync } from 'node:fs';
import { createBattle, stepBattle } from '../../public/v2/games/pokemon/engine/battle.mjs';
import { setSeason } from '../../public/v2/games/pokemon/engine/clock.mjs';
import { collectDaycareEgg, getBaseFormKey, tickDaycareProgress } from '../../public/v2/games/pokemon/engine/daycare.mjs';
import { changeForm, formsOf, fuse, unfuse, useRevealGlass } from '../../public/v2/games/pokemon/engine/form_change.mjs';
import { leaveDistortion, settleOrbForm } from '../../public/v2/games/pokemon/engine/gifts.mjs';
import * as L from '../../public/v2/games/pokemon/engine/looks.mjs';
import { createMon, evolveMon, getLevelUpEvolutionCandidates, learnOrReplaceMove } from '../../public/v2/games/pokemon/engine/pokemon.mjs';
import { seasonNow } from '../../public/v2/games/pokemon/engine/region.mjs';
import { createEmptyRegionState, giveHeldItem, normalizeRegionState, takeHeldItem } from '../../public/v2/games/pokemon/engine/state.mjs';
import { forgetMove } from '../../public/v2/games/pokemon/engine/town_services.mjs';
import { drawWild, wildSpots } from '../../public/v2/games/pokemon/engine/wild.mjs';
import { habitatLines } from '../../public/v2/games/pokemon/ui/habitats.mjs';

const ROOT = new URL('../../public/v2/games/pokemon/', import.meta.url);
const json = (name) => JSON.parse(readFileSync(new URL(`data/${name}.json`, ROOT)));
const db = Object.fromEntries(['pokedex', 'moves', 'items', 'abilities', 'rules', 'world', 'story', 'sprite_metrics'].map((k) => [k, json({ world: 'sinnoh_world', story: 'sinnoh_story' }[k] || k)]));
const { species, looks } = db.pokedex;
const save = (extra = {}) => Object.assign(createEmptyRegionState('sinnoh'), { bag: {}, party: [createMon(db, '387', 30)] }, extra);
const stage = (id) => db.story.stages.find((s) => s.id === id);
const town = (id) => db.world.towns.find((t) => t.id === id);
const mon = (key, extra = {}, level = 20) => Object.assign(createMon(db, key, level), extra);

test('그림: 모습마다 있는 그림이 이로치까지 실제로 있고, 바닥 여백도 적혀 있다', () => {
  const png = (rel) => existsSync(new URL(`assets/pokemon/${rel}.png`, ROOT));
  expect(Object.keys(looks).length).toBeGreaterThan(80);
  for (const [key, own] of Object.entries(looks)) {
    expect(species[key], key).toBeTruthy();
    for (const [look, sides] of Object.entries(own)) {
      const file = `${key}_${look}`;
      for (const [letter, side] of [['f', 'front'], ['b', 'back']]) {
        if (sides.includes(letter)) for (const rel of [`${side}/${file}`, `${side}/${file}_shiny`]) expect(png(rel), rel).toBe(true);
      }
      if (sides.includes('x')) expect(png(`box/${file}`), file).toBe(true);
      if (sides.includes('f')) {
        expect(db.sprite_metrics.bottomTrim[`pokemon/front/${file}.png`], file).toBeGreaterThanOrEqual(0);
        expect(db.sprite_metrics.pose[`pokemon/front/${file}.png`], file).toEqual(db.sprite_metrics.pose[`pokemon/front/${key}.png`]);
      }
    }
  }
  for (const f of ['wormadam_sandy', 'wormadam_trash', 'cherrim_sunny']) for (const rel of [`front/${f}`, `front/${f}_shiny`, `back/${f}`, `back/${f}_shiny`]) expect(png(rel), rel).toBe(true);
});

test('모습 정하기: 암수·플레이트는 그 포켓몬에서, 나머지는 태어난 모습에서', () => {
  expect(L.lookOf(db, mon('25', { gender: 'f' }))).toBe('female');
  expect(L.lookOf(db, mon('25', { gender: 'm' }))).toBe('');
  expect(L.lookOf(db, mon('387', { gender: 'f', look: 'east' }))).toBe('');
  expect(L.lookOf(db, mon('422', { look: 'east' }))).toBe('east');
  expect(L.lookOf(db, mon('201', { look: 'f' }))).toBe('f');
  expect(L.lookOf(db, mon('493', { heldItem: 'flame-plate' }))).toBe('fire');
  expect(L.lookOf(db, mon('493'))).toBe('');
  expect([mon('422'), mon('201', { look: 'que' }), mon('412', { look: 'trash' }), mon('rotom-heat'), mon('25'), mon('387')].map((m) => L.lookKo(db, m)))
    .toEqual(['서쪽바다', '?', '슈레도롱', '히트로토무', '', '']);
});

test('깝질무·트리토돈: 213번도로 바다와 들판시티·212·224번도로는 동쪽바다, 나머지는 서쪽바다', () => {
  const seas = {};
  for (const place of [...db.story.stages, ...db.world.towns]) for (const e of place.encounters?.pool || []) if (['422', '423'].includes(e.key)) (seas[(e.looks || ['']).join()] ??= new Set()).add(place.id);
  expect([...seas.east].sort()).toEqual(['bz_route_224', 'ch07_route_214_213', 'pastoria', 'rt_route_212']);
  expect([...seas['']].sort()).toEqual(['canalave', 'ch03_windworks_gate', 'ch09_route_218_canalave', 'rt_fuego_ironworks', 'rt_route_205']);
  const rs = save({ hms: ['surf'] });
  let met = null;
  for (let i = 0; i < 400 && met?.key !== '422'; i += 1) met = drawWild(db, stage('rt_route_212'), rs, { spotId: 'main' }).mon;
  expect(met).toMatchObject({ key: '422', look: 'east', nickname: '깝질무' });
});

test('안농: 막다른 방 20글자, 안쪽 방 FRIEND, 글자 26개를 다 만나야 매니아 터널 끝 방의 !와 ?', () => {
  const rs = save();
  const [route, ruins] = [stage('rt_maniac_tunnel'), stage('ch06_solaceon_ruins')];
  const room = () => wildSpots(db, route, rs).find((s) => s.id === 'maniac_room');
  expect(room()).toMatchObject({ open: false });
  expect(drawWild(db, route, rs, { spotId: 'maniac_room' })).toBe(null);
  const got = { ruins: new Set(), ruins_deep: new Set() };
  for (let i = 0; i < 1500; i += 1) {
    const { mon: m, spot } = drawWild(db, ruins, rs);
    got[spot.id].add(L.lookKo(db, m));
  }
  expect([...got.ruins].sort().join('')).toBe('ABCGHJKLMOPQSTUVWXYZ');
  expect([...got.ruins_deep].sort().join('')).toBe('DEFINR');
  expect(L.lettersMet(db, rs)).toBe(26);
  expect(room().open).toBe(true);
  const last = new Set(Array.from({ length: 60 }, () => L.lookKo(db, drawWild(db, route, rs, { spotId: 'maniac_room' }).mon)));
  expect([...last].sort().join('')).toBe('!?');
  // 걸어서 아무 데나 찾을 때 잠긴 방이 섞이지 않는다.
  const fresh = save();
  for (let i = 0; i < 200; i += 1) expect(drawWild(db, route, fresh).spot.id).not.toBe('maniac_room');
});

test('도롱충이: 배틀에 나가면 싸운 곳에 맞춰 도롱이를 갈아입고, 도롱마담은 그 도롱이의 타입이 된다', () => {
  for (const [ground, look] of [['grass_enemy_day', ''], ['snow_enemy_night', ''], ['path_puddles_enemy_day', ''], ['mud_enemy_day', ''], ['path_enemy_evening', 'sandy'], ['cave_enemy_all', 'sandy'],
    ['sand_enemy_day', 'sandy'], ['rocky_enemy_day', 'sandy'], ['indoors_enemy_all', 'trash'], ['league_aaron_enemy_all', 'trash'], ['battle_tower_enemy_all', 'trash']]) expect(L.cloakOf(`grounds/${ground}.png`), ground).toBe(look);
  const burmy = mon('412', { gender: 'f' }, 50);
  const home = mon('412', { gender: 'f' }, 50);
  const rs = save({ party: [burmy, home] });
  const battle = createBattle(db, { kind: 'wild', regionState: rs, wildMon: mon('74', {}, 2), enemyGround: 'grounds/cave_enemy_all.png' });
  stepBattle(db, battle, { type: 'run' }, rs);
  expect(battle.outcome).toBe('ran');
  expect(rs.party.map((m) => m.look)).toEqual(['sandy', undefined]);
  const [to] = getLevelUpEvolutionCandidates(db, rs.party[0], {});
  expect(to).toMatchObject({ toKey: '413-sandy', nameKo: '도롱마담' });
  expect(evolveMon(db, rs.party[0], to.toKey)).toMatchObject({ ok: true, newKey: '413-sandy' });
  expect(species['413-sandy'].types).toEqual(['bug', 'ground']);
  expect(species['413-trash'].types).toEqual(['bug', 'steel']);
  expect(getLevelUpEvolutionCandidates(db, home, {})[0].toKey).toBe('413');
  expect(getBaseFormKey(db, '413-sandy')).toBe('412');
});

test('알: 어미의 도롱이와 바다가 새끼에게 이어진다', () => {
  for (const [mother, father, key, look] of [[mon('413-trash', { gender: 'f', look: 'trash' }), mon('414', { gender: 'm' }), '412', 'trash'],
    [mon('423', { gender: 'f', look: 'east' }), mon('422', { gender: 'm' }), '422', 'east'], [mon('422', { gender: 'm', look: 'east' }), mon('132'), '422', 'east'], [mon('422', { gender: 'f' }), mon('422', { gender: 'm', look: 'east' }), '422', undefined]]) {
    const rs = save();
    rs.daycare.slots = [{ mon: mother, depositedLevel: 20 }, { mon: father, depositedLevel: 20 }];
    tickDaycareProgress(db, rs, null, 4, { rng: () => 0 });
    const { egg } = collectDaycareEgg(db, rs);
    expect(egg).toMatchObject({ speciesKey: key });
    expect(egg.look).toBe(look);
    egg.eggStepsLeft = 1;
    rs.daycare.slots = [null, null];
    tickDaycareProgress(db, rs, null, 1);
    const born = rs.party.at(-1);
    expect(born.isEgg).toBeFalsy();
    expect(born.look).toBe(look);
  }
});

test('체리꼬: 쾌청이면 포지폼, 날씨가 걷히면 네거폼으로 돌아온다', () => {
  const rs = save({ party: [mon('421', { ability: 'flower-gift', moves: [{ slug: 'sunny-day', pp: 5, maxPp: 5 }] }, 60)] });
  const battle = createBattle(db, { kind: 'wild', regionState: rs, wildMon: mon('129', { moves: [{ slug: 'splash', pp: 40, maxPp: 40 }] }, 5) });
  const { events } = stepBattle(db, battle, { type: 'move', index: 0, moveIdx: 0, slug: 'sunny-day' }, rs);
  expect(events.find((e) => e.type === 'form')).toMatchObject({ side: 'player', value: 'cherrim-sunny' });
  expect(battle.playerSide.team[0].looksKey).toBe('cherrim-sunny');
  stepBattle(db, battle, { type: 'run' }, rs);
  expect(rs.looksSeen['421']).toContain('cherrim-sunny');
});

test('기라티나: 백금옥을 지니면 오리진폼, 빼면 어나더폼. 깨어진세계를 나오면 저절로 돌아온다', () => {
  // A fixed nature and IVs: with a Defense-raising one even the Origin Forme has more Defense than Attack.
  const g = Object.assign(createMon(db, '487', 50, { nature: 'hardy', ivs: { hp: 31, atk: 31, def: 31, spa: 31, spd: 31, spe: 31 } }), { nickname: '기라티나' });
  const rs = save({ party: [g, mon('25')], bag: { 'griseous-orb': 1, leftovers: 1 } });
  const loc = { area: 'party', idx: 0 };
  const hold = (slug) => (slug ? giveHeldItem(rs, loc, slug, { item: db.items[slug] }) : takeHeldItem(rs, loc)).ok && settleOrbForm(db, rs, g);
  expect(hold('griseous-orb')).toBe('기라티나가 오리진폼으로 모습을 바꿨다!');
  expect([g.key, g.ability, g.stats.atk > g.stats.def]).toEqual(['487-origin', 'levitate', true]);
  expect(hold('leftovers')).toBe('기라티나가 어나더폼으로 모습을 바꿨다!');
  expect([g.key, rs.bag['griseous-orb']]).toEqual(['487', 1]);
  expect(hold(null)).toBe('');
  // 배틀 중에 건넨 백금옥은 배틀이 끝나면 듣는다.
  const battle = createBattle(db, { kind: 'wild', stageId: rs.stageId, wildMon: mon('396', {}, 2), regionState: rs });
  rs.activeBattle = battle;
  expect(hold('griseous-orb')).toBe('');
  battle.playerSide.team[0].heldItem = 'griseous-orb';
  for (let i = 0; i < 5 && !battle.outcome; i++) stepBattle(db, battle, { type: 'run' }, rs);
  expect([battle.outcome, g.key, g.maxHp]).toEqual(['ran', '487-origin', g.stats.hp]);
  // 깨어진세계에서 잡은 기라티나: 상자에 있어도 돌아온다. 백금옥을 지닌 쪽은 그대로.
  const caught = mon('487-origin');
  rs.boxes[2][4] = caught;
  leaveDistortion(db, rs);
  expect([caught.key, g.key]).toEqual(['487', '487-origin']);
  // 지니고 있는 백금옥이 가방에 하나 더 생기지 않는다.
  rs.completedStages = ['ch14_distortion_giratina'];
  expect(normalizeRegionState(JSON.parse(JSON.stringify(rs))).bag['griseous-orb']).toBeUndefined();
});

test('원작에서 다른 모습을 데리고 나오는 트레이너 셋과, 도감이 알려 주는 모습별 얻는 곳', () => {
  const extra = (id) => db.story.stages.flatMap((s) => s.extraTrainers || []).find((t) => t.id === id);
  const shown = (t) => createBattle(db, { kind: 'trainer', stageId: 'ch02_route_203', enemyTrainer: t, regionState: save() }).enemySide.team.map((m) => L.lookKo(db, m));
  expect(shown(extra('bug_catcher_donald'))).toEqual(['모래땅도롱', '슈레도롱']);
  expect(shown(extra('beauty_devon'))).toEqual(['초목도롱', '모래땅도롱', '슈레도롱']);
  expect(shown(extra('tuber_jared'))).toEqual(['동쪽바다', '동쪽바다', '서쪽바다']);
  for (const again of json('sinnoh_rematches').trainers.tuber_jared.filter(Boolean)) expect(shown({ ...extra('tuber_jared'), party: again.party })).toEqual(['동쪽바다', '동쪽바다', '서쪽바다']);
  expect(habitatLines(db, {}, '413-trash')).toEqual(['진화 · 슈레도롱 도롱충이 (암컷 · Lv.20 이상)']);
  for (const key of ['201', '412', '413', '422', '423', '351', '421', '479', '487', '492']) expect(L.lookHow(db, key), key).not.toBe('');
});

/* A region with seasons and forms. */
const east = { ...db, region: json('regions').find((r) => r.id === 'unova'), rules: { ...json('rules'), ...json('unova_rules') }, world: json('unova_world'), story: json('unova_story') };
const eastern = (party) => Object.assign(createEmptyRegionState('unova'), { bag: {}, party });
test.afterEach(() => setSeason(null));

test('사철록·바라철록: 계절이 바뀌면 파티와 PC에서 함께 갈아입고 도감은 네 모습을 기억한다. 계절이 없는 지방에서는 그대로다', () => {
  const COATS = [['summer', 'summer', '여름의 모습'], ['autumn', 'autumn', '가을의 모습'], ['winter', 'winter', '겨울의 모습'], ['spring', '', '봄의 모습']];
  const rs = eastern([mon('585'), mon('586'), mon('25', { gender: 'f' }), mon('585', { isEgg: true })]);
  rs.boxes[3][7] = mon('586');
  for (const [season, look, name] of COATS) {
    setSeason(season);
    expect(seasonNow(east, rs)).toBe(season);
    expect(L.turnSeason(east, rs, season), season).toBe(true);
    for (const m of [rs.party[0], rs.party[1], rs.boxes[3][7]]) expect([L.lookOf(east, m), L.lookKo(east, m)], `${season} ${m.key}`).toEqual([look, name]);
    expect(L.turnSeason(east, rs, season), season).toBe(false);
    expect([L.lookOf(east, rs.party[2]), L.lookOf(east, rs.party[3])]).toEqual(['female', '']);
  }
  for (const key of ['585', '586']) expect([...rs.looksSeen[key]].sort(), key).toEqual(['', 'autumn', 'summer', 'winter']);
  setSeason('winter');
  const home = save({ party: [mon('585')] });
  expect(seasonNow(db, home)).toBe(null);
  expect([L.turnSeason(db, home, seasonNow(db, home)), L.lookOf(db, home.party[0])]).toEqual([false, '']);
});

test('게노세크트: 지닌 카세트 넷이 모습을 정하고, 빼면 돌아온다', () => {
  const look = (slug) => [L.lookOf(db, mon('649', { heldItem: slug })), L.lookKo(db, mon('649', { heldItem: slug }))];
  expect(['douse-drive', 'shock-drive', 'burn-drive', 'chill-drive'].map(look)).toEqual([['douse', '아쿠아카세트'], ['shock', '번개카세트'], ['burn', '블레이즈카세트'], ['chill', '프리즈카세트']]);
  expect([look(null), look('leftovers')]).toEqual([['', '게노세크트의 모습'], ['', '게노세크트의 모습']]);
});

test('비추는거울: 토네로스·볼트로스·랜드로스만 두 모습을 오가고, 잃은 HP와 별명은 그대로다', () => {
  for (const key of ['641', '642', '645']) {
    const m = mon(key, {}, 50);
    const rs = eastern([m]);
    m.hp -= 7;
    for (const to of [`${key}-therian`, key]) {
      const res = useRevealGlass(east, rs, m);
      expect([res.ok, m.key, m.maxHp - m.hp, m.ability], to).toEqual([true, to, 7, expect.any(String)]);
      expect([...species[to].abilities, species[to].hiddenAbility], to).toContain(m.ability);
      expect([m.nickname, m.maxHp], to).toEqual([species[to].nameKo, m.stats.hp]);
    }
    m.hp = 0;
    expect(useRevealGlass(east, rs, m)).toEqual({ ok: false, msg: '기절한 포켓몬에게는 쓸 수 없어요' });
    Object.assign(m, { hp: 1 });
    rs.activeBattle = { outcome: null };
    expect(useRevealGlass(east, rs, m)).toEqual({ ok: false, msg: '배틀이 끝난 뒤에 할 수 있어요' });
    expect(m.key).toBe(key);
  }
  for (const key of ['479', '492', '487', '646', '25']) {
    const m = mon(key);
    const before = structuredClone(m);
    expect(useRevealGlass(east, eastern([m]), m), key).toEqual({ ok: false, msg: '써도 효과가 없어요' });
    expect(m, key).toEqual(before);
  }
});

test('큐레무: 유전자쐐기로 합치면 그 용의 모습과 기술이 되고, 나누면 둘 다 처음 그대로다', () => {
  for (const [dragon, key, pair] of [['643', '646-white', ['fusion-flare', 'ice-burn']], ['644', '646-black', ['fusion-bolt', 'freeze-shock']]]) {
    const kyurem = mon('646', { nickname: '얼음이' }, 70);
    kyurem.moves = ['scary-face', 'glaciate', 'dragon-pulse', 'slash'].map((slug) => ({ slug, pp: 3, maxPp: db.moves[slug].pp }));
    const partner = mon(dragon, { happiness: 123, heldItem: 'leftovers' }, 70);
    const rs = eastern([kyurem, partner]);
    const before = structuredClone([kyurem, partner]);
    expect(formsOf(east, kyurem).map((f) => f.key)).toEqual(['646', '646-white', '646-black']);
    expect(fuse(east, rs, kyurem, partner).ok, key).toBe(true);
    expect([rs.party.length, kyurem.key, kyurem.nickname, kyurem.ability, rs.unova.fusion], key).toEqual([1, key, '얼음이', species[key].abilities[0], before[1]]);
    expect(kyurem.moves.map((m) => m.slug), key).toEqual([...pair, 'dragon-pulse', 'slash']);
    expect(kyurem.moves.every((m) => m.pp <= 3), key).toBe(true);
    expect(unfuse(east, rs, kyurem).ok, key).toBe(true);
    expect([rs.party, rs.unova.fusion], key).toEqual([before, null]);
  }
});

test('케르디오: 신비의칼을 배우면 각오의 모습, 덮어쓰거나 잊으면 그 자리에서 돌아온다', () => {
  const m = mon('647', {}, 50);
  m.moves = ['aqua-jet', 'double-kick'].map((slug) => ({ slug, pp: 10, maxPp: 10 }));
  learnOrReplaceMove(db, m, 'secret-sword', null);
  expect(m.key).toBe('647-resolute');
  learnOrReplaceMove(db, m, 'surf', m.moves.findIndex((x) => x.slug === 'secret-sword'));
  expect(m.key).toBe('647');
  learnOrReplaceMove(db, m, 'secret-sword', null);
  expect(m.key).toBe('647-resolute');
  const rs = eastern([m]);
  forgetMove(rs, 0, 'secret-sword');
  expect([m.key, m.moves.some((x) => x.slug === 'secret-sword')]).toEqual(['647', false]);
});

test('다른 지방의 폼도 같은 길로 바뀐다: 잃은 HP는 그대로, 쓰러진 채면 쓰러진 채', () => {
  for (const [from, to] of [['479', 'rotom-heat'], ['492', 'shaymin-sky'], ['487', '487-origin']]) {
    const m = mon(from, {}, 50);
    m.hp -= 5;
    changeForm(db, save({ party: [m] }), m, to);
    expect([m.key, m.maxHp - m.hp, m.maxHp], to).toEqual([to, 5, m.stats.hp]);
    m.hp = 0;
    changeForm(db, save({ party: [m] }), m, from);
    expect([m.key, m.hp], from).toEqual([from, 0]);
  }
});

test('저장: 괄호가 붙은 옛 이름은 원래 이름으로, 별명은 그대로, 망가진 모습은 버린다', () => {
  const party = [['422', '깝질무(서쪽바다)'], ['rotom-frost', '로토무(프로스트로토무)'], ['487', '기라티나(어나더폼)'], ['422', '바다(친구)']].map(([key, nickname]) => mon(key, { nickname }));
  party[3].look = 7;
  const rs = normalizeRegionState({ party, looksSeen: { 201: ['', 'b', 'b', 5], x: 'y' }, pokedexSeen: ['422'] });
  expect(rs.party.map((m) => m.nickname)).toEqual(['깝질무', '로토무', '기라티나', '바다(친구)']);
  expect(rs.party[3].look).toBeUndefined();
  expect(rs.looksSeen).toEqual({ 201: ['', 'b'] });
  // 모습을 적기 전에 만난 종은 기본 모습을 본 것으로 친다.
  expect(L.seenLooks(db, rs, '422')).toEqual(['']);
  L.seeMon(db, rs, mon('422', { look: 'east' }));
  expect(L.seenLooks(db, rs, '422')).toEqual(['', 'east']);
  const none = save();
  L.catchMon(db, none, mon('413-trash'));
  expect(none.pokedexCaught).toEqual(expect.arrayContaining(['413', '413-trash']));
  expect(L.seenLooks(db, none, '413')).toEqual(['413-trash']);
});

/* ------------------------------------------------------------------ */
const base = `http://127.0.0.1:${process.env.PK_PORT || '4173'}`;
const SHOTS = process.env.PK_SHOTS_DIR || '';
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
const snap = async (page, name) => { if (SHOTS) await page.screenshot({ path: `${SHOTS}/looks-${name}.png` }); };

async function open(page, extra) {
  await page.goto(`${base}/v2/games/pokemon/data/regions.json`);
  await page.addStyleTag({ url: '/v2/style.css' });
  await page.evaluate(async (extra) => {
    window.__pkFastAnim = true;
    document.body.innerHTML = '<div class="game-host"></div><div id="toast" hidden></div>';
    const { mount } = await import('/v2/games/pokemon/main.mjs');
    const { createMon } = await import('/v2/games/pokemon/engine/pokemon.mjs');
    await mount(document.querySelector('.game-host'), { store: { key: 'dc-game:pokemon:looks', set() {} }, points: { balance: () => 500, spend: () => true } });
    const d = window.__pkDebug;
    const s = d.getState();
    const ids = d.getDb().story.stages.map((x) => x.id);
    s.currentRegion = 'sinnoh';
    const { party, ...rest } = extra;
    Object.assign(s.regions.sinnoh, {
      started: true, playerName: '가나다', starterKey: '387', starterSlug: 'turtwig', completedStages: ids.slice(0, ids.indexOf('ch02_jubilife') + 1), stageId: 'ch02_jubilife',
      stageProgress: { dialogueIdx: 100, afterDialogueIdx: 100, trainerIdx: 100 }, bag: {}, party: party.map(([key, level, more]) => Object.assign(createMon(d.getDb(), key, level, { shiny: false }), more)),
    }, rest);
    await d.setState(s);
  }, extra);
}
const src = (loc) => loc.evaluate((img) => img.src.replace(/^.*\/assets\//, '').replace(/\?.*$/, ''));

test('화면: 도감의 모습 칸 — 본 모습만 고를 수 있고, 도롱마담은 타입과 종족값이 따라 바뀐다', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 860 });
  await open(page, { party: [['25', 20, { gender: 'f' }]], pokedexSeen: ['25', '412', '413', '422', '201', '413-trash'], pokedexCaught: ['413', '413-trash'],
    looksSeen: { 412: ['', 'sandy'], 413: ['', '413-trash'], 422: ['east'], 201: ['', 'b', 'c', 'z', 'exc'] } });
  await openFromMenu(page, 'pokedex');
  const pick = async (key) => { await page.locator(`[data-pk-dex-key="${key}"]`).click(); };
  const big = page.locator('.pk-dexx-portrait .pk-dexx-big');
  await pick('412');
  await expect(page.locator('.pk-dexx-look')).toHaveCount(3);
  await expect(page.locator('.pk-dexx-look:disabled')).toHaveCount(1);
  await page.locator('[data-pk-dex-look="sandy"]').click();
  expect(await src(big)).toBe('pokemon/front/412_sandy.png');
  await snap(page, 'dex-burmy');
  await pick('413');
  await expect(page.locator('.pk-dexx-stats')).toContainText('59');
  await page.locator('[data-pk-dex-look="413-trash"]').click();
  await expect(page.locator('.pk-dexx-facts')).toContainText('강철');
  await snap(page, 'dex-wormadam');
  await pick('422');
  expect(await src(big)).toBe('pokemon/front/422_east.png');
  await pick('201');
  await expect(page.locator('.pk-dexx-look')).toHaveCount(28);
  await expect(page.locator('.pk-dexx-look:not(:disabled)')).toHaveText(['A', 'B', 'C', 'Z', '!']);
  await snap(page, 'dex-unown');
  await page.setViewportSize({ width: 390, height: 780 });
  await snap(page, 'dex-unown-390');
  const over = await page.evaluate(() => document.querySelector('.pk-dexx-detail').scrollWidth - document.querySelector('.pk-dexx-detail').clientWidth);
  expect(over).toBeLessThanOrEqual(0);
});

test('화면: 배틀·파티·상세에 그 모습의 그림이 나온다', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 860 });
  await open(page, { party: [['25', 40, { gender: 'f' }], ['422', 20, { look: 'east' }], ['201', 25, { look: 'que' }], ['413-sandy', 30, {}], ['493', 80, { heldItem: 'flame-plate' }], ['398', 40, { gender: 'f', shiny: true }]] });
  await page.evaluate(async () => {
    const d = window.__pkDebug;
    const { createBattle } = await import('/v2/games/pokemon/engine/battle.mjs');
    const { createMon } = await import('/v2/games/pokemon/engine/pokemon.mjs');
    const s = d.getState();
    const rs = s.regions.sinnoh;
    rs.activeBattle = createBattle(d.getDb(), { kind: 'wild', regionState: rs, wildMon: Object.assign(createMon(d.getDb(), '423', 30, { shiny: true }), { look: 'east' }) });
    await d.setState(s);
  });
  await expect(page.locator('.pk-stage.is-battle')).toBeVisible();
  const shown = () => page.evaluate(() => [...document.querySelectorAll('.pk-stage img')].map((i) => i.src).filter((s) => /pokemon\/(front|back)/.test(s)).map((s) => s.replace(/^.*\/pokemon\/(front|back)/, '$1').replace(/\?.*$/, '')));
  await expect.poll(shown).toEqual(expect.arrayContaining(['front/423_east_shiny.png', 'back/25_female.png']));
  await snap(page, 'battle');
  await page.evaluate(async () => { const s = window.__pkDebug.getState(); s.regions.sinnoh.activeBattle = null; await window.__pkDebug.setState(s); });
  await openFromMenu(page, 'party');
  const icons = () => page.evaluate(() => [...document.querySelectorAll('.pk-modal img')].map((i) => i.src).filter((s) => /pokemon\/box/.test(s)).map((s) => s.replace(/^.*\/box\//, '').replace(/\?.*$/, '')));
  await expect.poll(icons).toEqual(expect.arrayContaining(['422_east.png', '201_que.png', 'wormadam_sandy.png']));
  await snap(page, 'party');
});

for (const [side, name] of [['enemy', '상대의'], ['player', '내']]) test(`화면: ${name} 일루전 — 그림·이름·성별·이로치는 둔갑한 모습, 맞아서 풀리는 글이 나올 때 함께 본모습으로 돌아온다`, async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 860 });
  await open(page, { party: [['143', 60, {}]] });
  await page.evaluate(async (side) => {
    const d = window.__pkDebug;
    const { createBattle } = await import('/v2/games/pokemon/engine/battle.mjs');
    const { createMon } = await import('/v2/games/pokemon/engine/pokemon.mjs');
    const mk = (key, moves, more) => Object.assign(createMon(d.getDb(), key, 60, { shiny: false }), { moves: [{ slug: moves, pp: 9, maxPp: 9 }] }, more);
    const fox = [mk('571', 'splash', { ability: 'illusion', gender: 'm', heldItem: null }), mk('25', 'splash', { shiny: true, gender: 'f', nickname: '번개콩' })];
    const hitter = [mk('143', 'tackle', { ability: null, gender: 'm', nickname: '곰이' })];
    const s = d.getState();
    const rs = s.regions.sinnoh;
    rs.party = side === 'player' ? fox : hitter;
    rs.activeBattle = createBattle(d.getDb(), { kind: 'trainer', regionState: rs, enemyTrainer: { id: 'x', nameKo: '검사원', team: [] }, enemyTeam: side === 'player' ? hitter : fox });
    await d.setState(s);
  }, side);
  const hud = page.locator(`.pk-hud-${side}`);
  const now = () => page.evaluate((side) => {
    const card = document.querySelector(`.pk-hud-${side}`);
    const at = side === 'enemy' ? 'front' : 'back';
    return {
      pic: [...document.querySelectorAll('.pk-stage img')].map((i) => i.src).filter((s) => s.includes(`pokemon/${at}/`)).map((s) => s.replace(/^.*\/(front|back)\//, '').replace(/\?.*$/, '')),
      name: card.querySelector('.pk-hud-name').textContent, gender: card.querySelector('.pk-hud-gender').textContent, star: !card.querySelector('.pk-hud-shiny').hidden,
    };
  }, side);
  const guise = { pic: [expect.stringMatching(/^25\w*_shiny\.png$/)], name: '번개콩', gender: '♀', star: true };
  const real = { pic: ['571.png'], name: '조로아크', gender: '♂', star: false };
  await expect(hud).toBeVisible();
  await expect.poll(now).toEqual(guise);
  // What the card says while the lines of the turn go by: never the real name before the line that tells it.
  await page.evaluate((side) => {
    const card = document.querySelector(`.pk-hud-${side} .pk-hud-name`);
    window.__seen = [];
    const note = () => window.__seen.push([card.textContent, document.querySelector('.pk-dialogue-text').textContent.includes('일루전이 풀렸다')]);
    window.__pkFastAnim = false; // the lines play one by one, as for a player
    new MutationObserver(note).observe(document.querySelector('.game-host'), { subtree: true, childList: true, characterData: true });
  }, side);
  await page.locator('.pk-cmd-fight').click();
  await page.locator('.pk-move-btn').first().click();
  await expect.poll(now, { timeout: 15000 }).toEqual(real);
  const seen = await page.evaluate(() => window.__seen);
  const first = seen.findIndex(([, told]) => told);
  expect(first).toBeGreaterThan(-1);
  expect(seen.slice(0, first).map(([name]) => name).filter((name) => name !== '번개콩')).toEqual([]);
  await snap(page, `illusion-${side}`);
});
