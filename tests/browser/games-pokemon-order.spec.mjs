/** The story in its order, every region: no door leads past a part of it, and a save that got past one before is led back to it. */
import { test, expect } from '@playwright/test';
import * as story from '../../public/v2/games/pokemon/engine/story.mjs';
import { journeyGuide } from '../../public/v2/games/pokemon/engine/guide.mjs';
import { recordTrainerWin } from '../../public/v2/games/pokemon/engine/trainers.mjs';
import { createMon } from '../../public/v2/games/pokemon/engine/pokemon.mjs';
import { createEmptyRegionState, normalizeRegionState } from '../../public/v2/games/pokemon/engine/state.mjs';
import { gameData } from './games-kit.mjs';

const shared = Object.fromEntries(['pokedex', 'moves', 'abilities', 'items'].map((name) => [name, gameData(name)]));
const HUB = { dialogueIdx: 999, afterDialogueIdx: 999, trainerIdx: 999, bossDone: true, rivalDone: true, wildBossDone: true };

function openRegion(id) {
  const world = gameData(`${id}_world`);
  const db = { ...shared, region: gameData('regions').find((r) => r.id === id), rules: { ...gameData('rules'), ...gameData(`${id}_rules`) }, story: gameData(`${id}_story`), world, mapInfo: gameData(`${id}_map_info`) };
  const stage = (x) => story.getStage(db, x);
  const chain = [];
  for (let s = db.story.stages[0]; s; s = stage(s.nextStageId)) chain.push(s.id);
  const badge = (x) => db.rules.badges.find((b) => b.index === stage(x).unlockBadge)?.id;
  const upTo = (x) => chain.slice(0, chain.indexOf(x) + 1);
  /** These places finished, with what they gave, standing in the last one. */
  const save = (done, over = {}) => normalizeRegionState({
    ...createEmptyRegionState(id), started: true, starterKey: db.region.starterIds[0], party: [createMon(db, db.region.starterIds[0], 60)],
    completedStages: done, stageId: done.at(-1), stageProgress: { ...HUB }, hms: done.map((x) => stage(x).unlockHm).filter(Boolean), badges: done.map(badge).filter(Boolean),
    bag: Object.fromEntries(done.flatMap((x) => (stage(x).rewardItems || []).map((r) => [r.slug, r.qty]))), championCleared: done.includes(db.region.leagueStageIds.at(-1)), ...over,
  }, id);
  const go = (rs, to) => story.travelThroughGate(db, world, rs, to);
  /** Finishes the place the player stands in; every battle is won. */
  function finish(rs, cover) {
    const at = rs.stageId;
    for (let i = 0; i < 500 && rs.stageId === at && !rs.completedStages.includes(at); i += 1) {
      const now = story.getStageProgressSummary(db, rs);
      if (now.phase === 'visit') { story.enterVisit(db, rs); continue; }
      const choices = now.lines?.[now.current]?.choices?.filter((c) => !c.back && !c.retry);
      if (choices) story.settleChoice(db, rs, choices.find((c) => c.set?.value === cover) || choices.find((c) => !c.set));
      if (now.phase === 'town') now.must.rest.forEach(({ trainer }) => recordTrainerWin(rs, trainer)); // those in the streets
      const res = story.advanceStage(db, rs, null, { world });
      if (!res.ok) throw new Error(`멈춤: ${at} ${now.phase} ${res.reason}`);
    }
  }
  /** Plays on by the guide alone: the marked door, and whatever is still to do behind it. */
  function follow(rs, goal, cover = '250') {
    for (let i = 0; i < 1500 && !rs.completedStages.includes(goal); i += 1) {
      const road = ['trainer', 'wild'].includes(story.getStageProgressSummary(db, rs).phase) && story.isWayThrough(db, rs, stage(rs.stageId));
      if (!road || !story.nextStoryHop(db, world, rs)?.gate.unlocked) finish(rs, cover); // a road lets nobody on before its trainers are beaten
      if (rs.completedStages.includes(goal)) break;
      if (!road && !rs.completedStages.includes(rs.stageId)) continue; // the League leads on by itself
      const hop = story.nextStoryHop(db, world, rs);
      const res = hop && go(rs, hop.gate.to);
      if (!res?.ok) throw new Error(`막힘: ${rs.stageId} → ${hop?.gate.to} ${res?.reason || '안내 없음'}`);
    }
    expect(rs.completedStages).toContain(goal);
  }
  const gate = (rs, to) => story.getStageGates(db, world, rs).find((g) => g.to === to);
  const guide = (rs) => journeyGuide(db, rs, story.getStageProgressSummary(db, rs));
  return { db, world, chain, stage, upTo, save, go, finish, follow, gate, guide };
}
const johto = openRegion('johto');
const sinnoh = openRegion('sinnoh');
const kanto = openRegion('kanto');
const hoenn = openRegion('hoenn');

