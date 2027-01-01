import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { createEmptyRegionState, normalizeRegionState, STORY_REV } from '../../public/v2/games/pokemon/engine/state.mjs';
import { createMon } from '../../public/v2/games/pokemon/engine/pokemon.mjs';
import { tickDaycareProgress } from '../../public/v2/games/pokemon/engine/daycare.mjs';
import * as story from '../../public/v2/games/pokemon/engine/story.mjs';
import { recordTrainerWin } from '../../public/v2/games/pokemon/engine/trainers.mjs';
import { rollHiddenFind } from '../../public/v2/games/pokemon/engine/finds.mjs';
import * as gifts from '../../public/v2/games/pokemon/engine/gifts.mjs';

/** Opens a place of the board: a button of its own, or an entry of the group that holds it (`마을 시설`, `야외 활동`). */
async function openPlace(page, id) {
  const button = page.locator(`[data-pk-facility="${id}"], [data-pk-hub-holds~="${id}"]`).first();
  await button.click();
  if (await button.getAttribute('data-pk-hub-group')) await page.locator(`.pk-hub-menu [data-pk-facility="${id}"]`).click();
}

const json = (name) => JSON.parse(readFileSync(new URL('../../public/v2/games/pokemon/data/' + name + '.json', import.meta.url)));
const db = { pokedex: json('pokedex'), moves: json('moves'), items: json('items'), abilities: json('abilities'), rules: json('rules'), story: json('sinnoh_story'), world: json('sinnoh_world') };
const w = db.world;
const start = (stageId, extra = {}) => Object.assign(createEmptyRegionState('sinnoh'), {
  started: true, stageId, party: [createMon(db, '399', 20)], ...extra,
});
const gate = (rs, to) => story.getStageGates(db, w, rs, rs.stageId).find((g) => g.to === to);

test('이야기에서 준다던 알 두 개를 실제로 받고, 예전 저장도 한 번만 받는다', () => {
  for (const [stageId, key] of [['ch04_galactic_eterna', '175'], ['ch09_iron_island', '447']]) {
    const stage = story.getStage(db, stageId);
    const rs = start(stageId, {
      stageProgress: { dialogueIdx: 99, trainerIdx: 99, bossDone: true, afterDialogueIdx: stage.afterDialogues.length - 1 },
    });
    const res = story.advanceStage(db, rs);
    expect(res.stageCompleted).toBe(true);
    expect(res.unlocked.gifts[0].msg).toContain('포켓몬의 알을 받았다');
    expect(rs.party[1]).toMatchObject({ isEgg: true, speciesKey: key });
    expect(gifts.claimStageGifts(db, w, rs)).toEqual([]);
    tickDaycareProgress(db, rs, null, 40);
    expect(rs.party[1]).toMatchObject({ key, level: 1, hatched: true });
    expect(rs.party[1].metLocation).toContain('에서 받은 알');
    expect(rs.pokedexCaught).toContain(key);
  }
  const old = start('ch10_lake_valor', { completedStages: ['ch04_galactic_eterna', 'ch09_iron_island'] });
  expect(gifts.claimStageGifts(db, w, old)).toHaveLength(2);
  expect(gifts.claimStageGifts(db, w, old)).toHaveLength(0);
  expect(old.party).toHaveLength(3);
});

test('꽃밭은 갤럭시단을 쫓아낸 뒤 자유롭게 야생을 만나고, 대습초원은 사파리로만 잡으며, 둘 다 되돌아온다', () => {
  for (const [from, side] of [['ch03_floaroma_town', 'side_floaroma_meadow'], ['ch07_pastoria_gym', 'side_great_marsh']]) {
    const rs = start(from);
    expect(gate(rs, side).unlocked).toBe(false);
    const road = side === 'side_floaroma_meadow';
    rs.completedStages.push(from, ...(road ? ['ch03_windworks_gate'] : []));
    expect(story.travelThroughGate(db, w, rs, side).ok).toBe(true);
    const stage = story.getStage(db, side);
    const lines = [...stage.dialogues, ...(road ? [...stage.scenes['trainer:0'], ...stage.trainers.map((t) => ({ text: t.intro })), ...stage.afterDialogues] : [])];
    for (const line of lines) { expect(line.text).toBeTruthy(); story.advanceStage(db, rs); }
    expect(story.getStageProgressSummary(db, rs)).toMatchObject({ phase: 'complete', road });
    expect(rs).toMatchObject({ stageId: side });
    expect(rs.completedStages).toContain(side);
    if (road) {
      const met = new Set();
      for (let i = 0; i < 4000; i += 1) met.add(story.rollWildEncounter(db, stage, rs, { roamers: false }).key);
      expect([...met].sort()).toEqual(stage.encounters.pool.map((e) => e.key).sort());
    } else expect(story.rollWildEncounter(db, stage, rs)).toBeNull();
    expect(story.travelThroughGate(db, w, rs, from).ok).toBe(true);
  }
});

