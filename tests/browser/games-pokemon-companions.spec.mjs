/** The story is always read by the player: speed mode stops in front of it, and people who walk along are really there. */
import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import * as story from '../../public/v2/games/pokemon/engine/story.mjs';
import { createEmptyRegionState, normalizeRegionState } from '../../public/v2/games/pokemon/engine/state.mjs';
import { createMon } from '../../public/v2/games/pokemon/engine/pokemon.mjs';
import { journeyGuide } from '../../public/v2/games/pokemon/engine/guide.mjs';
import { mustExtras } from '../../public/v2/games/pokemon/engine/trainers.mjs';
import { runSpeedMode } from '../../public/v2/games/pokemon/engine/speed.mjs';

const json = (name) => JSON.parse(readFileSync(new URL(`../../public/v2/games/pokemon/data/${name}.json`, import.meta.url)));
const db = { pokedex: json('pokedex'), moves: json('moves'), abilities: json('abilities'), items: json('items'), rules: json('rules'),
  story: json('sinnoh_story'), world: json('sinnoh_world'), mapInfo: json('sinnoh_map_info') };
const w = db.world;
const chain = [];
for (let s = db.story.stages[0]; s; s = story.getStage(db, s.nextStageId)) chain.push(s.id);
const TEAM = ['392', '445', '398', '130', '149', '445'];
const at = (stageId, over = {}) => normalizeRegionState({
  ...createEmptyRegionState('sinnoh'), started: true, playerName: '재효', starterKey: '390', starterSlug: 'chimchar', stageId,
  badges: db.rules.badges.map((b) => b.id), hms: db.rules.hms.map((h) => h.id),
  completedStages: chain.slice(0, chain.indexOf(stageId)), party: TEAM.map((k) => createMon(db, k, 100)), ...over,
});
const now = (rs) => story.getStageProgressSummary(db, rs);
const wallet = (n) => {
  let left = n;
  return { points: { balance: () => left, spend: (c) => { if (c > left) return false; left -= c; return true; } } };
};
/** Wins the battle that is waiting (wild or trainer) without playing it. */
const win = (rs) => {
  const { phase, trainerIdx } = now(rs);
  rs.stageProgress.lastBattle = { kind: phase, outcome: 'win', stageId: rs.stageId, trainerIdx };
  return story.advanceStage(db, rs, null, { world: w });
};
const read = (rs) => {
  const said = [];
  for (let s = now(rs); s.lines; s = now(rs)) {
    said.push(s.lines[s.current]);
    story.advanceStage(db, rs, null, { world: w });
  }
  return said;
};

test('스피드 모드: 어느 곳에서 떠나도 다음 곳의 첫 장면은 읽지 않은 채 남아 있다', async () => {
  const missed = [];
  let arrived = 0;
  for (let i = 2; i < chain.length - 1; i += 1) {
    const to = story.getStage(db, chain[i + 1]);
    const rs = at(chain[i], {
      completedStages: chain.slice(0, i + 1),
      stageProgress: { dialogueIdx: 999, trainerIdx: 99, afterDialogueIdx: 999, bossDone: true, rivalDone: true, wildBossDone: true, rewardClaimed: true, wildSteps: 0 },
    });
    await runSpeedMode(db, rs, wallet(60), { world: w });
    if (rs.stageId === to.id) arrived += 1;
    const progress = rs.stageId === to.id ? rs.stageProgress : rs.stageProgressMemo?.[to.id];
    if (to.dialogues.length && (rs.completedStages.includes(to.id) || progress?.dialogueIdx > 0)) missed.push(to.id);
  }
  expect(missed).toEqual([]);
  expect(arrived).toBeGreaterThan(30);
});

test('스피드 모드: 이야기를 만나면 포인트를 남기고 멈추고, 읽고 나면 배틀만 이어서 한다', async () => {
  const rs = at('ch04_eterna_forest');
  const api = wallet(500);
  expect(await runSpeedMode(db, rs, api, { world: w })).toMatchObject({ reason: 'story', spent: 0 });
  expect(now(rs)).toMatchObject({ phase: 'dialogue', current: 0 });
  read(rs);
  const run = await runSpeedMode(db, rs, api, { world: w });
  expect(run.reason).toBe('story');
  expect(run.wins).toBeGreaterThan(0);
  expect(api.points.balance()).toBe(500 - run.spent);
  expect(now(rs)).toMatchObject({ scene: 'partner:1', current: 0 });
  // A place to visit is the player's choice too.
  const city = at('ch15_sunyshore_gym');
  read(city);
  expect(now(city).phase).toBe('visit');
  expect((await runSpeedMode(db, city, api, { world: w })).reason).toBe('visit');
});

