/**
 * Unova put together (Wave 3): everything the region shows is there and can be reached. The first half is read without a page: the map, the card, the Pokédex,
 * the medals, and every button of every place. The second half is the screens themselves: each facility opens from the board and closes by its × or Escape.
 */
import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { createBattle, stepBattle } from '../../public/v2/games/pokemon/engine/battle.mjs';
import { claimMedals, medalCount, medalRows, RULE_NAMES } from '../../public/v2/games/pokemon/engine/medals.mjs';
import { createMon } from '../../public/v2/games/pokemon/engine/pokemon.mjs';
import { hasFeature, regionRule, useRegion } from '../../public/v2/games/pokemon/engine/region.mjs';
import * as rotation from '../../public/v2/games/pokemon/engine/rotation.mjs';
import { createEmptyRegionState, normalizeRegionState } from '../../public/v2/games/pokemon/engine/state.mjs';
import { getTownForStage } from '../../public/v2/games/pokemon/engine/story.mjs';
import { habitatLines } from '../../public/v2/games/pokemon/ui/habitats.mjs';
import { brokenImages, expectNoOverflow, flyOnMap, gameData, mapWords, openFromMenu, openGame, openPlace, othersOf, patchState, readState, turnMap } from './games-kit.mjs';

const shared = Object.fromEntries(['pokedex', 'moves', 'abilities', 'items'].map((name) => [name, gameData(name)]));
const db = {
  ...shared, region: gameData('regions').find((r) => r.id === 'unova'), rules: { ...gameData('rules'), ...gameData('unova_rules') }, story: gameData('unova_story'), world: gameData('unova_world'),
  facilities: gameData('unova_facilities'), rematches: gameData('unova_rematches'), frontier: { ...gameData('frontier'), ...gameData('unova_frontier') },
};
const map = gameData('unova_map_info');
const STAGES = db.story.stages.map((s) => s.id);
const BADGES = db.rules.badges.map((b) => b.id);
const HMS = db.rules.hms.map((h) => h.id);
const DEX = shared.pokedex.dexes.unova.map(String);
const EXEMPT = ['494', '647', '648', '649'];
const BENGA = ['un_pg_benga_black', 'un_pg_benga_white'];
const DONE = { dialogueIdx: 999, afterDialogueIdx: 999, trainerIdx: 999, bossDone: true, rivalDone: true, wildBossDone: true };
const KEYS = { blackCity: true, whiteForest: true };
const reread = (rs) => normalizeRegionState(JSON.parse(JSON.stringify(rs)), 'unova');
/** Everything behind the player, as a save read back. */
const save = (over = {}) => reread({
  ...createEmptyRegionState('unova'), started: true, variant: 'black2', playerName: '지수', starterKey: '495', starterSlug: 'snivy', completedStages: STAGES, badges: BADGES, hms: HMS,
  stageId: 'un_tw_castelia', stageProgress: DONE, championCleared: true, nationalDex: true, party: [createMon(db, '495', 60)], unova: { keys: KEYS }, ...over,
});
const source = (file) => readFileSync(new URL(`../../public/v2/games/pokemon/${file}`, import.meta.url), 'utf8');

test.afterEach(() => useRegion(null));

/* ------------------------------------------------------------------ read without a page */

test('등록: 기능 스물두 가지가 켜져 있고 정식 공개되었으며, 나무열매 밭은 하나에 없다', () => {
  // L-121: `playable` was false until Wave 5 opened the region.
  expect(db.region).toMatchObject({ playable: true, status: '플레이 가능', files: ['facilities', 'gym_puzzles', 'frontier', 'pwt'] });
  expect(db.region.features).toHaveLength(22);
  expect(hasFeature(db, 'berries')).toBe(false);
  for (const id of othersOf('unova')) for (const own of ['seasons', 'formChange', 'hiddenGrotto', 'pwt', 'infinityTower', 'joinAvenue', 'medalRally']) expect(gameData('regions').find((r) => r.id === id).features, `${id} ${own}`).not.toContain(own);
});

test('타운맵: 93곳이 점 81개에 서고 공중날기는 24곳이며, 쪽이 나뉘지 않고 설명이 모두 있다', () => {
  const all = [...map.places, ...map.terrain];
  expect([map.places.length, map.terrain.length, new Set(all.map((p) => p.id)).size]).toEqual([24, 69, 93]);
  expect(new Set(all.map((p) => String(p.rect))).size).toBe(81);
  expect([db.world.config.mapPages, map.pages]).toEqual([undefined, undefined]);
  const fly = map.places.filter((p) => p.flyable).map((p) => p.id);
  expect(fly).toHaveLength(24);
  expect(fly.sort()).toEqual(db.rules.flyLocations.map((f) => f.id).sort());
  const { width, height } = map.image;
  expect(all.filter(({ rect: [x, y, w, h] }) => x < 0 || y < 0 || x + w > width || y + h > height).map((p) => p.id)).toEqual([]);
  // Sixty-nine of them once said `TODO`, on the screen, and nothing noticed.
  expect(all.filter((p) => !/[가-힣]/.test(p.summaryKo || '') || /TODO|FIXME/.test(p.summaryKo) || p.summaryKo.length > 56).map((p) => p.id)).toEqual([]);
  // The two cities of the story: one above the other, never one on top of the other.
  const [black, white] = ['BLACK_CITY', 'WHITE_FOREST'].map((id) => map.places.find((p) => p.id === id).rect);
  expect(black[1] + black[3] <= white[1] || white[1] + white[3] <= black[1]).toBe(true);
});