test('쐐기돌을 주워야 돌탑이 열리고, 잡으면 쐐기돌이 사라진다', () => {
  const rs = start('ch06_route_209', { completedStages: ['ch06_route_209'] });
  expect(gate(rs, 'ev_spiritomb')).toMatchObject({ unlocked: false });
  expect(gate(rs, 'ev_spiritomb').lockReasonKo).toContain('쐐기돌');
  expect(rollHiddenFind(db, w, rs, 'rt_route_210', () => 0)).toMatchObject({ slug: 'odd-keystone' });
  expect(story.travelThroughGate(db, w, rs, 'ev_spiritomb').ok).toBe(true);
  const stage = story.getStage(db, 'ev_spiritomb');
  stage.dialogues.forEach(() => story.advanceStage(db, rs));
  expect(story.getStageNextAction(db, rs)).toMatchObject({ opensBattle: 'wildBoss', buttonLabelKo: '배틀 시작!' });
  rs.stageProgress.lastBattle = { kind: 'wildBoss', outcome: 'win', stageId: stage.id };
  expect(story.advanceStage(db, rs).wildBossRetry).toBe(true);
  rs.pokedexCaught.push('442');
  rs.stageProgress.lastBattle = { kind: 'wildBoss', outcome: 'caught', stageId: stage.id };
  story.advanceStage(db, rs);
  story.advanceStage(db, rs);
  expect(rs.completedStages).toContain('ev_spiritomb');
  expect(rs.bag['odd-keystone']).toBeUndefined();
  rs.stageId = 'ch06_route_209';
  expect(gate(rs, 'ev_spiritomb').unlocked).toBe(true);
});

test('로토무 폼은 전용 기술 하나만 지니고, 쉐이미는 낮에만 바뀐다', () => {
  const rs = start('ch04_eterna_gym');
  const rotom = createMon(db, '479', 50);
  rs.party.push(rotom);
  expect(rotom.moves).toHaveLength(4);
  expect(gifts.changeRotomForm(db, rs, rotom, 'rotom-heat')).toMatchObject({ ok: false, needsReplace: true, move: 'overheat' });
  expect(rotom.key).toBe('479');
  expect(gifts.changeRotomForm(db, rs, rotom, 'rotom-heat', 1).ok).toBe(true);
  for (const form of gifts.ROTOM_FORMS.slice(2)) {
    expect(gifts.changeRotomForm(db, rs, rotom, form.key).ok).toBe(true);
    expect(rotom.moves[1].slug).toBe(form.move);
    expect(rotom.stats.def).toBeGreaterThan(createMon(db, '479', 50, rotom).stats.def - 60);
  }
  expect(rotom.moves).toHaveLength(4);
  expect(gifts.changeRotomForm(db, rs, rotom, '479').ok).toBe(true);
  expect(rotom.moves).toHaveLength(3);
  expect(rotom.nickname).toBe('로토무');

  const shaymin = createMon(db, '492', 30);
  rs.party.push(shaymin);
  expect(gifts.claimGracidea(rs)).toBe(true);
  expect(gifts.claimGracidea(rs)).toBe(false);
  expect([5, 18].map((h) => gifts.useGracidea(db, rs, shaymin, h))).toEqual(Array(2).fill({ ok: false, msg: '낮(06~18시)에만 쓸 수 있어요' }));
  expect(gifts.useGracidea(db, rs, shaymin, 10).ok).toBe(true);
  expect(shaymin).toMatchObject({ key: 'shaymin-sky', ability: 'serene-grace' });
  expect(rs.pokedexCaught).toContain('shaymin-sky');
  expect(gifts.useGracidea(db, rs, shaymin, 22).ok).toBe(true);
  expect(shaymin.key).toBe('492');
  expect(gifts.useGracidea(db, rs, rs.party[0], 10).ok).toBe(false);
});

