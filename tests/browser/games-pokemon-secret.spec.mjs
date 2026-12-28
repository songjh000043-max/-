// 사이클링로드 아래에 숨은 미혹의동굴(206번도로의 그림에서 직접 찾는다)과, 난천을 두 번 이긴 뒤에 열리는 전설 소문.
import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import * as story from '../../public/v2/games/pokemon/engine/story.mjs';
import { mustCount, recordTrainerWin } from '../../public/v2/games/pokemon/engine/trainers.mjs';
import { createEmptyRegionState, normalizeRegionState, STORY_REV } from '../../public/v2/games/pokemon/engine/state.mjs';
import { createMon } from '../../public/v2/games/pokemon/engine/pokemon.mjs';
import { itemSources } from '../../public/v2/games/pokemon/engine/item_sources.mjs';
import { journeyGuide } from '../../public/v2/games/pokemon/engine/guide.mjs';

const data = (name) => JSON.parse(readFileSync(new URL(`../../public/v2/games/pokemon/data/${name}.json`, import.meta.url), 'utf8'));
const db = { items: data('items'), moves: data('moves'), pokedex: data('pokedex'), rules: data('rules'), abilities: data('abilities'), story: data('sinnoh_story'), world: data('sinnoh_world') };
const w = db.world;
const [ROAD, GROUND, CAVE] = ['ch05_route_206_207', 'rt_route_206', 'ch05_wayward_cave']; // 207번도로(이야기), 다리 아래 206번도로, 동굴
const stage = (id) => story.getStage(db, id);
const chain = [];
for (let s = db.story.stages[0]; s; s = stage(s.nextStageId)) chain.push(s.id);
const before = (id) => chain.slice(0, chain.indexOf(id === GROUND ? ROAD : id)); // Route 206 is passed just before 207
const HUB = { dialogueIdx: 100, afterDialogueIdx: 100, trainerIdx: 100, bossDone: true, rivalDone: true, wildSteps: 100, rewardClaimed: true };
const save = (stageId, over = {}) => normalizeRegionState({
  ...createEmptyRegionState('sinnoh'), started: true, starterSlug: 'turtwig', starterKey: '387', playerName: '빛나', party: [createMon(db, '389', 100)],
  bag: { bicycle: 1 }, hms: ['cut', 'rock-smash'], stageId, completedStages: before(stageId), stageProgress: { dialogueIdx: 100 }, ...over,
});
const gate = (rs, to) => story.getStageGates(db, w, rs).find((g) => g.to === to);
const guide = (rs) => journeyGuide(db, rs, story.getStageProgressSummary(db, rs));
const LOCK = '트레이너를 모두 이기면 열려요';
/** Everybody on the road beaten (it opens the way to places never seen, found or not). */
const beaten = (rs) => {
  mustCount(db, rs, stage(GROUND)).rest.forEach(({ trainer }) => recordTrainerWin(rs, trainer));
  rs.stageProgress.trainerIdx = stage(GROUND).trainers.length;
  return rs;
};

test('미혹의동굴: 찾기 전에는 갈 곳·가이드·도감 어디에도 이름이 없고, 찾으면 계속 갈 수 있다', () => {
  expect(chain).not.toContain(CAVE);
  const rs = save(GROUND);
  expect(gate(rs, CAVE)).toBeUndefined();
  expect(story.travelThroughGate(db, w, rs, CAVE)).toMatchObject({ ok: false });
  expect(guide(rs)).not.toMatch(/동굴/);
  const told = (r) => story.veilHidden(db, r, itemSources(db, 'tm-earthquake')).join(' ');
  expect(told(rs)).toContain('206번도로에 숨은 동굴 1층에 떨어져 있어요');
  expect(told(rs)).not.toContain('미혹의동굴');
  expect(story.hiddenPlaceFrom(db, w, GROUND).id).toBe(CAVE);
  expect(story.hiddenPlaceFrom(db, w, 'ch05_cycling_road')).toBeNull();

  expect(story.findPlace(rs, CAVE)).toBe(true);
  expect(story.findPlace(rs, CAVE)).toBe(false);
  expect(told(rs)).toContain('미혹의동굴');
  expect(gate(normalizeRegionState(rs), CAVE)).toMatchObject({ unlocked: false, lockReasonKo: LOCK, labelKo: '미혹의동굴' });
  beaten(rs);
  expect(gate(normalizeRegionState(rs), CAVE)).toMatchObject({ unlocked: true, labelKo: '미혹의동굴' });
  expect(story.travelThroughGate(db, w, rs, CAVE).ok).toBe(true);
  expect(guide(rs)).toContain('길 잃은 아이');
  // Walking out again without finishing is fine, and so is coming back.
  expect(gate(rs, GROUND).unlocked).toBe(true);
  expect(story.travelThroughGate(db, w, rs, GROUND).ok).toBe(true);
  expect(gate(rs, CAVE).unlocked).toBe(true);
});

