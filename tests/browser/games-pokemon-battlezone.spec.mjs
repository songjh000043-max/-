/** 배틀존 순환 도로망: 새 스테이지 9곳, 지도·공중날기, 상시 모래바람, 마이스터의 집, 궁극기 전수자의 집, 하얀 바위. */
import { test, expect } from '@playwright/test';
import { openFromMenu } from './games-kit.mjs';
import { existsSync, readFileSync } from 'node:fs';
import { createEmptyRegionState, disableDevMode, enableDevMode, normalizeRegionState } from '../../public/v2/games/pokemon/engine/state.mjs';
import { createMon } from '../../public/v2/games/pokemon/engine/pokemon.mjs';
import { createBattle, stepBattle } from '../../public/v2/games/pokemon/engine/battle.mjs';
import { journeyGuide } from '../../public/v2/games/pokemon/engine/guide.mjs';
import { runSpeedMode } from '../../public/v2/games/pokemon/engine/speed.mjs';
import * as story from '../../public/v2/games/pokemon/engine/story.mjs';
import { countFinds } from '../../public/v2/games/pokemon/engine/finds.mjs';
import * as bz from '../../public/v2/games/pokemon/engine/battlezone.mjs';
import { habitatLines } from '../../public/v2/games/pokemon/ui/habitats.mjs';

const ROOT = new URL('../../public/v2/games/pokemon/', import.meta.url);
const json = (name) => JSON.parse(readFileSync(new URL(`data/${name}.json`, ROOT)));
const db = { pokedex: json('pokedex'), moves: json('moves'), items: json('items'), abilities: json('abilities'), rules: json('rules'), story: json('sinnoh_story'), world: json('sinnoh_world') };
const w = db.world;
const mapInfo = json('sinnoh_map_info');
const CHAMPION = 'ch17_champion_cynthia';
const ROADS = ['225', '226', '227', '228', '229', '230', '224'].map((n) => `bz_route_${n}`);
const TOWNS = { bz_survival_area: 'SURVIVAL_AREA', bz_resort_area: 'RESORT_AREA' };
const NAMES = {
  bz_route_224: '224번도로', bz_route_225: '225번도로', bz_route_226: '226번수로', bz_route_227: '227번도로', bz_route_228: '228번도로',
  bz_route_229: '229번도로', bz_route_230: '230번수로', bz_survival_area: '서바이벌에리어', bz_resort_area: '리조트에리어',
};
const LEVELS = { 224: [49, 52], 225: [47, 50], 226: [47, 50], 227: [51, 54], 228: [49, 52], 229: [47, 50], 230: [47, 50] };
const mainStages = db.story.stages.filter((s) => !s.id.startsWith('bz_'));
const upToChampion = mainStages.slice(0, mainStages.findIndex((s) => s.id === CHAMPION) + 1).map((s) => s.id);
const start = (stageId, extra = {}) => Object.assign(createEmptyRegionState('sinnoh'), {
  started: true, starterKey: '387', starterSlug: 'turtwig', stageId, championCleared: true, nationalDex: true,
  completedStages: [...upToChampion, 'pg_fight_area'], party: [createMon(db, '399', 60)], ...extra,
});
const gateTo = (rs, to) => story.getStageGates(db, w, rs, rs.stageId).find((g) => g.to === to);
/** Plays the place on screen to its end: lines, then every trainer. */
function settle(rs) {
  const stage = story.getStage(db, rs.stageId);
  while (['dialogue', 'afterDialogue'].includes(story.getStageProgressSummary(db, rs).phase)) story.advanceStage(db, rs);
  for (let guard = 0; story.isRoadStage(stage) && !rs.completedStages.includes(stage.id) && guard < 60; guard += 1) {
    const { phase } = story.getStageProgressSummary(db, rs);
    rs.stageProgress.lastBattle = { kind: phase, outcome: 'win', stageId: stage.id, trainerIdx: rs.stageProgress.trainerIdx };
    story.advanceStage(db, rs);
  }
}

/* ------------------------------------------------------------------ */
/* Engine                                                              */
/* ------------------------------------------------------------------ */

test('새 스테이지 9곳은 끝에 붙고, 원래 이야기 순서와 옛 저장 위치는 그대로다', () => {
  const ids = db.story.stages.map((s) => s.id);
  expect(ids.filter((id) => id.startsWith('bz_')).sort()).toEqual(Object.keys(NAMES).sort());
  expect(new Set(ids).size).toBe(ids.length);
  expect(story.getStage(db, 'pg_fight_area').nextStageId).toBe('pg_stark_mountain');
  expect(story.getStage(db, 'pg_stark_mountain').nextStageId).toBe('pg_survival_rival');
  expect(story.getStage(db, 'pg_survival_rival').nextStageId).toBe('pg_cynthia_rematch');
  db.story.stages.forEach((s, i) => expect(s.order, s.id).toBe(i + 1));
  const old = start('pg_stark_mountain', { stageProgress: { dialogueIdx: 4 } });
  delete old.battlezone;
  expect(normalizeRegionState(old)).toMatchObject({ stageId: 'pg_stark_mountain', stageProgress: { dialogueIdx: 4 }, battlezone: { meisterGift: false, meisterTrade: false } });
  expect(gateTo(start('pg_stark_mountain'), 'pg_fight_area')).toBeUndefined(); // 옆에 붙은 길로만 이어진다
  expect(gateTo(start('pg_stark_mountain'), 'bz_route_227').unlocked).toBe(true);
});

