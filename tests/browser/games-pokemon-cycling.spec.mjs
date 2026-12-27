/** 사이클링로드: 영원시티와 206번도로 사이의 길. 여덟 명과 이어지는 승부, 갈림길, 저장 옮기기(rev 10), 다시 만나는 사이클리스트. */
import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import * as story from '../../public/v2/games/pokemon/engine/story.mjs';
import * as T from '../../public/v2/games/pokemon/engine/trainers.mjs';
import { createBattle } from '../../public/v2/games/pokemon/engine/battle.mjs';
import { countFinds } from '../../public/v2/games/pokemon/engine/finds.mjs';
import { journeyGuide } from '../../public/v2/games/pokemon/engine/guide.mjs';
import { createMon } from '../../public/v2/games/pokemon/engine/pokemon.mjs';
import { runSpeedMode } from '../../public/v2/games/pokemon/engine/speed.mjs';
import { createEmptyRegionState, normalizeRegionState, STORY_REV } from '../../public/v2/games/pokemon/engine/state.mjs';

const ROOT = new URL('../../public/v2/games/pokemon/', import.meta.url);
const json = (name) => JSON.parse(readFileSync(new URL(`data/${name}.json`, ROOT)));
const db = {
  pokedex: json('pokedex'), moves: json('moves'), abilities: json('abilities'), items: json('items'), rules: json('rules'),
  story: json('sinnoh_story'), world: json('sinnoh_world'), rematches: json('sinnoh_rematches'),
};
Object.setPrototypeOf(db.pokedex.species, db.pokedex.trainerSpecies);
const w = db.world;
const [EAST, ROAD, UNDER, GROUND, CAVE, CITY] = ['ch04_galactic_eterna', 'ch05_cycling_road', 'rt_route_206', 'ch05_route_206_207', 'ch05_wayward_cave', 'ch04_eterna_gym']; // UNDER: 다리 아래 206번도로, GROUND: 207번도로
const stage = (id) => story.getStage(db, id);
const chain = [];
for (let s = db.story.stages[0]; s; s = stage(s.nextStageId)) chain.push(s.id);
const before = (id) => chain.slice(0, chain.indexOf(id));
const RIDERS = ['cyclist_axel', 'cyclist_megan', 'cyclist_james', 'cyclist_nicole', 'cyclist_john', 'cyclist_ryan', 'cyclist_rachel', 'cyclist_kayla'];
const raw = (stageId, over = {}) => ({
  ...createEmptyRegionState('sinnoh'), started: true, starterSlug: 'turtwig', starterKey: '387', playerName: '빛나', party: [createMon(db, '389', 100)],
  bag: { bicycle: 1 }, hms: ['cut', 'rock-smash'], stageId, completedStages: before(stageId), ...over,
});
const DONE = { dialogueIdx: 100, afterDialogueIdx: 100, trainerIdx: 100, bossDone: true, rivalDone: true, wildSteps: 100, rewardClaimed: true };
const save = (stageId, over) => normalizeRegionState(raw(stageId, over));
const now = (rs) => story.getStageProgressSummary(db, rs);
const gate = (rs, to) => story.getStageGates(db, w, rs).find((g) => g.to === to);
const go = (rs, to) => story.travelThroughGate(db, w, rs, to);
/** Reads up to the next battle. */
function read(rs) {
  for (let i = 0; i < 60 && now(rs).lines?.length; i += 1) story.advanceStage(db, rs, null, { world: w });
}
/** Wins the battle that is up; returns what `advanceStage` says. */
function win(rs) {
  read(rs);
  const { phase, trainerIdx } = now(rs);
  rs.stageProgress.lastBattle = { kind: phase, outcome: 'win', stageId: rs.stageId, trainerIdx };
  return story.advanceStage(db, rs, null, { world: w });
}
/** Whoever stands under the Cycling Road is beaten. */
const beatUnder = (rs) => T.mustExtras(stage(UNDER)).forEach((t) => T.recordTrainerWin(rs, t));
const names = (rs) => T.waitingTrainers(db, rs, { stage: stage(rs.stageId) }).map(({ trainer }) => trainer.id);

