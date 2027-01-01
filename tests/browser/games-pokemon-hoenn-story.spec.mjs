/** Hoenn, Wave 2-B: 154 stages of talk, the two sides of the story, the Delta Episode and the people who hand things over. */
import { test, expect } from '@playwright/test';
import { existsSync } from 'node:fs';
import { gameData, openJohto } from './games-kit.mjs';
import { openWalk } from './games-walk-kit.mjs';
import { useRegion } from '../../public/v2/games/pokemon/engine/region.mjs';
import * as P from '../../public/v2/games/pokemon/engine/people.mjs';
import { itemSources } from '../../public/v2/games/pokemon/engine/item_sources.mjs';
import { trickSolved, TRICK_ROOMS } from '../../public/v2/games/pokemon/engine/region_hoenn.mjs';

const story = gameData('hoenn_story');
const world = gameData('hoenn_world');
const { stages } = story;
const stage = (id) => stages.find((s) => s.id === id);
const size = (t) => t.replace(/\{\w+\}/g, '가나다').length;
const sidesOf = (s) => (s.variants?.by === 'variant' ? ['ruby', 'sapphire'].map((v) => ({ ...s, ...s.variants.map[v], id: `${s.id}:${v}` })) : [s]);
const every = stages.flatMap(sidesOf);
const listsOf = (s) => [s.dialogues || [], ...Object.values(s.scenes || {}), s.afterDialogues || []];
const linesOf = (s) => listsOf(s).flat().flatMap((l) => [l, ...(l.choices || []).flatMap((c) => c.reply || [])]);
const foesOf = (s) => [...(s.trainers || []), s.boss, ...Object.values(s.starterRival || {})].filter(Boolean);

const SPLIT = `hn01_pokedex hn02_woods_grunt hn02_devon_theft hn02_tunnel_rescue hn03_steven_letter hn03_museum hn_rt112 hn04_meteor_heist hn04_chimney_battle hn05_lati_rt118
  hn05_southern_island_battle hn_weather_institute hn06_orb_theft hn06_submarine hn_villain_hideout hn06_hideout_launch hn_seafloor_cavern hn07_primal_awakening hn_tw_sootopolis
  hn07_cave_gate hn08_primal_legend hn08_eon_flute hn_de_petalburg hn_de_link_cable hn_de_space_battle hn_de_hideout_return hn_pg_eon_lati hn_pg_mirror_primal hn_pg_battle_resort`.split(/\s+/);
const MUST = `hn01_pokedex hn02_devon_president hn03_wally_mauville hn04_rival_strength hn04_go_goggles hn05_surf_gift hn05_southern_island_battle hn05_rival_rt119 hn05_devon_scope
  hn06_orb_theft hn06_submarine hn07_steven_dive hn08_primal_legend hn08_eon_flute`.split(/\s+/);
const DELTA = ['tickets', 'petalburg', 'devon_meeting', 'granite_zinnia', 'space_plan', 'meteor_elder', 'link_cable', 'space_battle', 'hideout_return', 'sootopolis_wallace', 'rt131_wallace', 'sky_pillar', 'rayquaza',
  'zinnia_final', 'deoxys', 'epilogue'].map((n) => `hn_de_${n}`);

// `openWalk` plays in Hoenn: whatever runs next in this worker starts from the first region again.
test.afterAll(() => useRegion(null));

test('154스테이지의 말은 한 줄 56자 안이고, 비었거나 채우지 못한 칸이 없다', () => {
  expect([stages.length, new Set(stages.map((s) => s.id)).size]).toEqual([154, 154]);
  const known = ['player', 'rival'];
  const bad = every.flatMap((s) => linesOf(s).filter((l) => !l.text.trim() || size(l.text) > 56 || [...l.text.matchAll(/\{([^}]*)\}/g)].some((m) => !known.includes(m[1]))).map((l) => `${s.id}: ${l.text}`));
  expect(bad).toEqual([]);
  for (const s of stages) for (const k of ['goalKo', 'winKo', 'descKo']) expect(s[k]?.trim(), `${s.id} ${k}`).toBeTruthy();
  const silent = every.filter((s) => !linesOf(s).length && !foesOf(s).length && !s.wildBoss).map((s) => s.id);
  expect(silent).toEqual([]);
});

