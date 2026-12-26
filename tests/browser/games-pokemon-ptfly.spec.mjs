/** 공중날기: 컷인 → 이륙 → 암전 → 착지, 동작 줄이기·스피드 모드의 짧은 전환, 배틀 기술의 상승과 급강하. */
import { test, expect } from '@playwright/test';

async function open(page, { speed = false, gender = 'male', size = { width: 1280, height: 800 }, moves } = {}) {
  await page.setViewportSize(size);
  await page.goto(`http://127.0.0.1:${process.env.PK_PORT || '4173'}/v2/games/pokemon/data/regions.json`);
  await page.addStyleTag({ url: '/v2/style.css' });
  await page.evaluate(async ({ speed, gender, moves }) => {
    window.__pkFastAnim = true;
    document.body.innerHTML = '<div class="game-host"></div><div id="toast" hidden></div>';
    const { mount } = await import('/v2/games/pokemon/main.mjs');
    await mount(document.querySelector('.game-host'), {
      store: { key: 'dc-game:pokemon:fly-test', set() {} }, points: { balance: () => 50, spend: () => true },
    });
    const { createMon } = await import('/v2/games/pokemon/engine/pokemon.mjs');
    const debug = window.__pkDebug;
    const db = debug.getDb();
    const save = debug.getState();
    save.currentRegion = 'sinnoh';
    save.speedMode = speed;
    const ids = db.story.stages.map((s) => s.id);
    Object.assign(save.regions.sinnoh, {
      started: true, starterSlug: 'turtwig', starterKey: '387', money: 90000, badges: ['1', '2', '3'], hms: ['fly'], playerGender: gender, speedMode: speed,
      completedStages: ids.slice(0, ids.indexOf('ch02_route_203') + 1), stageId: 'ch02_route_203',
      stageProgress: { dialogueIdx: 100, trainerIdx: 100, bossDone: true, rivalDone: true, afterDialogueIdx: 100 },
      visitedFlyIds: ['TWINLEAF_TOWN', 'JUBILIFE_CITY', 'OREBURGH_CITY'],
      party: [createMon(db, '398', 90, { shiny: false, ...(moves ? { moves } : {}) }), createMon(db, '445', 60, { shiny: false })],
    });
    delete save.regions.sinnoh.currentFlyId;
    await debug.setState(save);
    // Every frame of the flight: phase, how black the cover is, which place is on the stage, where the bird's shadow is.
    window.flight = [];
    const watch = () => {
      const fly = document.querySelector('.pk-fly');
      if (fly) {
        const stage = document.querySelector('.pk-stage:not(.pk-stage-ghost)');
        window.flight.push({
          at: performance.now(), phase: fly.dataset.pkFlyPhase, mode: fly.dataset.pkFlyMode,
          black: Number(getComputedStyle(fly.querySelector('.pk-fly-cover')).opacity),
          place: stage.querySelector('.pk-town-name')?.textContent,
          ghost: document.querySelectorAll('.pk-stage-ghost').length,
          inert: document.querySelector('.pk-controls-slot').closest('[inert]') !== null,
          caption: fly.querySelector('.pk-fly-caption').textContent,
          head: fly.querySelector('.pk-fly-player').src,
          toast: document.querySelector('.game-host').textContent.includes('이동했어요!'),
        });
      }
      requestAnimationFrame(watch);
    };
    watch();
    window.__pkFastAnim = false;
  }, { speed, gender, moves });
}

const flyTo = async (page, id) => {
  await page.locator('[data-menu="map"]').first().click();
  await page.locator(`[data-pk-map-zone="${id}"] .pk-tmap-piece`).first().click();
};
const landed = async (page) => {
  await expect.poll(() => page.evaluate(() => window.flight.length)).toBeGreaterThan(2);
  await expect(page.locator('.pk-fly')).toHaveCount(0);
  return page.evaluate(() => window.flight);
};
const phases = (log) => log.map((f) => f.phase).filter((p, i, all) => p !== all[i - 1]);