test('도로 데이터: 야생·트레이너·도구·그림·대사가 모두 실제로 있고 규칙에 맞는다', () => {
  const names = mainStages.flatMap((s) => [...(s.trainers || []), ...(s.boss ? [s.boss] : [])]).map((t) => t.nameKo);
  for (const id of ROADS) {
    const s = story.getStage(db, id);
    const [min, max] = LEVELS[id.slice(-3)];
    expect(story.isRoadStage(s), id).toBe(true);
    expect(s.encounters.pool.length, id).toBeGreaterThanOrEqual(7);
    for (const e of s.encounters.pool) {
      expect(db.pokedex.species[e.key], `${id} ${e.key}`).toBeTruthy();
      // The band is for the grass; the water has its own levels.
      expect(e.minLv <= e.maxLv && (Boolean(e.spot) || (e.minLv >= min && e.maxLv <= max)), `${id} ${e.key} Lv`).toBe(true);
      if (!e.spot) expect(habitatLines(db, {}, e.key).join('\n')).toContain(`야생 · ${NAMES[id]} (Lv.${e.minLv}`);
    }
    expect(s.trainers).toHaveLength(4);
    for (const t of s.trainers) {
      expect(names, t.nameKo).not.toContain(t.nameKo);
      names.push(t.nameKo);
      expect(t.prizeMult).toBeGreaterThan(0);
      expect(t.titleKo).toBeTruthy();
      expect(existsSync(new URL(`assets/${t.sprite}`, ROOT)), t.sprite).toBe(true);
      for (const line of [t.intro, t.outro, t.rematchLineKo]) expect(line.length > 4 && line.length <= 56, line).toBe(true);
      for (const p of t.party) {
        expect(db.pokedex.species[p.key] || db.pokedex.trainerSpecies[p.key], p.key).toBeTruthy();
        expect(p.level >= 51 && p.level <= 61, `${t.nameKo} Lv.${p.level}`).toBe(true);
      }
    }
    const items = w.routeItems[id];
    expect(items.field.length).toBeGreaterThan(1);
    expect(items.hidden.length).toBeGreaterThan(0);
    for (const it of [...items.field, ...items.hidden]) expect(db.items[it.item] || db.moves[it.item.slice(3)], it.item).toBeTruthy();
  }
  for (const id of Object.keys(NAMES)) {
    const s = story.getStage(db, id);
    for (const p of [s.bg, s.enemyGround, s.playerGround]) expect(existsSync(new URL(`assets/${p}`, ROOT)), p).toBe(true);
    for (const d of s.dialogues) {
      expect(d.text.length, d.text).toBeLessThanOrEqual(56);
      expect(existsSync(new URL(`assets/${d.sprite}`, ROOT)), d.sprite).toBe(true);
    }
  }
});

test('지도 정보: 스테이지·마을·타운맵 이름과 게이트 이름이 모두 맞물린다', () => {
  const places = new Map([...mapInfo.terrain, ...mapInfo.places].map((e) => [e.id, e]));
  for (const [id, nameKo] of Object.entries(NAMES)) {
    const mapId = w.stageToMapId[id];
    expect(mapId).toBe(TOWNS[id] || id.replace('bz_route_', 'ROUTE_'));
    expect(places.get(mapId).nameKo).toBe(nameKo);
    expect(story.getStage(db, id)).toMatchObject({ nameKo, locationKo: nameKo });
    expect(story.getTownForStage(w, id)?.nameKo ?? null).toBe(TOWNS[id] ? nameKo : null);
  }
  for (const [id, mapId] of Object.entries(TOWNS)) {
    expect(w.towns.find((t) => t.mapId === mapId)).toMatchObject({ hasCenter: true, stageIds: [id] });
    expect(places.get(mapId).flyId).toBe(mapId);
    expect(db.rules.flyLocations.some((f) => f.id === mapId)).toBe(true);
    expect(story.getTownStageForFly(db, mapId).id).toBe(id);
  }
  expect(w.towns.find((t) => t.id === 'survival_area').facilities).toEqual(['center', 'battleground', 'survival_tutor']);
  expect(w.towns.find((t) => t.id === 'resort_area').facilities).toEqual(['center', 'villa', 'ribbon_syndicate', 'resort_pond']);
  expect(w.towns.find((t) => t.id === 'fight_area').facilities[0]).toBe('frontier');
  for (const [from, gates] of Object.entries(w.gates)) {
    for (const g of gates.filter((x) => (NAMES[x.to] || NAMES[from]) && !w.sceneOf[x.to])) {
      const to = story.getStage(db, g.to);
      expect([to.locationKo, places.get(w.stageToMapId[g.to]).nameKo], `${from}→${g.to}`).toContain(g.labelKo);
      // 도로끼리는 언제나 되돌아오는 길이 있다.
      const back = from === CHAMPION ? 'ch17_e4_aaron' : from;
      if (!story.getStage(db, from).quest) expect(w.gates[g.to].some((x) => x.to === back), `${g.to}→${back}`).toBe(true);
    }
  }
});