test('화면: 꽃밭·대습초원·이벤트 배틀·선물·로토무의 방·그라시데아꽃', { tag: '@clock' }, async ({ page }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.clock.setFixedTime(new Date('2026-12-22T12:00:00'));
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(`http://127.0.0.1:${process.env.PK_PORT || '4173'}/v2/games/pokemon/data/regions.json`);
  await page.addStyleTag({ url: '/v2/style.css' });
  await page.evaluate(async () => {
    window.__pkFastAnim = true;
    document.body.innerHTML = '<div class="game-host"></div><div id="toast" hidden></div>';
    const { mount } = await import('/v2/games/pokemon/main.mjs');
    await mount(document.querySelector('.game-host'), {
      store: { key: 'dc-game:pokemon:places-test', set() {} }, points: { balance: () => 50, spend: () => true },
    });
  });
  const visit = (stageId, { done = true, party = ['399'], extra = {}, progress } = {}) => page.evaluate(async ([id, isDone, keys, more, prog]) => {
    const { createMon } = await import('/v2/games/pokemon/engine/pokemon.mjs');
    const debug = window.__pkDebug;
    const save = debug.getState();
    save.currentRegion = 'sinnoh';
    const all = debug.getDb().story.stages.filter((s) => !s.postgame && !s.side).map((s) => s.id);
    Object.assign(save.regions.sinnoh, {
      started: true, stageId: id, activeBattle: null, bag: {}, giftsClaimed: ['togepi_egg', 'riolu_egg'],
      completedStages: isDone ? [...all, id] : all,
      stageProgress: prog || { dialogueIdx: 100, afterDialogueIdx: 100, trainerIdx: 100, bossDone: true, rivalDone: true, wildBossDone: true },
      party: keys.map((k) => createMon(debug.getDb(), k, 50, { shiny: false })), ...more,
    });
    await debug.setState(save);
  }, [stageId, done, party, extra, progress]);
  const region = () => page.evaluate(() => window.__pkDebug.getState().regions.sinnoh);
  const shot = async (name) => {
    if (process.env.PK_SHOTS_DIR) await page.screenshot({ path: `${process.env.PK_SHOTS_DIR}/${name}.png` });
  };
  const close = () => page.locator('.pk-close-btn').first().click();

  await visit('ch03_floaroma_town');
  await shot('places-204');
  await page.locator('[data-pk-gate="side_floaroma_meadow"]').click();
  await expect.poll(async () => (await region()).stageId).toBe('side_floaroma_meadow');
  await shot('places-meadow-intro');
  const dialogue = page.locator('.pk-dialogue');
  await expect(async () => {
    await dialogue.click();
    expect((await region()).completedStages).toContain('side_floaroma_meadow');
  }).toPass({ timeout: 15000 });
  await expect(page.locator('[data-pk-gate="ch03_floaroma_town"]')).toBeVisible();
  await expect(page.locator('.game-host')).not.toContainText('클리어');
  await shot('places-meadow');
  await visit('side_great_marsh');
  await expect(page.locator('[data-pk-facility="safari"]')).toBeVisible();
  await expect(page.locator('[data-pk-action="wild"]')).toHaveCount(0);
  await shot('places-marsh');

  for (const id of ['ev_drifloon', 'ev_rotom', 'ev_spiritomb']) {
    await visit(id, { done: false, progress: { dialogueIdx: 100 }, extra: { pokedexCaught: ['399'] } });
    await expect(page.getByRole('button', { name: /^배틀 시작/ })).toBeVisible();
    await expect(page.getByText('전설의 포켓몬과 배틀')).toHaveCount(0);
    await shot(`places-${id}`);
  }

  for (const [stageId, facility, gift, key] of [['ch05_hearthome_gym', 'bebe', 'eevee', '133'], ['ch06_veilstone_gym', 'porygon_house', 'porygon', '137']]) {
    await visit(stageId);
    await openPlace(page, facility);
    await shot(`places-gift-${gift}`);
    await page.locator(`[data-pk-gift="${gift}"]`).click();
    await expect.poll(async () => (await region()).party[1]?.key).toBe(key);
    await shot(`places-gift-${gift}-done`);
    await close();
    await openPlace(page, facility);
    await expect(page.locator('[data-pk-gift]')).toHaveCount(0);
    await close();
  }

  await visit('ch04_eterna_gym', { extra: { pokedexCaught: ['399'] } });
  await expect(page.locator('[data-pk-facility="rotom_room"], [data-pk-hub-holds~="rotom_room"]')).toHaveCount(0);
  await visit('ch04_eterna_gym', { party: ['399', '479'], extra: { pokedexCaught: ['479'] } });
  await shot('places-eterna');
  await openPlace(page, 'rotom_room');
  await shot('places-rotom-room');
  await page.locator('[data-pk-rotom-form="rotom-wash"]').click();
  await page.locator('[data-pk-rotom-forget="0"]').click();
  await expect.poll(async () => (await region()).party[1].key).toBe('rotom-wash');
  await page.setViewportSize({ width: 390, height: 844 });
  await shot('places-rotom-room-390');
  await close();

  await page.setViewportSize({ width: 1280, height: 800 });
  await visit('ch03_floaroma_town', { party: ['399', '492'] });
  await openPlace(page, 'flower');
  await page.locator('[data-pk-flower="gracidea"]').click();
  await expect.poll(async () => (await region()).bag.gracidea).toBe(1);
  await shot('places-flower');
  await close();
  await page.evaluate(() => window.__pkDebug.openMenu('bag'));
  await page.locator('[data-pk-bag-tab="key"]').click();
  await page.locator('[data-pk-bag-peek="item:gracidea"]').click();
  await page.locator('[data-pk-bag-act="use"]').click();
  await shot('places-gracidea');
  await page.locator('.pk-target-card', { hasText: '쉐이미' }).click();
  await expect.poll(async () => (await region()).party[1].key).toBe('shaymin-sky');
  expect((await region()).bag.gracidea).toBe(1);
  expect(errors).toEqual([]);
});