test('사이클링로드: 여덟 명을 차례로 이겨야 아래로 내려가고, 야생 포켓몬은 없다', () => {
  const road = stage(ROAD);
  expect(road.trainers.map((t) => t.id)).toEqual(RIDERS);
  expect(road.locationKo).toBe('사이클링로드');
  expect([road.wildEncounters?.length || 0, road.targetWins || 0, Boolean(road.boss)]).toEqual([0, 0, false]);
  expect(story.isRoadStage(road)).toBe(false);
  expect(chain.slice(chain.indexOf(EAST), chain.indexOf(EAST) + 3)).toEqual([EAST, ROAD, GROUND]);

  // Shut until the Galactic building is done, as the bicycle comes from there.
  const early = save(CITY, { completedStages: [...before(CITY), CITY], stageProgress: DONE });
  expect(gate(early, ROAD).unlocked).toBe(false);
  expect(gate(early, ROAD).lockReasonKo).toMatch(/하면 열려요$|면 열려요$/);

  const rs = save(CITY, { completedStages: before(ROAD), stageProgress: DONE });
  expect(gate(rs, ROAD)).toMatchObject({ unlocked: true, isStoryNext: true, labelKo: '사이클링로드' });
  expect(gate(rs, UNDER)).toBeUndefined();
  expect(gate(rs, CAVE)).toBeUndefined();
  expect(go(rs, ROAD).ok).toBe(true);
  const found = [];
  for (const [i, id] of RIDERS.entries()) {
    read(rs);
    expect(now(rs)).toMatchObject({ phase: 'trainer', trainerIdx: i });
    expect(gate(rs, UNDER), id).toMatchObject({ unlocked: false, lockReasonKo: '트레이너를 모두 이기면 열려요' });
    expect(go(rs, UNDER).ok, id).toBe(false);
    expect(gate(rs, CITY)?.unlocked, id).not.toBe(false);
    found.push(...(win(rs).roadItems || []).map((x) => [id, x.slug]));
    expect(rs.trainerWins[id], id).toBe(0);
  }
  read(rs);
  expect(found).toEqual([['cyclist_john', 'burn-heal']]);
  expect(rs.completedStages).toContain(ROAD);
  expect(countFinds(w, rs, ROAD, db)).toMatchObject({ fieldDone: 1, fieldTotal: 1, hiddenTotal: 0 });
  expect(gate(rs, UNDER)).toMatchObject({ unlocked: true, labelKo: '206번도로', isStoryNext: true });
  expect(names(rs)).toEqual([]);
  expect(go(rs, UNDER).ok).toBe(true);
  expect(gate(rs, ROAD)).toMatchObject({ unlocked: true, labelKo: '사이클링로드' });
  expect(gate(rs, CITY)).toBeUndefined();
  expect(gate(rs, CAVE)).toBeUndefined(); // hidden: games-pokemon-secret.spec.mjs
  expect(gate(rs, GROUND)).toMatchObject({ unlocked: false, labelKo: '207번도로', lockReasonKo: '트레이너를 모두 이기면 열려요' });
  beatUnder(rs);
  expect(gate(rs, GROUND)).toMatchObject({ unlocked: true, labelKo: '207번도로', isStoryNext: true });
  expect(go(rs, GROUND).ok).toBe(true);
  expect(gate(rs, UNDER)).toMatchObject({ unlocked: true, labelKo: '206번도로' });
  for (const to of ['rt_mt_coronet_1f', 'ch02_oreburgh_gym']) expect(gate(rs, to), to).toBeTruthy();
  // Back up and down again: nothing is asked twice.
  for (const id of [UNDER, ROAD, UNDER, GROUND]) expect(go(rs, id).ok, id).toBe(true);
  // From the other side of the mountain and from Oreburgh nobody comes round the road.
  for (const [id, gates] of Object.entries(w.gates)) {
    if (gates.some((g) => g.to === UNDER)) expect([ROAD, CAVE, GROUND], id).toContain(id);
    if (gates.some((g) => g.to === GROUND)) expect([UNDER, 'rt_mt_coronet_1f', 'ch02_oreburgh_gym', 'ch02_oreburgh_city'], id).toContain(id);
  }
});

test('가이드: 사이클링로드를 다 이겨야 할 일로 알려 준다', () => {
  const guide = (rs) => journeyGuide(db, rs, now(rs));
  const city = save(CITY, { completedStages: before(ROAD), stageProgress: DONE });
  expect(guide(city)).toContain('사이클링로드');
  const rs = save(ROAD, { stageProgress: { dialogueIdx: 100, trainerIdx: 3 } });
  expect(guide(rs)).toContain('3/8');
  expect(guide(rs)).not.toContain('야생');
});

test('스피드 모드: 여덟 명을 이어 싸우고 길이 끝난다', async () => {
  const rs = save(ROAD);
  for (let i = 0; i < 40 && !rs.completedStages.includes(ROAD); i += 1) {
    await runSpeedMode(db, rs, { points: { balance: () => 999, spend: () => true } }, { budget: 60, world: w });
  }
  expect(rs.completedStages).toContain(ROAD);
  expect(Object.keys(rs.trainerWins)).toEqual(expect.arrayContaining(RIDERS)); // and it goes on to the next place
});