/**
 * Walks everywhere the doors allow at every point of the story, playing what is off the story and the roads with `storyAfter` at once:
 * the roads finished early, and the story places that could be entered with parts before them still to come (`[place, what it skips]`).
 */
function ahead({ db, world, chain, stage, upTo, save }) {
  const roads = new Set();
  const skips = new Map();
  for (const last of chain.slice(chain.indexOf({ sinnoh: 'ch01_starter_pick', johto: 'jh01_elm_lab', hoenn: 'hn01_birch_lab' }[db.region.id]))) {
    if (stage(last).type === 'league' && last !== db.region.leagueStageIds.at(-1)) continue; // nobody walks out of there
    const rs = save(upTo(last));
    if (db.region.id === 'johto' && rs.completedStages.includes('jh08_radio_tower_top')) rs.johto.cover = '249';
    for (let more = true; more;) {
      more = false;
      const seen = new Set([last]);
      for (const id of seen) {
        for (const { to, unlocked } of story.getStageGates(db, world, { ...rs, stageId: id, stageProgress: { ...HUB } }, id)) {
          if (!unlocked || seen.has(to)) continue;
          if (!rs.completedStages.includes(to)) {
            const open = chain.filter((x) => !story.isStoryPast(db, rs, x));
            if (chain.includes(to) && open[0] !== to && !stage(to).storyAfter) skips.set(to, open.slice(0, open.indexOf(to)).filter((x) => !stage(x).storyAfter));
            if (chain.includes(to) && !stage(to).storyAfter) continue;
            if (chain.includes(to) && open[0] !== to) roads.add(to);
            rs.completedStages.push(to);
            more = true;
          }
          seen.add(to);
        }
      }
    }
  }
  return { roads: [...roads], skips: [...skips] };
}

test('성도: 이야기를 앞질러 갈 수 있는 문은 제때가 정해진 도로(storyAfter)뿐이다', () => {
  expect(ahead(johto)).toEqual({ roads: ['jh02_route_30', 'jh07_route_42'], skips: [] });
});

test('신오: 이야기를 앞질러 갈 수 있는 문은 제때가 정해진 도로(storyAfter)뿐이다', () => {
  // Route 204 up to the Ravaged Path lies open from Jubilife City before the first badge, like in the original.
  expect(ahead(sinnoh)).toEqual({ roads: ['ch03_route_204_south', 'rt_route_205'], skips: [] });
});

test('호연: 이야기를 앞질러 갈 수 있는 문은 제때가 정해진 도로(storyAfter)뿐이다', () => {
  expect(ahead(hoenn)).toEqual({ roads: [], skips: [] });
});

test('배지 4 직후 42번도로를 먼저 끝내도 이야기는 38번도로에서 이어져 배지 8까지 간다', () => {
  const { save, upTo, go, finish, follow, gate, guide, chain } = johto;
  const rs = save(upTo('jh05_ecruteak_gym'));
  expect(go(rs, 'jh07_route_42').ok).toBe(true);
  finish(rs);
  expect(rs.completedStages).toContain('jh07_route_42');
  expect(rs.hms).toContain('strength');
  expect(gate(rs, 'jh07_mahogany_town')).toMatchObject({ unlocked: false, lockReasonKo: '담청시티 체육관에서 이기면 열려요' });
  expect(guide(rs)).toContain('38번도로');
  follow(rs, 'jh09_dragons_den');
  expect(rs.badges).toEqual(johto.db.rules.badges.map((b) => b.id));
  expect(upTo('jh09_dragons_den').filter((id) => !rs.completedStages.includes(id))).toEqual([]);
  expect(chain.indexOf('jh09_dragons_den')).toBe(57);
});

test('성도의 앞지르는 문은 잠겨 있고 이유를 말하며, 제때가 되면 열린다', () => {
  const { save, upTo, gate } = johto;
  for (const [from, to, before, lockReasonKo] of [
    ['jh04_goldenrod_city', 'jh08_radio_tower', 'jh07_mahogany_gym', '황토마을 체육관에서 이기면 열려요'],
    ['jrt_route_45', 'jh09_blackthorn_city', 'jh09_ice_path', '얼음샛길을 지나면 열려요'],
    ['jh02_route_30', 'jh02_route_31', 'jh01_catch_lesson', '포켓몬 잡는 법을 배우면 열려요'],
  ]) {
    const at = (list) => save([...new Set([...list, from])], { stageId: from });
    expect(gate(at(upTo(before).slice(0, -1)), to), to).toMatchObject({ unlocked: false, lockReasonKo });
    expect(gate(at(upTo(before)), to), to).toMatchObject({ unlocked: true, lockReasonKo: null });
  }
});