test('신오 본편 진행 · 8개 체육관, 마을 방문, 항구와 리그가 끊기지 않는다', async () => {
  const { journeyGuide } = await import('../../public/v2/games/pokemon/engine/guide.mjs');
  const rs = start('ch01_route_202', { completedStages: db.story.stages.slice(0, 6).map(s => s.id), starterSlug: 'turtwig', starterKey: '387' });
  const visits = [];
  for (let n = 0; n < 6000 && !rs.championCleared; n++) {
    const s = story.getStageProgressSummary(db, rs);
    const id = s.stage.id;
    expect(journeyGuide(db, rs, s), id).toBeTruthy();
    if (s.phase === 'visit') {
      visits.push(s.visit.label);
      expect(story.advanceStage(db, rs).ok).toBe(false);
      expect(story.enterVisit(db, rs)).toBe(true);
    } else if (s.phase === 'town' || s.phase === 'complete') {
      // Whoever waits in the streets first, then on foot, one neighbouring place at a time.
      s.must.rest.forEach(({ trainer }) => recordTrainerWin(rs, trainer));
      const go = story.travelThroughGate(db, w, rs, story.getStageGates(db, w, rs).find(g => g.isStoryNext)?.to);
      expect(go.ok, id + ' ' + go.reason).toBe(true);
    } else {
      if (s.phase === 'wildBoss') rs.stageProgress.lastBattle = { kind: 'wildBoss', outcome: 'caught', stageId: id };
      const result = story.advanceStage(db, rs);
      if (s.stage.type === 'gym') expect(rs.stageId).toBe(id);
      expect(result.ok, id).toBe(true);
    }
  }
  expect(rs.championCleared).toBe(true);
  expect(rs.badges.length).toBe(8);
  expect(visits).toEqual(['체육관','체육관','포켓몬 애호가 클럽','체육관','체육관','체육관','유적 입구','벽화 조사','체육관','운하도서관','체육관','해변등대','체육관']);
});