const RING = ['pg_fight_area', 'bz_route_225', 'bz_survival_area', 'bz_route_226', 'bz_route_228', 'bz_route_229', 'bz_resort_area', 'bz_route_230', 'pg_fight_area'];
for (const [label, ring] of [['시계 방향', RING], ['반대 방향', [...RING].reverse()]]) {
  test(`순환 ${label}: 들어온 쪽은 늘 열려 있고, 반대편은 도로를 클리어하면 열린다`, () => {
    const rs = start('pg_fight_area');
    for (let i = 1; i < ring.length; i += 1) {
      const [from, id, next] = [ring[i - 1], ring[i], ring[i + 1]];
      expect(story.travelThroughGate(db, w, rs, id), `${from}→${id}`).toMatchObject({ ok: true });
      expect(rs.visitedLocations).toContain(w.stageToMapId[id]);
      if (id === 'pg_fight_area') break;
      expect(gateTo(rs, from), `${id}→${from}`).toMatchObject({ unlocked: true });
      if (TOWNS[id]) {
        settle(rs);
        expect(rs.visitedFlyIds).toContain(TOWNS[id]);
        expect(story.canUsePokemonCenter(db, rs, w)).toBe(true);
      } else {
        // (Once round, the last road leads back to where it began: a place known already stays open.)
        expect(gateTo(rs, next)).toMatchObject(next === ring[0] ? { unlocked: true } : { unlocked: false, lockReasonKo: '트레이너를 모두 이기면 열려요' });
        // 싸우다 말고 되돌아갔다 와도 막히지 않는다.
        expect(story.travelThroughGate(db, w, rs, from).ok).toBe(true);
        expect(story.travelThroughGate(db, w, rs, id).ok).toBe(true);
        settle(rs);
        expect(rs.completedStages).toContain(id);
        expect(countFinds(w, rs, id, db).missing.field).toBe(0);
        expect(story.getRematchableTrainers(db, rs, id)).toHaveLength(4);
      }
      expect(gateTo(rs, next).unlocked, `${id}→${next}`).toBe(true);
    }
    expect(rs.stageId).toBe('pg_fight_area');
    expect(rs.completedStages.filter((id) => id.startsWith('bz_'))).toHaveLength(7);
  });
}

test('어느 길로 들어와도 막다른 상태가 없고, 저장을 거쳐도 들어온 쪽을 기억한다', () => {
  for (const [from, gates] of Object.entries(w.gates)) {
    for (const g of gates.filter((x) => NAMES[x.to])) {
      const rs = normalizeRegionState(start(from, { completedStages: [...upToChampion, 'pg_fight_area', from, ...(g.after ? [g.after] : [])] }));
      expect(story.travelThroughGate(db, w, rs, g.to), `${from}→${g.to}`).toMatchObject({ ok: true });
      const live = normalizeRegionState(JSON.parse(JSON.stringify(rs)));
      const open = story.getStageGates(db, w, live, live.stageId).filter((x) => x.unlocked);
      expect(open.length, `${from}→${g.to}`).toBeGreaterThan(0);
      if (w.gates[g.to].some((x) => x.to === from)) expect(open.map((x) => x.to)).toContain(from);
    }
  }
  const lost = start('bz_route_226');
  expect(story.getStageGates(db, w, lost, lost.stageId).every((g) => g.unlocked)).toBe(true);
});

test('챔피언이 되기 전에는 배틀존 도로와 224번도로가 잠기고, 개발자 모드는 전부 연다', () => {
  const before = upToChampion.filter((id) => id !== CHAMPION);
  const TOLD = '파이트에리어의 이야기를 마치면 열려요';
  for (const [stageId, to, why, by] of [['ch16_victory_road', 'pg_victory_road_marley', '챔피언이 되면 열려요', CHAMPION], ['pg_fight_area', 'bz_route_225', TOLD, 'pg_fight_area'], ['pg_fight_area', 'bz_route_230', TOLD, 'pg_fight_area']]) {
    const rs = start(stageId, { championCleared: false, completedStages: [...before] });
    expect(gateTo(rs, to)).toMatchObject({ unlocked: false, lockReasonKo: why });
    expect(story.getStageGates(db, w, rs, stageId, true).every((g) => g.unlocked)).toBe(true);
    rs.completedStages.push(by, stageId); // (and the two waiting in the Fight Area beaten)
    expect(gateTo(rs, to).unlocked).toBe(true);
  }
  for (const id of ['ch16_victory_road', 'ch17_e4_aaron', CHAMPION]) {
    const rs = start(id);
    // Route 224 lies behind the inner Victory Road: that comes first, once.
    expect(story.travelThroughGate(db, w, rs, 'bz_route_224').ok, id).toBe(false);
    rs.completedStages.push('pg_victory_road_marley');
    expect(story.travelThroughGate(db, w, rs, 'bz_route_224').ok, id).toBe(true);
    expect(story.travelThroughGate(db, w, rs, 'ch16_victory_road').ok).toBe(true);
  }
  const hub = start('pg_fight_area');
  expect(story.getStageGates(db, w, hub, hub.stageId).map((g) => [g.to, g.direction, g.unlocked])).toEqual([
    ['bz_route_225', 'north', true], ['bz_route_230', 'east', true], ['ch11_snowpoint_gym', 'west', true],
  ]);
});