test('갈래 29곳은 두 쪽이 같은 부분을 갖고, 값이 없는 저장은 붉은 쪽을 읽는다', () => {
  expect(stages.filter((s) => s.variants?.by === 'variant').map((s) => s.id).sort()).toEqual([...SPLIT].sort());
  for (const id of SPLIT) {
    const { by, map } = stage(id).variants;
    expect([by, Object.keys(map).sort()], id).toEqual(['variant', ['default', 'ruby', 'sapphire']]);
    expect(map.default, id).toEqual(map.ruby);
    expect(Object.keys(map.ruby).sort(), id).toEqual(Object.keys(map.sapphire).sort());
  }
  expect(stages.filter((s) => s.mustPlay).map((s) => s.id).sort()).toEqual([...MUST].sort());
});

test('붉은 쪽은 마그마단, 푸른 쪽은 아쿠아단과 겨룬다', () => {
  const CREW = { ruby: /^(?:magma|maxie|tabitha|courtney)_/, sapphire: /^(?:aqua|archie|matt|shelly)_/ };
  const met = { ruby: new Set(), sapphire: new Set() };
  for (const id of SPLIT) {
    for (const side of ['ruby', 'sapphire']) {
      for (const foe of foesOf({ ...stage(id), ...stage(id).variants.map[side] }).filter((f) => ['magma', 'aqua'].includes(f.role))) {
        if (id !== 'hn_seafloor_cavern') expect(foe.id, `${id} ${side}`).toMatch(CREW[side]);
        met[side].add(foe.nameKo);
      }
    }
  }
  for (const name of ['마적', '호걸', '구열']) expect([met.ruby.has(name), met.sapphire.has(name)], name).toEqual([true, false]);
  for (const name of ['아강', '해조', '이연']) expect([met.ruby.has(name), met.sapphire.has(name)], name).toEqual([false, true]);
});

test('배경이나 발판이 바뀌는 줄에는 장면 전환이 있다', () => {
  const bad = [];
  for (const s of every) {
    for (const list of listsOf(s)) {
      let look = '';
      for (const l of list) {
        const now = [l.bg, l.enemyGround, l.playerGround].join();
        if (now !== look && now !== ',,' && !l.sceneCut) bad.push(`${s.id}: ${l.text}`);
        look = now;
      }
    }
  }
  expect(bad).toEqual([]);
});

test('싸우는 상대는 모두 처음·마지막·다시 만났을 때의 말과 팀이 있고, 그림이 정말 있다', () => {
  for (const s of every) {
    for (const foe of foesOf(s)) {
      for (const k of ['intro', 'outro', 'rematchLineKo']) expect(foe[k]?.trim(), `${s.id} ${foe.id} ${k}`).toBeTruthy();
      expect(foe.party.length, foe.id).toBeGreaterThan(0);
    }
  }
  const pictures = new Set(every.flatMap((s) => [...linesOf(s), ...foesOf(s)].map((x) => x.sprite)).concat(world.people.map((p) => p.sprite), world.gifts.map((g) => g.sprite)).filter((p) => p && !p.includes('{')));
  expect([...pictures].filter((p) => !existsSync(new URL(`../../public/v2/games/pokemon/assets/${p}`, import.meta.url)))).toEqual([]);
});

test('에피소드 델타 16장은 돌아온 길 다음에 차례로 이어진다', () => {
  const chain = [];
  for (let s = stage(DELTA[0]); s && DELTA.includes(s.id); s = stage(s.nextStageId)) chain.push(s.id);
  expect(chain).toEqual(DELTA);
  expect(['hn_de_granite_zinnia', 'hn_de_zinnia_final', 'hn_de_rt131_wallace'].map((id) => stage(id).boss.nameKo)).toEqual(['피아나', '피아나', '윤진']);
});