test('203번도로 다음은 무쇠게이트를 지나 무쇠시티이고, 탄갱에서 관장을 만나야 체육관이 열린다', () => {
  const done = { dialogueIdx: 99, afterDialogueIdx: 99, trainerIdx: 99, bossDone: true, rivalDone: true };
  const rs = start('ch02_route_203', {
    completedStages: db.story.stages.slice(0, 8).map(s => s.id).concat('ch02_route_203'), stageProgress: { ...done },
  });
  expect(story.getStage(db, 'ch02_route_203').nextStageId).toBe('ch02_oreburgh_city');
  expect(gate(rs, 'rt_oreburgh_gate')).toMatchObject({ labelKo: '무쇠게이트', unlocked: true });
  expect(gate(rs, 'ch02_oreburgh_city')).toBeUndefined();
  expect(story.travelThroughGate(db, w, rs, 'rt_oreburgh_gate').ok).toBe(true);
  expect(gate(rs, 'ch02_oreburgh_city')).toMatchObject({ labelKo: '무쇠시티', unlocked: false, lockReasonKo: '트레이너를 모두 이기면 열려요' });
  story.getStageProgressSummary(db, rs).must.rest.forEach(({ trainer }) => recordTrainerWin(rs, trainer));
  expect(gate(rs, 'ch02_oreburgh_city')).toMatchObject({ labelKo: '무쇠시티', unlocked: true });
  expect(gate(rs, 'ch02_oreburgh_mine')).toBeUndefined();
  expect(story.travelThroughGate(db, w, rs, 'ch02_oreburgh_city').ok).toBe(true);
  for (let n = 0; n < 9 && story.getStageProgressSummary(db, rs).phase === 'dialogue'; n++) story.advanceStage(db, rs);
  expect(story.getStageProgressSummary(db, rs).phase).toBe('town');
  expect(rs.visitedFlyIds).toContain('OREBURGH_CITY');
  expect(gate(rs, 'ch02_oreburgh_gym')).toMatchObject({ unlocked: false, lockReasonKo: '관장 강석은 무쇠탄갱에 있어요' });
  expect(story.travelThroughGate(db, w, rs, 'ch02_oreburgh_gym').ok).toBe(false);
  expect(gate(rs, 'ch02_oreburgh_mine')).toMatchObject({ labelKo: '무쇠탄갱', unlocked: true });
  expect(story.travelThroughGate(db, w, rs, 'ch02_oreburgh_mine').ok).toBe(true);
  for (let n = 0; n < 80 && !rs.completedStages.includes('ch02_oreburgh_mine'); n++) {
    const s = story.getStageProgressSummary(db, rs);
    expect(story.advanceStage(db, rs, ['wild', 'trainer'].includes(s.phase) ? s.phase : null).ok, s.phase).toBe(true);
  }
  expect(gate(rs, 'ch02_oreburgh_gym')).toBeUndefined(); // 탄갱에서 나오면 먼저 시내
  expect(story.travelThroughGate(db, w, rs, 'ch02_oreburgh_city').ok).toBe(true);
  expect(gate(rs, 'ch02_oreburgh_gym').unlocked).toBe(true);
  expect(story.travelThroughGate(db, w, rs, 'ch02_oreburgh_gym').ok).toBe(true);
  expect(rs.stageId).toBe('ch02_oreburgh_gym');
});

