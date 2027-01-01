/**
 * A bot walks the whole story of every region (`games-walk-kit.mjs`, no page): by the guide alone, after wandering about at random,
 * and from saves older versions left behind (`games-walk-saves.json.gz`: real ones of every version, written by its own engine).
 * `PK_ROOT=<checkout>/public/v2/games/pokemon` walks another checkout.
 */
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { gunzipSync } from 'node:zlib';
import { test, expect } from '@playwright/test';
import { readRegions, startedRegions } from './games-kit.mjs';
import { GAME_ROOT, openWalk, seeded } from './games-walk-kit.mjs';

test.describe.configure({ mode: 'parallel', timeout: 240000 });

/** Seeds of the random walks per region (`PK_SEEDS`: more of them, by hand). */
const SEEDS = Number(process.env.PK_SEEDS) || 8;
/** Every region with a story, and what it is called without `지방`. */
const REGIONS = Object.fromEntries(startedRegions().map((id) => [id, readRegions().find((r) => r.id === id).nameKo.replace(/지방$/, '')]));
const { FIRST } = await import(pathToFileURL(`${GAME_ROOT}/engine/migrate.mjs`).href);

/** What the bot has to say while it walks: every line is something a player would trip over. */
function diary() {
  const lines = new Set();
  return { lines, note: (kind, text) => lines.add(`${kind} | ${text}`), done: () => expect([...lines]).toEqual([]) };
}

/**
 * Kanto waits near its end for the League beaten once more (`clearRule: kantoLeagueCleared`): that is done as soon as it is asked for,
 * room by room, and the walk goes on. The other regions just follow.
 */
const RULE = 'kantoLeagueCleared';
function follow(w, rs, { until = null, ...opts } = {}) {
  const wait = w.chain.findIndex((id) => w.stage(id).clearRule === RULE);
  const goal = until ? w.chain.indexOf(until) : Infinity;
  if (wait > 0 && goal >= wait && !rs.completedStages.includes(w.chain[wait])) {
    if (!w.past(rs, w.chain[wait - 1])) w.follow(rs, { ...opts, until: w.chain[wait - 1] });
    rs.leagueRun = { step: 0 };
    for (let i = 0; rs.leagueRun && i < 9; i += 1) w.screenOf(rs).acts[0].run();
    expect(rs.leagueStrongWins).toBeGreaterThan(0);
    w.S.settleRuleStages(w.db, rs, w.world);
  }
  return w.follow(rs, { until, ...opts });
}

/** Rumours that begin behind a place beside the story, where the guide never leads: `kanto-complete` walks there and plays every one of them. */
const ASIDE = {};
ASIDE.kanto = [
  'krt_zapdos 발전소 안을 모두 살펴보면 열려요', 'kpg_selphy 돌아올 수 없는 굴을 지나면 열려요', 'kpg_tanoby_key 칠보협곡을 지나면 열려요',
  'kpg_mewtwo 블루시티동굴을 살펴보면 열려요', 'kpg_mansion_journal 관동도감 150종을 잡고 강해진 포켓몬리그를 이기면 열려요', 'kpg_mew 저택의 일지 네 장을 모두 읽으면 열려요',
];
// Braille, the Eon Ticket and a full Pokédex: `hoenn-legends` asks for each of them.
ASIDE.hoenn = [
  'hn_desert_ruins 바다 밑 석실의 점자 봉인을 풀면 열려요', 'hn_island_cave 바다 밑 석실의 점자 봉인을 풀면 열려요', 'hn_ancient_tomb 바다 밑 석실의 점자 봉인을 풀면 열려요',
  'hn_pg_eon_lati 아빠에게 무한티켓을 받으면 열려요', 'hn_pg_jirachi 운석 사건을 해결하고 호연도감의 포켓몬을 모두 잡으면 열려요',
];

/** Without a bicycle the way south is Route 12 to 15: Cycling Road (`storyAfter`) is the other way to the same town. */
const missing = (w, rs, opts) => w.missing(rs, opts).filter((x) => rs.bag.bicycle || !['이야기 kt10_route_17', '이야기 kt10_route_18'].includes(x));

/** One walk by the guide to the end (kept, every test below starts from it): the save at the end, at every new place and right before each part was over. */
const walks = {};
async function guidedWalk(region) {
  if (walks[region]) return walks[region];
  const w = await openWalk(region);
  const { note, done } = diary();
  const rs = w.newGame();
  const [arrived, leaving] = [[], []];
  let before = '';
  let [place, count] = ['', 0];
  follow(w, rs, { note, onStep: (now) => {
    const save = JSON.stringify(now);
    if (now.completedStages.length !== count && before) leaving.push(before);
    if (now.stageId !== place) arrived.push(save);
    [place, count, before] = [now.stageId, now.completedStages.length, save];
  } });
  walks[region] = { w, rs, arrived, leaving, done };
  return walks[region];
}

/** Known and harmless: the last two scenes of Sinnoh's epilogue can be seen the other way round. */
const EITHER_WAY = ['pg_cynthia_rematch'];

