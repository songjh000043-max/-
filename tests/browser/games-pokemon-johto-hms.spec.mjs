/** Johto, Wave 2-A: hidden moves that wait for a badge, the ways they open, Headbutt trees, what a place holds (water, radio, outbreaks) and the Sacred Ash. */
import { test, expect } from '@playwright/test';
import { findWild, flyTo, getStage, getStageGates, useFieldItem } from '../../public/v2/games/pokemon/engine/story.mjs';
import { createEmptyRegionState, normalizeRegionState } from '../../public/v2/games/pokemon/engine/state.mjs';
import { createMon } from '../../public/v2/games/pokemon/engine/pokemon.mjs';
import { hasHM, hmBadgeLockKo, ownOf } from '../../public/v2/games/pokemon/engine/region.mjs';
import { knowsHeadbutt, learnHeadbutt, NOTHING_KO, shakeTree, treeKind, treesOf } from '../../public/v2/games/pokemon/engine/headbutt.mjs';
import { drawWild, radioSounds, searchSpots, swarmToday, tuneRadio, wildBattleOpts, wildSpots } from '../../public/v2/games/pokemon/engine/wild.mjs';
import { isHmUnlocked } from '../../public/v2/games/pokemon/ui/menu_kit.mjs';
import { habitatLines } from '../../public/v2/games/pokemon/ui/habitats.mjs';
import { gameData } from './games-kit.mjs';

const shared = Object.fromEntries(['pokedex', 'moves', 'abilities', 'items'].map((name) => [name, gameData(name)]));
const dbOf = (id) => ({
  ...shared, region: gameData('regions').find((r) => r.id === id), rules: { ...gameData('rules'), ...gameData(`${id}_rules`) },
  story: gameData(`${id}_story`), world: gameData(`${id}_world`), mapInfo: gameData(`${id}_map_info`),
});
const db = dbOf('johto');
const { world } = db;
const BADGES = db.rules.badges.map((b) => b.id);
const save = (over = {}) => normalizeRegionState({
  ...createEmptyRegionState('johto'), storyRev: db.region.storyRev, started: true, playerName: '금선', playerGender: 'female', starterKey: '152', starterSlug: 'chikorita',
  party: [createMon(db, '152', 30)], stageId: 'jh01_route_29', ...over,
}, 'johto');
const NEED = { 'rock-smash': 1, cut: 2, strength: 3, surf: 4, fly: 5, whirlpool: 7, waterfall: 8, 'rock-climb': 8 };

test('비전기술은 받은 뒤에도 배지가 있어야 쓴다: 여덟 개의 배지 수와 안내, 비전머신 칸', () => {
  expect(Object.fromEntries(db.rules.hms.map((h) => [h.id, h.needBadge]))).toEqual(NEED);
  for (const hm of db.rules.hms) {
    const short = save({ hms: [hm.id], badges: BADGES.slice(0, hm.needBadge - 1), completedStages: [hm.unlockStageId] });
    const ready = save({ hms: [hm.id], badges: BADGES.slice(0, hm.needBadge), completedStages: [hm.unlockStageId] });
    expect([hasHM(short, hm.id, db), hasHM(ready, hm.id, db)], hm.id).toEqual([false, true]);
    expect([isHmUnlocked(short, hm), isHmUnlocked(ready, hm)], hm.id).toEqual([false, true]);
    expect(hmBadgeLockKo(db, short, hm.id), hm.id).toMatch(new RegExp(`^${db.rules.badges[hm.needBadge - 1].nameKo}[이가] 있으면 쓸 수 있어요$`));
    expect([hmBadgeLockKo(db, ready, hm.id), hmBadgeLockKo(db, save(), hm.id)], hm.id).toEqual(['', '']);
    expect(hasHM(save({ badges: BADGES }), hm.id, db), hm.id).toBe(false);
  }
  // Without `needBadge` a machine works at once, as ever.
  const sinnoh = dbOf('sinnoh');
  for (const hm of sinnoh.rules.hms) expect([hasHM({ hms: [hm.id], badges: [] }, hm.id, sinnoh), hasHM({ hms: [] }, hm.id, sinnoh)], hm.id).toEqual([true, false]);
});

