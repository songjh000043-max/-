/** 공중날기: 컷인 → 이륙 → 암전 → 착지, 동작 줄이기·스피드 모드의 짧은 전환, 배틀 기술의 상승과 급강하. */
import { test, expect } from '@playwright/test';
import { stepAside } from '../../public/v2/games/pokemon/ui/town_map.mjs';
import { gameData } from './games-kit.mjs';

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

test('공중날기는 도로 한가운데에서 뜨고, 도착한 마을의 지도 위 제자리에 내린다', async ({ page }) => {
  await open(page, { size: { width: 390, height: 844 } });
  const centre = (sel) => page.locator(sel).evaluate((n) => { const b = n.getBoundingClientRect(); return [b.x + b.width / 2, b.y + b.height / 2]; });
  // On a road the player stands in the picture, a little below its middle.
  const from = await page.locator('.pk-stage').evaluate((n) => { const b = n.getBoundingClientRect(); return [b.x + b.width / 2, b.y + b.height * 0.55]; });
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

test('나는 포켓몬: 공중날기를 아는 포켓몬이 없으면 비행 타입이 있어도 찌르호크이고, 알과 기절한 포켓몬은 빠진다', async ({ page }) => {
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
      [mk('130'), garchomp],
      [garchomp, mk('397', { moves: ['fly'], set: { isEgg: true } })],
      [],
    ].map((party) => pickFlyMon(db, { party }).nameKo);
  });
  expect(names).toEqual(['돈크', '찌르호크', '찌르호크', '찌르호크', '찌르호크']);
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

/* The `!` of a mass outbreak and the `?` of the rumours: both keep their 16px on a map that shrinks with the window. */
const apart = ([ax, ay], [bx, by]) => Math.hypot(ax - bx, ay - by);

const middle = (rects) => {
  const [x0, y0] = [0, 1].map((i) => Math.min(...rects.map((r) => r[i])));
  const [x1, y1] = [0, 1].map((i) => Math.max(...rects.map((r) => r[i] + r[i + 2])));
  return [(x0 + x1) / 2, (y0 + y1) / 2];
};
/** Of every open region with outbreaks: the place whose `!` comes closest to a `?` — `{ region, road, near }`. */
const TIGHT = gameData('regions').filter((r) => r.playable).flatMap(({ id }) => {
  const [info, world, { stages }] = ['map_info', 'world', 'story'].map((kind) => gameData(`${id}_${kind}`));
  const rumours = new Set((world.leads || []).map((l) => world.stageToMapId[l.stageId] || l.mapId));
  const swarms = new Set(stages.filter((s) => s.encounters?.swarms).map((s) => world.stageToMapId[s.id]));
  const pairs = (info.pages || [info]).flatMap(({ places, terrain }) => {
    const all = [...places, ...terrain].map((e) => ({ id: e.id, at: middle(e.rects || [e.rect]) }));
    return all.filter((e) => swarms.has(e.id) && !rumours.has(e.id)).flatMap((e) => all.filter((q) => rumours.has(q.id)).map((q) => ({ region: id, road: e.id, near: q.id, far: apart(e.at, q.at) })));
  });
  return pairs.sort((a, b) => a.far - b.far).slice(0, 1);
});

test('대량발생의 !: 소문의 ?와 겹치면 가장 가까운 빈자리로 비켜서고, 겹치지 않으면 그대로다 (모든 지방의 지도)', () => {
  expect(stepAside([50, 50], [[80, 50]], null, [200, 200])).toEqual([0, 0]);
  expect(stepAside([50, 50], [[40, 50]], null, [200, 200])).toEqual([10, 0]); // to the right first
  expect(stepAside([50, 50], [[50, 50], [70, 50], [30, 50], [50, 70], [50, 30], [64, 64], [36, 36], [64, 36], [36, 64], [90, 50], [10, 50], [50, 90], [50, 10]], null, [100, 100])).toEqual([0, 0]);
  const moved = {};
  for (const { id } of gameData('regions').filter((r) => r.playable)) {
    const [info, world, { stages }] = ['map_info', 'world', 'story'].map((kind) => gameData(`${id}_${kind}`));
    const rumours = new Set((world.leads || []).map((l) => world.stageToMapId[l.stageId] || l.mapId));
    const swarms = new Set(stages.filter((s) => s.encounters?.swarms).map((s) => world.stageToMapId[s.id]));
    moved[id] = 0;
    for (const { places, terrain, image: { view: [vx, vy, vw, vh] } } of info.pages || [info]) {
      const all = [...places, ...terrain];
      for (const width of [278, 346, 390, 512]) {
        const scale = width / vw;
        const spot = (e) => { const [x, y] = middle(e.rects || [e.rect]); return [(x - vx) * scale, (y - vy) * scale]; };
        const asked = all.filter((e) => rumours.has(e.id)).map(spot);
        for (const e of all.filter((p) => swarms.has(p.id) && !rumours.has(p.id))) {
          for (const stand of all) {
            const [x, y] = spot(stand);
            const half = 8 * scale;
            const at = spot(e);
            const [dx, dy] = stepAside(at, asked, stand === e ? null : { left: x - half, top: y - half, right: x + half, bottom: y + half }, [width, vh * scale]);
            if (dx || dy) moved[id] += 1;
            const now = [at[0] + dx, at[1] + dy];
            expect(Math.min(Infinity, ...asked.map((q) => apart(q, now))), `${id} ${e.id} ${width}, ${stand.id}`).toBeGreaterThan(18.9);
            expect(Math.hypot(dx, dy)).toBeLessThanOrEqual(28.1);
          }
        }
      }
    }
  }
  expect(TIGHT.length).toBeGreaterThan(1);
  for (const { region } of TIGHT) expect(moved[region], region).toBeGreaterThan(0);
});

for (const { region, road, near } of TIGHT) {
  for (const width of [320, 390]) {
    test(`타운맵(${region} ${width}): 대량발생의 !가 곁의 ?를 가리지 않고, ?는 제자리에서 눌린다`, async ({ page }) => {
      await open(page, { size: { width, height: 844 } });
      await page.evaluate(async ([id, mapId]) => {
        const { loadRegion } = await import('/v2/games/pokemon/engine/region.mjs');
        const { renderTownMap } = await import('/v2/games/pokemon/ui/menus.mjs');
        const db = await loadRegion(id);
        const leads = [...new Map(db.world.leads.map((l) => [db.world.stageToMapId[l.stageId] || l.mapId, l]))]
          .map(([at, l]) => ({ stageId: l.stageId, mapId: at, titleKo: l.titleKo, hintKo: l.hintKo, lockReasonKo: '', kind: l.kind, state: 'open' }));
        const rs = { ...window.__pkDebug.getState().regions.sinnoh, stageId: null, currentFlyId: null };
        window.asked = [];
        document.querySelector('.game-host').append(renderTownMap(db, rs, { leads, swarm: { key: '16', mapId, here: false, textKo: '구구가 잔뜩 나타났다고 한다.' }, onLead: (at) => window.asked.push(at), onFly() {} }));
      }, [region, road]);
      const map = page.locator('.pk-tmap');
      const swarm = map.locator('.pk-tmap-mark.is-swarm');
      await expect(swarm).toBeVisible();
      await expect.poll(() => swarm.evaluate((n) => n.style.transform)).toMatch(/^translate/);
      const read = () => map.evaluate((root) => {
        const mid = (n) => { const r = n.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; };
        const frame = root.querySelector('.pk-tmap-frame').getBoundingClientRect();
        const [x, y] = mid(root.querySelector('.is-swarm'));
        const rest = [...root.querySelectorAll('.pk-tmap-mark:not(.is-swarm)')];
        return { swarm: [x, y], rest: rest.map(mid), still: rest.every((n) => !n.style.transform), inside: x - 8 >= frame.left && x + 8 <= frame.right && y - 8 >= frame.top && y + 8 <= frame.bottom };
      });
      const now = await read();
      expect(Math.min(...now.rest.map((q) => apart(q, now.swarm)))).toBeGreaterThan(18.5);
      expect([now.still, now.inside]).toEqual([true, true]);
      if (process.env.PK_SHOTS_DIR) await page.screenshot({ path: `${process.env.PK_SHOTS_DIR}/ptfly-marks-${region}-${width}.png` });
      // The window grows with the map open: measured anew.
      await page.setViewportSize({ width: width + 60, height: 844 });
      await expect.poll(async () => { const { rest, swarm: at } = await read(); return Math.min(...rest.map((q) => apart(q, at))); }).toBeGreaterThan(18.5);
      const mark = map.locator(`[data-pk-map-zone="${near}"] .pk-tmap-mark`);
      await mark.click();
      expect(await page.evaluate(() => window.asked)).toEqual([near]);
    });
  }
}