for (const [region, ko] of Object.entries(REGIONS)) {
  test(`${ko}: 안내하는 문만 눌러도 챔피언 뒤의 이야기와 소문까지 모두 끝난다`, async () => {
    const { w, rs, done } = await guidedWalk(region);
    expect(missing(w, rs)).toEqual([]);
    done();
    const after = diary();
    expect(w.followRumours(w.reload(rs), { note: after.note })).toEqual(ASIDE[region] || []);
    after.done();
  });

  test(`${ko}: 새 게임은 지금 판으로 적히고, 다시 열어도 옛 저장으로 보지 않는다`, async () => {
    const w = await openWalk(region);
    const rs = w.newGame();
    expect(w.reload(rs).storyRev).toBe(rs.storyRev);
  });

  test(`${ko}: 어느 때에도 차례가 안 된 이야기로 들어가는 문이 없고, 곁길에서도 안내가 갈 곳을 안다`, async () => {
    const { w, leaving } = await guidedWalk(region);
    const found = new Map();
    const { note, done } = diary();
    for (const save of leaving) {
      const rs = JSON.parse(save);
      if (rs.currentFlyId || rs.leagueRun) continue;
      for (const { id, open, way } of w.aheadOf(rs, note)) if (!EITHER_WAY.includes(id) && !found.has(id)) found.set(id, `${open[0]} 전에 ${way.join(' → ')}`);
    }
    expect([...found.values()]).toEqual([]);
    done();
  });

  test(`${ko}: 제멋대로 다니다가 안내를 따라도 이야기가 이어지고 빠지는 것이 없다`, async () => {
    const { w, arrived } = await guidedWalk(region);
    const { note, done } = diary();
    for (let seed = 0; seed < SEEDS; seed += 1) {
      const rng = seeded(seed * 7919 + 13);
      let rs = w.reload(JSON.parse(arrived[Math.floor(((seed + rng()) / SEEDS) * arrived.length)]));
      await test.step(`씨앗 ${seed} (${rs.stageId})`, async () => {
        for (let i = 0; i < 60; i += 1) [rs] = w.wander(rs, rng);
        const next = w.chain.findIndex((id) => !w.past(rs, id));
        const whole = seed % 4 === 0;
        follow(w, rs, { note, rng: seed % 2 ? rng : null, until: whole || next < 0 ? null : w.chain[Math.min(next + 6, w.chain.length - 1)] });
        if (whole) expect(missing(w, rs)).toEqual([]);
      });
    }
    done();
  });

  test(`${ko}: 리그의 어느 방에서 져도 다시 들어가 챔피언이 된다`, async () => {
    const w = await openWalk(region);
    const { note, done } = diary();
    const rooms = w.chain.filter((id) => w.stage(id).type === 'league');
    const base = w.newGame();
    follow(w, base, { until: w.chain[w.chain.indexOf(rooms[0]) - 1] });
    const lost = [];
    // In every room once: out, back in by the guide, and on to the next.
    follow(w, base, { note, until: rooms.at(-1), onStep: (rs) => {
      const now = !rs.currentFlyId && w.summary(rs);
      if (!rooms.includes(rs.stageId) || now.phase !== 'boss' || lost.includes(rs.stageId)) return;
      lost.push(rs.stageId);
      const { enemyTrainer, special } = w.S.getBossBattle(rs, now);
      w.lose(rs, 'boss', enemyTrainer, special);
    } });
    expect(lost).toEqual(rooms);
    expect(base.championCleared).toBe(true);
    done();
  });
}

const OLD = JSON.parse(gunzipSync(readFileSync(new URL('./games-walk-saves.json.gz', import.meta.url))));
// Kanto has no older version yet.
for (const [region, ko] of Object.entries(REGIONS).filter(([id]) => OLD.some((x) => x.region === id))) {
  test(`${ko}: 옛 판의 저장이 어디에 서 있든 그대로 이어지고, 가진 것을 잃지 않는다`, async () => {
    const w = await openWalk(region);
    const known = new Set(w.stages.map((s) => s.id));
    const { note, done } = diary();
    const saves = OLD.filter((x) => x.region === region);
    for (const [i, { rev, name, save }] of saves.entries()) {
      await test.step(`판 ${rev} · ${name}`, async () => {
        const rs = w.state.normalizeRegionState(JSON.parse(JSON.stringify(save)), region);
        if (region === FIRST.region.id && FIRST.needsStory(save)) FIRST.migrateWithStory(rs, w.db.story);
        expect(save.completedStages.filter((id) => known.has(id) && !rs.completedStages.includes(id)), '끝낸 곳').toEqual([]);
        expect(save.badges.filter((id) => !rs.badges.includes(id)), '배지').toEqual([]);
        expect(save.hms.filter((id) => !rs.hms.includes(id)), '비전머신').toEqual([]);
        expect(Object.keys(save.trainerWins || {}).filter((id) => rs.trainerWins[id] == null), '이긴 트레이너').toEqual([]);
        expect(known.has(rs.stageId), rs.stageId).toBe(true);
        expect(w.reload(w.reload(rs)), '두 번 열어도 같음').toEqual(w.reload(rs));
        // The battle it was closed in is won first.
        const { activeBattle: fight } = rs;
        rs.activeBattle = null;
        if (fight) {
          expect(fight.stageId, '하던 배틀의 자리').toBe(rs.stageId);
          w.win(rs, fight.kind, { key: fight.enemySide.team[0].key, opts: fight.meet || w.S.getTrainerBattle ? { enemyTrainer: fight.enemyTrainer, meet: fight.meet } : null });
        }
        const had = w.chain.filter((id) => w.past(rs, id));
        const next = w.chain.findIndex((id) => !w.past(rs, id));
        const whole = i % 24 === 0;
        follow(w, rs, { note, until: whole || next < 0 ? null : w.chain[Math.min(next + 2, w.chain.length - 1)] });
        if (whole) expect(missing(w, rs, { had })).toEqual([]);
      });
    }
    done();
  });
}