test('비전기술 길 13곳: 기술과 배지가 모두 있어야 열리고, 이름은 공용 표기를 쓴다', () => {
  expect(Object.keys(world.hmPaths).length).toBe(13);
  expect(Object.keys(world.hmUseKo).sort()).toEqual(Object.keys(NEED).filter((id) => id !== 'fly').sort());
  const used = new Set();
  const all = db.story.stages.map((s) => s.id);
  const chain = [];
  for (let s = db.story.stages[0]; s; s = getStage(db, s.nextStageId)) chain.push(s.id);
  for (const [from, list] of Object.entries(world.gates)) {
    for (const g of list.filter((x) => x.unlock?.hmPath)) {
      const { hmPath } = g.unlock;
      const { hm, lockKo } = world.hmPaths[hmPath];
      used.add(hmPath);
      // Nobody is shut in behind a way already taken: ask before the story has been over there.
      const before = (id) => !chain.includes(id) || chain.indexOf(id) < (chain.includes(g.to) ? chain.indexOf(g.to) : 99);
      const LATE = { completedStages: all.filter((id) => id !== g.to && before(id)), championCleared: true, johto: { cover: '250' }, bag: { 'squirt-bottle': 1 } };
      const others = Object.keys(NEED).filter((id) => id !== hm);
      const open = (over) => getStageGates(db, world, save({ ...LATE, ...over }), from).find((x) => x.to === g.to);
      const at = `${from}>${g.to}`;
      // Before the story teaches it (a save past that place is never shut in).
      const teacher = chain.indexOf(db.rules.hms.find((h) => h.id === hm).unlockStageId);
      const none = open({ hms: others, badges: BADGES, completedStages: LATE.completedStages.filter((id) => chain.includes(id) && chain.indexOf(id) < teacher) });
      expect([none.unlocked, none.lockReasonKo], at).toEqual([false, lockKo]);
      const short = open({ hms: Object.keys(NEED), badges: BADGES.slice(0, NEED[hm] - 1) });
      expect([short.unlocked, /있으면 쓸 수 있어요/.test(short.lockReasonKo)], at).toEqual([false, true]);
      // (With the trainers standing here beaten: they hold whoever goes somewhere new.)
      expect(open({ hms: Object.keys(NEED), badges: BADGES, completedStages: [...LATE.completedStages, from] }).unlocked, at).toBe(true);
    }
  }
  expect([...used].sort()).toEqual(Object.keys(world.hmPaths).sort());
  for (const { hm, lockKo, passKo } of Object.values(world.hmPaths)) {
    const { nameKo } = db.rules.hms.find((h) => h.id === hm);
    expect([lockKo.includes(nameKo), passKo.startsWith(nameKo)], nameKo).toEqual([true, true]);
  }
  expect(JSON.stringify(world.hmPaths)).not.toContain('락클라임');
});

test('공중날기: 다섯 번째 배지 전에는 배지를 말하고, 얻으면 가 본 곳으로 난다', () => {
  const at = { hms: ['fly'], visitedFlyIds: ['NEW_BARK_TOWN', 'VIOLET_CITY'], stageId: 'jh06_cianwood_city', completedStages: ['jh06_cianwood_gym'] };
  expect(flyTo(db, save({ ...at, badges: BADGES.slice(0, 4) }), 'VIOLET_CITY', db.mapInfo)).toMatchObject({ ok: false, reason: `${db.rules.badges[4].nameKo}가 있으면 쓸 수 있어요` });
  expect(flyTo(db, save({ ...at, badges: BADGES.slice(0, 5) }), 'VIOLET_CITY', db.mapInfo).ok).toBe(true);
});

/* ------------------------------------------------------------------ headbutt */