test('예전 저장: 숨기기 전에 가 본 사람도 다시 찾고, 동굴 안에 서 있던 사람만 길을 안다', () => {
  const old = (stageId, over) => save(stageId, { storyRev: 10, ...over });
  const inside = old(ROAD, { stageId: CAVE, stageProgress: { dialogueIdx: 100, trainerIdx: 1 } });
  expect(inside.storyRev).toBe(STORY_REV);
  expect(story.getStageProgressSummary(db, inside).phase).toBe('wild');
  expect(guide(inside)).toContain('미루');
  expect(story.travelThroughGate(db, w, inside, GROUND).ok).toBe(true);
  expect(gate(inside, CAVE)?.unlocked).toBe(true);
  // Cleared or left half-way while it was part of the story: hidden all the same, and whatever was done there stays done.
  for (const rev of [10, 11]) {
    const down = (rs) => { expect(story.travelThroughGate(db, w, rs, GROUND).ok).toBe(true); return rs; };
    const done = down(old(ROAD, { storyRev: rev, completedStages: [...before(ROAD), CAVE] }));
    expect(gate(done, CAVE), `rev ${rev}`).toBeUndefined();
    expect(story.veilHidden(db, done, itemSources(db, 'tm-earthquake')).join(' ')).not.toContain('미혹의동굴');
    expect(story.findPlace(done, CAVE)).toBe(true);
    expect(gate(done, CAVE)).toMatchObject({ unlocked: true, cleared: true });
    const half = down(old(ROAD, { storyRev: rev, stageProgressMemo: { [CAVE]: { dialogueIdx: 100, trainerIdx: 1 } } }));
    expect(gate(half, CAVE), `rev ${rev}`).toBeUndefined();
  }
  const found = old(ROAD, { storyRev: 11, foundPlaces: [CAVE] });
  expect(story.travelThroughGate(db, w, found, GROUND).ok).toBe(true);
  expect(gate(found, CAVE)).toMatchObject({ labelKo: '미혹의동굴', lockReasonKo: LOCK });
  expect(gate(beaten(found), CAVE).unlocked).toBe(true);
  // On the road above, not yet below: the next stop is simply Route 206.
  const above = old('ch05_cycling_road', { stageProgress: { dialogueIdx: 100, trainerIdx: 8 }, completedStages: [...before('ch05_cycling_road'), 'ch05_cycling_road'] });
  expect(gate(above, GROUND)).toMatchObject({ unlocked: true, isStoryNext: true });
});

test('난천을 처음 이기면 지방 클리어, 전설 소문은 다시 이긴 뒤에 열린다', () => {
  const champion = { championCleared: true, bag: { 'oaks-letter': 1, 'azure-flute': 1, 'member-card': 1 }, pokedexSeen: ['480', '481', '482', '483', '484', '487'], stageProgress: HUB };
  const upTo = (id) => chain.slice(0, chain.indexOf(id) + 1);
  const rs = save('pg_rowan_lab', { ...champion, completedStages: [...upTo('pg_rowan_lab'), 'pg_fight_area'] });
  const open = (r) => story.getLegendLeads(db, w, r).filter((l) => l.state === 'open').map((l) => l.stageId);
  // What the story itself brings goes on: Stark Mountain with Heatran, and the way to the rematch.
  expect(open(rs).sort()).toEqual(['pg_cynthia_rematch', 'pg_stark_mountain']);
  const waiting = story.getLegendLeads(db, w, rs).filter((l) => l.state === 'locked');
  expect(waiting.length).toBeGreaterThan(10);
  for (const lead of waiting.filter((l) => l.stageId !== 'pg_galactic_saturn')) expect(lead, lead.stageId).toMatchObject({ quiet: true, lockReasonKo: '난천과 다시 겨뤄 이기면 열려요' });
  expect(story.travelToLead(db, w, structuredClone(rs), 'pg_uxie')).toMatchObject({ ok: false, reason: '난천과 다시 겨뤄 이기면 열려요' });
  for (const lead of w.leads.filter((l) => l.kind === 'legend' && l.from)) expect(gate(save(lead.from, { ...champion, completedStages: rs.completedStages }), lead.stageId), lead.stageId).toBeUndefined();

  const again = { ...rs, completedStages: [...rs.completedStages, 'pg_cynthia_rematch'] };
  for (const id of ['pg_uxie', 'pg_mesprit', 'pg_azelf', 'pg_snowpoint_temple', 'pg_shaymin', 'pg_giratina']) expect(open(again), id).toContain(id);
  // A legend already visited in an older save is not taken away.
  const been = { ...rs, stageProgressMemo: { ...rs.stageProgressMemo, pg_uxie: { dialogueIdx: 1 } } };
  expect(open(been)).toContain('pg_uxie');
});