/* ---------------- saves from before (rev 9) ---------------- */

const OLD = ['cyclist_john', 'cyclist_axel', 'cyclist_ryan', 'hiker_kevin', 'hiker_justin', 'picnicker_lauren'];
/** The rest of 207 has to be beaten too before its story ends. */
const REST = T.mustExtras(stage(GROUND)).map((t) => t.id);
/** A rev 9 save on the old 206·207번도로 with `idx` trainers beaten. */
const old = (idx, over = {}, live = true) => {
  const prog = { dialogueIdx: 100, trainerIdx: idx, wildSteps: 1, wildNeed: 2 };
  return normalizeRegionState({ ...raw(live ? GROUND : CITY), storyRev: 9, completedStages: [...before(ROAD), CAVE], metTrainers: { [GROUND]: OLD.slice(0, idx).map((_, i) => i) },
    ...(live ? { stageProgress: prog } : { stageProgress: DONE, stageProgressMemo: { [GROUND]: prog } }), ...over });
};
/** Plays the story on from here to the end of 207; returns every trainer beaten on the way and the money paid. */
function playOn(rs) {
  const beaten = [];
  for (let i = 0; i < 300 && !rs.completedStages.includes(GROUND); i += 1) {
    if (rs.completedStages.includes(rs.stageId)) {
      if (rs.stageId === GROUND) break;
      expect(go(rs, rs.stageId === CITY ? ROAD : UNDER), rs.stageId).toMatchObject({ ok: true });
      continue;
    }
    if (rs.stageId === UNDER) { // a road in between, with a trainer of its own
      beatUnder(rs);
      expect(go(rs, GROUND), rs.stageId).toMatchObject({ ok: true });
      continue;
    }
    read(rs);
    if (rs.completedStages.includes(rs.stageId)) continue;
    const { phase, trainer } = now(rs);
    if (phase === 'trainer') beaten.push(trainer.id);
    win(rs);
  }
  return beaten;
}

for (const live of [true, false]) {
  test(`옛 저장 (${live ? '그 길에 선 채' : '다른 곳에 있으면서 가다 만'}): 이긴 만큼 이어지고, 아무도 두 번 싸우지 않는다`, () => {
    for (let idx = 0; idx <= 6; idx += 1) {
      const name = `트레이너 ${idx}명`;
      const rs = old(idx, {}, live);
      expect(rs.storyRev, name).toBe(STORY_REV);
      expect(normalizeRegionState(structuredClone(rs)), name).toEqual(rs);
      expect(rs.completedStages.includes(ROAD), name).toBe(idx >= 3);
      if (live) expect(rs.stageId, name).toBe(idx >= 3 ? GROUND : ROAD);
      else {
        expect(rs.stageId, name).toBe(CITY);
        expect(Object.keys(rs.stageProgressMemo), name).toContain(idx >= 3 ? GROUND : ROAD);
      }
      const had = OLD.slice(0, idx);
      for (const id of had.filter((x) => x.startsWith('cyclist'))) expect(rs.trainerWins[id], `${name} ${id}`).toBe(0);
      const beaten = playOn(rs);
      expect(rs.completedStages, name).toEqual(expect.arrayContaining([ROAD, GROUND]));
      expect(beaten.filter((id) => had.includes(id)), name).toEqual([]);
      expect(new Set(beaten).size, name).toBe(beaten.length);
      expect([...had, ...beaten].sort(), name).toEqual([...(idx >= 3 ? [] : RIDERS.filter((id) => !OLD.includes(id))), ...OLD, ...REST].sort());
      expect(rs.bag, name).toMatchObject({ 'vs-seeker': 1, 'dowsing-machine': 1 });
      expect(gate(rs, 'rt_mt_coronet_1f').unlocked, name).toBe(true);
    }
  });
}