const entry = (key, spot, lv) => ({ key, minLv: lv, maxLv: lv, rate: 100, ...(spot ? { spot } : {}) });
const place = {
  ...getStage(db, 'jh04_ilex_forest'),
  encounters: {
    spots: [{ id: 'headbutt', nameKo: '박치기 나무', fieldMove: 'headbutt' }, { id: 'headbutt-rare', nameKo: '박치기 나무', fieldMove: 'headbutt' }, { id: 'headbutt-secret', nameKo: '박치기 나무', fieldMove: 'headbutt' }],
    pool: [entry('10', '', 5), entry('163', 'headbutt', 3), entry('204', 'headbutt-rare', 6), entry('214', 'headbutt-secret', 25)],
  },
};

test('박치기 나무: 사람마다 정해진 다섯 그루(보통 3·드문 1·없음 1), 다시 봐도 같다', () => {
  const deals = new Set();
  for (let id = 0; id < 300; id += 1) {
    const kinds = [0, 1, 2, 3, 4].map((n) => treeKind(String(id).padStart(5, '0'), place.id, n));
    expect([...kinds].sort()).toEqual(['common', 'common', 'common', 'none', 'rare']);
    expect([0, 1, 2, 3, 4].map((n) => treeKind(String(id).padStart(5, '0'), place.id, n))).toEqual(kinds);
    deals.add(kinds.join());
  }
  expect(deals.size).toBe(20);
  expect(treeKind('00001', place.id, 5)).toBe('none');
});

test('박치기: 배우면 열리고, 나무마다 그 표의 포켓몬이 나오며, 빈 나무는 흐려진 채 저장된다', () => {
  const rs = save({ stageId: place.id });
  const spot = (state) => wildSpots(db, place, state).find((s) => s.id === 'headbutt');
  expect([spot(rs).open, spot(rs).kind, knowsHeadbutt(rs)]).toEqual([false, 'headbutt', false]);
  expect(shakeTree(db, place, rs, 0)).toMatchObject({ ok: false, textKo: '박치기를 배우면 열려요' });
  expect([learnHeadbutt(rs), learnHeadbutt(rs), rs.fieldMoves, rs.hms]).toEqual([true, false, ['headbutt'], []]);
  // The rarer trees are no spots of their own in the list, and "anywhere on foot" never means a tree.
  expect(wildSpots(db, place, rs).map((s) => [s.id, s.open])).toEqual([['main', true], ['headbutt', true]]);
  for (let i = 0; i < 40; i += 1) expect(drawWild(db, place, rs).mon.key).toBe('10');
  const trees = treesOf(rs, place);
  expect(trees.map((t) => t.kind).sort()).toEqual(['common', 'common', 'common', 'none', 'rare', 'secret']);
  for (const t of trees.slice(0, 5)) {
    const got = shakeTree(db, place, rs, t.n);
    expect(got.ok).toBe(true);
    if (t.kind === 'none') expect([got.found, got.textKo]).toEqual([null, NOTHING_KO]);
    else expect([got.found.mon.key, wildBattleOpts(got.found).spotKind]).toEqual([t.kind === 'rare' ? '204' : '163', 'headbutt']);
  }
  const back = normalizeRegionState(JSON.parse(JSON.stringify(rs)), 'johto');
  expect([back.fieldMoves, treesOf(back, place).filter((t) => t.dull).map((t) => t.kind)]).toEqual([['headbutt'], ['none']]);
  expect(shakeTree(db, place, rs, 5)).toMatchObject({ ok: false, textKo: '전당 등록을 하면 흔들 수 있어요' });
  rs.championCleared = true;
  expect(shakeTree(db, place, rs, 5).found.mon).toMatchObject({ key: '214', level: 25 });
  // The trees are run into by hand: `모험하기` walks past them.
  expect(searchSpots(db, place, rs).some((s) => s.kind === 'headbutt')).toBe(false);
  // Where nobody planted any, there is nothing to run into.
  expect(treesOf(rs, getStage(db, 'jh08_radio_tower'))).toEqual([]);
  // The story teaches it with `onClear: 'fieldMove:headbutt'`.
  const other = save();
  ownOf(db).onClear.fieldMove(db, other, 'headbutt');
  ownOf(db).onClear.fieldMove(db, other, 'no-such-move');
  expect(other.fieldMoves).toEqual(['headbutt']);
});