const boot = async (page, rs) => {
  await page.goto(`http://127.0.0.1:${process.env.PK_PORT || '4173'}/v2/games/pokemon/data/regions.json`);
  await page.addStyleTag({ url: '/v2/style.css' });
  await page.evaluate(async (over) => {
    window.__pkFastAnim = true;
    document.body.innerHTML = '<div class="game-host"></div><div id="toast" hidden></div>';
    const { mount } = await import('/v2/games/pokemon/main.mjs');
    await mount(document.querySelector('.game-host'), { isAdmin: false, toast() {}, points: { balance: () => 0, spend: () => false, onChange: () => () => {} } });
    const s = window.__pkDebug.getState();
    s.currentRegion = 'sinnoh';
    s.regions.sinnoh = over;
    await window.__pkDebug.setState(s);
  }, rs);
};

for (const [name, viewport] of [['pc', { width: 1200, height: 900 }], ['phone', { width: 360, height: 740 }]]) {
  test(`화면(${name}): 다리 그늘을 살펴보면 동굴이 나타나고, 그림의 입구로 걸어 들어간다`, async ({ page }) => {
    await page.setViewportSize(viewport);
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    const rs = save(GROUND);
    await boot(page, rs);
    const line = page.locator('.pk-dialogue-text');
    const region = () => page.evaluate(() => window.__pkDebug.getState().regions.sinnoh);
    const cave = page.locator(`[data-pk-gate="${CAVE}"]`);
    const picture = page.locator('.pk-bridge');
    const at = async (x, y) => {
      const box = await picture.boundingBox();
      await picture.click({ position: { x: box.width * x, y: box.height * y } });
    };
    await expect(picture).toBeVisible();
    await expect(cave).toHaveCount(0);
    await expect(page.locator('.pk-wrap, .game-host').first()).not.toContainText('미혹의동굴');
    // The rest of the picture answers too, and gives nothing away.
    await at(0.2, 0.95);
    await expect(line).toContainText('풀숲이 바스락거린다');
    await at(0.35, 0.55);
    await expect(line).toContainText('기둥');
    await at(0.5, 0.3);
    await expect(line).toContainText('자전거');
    expect((await region()).foundPlaces).toEqual([]);

    const shade = page.getByRole('button', { name: '다리 그늘 살펴보기' });
    const [s, p] = [await shade.boundingBox(), await picture.boundingBox()];
    expect(s.x >= p.x && s.x + s.width <= p.x + p.width && s.width >= 44 && s.height >= 44).toBe(true);
    await shade.click();
    await expect(line).toContainText('「미혹의동굴」을 찾았다!');
    expect((await region()).foundPlaces).toEqual([CAVE]);
    // The trainers of the road come first; the picture says so, too.
    await expect(cave).toBeDisabled();
    await page.getByRole('button', { name: '미혹의동굴로 들어가기' }).click();
    await expect(page.locator('body')).toContainText(LOCK);
    expect((await region()).stageId).toBe(GROUND);
    await page.evaluate(async (over) => {
      const s = window.__pkDebug.getState();
      Object.assign(s.regions.sinnoh, over);
      await window.__pkDebug.setState(s);
    }, { completedStages: [...rs.completedStages, GROUND], stageProgress: { dialogueIdx: 100, trainerIdx: 100, afterDialogueIdx: 100, rewardClaimed: true } });
    await expect(cave).toBeEnabled();
    // It comes to light again each time the player goes in: by the picture and by the button of the way.
    const seen = () => page.evaluate(() => { const n = window.looks; window.looks = 0; return n; });
    await page.evaluate(() => {
      window.looks = 0;
      window.__pkFastAnim = false;
      new MutationObserver((list) => { for (const m of list) if (m.target.matches?.('.pk-bridge.is-looking') && !(m.oldValue || '').includes('is-looking')) window.looks += 1; })
        .observe(document.body, { subtree: true, attributes: true, attributeFilter: ['class'], attributeOldValue: true });
    });
    for (const way of [page.getByRole('button', { name: '미혹의동굴로 들어가기' }), cave]) {
      await way.click();
      await expect(line).toContainText('다리 그늘 안쪽을 들여다보니');
      await expect(picture).toBeVisible();
      await expect(picture).toBeHidden({ timeout: 6000 });
      expect((await region()).stageId).toBe(CAVE);
      expect(await seen()).toBe(1);
      await page.evaluate(async (road) => {
        const s = window.__pkDebug.getState();
        Object.assign(s.regions.sinnoh, { stageId: road, stageProgress: { dialogueIdx: 100, trainerIdx: 100, afterDialogueIdx: 100, rewardClaimed: true } });
        await window.__pkDebug.setState(s);
      }, GROUND);
      await expect(cave).toBeEnabled();
    }
    expect(errors).toEqual([]);
  });
}