test('이야기 안내와 스피드 모드는 새 도로로 끌려가지 않는다', async () => {
  const done = { dialogueIdx: 100, afterDialogueIdx: 100, trainerIdx: 100, bossDone: true, rivalDone: true };
  for (const id of ['pg_fight_area', ...Object.keys(NAMES)]) {
    const rs = start(id, { completedStages: [...upToChampion, 'pg_fight_area', id], stageProgress: done });
    const guide = journeyGuide(db, rs, story.getStageProgressSummary(db, rs));
    expect(story.getLegendLeads(db, w, rs).some((l) => NAMES[l.stageId])).toBe(false);
    if (id === 'bz_route_227') { // the mountain of the story is its very next door
      expect(guide).toBe('227번도로 북쪽 하드마운틴으로 가세요');
      continue;
    }
    expect(guide, id).toMatch(/^타운맵의 \? 표시를 눌러 .+ 가서 소문을 확인하세요$/);
    for (const name of Object.values(NAMES)) expect(guide).not.toContain(name);
  }
  const api = { points: { balance: () => 400, spend: () => true } };
  for (const id of Object.keys(NAMES)) {
    const rs = start(id, { completedStages: [...upToChampion, 'pg_fight_area', id], stageProgress: done });
    const res = await runSpeedMode(db, rs, api, { budget: 20, world: w });
    expect([res.reason, res.turns, rs.stageId], id).toEqual(['side_place', 0, id]);
  }
  const hub = start('pg_fight_area', { completedStages: upToChampion, stageProgress: done });
  await runSpeedMode(db, hub, api, { budget: 5, world: w });
  expect(NAMES[hub.stageId]).toBeUndefined();
});

test('쉐이미·마나피 소문은 새 도로와 지도 칸이 같아도 서로 가리지 않는다', () => {
  for (const [lead, road, mapId] of [['pg_shaymin', 'bz_route_224', 'ROUTE_224'], ['pg_manaphy', 'bz_route_230', 'ROUTE_230']]) {
    expect([w.stageToMapId[lead], w.stageToMapId[road]]).toEqual([mapId, mapId]);
    const rs = start(road, { bag: { 'oaks-letter': 1 }, completedStages: [...upToChampion, 'pg_fight_area', 'pg_cynthia_rematch', road] });
    const find = () => story.getLegendLeads(db, w, rs).find((l) => l.stageId === lead);
    expect(find()).toMatchObject({ mapId, state: 'open' });
    expect(story.travelToLead(db, w, rs, lead).ok).toBe(true);
    expect(rs.stageId).toBe(lead);
    rs.completedStages.push(lead);
    rs.pokedexCaught.push(story.getStage(db, lead).wildBoss.key);
    expect(find()).toBeUndefined();
    expect(rs.completedStages).toContain(road);
  }
  // 도로를 클리어해도 소문이 사라지지 않고, 소문을 마쳐도 도로가 클리어되지 않는다.
  const rs = start('pg_shaymin', { completedStages: [...upToChampion, 'pg_fight_area', 'pg_cynthia_rematch', 'pg_shaymin'] });
  expect(story.travelThroughGate(db, w, rs, 'bz_route_224').ok).toBe(true);
  expect(story.getStageProgressSummary(db, rs)).toMatchObject({ phase: 'dialogue', road: true });
});

test('228번도로: 야생·트레이너·재대결 모두 처음부터 모래바람이고, 다른 날씨가 끝나면 다시 분다', () => {
  const stage = story.getStage(db, 'bz_route_228');
  const battleIn = (stageId, extra = {}) => {
    const rs = start(stageId, { party: [createMon(db, '143', 100, { ability: null, moves: ['rain-dance', 'splash'] })] });
    const foe = createMon(db, '76', 60, { ability: null, moves: ['splash'] });
    return { rs, battle: createBattle(db, { kind: 'wild', wildMon: foe, regionState: rs, stageId, ...extra }) };
  };
  const { rs, battle } = battleIn('bz_route_228');
  expect(battle).toMatchObject({ weather: 'sand', baseWeather: 'sand' });
  expect(battle.introEvents[0]).toMatchObject({ type: 'weather', value: 'sand' });
  expect(createBattle(db, { kind: 'trainer', enemyTrainer: stage.trainers[0], regionState: rs, stageId: stage.id }).weather).toBe('sand');
  rs.completedStages.push(stage.id);
  rs.metTrainers = { [stage.id]: [0] };
  rs.activeBattle = null;
  expect(story.startTrainerRematch(db, rs, stage.id, 0).battle.weather).toBe('sand');

  const turn = (moveIdx, b = battle) => {
    for (const side of [b.playerSide, b.enemySide]) side.team[side.activeIdx].hp = side.team[side.activeIdx].maxHp;
    return stepBattle(db, b, { type: 'move', moveIdx }, rs).events.map((e) => e.text || '').join('\n');
  };
  const splash = battle.playerSide.team[0].moves.findIndex((m) => m.slug === 'splash');
  const rain = battle.playerSide.team[0].moves.findIndex((m) => m.slug === 'rain-dance');
  for (let i = 0; i < 9; i += 1) expect(turn(splash)).toContain('모래바람에 피해를 입었다');
  expect(battle.weather).toBe('sand');
  turn(rain);
  expect(battle.weather).toBe('rain');
  let log = '';
  for (let i = 0; i < 5 && battle.weather === 'rain'; i += 1) log += turn(splash);
  expect(log).toContain('다시 모래바람이 불기 시작했다!');
  expect(battle.weather).toBe('sand');
  for (let i = 0; i < 7; i += 1) turn(splash);
  expect(battle.weather).toBe('sand');
  // 다른 도로와 시설 배틀(stageId 없음)은 그대로다.
  expect(battleIn('bz_route_227').battle).toMatchObject({ weather: null });
  expect(battleIn('bz_route_228', { stageId: null }).battle).toMatchObject({ weather: null });
});