const walking = db.story.stages.filter((s) => s.partner);

test('함께 걷는 사람: 배틀마다 말을 걸고 회복해 주며, 배틀 사이에는 곁에 서 있다', () => {
  expect(walking.map((s) => s.partner.nameKo)).toContain('모미');
  for (const stage of walking) {
    const { nameKo, sprite, fromTrainer, toTrainer, lines } = stage.partner;
    expect(lines.length, stage.id).toBe(toTrainer - fromTrainer + 1);
    expect(toTrainer, stage.id).toBeLessThan(stage.trainers.length);
    const rs = at(stage.id);
    // Whoever walks along was introduced first.
    expect(read(rs).some((l) => l.nameKo === nameKo), stage.id).toBe(true);
    for (let guard = 0; guard < 300 && (rs.stageProgress.trainerIdx || 0) <= toTrainer; guard += 1) {
      const idx = rs.stageProgress.trainerIdx || 0;
      const here = idx >= fromTrainer;
      expect(story.getWalkingPartner(stage, rs)?.nameKo, `${stage.id} ${idx}`).toBe(here ? nameKo : undefined);
      const before = now(rs);
      if (before.lines) { read(rs); continue; }
      expect(['wild', 'trainer'], stage.id).toContain(before.phase);
      rs.party[0].hp = 1;
      win(rs);
      if (before.phase !== 'trainer' || idx < fromTrainer || idx >= toTrainer) continue;
      const talk = now(rs);
      expect(talk, `${stage.id} ${idx}`).toMatchObject({ phase: 'dialogue', scene: `partner:${idx + 1}`, current: 0 });
      expect(talk.lines[0]).toMatchObject({ nameKo, sprite, healParty: true, healBy: nameKo });
      expect(story.skipCurrentDialogues(db, rs)).toMatchObject({ healed: true, healBy: nameKo });
      expect(rs.party[0].hp).toBe(rs.party[0].maxHp);
    }
    // Whoever comes along to the last of the story's own stays for the others who have to be beaten.
    expect(Boolean(story.getWalkingPartner(stage, rs)), stage.id).toBe(toTrainer === stage.trainers.length - 1 && now(rs).must.left > 0);
  }
});

test('영원의숲: 모미가 먼저 부탁하고, 출구에서 갈 곳을 말하고 헤어진다', () => {
  const rs = at('ch04_eterna_forest');
  const first = read(rs);
  expect(first[0].text).toContain('저는 모미라고 해요');
  expect(first.some((l) => l.choices?.length === 2)).toBe(true);
  for (let guard = 0; guard < 300 && !rs.completedStages.includes('ch04_eterna_forest'); guard += 1) {
    if (now(rs).lines) read(rs); else win(rs);
  }
  expect(rs.completedStages).toContain('ch04_eterna_forest');
  expect(rs.bag['soothe-bell']).toBe(1);
  expect(story.getStage(db, 'ch04_eterna_forest').afterDialogues.map((l) => l.text).join()).toContain('배틀타워');
});

