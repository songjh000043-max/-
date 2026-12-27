/** The opening on screen: Rowan's questions, the first rival battle, home and Mom, plus the rules of a loss. */
import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import * as story from '../../public/v2/games/pokemon/engine/story.mjs';
import { STORY_REV, createEmptyRegionState, normalizeRegionState } from '../../public/v2/games/pokemon/engine/state.mjs';
import { createMon } from '../../public/v2/games/pokemon/engine/pokemon.mjs';
import { createBattle } from '../../public/v2/games/pokemon/engine/battle.mjs';
import { runSpeedMode } from '../../public/v2/games/pokemon/engine/speed.mjs';
import { journeyGuide } from '../../public/v2/games/pokemon/engine/guide.mjs';
import { recordTrainerWin } from '../../public/v2/games/pokemon/engine/trainers.mjs';
import { guestInfo } from '../../public/v2/games/pokemon/engine/resort.mjs';

/** Opens a place of the board: a button of its own, or an entry of the group that holds it (`마을 시설`, `야외 활동`). */
async function openPlace(page, id) {
  const button = page.locator(`[data-pk-facility="${id}"], [data-pk-hub-holds~="${id}"]`).first();
  await button.click();
  if (await button.getAttribute('data-pk-hub-group')) await page.locator(`.pk-hub-menu [data-pk-facility="${id}"]`).click();
}

const json = (name) => JSON.parse(readFileSync(new URL(`../../public/v2/games/pokemon/data/${name}.json`, import.meta.url)));
const db = { pokedex: json('pokedex'), moves: json('moves'), abilities: json('abilities'), items: json('items'), rules: json('rules'),
  story: json('sinnoh_story'), world: json('sinnoh_world'), mapInfo: json('sinnoh_map_info') };
const chain = [];
for (let s = db.story.stages[0]; s; s = story.getStage(db, s.nextStageId)) chain.push(s.id);
const before = (id) => chain.slice(0, chain.indexOf(id));
const at = (stageId, over = {}) => normalizeRegionState({
  ...createEmptyRegionState('sinnoh'), started: true, playerName: '재효', starterKey: '387', starterSlug: 'turtwig', stageId,
  completedStages: before(stageId), party: [createMon(db, '387', 20)], ...over,
});
const now = (rs) => story.getStageProgressSummary(db, rs);
const linesOf = (s) => [...(s.dialogues || []), ...Object.values(s.scenes || {}).flat(), ...(s.afterDialogues || [])];

/* ------------------------------------------------------------------ */
/* Engine                                                              */
/* ------------------------------------------------------------------ */

test('라이벌 이름: 모든 글에서 바꾼 이름이 나오고, 조사가 맞고, 자리표시자가 새지 않는다', () => {
  for (const [name, good, bad] of [
    ['민호', ['민호가 방금 번개처럼', '민호네 어머니', '민호는 벌써', '민호와의 승부'], /민호(이[가는를도네]|이라는|아[!?.,]|은 |을 |과 )/],
    ['용식', ['용식이가 방금 번개처럼', '용식이네 어머니', '용식이는 벌써', '용식과의 승부'], /용식(가 |는 |를 |와 |야[!?.,])/],
  ]) {
    const rs = at('ch02_jubilife', { rivalName: name });
    now(rs);
    const all = JSON.stringify([db.story, db.world, db.mapInfo]);
    expect(all).not.toContain('{rival}');
    expect(all).not.toContain(name === '민호' ? '용식' : '민호');
    for (const text of good) expect(all, text).toContain(text);
    expect(all.match(bad)?.[0]).toBeUndefined();
    for (const s of db.story.stages) {
      for (const l of linesOf(s)) {
        for (const text of [l.text, l.nameKo, l.sceneCut, ...(l.choices || []).flatMap((c) => [c.label, ...[].concat(c.reply || []).map((r) => r.text ?? r)])]) {
          expect(story.formatStoryText(text || '', rs, db), s.id).not.toMatch(/[{}]/);
        }
      }
      for (const t of [...(s.trainers || []), s.boss, ...Object.values(s.starterRival || {})]) {
        if (t) expect(JSON.stringify([t.nameKo, t.titleKo, t.intro, t.outro, t.rematchLineKo]), s.id).not.toMatch(/[{}]/);
      }
    }
    expect(guestInfo(rs, 'barry').nameKo).toBe(name);
    const duel = at('ch02_route_203', { rivalName: name, stageProgress: { scenes: { rival: 9 } } });
    expect(now(duel)).toMatchObject({ rivalBattle: true, labelKo: name });
    expect(journeyGuide(db, duel, now(duel))).toBe(`203번도로에서 ${name === '민호' ? '민호와' : '용식과'} 승부하세요`);
    expect(createBattle(db, { ...story.getBossBattle(duel, now(duel)), regionState: duel }).enemyTrainer.nameKo).toBe(name);
  }
});