test('예전 저장은 무쇠시티가 생긴 순서에 맞게 한 번만 옮겨진다', () => {
  const old = (over) => normalizeRegionState({ ...createEmptyRegionState('sinnoh'), storyRev: undefined, started: true, ...over });
  const city = 'ch02_oreburgh_city';
  // 탄갱 첫 장면(체육관 앞 라이벌 대사)을 듣던 저장 → 같은 대사 위치로 무쇠시티에서 이어진다.
  const talking = old({ stageId: 'ch02_oreburgh_mine', stageProgress: { dialogueIdx: 1 }, completedStages: ['ch02_route_203'] });
  expect(talking).toMatchObject({ stageId: city, storyRev: STORY_REV });
  expect(talking.stageProgress.dialogueIdx).toBe(1);
  expect(talking.completedStages).not.toContain(city);
  // 탄갱 안쪽까지 간 저장 → 처음 말은 다 들은 것으로 하고(이제 두 줄, rev 13), 무쇠시티는 지난 곳이 된다.
  const inside = old({ stageId: 'ch02_oreburgh_mine', stageProgress: { dialogueIdx: 9, trainerIdx: 1 }, completedStages: ['ch02_route_203'] });
  expect(inside.stageId).toBe('ch02_oreburgh_mine');
  expect(inside.stageProgress).toMatchObject({ dialogueIdx: 2, trainerIdx: 1 });
  expect(inside.completedStages).toContain(city);
  // 한참 뒤의 저장 → 무쇠시티만 지난 곳으로 채운다.
  const far = old({ stageId: 'ch06_route_209', badges: ['coal', 'forest', 'relic'], completedStages: ['ch02_oreburgh_mine', 'ch02_oreburgh_gym'] });
  expect(far.stageId).toBe('ch06_route_209');
  expect(far.completedStages).toContain(city);
  // 아직 무쇠시티에 닿지 않은 저장은 그대로다.
  const early = old({ stageId: 'ch01_route_202' });
  expect(early.completedStages).toEqual([]);
  expect(early.storyRev).toBe(STORY_REV);
  // 다시 불러와도 두 번 옮기지 않는다.
  const again = normalizeRegionState(JSON.parse(JSON.stringify(inside)));
  expect(again.stageProgress.dialogueIdx).toBe(2);
  expect(again.completedStages.filter(id => id === city)).toHaveLength(1);
});

test('화면: 무쇠시티에서는 체육관이 잠겨 있고 탄갱으로 먼저 간다', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.setViewportSize({ width: 1200, height: 900 });
  await page.goto(`http://127.0.0.1:${process.env.PK_PORT || '4173'}/v2/games/pokemon/data/regions.json`);
  await page.addStyleTag({ url: '/v2/style.css' });
  await page.evaluate(async () => {
    window.__pkFastAnim = true;
    document.body.innerHTML = '<div class="game-host"></div><div id="toast" hidden></div>';
    const { mount } = await import('/v2/games/pokemon/main.mjs');
    await mount(document.querySelector('.game-host'), {
      store: { key: 'dc-game:pokemon:oreburgh-test', set() {} }, points: { balance: () => 50, spend: () => true },
    });
    const { createMon } = await import('/v2/games/pokemon/engine/pokemon.mjs');
    const debug = window.__pkDebug;
    const save = debug.getState();
    save.currentRegion = 'sinnoh';
    Object.assign(save.regions.sinnoh, {
      started: true, stageId: 'ch02_oreburgh_city', starterSlug: 'turtwig', starterKey: '387',
      completedStages: debug.getDb().story.stages.slice(0, 9).map((s) => s.id),
      stageProgress: { dialogueIdx: 100 }, visitedFlyIds: ['TWINLEAF_TOWN', 'SANDGEM_TOWN', 'JUBILIFE_CITY', 'OREBURGH_CITY'],
      party: [createMon(debug.getDb(), '387', 12, { shiny: false })],
    });
    await debug.setState(save);
  });
  const region = () => page.evaluate(() => window.__pkDebug.getState().regions.sinnoh);
  const shot = async (name) => {
    if (process.env.PK_SHOTS_DIR) await page.screenshot({ path: `${process.env.PK_SHOTS_DIR}/${name}.png` });
  };
  const gym = page.locator('[data-pk-facility="gym"]');
  await expect(page.locator('.pk-header')).toContainText('무쇠시티');
  await expect(gym).toBeDisabled();
  await expect(gym).toHaveAccessibleName(/관장 강석은 무쇠탄갱에 있어요/);
  await expect(page.locator('[data-pk-gate="ch02_oreburgh_gym"]')).toHaveCount(0);
  await expect(page.locator('[data-pk-gate="ch02_oreburgh_mine"]')).toContainText('무쇠탄갱');
  await expect(page.locator('.pk-journey')).toContainText('무쇠탄갱');
  await shot('oreburgh-city');
  await page.locator('[data-pk-gate="ch02_oreburgh_mine"]').click();
  await expect.poll(async () => (await region()).stageId).toBe('ch02_oreburgh_mine');
  expect((await region()).completedStages).toContain('ch02_oreburgh_city');
  await shot('oreburgh-mine');
  expect(errors).toEqual([]);
});
