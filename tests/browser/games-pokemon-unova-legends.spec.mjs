/** Unova, Wave 2-B: thirteen legends on both sides of the story, none of another region, and the seven battles played by hand. */
import { test, expect } from '@playwright/test';
import { mustCatch } from '../../public/v2/games/pokemon/engine/story.mjs';
import { gameData } from './games-kit.mjs';
import { openWalk } from './games-walk-kit.mjs';
import { useRegion } from '../../public/v2/games/pokemon/engine/region.mjs';

const { stages } = gameData('unova_story');
const { species } = gameData('pokedex');
const world = gameData('unova_world');
const SIDES = ['black2', 'white2'];
const THIRTEEN = ['494', ...Array.from({ length: 12 }, (_, i) => String(638 + i))];
const stage = (id) => stages.find((s) => s.id === id);
const on = (s, variant) => ({ ...s, ...(s.variants?.map[variant] || {}) });
const numberOf = (key) => String(key).split('-')[0];
const isLegend = (key) => { const sp = species[key] || species[numberOf(key)]; return Boolean(sp.isLegendary || sp.isMythical); };

// `openWalk` plays in Unova: whatever runs next in this worker starts from the first region again.
test.afterAll(() => useRegion(null));

/** `{ number: [[stage, key, level], …] }` of every legend that can be caught on one side. */
function legendsOf(variant) {
  const found = {};
  for (const s of stages.map((x) => on(x, variant))) {
    const wb = s.wildBoss;
    if (wb && wb.catchable !== false && isLegend(wb.key)) (found[numberOf(wb.key)] ||= []).push([s.id, wb.key, wb.level]);
  }
  return found;
}

const SAME = {
  494: [['un_pg_victini', '494', 50]], 638: [['un_cobalion', '638', 45]], 639: [['un_terrakion', '639', 45]], 640: [['un_virizion', '640', 45]],
  641: [['un_pg_tornadus', '641', 70]], 642: [['un_pg_thundurus', '642', 70]], 645: [['un_pg_landorus', '645-therian', 70]], 646: [['un_pg_kyurem', '646', 70]],
  647: [['un_pg_keldeo', '647', 50]], 648: [['un_pg_meloetta', '648', 50]], 649: [['un_pg_genesect', '649', 50]],
};
const OWN = {
  black2: { 643: [['un_pg_mirror_dragon', '643', 70]], 644: [['un_pg_dragonspiral', '644', 70]] },
  white2: { 643: [['un_pg_dragonspiral', '643', 70]], 644: [['un_pg_mirror_dragon', '644', 70]] },
};
for (const variant of SIDES) {
  test(`${variant}: 전설과 환상 13종을 모두 한 자리씩에서 잡을 수 있고, 다른 지방의 전설은 없다`, () => {
    const found = legendsOf(variant);
    expect(Object.keys(found).sort()).toEqual(THIRTEEN);
    expect(found).toEqual({ ...SAME, ...OWN[variant] });
  });
}

test('이야기의 큐레무는 싸우기만 하고, 잡는 것은 엔딩 뒤의 큐레무다', () => {
  for (const [variant, key] of [['black2', '646-black'], ['white2', '646-white']]) {
    expect(on(stage('un08_kyurem_story'), variant).wildBoss).toMatchObject({ key, level: 55, catchable: false, byHand: true });
    expect(mustCatch(on(stage('un08_kyurem_story'), variant), { variant, championCleared: true, completedStages: ['un08_kyurem_story'] })).toBe(false);
  }
  expect(stages.filter((s) => SIDES.some((v) => on(s, v).wildBoss?.catchable === false)).map((s) => s.id)).toEqual(['un08_kyurem_story']);
});

test('N의 용은 트레이너의 포켓몬이라 잡지 못하고, 그 자리에 야생 전설이 서지 않는다', () => {
  for (const [variant, dragon] of [['black2', '644'], ['white2', '643']]) {
    const s = on(stage('un_pg_ns_castle'), variant);
    expect([s.boss.nameKo, s.boss.party.filter((m) => isLegend(m.key)).map((m) => m.key), s.wildBoss ?? null], variant).toEqual(['N', [dragon], null]);
    expect(s.boss.party.some((m) => m.catchable === true)).toBe(false);
  }
});