// What the doors let through before: [badges of its own order, the last part in order, parts finished out of turn, where the player stands].
const OLD = [
  ['42번도로', 'jh05_ecruteak_gym', ['jh07_route_42'], 'jh07_route_42'],
  ['황토마을을 지나 로켓단아지트까지', 'jh05_ecruteak_gym', ['jh07_route_42', 'jh07_mahogany_town', 'jh07_route_43', 'jh07_lake_of_rage', 'jh07_rocket_hideout'], 'jh07_rocket_hideout'],
  ['라디오타워 사건', 'jh04_goldenrod_city', ['jh08_radio_tower', 'jh08_underground', 'jh08_radio_tower_top'], 'jh08_radio_tower_top', { johto: { cover: '249' } }],
  ['배지 4로 검은먹시티', 'jh05_ecruteak_gym', ['jh09_blackthorn_city'], 'jrt_route_45'],
  ['배지 5로 용의 굴까지', 'jh06_cianwood_gym', ['jh09_blackthorn_city', 'jh09_blackthorn_gym', 'jh09_dragons_den'], 'jh09_dragons_den'],
  ['배지 7로 라디오타워를 빼고 27번도로까지', 'jh07_mahogany_gym', ['jh09_blackthorn_city', 'jh09_blackthorn_gym', 'jh09_dragons_den', 'jh10_master_ball', 'jh10_kimono_girls', 'jh10_cover_legend'], 'jh11_route_27'],
];

for (const [name, last, extra, stageId, over = {}] of OLD) {
  test(`예전 저장(${name} 먼저): 멈춘 이야기로 돌아가 배지 8과 날개를 얻고 전당에 오른다`, () => {
    const { db, world, chain, save, upTo, follow } = johto;
    const done = [...upTo(last), ...extra];
    const rs = save(done, { stageId, stageProgress: done.includes(stageId) ? { ...HUB } : { dialogueIdx: 0 }, ...over });
    // The next part of the story is the first one not played yet, never one behind it.
    expect(story.nextStoryHop(db, world, { ...rs, stageId: last, stageProgress: { ...HUB } }).goal.id).toBe(chain[chain.indexOf(last) + 1]);
    const bag = structuredClone(rs.bag);
    follow(rs, 'jh12_champion_lance', '249');
    expect([rs.badges.length, rs.johto.cover, rs.championCleared, rs.hallOfFame.length]).toEqual([8, '249', true, 1]);
    expect(upTo('jh12_champion_lance').filter((id) => !rs.completedStages.includes(id))).toEqual([]);
    expect(rs.hms.slice().sort()).toEqual(['cut', 'fly', 'rock-smash', 'strength', 'surf', 'waterfall', 'whirlpool']);
    // Nothing done out of turn is taken away or handed out again.
    expect(new Set(rs.completedStages).size).toBe(rs.completedStages.length);
    for (const [slug, qty] of Object.entries(bag)) if (slug.startsWith('tm-')) expect(rs.bag[slug], slug).toBe(qty);
  });
}

test('배지 없이 지나친 체육관은 이야기를 붙잡고, 개발자 모드로 뛰어넘은 곳은 붙잡지 않는다', () => {
  for (const { db, chain, save } of [johto, sinnoh, kanto, hoenn]) {
    const gyms = chain.filter((id) => story.getStage(db, id).unlockBadge != null);
    for (const gym of gyms) {
      const at = chain.indexOf(gym);
      // Behind the Gym of Saffron City come roads that wait for it themselves: the first two parts after them stand in.
      const after = db.region.id === 'kanto' ? chain.slice(at + 1).filter((id) => !story.getStage(db, id).storyAfter) : chain.slice(at + 1);
      const rs = save([...chain.slice(0, at), ...after.slice(0, 2)]);
      const past = () => story.isStoryPast(db, rs, gym);
      expect(past(), gym).toBe(false);
      rs.devMode = true;
      expect(past(), gym).toBe(true);
      rs.devMode = false;
      rs.badges.push(db.rules.badges.find((b) => b.index === story.getStage(db, gym).unlockBadge).id); // not every region asks for them in their order
      expect(past(), gym).toBe(true);
    }
  }
});