test('마이스터: 선물·교환은 한 번씩이고, 알·엉뚱한 종·마지막 포켓몬은 거절한다', () => {
  const golduck = createMon(db, '55', 47, { heldItem: 'leftovers' });
  const rs = start('bz_route_226', { party: [golduck], bag: {} });
  expect(bz.claimMeisterGift(rs)).toEqual([{ slug: 'rare-candy', qty: 3 }, { slug: 'luxury-ball', qty: 5 }]);
  expect(bz.claimMeisterGift(rs)).toEqual([]);
  expect(rs.bag).toEqual({ 'rare-candy': 3, 'luxury-ball': 5 });
  expect(bz.tradeWithMeister(db, rs, 0)).toMatchObject({ ok: false, reason: '마지막 한 마리예요' });
  const ko = createMon(db, '399', 10);
  ko.hp = 0;
  rs.party.push(ko, { isEgg: true, key: '55', hp: 1 });
  expect(bz.checkMeisterTrade(rs, 0).ok).toBe(false);
  expect(bz.checkMeisterTrade(rs, 2).label).toContain('알');
  ko.hp = ko.maxHp;
  expect(bz.checkMeisterTrade(rs, 1).ok).toBe(false);
  const res = bz.tradeWithMeister(db, rs, 0);
  expect(res.ok).toBe(true);
  expect(rs.party[0]).toMatchObject({ key: '129', level: 47, nickname: 'Karpador', heldItem: 'mystic-water', ivs: { hp: 31, atk: 31, def: 31, spa: 31, spd: 31, spe: 31 } });
  expect(rs.party).toHaveLength(3);
  expect(rs.bag.leftovers).toBe(1);
  expect(rs.pokedexCaught).toContain('129');
  rs.party.push(createMon(db, '54', 20));
  expect(bz.tradeWithMeister(db, rs, 3).ok).toBe(false);

  const advice = bz.nextDexTargets(db, rs, (key) => habitatLines(db, rs, key));
  expect(advice).toHaveLength(3);
  for (const t of advice) {
    expect(rs.pokedexCaught).not.toContain(t.key);
    expect(habitatLines(db, rs, t.key)).toContain(t.line);
  }
  rs.pokedexSeen = ['450'];
  expect(bz.nextDexTargets(db, rs, (key) => habitatLines(db, rs, key))[0].key).toBe('450');
  rs.pokedexCaught = Object.keys(db.pokedex.species);
  expect(bz.nextDexTargets(db, rs, (key) => habitatLines(db, rs, key))).toEqual([]);
  // The species of other regions are never recommended: with only them left, the list is empty.
  const elsewhere = Object.keys(db.pokedex.otherRegionKo);
  expect(elsewhere).toHaveLength(54); // 전설 6 + 성도 Wave 1의 29종 + 호연 Wave 1의 새 종 19(L-121)
  Object.assign(rs, { nationalDex: true, pokedexSeen: elsewhere, pokedexCaught: Object.keys(db.pokedex.species).filter((k) => !elsewhere.includes(k)) });
  expect(bz.nextDexTargets(db, rs, (key) => habitatLines(db, rs, key))).toEqual([]);
  rs.pokedexCaught = rs.pokedexCaught.filter((k) => k !== '450');
  expect(bz.nextDexTargets(db, rs, (key) => habitatLines(db, rs, key), 10).map((t) => t.key)).toEqual(['450']);
});

test('궁극기: 실제 수치로 등록되고, 마지막 진화형만 배우며, 쓴 다음 턴은 쉰다', () => {
  for (const [key, slug, nameKo, type] of [['389', 'frenzy-plant', '하드플랜트', 'grass'], ['392', 'blast-burn', '블러스트번', 'fire'], ['395', 'hydro-cannon', '하이드로캐논', 'water']]) {
    expect(db.moves[slug]).toMatchObject({ slug, nameKo, type, category: 'special', power: 150, accuracy: 90, pp: 5 });
    expect(db.moves[slug].flags).toContain('recharge');
    expect(Object.keys(db.moves[slug])).toEqual(Object.keys(db.moves['hyper-beam']));
    const mon = createMon(db, key, 60);
    expect(bz.checkUltimate(db, createMon(db, String(key - 1), 60)).ok).toBe(false);
    expect(mon.moves).toHaveLength(4);
    expect(bz.teachUltimate(db, mon)).toMatchObject({ ok: false, needsReplace: true, move: slug });
    expect(bz.teachUltimate(db, mon, 2)).toMatchObject({ ok: true, move: slug });
    expect(mon.moves[2]).toEqual({ slug, pp: 5, maxPp: 5 });
    expect(bz.teachUltimate(db, mon, 1).ok).toBe(false);
  }
  const rs = start('bz_route_227', { party: [createMon(db, '395', 60, { moves: ['hydro-cannon', 'splash'] })] });
  const battle = createBattle(db, { kind: 'wild', regionState: rs, wildMon: createMon(db, '242', 100, { ability: null, moves: ['splash'] }), stageId: null });
  const foe = battle.enemySide.team[0];
  for (let i = 0; i < 12 && foe.hp === foe.maxHp; i += 1) {
    battle.playerSide.team[0].moves[0].pp = 5;
    stepBattle(db, battle, { type: 'move', moveIdx: 0 }, rs);
  }
  expect(foe.hp).toBeLessThan(foe.maxHp);
  expect(battle.playerSide.volatile.recharge).toBe(true);
  const hp = foe.hp;
  stepBattle(db, battle, { type: 'move', moveIdx: 1 }, rs);
  expect(foe.hp).toBe(hp);
  expect(battle.playerSide.volatile.recharge).toBe(false);
});

