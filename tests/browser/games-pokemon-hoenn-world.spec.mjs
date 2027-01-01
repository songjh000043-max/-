/** Hoenn, Wave 2-A: the doors of 83 places and 71 scenes, the guide that never falls silent, three ships and the flute, and presents for free. */
import { test, expect } from '@playwright/test';
import * as story from '../../public/v2/games/pokemon/engine/story.mjs';
import { createEmptyRegionState, normalizeRegionState, rivalNameOf } from '../../public/v2/games/pokemon/engine/state.mjs';
import { applyEvoItem, createMon } from '../../public/v2/games/pokemon/engine/pokemon.mjs';
import { searchSpots, wildSpots } from '../../public/v2/games/pokemon/engine/wild.mjs';
import { ferryWays } from '../../public/v2/games/pokemon/ui/ferry.mjs';
import { gameData, othersOf } from './games-kit.mjs';

const shared = Object.fromEntries(['pokedex', 'moves', 'abilities', 'items'].map((name) => [name, gameData(name)]));
const dbOf = (id) => ({
  ...shared, region: gameData('regions').find((r) => r.id === id), rules: { ...gameData('rules'), ...gameData(`${id}_rules`) },
  story: gameData(`${id}_story`), world: gameData(`${id}_world`),
});
const db = dbOf('hoenn');
const { world } = db;
const map = gameData('hoenn_map_info');
const LEAGUE = db.region.leagueStageIds;
const HALL = 'hn_tw_pokemon_league';
const stage = (id) => story.getStage(db, id);
const chain = [];
for (let s = db.story.stages[0]; s; s = stage(s.nextStageId)) chain.push(s.id);
const upTo = (id) => chain.slice(0, chain.indexOf(id) + 1);
const HUB = { dialogueIdx: 999, afterDialogueIdx: 999, trainerIdx: 999, bossDone: true, rivalDone: true, wildBossDone: true };
const party = [createMon(db, '252', 60)];
/** What opens a door, by the place that hands it over. */
const GIVEN = { hn08_eon_flute: 'eon-flute', hn_pg_homecoming: 'eon-ticket', hn_de_epilogue: 'ss-ticket' };
const sync = (rs) => Object.assign(rs, {
  hms: rs.completedStages.map((x) => stage(x).unlockHm).filter(Boolean), badges: rs.completedStages.map((x) => db.rules.badges.find((b) => b.index === stage(x).unlockBadge)?.id).filter(Boolean),
  bag: Object.fromEntries(rs.completedStages.filter((x) => GIVEN[x]).map((x) => [GIVEN[x], 1])), championCleared: rs.completedStages.includes(LEAGUE.at(-1)),
});
const save = (done, over = {}) => Object.assign(sync(normalizeRegionState({
  ...createEmptyRegionState('hoenn'), started: true, starterKey: '252', starterSlug: 'treecko', party, completedStages: [...done], stageId: done.at(-1), stageProgress: { ...HUB }, variant: over.variant || null,
}, 'hoenn')), over);
const gates = (rs) => story.getStageGates(db, world, rs);
const rows = Object.entries(world.gates).flatMap(([from, list]) => list.map((g) => ({ from, ...g })));

/* ------------------------------------------------------------------ doors */