test('옛 저장: 그 길 전이면 그대로, 지났으면 끝난 길이 되고 다우징머신이 하나 들어온다', () => {
  const early = normalizeRegionState({ ...raw(CITY), storyRev: 9 });
  expect(early.completedStages).not.toContain(ROAD);
  expect(RIDERS.filter((id) => id in early.trainerWins)).toEqual([]);
  const next = normalizeRegionState({ ...raw(CITY), storyRev: 9, completedStages: before(ROAD), stageProgress: DONE });
  expect(next.completedStages).not.toContain(ROAD);
  expect(gate(next, ROAD)).toMatchObject({ unlocked: true, isStoryNext: true });

  const past = normalizeRegionState({ ...raw('ch05_hearthome_intro'), storyRev: 9, completedStages: before('ch05_hearthome_intro').filter((id) => id !== ROAD), bag: { 'vs-seeker': 1 }, collectedItems: ['route_206_f3'],
    trainerWins: { cyclist_megan: 1 }, metTrainers: { [GROUND]: [0, 1, 2, 3, 4, 5] } });
  expect(past.completedStages).toContain(ROAD);
  expect(past.bag).toMatchObject({ 'vs-seeker': 1, 'dowsing-machine': 1 });
  expect(Object.fromEntries(RIDERS.filter((id) => id in past.trainerWins).map((id) => [id, past.trainerWins[id]]))).toEqual({ cyclist_megan: 1, cyclist_john: 0, cyclist_axel: 0, cyclist_ryan: 0 });
  expect(past.metTrainers).toMatchObject({ [GROUND]: [0, 1, 2], [ROAD]: [0, 1, 4, 5] });
  expect(countFinds(w, past, ROAD, db)).toMatchObject({ fieldDone: 1 });
  // The four never met still stand on the road, by choice; the beaten ones answer the Vs. Seeker.
  past.stageId = ROAD;
  past.stageProgress = { ...past.stageProgress, dialogueIdx: 100, trainerIdx: 100, afterDialogueIdx: 100 };
  expect(names(past)).toEqual(['cyclist_james', 'cyclist_nicole', 'cyclist_rachel', 'cyclist_kayla']);
  expect(story.getMetTrainers(db, past, ROAD).filter((t) => t.defeated)).toHaveLength(4);
  const opts = T.meetOptions(db, past, stage(ROAD).trainers[2], stage(ROAD));
  const battle = createBattle(db, { ...opts, regionState: past });
  battle.meet = opts.meet;
  expect(story.settleBattleWin(db, past, battle, { world: w })).toMatchObject({ ok: true, rematch: true });
  expect(past.trainerWins.cyclist_james).toBe(0);
  expect(names(past)).toHaveLength(3);

  // In the cave, the road never walked: it counts as ridden down, so that nobody stands behind a shut way.
  const cave = normalizeRegionState({ ...raw(CAVE), storyRev: 9, completedStages: before(ROAD), stageProgress: { dialogueIdx: 100, trainerIdx: 1 } });
  expect(cave).toMatchObject({ stageId: CAVE, stageProgress: { trainerIdx: 1 } });
  expect(cave.completedStages).toContain(ROAD);
  expect(gate(cave, UNDER)).toBeTruthy();
});

test('옛 저장: 하던 배틀은 같은 상대와 이어지고, 이기면 그 사람만 이긴 것이 된다', () => {
  const during = (idx, over = {}) => {
    const rs = raw(GROUND);
    const id = OLD[idx];
    const trainer = [...stage(ROAD).trainers, ...stage(GROUND).trainers, ...stage(GROUND).extraTrainers].find((t) => t.id === (over.id || id));
    const battle = createBattle(db, { kind: 'trainer', regionState: rs, enemyTrainer: trainer, trainerIdx: idx, stageId: GROUND });
    Object.assign(battle, { stageId: GROUND, trainerIdx: idx }, over.battle);
    return old(idx, { activeBattle: battle, stageProgress: { dialogueIdx: 100, trainerIdx: idx, wildSteps: 2, wildNeed: 2 }, metTrainers: { [GROUND]: OLD.slice(0, idx + 1).map((_, i) => i) } });
  };
  const finish = (rs) => {
    const battle = rs.activeBattle;
    rs.activeBattle = null;
    if (!battle.meet) rs.stageProgress.lastBattle = { kind: battle.kind, outcome: 'win', stageId: battle.stageId, trainerIdx: battle.trainerIdx ?? null };
    return story.settleBattleWin(db, rs, battle, { world: w });
  };
  for (let idx = 0; idx < 6; idx += 1) {
    const rs = during(idx);
    const name = OLD[idx];
    expect(rs.activeBattle?.enemyTrainer?.id ?? rs.activeBattle?.meet?.id ?? name, name).toBe(name);
    expect(rs.stageId, name).toBe(idx >= 3 ? GROUND : ROAD);
    expect(rs.activeBattle.stageId, name).toBe(rs.stageId);
    const was = rs.stageProgress.trainerIdx;
    finish(rs);
    if (idx >= 3) expect(rs.stageProgress.trainerIdx, name).toBe(was + 1);
    else expect(rs.trainerWins[name], name).toBe(0);
    const rest = playOn(rs);
    expect(rest, name).not.toContain(name);
    expect(rs.completedStages, name).toEqual(expect.arrayContaining([ROAD, GROUND]));
  }
  // A cyclist met by choice, and a wild Pokémon of the grass below.
  const megan = during(1, { id: 'cyclist_megan', battle: { trainerIdx: null, rematch: true, meet: { id: 'cyclist_megan', tier: 0, first: true } } });
  finish(megan);
  expect(megan.trainerWins).toMatchObject({ cyclist_john: 0, cyclist_megan: 0 });
  expect(playOn(megan)).not.toContain('cyclist_megan');
  const wild = old(1, { activeBattle: { ...createBattle(db, { kind: 'wild', regionState: raw(GROUND), wildMon: createMon(db, '74', 18), stageId: GROUND }), stageId: GROUND } });
  expect(wild.activeBattle).toMatchObject({ kind: 'wild', stageId: ROAD });
  finish(wild);
  expect(playOn(wild)).toHaveLength(10 + REST.length);
});