test('저장: 깨진 값도 안전하고, 개발자 모드를 끄면 바이트까지 되돌아온다', () => {
  for (const bad of [undefined, null, 3, 'x', [], { meisterGift: 'yes', junk: 1 }]) {
    expect(bz.normalizeBattlezone(bad)).toEqual({ meisterGift: false, meisterTrade: false });
  }
  const raw = { meisterGift: true, meisterTrade: false };
  expect(bz.normalizeBattlezone(raw)).toEqual(raw);
  expect(bz.normalizeBattlezone(raw)).not.toBe(raw);
  const src = start('pg_fight_area', { party: [createMon(db, '399', 60), createMon(db, '55', 50)] });
  story.travelThroughGate(db, w, src, 'bz_route_225');
  const save = { currentRegion: 'sinnoh', regions: { sinnoh: src } };
  const before = JSON.stringify(src);
  enableDevMode(db, save, 'sinnoh', (k, l, o) => createMon(db, k, l, o));
  const dev = save.regions.sinnoh;
  story.travelThroughGate(db, w, dev, 'bz_survival_area', true);
  bz.claimMeisterGift(dev);
  dev.party.push(createMon(db, '55', 50));
  expect(bz.tradeWithMeister(db, dev, dev.party.length - 1).ok).toBe(true);
  disableDevMode(save);
  expect(JSON.stringify(save.regions.sinnoh)).toBe(before);
});

/* ------------------------------------------------------------------ */
/* Screens                                                             */
/* ------------------------------------------------------------------ */

async function boot(page, { admin = false } = {}) {
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error' && !m.location().url.endsWith('favicon.ico')) errors.push(m.text()); });
  page.on('response', (r) => { if (r.status() >= 400 && !r.url().endsWith('favicon.ico')) errors.push(`${r.status()} ${r.url()}`); });
  await page.setViewportSize({ width: 1280, height: 860 });
  await page.goto(`http://127.0.0.1:${process.env.PK_PORT || '4173'}/v2/games/pokemon/data/regions.json`);
  await page.addStyleTag({ url: '/v2/style.css' });
  await page.evaluate(async (isAdmin) => {
    window.__pkFastAnim = true;
    document.body.innerHTML = '<div class="game-host" data-game="pokemon"></div><div id="toast" hidden></div>';
    const { mount } = await import('/v2/games/pokemon/main.mjs');
    await mount(document.querySelector('.game-host'), {
      user: { isAdmin },
      store: { key: 'dc-game:pokemon:battlezone-test', set() {} },
      points: { balance: () => 50, spend: () => true, onChange: () => () => {} },
    });
  }, admin);
  const visit = (stageId, extra = {}, party = [['392', 60], ['55', 47], ['445', 60]]) => page.evaluate(async ([id, more, mons]) => {
    const { createMon } = await import('/v2/games/pokemon/engine/pokemon.mjs');
    const debug = window.__pkDebug;
    const save = debug.getState();
    save.currentRegion = 'sinnoh';
    const stages = debug.getDb().story.stages.map((s) => s.id);
    Object.assign(save.regions.sinnoh, {
      started: true, stageId: id, activeBattle: null, bag: {}, money: 5000, playerName: '재효', championCleared: true, nationalDex: true,
      giftsClaimed: ['togepi_egg', 'riolu_egg'], hms: ['fly'], visitedFlyIds: ['TWINLEAF_TOWN', 'FIGHT_AREA'],
      completedStages: stages.slice(0, stages.indexOf('pg_fight_area') + 1),
      stageProgress: { dialogueIdx: 100, afterDialogueIdx: 100, trainerIdx: 100, bossDone: true, rivalDone: true },
      party: mons.map(([key, level]) => createMon(debug.getDb(), key, level, { shiny: false })), ...more,
    });
    await debug.setState(save);
  }, [stageId, extra, party]);
  const region = () => page.evaluate(() => window.__pkDebug.getState().regions.sinnoh);
  const shot = async (name) => {
    if (process.env.PK_SHOTS_DIR) await page.screenshot({ path: `${process.env.PK_SHOTS_DIR}/${name}.png` });
  };
  /** No sideways scrolling, 40 px buttons and 11 px text in `area`, at every pane width. */
  const fits = async (area, name) => {
    for (const width of [320, 360, 390, 420, 1280]) {
      await page.setViewportSize({ width, height: width === 1280 ? 860 : 800 });
      await expect.poll(() => page.evaluate((sel) => {
        const out = [];
        const over = document.documentElement.scrollWidth - innerWidth;
        if (over > 0) out.push(`page +${over}`);
        for (const box of document.querySelectorAll(sel)) {
          for (const n of [box, ...box.querySelectorAll('*')]) {
            const r = n.getBoundingClientRect();
            if (!r.width) continue;
            if (r.right > innerWidth + 0.5 || r.left < -0.5) out.push(`${n.className} ${r.left}-${r.right}`);
            if (n.tagName === 'BUTTON' && r.height < 39.5 && !n.matches('.pk-close-btn')) out.push(`${n.textContent} h${r.height}`);
            if (n.childElementCount === 0 && n.textContent.trim() && r.height > 2 && parseFloat(getComputedStyle(n).fontSize) < 11) out.push(`${n.textContent} font`);
            if (n.tagName === 'BUTTON' && n.scrollWidth > n.clientWidth + 1) out.push(`${n.textContent} clipped`);
          }
        }
        return out;
      }, area), { message: `${name} ${width}` }).toEqual([]);
      if ([360, 390, 1280].includes(width)) await shot(`${name}-${width}`);
    }
    await page.evaluate(() => { document.documentElement.dataset.theme = 'dark'; });
    await page.setViewportSize({ width: 390, height: 800 });
    if (process.env.PK_SHOTS_DIR) await page.waitForTimeout(450); // 색 전환이 끝난 뒤에 찍는다
    await shot(`${name}-dark`);
    await page.evaluate(() => { delete document.documentElement.dataset.theme; });
    await page.setViewportSize({ width: 1280, height: 860 });
  };
  return { errors, visit, region, shot, fits };
}
const gateBtn = (page, id) => page.locator(`[data-pk-gate="${id}"]`);
/** A place of the board, or the group that holds it. */
const facility = (page, id) => page.locator(`[data-pk-facility="${id}"], [data-pk-hub-holds~="${id}"]`).first();
const modal = (page, name) => page.locator(`[data-pk-modal="${name}"]`);
const CONTROLS = '.pk-gates, .pk-hub-row';