test('호연: 게이트 326줄이 있는 곳·있는 조건을 가리키고, 154단계가 모두 어느 문에 이어진다', () => {
  const kinds = (k) => rows.filter((g) => (g.kind || '') === k).length;
  expect([rows.length, kinds('ferry'), kinds('story'), db.story.stages.length, chain.length]).toEqual([326, 12, 140, 154, 113]);
  const ids = new Set(db.story.stages.map((s) => s.id));
  for (const g of rows) {
    const at = `${g.from}→${g.to}`;
    const { requireStageCleared, requireItem, hmPath, requireHm, lockReasonKo } = g.unlock || {};
    for (const id of [g.from, g.to, g.after, g.until, requireStageCleared].flat().filter(Boolean)) expect(ids.has(id), `${at}: ${id}`).toBe(true);
    if (requireItem) expect(db.items[requireItem], at).toBeTruthy();
    if (hmPath || requireHm) expect(world.hmPaths[hmPath]?.hm, at).toBe(requireHm);
    if (requireStageCleared) expect(lockReasonKo, at).toBeTruthy();
  }
  const seen = new Set([chain[0]]);
  for (const id of seen) for (const g of [...(world.gates[id] || []), { to: LEAGUE.includes(id) || stage(id).moveOn ? stage(id).nextStageId : null }]) if (g.to) seen.add(g.to);
  // The ship itself and the sky are no doors of a place: a line of `ferries` leads there.
  for (const line of world.ferries.lines) for (const id of [line.cabin?.at, line.ride === 'sky' && line.ports[0].at]) if (id) { seen.add(id); for (const g of world.gates[id] || []) seen.add(g.to); }
  expect([...ids].filter((id) => !seen.has(id))).toEqual([]);
  const mapIds = new Set([...map.places, ...map.terrain].map((e) => e.id));
  expect(db.story.stages.filter((s) => !mapIds.has(world.stageToMapId[s.id])).map((s) => s.id)).toEqual([]);
});

test('호연: 어느 단계를 마친 뒤에도 이야기를 앞질러 가는 문이 없다 (113단계)', () => {
  const skips = [];
  for (const last of chain.slice(1)) {
    if (LEAGUE.includes(last) && last !== LEAGUE.at(-1)) continue;
    const rs = save(upTo(last));
    for (let more = true; more;) {
      more = false;
      const seen = new Set([last]);
      for (const id of seen) {
        for (const { to, unlocked } of story.getStageGates(db, world, { ...rs, stageId: id, stageProgress: { ...HUB } }, id)) {
          if (!unlocked || seen.has(to)) continue;
          if (!rs.completedStages.includes(to)) {
            if (chain.includes(to)) {
              if (chain.find((x) => !story.isStoryPast(db, rs, x)) !== to) skips.push(`${last}: ${id}→${to}`);
              continue;
            }
            rs.completedStages.push(to);
            more = true;
          }
          seen.add(to);
        }
      }
    }
  }
  expect(skips).toEqual([]);
});

for (const variant of ['ruby', 'sapphire']) {
  test(`호연(${variant}): 안내만 따라가면 첫 장면에서 마지막 장면까지 막히지 않는다`, () => {
    const rs = save(chain.slice(0, 1), { variant });
    let steps = 0;
    for (; steps < 600 && !rs.completedStages.includes(chain.at(-1)); steps += 1) {
      const here = stage(rs.stageId);
      let to = here.nextStageId;
      if (!(here.moveOn || (LEAGUE.includes(here.id) && here.id !== LEAGUE.at(-1)))) {
        const hop = story.nextStoryHop(db, world, rs);
        to = hop?.gate.to;
        expect(gates(rs).find((g) => g.to === to)?.unlocked, `${rs.stageId} → ${to} (${hop?.goal.id})`).toBe(true);
        expect(story.travelThroughGate(db, world, rs, to).ok, `${rs.stageId} → ${to}`).toBe(true);
      }
      Object.assign(rs, { stageId: to, stageProgress: { ...HUB } });
      if (!rs.completedStages.includes(to)) { rs.completedStages.push(to); sync(rs); }
    }
    expect(chain.filter((id) => !rs.completedStages.includes(id))).toEqual([]);
    expect(steps).toBeLessThan(400);
  });
}

test('호연: 포켓몬리그에서는 다음에 이길 방 하나로만 다시 들어가고, 챔피언 뒤에는 이야기가 이어진다', () => {
  const pre = chain.slice(0, chain.indexOf(LEAGUE[0]));
  LEAGUE.forEach((room, i) => {
    const rs = save([...pre, ...LEAGUE.slice(0, i)], { stageId: HALL });
    expect(gates(rs).filter((g) => LEAGUE.includes(g.to)).map((g) => [g.to, g.unlocked])).toEqual([[room, true]]);
    expect(story.nextStoryHop(db, world, rs)).toMatchObject({ gate: { to: room }, goal: { id: room } });
  });
  const won = save(upTo(LEAGUE.at(-1)), { stageId: HALL });
  expect(gates(won).filter((g) => LEAGUE.includes(g.to))).toEqual([]);
  expect(story.nextStoryHop(db, world, won).goal.id).toBe(chain[chain.indexOf(LEAGUE.at(-1)) + 1]);
});