test('부탁하는 사람은 이름을 들은 다음에야 이름을 부르고, 미룬 부탁은 다시 해 온다', () => {
  for (const id of ['ch04_eterna_forest', 'ch05_wayward_cave', 'pg_victory_road_marley']) {
    const stage = story.getStage(db, id);
    const at0 = stage.dialogues.findIndex((l) => l.choices);
    expect(stage.dialogues.slice(0, at0 + 1).map((l) => l.text).join(), id).not.toContain('{player}');
    const [yes, later] = stage.dialogues[at0].choices;
    expect(yes.retry, id).toBeUndefined();
    expect(yes.reply[0].text, id).toMatch(/이름|성함/);
    expect(yes.reply[1].text, id).toContain('{player}');
    expect(later, id).toMatchObject({ retry: true });
    expect(later.reply[0].text, id).not.toContain('{player}');
  }
  const calls = JSON.stringify(story.getStage(db, 'ch04_eterna_forest')).match(/\{player\}[^"]{0,2}/g).filter((c) => !c.startsWith('{player} 씨') && !c.startsWith('{player}!'));
  expect(calls).toEqual([]);
});

test('동행: 배틀 사이에 나갔다 돌아오면 한마디 하고 다시 함께 걷고, 안내는 늘 그 사람을 말한다', () => {
  for (const stage of walking) {
    const { nameKo, fromTrainer, backKo } = stage.partner;
    const guide = (rs) => journeyGuide(db, rs, now(rs));
    const rs = at(stage.id, { championCleared: chain.indexOf(stage.id) < 0 || stage.postgame });
    read(rs);
    while ((rs.stageProgress.trainerIdx || 0) <= fromTrainer) { if (now(rs).lines) read(rs); else win(rs); }
    expect(guide(rs), `${stage.id} 대사`).toContain(nameKo);
    // Left in the middle of the talk: it goes on where it stopped, nothing is said on top.
    const out = () => story.getStageGates(db, w, rs, stage.id).find((g) => g.unlocked && !g.lead) || null;
    const leave = () => {
      const gate = out();
      if (gate) expect(story.travelThroughGate(db, w, rs, gate.to).ok, stage.id).toBe(true);
      else Object.assign(rs, { stageProgressMemo: { ...rs.stageProgressMemo, [stage.id]: rs.stageProgress }, stageId: 'ch02_jubilife', stageProgress: { dialogueIdx: 100 } });
    };
    const back = () => expect(story.travelToVisitedStage(db, w, rs, stage.id), stage.id).toMatchObject({ ok: true, resumed: true });
    const settle = () => { if (now(rs).lines) read(rs); };
    leave(); settle(); back();
    expect(now(rs).scene, stage.id).toBe(`partner:${fromTrainer + 1}`);
    read(rs);
    expect(guide(rs), `${stage.id} 길`).toContain(nameKo);
    for (let i = 0; i < 2; i += 1) {
      const idx = rs.stageProgress.trainerIdx;
      leave(); settle(); back();
      expect(now(rs), stage.id).toMatchObject({ phase: 'dialogue', scene: 'partner:back', current: 0, total: 1 });
      expect(read(rs).map((l) => [l.nameKo, l.text]), stage.id).toEqual([[nameKo, backKo]]);
      expect(rs.stageProgress.trainerIdx).toBe(idx);
      expect(story.getWalkingPartner(stage, rs)?.nameKo).toBe(nameKo);
      expect(['wild', 'trainer']).toContain(now(rs).phase);
    }
    // Flown off and walked back in.
    rs.currentFlyId = 'JUBILIFE_CITY';
    story.landHere(db, rs);
    expect(now(rs).scene, stage.id).toBe('partner:back');
  }
});

for (const [label, size] of [['pc', { width: 1280, height: 800 }], ['phone', { width: 390, height: 844 }], ['small', { width: 320, height: 640 }]]) {
  test(`화면(${label}): 배틀 사이에 모미가 곁에 서서 말하고, 회복한 것이 보인다`, async ({ page }) => {
    await page.setViewportSize(size);
    await page.goto(`http://127.0.0.1:${process.env.PK_PORT || '4173'}/v2/games/pokemon/data/regions.json`);
    await page.addStyleTag({ url: '/v2/style.css' });
    const rs = at('ch04_eterna_forest', { stageProgress: { dialogueIdx: 99, trainerIdx: 1, afterScene: 'partner:1', wildNeed: 1 } });
    rs.party[0].hp = 1;
    const region = () => page.evaluate(() => window.__pkDebug.getState().regions.sinnoh);
    await page.evaluate(async (over) => {
      window.__pkFastAnim = true;
      document.body.innerHTML = '<div class="game-host"></div><div id="toast" hidden></div>';
      const { mount } = await import('/v2/games/pokemon/main.mjs');
      let points = 0;
      let onChange = () => {};
      window.__gain = (n) => { points += n; onChange(points); };
      window.__points = () => points;
      await mount(document.querySelector('.game-host'), { isAdmin: false, toast() {},
        points: { balance: () => points, spend: (n) => { if (n > points) return false; points -= n; onChange(points); return true; }, onChange: (fn) => { onChange = fn; return () => {}; } } });
      const save = window.__pkDebug.getState();
      save.currentRegion = 'sinnoh';
      save.speedMode = true;
      save.regions.sinnoh = over;
      await window.__pkDebug.setState(save);
    }, rs);
    const host = page.locator('.game-host');
    // Whoever heals the party is on the screen while the line says so.
    await page.waitForFunction(() => {
      const healing = [...document.querySelectorAll('.pk-evt-line')].some((n) => !n.hidden && n.textContent.includes('모미가 포켓몬들을'));
      const face = document.querySelector('.pk-actor-enemy');
      if (healing && face.querySelector('img[src*="trainer_cheryl"]') && getComputedStyle(face).visibility === 'visible') window.__seen = (window.__seen || 0) + 1;
      return window.__seen >= 4;
    });
    await expect(host).toContainText('정말 든든했어요');
    await expect(host).toContainText('모미가 포켓몬들을 모두 회복시켜 주었다!');
    expect((await region()).party[0].hp).toBeGreaterThan(1);
    // Points earned in the middle of the talk wait for it.
    await page.evaluate(() => window.__gain(1));
    await expect(host).toContainText('이야기를 읽으면 이어서 싸워요');
    expect(await page.evaluate(() => window.__points())).toBe(1);
    if (process.env.PK_SHOTS_DIR) await page.screenshot({ path: `${process.env.PK_SHOTS_DIR}/partner-talk-${label}.png` });
    // A tap while the save is still being written is used up, so keep going until the talk is over.
    await expect.poll(async () => {
      if (!(await region()).stageProgress.afterScene) return true;
      await page.keyboard.press('Enter');
      return false;
    }).toBe(true);
    await expect.poll(() => page.evaluate(() => window.__points())).toBe(0);
    // No points left: the road again, with Cheryl on it.
    await page.evaluate(async () => {
      const save = window.__pkDebug.getState();
      save.speedMode = false;
      const r = save.regions.sinnoh;
      r.activeBattle = null;
      Object.assign(r.stageProgress, { trainerIdx: 1, wildNeed: 3, wildSteps: 0 });
      delete r.stageProgress.afterScene;
      await window.__pkDebug.setState(save);
    });
    await expect(host).toContainText('저도 좀 닮았으면');
    await expect(host.locator('img[src*="trainer_cheryl"]').first()).toBeVisible();
    if (process.env.PK_SHOTS_DIR) await page.screenshot({ path: `${process.env.PK_SHOTS_DIR}/partner-road-${label}.png` });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  });
}

test('화면: 나중에 가겠다고 하면 한마디 듣고 같은 부탁을 다시 받고, 함께 가겠다고 해야 이야기가 이어진다', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`http://127.0.0.1:${process.env.PK_PORT || '4173'}/v2/games/pokemon/data/regions.json`);
  await page.addStyleTag({ url: '/v2/style.css' });
  await page.evaluate(async () => {
    window.__pkFastAnim = true;
    document.body.innerHTML = '<div class="game-host"></div><div id="toast" hidden></div>';
    const { mount } = await import('/v2/games/pokemon/main.mjs');
    await mount(document.querySelector('.game-host'), { isAdmin: false, toast() {}, points: { balance: () => 0, spend: () => false, onChange: () => () => {} } });
  });
  const host = page.locator('.game-host');
  const line = () => page.evaluate(() => window.__pkDebug.getState().regions.sinnoh.stageProgress.dialogueIdx);
  for (const [id, asks, waits, hello] of [
    ['ch04_eterna_forest', '함께 가 주시겠어요', '꼼짝 않고 기다릴게요', '재효 씨라고 하는군요'],
    ['ch05_wayward_cave', '같이 가 주면 안 돼요', '여기 딱 붙어서', '재효…… 이름이 좋아요'],
    ['pg_victory_road_marley', '같이 가 줄래', '멀리 가지는 마', '……재효. ……응, 기억했어'],
  ]) {
    const at0 = story.getStage(db, id).dialogues.findIndex((l) => l.choices);
    await page.evaluate(async (over) => {
      const s = window.__pkDebug.getState();
      s.currentRegion = 'sinnoh';
      s.regions.sinnoh = over;
      await window.__pkDebug.setState(s);
    }, at(id, { stageProgress: { dialogueIdx: at0 } }));
    const choice = host.locator('.pk-ctrl-choices .pk-btn-choice');
    const until = async (text) => {
      await expect.poll(async () => {
        if ((await host.innerText()).includes(text)) return true;
        await page.keyboard.press('Enter');
        return false;
      }).toBe(true);
    };
    for (let i = 0; i < 2; i += 1) {
      await expect(choice, id).toHaveCount(2);
      await expect(host, id).toContainText(asks);
      await choice.nth(1).click();
      await expect(host, id).toContainText(waits);
      expect(await line(), id).toBe(at0);
      await until(asks);
    }
    await choice.nth(0).click();
    await until(hello);
    expect(await line(), id).toBe(at0);
    await expect.poll(async () => { await page.keyboard.press('Enter'); return line(); }).toBeGreaterThan(at0);
  }
});