test('화면: 파이트에리어의 배틀프런티어 버튼, 북쪽 길로 서바이벌에리어까지 걸어가면 공중날기가 열린다', async ({ page }) => {
  const { errors, visit, region, fits } = await boot(page);
  await visit('pg_fight_area');
  const [first, center] = await Promise.all(['frontier', 'center'].map((id) => facility(page, id).boundingBox()));
  expect(first.x).toBeLessThan(center.x);
  await expect(facility(page, 'frontier')).toHaveClass(/pk-btn-primary/);
  await expect(page.locator('[data-pk-gate]')).toHaveCount(3);
  await expect(gateBtn(page, 'ch11_snowpoint_gym')).toContainText('선단시티행 배 타기');
  await fits(CONTROLS, 'fight-area');

  await gateBtn(page, 'bz_route_225').click();
  await expect(page.locator('.pk-header')).toContainText('225번도로');
  await expect(gateBtn(page, 'pg_fight_area')).toBeEnabled();
  await expect(gateBtn(page, 'bz_survival_area')).toHaveCount(0); // 대사 중에는 열린 길만 보인다
  await visit('bz_route_225', { completedStages: [...(await region()).completedStages, 'bz_route_225'] });
  await gateBtn(page, 'bz_survival_area').click();
  await expect(page.locator('.pk-dialogue')).toContainText('어서 오게');
  await expect.poll(async () => {
    const rs = await region();
    if (rs.stageProgress.dialogueIdx < 3) await page.evaluate(() => document.querySelector('.pk-dialogue-skip, .pk-dialogue')?.click());
    return rs.visitedFlyIds.includes('SURVIVAL_AREA');
  }).toBe(true);
  await expect(facility(page, 'battleground')).toBeVisible();
  await expect(facility(page, 'survival_tutor')).toBeVisible();
  await expect(facility(page, 'center')).toBeVisible();
  await expect(page.locator('.pk-stage:not(.pk-stage-ghost) .pk-town-name')).toHaveText('서바이벌에리어');
  await expect(page.locator('.pk-stage:not(.pk-stage-ghost) .pk-road-view')).toBeVisible();
  expect(errors).toEqual([]);
});