/* ------------------------------------------------------------------ ships */

const sails = (id, at) => gates(save(upTo(id), { stageId: at })).filter((g) => g.kind === 'ferry' && g.unlocked).map((g) => g.to).sort();

test('배편: 하기노인 → 타이드립호 → 외딴섬 → 배틀리조트 순으로 열리고, 표가 없으면 표를 말한다', () => {
  expect(sails('hn02_devon_president', 'hn_rt104')).toEqual([]);
  expect(sails('hn02_briney_sail', 'hn_rt104')).toEqual(['hn_tw_dewford']);
  expect(sails('hn_gym_dewford', 'hn_tw_dewford')).toEqual(['hn_rt104']);
  expect(sails('hn03_steven_letter', 'hn_tw_dewford')).toEqual(['hn_rt104', 'hn_rt109']);
  expect(sails('hn06_orb_theft', 'hn_tw_slateport')).toEqual([]);
  expect(sails('hn06_submarine', 'hn_tw_slateport')).toEqual(['hn_tw_lilycove']);
  expect(sails('hn_pg_homecoming', 'hn_tw_slateport')).toEqual(['hn_southern_island', 'hn_tw_lilycove']);
  expect(sails('hn_de_epilogue', 'hn_tw_slateport')).toEqual(['hn_pg_battle_resort', 'hn_southern_island', 'hn_ss_tidal', 'hn_tw_lilycove']);
  const bare = save(upTo('hn_de_epilogue'), { stageId: 'hn_tw_slateport', bag: {} });
  expect(gates(bare).find((g) => g.to === 'hn_pg_battle_resort')).toMatchObject({ unlocked: false, lockReasonKo: '승선티켓이 필요해요' });
  for (const line of world.ferries.lines.filter((l) => l.ride !== 'sky')) {
    for (const [a, b] of line.links) for (const [from, to] of [[a, b], [b, a]]) expect(world.gates[from].find((g) => g.to === to && g.kind === 'ferry')?.unlock, `${line.id}: ${from}→${to}`).toEqual(line.unlock);
  }
});

test('배 창: 이름이 같은 배는 한 창에 묶이고 선실도 그 안에 있다. 갈 곳이 하나인 배는 제 단추로 남고, 배가 없는 곳은 비어 있다', () => {
  const ways = (at) => ferryWays(world.ferries, gates(save([...chain], { stageId: at })));
  const ships = (at) => ways(at).ships.map((s) => [s.nameKo, s.ways.map((w) => w.to)]);
  expect(ships('hn_tw_slateport')).toEqual([['타이드립호', ['hn_tw_lilycove', 'hn_ss_tidal', 'hn_pg_battle_resort']]]);
  // A ship with one harbour to go to keeps a button of its own, and the flute is no ship.
  expect(ways('hn_tw_slateport').rest.filter((g) => ['ferry', 'sky'].includes(g.kind)).map((g) => g.to)).toEqual(['hn_southern_island']);
  expect(ships('hn_tw_dewford')).toEqual([['하기노인의 배', ['hn_rt104', 'hn_rt109']]]);
  expect(ships('hn_tw_mauville')).toEqual([]);
});

test('선실과 창공: 어디서 탔든 탄 곳으로 돌아오고, 저장을 오가도 잊지 않는다', () => {
  const ride = (from, deck) => {
    const rs = save([...chain], { stageId: from });
    expect(story.travelThroughGate(db, world, rs, deck).ok, `${from} → ${deck}`).toBe(true);
    const kept = Object.assign(normalizeRegionState(JSON.parse(JSON.stringify(rs)), 'hoenn'), { stageId: deck, stageProgress: { ...HUB } });
    expect(gates(kept).filter((g) => ['ferry', 'sky'].includes(g.kind) && g.direction !== 'down').map((g) => [g.to, g.unlocked]), `${from} → ${deck}`).toEqual([[from, true]]);
  };
  for (const port of ['hn_tw_slateport', 'hn_tw_lilycove']) ride(port, 'hn_ss_tidal');
  for (const t of world.towns) ride(t.stageIds.find((id) => !world.sceneOf[id]), 'hn_soaring_sky');
  // Without the flute nobody flies, and whoever is up there somehow comes down.
  expect(gates(save(upTo('hn08_primal_legend'), { stageId: 'hn_tw_littleroot' })).some((g) => g.kind === 'sky' && g.unlocked)).toBe(false);
  const lost = save([...chain], { stageId: 'hn_soaring_sky' });
  delete lost.boarded;
  expect(gates(lost).filter((g) => g.kind === 'sky' && g.direction !== 'down' && g.unlocked)).toHaveLength(1);
});