test('공중날기 4단계: 컷인, 이륙, 완전 암전에서 장면 교체, 착지 뒤 도착 알림', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await open(page, { gender: 'female' });
  await flyTo(page, 'TWINLEAF_TOWN');
  await expect(page.locator('.pk-fly')).toHaveAttribute('data-pk-fly-mode', 'full');
  const log = await landed(page);
  expect(phases(log)).toEqual(['cut', 'rise', 'dark', 'land']);
  expect(log[0].caption).toBe('찌르호크의 공중날기!');
  expect(log[0].head).toContain('head_female.png');
  const long = log.at(-1).at - log[0].at;
  expect(long).toBeGreaterThan(2000);
  expect(long).toBeLessThan(3400);
  // The place changes once, under full black, with no picture of the old one above it.
  const first = log.findIndex((f) => f.place === '떡잎마을');
  expect(log.slice(0, first).every((f) => f.place === '203번도로')).toBe(true);
  expect(log.slice(first).every((f) => f.place === '떡잎마을')).toBe(true);
  expect(log[first].phase).toBe('dark');
  expect(log.filter((f) => f.phase === 'dark').every((f) => f.black > 0.99)).toBe(true);
  expect(log.every((f) => f.ghost === 0 && f.inert && !f.toast)).toBe(true);
  await expect(page.locator('.pk-alert, #toast').filter({ hasText: '떡잎마을로 이동했어요!' }).first()).toBeAttached();
  await expect(page.locator('.pk-controls-slot').locator('xpath=ancestor-or-self::*[@inert]')).toHaveCount(0);
  // The bird is gone: Mom comes out to meet the player.
  await expect(page.locator('.pk-speaker-tag')).toHaveText('엄마');
  await expect(page.locator('.pk-stage img[src*="johanna"]:visible')).toHaveCount(1);
  expect(errors).toEqual([]);
});

test('공중날기는 주인공이 서 있던 자리에서 뜨고 도착한 곳에 내린다', async ({ page }) => {
  await open(page, { size: { width: 390, height: 844 } });
  const centre = (sel) => page.locator(sel).evaluate((n) => { const b = n.getBoundingClientRect(); return [b.x + b.width / 2, b.y + b.height / 2]; });
  const from = await centre('.pk-stage .pk-town-player');
  await flyTo(page, 'OREBURGH_CITY');
  const spot = () => page.locator('.pk-fly-air').evaluate((n) => {
    const b = n.getBoundingClientRect();
    return [b.x + parseFloat(n.style.getPropertyValue('--fly-x')), b.y + parseFloat(n.style.getPropertyValue('--fly-y'))];
  });
  const at = async (phase) => {
    await expect(page.locator(`.pk-fly[data-pk-fly-phase="${phase}"]`)).toBeAttached();
    return spot();
  };
  const rise = await at('rise');
  const land = await at('land');
  await expect(page.locator('.pk-fly')).toHaveCount(0);
  const to = await centre('.pk-stage .pk-town-player');
  for (const [got, want] of [[rise, from], [land, to]]) for (const i of [0, 1]) expect(Math.abs(got[i] - want[i])).toBeLessThan(3);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
});

test('동작 줄이기에서는 짧은 암전 하나로 도착한다', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page);
  await flyTo(page, 'JUBILIFE_CITY');
  const log = await landed(page);
  expect(phases(log)).toEqual(['fade']);
  expect(log.every((f) => f.mode === 'short')).toBe(true);
  expect(log.at(-1).at - log[0].at).toBeLessThan(600);
  await expect(page.locator('.pk-stage:not(.pk-stage-ghost) .pk-town-name')).toHaveText('축복시티');
});

test('스피드 모드는 배틀만 건너뛴다: 공중날기는 평소 연출 그대로', async ({ page }) => {
  await open(page, { speed: true });
  await flyTo(page, 'JUBILIFE_CITY');
  const log = await landed(page);
  expect(phases(log)).toEqual(['cut', 'rise', 'dark', 'land']);
  expect(log.every((f) => f.mode === 'full')).toBe(true);
  expect(log.at(-1).at - log[0].at).toBeGreaterThan(2000);
  await expect(page.locator('.pk-stage:not(.pk-stage-ghost) .pk-town-name')).toHaveText('축복시티');
});

test('공중날기 도중 화면을 누르면 바로 도착하고, 취소돼도 도착지에 있다', async ({ page }) => {
  await open(page);
  await flyTo(page, 'OREBURGH_CITY');
  await page.locator('.pk-fly').click();
  await expect(page.locator('.pk-fly')).toHaveCount(0);
  await expect(page.locator('.pk-stage:not(.pk-stage-ghost) .pk-town-name')).toHaveText('무쇠시티');
  const cancelled = await page.evaluate(async () => {
    const { playFly } = await import('/v2/games/pokemon/ui/pt_fly.mjs');
    let dark = 0;
    const run = playFly(document.querySelector('.pk-stage'), { nameKo: '찌르호크', onDark: () => { dark += 1; } });
    run.cancel();
    return { played: await run.done, dark, left: document.querySelectorAll('.pk-fly').length };
  });
  expect(cancelled).toEqual({ played: false, dark: 1, left: 0 });
});