test('화면: 모미의 회복과 선물은 그 자리에서만 말하고, 숲을 나서면 따라오지 않는다', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`http://127.0.0.1:${process.env.PK_PORT || '4173'}/v2/games/pokemon/data/regions.json`);
  await page.addStyleTag({ url: '/v2/style.css' });
  await page.evaluate(async () => {
    window.__pkFastAnim = false;
    document.body.innerHTML = '<div class="game-host"></div><div id="toast" hidden></div>';
    const { mount } = await import('/v2/games/pokemon/main.mjs');
    // Walking on to another place costs 1 P.
    await mount(document.querySelector('.game-host'), { isAdmin: false, toast() {}, points: { balance: () => 50, spend: () => true, onChange: () => () => {} } });
  });
  const show = (rs) => page.evaluate(async (over) => {
    const s = window.__pkDebug.getState();
    s.currentRegion = 'sinnoh';
    s.regions.sinnoh = over;
    await window.__pkDebug.setState(s);
  }, rs);
  const line = page.locator('.pk-evt-line');
  const region = () => page.evaluate(() => window.__pkDebug.getState().regions.sinnoh);
  const walk = async (id) => {
    await expect(async () => {
      const next = page.locator('.pk-next-cover .pk-next-plate');
      if (await next.isVisible()) await next.click({ timeout: 500 });
      if ((await region()).stageId !== id) await page.locator(`[data-pk-gate="${id}"]`).click({ timeout: 500 });
      expect((await region()).stageId).toBe(id);
    }).toPass();
    await page.waitForTimeout(500);
    // Only what the new place itself brings (`영원시티가 타운맵에 새로 적혔다!`) may be said there.
    expect(await line.isVisible() ? await line.innerText() : '').not.toMatch(/모미|회복|평온의방울/);
  };
  const FOREST = 'ch04_eterna_forest';
  const rs = at(FOREST, { stageProgress: { dialogueIdx: 99, trainerIdx: 1, afterScene: 'partner:1', wildNeed: 1 } });
  rs.party[0].hp = 1;
  await show(rs);
  await expect(line).toContainText('모미가 포켓몬들을 모두 회복시켜 주었다!');
  await walk('rt_route_205');
  // The parting gift, with its line still open on the way out.
  const last = story.getStage(db, FOREST).afterDialogues.length - 1;
  // (The anglers between the forest and Eterna beaten already.)
  const trainerWins = Object.fromEntries(mustExtras(story.getStage(db, 'rt_route_205_north')).map((t) => [t.id, 0]));
  await show(at(FOREST, { trainerWins, stageProgress: { dialogueIdx: 99, trainerIdx: 99, afterDialogueIdx: last } }));
  await expect(async () => {
    if (!await line.isVisible()) await page.locator('.pk-dialogue').click({ timeout: 500 });
    await expect(line).toContainText('평온의방울', { timeout: 400 });
  }).toPass();
  expect((await region()).stageId).toBe(FOREST);
  await walk('rt_route_205_north');
  await walk('ch04_eterna_gym');
  await expect(line).toContainText('영원시티');
});