test('도감 301칸: 어느 갈래의 저장에서도 "미발견"인 종이 하나도 없다', () => {
  expect([DEX.length, DEX.filter((key) => !EXEMPT.includes(key)).length, db.world.config.dexStart]).toEqual([301, 297, 0]);
  for (const variant of ['black2', 'white2']) {
    const rs = save({ variant });
    const lines = DEX.map((key) => [key, habitatLines(db, rs, key)]);
    expect(lines.filter(([, l]) => !l.length || l.join().includes('미발견')).map(([key]) => key), variant).toEqual([]);
  }
});

test('트레이너 카드: 별 다섯은 저마다 제 일을 마쳐야 켜진다', () => {
  const stars = db.world.config.cardStars;
  expect(stars.map((s) => s.id)).toEqual(['clear', 'dex', 'pwt', 'tower', 'medal']);
  const on = (rs, rule) => Boolean(regionRule(db, rs, rule));
  const half = Math.ceil(db.facilities.medals.list.length / 2);
  const ids = db.facilities.medals.list.map(([id]) => String(id));
  const fresh = save({ completedStages: STAGES.filter((id) => !BENGA.includes(id)), unova: {} });
  expect(['pwtChampion', 'bengaBeaten', 'medalHalf'].filter((rule) => on(fresh, rule))).toEqual([]);
  expect([on(save({ unova: { medals: ids.slice(0, half - 1) } }), 'medalHalf'), on(save({ unova: { medals: ids.slice(0, half) } }), 'medalHalf')]).toEqual([false, true]);
  expect(on(save({ unova: { pwt: { wins: { champions: 1 } } } }), 'pwtChampion')).toBe(true);
  for (const tower of [{ black: 10 }, { white: 10 }]) expect(on(save({ completedStages: fresh.completedStages, unova: { tower } }), 'bengaBeaten')).toBe(true);
  expect(['clear', 'dex'].map((id) => stars.find((s) => s.id === id).rule)).toEqual(['championCleared', 'dexComplete']);
});

test('배틀 폼: 스텝폼과 달마모드로 싸워 이겨도 파티에는 본디 모습과 능력치가 남는다', () => {
  for (const [key, form, move, ability] of [['648', '648-pirouette', 'relic-song', 'serene-grace'], ['555', '555-zen', 'splash', 'zen-mode']]) {
    const mon = createMon(db, key, 60, { moves: [move, 'flamethrower'], ability });
    if (key === '555') mon.hp = Math.floor(mon.maxHp / 3);
    const rs = save({ party: [mon] });
    const own = structuredClone(rs.party[0].stats);
    const battle = createBattle(db, { kind: 'wild', wildMon: createMon(db, '504', 5, { moves: ['splash'] }), regionState: rs });
    const [me, foe] = [battle.playerSide.team[0], battle.enemySide.team[0]];
    Object.assign(foe, { maxHp: 9999, hp: 9999 });
    stepBattle(db, battle, { type: 'move', moveIdx: 0 }, rs);
    expect([me.looksKey, Boolean(me.preForm)], key).toEqual([form, true]);
    expect([rs.party[0].key, rs.party[0].stats], `${key}: 배틀 중`).toEqual([key, own]);
    for (let turn = 0; turn < 20 && !battle.outcome; turn += 1) {
      Object.assign(foe, { hp: 1, status: 'slp', sleepTurns: 9 });
      stepBattle(db, battle, { type: 'move', moveIdx: 1 }, rs);
    }
    expect(battle.outcome, key).toBe('win');
    const after = reread(rs).party[0];
    expect([after.key, after.preForm, after.level > 60 || after.stats.atk === own.atk], `${key}: 이긴 뒤`).toEqual([key, undefined, true]);
  }
});

/* ---- a few at a time: the dome, the cruise, the lost phone ---- */

/** Beats everybody of the list that stands, as often as `lists` are drawn. */
function beatLists(rs, id, lists) {
  const seen = new Set();
  for (let i = 0; i < lists; i += 1) {
    expect(rotation.newRotation(db, rs, id, 7919 * (i + 1))).toEqual({ ok: true });
    const { teams } = rotation.rotationList(db, rs, id);
    for (const [at, { team }] of teams.entries()) {
      expect(rotation.rotationBlock(db, rs, id, team.id)).toBe('');
      const battle = rotation.rotationOptions(db, rs, id, team.id);
      expect(rotation.finishRotation(db, rs, battle, 'win').all).toBe(at === teams.length - 1);
      seen.add(team.id);
    }
  }
  return seen.size;
}