test('나는 포켓몬: 공중날기를 아는 포켓몬, 비행 타입, 찌르호크 순서이고 알과 기절한 포켓몬은 빠진다', async ({ page }) => {
  await open(page);
  const names = await page.evaluate(async () => {
    const { pickFlyMon } = await import('/v2/games/pokemon/ui/pt_fly.mjs');
    const { createMon } = await import('/v2/games/pokemon/engine/pokemon.mjs');
    const db = window.__pkDebug.getDb();
    const mk = (key, extra = {}) => Object.assign(createMon(db, key, 40, { moves: extra.moves || ['tackle'] }), extra.set);
    const garchomp = mk('445');
    return [
      [garchomp, mk('397'), mk('430', { moves: ['fly'], set: { nickname: '돈크' } })],
      [garchomp, mk('430', { moves: ['fly'], set: { hp: 0 } }), mk('397')],
      [garchomp, mk('397', { set: { isEgg: true } })],
      [],
    ].map((party) => pickFlyMon(db, { party }).nameKo);
  });
  expect(names).toEqual(['돈크', '찌르버드', '찌르호크', '찌르호크']);
});

test('배틀 기술 공중날기: 날아오르면 무대에서 사라지고 다음 턴에 내려와 공격한다', async ({ page }) => {
  await open(page, { moves: ['fly'] });
  await page.evaluate(() => {
    window.__pkFastAnim = true;
    // Only Bidoof: a wild Abra teleports away and ends the battle after the first turn.
    const { encounters } = window.__pkDebug.getDb().story.stages.find((x) => x.id === 'ch02_route_203');
    encounters.pool = [{ key: '399', minLv: 5, maxLv: 5, rate: 100 }];
  });
  // Alone with the wild Pokémon: no trainer steps up.
  await page.evaluate(() => { Math.random = () => 0.9; });
  await page.locator('[data-pk-action="wild"]').click();
  await page.locator('.pk-cmd-pad').getByRole('button', { name: /싸우기/ }).click();
  await page.locator('.pk-move-btn', { hasText: '공중날기' }).click();
  const sprite = page.locator('.pk-stage:not(.pk-stage-ghost) .pk-sprite-player');
  await expect(sprite).toHaveAttribute('data-away', 'sky');
  await expect(sprite).toHaveCSS('opacity', '0');
  await page.locator('.pk-cmd-pad').getByRole('button', { name: /싸우기/ }).click();
  await page.locator('.pk-move-btn', { hasText: '공중날기' }).click();
  await expect(page.locator('.pk-sprite-player[data-away]')).toHaveCount(0);
});

test('날아간 마을에서 지면 그 마을의 센터에서 깨어나고, 이야기 자리와 마지막 센터는 그대로다', async ({ page }) => {
  await open(page);
  await page.evaluate(async () => {
    const { createMon } = await import('/v2/games/pokemon/engine/pokemon.mjs');
    const { createBattle } = await import('/v2/games/pokemon/engine/battle.mjs');
    window.__pkFastAnim = true;
    const debug = window.__pkDebug, db = debug.getDb(), save = debug.getState(), rs = save.regions.sinnoh;
    const mon = createMon(db, '390', 8, { moves: ['scratch'] });
    mon.hp = 1;
    Object.assign(rs, { currentFlyId: 'OREBURGH_CITY', lastCenterStageId: 'ch02_jubilife', party: [mon], activeBattle: null });
    const battle = createBattle(db, { kind: 'wild', wildMon: createMon(db, '129', 60, { moves: ['tackle'] }), catchable: true, stageId: rs.stageId, regionState: rs });
    for (const foe of battle.enemySide.team) foe.stats.spe = 999;
    Math.random = () => 0.5;
    await debug.setState(save);
  });
  await page.locator('.pk-controls-slot .pk-cmd-fight').click();
  await page.locator('.pk-move-btn').first().click();
  await expect(page.locator('.pk-ctrl-whiteout')).toBeVisible({ timeout: 15000 });
  await expect(page.locator('.pk-dialogue')).toContainText('무쇠시티 포켓몬센터로');
  await page.locator('.pk-ctrl-whiteout .pk-next-plate').click();
  await expect(page.locator('.pk-ctrl-whiteout')).toHaveCount(0);
  // The nurse stands on the stage: the head line names the town, and she names its Center.
  await expect(page.locator('.pk-header')).toContainText('무쇠시티');
  await expect(page.locator('.pk-dialogue')).toContainText('무쇠시티 포켓몬센터입니다');
  const rs = await page.evaluate(() => window.__pkDebug.getState().regions.sinnoh);
  expect(rs).toMatchObject({ stageId: 'ch02_route_203', currentFlyId: 'OREBURGH_CITY', lastCenterStageId: 'ch02_jubilife', activeBattle: null });
  expect(rs.party[0].hp).toBe(rs.party[0].maxHp);
});