test('다른 세 지방에는 창공도 선실도 새로 생기지 않는다', () => {
  for (const id of othersOf('hoenn')) {
    const other = dbOf(id);
    // L-121: Unova has six lines of its own in `world.ferries.lines` (ships, a train, planes). Only a cabin and the flight are Hoenn's alone.
    expect((other.world.ferries?.lines || []).filter((l) => l.cabin || l.ride === 'sky'), id).toEqual([]);
    const over = other.story.stages.map((s) => s.id);
    const rs = normalizeRegionState({ ...createEmptyRegionState(id), started: true, party, completedStages: over }, id);
    for (const s of over) expect(story.getStageGates(other, other.world, { ...rs, stageId: s }, s).filter((g) => g.kind === 'sky'), `${id} ${s}`).toEqual([]);
  }
});

/* ------------------------------------------------------------------ small rules the region needs */

test('다이빙 자리: 다이빙과 마인드배지가 있어야 열리고 걸어서는 찾지 않는다. 부르기만 되는 곳은 자리에 없다', () => {
  const place = { id: 'x', nameKo: '바다', encounters: { spots: [{ id: 'main', kind: 'dive', nameKo: '바닷속', hm: 'dive' }, { id: 'far', kind: 'walk', nameKo: '환상섬', callOnly: true }],
    pool: [{ key: '366', minLv: 30, maxLv: 32, rate: 100 }, { key: '360', minLv: 40, maxLv: 41, rate: 100, spot: 'far' }] } };
  const at = (over) => save(upTo('hn_gym_mossdeep'), over);
  const spots = (rs) => wildSpots(db, place, rs).map((s) => [s.id, s.kind, s.open]);
  expect(spots(at({ hms: [] }))).toEqual([['main', 'dive', false]]);
  expect(spots(at({ hms: ['dive'], badges: db.rules.badges.map((b) => b.id) }))).toEqual([['main', 'dive', true]]);
  expect(searchSpots(db, place, at({ hms: ['dive'], badges: db.rules.badges.map((b) => b.id) })).map((s) => s.id)).toEqual([]);
});

test('진주몽: 심해의이빨·심해의비늘을 지녀야 연결의끈으로 진화하고, 지닌 도구가 갈래를 정하며 없어진다', () => {
  for (const [heldItem, to] of [['deep-sea-tooth', '367'], ['deep-sea-scale', '368']]) {
    const mon = Object.assign(createMon(db, '366', 30), { heldItem });
    expect(applyEvoItem(db, mon, 'linking-cord').ok, heldItem).toBe(true);
    expect([mon.key, mon.heldItem], heldItem).toEqual([to, null]);
  }
  const bare = Object.assign(createMon(db, '366', 30), { heldItem: null });
  expect(applyEvoItem(db, bare, 'linking-cord')).toMatchObject({ ok: false, reason: '심해의이빨이나 심해의비늘을 지니고 있어야 진화할 수 있어요.' });
  expect(bare.key).toBe('366');
});

test('라이벌 이름은 고르지 않은 주인공의 이름이고, 다른 지방은 그대로다', () => {
  expect([rivalNameOf(db.region, 'm'), rivalNameOf(db.region, 'f')]).toEqual(['봄이', '휘웅']);
  expect([db.region.playerNames.m, db.region.playerNames.f]).toEqual(['휘웅', '봄이']);
  for (const id of othersOf('hoenn')) {
    const { region } = dbOf(id);
    expect([rivalNameOf(region, 'm'), rivalNameOf(region, 'f')], id).toEqual([region.rivalNameKo, region.rivalNameKo]);
  }
});