test('스포츠 돔과 로열하나호: 잠긴 까닭을 말하고, 여섯·다섯 명씩 겨루며, 되풀이하면 모두를 만난다', () => {
  for (const [id, size, gym, total] of [['dome', 6, 'un_gym_nimbasa', 132], ['cruise', 5, 'un_gym_castelia', 20]]) {
    const before = save({ completedStages: STAGES.slice(0, STAGES.indexOf(gym)), championCleared: false });
    expect(rotation.rotationLock(db, before, id)).toMatch(/체육관을 이기면 열려요$/);
    expect(rotation.newRotation(db, before, id, 1).ok).toBe(false);
    const rs = save();
    expect(rotation.rotationLock(db, rs, id)).toBe('');
    rotation.newRotation(db, rs, id, 11);
    const { teams } = rotation.rotationList(db, rs, id);
    expect(teams).toHaveLength(size);
    // Read again it is the same list, and a loss takes nobody off it.
    expect(rotation.rotationList(db, reread(rs), id).teams.map((t) => t.team.id)).toEqual(teams.map((t) => t.team.id));
    rotation.finishRotation(db, rs, rotation.rotationOptions(db, rs, id, teams[0].team.id), 'loss');
    expect(rotation.rotationList(db, rs, id)).toMatchObject({ won: 0, all: false });
    // Nobody twice before everybody came once.
    const people = save();
    expect(beatLists(people, id, Math.ceil(total / size))).toBe(total);
  }
});

test('로열하나호: 전당에 오르기 전에는 처음 만나는 열 명뿐이고, 한 항해에 같은 사람이 두 번 타지 않는다', () => {
  const before = { completedStages: STAGES.slice(0, STAGES.indexOf('un_pg_homecoming')), championCleared: false };
  for (const [over, levels] of [[before, [16, 18]], [{}, [16, 63]]]) {
    const met = new Set();
    for (let seed = 1; seed <= 60; seed += 1) {
      const rs = save(over);
      expect(rotation.newRotation(db, rs, 'cruise', seed * 7919)).toEqual({ ok: true });
      const { teams } = rotation.rotationList(db, rs, 'cruise');
      expect(new Set(teams.map((t) => t.team.nameKo)).size, `${seed}`).toBe(5);
      for (const { team } of teams) for (const mon of team.party) met.add(mon.level);
    }
    expect([Math.min(...met), Math.max(...met)]).toEqual(levels);
  }
});

test('잊은 물건: 배틀 세 번마다 전화가 오고, 여덟 명을 이기면 주인에게 돌려준다. 상대는 주인공에 따라 다르다', () => {
  const owners = [];
  for (const playerGender of ['male', 'female']) {
    let rs = save({ playerGender });
    const phase = () => rotation.lostState(db, rs).phase;
    expect(phase()).toBe('ring');
    expect([rotation.pickUpLost(db, rs), rotation.pickUpLost(db, rs)]).toEqual([true, false]);
    for (let n = 0; n < 8; n += 1) {
      expect([phase(), rotation.lostBattles(db, rs, 2), phase()], `${n}`).toEqual(['wait', null, 'wait']);
      expect(rotation.lostBattles(db, rs, 1)?.length, `${n}`).toBeGreaterThan(0);
      rs = reread(rs);
      expect(phase(), `${n}`).toBe('fight');
      const battle = rotation.lostOptions(db, rs);
      expect(rotation.lostBlock(db, rs, battle.enemyTrainer.id)).toBe('');
      rotation.finishLost(db, rs, battle, 'loss');
      expect(phase(), `${n}: 져도 기다린다`).toBe('fight');
      rotation.finishLost(db, rs, battle, 'win');
    }
    expect([phase(), rotation.giveLostBack(db, rs), phase(), rs.bag['dropped-item']]).toEqual(['meet', true, 'done', undefined]);
    owners.push(rotation.ownerOf(db, rs).nameKo);
  }
  expect(owners).toEqual(['루리', '철권']);
});

/* ---- the medals ---- */