test('화면: 타운맵은 배틀존 마을을 칠하고, 소문 표시와 공중날기가 함께 된다', async ({ page }) => {
  const { errors, visit, region, shot } = await boot(page);
  await visit('bz_route_224', { visitedFlyIds: ['FIGHT_AREA', 'SURVIVAL_AREA', 'RESORT_AREA'], bag: { 'oaks-letter': 1 },
    completedStages: [...upToChampion, 'pg_fight_area', 'pg_cynthia_rematch', 'bz_route_224', 'bz_survival_area', 'bz_resort_area'] });
  const openMap = () => openFromMenu(page, 'map');
  const zone = (id) => modal(page, 'town-map').locator(`[data-pk-map-zone="${id}"]`);
  await openMap();
  for (const id of ['FIGHT_AREA', 'SURVIVAL_AREA', 'RESORT_AREA']) await expect(zone(id)).toHaveClass(/is-visited/);
  for (const id of ['ROUTE_224', 'ROUTE_230']) await expect(zone(id).locator('.pk-tmap-mark')).toHaveText('?');
  await expect(modal(page, 'town-map').locator('[data-pk-map-player="ROUTE_224"]')).toHaveCount(1);
  await shot('town-map-1280');
  await zone('RESORT_AREA').locator('.pk-tmap-piece').first().click();
  await expect(page.locator('.pk-header')).toContainText('리조트에리어');
  await expect(facility(page, 'center')).toBeVisible();
  await expect(page.getByRole('button', { name: /원래 위치로/ })).toHaveCount(0); // the way on is by its own roads
  await visit('bz_route_224', { currentFlyId: null, bag: { 'oaks-letter': 1 }, completedStages: [...upToChampion, 'pg_fight_area', 'pg_cynthia_rematch', 'bz_route_224', 'bz_survival_area', 'bz_resort_area'] });
  await expect(page.locator('.pk-header')).toContainText('224번도로');
  // 하얀 바위 → 꽃의 낙원 → 다시 224번도로
  await facility(page, 'white_stone').click();
  await page.locator('[data-pk-bz="stone-go"]').click();
  await expect.poll(async () => (await region()).stageId).toBe('pg_shaymin');
  await visit('bz_route_224', { completedStages: [...upToChampion, 'pg_fight_area', 'pg_cynthia_rematch', 'bz_route_224'] });
  await facility(page, 'white_stone').click();
  await expect(page.locator('[data-pk-bz="stone-lock"]')).toContainText('초대');
  await expect(page.locator('[data-pk-bz="stone-go"]')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('화면: 228번도로는 모래가 날리고, 동작 줄이기·빠른 진행이면 연출이 없다', async ({ page }) => {
  const { errors, visit, shot, fits } = await boot(page);
  const done = { completedStages: [...upToChampion, 'pg_fight_area', 'bz_route_228'] };
  await visit('bz_route_228', done);
  await expect(page.locator('.pk-dialogue')).toContainText('모래바람이 그치지 않아요');
  await expect(page.locator('.pk-bz-sand')).toHaveCount(0);
  await page.evaluate(() => { window.__pkFastAnim = false; });
  await visit('bz_route_228', done);
  await expect(page.locator('.pk-stage > .pk-bz-sand')).toHaveCount(1);
  expect(await page.locator('.pk-bz-sand').evaluate((n) => getComputedStyle(n).pointerEvents)).toBe('none');
  await fits(`${CONTROLS}, [data-pk-facility="ultimate_tutor"]`, 'route-228');
  await page.locator('[data-pk-action="wild"]').click();
  await expect(page.locator('.pk-weather-pill')).toHaveText('모래바람'); // it never ends: no turns
  await expect(page.locator('.pk-bz-sand')).toHaveCount(1);
  await expect(page.locator('.pk-dialogue')).toContainText('무엇을 할까', { timeout: 20000 });
  await shot('route-228-battle-1280');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await visit('bz_route_228', done);
  await expect(page.locator('.pk-bz-sand')).toHaveCount(0);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await visit('bz_route_227', { completedStages: [...upToChampion, 'pg_fight_area', 'bz_route_227'] });
  await expect(page.locator('.pk-bz-sand')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('화면: 마이스터의 집 — 선물·도감 조언·교환 확인, 좁은 폭에서도 넘치지 않는다', async ({ page }) => {
  const { errors, visit, region, fits } = await boot(page);
  await visit('bz_route_226', { completedStages: [...upToChampion, 'pg_fight_area', 'bz_route_226'] });
  await facility(page, 'meister').click();
  const box = modal(page, 'meister');
  await expect(box.locator('[data-pk-bz-target]')).toHaveCount(3);
  expect((await region()).bag['rare-candy'] || 0).toBe(0); // the welcome gift waits to be taken
  await box.locator('[data-pk-bz="welcome"]').click();
  await expect(box.locator('[data-pk-bz="welcome"]')).toHaveCount(0);
  expect(await region()).toMatchObject({ pointsSpent: 1, bag: { 'rare-candy': 3, 'luxury-ball': 5 } });
  await expect(box.locator('[data-pk-fac-pick="0"]')).toBeDisabled();
  await fits('[data-pk-modal="meister"] .pk-modal', 'meister');
  await box.locator('[data-pk-fac-pick="1"]').click();
  await expect(box.locator('[data-pk-bz="confirm"]')).toContainText('Karpador');
  await fits('[data-pk-modal="meister"] .pk-modal', 'meister-confirm');
  await box.locator('[data-pk-bz="cancel"]').click();
  expect((await region()).party[1].key).toBe('55');
  await box.locator('[data-pk-fac-pick="1"]').click();
  await box.locator('[data-pk-bz="trade"]').click();
  await expect(box.locator('[data-pk-bz="traded"]')).toBeVisible();
  expect((await region()).party[1]).toMatchObject({ key: '129', nickname: 'Karpador', level: 47 });
  await page.keyboard.press('Escape');
  await facility(page, 'meister').click();
  await expect(box.locator('[data-pk-fac-pick]')).toHaveCount(0);
  expect((await region()).bag['rare-candy']).toBe(3);
  expect(errors).toEqual([]);
});

test('화면: 궁극기 전수자의 집 — 잊을 기술을 골라 배우고, 안 배우고 나올 수도 있다', async ({ page }) => {
  const { errors, visit, region, fits } = await boot(page);
  await visit('bz_route_228', { completedStages: [...upToChampion, 'pg_fight_area', 'bz_route_228'] });
  await facility(page, 'ultimate_tutor').click();
  const box = modal(page, 'ultimate-tutor');
  await expect(box.locator('[data-pk-fac-pick="0"]')).toContainText('블러스트번');
  await expect(box.locator('[data-pk-fac-pick="1"]')).toBeDisabled();
  await fits('[data-pk-modal="ultimate-tutor"] .pk-modal', 'ultimate-tutor');
  await box.locator('[data-pk-fac-pick="0"]').click();
  await modal(page, 'move-learn').getByRole('button', { name: '배우지 않기' }).click();
  await modal(page, 'move-learn').getByRole('button', { name: '배우지 않는다' }).click();
  await expect(box).toBeVisible();
  await box.locator('[data-pk-fac-pick="0"]').click();
  await modal(page, 'move-learn').locator('.pk-move-card.is-pick').first().click();
  await expect(box.locator('.pk-fac-line')).toContainText('소중히 쓰거라'); // the learn scene says "배웠다", the tutor does not repeat it
  expect((await region()).party[0].moves[0]).toEqual({ slug: 'blast-burn', pp: 5, maxPp: 5 });
  await expect(box.locator('[data-pk-fac-pick="0"]')).toBeDisabled();
  expect(errors).toEqual([]);
});