test('놓쳐도 잃지 않는다: 엔딩 뒤의 전설은 잡아야 끝나고, 표지의 용은 놓치면 다시 선다', () => {
  for (const variant of SIDES) {
    for (const s of stages.map((x) => on(x, variant)).filter((x) => x.wildBoss && x.wildBoss.catchable !== false && isLegend(x.wildBoss.key))) {
      if (s.id === 'un_pg_dragonspiral') {
        expect(s.wildBoss).toMatchObject({ returns: true });
        expect(s.wildBoss.untilCaught).not.toBe(true);
        expect([mustCatch(s, { completedStages: [] }), mustCatch(s, { championCleared: true, completedStages: [s.id] })]).toEqual([false, true]);
      } else expect([s.wildBoss.untilCaught, mustCatch(s, { variant })], s.id).toEqual([true, true]);
    }
  }
});

test('전설 하나마다 네 가지 끝: 잡으면 끝나고, 쓰러뜨리거나 놓치거나 지면 그대로 기다린다', async () => {
  const w = await openWalk('unova');
  for (const variant of SIDES) {
    for (const [id, key] of Object.values(legendsOf(variant)).flat().filter(([at]) => at !== 'un_pg_dragonspiral')) {
      for (const outcome of ['win', 'fled', 'loss', 'caught']) {
        const rs = Object.assign(w.newGame(), { starterKey: '495', starterSlug: 'snivy', variant, championCleared: true, completedStages: [...w.chain], stageId: id });
        const play = (until) => {
          for (let i = 0; i < 300 && !until(); i += 1) {
            const act = w.screenOf(rs, { quick: true }).acts.find((a) => a.story);
            if (act) act.run();
            else w.S.advanceStage(w.db, rs, null, { world: w.world });
          }
          expect(until(), `${id} ${outcome}`).toBe(true);
        };
        const waits = () => rs.stageId === id && w.summary(rs).phase === 'wildBoss';
        play(waits);
        if (outcome === 'loss') {
          w.lose(rs, 'wildBoss');
          rs.stageId = id;
        } else w.win(rs, 'wildBoss', { outcome, key });
        if (outcome === 'caught') play(() => rs.completedStages.includes(id));
        else {
          expect(rs.completedStages, `${id} ${outcome}`).not.toContain(id);
          play(waits);
        }
        expect(rs.pokedexCaught.includes(key), `${id} ${outcome}`).toBe(outcome === 'caught');
      }
    }
  }
});

test('다른 지방에서 온 전설 11종은 야생에도 선물에도 없다', () => {
  const guests = [];
  const look = (at, key) => { if (key && isLegend(key) && !THIRTEEN.includes(numberOf(key))) guests.push(`${at}: ${key}`); };
  for (const s of stages) {
    for (const variant of SIDES) look(s.id, on(s, variant).wildBoss?.key);
    for (const e of [].concat(s.encounters || [])) look(s.id, e.key);
  }
  for (const g of world.gifts) look(g.id, g.key);
  for (const l of world.leads) for (const key of l.uncaught || []) look(l.stageId, key);
  expect(guests).toEqual([]);
});

test('손으로 싸우는 일곱 자리에만 byHand가 있다', () => {
  const MANUAL = ['un08_ghetsis', 'un08_kyurem_story', 'un_lg_iris', 'un_pg_benga_black', 'un_pg_benga_white', 'un_pg_n_seasons', 'un_pg_ns_castle'];
  for (const variant of SIDES) {
    const hand = stages.map((s) => on(s, variant)).filter((s) => [s.boss, s.wildBoss, ...(s.trainers || []), ...Object.values(s.starterRival || {})].some((f) => f?.byHand)).map((s) => s.id);
    expect(hand.sort(), variant).toEqual(MANUAL);
  }
  expect(stage('un08_kyurem_story').variants.map.black2.wildBoss.byHand).toBe(true);
  for (const id of MANUAL.filter((x) => x !== 'un08_kyurem_story')) expect(on(stage(id), 'black2').boss.byHand, id).toBe(true);
});