/* ------------------------------------------------------------------ water, radio, outbreaks */

/** Share of each species in `n` draws, in %. */
function shares(land, where, rs, opts = {}, n = 4000) {
  const got = {};
  for (let i = 0; i < n; i += 1) {
    const { key } = drawWild(land, where, rs, opts).mon;
    got[key] = (got[key] || 0) + 100 / n;
  }
  return got;
}
const near = (got, want) => {
  expect(Object.keys(got).sort()).toEqual(Object.keys(want).sort());
  for (const [key, share] of Object.entries(want)) expect(Math.abs(got[key] - share), `${key}: ${got[key]}`).toBeLessThan(5);
};
const row = (key, rate, spot, lv = 20) => ({ key, minLv: lv, maxLv: lv, rate, ...(spot ? { spot } : {}) });
const landWith = (id, encounters) => {
  const land = { ...db, story: { ...db.story, stages: db.story.stages.map((s) => ({ ...s, encounters: s.id === id ? encounters : null })) } };
  return [land, getStage(land, id)];
};
const SEA = { hms: ['surf'], badges: BADGES.slice(0, 4) };

test('물만 있는 곳은 모험하기가 물 위로 이어진다. 박치기 나무는 땅으로 치지 않고, 파도타기 전에는 없다', () => {
  for (const extra of [[], [{ id: 'headbutt', nameKo: '박치기 나무', kind: 'walk', fieldMove: 'headbutt' }], [{ id: 'rock-smash', nameKo: '바위', kind: 'walk', hm: 'rock-smash' }]]) {
    const [land, sea] = landWith('jh06_route_40', { spots: extra, pool: [row('72', 100, 'surf'), row('129', 100, 'old', 10), ...extra.map((s) => row('163', 100, s.id, 5))] });
    const rs = save({ stageId: sea.id, ...SEA, bag: { 'old-rod': 1 }, fieldMoves: ['headbutt'] });
    expect(searchSpots(land, sea, rs).map((s) => s.id)).toEqual(['surf']);
    for (let i = 0; i < 20; i += 1) expect(findWild(land, sea, rs)).toMatchObject({ mon: { key: '72' }, spot: { kind: 'surf' } });
    expect([findWild(land, sea, save({ stageId: sea.id })), searchSpots(land, sea, save({ stageId: sea.id }))]).toEqual([null, []]);
    if (extra[0]?.hm) expect(findWild(land, sea, { ...rs, hms: ['surf', 'rock-smash'] }).mon.key).toBe('163');
  }
  // With ground of its own nothing changes: on foot, unless it is `파도타기`.
  const [land, road] = landWith('jh06_route_40', { pool: [row('16', 100), row('72', 100, 'surf')] });
  const rs = save({ stageId: road.id, ...SEA });
  expect(searchSpots(land, road, rs).map((s) => s.id)).toEqual(['main']);
  expect(findWild(land, road, rs, { spotId: 'surf' }).mon.key).toBe('72');
  for (let i = 0; i < 20; i += 1) expect(findWild(land, road, rs).mon.key).toBe('16');
});