test('메달 176개: 세는 곳이 없는 메달도, 있는 것보다 많이 바라는 메달도 없다', () => {
  const { list, groups } = db.facilities.medals;
  expect([list.length, new Set(list.map(([id]) => id)).size, groups.length]).toEqual([176, 176, 5]);
  const rules = list.map(([id, , , group, rule, need]) => { const at = rule.indexOf(':'); return { id, group, rule, need, name: at < 0 ? rule : rule.slice(0, at), arg: at < 0 ? '' : rule.slice(at + 1) }; });
  expect(rules.filter((r) => !RULE_NAMES.includes(r.name)).map((r) => r.id)).toEqual([]);
  // Whoever counts writes the name of the count itself; only the tower puts it together.
  const office = source('engine/medals.mjs');
  const writers = [office.slice(office.indexOf('what nothing else remembers')), ...['engine/region_unova.mjs', 'ui/medals.mjs', 'engine/avenue.mjs', 'engine/infinity_tower.mjs'].map(source)].join('\n');
  const tower = ['all', 'few', 'fast'].flatMap((word) => (writers.includes(`\`${word}\${level}\``) ? [`${word}Low`, `${word}High`] : []));
  expect(tower).toHaveLength(6);
  expect(rules.filter((r) => r.name === 'count' && !r.arg.startsWith('league_') && !writers.includes(`'${r.arg}'`) && !tower.includes(r.arg)).map((r) => r.arg)).toEqual([]);

  const items = Object.values(db.world.routeItems);
  const listed = (name) => [db.rematches[name]].flat().flatMap((part) => part.teams).length;
  const size = (ids) => new Set(ids).size;
  const have = {
    medals: list.length - 1, stages: STAGES.length, places: size(Object.values(db.world.stageToMapId)), seen: DEX.length, caught: DEX.length, scenes: db.facilities.memoryLink.scenes.length,
    hidden: size(items.flatMap((i) => i.hidden || []).map((e) => e.id)), picked: size(items.flatMap((i) => i.field || []).map((e) => e.id)), hollows: db.facilities.hiddenHollows.places.length,
    national: Object.values(gameData('pokedex').species).filter((s) => s.dexId <= 649 && String(s.key) === String(s.dexId)).length, boxed: createEmptyRegionState('unova').boxes.flat().length,
  };
  const supply = ({ name, arg, group }) => have[name] ?? ({
    wonOf: () => listed(arg), group: () => rules.filter((r) => r.group === group && r.rule !== `group:${arg}`).length, placesOf: () => arg.split('|').filter((id) => STAGES.includes(id)).length,
    cups: () => gameData('unova_pwt').types.length, tower: () => db.facilities.tower.areas.length, cup: () => (gameData('unova_pwt').contests.some((c) => c.id === arg) ? 1 : 0),
    stage: () => Number(STAGES.includes(arg)), place: () => Number(STAGES.includes(arg)), have: () => Number(arg.split('|').some((key) => DEX.includes(key))), ruins: () => 4,
  }[name]?.() ?? Infinity);
  expect(rules.filter((r) => supply(r) < r.need).map((r) => `${r.id} ${r.rule} ${supply(r)}/${r.need}`)).toEqual([]);
});

test('메달 176개: 돔 서른 명, 배 열 명, 전화 여덟 번까지 마친 저장은 메달사무국에서 한 번에 모두 받는다', () => {
  const pwt = gameData('unova_pwt');
  const typeOf = (type) => DEX.find((key) => shared.pokedex.species[key].types.includes(type));
  const types = [...new Set(DEX.flatMap((key) => shared.pokedex.species[key].types))].filter((type) => type !== 'fairy');
  const items = Object.values(db.world.routeItems);
  const counted = db.facilities.medals.list.filter(([, , , , rule]) => rule.startsWith('count:') && !rule.startsWith('count:league_'));
  const national = Object.keys(shared.pokedex.species).filter((key) => Number(key) <= 649);
  const rs = save({
    visitedLocations: [...new Set(Object.values(db.world.stageToMapId))], collectedItems: items.flatMap((i) => i.field || []).map((e) => e.id), collectedHiddenItems: items.flatMap((i) => i.hidden || []).map((e) => e.id),
    pokedexSeen: national, pokedexCaught: national, frontier: { best: { subway: 21 } },
    party: [Object.assign(createMon(db, '495', 60, { shiny: true }), { pokerus: 0x14 })],
    boxes: Array.from({ length: 18 }, (_, b) => Array.from({ length: 30 }, (__, i) => ({ ...createMon(db, '504', 5), uid: `box-${b}-${i}` }))),
    hallOfFame: [...types.map((type) => ({ party: [{ key: typeOf(type) }, { key: typeOf(type) }] })), { party: [{ key: '497' }] }],
    unova: {
      keys: KEYS, joinAvenue: { rank: 1, nameKo: '봄날거리' }, pokestarDone: true, tower: { black: 10, white: 10 }, abyssal: { floors: ['1', '2', '3', '4'] },
      hiddenHollows: Object.fromEntries(db.facilities.hiddenHollows.places.map((p) => [p.id, { visits: 1 }])),
      pwt: { wins: Object.fromEntries([...pwt.contests.map((c) => [c.id, 1]), ...pwt.types.map((t) => [`type:${t.id ?? t}`, 1])]) },
      medalCounts: Object.fromEntries(counted.map(([, , , , rule, need]) => [rule.slice(6), need]).sort((a, b) => a[1] - b[1])),
    },
  });
  const stateOf = (id) => medalRows(db, rs).find((row) => row.id === id).state;
  expect(['131', '132', '181'].map(stateOf)).toEqual(['open', 'open', 'open']);
  beatLists(rs, 'dome', 5);
  beatLists(rs, 'cruise', 2);
  rotation.pickUpLost(db, rs);
  for (let n = 0; n < 8; n += 1) {
    rotation.lostBattles(db, rs, 3);
    rotation.finishLost(db, rs, rotation.lostOptions(db, rs), 'win');
  }
  expect(['131', '132', '181'].map(stateOf)).toEqual(['ready', 'ready', 'ready']);
  const given = claimMedals(db, rs);
  expect(medalRows(db, rs).filter((row) => row.state !== 'got').map((row) => `${row.id} ${row.nameKo} ${row.have}/${row.need}`)).toEqual([]);
  expect([given.length, medalCount(db, reread(rs))]).toEqual([176, { got: 176, total: 176, ready: 0 }]);
});

/* ---- the buttons ---- */