test('once the story of a town is told, its own doors open there: nobody has to walk out and come back', () => {
  let doors = 0;
  for (const id of ['sinnoh', 'johto', 'kanto', 'hoenn']) {
    const { db, world, stage, chain, save } = openRegion(id);
    for (const [at, list] of Object.entries(world.gates)) {
      if (!chain.includes(at) || chain.indexOf(at) < 1 || stage(at).type !== 'town') continue;
      const rs = save(chain.slice(0, chain.indexOf(at)), { stageId: at });
      for (const g of list.filter((x) => x.after === at)) {
        const door = story.getStageGates(db, world, rs, at).find((x) => x.to === g.to);
        // A ship whose pass comes later in the story stands there closed and says so (the harbour of One Island).
        const later = chain.indexOf(g.unlock?.requireStageCleared) > chain.indexOf(at);
        expect(door, `${at} → ${g.to}`).toMatchObject(later ? { unlocked: false, lockReasonKo: g.unlock.lockReasonKo } : { unlocked: true });
        doors += 1;
      }
    }
  }
  expect(doors).toBeGreaterThan(3);
});

test('whoever loses in the League finds the door back to the very room, in every region', () => {
  for (const id of ['sinnoh', 'johto', 'kanto', 'hoenn']) {
    const { db, world, chain, save, go, finish } = openRegion(id);
    const lobby = chain[chain.indexOf(db.region.leagueStageIds[0]) - 1];
    for (const room of db.region.leagueStageIds) {
      const rs = save(chain.slice(0, chain.indexOf(room)), { stageId: room, lastCenterStageId: lobby, championCleared: false, stageProgress: { dialogueIdx: 999, trainerIdx: 999 } });
      story.whiteoutToCenter(db, rs, world);
      for (let i = 0; i < 4 && rs.stageId !== room; i += 1) {
        const hop = story.nextStoryHop(db, world, rs);
        expect(hop?.gate, `${room}: 진 뒤 ${rs.stageId}에서 다시 들어갈 문`).toMatchObject({ unlocked: true });
        go(rs, hop.gate.to);
      }
      expect(rs.stageId, room).toBe(room);
      finish(rs);
      expect(rs.completedStages, room).toContain(room);
    }
  }
});

test('관동: 리그에서 진 뒤의 안내와 문은 석영고원을 지나 진 그 방을 가리킨다', () => {
  const { db, world, chain, save, gate, guide } = kanto;
  const { leagueStageIds: rooms } = db.region;
  const lobby = chain[chain.indexOf(rooms[0]) - 1];
  for (const room of rooms) {
    const rs = save(chain.slice(0, chain.indexOf(room)), { stageId: room, lastCenterStageId: lobby, championCleared: false, stageProgress: { dialogueIdx: 999 } });
    story.whiteoutToCenter(db, rs, world);
    expect([rs.stageId, story.nextStoryHop(db, world, rs).goal.id], room).toEqual([lobby, room]);
    const next = story.nextStoryHop(db, world, rs).gate.to;
    expect(gate(rs, next), room).toMatchObject({ unlocked: true, isStoryNext: true });
    expect(guide(rs), room).toMatch(/리그|사천왕|챔피언|방/);
  }
});

test('안내 문장은 장소 이름을 한 번만 말한다: `○○에서 ○○를 둘러보고`가 없다', () => {
  for (const region of [sinnoh, johto, kanto, hoenn]) {
    const { db, stage, guide } = region;
    const ids = db.story.stages.map((s) => s.id);
    const names = [...new Set(db.story.stages.flatMap((s) => [s.locationKo, s.nameKo]).filter(Boolean).flatMap((n) => n.split(' · ')))]
      .filter((n) => n.length > 2).sort((a, b) => b.length - a.length);
    const said = new Set();
    for (const [i, id] of ids.entries()) {
      for (const [n, stageProgress] of [{}, { dialogueIdx: 999 }, { ...HUB, afterDialogueIdx: 0 }, HUB].entries()) {
        const rs = Object.assign(createEmptyRegionState(db.region.id), { started: true, starterKey: db.region.starterIds[0], stageId: id, party: [createMon(db, db.region.starterIds[0], 60)],
          completedStages: ids.slice(0, n < 3 ? i : i + 1), badges: db.rules.badges.map((b) => b.id) });
        Object.assign(rs.stageProgress, stageProgress);
        if (stage(id)) said.add(guide(rs));
      }
    }
    expect(said.size).toBeGreaterThan(200);
    const twice = [...said].filter((text) => {
      let rest = text;
      return names.some((name) => { const parts = rest.split(name); rest = parts.join('#'); return parts.length > 2; });
    });
    expect(twice, db.region.id).toEqual([]);
  }
});

test('쪽수는 이 저장이 듣는 줄만 센다', () => {
  const lines = [{ text: '가' }, { text: '나', when: { path: 'cover', equals: '250' } }, { text: '다', when: { path: 'cover', equals: '249' } }, { text: '라' }];
  expect([0, 2, 3].map((i) => story.pageOf(lines, i, { cover: '249' }))).toEqual([[1, 3], [2, 3], [3, 3]]);
  expect(story.pageOf(lines, 1, { cover: '250' })).toEqual([2, 3]);
});