test('라디오 사운드: 전국도감 뒤 고른 지방의 종이 제 몫만큼 들어오고 풀숲만 바뀐다', () => {
  const each = (n) => [n, n, n];
  const [land, road] = landWith('jh01_route_29', {
    pool: [row('16', each(70)), row('161', 30), row('72', 100, 'surf')],
    radio: { hoenn: { main: [row('311', 20), row('312', 20), { key: '16', rate: each(-30) }, { key: '161', rate: -10 }, { key: '163', rate: [0, 0, 0] }] }, sinnoh: { main: [row('403', 40), { key: '16', rate: -40 }] } },
  });
  const rs = save({ stageId: road.id, ...SEA });
  expect(radioSounds(land)).toEqual(['hoenn', 'sinnoh']);
  expect(tuneRadio(land, rs, 'hoenn')).toBe(false);
  rs.radio = 'hoenn';
  near(shares(land, road, rs), { 16: 70, 161: 30 });
  Object.assign(rs, { championCleared: true, nationalDex: true });
  expect([tuneRadio(land, rs, 'kanto-none'), tuneRadio(land, rs, 'hoenn')]).toEqual([false, true]);
  near(shares(land, road, rs), { 16: 40, 161: 20, 311: 20, 312: 20 });
  expect(shares(land, road, rs, { spotId: 'surf' }, 50)).toHaveProperty('72');
  const back = normalizeRegionState(JSON.parse(JSON.stringify(rs)), 'johto');
  expect(back.radio).toBe('hoenn');
  expect('radio' in normalizeRegionState({ ...back, radio: 7 }, 'johto')).toBe(false);
  tuneRadio(land, rs, 'sinnoh');
  near(shares(land, road, rs), { 16: 30, 161: 30, 403: 40 });
  tuneRadio(land, rs, null);
  near(shares(land, road, rs), { 16: 70, 161: 30 });
});

test('낚시 대량발생: 세 낚싯대가 함께 바뀌고, 알림과 서식지에도 보인다', () => {
  const swap = (lv, share) => [row('211', share, undefined, lv), { key: '129', rate: -share }];
  const [land, road] = landWith('jh03_route_32', {
    pool: [row('16', 100), row('129', 100, 'old', 10), row('129', 100, 'good', 20), row('129', 100, 'super', 40)],
    swarms: [{ key: '211', spot: 'old', pool: swap(10, 15), spots: { old: swap(10, 15), good: swap(20, 65), super: swap(40, 100) } }],
  });
  const rs = save({ stageId: road.id, championCleared: true, nationalDex: true, bag: { 'old-rod': 1, 'good-rod': 1, 'super-rod': 1 } });
  expect(swarmToday(land, rs)).toMatchObject({ key: '211', placeKo: '32번도로' });
  near(shares(land, road, rs, { spotId: 'old' }), { 129: 85, 211: 15 });
  near(shares(land, road, rs, { spotId: 'good' }), { 129: 35, 211: 65 });
  near(shares(land, road, rs, { spotId: 'super' }), { 211: 100 });
  near(shares(land, road, rs), { 16: 100 });
  expect(wildSpots(land, road, rs).filter((s) => /대량발생/.test(s.todayKo)).map((s) => s.id)).toEqual(['old', 'good', 'super']);
  expect(habitatLines(land, rs, '211').filter((l) => /대량발생/.test(l))).toHaveLength(3);
});

/* ------------------------------------------------------------------ sacred ash */

test('성스러운분말: 기절한 포켓몬까지 파티 전체의 체력과 상태를 되돌리고 하나를 쓴다', () => {
  const party = [createMon(db, '152', 30), createMon(db, '16', 20), createMon(db, '19', 10), { ...createMon(db, '175', 1), isEgg: true, hp: 0 }];
  Object.assign(party[0], { hp: 0, status: null });
  Object.assign(party[1], { hp: 5, status: 'par' });
  const rs = save({ party, bag: { 'sacred-ash': 2 } });
  const res = useFieldItem(db, rs, 'sacred-ash');
  expect(res).toMatchObject({ ok: true, msg: '포켓몬이 모두 건강해졌다!' });
  expect(rs.party.slice(0, 3).map((m) => [m.hp === m.maxHp, m.status])).toEqual([[true, null], [true, null], [true, null]]);
  expect([rs.party[3].hp, rs.bag['sacred-ash']]).toEqual([0, 1]);
  expect(useFieldItem(db, rs, 'sacred-ash')).toMatchObject({ ok: false });
  expect(rs.bag['sacred-ash']).toBe(1);
});