/** Where each window stands, and the name of the window. */
const WINDOWS = [
  ['un_tw_castelia', 'name_rater', 'town-house'], ['un_tw_castelia', 'castelia_ice', 'town-house'], ['un_tw_undella', 'relic_collector', 'town-house'], ['un_tw_mistralton', 'move_reminder', 'town-house'],
  ['un_shopping_mall', 'dept_store', 'dept-store'], ['un_tw_driftveil', 'shard_driftveil', 'move-tutor'], ['un_medal_office', 'medalRally', 'medals'], ['un_join_avenue', 'joinAvenue', 'avenue'],
  ['un_pwt', 'pwt', 'pwt'], ['un_sports_dome', 'rotation:dome', 'dome'], ['un_royal_unova', 'rotation:cruise', 'cruise'], ['un_tw_nimbasa', 'lost_item', 'lost_item'],
  ['un_tw_nimbasa', 'frontier', 'frontier'], ['un_black_tower', 'infinityTower', 'infinity-tower'], ['un_white_treehollow', 'infinityTower', 'infinity-tower'], ['un_pokestar_studios', 'film_studio', 'film-studio'],
  ['un_rt005', 'hollow_02', 'hollow'], ['un_plasma_frigate', 'plasma_frigate', 'dungeon-puzzle-ship'], ['un_abyssal_ruins', 'abyssal_ruins', 'dungeon-puzzle-ruins'], ['un_tw_nacrene', 'fossil', 'fossil'],
];

test('시설 단추: 187곳 어디에서든 보이는 단추마다 여는 곳이 있고, 시설 목록의 것은 모두 어딘가에 단추로 선다', async () => {
  const main = source('main.mjs');
  const fileOf = Object.fromEntries([...main.matchAll(/import \{([^}]*)\} from '\.\/(ui\/\w+\.mjs)'/g)].flatMap(([, names, file]) => names.split(',').map((name) => [name.trim(), file])));
  const own = [...main.match(/const FEATURES = \[[\s\S]*?\n\];/)[0].matchAll(/\['(\w+)', (\w+)\]/g)].filter(([, id]) => hasFeature(db, id)).map(([, , create]) => create);
  const opensItself = new Set([...main.match(/function handleOpenFacility[\s\S]*?\n  \}\n/)[0].matchAll(/case '([\w-]+)'/g)].map(([, id]) => id));
  const makers = await Promise.all(['createTrainersFeature', 'createExchangeFeature', 'createGiftsFeature', ...own].map(async (name) => (await import(`../../public/v2/games/pokemon/${fileOf[name]}`))[name]));
  const real = globalThis.document;
  globalThis.document = { getElementById: () => ({}) }; // the style sheets are there already; nothing is drawn
  try {
    useRegion(db);
    let rs = null;
    const ctx = {
      db, rs: () => rs, world: () => db.world, devOn: () => false, isBusy: () => false, persist: async () => {},
      townHere: () => (rs.currentFlyId ? db.world.towns.find((t) => t.mapId === rs.currentFlyId) : getTownForStage(db.world, rs.stageId)),
    };
    const features = makers.map((make) => make(ctx));
    const dead = [];
    const shown = new Map();
    for (const variant of ['black2', 'white2']) {
      rs = save({ variant });
      for (const id of STAGES) {
        rs.stageId = id;
        const rows = [...features.flatMap((f) => f.quick?.(rs) || []).map((row) => row.id), ...(ctx.townHere()?.facilities || [])];
        for (const row of rows) {
          if (!features.some((f) => f.facilities?.includes(row) || f.opens?.(row)) && !opensItself.has(row)) dead.push(`${id} ${row}`);
          shown.set(row, (shown.get(row) || new Set()).add(id));
        }
      }
    }
    expect(dead).toEqual([]);
    const { houses, hiddenHollows } = db.facilities;
    expect([...houses.map((h) => h.id), 'dept_store', 'lost_item', 'rotation:dome', 'rotation:cruise', 'daycare', 'fossil', 'lab'].filter((id) => !shown.has(id))).toEqual([]);
    expect([...shown.keys()].filter((id) => /^hollow_\d\d$/.test(id))).toHaveLength(hiddenHollows.places.length);
    expect(WINDOWS.filter(([stage, id]) => !shown.get(id)?.has(stage)).map(([stage, id]) => `${stage} ${id}`)).toEqual([]);
  } finally {
    if (real === undefined) delete globalThis.document;
    else globalThis.document = real;
  }
});

/* ------------------------------------------------------------------ on the screen */