test('전투 뒤에 받는 것은 전투 앞의 말이 끝날 때 미리 건네지 않는다', () => {
  // `rewardItems` of a stage with a wild boss is handed over with the last line of `dialogues`.
  for (const id of ['hn08_primal_legend', 'hn_villain_hideout', 'hn_new_mauville', 'hn_sea_mauville']) {
    for (const s of sidesOf(stage(id))) {
      expect(s.rewardItems.length, s.id).toBeGreaterThan(0);
      expect(s.dialogues || [], s.id).toEqual([]);
    }
  }
});

test('주민 자료: 말이 56자 안이고, 메가스톤과 중요한 도구는 포인트 없이 건넨다', () => {
  const ids = [...world.people, ...world.gifts].map((p) => p.id);
  expect(new Set(ids).size).toBe(ids.length);
  for (const p of world.people) for (const k of ['lineKo', 'afterKo', 'waitKo']) if (p[k]) expect(size(p[k]), `${p.id} ${k}`).toBeLessThanOrEqual(56);
  const items = gameData('items');
  const free = world.people.filter((p) => p.kind === 'gift' && p.items.some(({ slug }) => /ite(-[xy])?$/.test(slug) && slug !== 'eviolite'));
  expect(free.length).toBeGreaterThan(10);
  expect(free.filter((p) => p.take !== false && p.id !== 'shoal_shell_bell').map((p) => p.id)).toEqual([]);
  for (const p of world.people) for (const { slug } of p.items || []) expect(slug.startsWith('tm-') || Boolean(items[slug]), `${p.id} ${slug}`).toBe(true);
  expect(world.people.filter((p) => p.allTrainers).map((p) => p.at).sort()).toEqual(['hn_mt_pyre', 'hn_rt111', 'hn_rt115', 'hn_rt119', 'hn_sea_mauville', 'hn_trick_house', 'hn_victory_road', 'mauville']);
});

test('대단할듯한돌은 버섯꼬를 보여 주고 받아, 나발명사장에게서 피죤투나이트로 바뀐다', () => {
  const by = (id) => world.people.find((p) => p.id === id);
  expect(by('verdanturf_stone')).toMatchObject({ need: { party: '285' }, items: [{ slug: 'intriguing-stone', qty: 1 }] });
  expect(by('rustboro_president_stone')).toMatchObject({ at: 'rustboro', need: { item: 'intriguing-stone' }, items: [{ slug: 'pidgeotite', qty: 1 }] });
});

/* ------------------------------------------------------------------ what Wave 2 handed over to the shared engine */

test('첫 이야기를 들으면 미로마을에 서고, 라이벌은 다섯 번 모두 고른 성별의 그림과 이름으로 나온다', async () => {
  const w = await openWalk('hoenn');
  for (const [gender, sprite] of [['male', 'trainers/hoenn/may.png'], ['female', 'trainers/hoenn/brendan.png']]) {
    const rs = w.newGame({ gender });
    w.follow(rs, { until: 'hn01_littleroot_intro' });
    expect(rs.stageId).toBe('hn_tw_littleroot');
    const rivals = stages.filter((s) => s.starterRival);
    expect(rivals).toHaveLength(5);
    for (const s of rivals) {
      const foe = w.S.withNamesSaid(w.db, rs, w.S.getStageRival(w.stage(s.id, rs), rs));
      expect(foe.sprite, s.id).toBe(sprite);
      expect([foe.intro, foe.outro, foe.rematchLineKo].join(), s.id).not.toContain('{');
    }
  }
});

test('소금 4개와 껍질 4개: 하나라도 모자라면 가져가지 않고, 꼭 맞으면 여덟 개를 받고 방울을 준다', async () => {
  const { db, newGame } = await openWalk('hoenn');
  const bell = world.people.find((p) => p.id === 'shoal_shell_bell');
  const rs = newGame();
  for (const bag of [{}, { 'shoal-salt': 4, 'shoal-shell': 3 }, { 'shoal-salt': 3, 'shoal-shell': 9 }]) {
    rs.bag = { ...bag };
    expect(P.personState(rs, bell, undefined, db)).toBe('wait');
    expect(P.meetGiver(rs, bell, { db })).toMatchObject({ ok: false, lineKo: bell.waitKo });
    expect(rs.bag).toEqual(bag);
  }
  rs.bag = { 'shoal-salt': 4, 'shoal-shell': 5 };
  expect(P.meetGiver(rs, bell, { db }).ok).toBe(true);
  expect(rs.bag['shoal-salt'] || 0).toBe(0);
  expect(rs.bag).toMatchObject({ 'shoal-shell': 1, 'shell-bell': 1, slowbronite: 1 });
});