/* ---------------- on screen ---------------- */

async function mountGame(page, rs) {
  await page.goto(`http://127.0.0.1:${process.env.PK_PORT || '4173'}/v2/games/pokemon/data/regions.json`);
  await page.addStyleTag({ url: '/v2/style.css' });
  await page.evaluate(async (regionState) => {
    window.__pkFastAnim = true;
    document.body.innerHTML = '<div class="game-host"></div><div id="toast" hidden></div>';
    const { mount } = await import('/v2/games/pokemon/main.mjs');
    await mount(document.querySelector('.game-host'), { store: { key: 'dc-game:pokemon:cycling', set() {} }, points: { balance: () => 900, spend: () => true } });
    const { createEmptySave } = await import('/v2/games/pokemon/engine/state.mjs');
    const s = createEmptySave();
    s.currentRegion = 'sinnoh';
    Object.assign(s.regions.sinnoh, regionState);
    await window.__pkDebug.setState(s);
  }, rs);
}

for (const [width, height] of [[1280, 800], [390, 844], [320, 640]]) {
  test(`화면: 달리는 중에는 아래가 잠겨 있고, 다 이기면 206번도로로 내려간다 (${width})`, async ({ page }) => {
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    await page.setViewportSize({ width, height });
    const shot = (name) => (process.env.PK_SHOTS_DIR ? page.screenshot({ path: `${process.env.PK_SHOTS_DIR}/cycling-${name}-${width}.png` }) : null);
    const fits = async () => expect(await page.evaluate(() => [document.documentElement.scrollWidth - innerWidth, document.documentElement.scrollHeight - innerHeight])).toEqual([0, 0]);
    await mountGame(page, save(ROAD, { stageProgress: { dialogueIdx: 100, trainerIdx: 2 }, trainerWins: { cyclist_axel: 0, cyclist_megan: 0 }, metTrainers: { [ROAD]: [0, 1] } }));
    const host = page.locator('.game-host');
    await expect(host).toContainText('2/8');
    await expect(host).toContainText('사이클링로드');
    await expect(page.locator('[data-pk-action="wild"]')).toHaveText(/^모험하기\s*트레이너 6명 남음$/);
    await expect(page.locator('[data-pk-action="repel"]')).toHaveCount(0);
    await expect(page.locator(`[data-pk-gate="${UNDER}"]`)).toBeDisabled(); // seen, but closed until all eight are beaten
    await expect(page.locator(`[data-pk-gate="${UNDER}"]`)).toHaveAccessibleName(/트레이너를 모두 이기/);
    await page.locator('[data-pk-facility="finds"]').click();
    await page.locator('[data-pk-finds="look"]').click();
    await expect(page.locator('[data-pk-found]')).toContainText('화상치료제');
    await page.keyboard.press('Escape');
    await expect(host).not.toContainText('야생');
    await fits();
    await shot('ride');
    await mountGame(page, save(ROAD, { completedStages: [...before(ROAD), ROAD], stageProgress: DONE, trainerWins: Object.fromEntries(RIDERS.map((id) => [id, 0])), metTrainers: { [ROAD]: RIDERS.map((_, i) => i) } }));
    const down = page.getByRole('button', { name: '206번도로로 이동' });
    await expect(down).toBeEnabled();
    await fits();
    await shot('done');
    await down.click();
    await expect(host).toContainText('다리 아래로 내려왔다');
    await shot('below');
    expect(errors).toEqual([]);
  });
}