async function openUnova(page, { key = 'dc-game:pokemon:unova-ui', points = 500 } = {}) {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !m.location().url.endsWith('favicon.ico')) errors.push(`${m.text()} ${m.location().url}`); });
  await page.route(/\/data\/regions\.json$/, (route) => route.fulfill({ contentType: 'application/json', body: JSON.stringify(gameData('regions').map((r) => (r.id === 'unova' ? { ...r, playable: true } : r))) }));
  await openGame(page, { key, points });
  /** Everything is behind the player but `open`, or (`until`) the story up to that place. */
  const at = (stageId, { until = null, open = null, party = [['497', 60], ['571', 60], ['646', 70]], ...more } = {}) => patchState(page, async (whole, [stage, ids, badges, hms, progress, team, over]) => {
    const { createEmptyRegionState, normalizeRegionState } = await import('/v2/games/pokemon/engine/state.mjs');
    const { createMon } = await import('/v2/games/pokemon/engine/pokemon.mjs');
    whole.currentRegion = 'unova';
    whole.regions.unova = normalizeRegionState({
      ...createEmptyRegionState('unova'), started: true, variant: 'black2', playerName: '지수', starterKey: '495', starterSlug: 'snivy', money: 50000, stageId: stage, completedStages: ids, badges, hms, stageProgress: progress,
      party: team.map(([k, level, opts]) => createMon(window.__pkDebug.getDb(), k, level, { shiny: false, ...opts })), ...over,
    }, 'unova');
  }, [stageId, until ? [...new Set([...STAGES.slice(0, STAGES.indexOf(until)), ...(open ? [] : [stageId])])] : STAGES.filter((id) => id !== open), BADGES, HMS, DONE, party,
    { championCleared: !until, nationalDex: !until, unova: { keys: KEYS }, ...more }]);
  return { errors, at, now: async () => (await readState(page)).regions.unova };
}
const shot = async (page, name) => { if (process.env.PK_SHOTS_DIR) await page.screenshot({ path: `${process.env.PK_SHOTS_DIR}/unova-ui-${name}.png` }); };
const windowOf = (page, name) => page.locator(`[data-pk-modal="${name}"]`).last();

test('지방 선택: 하나가 열려 배지 여덟 칸의 모험을 시작할 수 있고, 닫혀 있을 때는 준비 중이다', async ({ page }) => {
  const card = page.locator('[data-pk-modal="region-hub"] .pk-region-card', { hasText: db.region.nameKo });
  // L-121: since Wave 5 opened Unova, verify the locked state via a routed closed entry and the live open state from the real regions.json.
  await page.route(/\/data\/regions\.json$/, (route) => route.fulfill({ contentType: 'application/json', body: JSON.stringify(gameData('regions').map((r) => (r.id === 'unova' ? { ...r, playable: false, status: '준비중' } : r))) }));
  await openGame(page, { key: 'dc-game:pokemon:unova-ui-hub-closed' });
  await expect(card).toHaveClass(/is-locked/);
  await expect(card.getByRole('button')).toHaveText('준비 중');
  await expect(card.getByRole('button')).toBeDisabled();
  await page.unroute(/\/data\/regions\.json$/);
  await openGame(page, { key: 'dc-game:pokemon:unova-ui-hub' }); // the real regions.json: Unova is open
  await expect(card).toHaveClass(/is-active/);
  await expect(card).toContainText('0/8');
  await expect(card.getByRole('button')).toHaveText('하나 모험 시작');
  await expect(card.getByRole('button')).toBeEnabled();
  await shot(page, 'hub');
});

for (const [part, list] of [['앞', WINDOWS.slice(0, 10)], ['뒤', WINDOWS.slice(10)]]) {
  test(`시설(${part}): 단추로 열리고, 밖을 눌러도 남고, ×와 Escape로 닫힌다`, async ({ page }) => {
    test.setTimeout(90000);
    const { errors, at } = await openUnova(page);
    for (const [stage, id, name] of list) {
      await at(stage);
      for (const way of ['close', 'escape']) {
        await openPlace(page, id);
        const modal = windowOf(page, name);
        await expect(modal, `${stage} ${id}`).toBeVisible();
        expect(await brokenImages(page), id).toEqual([]);
        if (way === 'close') {
          await page.mouse.click(3, 3);
          await expect(modal, `${id}: 밖을 누름`).toBeVisible();
          await modal.locator('[data-pk-close]').first().click();
        } else await page.keyboard.press('Escape');
        await expect(page.locator('.pk-modal-backdrop'), `${id} ${way}`).toHaveCount(0);
      }
      await shot(page, `place-${id.replace(':', '-')}`);
    }
    expect(errors).toEqual([]);
  });
}

test('체육관: 판이 있는 여섯 곳 모두 본편에서 판이 뜨고, 깨진 그림이 없다', async ({ page }) => {
  test.setTimeout(90000);
  const { errors, at } = await openUnova(page);
  const gyms = Object.keys(gameData('unova_gym_puzzles').gyms);
  expect(gyms).toHaveLength(6);
  for (const id of gyms) {
    await at(id, { until: id, open: id, stageProgress: { dialogueIdx: 999, trainerIdx: 0 } });
    await expect(page.locator('.pk-gym-canvas'), id).toHaveAttribute('data-pk-gym-canvas', id);
    expect(await brokenImages(page), id).toEqual([]);
    await shot(page, `gym-${id}`);
  }
  expect(errors).toEqual([]);
});