test('질문: 묻기 전에는 이름이 나오지 않고, 건너뛰기·스피드 모드가 질문에서 멈춘다', async () => {
  const rs = createEmptyRegionState('sinnoh');
  const intro = story.getStage(db, 'ch01_rowan_intro').dialogues;
  const first = intro.findIndex((l) => l.ask);
  for (const l of intro.slice(0, first)) expect(l.text).not.toMatch(/\{player|용식/);
  expect(story.skipCurrentDialogues(db, rs)).toMatchObject({ ok: true, stoppedAtChoice: true });
  expect(rs.stageProgress.dialogueIdx).toBe(first);
  expect(story.advanceStage(db, rs).ok).toBe(false);
  expect(await runSpeedMode(db, rs, { points: { balance: () => 50, spend: () => true } }, { world: db.world })).toMatchObject({ reason: 'need_answer', pointsSpent: 0 });
  story.answerStoryAsk(db, rs, 'female');
  expect(story.getAskDefault(rs, 'playerName')).toBe('빛나');
  story.answerStoryAsk(db, rs, '  {아주}아주아주아주긴이름입니다  ');
  expect(rs.playerName).toBe('아주아주아주아주긴이름입');
  expect(now(rs).lines[now(rs).current].choices[1].back).toBe(2);
  story.skipCurrentDialogues(db, rs);
  story.advanceStage(db, rs);
  story.answerStoryAsk(db, rs, '   ');
  expect(rs.rivalName).toBe('용식');
});

test('스피드 모드: 첫 라이벌전은 이겨도 져도 한 번이면 이야기가 이어진다', async () => {
  for (const level of [30, 2]) {
    const rs = at('ch01_starter_pick', { party: [createMon(db, '387', level)], stageProgress: { dialogueIdx: 999, scenes: { names: 99, starter: 99, rival: 99 } } });
    expect(now(rs).rivalBattle).toBe(true);
    let points = 40;
    const ended = [];
    const res = await runSpeedMode(db, rs, { points: { balance: () => points, spend: (n) => { points -= n; return true; } } }, {
      world: db.world, budget: 40, onSpecialEnd: (b) => ended.push(b.special.kind), onTurn: (b) => { if (b.special?.kind === 'story') ended.push('turn'); },
    });
    expect(ended.filter((x) => x !== 'turn'), `Lv.${level}`).toEqual([]);
    expect([res.wins > 0 || res.losses > 0 || rs.stageProgress.rivalDone === true || rs.stageId !== 'ch01_starter_pick', rs.completedStages.includes('ch01_starter_pick') || rs.stageProgress.rivalDone === true], `Lv.${level}`).toEqual([true, true]);
  }
});

test('모든 스테이지: 장면은 실제로 있는 배틀 앞뒤에만 놓이고, 라이벌은 싸우기 전에 말을 건다', () => {
  for (const s of db.story.stages) {
    for (const [id, lines] of Object.entries(s.scenes || {})) {
      expect(lines.length, `${s.id} ${id}`).toBeGreaterThan(0);
      const [kind, idx] = id.split(':');
      const there = { names: s.type === 'starter', rival: s.starterRival, rivalWon: s.starterRival, rivalLost: s.type === 'starter',
        boss: s.boss, wildBoss: s.wildBoss, trainer: s.trainers?.[idx] }[kind];
      expect(Boolean(there), `${s.id} ${id}`).toBe(true);
    }
    if (s.starterRival) expect(linesOf(s).some((l) => l.speaker === 'rival' && /배틀|승부|한판|끝장|실력/.test(l.text)), s.id).toBe(true);
  }
});

test('옛 저장: 이름·엄마 장면·자리가 그대로 이어지고 끝난 사람은 다시 보지 않는다', () => {
  const old = (stageId, stageProgress, over = {}) => normalizeRegionState({
    ...at(stageId), storyRev: 4, rivalName: undefined, completedStages: before(stageId).filter((id) => !id.startsWith('ch01_home')), stageProgress, ...over,
  });
  const text = (rs) => now(rs).lines?.[now(rs).current]?.text;
  const talking = old('ch01_rowan_intro', { dialogueIdx: 12 });
  expect(talking).toMatchObject({ storyRev: STORY_REV, rivalName: '용식' });
  expect(text(talking)).toContain('엄청난 분이니까');
  // Between the intro and the starter: Rowan asks there.
  const late = old('ch01_starter_pick', { dialogueIdx: 99 }, { starterKey: null, starterSlug: null, party: [], playerName: '트레이너' });
  expect(now(late)).toMatchObject({ scene: 'names', current: 0 });
  // Mom after the first battle, and after the lab (the lab's gifts are not lost).
  const rest = old('ch01_starter_pick', { dialogueIdx: 99, rivalDone: true, afterDialogueIdx: 10 });
  expect(rest).toMatchObject({ stageId: 'ch01_home_rest', stageProgress: { dialogueIdx: 3 } });
  expect(text(rest)).toContain('러닝슈즈');
  const bye = old('ch01_sandgem_lab', { dialogueIdx: 99, afterDialogueIdx: 6 });
  expect(bye).toMatchObject({ stageId: 'ch01_home_farewell', stageProgress: { dialogueIdx: 2 }, bag: { 'poke-ball': 10, potion: 5 } });
  expect(text(bye)).toContain('전해줄물건');
  const hub = old('ch01_sandgem_lab', { dialogueIdx: 99, afterDialogueIdx: 9, rewardClaimed: true });
  expect(hub.bag['poke-ball']).toBeUndefined();
  expect(now(hub).phase).toBe('complete');
  expect(story.getStageGates(db, db.world, hub).find((g) => g.to === 'ch01_route_202').unlocked).toBe(true);
  // Long past it: both home scenes are over; loading twice changes nothing.
  const far = old('ch05_hearthome_gym', { dialogueIdx: 8, trainerIdx: 2 });
  expect(far.completedStages).toEqual(expect.arrayContaining(['ch01_home_rest', 'ch01_home_farewell']));
  // The two beside the way to the leader have to be beaten now, too; then he speaks.
  expect(now(far)).toMatchObject({ phase: 'trainer', must: { beaten: 2 } });
  now(far).must.rest.forEach(({ trainer }) => recordTrainerWin(far, trainer));
  expect(now(far)).toMatchObject({ scene: 'boss', current: 0 });
  expect(normalizeRegionState(far)).toMatchObject({ completedStages: far.completedStages, stageProgress: far.stageProgress });
  // In the middle of the leader's battle: winning it is winning it.
  const mid = old('ch05_hearthome_gym', { dialogueIdx: 8, trainerIdx: 2 });
  mid.stageProgress.lastBattle = { kind: 'boss', outcome: 'win', stageId: 'ch05_hearthome_gym' };
  expect(story.advanceStage(db, mid).action).toBe('boss');
  expect(mid.stageProgress.bossDone).toBe(true);
});

test('203·209번도로: 들어가자마자 라이벌이 말을 걸고, 지면 센터로 갔다가 다시 붙는다', () => {
  for (const [id, town] of [['ch02_route_203', 'ch02_jubilife'], ['ch06_route_209', 'ch05_hearthome_gym']]) {
    const rs = at(id, { lastCenterStageId: town });
    while (now(rs).lines && !now(rs).scene) story.advanceStage(db, rs);
    expect(now(rs)).toMatchObject({ scene: 'rival', current: 0 });
    expect(rs.stageProgress.trainerIdx).toBe(0);
    story.skipCurrentDialogues(db, rs);
    expect(now(rs)).toMatchObject({ phase: 'boss', rivalBattle: true });
    const battle = createBattle(db, { ...story.getBossBattle(rs, now(rs)), regionState: rs });
    expect(story.settleLoss(db, rs, battle, db.world)).toMatchObject({ goesOn: false, hasCenter: true, to: town });
    expect(story.travelThroughGate(db, db.world, rs, id).ok).toBe(true);
    expect(now(rs)).toMatchObject({ scene: 'rival', current: 0 });
    story.skipCurrentDialogues(db, rs);
    story.advanceStage(db, rs);
    expect(now(rs)).toMatchObject({ scene: 'rivalWon' });
    story.skipCurrentDialogues(db, rs);
    expect(['wild', 'trainer']).toContain(now(rs).phase);
    expect(now(rs).trainerIdx ?? 0).toBe(0);
  }
});

test('진 뒤의 돈: 트레이너에게만, 배지 수에 맞게, 가진 만큼만 낸다', async () => {
  const lose = (over, opts, patch = {}) => {
    const rs = at('ch02_route_203', { lastCenterStageId: 'ch02_jubilife', party: [createMon(db, '387', 20), createMon(db, '396', 7)], ...over });
    const battle = createBattle(db, { kind: 'trainer', enemyTrainer: story.getStage(db, 'ch02_route_203').trainers[0], stageId: 'ch02_route_203', regionState: rs, ...opts });
    Object.assign(battle, patch);
    const had = rs.money;
    const res = story.settleLoss(db, rs, battle, db.world);
    return { lost: had - rs.money, text: res.paidKo };
  };
  expect(lose({ money: 5000 })).toEqual({ lost: 160, text: '반바지꼬마 지수에게 160원을 건넸다…' });
  const badges = db.rules.badges.map((b) => b.id);
  [8, 16, 24, 36, 48, 64, 80, 100, 120].forEach((rate, n) => expect(lose({ money: 90000, badges: badges.slice(0, n) }).lost, `배지 ${n}개`).toBe(20 * rate));
  expect(lose({ money: 90 }).lost).toBe(90);
  expect(lose({ money: 0 })).toEqual({ lost: 0, text: '' });
  expect(lose({ money: 5000 }, { kind: 'wild', enemyTrainer: null, wildMon: createMon(db, '396', 5) }).lost).toBe(0);
  expect(lose({ money: 5000 }, { special: { kind: 'frontier' } }).lost).toBe(0);
  expect(lose({ money: 5000 }, { devMode: true }).lost).toBe(0);
  // Speed mode loses by the same rule.
  const rs = at('ch02_route_203', { money: 5000, lastCenterStageId: 'ch02_jubilife', stageProgress: { rivalDone: true, wildNeed: 0 }, party: [createMon(db, '129', 5, { moves: ['splash'] })] });
  rs.party[0].hp = 1;
  let run = null;
  for (let i = 0; i < 20 && !run?.losses; i += 1) run = await runSpeedMode(db, rs, { points: { balance: () => 500, spend: () => true } }, { budget: 1, world: db.world });
  expect(run).toMatchObject({ losses: 1, paidKo: expect.stringMatching(/에게 \d+원을 건넸다…$/) });
  expect(rs.money).toBeLessThan(5000);
});

/* ------------------------------------------------------------------ */
/* Screen                                                              */
/* ------------------------------------------------------------------ */

const SHOTS = process.env.PK_SHOTS_DIR;

async function open(page, { width = 1200, height = 900, patch = null, keep = false } = {}) {
  await page.setViewportSize({ width, height });
  await page.goto(`http://127.0.0.1:${process.env.PK_PORT || '4173'}/v2/games/pokemon/data/regions.json`);
  await page.addStyleTag({ url: '/v2/style.css' });
  await page.evaluate(async ([over, keep]) => {
    window.__pkFastAnim = true;
    document.body.innerHTML = '<div class="game-host"></div><div id="toast" hidden></div>';
    const { mount } = await import('/v2/games/pokemon/main.mjs');
    await mount(document.querySelector('.game-host'), {
      store: { key: 'dc-game:pokemon:opening-test', set() {} }, points: { balance: () => 500, spend: () => true },
    });
    const debug = window.__pkDebug;
    if (keep) return;
    const { createEmptySave } = await import('/v2/games/pokemon/engine/state.mjs');
    const save = createEmptySave();
    save.currentRegion = 'sinnoh';
    if (over) {
      const { createMon } = await import('/v2/games/pokemon/engine/pokemon.mjs');
      const { party, before, ...rest } = over;
      const ids = debug.getDb().story.stages.map((s) => s.id);
      Object.assign(save.regions.sinnoh, { started: true, playerName: '재효', starterKey: '387', starterSlug: 'turtwig',
        completedStages: ids.slice(0, ids.indexOf(before || rest.stageId)), party: party.map(([key, lv, o]) => createMon(debug.getDb(), key, lv, o)), ...rest });
    }
    await debug.setState(save);
  }, [patch, keep]);
  const region = () => page.evaluate(() => window.__pkDebug.getState().regions.sinnoh);
  const ui = {
    region,
    box: page.locator('.pk-dialogue'),
    tag: page.locator('.pk-speaker-tag'),
    skip: page.getByRole('button', { name: '이 장면 건너뛰기' }),
    button: (name) => page.locator('.pk-controls-slot').getByRole('button', { name }),
    gate: (id) => page.locator(`[data-pk-gate="${id}"]`),
    battle: page.locator('.pk-stage.is-battle'),
    shot: async (name) => { if (SHOTS) await page.screenshot({ path: `${SHOTS}/${width}_${name}.png` }); },
    /** Rowan's three questions, answered with the real controls. */
    ask: async (gender, name, rival) => {
      await ui.button(gender).click();
      await page.getByLabel('내 이름').fill(name);
      await ui.button('결정').click();
      await ui.button('네, 맞아요!').click();
      await page.getByLabel('소꿉친구의 이름').fill(rival);
      await ui.button('결정').click();
      await ui.button('네, 맞아요!').click();
    },
    /** Lets the battle on screen end with its next turn. */
    finish: async (won) => {
      await expect(ui.battle).toBeVisible();
      await expect(page.locator('.pk-cmd-fight')).toBeEnabled();
      await page.evaluate(async (won) => {
        const debug = window.__pkDebug;
        const save = debug.getState();
        const { activeBattle: b, party } = save.regions.sinnoh;
        const { createMon } = await import('/v2/games/pokemon/engine/pokemon.mjs');
        const strong = createMon(debug.getDb(), '445', 100, { moves: ['aerial-ace'] });
        if (won) {
          for (const m of [...b.enemySide.team]) m.hp = 1;
          for (const m of b.playerSide.team) Object.assign(m, { stats: strong.stats, moves: strong.moves });
        } else {
          for (const m of [...b.playerSide.team, ...party]) { m.hp = 1; m.stats = { ...m.stats, spe: 1, def: 1, spd: 1 }; }
          for (const m of b.enemySide.team) Object.assign(m, { stats: strong.stats, moves: strong.moves });
        }
        await debug.setState(save);
      }, won);
      const fight = page.locator('.pk-cmd-fight');
      const team = await page.evaluate(() => window.__pkDebug.getState().regions.sinnoh.activeBattle.enemySide.team.length);
      for (let i = 0; i < team && await ui.battle.count(); i += 1) {
        await fight.click();
        await page.locator('.pk-move-btn').first().click();
        await expect.poll(async () => await ui.battle.count() === 0 || page.locator('.pk-cmd-fight:enabled').count().then(Boolean), { timeout: 15000 }).toBe(true);
      }
      await expect(ui.battle).toHaveCount(0);
    },
    /** Item, badge and heal lines on the dialogue box wait for a tap. */
    clear: async () => {
      const line = page.locator('.pk-evt-line');
      for (let i = 0; i < 12 && await line.isVisible(); i += 1) await line.click({ timeout: 1000 }).catch(() => {});
    },
  };
  return ui;
}

for (const won of [true, false]) {
  test(`오프닝: 질문 → 201번도로 ${won ? '승리' : '패배'} → 집 → 잔모래마을 → 집 → 202번도로`, async ({ page }) => {
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    const ui = await open(page);
    await ui.skip.click();
    await expect(ui.box).toContainText('남자아이냐, 여자아이냐');
    // Neither a key nor a tap on the box answers for the player.
    await page.keyboard.press('Space');
    await ui.box.click();
    await expect(ui.button('여자아이')).toBeVisible();
    await ui.shot('01_gender');
    await ui.button('여자아이').click();
    const name = page.getByLabel('내 이름');
    await expect(name).toHaveValue('빛나');
    await expect(page.locator('.pk-stage img[src*="player_female_front"]:visible')).toHaveCount(1);
    await expect(name).toBeFocused();
    await name.fill('재효');
    // Enter while a syllable is still being composed stays in the field.
    await name.evaluate((el) => el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', isComposing: true, bubbles: true, cancelable: true })));
    await expect(name).toBeVisible();
    await ui.shot('02_name');
    await name.press('Enter');
    await expect(ui.box).toContainText('재효라고 하는구나');
    await ui.shot('03_confirm');
    await ui.button('다시 정할래요').click();
    await ui.button('여자아이').click();
    await expect(name).toHaveValue('재효');
    await ui.button('결정').click();
    // The answers survive a reload.
    expect(await ui.region()).toMatchObject({ playerGender: 'female', playerName: '재효' });
    await page.evaluate(() => window.__pkDebug.setState(JSON.parse(JSON.stringify(window.__pkDebug.getState()))));
    await expect(ui.box).toContainText('재효라고 하는구나');
    await ui.button('네, 맞아요!').click();
    const rival = page.getByLabel('소꿉친구의 이름');
    await expect(rival).toHaveValue('용식');
    await expect(page.locator('.pk-stage img[src*="trainers/rival"]:visible')).toHaveCount(1);
    await ui.shot('04_rival');
    await rival.fill('민호');
    await ui.button('결정').click();
    await expect(ui.box).toContainText('민호였지');
    await ui.button('네, 맞아요!').click();
    await expect(ui.box).toContainText('자아, 재효!');
    await ui.skip.click();
    await ui.skip.click();
    // Twinleaf hub without a Pokémon: Mom sees the player off.
    await expect(ui.tag).toHaveText('엄마');
    await ui.gate('ch01_lake_verity').click();
    await ui.skip.click();
    await ui.button('누구신가요').click();
    await ui.box.click();
    await ui.skip.click();
    await ui.skip.click();
    await ui.gate('ch01_starter_pick').click();
    await expect(ui.gate('ch01_lake_verity')).toHaveCount(0);
    await ui.skip.click();
    await ui.button('진심으로 좋아해요').click();
    await ui.box.click();
    await ui.box.click();
    await ui.skip.click();
    await ui.button('파트너 선택하기').click();
    const picker = page.locator('[data-pk-modal="starter-picker"]');
    await expect(picker.locator('input, .pk-gender-btn')).toHaveCount(0);
    await ui.shot('05_starter');
    await picker.getByRole('button', { name: /모부기/ }).click();
    await picker.getByRole('button', { name: /모험 시작/ }).click();
    // The rival picks a partner and asks for a battle.
    await expect(ui.tag).toHaveText('민호');
    await expect(ui.box).toContainText('넌 모부기구나! 그럼 난…… 불꽃숭이!');
    await ui.box.click();
    await expect(ui.tag).toHaveText('마박사');
    await ui.box.click();
    await expect(ui.box).toContainText('둘 다 포켓몬이 생겼잖아');
    await ui.box.click();
    await expect(ui.box).toContainText('배틀하자');
    await ui.shot('06_challenge');
    await ui.box.click();
    await expect(ui.battle).toBeVisible();
    await expect(page.locator('.pk-hud-enemy')).toContainText('불꽃숭이');
    const { money } = await ui.region();
    await ui.finish(won);
    await ui.clear();
    await expect(page.locator('.pk-ctrl-whiteout')).toHaveCount(0);
    await expect(ui.box).toContainText(won ? '첫 승부는 네가 가져갔네' : '첫 승부는 내가 이겼어');
    await ui.shot(`07_after_${won ? 'won' : 'lost'}`);
    if (!won) expect((await ui.region()).money).toBe(money);
    await ui.skip.click();
    // Both ways the rival goes home, and so does the player.
    if ((await ui.region()).stageId === 'ch01_starter_pick') await ui.skip.click();
    await expect.poll(async () => (await ui.region()).stageId).toBe('ch01_home_rest');
    await expect(ui.tag).toHaveText('엄마');
    await expect(ui.box).toContainText('무사히 모부기를 만났구나');
    await ui.shot('08_home');
    await ui.skip.click();
    await ui.clear();
    const [mon] = (await ui.region()).party;
    expect(mon.hp).toBe(mon.maxHp);
    // On foot from here: 201, then Sandgem.
    await expect(ui.tag).toHaveText('엄마');
    await expect(page.locator('[data-pk-facility="mom"], [data-pk-hub-holds~="mom"]')).toBeVisible();
    await ui.shot('09_home_hub');
    await ui.gate('ch01_starter_pick').click();
    expect((await ui.region()).stageId).toBe('ch01_starter_pick');
    await expect(page.locator('[data-pk-action="wild"]')).toBeVisible();
    await ui.shot('10_route201');
    await ui.gate('ch01_sandgem_lab').click();
    await ui.skip.click();
    await ui.button('도감을 채워 볼게요').click();
    await ui.box.click();
    await ui.box.click();
    await expect(ui.box).toContainText('학습장치');
    await ui.skip.click();
    await ui.skip.click();
    await ui.clear();
    expect((await ui.region()).bag).toMatchObject({ 'poke-ball': 10, potion: 5, 'exp-share': 1 });
    // Straight on to Route 202 is closed until Mom knows.
    await expect(ui.gate('ch01_route_202')).toBeDisabled();
    await expect(ui.gate('ch01_route_202')).toHaveAccessibleName(/엄마께 인사하고 오면 열려요/);
    await ui.shot('11_sandgem_locked');
    await ui.gate('ch01_starter_pick').click();
    await ui.gate('ch01_home_farewell').click();
    await expect(ui.tag).toHaveText('엄마');
    await ui.box.click();
    await ui.box.click();
    await expect(ui.box).toContainText('민호네 어머니');
    await ui.skip.click();
    await ui.clear();
    expect((await ui.region()).stageId).toBe('ch01_home_farewell');
    await ui.gate('ch01_starter_pick').click();
    await ui.gate('ch01_sandgem_lab').click();
    await expect(ui.gate('ch01_route_202')).toBeEnabled();
    await ui.gate('ch01_route_202').click();
    await expect(ui.box).toContainText('엄마께 말씀 잘 드리고 왔구나');
    expect(await page.locator('.game-host').innerText()).not.toMatch(/용식|\{/);
    expect(errors).toEqual([]);
  });
}

test('내 집: 도착하면 엄마가 회복시키고, 머무는 동안 또 쉬고, 센터를 모르면 집에서 깨어난다', async ({ page }) => {
  const ui = await open(page, { patch: { stageId: 'ch01_starter_pick', before: 'ch01_sandgem_lab', party: [['387', 6]], rivalName: '민호', visitedFlyIds: ['TWINLEAF_TOWN'],
    stageProgress: { dialogueIdx: 99, rivalDone: true, afterDialogueIdx: 99, scenes: { rival: 9 } } } });
  const hurt = () => page.evaluate(async () => {
    const save = window.__pkDebug.getState();
    save.regions.sinnoh.party[0].hp = 1;
    await window.__pkDebug.setState(save);
  });
  const full = async () => { const [m] = (await ui.region()).party; return m.hp === m.maxHp; };
  await hurt();
  await ui.gate('ch01_rowan_intro').click();
  await expect(ui.box).toContainText('어서 오렴');
  await expect.poll(full).toBe(true);
  await hurt();
  await openPlace(page, 'mom');
  await expect.poll(full).toBe(true);
  await expect(ui.tag).toHaveText('엄마');
  // A wild loss on Route 201 before any Pokémon Center.
  await ui.gate('ch01_starter_pick').click();
  await page.locator('[data-pk-action="wild"]').click();
  await expect(page.locator('.pk-hud-enemy')).toContainText(/찌르꼬|비버니|귀뚤뚜기|가디/);
  await ui.finish(false);
  await expect(page.locator('.pk-ctrl-whiteout')).toBeVisible();
  await expect(page.locator('.pk-stage')).toHaveClass(/is-dark/);
  await expect(ui.box).toContainText('지친 포켓몬들을 안고 집으로 달려갔다');
  await ui.shot('12_whiteout_home');
  await page.locator('.pk-ctrl-whiteout .pk-next-plate').click();
  await expect(ui.tag).toHaveText('엄마');
  await expect(ui.box).toContainText('정신이 드니');
  expect((await ui.region()).stageId).toBe('ch01_rowan_intro');
  await ui.shot('13_wake_home');
});

test('203번도로 화면: 들어서면 바로 라이벌, 지면 돈을 건네고 센터로, 다시 가면 또 라이벌', async ({ page }) => {
  const ui = await open(page, { patch: { stageId: 'ch02_jubilife', before: 'ch02_route_203', party: [['387', 10]], rivalName: '민호', money: 3000, lastCenterStageId: 'ch02_jubilife',
    stageProgress: { dialogueIdx: 99, afterDialogueIdx: 99, rewardClaimed: true } } });
  await ui.gate('ch02_route_203').click();
  await expect(ui.tag).toHaveText('민호');
  await expect(ui.box).toContainText('조금은 강해졌어');
  await expect(ui.gate('ch02_jubilife')).toBeEnabled();
  await ui.shot('14_route203');
  await ui.skip.click();
  await ui.finish(false);
  await expect(ui.box).toContainText('라이벌 민호에게 80원을 건넸다…');
  await ui.shot('15_whiteout_paid');
  expect((await ui.region()).money).toBe(2920);
  await page.locator('.pk-ctrl-whiteout .pk-next-plate').click();
  await expect(ui.box).toContainText('지친 포켓몬들을 안고 축복시티 포켓몬센터로 달려갔다');
  await page.locator('.pk-ctrl-whiteout .pk-next-plate').click();
  await expect(ui.tag).toHaveText('간호순');
  await ui.gate('ch02_route_203').click();
  await expect(ui.box).toContainText('조금은 강해졌어');
  await ui.skip.click();
  await ui.finish(true);
  await ui.clear();
  await expect(ui.box).toContainText('내가 졌다고');
  await ui.skip.click();
  await expect(page.locator('.pk-ctrl-road')).toBeVisible();
  expect((await ui.region()).stageProgress).toMatchObject({ rivalDone: true, trainerIdx: 0 });
});

test('질문 화면은 네 크기에서 넘치지 않고 누르기 충분히 크다', async ({ page }) => {
  for (const [width, height] of [[1280, 800], [420, 800], [390, 844], [320, 640]]) {
    const ui = await open(page, { width, height });
    await ui.skip.click();
    const check = async () => {
      await expect(page.locator('.pk-intro button:visible').first()).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), `${width}`).toBeLessThanOrEqual(0);
      // Found and measured in one step: the window may be redrawn between two calls to the page.
      const boxes = await page.evaluate(() => [...document.querySelectorAll('.pk-intro button, .pk-intro input')]
        .filter((n) => n.checkVisibility({ visibilityProperty: true })).map((n) => n.getBoundingClientRect().toJSON()));
      expect(boxes.length).toBeGreaterThan(0);
      for (const box of boxes) {
        expect(box.height, `${width}`).toBeGreaterThanOrEqual(40);
        expect(box.left, `${width}`).toBeGreaterThanOrEqual(0);
        expect(box.right, `${width}`).toBeLessThanOrEqual(width);
      }
    };
    await check();
    await ui.shot('q1');
    await ui.button('남자아이').click();
    await check();
    await ui.shot('q2');
    await ui.button('결정').click();
    await check();
    await ui.button('네, 맞아요!').click();
    await expect(page.getByLabel('소꿉친구의 이름')).toBeVisible();
    await check();
    await ui.shot('q3');
  }
  // A real reload in the middle of the questions: the answers are kept and the same question waits.
  const ui = await open(page, { keep: true });
  await expect(page.getByLabel('소꿉친구의 이름')).toHaveValue('용식');
  expect(await ui.region()).toMatchObject({ playerGender: 'male', playerName: '광휘' });
});