test('트레이너를 모두 이겨야 주는 일곱 사람과 트릭하우스: 전에는 기다리고, 뒤에는 준다. 마을 사람은 마을 안을 모두 센다', async () => {
  const { db, newGame } = await openWalk('hoenn');
  const guarded = world.people.filter((p) => p.allTrainers === true);
  expect(guarded).toHaveLength(7);
  for (const p of guarded) {
    const town = world.towns.find((t) => t.id === p.at);
    const places = town?.stageIds || [p.at];
    const rs = newGame();
    expect(P.guardsLeft(db, rs, p), p.id).toBeGreaterThan(0);
    expect(P.meetGiver(rs, p, { db }).ok, p.id).toBe(false);
    // Over is not enough: whoever stays on the road still has to be beaten.
    rs.completedStages.push(...places);
    for (const t of places.flatMap((id) => [...(stage(id).trainers || []), ...(stage(id).extraTrainers || [])])) rs.trainerWins[t.id] = 0;
    expect(P.guardsLeft(db, rs, p), p.id).toBe(0);
    expect(P.meetGiver(rs, p, { db }).ok, p.id).toBe(true);
    for (const { slug, qty } of p.items) expect(rs.bag[slug], `${p.id} ${slug}`).toBeGreaterThanOrEqual(qty);
  }
  const trick = world.people.find((p) => p.id === 'trick_house_reward');
  const rs = newGame();
  rs.hoenn = { trick: TRICK_ROOMS.slice(1) };
  expect([trickSolved(db, rs), P.meetGiver(rs, trick, { db }).ok]).toEqual([false, false]);
  rs.hoenn = { trick: [...TRICK_ROOMS] };
  expect([trickSolved(db, rs), P.meetGiver(rs, trick, { db }).ok]).toEqual([true, true]);
});

test('114번도로의 메가스톤은 1,500원이다: 얻는 곳에도 같은 값이 적히고, 다른 가게의 값은 그대로다', async () => {
  const { db } = await openWalk('hoenn');
  for (const [id, slug] of [['route114_sceptilite', 'sceptilite'], ['route114_blazikenite', 'blazikenite'], ['route114_swampertite', 'swampertite']]) {
    const p = world.people.find((x) => x.id === id);
    expect(P.priceAt(db, p, slug)).toBe(1500);
    expect(db.items[slug].buyPrice || 0).toBe(0);
    expect(itemSources(db, slug).join('\n')).toContain('1,500원');
  }
  expect(P.priceAt(db, {}, 'potion')).toBe(db.items.potion.buyPrice);
});

test('화면: 114번도로 돌 장수에게서 메가스톤을 사면 1,500원이 줄고, 모자라면 살 수 없다', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const { errors, at, region } = await openJohto(page, { key: 'dc-game:pokemon:hoenn-stones' });
  const starter = { starterKey: '258', starterSlug: 'mudkip', hms: [], party: [['260', 60]] };
  const visit = async (money) => {
    await at('hn_rt114', { ...starter, money }, 'hoenn');
    await page.locator('[data-pk-facility="people"]').click();
    await page.locator('[data-pk-destination="route114_sceptilite"]').click();
    await page.locator('[data-pk-fac-item="sceptilite"]').click();
    await expect(page.locator('.pk-shopx-detail:visible')).toContainText('1,500');
  };
  await visit(1499);
  await expect(page.locator('[data-pk-fac-buy="sceptilite"]')).toBeDisabled();
  await visit(1600);
  await page.locator('[data-pk-fac-buy="sceptilite"]').click();
  await expect.poll(async () => (await region('hoenn')).bag.sceptilite).toBe(1);
  expect((await region('hoenn')).money).toBe(100);
  expect(errors).toEqual([]);
});