test('도감과 타운맵: 000부터 300까지 301칸이고, 지도는 한 장이며, 두 도시는 따로 눌린다', async ({ page }) => {
  const { errors, at, now } = await openUnova(page);
  await at('un_tw_castelia', { visitedFlyIds: ['ASPERTIA_CITY', 'CASTELIA_CITY', 'BLACK_CITY', 'WHITE_FOREST'] });
  await openFromMenu(page, 'pokedex');
  const rows = page.locator('[data-pk-dex-key]');
  await expect(rows).toHaveCount(301);
  expect(await rows.evaluateAll((all) => [all[0], all.at(-1)].map((n) => [n.dataset.pkDexKey, n.textContent.match(/\d{3}/)[0]]))).toEqual([['494', '000'], ['649', '300']]);
  await page.keyboard.press('Escape');
  await expect(page.locator('.pk-start-menu')).toBeVisible(); // back in the menu, which lies over the corner
  await page.keyboard.press('Escape');
  await expect(page.locator('.pk-start-menu')).toBeHidden();
  await turnMap(page);
  await expect(page.locator('.pk-tmap-img')).toHaveAttribute('src', /unova_fly_map\.png$/);
  await expect(page.locator('[data-pk-map-page]')).toHaveCount(0);
  // The two markers stand close together: the name is read under the pointer and the flight has to land in that very city.
  for (const [id, name] of [['BLACK_CITY', '블랙시티'], ['WHITE_FOREST', '화이트포리스트']]) {
    const zone = page.locator(`.pk-tmap-zone[data-pk-map-zone="${id}"]`);
    await zone.hover();
    await expect(mapWords(page)).toContainText(name);
    await flyOnMap(page, id);
    await expect(page.locator('.pk-location')).toContainText(name);
    await expect.poll(async () => (await now()).currentFlyId).toBe(id);
    await turnMap(page);
  }
  await expect(page.locator('.pk-tmap-zone.is-locked[data-pk-map-zone="HUMILAU_CITY"]')).toHaveCount(1);
  await shot(page, 'map');
  await expectNoOverflow(page);
  expect(errors).toEqual([]);
});

// L-121: the seasons had a window of their own, and this asked its line for its contrast. The window is gone: the row on the Town Map is asked the same, button by button.
test('타운맵의 계절 줄: 누르면 바로 바뀌어 남고, 화살표로도 고르며, 어느 단추의 글도 바탕에 묻히지 않는다', async ({ page }) => {
  const { errors, at, now } = await openUnova(page, { key: 'dc-game:pokemon:unova-ui-seasons' });
  await at('un_tw_castelia');
  await turnMap(page);
  const button = (id) => page.locator(`.pk-season-row [data-pk-season="${id}"]`);
  await expect(page.locator('.pk-season-row [role="radio"]')).toHaveText(['봄', '여름', '가을', '겨울', '달력대로']);
  await expect(button('calendar')).toHaveAttribute('aria-checked', 'true');
  for (const id of ['winter', 'spring']) {
    await button(id).click();
    await expect(button(id)).toHaveAttribute('aria-checked', 'true');
    await expect(page.locator('.pk-season-row [aria-checked="true"]')).toHaveCount(1);
    await expect.poll(async () => (await now()).unova.seasonOverride).toBe(id);
  }
  await page.keyboard.press('ArrowRight');
  await expect(button('summer')).toBeFocused();
  await expect.poll(async () => (await now()).unova.seasonOverride).toBe('summer');
  await button('winter').click();
  await expect(page.locator('.pk-season-dot').first()).toBeVisible();
  const ratios = await page.locator('.pk-season-row [role="radio"]').evaluateAll((all) => all.map((node) => {
    const rgb = (css) => css.match(/[\d.]+/g).map(Number);
    const light = (css) => { const [r, g, b] = rgb(css).map((v) => { const c = v / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
    let under = node;
    while (under && (rgb(getComputedStyle(under).backgroundColor)[3] ?? 1) === 0) under = under.parentElement;
    const [a, b] = [getComputedStyle(node).color, getComputedStyle(under).backgroundColor].map(light).sort((x, y) => y - x);
    return (a + 0.05) / (b + 0.05);
  }));
  for (const ratio of ratios) expect(ratio).toBeGreaterThan(4.5);
  await shot(page, 'map-winter');
  await button('calendar').click();
  await expect.poll(async () => (await now()).unova.seasonOverride).toBe(null);
  expect(errors).toEqual([]);
});

test('트레이너 카드: 배지 여덟 칸이 제 그림이고, 별 다섯은 하나씩 켜진다', async ({ page }) => {
  const { errors, at } = await openUnova(page);
  const medals = db.facilities.medals.list.map(([id]) => String(id));
  const steps = [{}, { pokedexSeen: DEX, pokedexCaught: DEX }, { pwt: { wins: { champions: 1 } } }, { tower: { black: 10, white: 10 } }, { medals }];
  let over = { completedStages: STAGES.filter((id) => !BENGA.includes(id)) };
  let corner = { keys: KEYS };
  for (const [i, step] of steps.entries()) {
    if (i === 1) over = { ...over, ...step };
    else corner = { ...corner, ...step };
    await at('un_tw_castelia', { ...over, unova: corner });
    await openFromMenu(page, 'cards');
    const card = page.locator('.pk-modal').last();
    await expect(card.locator('.pk-tcx')).toHaveClass(new RegExp(`is-star${i + 1}(?!\\d)`));
    if (i === 0) {
      await expect(card.locator('.pk-badge-slot-btn.is-earned')).toHaveCount(8);
      expect(await card.locator('.pk-badge-case img').evaluateAll((all) => all.map((img) => img.src.split('/assets/')[1]))).toEqual(db.rules.badges.map((b) => b.icon));
      expect(await brokenImages(page)).toEqual([]);
    }
    await shot(page, `card-${i + 1}`);
    await page.keyboard.press('Escape');
  }
  expect(errors).toEqual([]);
});

test('유전자쐐기: 파티에서 한 번 더 묻고 합치며, 합친 큐레무는 PC에 맡기지 못하고, 다시 나누면 둘 다 돌아온다', async ({ page }) => {
  const { errors, at, now } = await openUnova(page);
  await at('un_tw_castelia', { party: [['646', 70], ['643', 70], ['497', 60]], bag: { 'dna-splicers': 1 } });
  await openFromMenu(page, 'party');
  await page.locator('.pk-ptx-card').first().click();
  await page.locator('[data-pk-party-cmd="form"]').click();
  const form = windowOf(page, 'form-change');
  await expect(form).toBeVisible();
  await shot(page, 'form');
  await form.locator('[data-pk-form-go="turn"]').click();
  await expect(form.locator('[data-pk-form-say]')).toContainText('합칠까요?');
  expect((await now()).party).toHaveLength(3);
  await page.waitForTimeout(450); // the same spot within a moment is a double tap
  await form.locator('[data-pk-form-go="yes"]').click();
  await expect.poll(async () => (await now()).party.map((m) => m.key)).toEqual(['646-white', '497']);
  const refused = await page.evaluate(async () => (await import('/v2/games/pokemon/engine/state.mjs')).depositToPC(window.__pkDebug.getState().regions.unova, 0));
  expect(refused).toMatchObject({ ok: false, reason: '먼저 유전자쐐기로 나눠 주세요.' });
  await page.waitForTimeout(450);
  await form.locator('[data-pk-form-go="turn"]').click();
  await expect.poll(async () => (await now()).party.map((m) => m.key).sort()).toEqual(['497', '643', '646']);
  expect((await now()).unova.fusion ?? null).toBeNull();
  expect(errors).toEqual([]);
});

test('스포츠 돔: 여섯 명이 그대로 기다리고, 승부하면 배틀이 시작되며, 새 명단은 한 번만 값을 받는다', async ({ page }) => {
  const { errors, at, now } = await openUnova(page);
  await at('un_sports_dome');
  await openPlace(page, 'rotation:dome');
  const dome = windowOf(page, 'dome');
  const names = () => dome.locator('[data-bg-guest]').evaluateAll((all) => all.map((n) => n.dataset.bgGuest));
  await expect(dome.locator('[data-bg-guest]')).toHaveCount(6);
  const first = await names();
  await page.keyboard.press('Escape');
  await openPlace(page, 'rotation:dome');
  expect(await names()).toEqual(first);
  await shot(page, 'dome');
  await dome.locator('[data-bg-renew]').click();
  await expect.poll(names).not.toEqual(first);
  const second = await names();
  await dome.locator('[data-bg-fight]').first().click();
  await expect.poll(async () => (await now()).activeBattle?.special?.trainerId, { timeout: 15000 }).toBe(second[0]);
  expect(errors).toEqual([]);
});

test('잊은 물건: 라이브캐스터를 줍고 배틀을 세 번 하면 관람차 앞에 상대가 서 있다', async ({ page }) => {
  const { errors, at, now } = await openUnova(page);
  await at('un_tw_nimbasa');
  await openPlace(page, 'lost_item');
  const lost = windowOf(page, 'lost_item');
  await lost.locator('[data-bg-pick]').click();
  await expect.poll(async () => (await now()).bag['dropped-item']).toBe(1);
  await expect(lost.locator('[data-bg-left]')).toBeVisible();
  await at('un_tw_nimbasa', { bag: { 'dropped-item': 1 }, unova: { keys: KEYS, lost: { got: true, calls: 1, battles: 0, done: false } } });
  await openPlace(page, 'lost_item');
  await expect(lost.locator('[data-bg-fight]')).toBeEnabled();
  await expect(lost.locator('[data-bg-call]').first()).toBeVisible();
  await shot(page, 'lost');
  expect(errors).toEqual([]);
});

test('메달사무국: 기다리던 메달을 한 번에 받고, 받은 수가 저장에 남는다', async ({ page }) => {
  const { errors, at, now } = await openUnova(page);
  await at('un_medal_office');
  await openPlace(page, 'medalRally');
  const book = windowOf(page, 'medals');
  await expect(book.locator('[data-pk-medal-count]')).toHaveAttribute('data-pk-medal-count', '0');
  await book.locator('[data-pk-medal-claim]').click();
  await expect.poll(async () => (await now()).unova.medals.length).toBeGreaterThan(0);
  const got = (await now()).unova.medals.length;
  await expect(book.locator('[data-pk-medal-count]')).toHaveAttribute('data-pk-medal-count', String(got));
  await expect(book.locator('[data-pk-medal-claim]')).toBeDisabled();
  await shot(page, 'medals');
  expect(errors).toEqual([]);
});
