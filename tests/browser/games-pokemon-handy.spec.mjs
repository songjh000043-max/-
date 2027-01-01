/** 자잘한 편의: 가이드 스위치(크기는 그대로, 자리만), 무대의 타운맵, 기술 떠올리기, 성격 민트, 최근에 쓴 도구. */
import { test, expect } from '@playwright/test';
import { installServer, mapOnStage, mapWords, openFromMenu, turnMap } from './games-kit.mjs';
import { existsSync, readFileSync } from 'node:fs';
import { createEmptyRegionState, normalizeRegionState } from '../../public/v2/games/pokemon/engine/state.mjs';
import { createMon } from '../../public/v2/games/pokemon/engine/pokemon.mjs';
import * as story from '../../public/v2/games/pokemon/engine/story.mjs';

/** Opens a place of the board: a button of its own, or an entry of the group that holds it (`마을 시설`, `야외 활동`). */
async function openPlace(page, id) {
  const button = page.locator(`[data-pk-facility="${id}"], [data-pk-hub-holds~="${id}"]`).first();
  await button.click();
  if (await button.getAttribute('data-pk-hub-group')) await page.locator(`.pk-hub-menu [data-pk-facility="${id}"]`).click();
}

const ROOT = new URL('../../public/v2/games/pokemon/', import.meta.url);
const json = (name) => JSON.parse(readFileSync(new URL(`data/${name}.json`, ROOT)));
const db = { pokedex: json('pokedex'), moves: json('moves'), items: json('items'), abilities: json('abilities'), rules: json('rules'), story: json('sinnoh_story'), world: json('sinnoh_world') };
const MINTS = Object.values(db.items).filter((it) => it.mint);

test('성격 민트 21종: 능력만 바뀌고 원래 성격은 남으며, 마을마다 두 종류씩 판다', () => {
  expect(MINTS).toHaveLength(21);
  for (const it of MINTS) {
    expect(db.rules.natures.find((n) => n.slug === it.mint).name_ko + '민트').toBe(it.nameKo);
    expect(existsSync(new URL(`assets/${it.icon}`, ROOT)), it.icon).toBe(true);
  }
  const shops = db.world.towns.filter((t) => t.hasCenter && !t.facilities.includes('dept_store'));
  for (const t of shops) expect(story.getTownMints(db, t), t.nameKo).toHaveLength(2);
  expect(new Set(shops.flatMap((t) => t.mints)).size).toBe(21);

  const rs = createEmptyRegionState('sinnoh');
  const mon = createMon(db, '445', 80, { nature: 'modest', ivs: { hp: 31, atk: 31, def: 31, spa: 31, spd: 31, spe: 31 } });
  Object.assign(rs, { party: [mon], bag: { 'jolly-mint': 2, 'modest-mint': 1 } });
  const before = { ...mon.stats };
  expect(story.useFieldItem(db, rs, 'jolly-mint', 0).ok).toBe(true);
  expect(mon).toMatchObject({ nature: 'modest', mint: 'jolly' });
  expect(mon.stats.spe).toBeGreaterThan(before.spe);
  expect(mon.stats.spa).toBeLessThan(before.spa);
  expect(story.useFieldItem(db, rs, 'jolly-mint', 0).ok).toBe(false);
  expect(rs.bag['jolly-mint']).toBe(1);
  expect(normalizeRegionState(JSON.parse(JSON.stringify(rs))).party[0].mint).toBe('jolly');
  expect(story.useFieldItem(db, rs, 'modest-mint', 0).ok).toBe(true);
  expect(mon.mint).toBeUndefined();
  expect(mon.stats).toEqual(before);
});

test('기술 떠올리기: 하트비늘 한 개가 들고, 없거나 배틀 중이면 못 한다', () => {
  const rs = createEmptyRegionState('sinnoh');
  const mon = createMon(db, '445', 80);
  const at = { area: 'party', idx: 0 };
  Object.assign(rs, { party: [mon], money: 90000, bag: {} });
  const [past] = story.getLearnablePastMoves(db, mon);
  const first = mon.moves[0].slug;
  expect(story.remindMove(db, rs, at, past.slug, 0).reason).toContain('하트비늘이 없어요');
  expect(mon.moves[0].slug).toBe(first);
  rs.bag['heart-scale'] = 2;
  expect(story.remindMove(db, rs, at, past.slug, null).ok).toBe(false);
  expect(rs.bag['heart-scale']).toBe(2);
  expect(story.remindMove(db, rs, at, past.slug, 0)).toMatchObject({ ok: true, learned: past.slug, replaced: first });
  expect([mon.moves[0].slug, rs.bag['heart-scale'], rs.money]).toEqual([past.slug, 1, 90000]);
  rs.activeBattle = { outcome: null };
  const [next] = story.getLearnablePastMoves(db, mon);
  expect(story.remindMove(db, rs, at, next.slug, 0).reason).toContain('배틀이 끝난 뒤');
});

async function open(page, patch, points = 50) {
  await page.goto(`http://127.0.0.1:${process.env.PK_PORT || '4173'}/v2/games/pokemon/data/regions.json`);
  await page.addStyleTag({ url: '/v2/style.css' });
  await page.evaluate(installServer);
  await page.evaluate(async ([over, balance]) => {
    window.__pkFastAnim = true;
    document.body.innerHTML = '<div class="game-host"></div><div id="toast" hidden></div>';
    const { mount } = await import('/v2/games/pokemon/main.mjs');
    await mount(document.querySelector('.game-host'), {
      store: { key: 'dc-game:pokemon:handy-test', set() {} }, cloud: window.__pkServer('handy'), points: { balance: () => balance, spend: () => true },
    });
    const { createMon: make } = await import('/v2/games/pokemon/engine/pokemon.mjs');
    const debug = window.__pkDebug;
    const save = debug.getState();
    save.currentRegion = 'sinnoh';
    const ids = debug.getDb().story.stages.map((s) => s.id);
    Object.assign(save.regions.sinnoh, {
      started: true, starterSlug: 'turtwig', starterKey: '387', money: 90000, badges: ['1', '2', '3'], hms: ['fly'],
      completedStages: ids.slice(0, ids.indexOf(over.stageId) + 1), stageProgress: { dialogueIdx: 100, trainerIdx: 100, bossDone: true, rivalDone: true, afterDialogueIdx: 100 },
      visitedFlyIds: ['TWINLEAF_TOWN', 'JUBILIFE_CITY', 'OREBURGH_CITY'],
      party: [make(debug.getDb(), '445', 60, { shiny: false, nature: 'modest' }), make(debug.getDb(), '398', 50, { shiny: false })], ...over,
    });
    await debug.setState(save);
  }, [patch, points]);
}
/** Where everything of the game stands, and whether the page scrolls. */
const layout = (page) => page.evaluate(async () => {
  for (let i = 0; i < 4; i += 1) await new Promise((r) => requestAnimationFrame(r));
  const box = (s) => {
    const r = document.querySelector(s).getBoundingClientRect();
    return Object.fromEntries(['x', 'y', 'width', 'height'].map((k) => [k, Math.round(r[k] * 100) / 100]));
  };
  const doc = document.documentElement;
  return {
    header: box('.pk-header'), menu: box('.pk-menu-btn'), guide: box('.pk-journey'), stage: box('.pk-stage'), controls: box('.pk-controls-slot'),
    col: document.querySelector('.pk-root').style.getPropertyValue('--pk-col'),
    classes: [...document.querySelector('.pk-root').classList].filter((c) => /^is-(low|pocket|roomy)/.test(c)),
    gap: parseFloat(getComputedStyle(document.querySelector('.pk-root')).rowGap),
    scrolls: [doc.scrollHeight - innerHeight > 1, doc.scrollWidth > innerWidth],
  };
});
/** On against off: the same sizes, header and menu where they were, the picture and the buttons lower by the line and its gap. */
function expectOnlyMoved(on, off, at) {
  for (const k of ['header', 'menu', 'col', 'classes', 'scrolls']) expect(on[k], `${at}: ${k}`).toEqual(off[k]);
  for (const k of ['stage', 'controls']) {
    expect([on[k].x, on[k].width, on[k].height], `${at}: ${k}`).toEqual([off[k].x, off[k].width, off[k].height]);
    expect(on[k].y - off[k].y, `${at}: ${k}`).toBeCloseTo(on.guide.height + on.gap, 0);
  }
}
const region = (page) => page.evaluate(() => window.__pkDebug.getState().regions.sinnoh);
const shot = async (page, name) => {
  if (process.env.PK_SHOTS_DIR) await page.screenshot({ path: `${process.env.PK_SHOTS_DIR}/${name}.png` });
};

test('타운맵의 글에는 라이벌의 이름이 들어간다: 지도를 처음에 받지 못했어도', async ({ page }) => {
  let refused = 0;
  await page.route('**/sinnoh_map_info.json*', (route) => (refused < 2 ? (refused += 1, route.abort()) : route.continue()));
  await open(page, { stageId: 'ch02_route_203' });
  expect(refused).toBeGreaterThan(0);
  await page.unroute('**/sinnoh_map_info.json*');
  await page.evaluate(() => window.__pkDebug.openMenu('map'));
  await expect(page.locator('.pk-map-layer .pk-tmap')).toBeVisible();
  await expect(mapWords(page)).toContainText('203번도로');
  const texts = await page.evaluate(() => JSON.stringify(window.__pkDebug.getDb().mapInfo));
  expect(texts).toContain('의 집');
  expect(texts).not.toContain('{rival}');
});

test('무대의 타운맵: 아직 안 가 본 마을은 회색이고, 가 보면 색이 돌아온다', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await open(page, { stageId: 'ch02_jubilife' });
  await mapOnStage(page);
  /** The towns whose marker is without colour on the screen itself. */
  const grey = async () => {
    const shotOf = await page.locator('.pk-town-canvas').screenshot({ animations: 'disabled' });
    return page.evaluate(async (data) => {
      const { places, image } = window.__pkDebug.getDb().mapInfo;
      const img = Object.assign(new Image(), { src: `data:image/png;base64,${data}` });
      await img.decode();
      const g = Object.assign(document.createElement('canvas'), { width: img.width, height: img.height }).getContext('2d');
      g.drawImage(img, 0, 0);
      const colour = ([x, y, w, h]) => {
        const [r, gr, b] = g.getImageData(Math.floor((x + w / 2) / image.width * img.width), Math.floor((y + h / 2) / image.height * img.height), 1, 1).data;
        return Math.max(r, gr, b) - Math.min(r, gr, b);
      };
      return places.filter((p) => p.flyable && p.rects.every((r) => colour(r) < 6)).map((p) => p.id);
    }, shotOf.toString('base64'));
  };
  await expect(page.locator('.pk-town-map .pk-map-unseen img')).toHaveCSS('filter', /grayscale/);
  const before = await grey();
  expect(before).toContain('SNOWPOINT_CITY');
  expect(before).toContain('ETERNA_CITY');
  for (const id of ['TWINLEAF_TOWN', 'JUBILIFE_CITY', 'OREBURGH_CITY']) expect(before).not.toContain(id);
  await shot(page, 'town-map-grey');
  // The same towns as on the town map itself.
  await turnMap(page);
  const locked = await page.locator('.pk-tmap-zone.is-locked').evaluateAll((all) => all.map((n) => n.dataset.pkMapZone));
  expect(before.sort()).toEqual(locked.sort());
  await page.keyboard.press('Escape');
  await page.evaluate(async () => {
    const save = window.__pkDebug.getState();
    save.regions.sinnoh.visitedFlyIds.push('ETERNA_CITY');
    await window.__pkDebug.setState(save);
  });
  await expect.poll(grey).not.toContain('ETERNA_CITY');
});

for (const [label, size] of [['pc', { width: 1280, height: 800 }], ['phone', { width: 390, height: 844 }]]) {
  test(`화면(${label}): 가이드 스위치, 도로 그림, 최근 도구, 기술 떠올리기, 민트 매장`, async ({ page }) => {
    await page.setViewportSize(size);
    await open(page, { stageId: 'ch02_route_203', bag: { 'rare-candy': 5, potion: 3, 'jolly-mint': 1, 'heart-scale': 1 } });
    // Road = its own picture (games-pokemon-roadview.spec.mjs).
    await expect(page.locator('.pk-road-view')).toBeVisible();
    await expect(page.locator('.pk-town-map')).toBeHidden();
    await expect(page.locator('.pk-town-name')).toHaveText('203번도로');
    await expect(page.locator('[data-pk-action="wild"]')).toBeEnabled();
    await shot(page, `road-${label}`);
    // Guide: off until it is wanted; its switch stands beside `스피드`. On, the line comes in between and no size changes.
    const goal = page.locator('.pk-journey-goal');
    const guideSwitch = page.locator('[data-pk-switch="guide"]');
    await expect(goal).toBeHidden();
    const off = await layout(page);
    await shot(page, `guide-off-${label}`);
    await page.locator('.pk-road-view').evaluate((n) => { n.dataset.same = '1'; }); // the picture is not drawn again
    await guideSwitch.click();
    await expect(guideSwitch).toBeChecked();
    await expect(goal).toBeVisible();
    expectOnlyMoved(await layout(page), off, label);
    await expect(page.locator('.pk-road-view')).toHaveAttribute('data-same', '1');
    await shot(page, `guide-on-${label}`);
    await guideSwitch.click();
    await expect(guideSwitch).not.toBeChecked();
    await expect(goal).toBeHidden();
    expect(await layout(page)).toEqual(off);
    await guideSwitch.click();
    await expect(goal).toBeVisible();
    // Bag: the last used item again, without looking for it.
    await openFromMenu(page, 'bag');
    const bag = page.locator('[data-pk-modal="bag"]');
    await expect(bag.locator('[data-pk-bag-recent]')).toHaveCount(0);
    await bag.locator('[data-pk-bag-peek="item:rare-candy"]').click();
    await bag.getByRole('button', { name: '사용한다' }).click();
    await bag.locator('.pk-target-card').nth(1).click();
    await expect.poll(async () => (await region(page)).bag['rare-candy']).toBe(4);
    // The board is open for the next candy; closed, the last used item is one tap away.
    await expect(bag.locator('[data-pk-bag-peek="item:rare-candy"] .pk-bagx-count')).toHaveText('×4');
    await expect(bag.locator('.pk-bagx-picker')).toBeVisible();
    await page.keyboard.press('Escape');
    await bag.locator('[data-pk-bag-recent="rare-candy"]').click();
    await expect(bag.locator('.pk-bagx-picker .pk-target-card')).toHaveCount(2);
    await shot(page, `bag-recent-${label}`);
    await bag.locator('.pk-bagx-picker .pk-target-card').nth(1).click();
    await expect.poll(async () => (await region(page)).bag['rare-candy']).toBe(3);
    await page.locator('[data-pk-close]').first().click();
    // PC: a forgotten move comes back for a Heart Scale.
    await openFromMenu(page, 'pc');
    const pc = page.locator('[data-pk-modal="pc-box"]');
    await pc.locator('[data-pk-drop-area="party"]').first().click();
    await pc.locator('[data-pk-pc-menu="detail"]').click();
    await pc.locator('[data-pk-detail="remind"]').click();
    const first = page.locator('[data-pk-remind]').first();
    const slug = await first.getAttribute('data-pk-remind');
    await shot(page, `remind-list-${label}`);
    await first.click();
    await page.locator('[data-pk-forget="0"]').click();
    await expect.poll(async () => (await region(page)).party[0].moves[0].slug).toBe(slug);
    const after = await region(page);
    expect([after.money, after.bag['heart-scale']]).toEqual([90000, undefined]);
    await expect(page.locator('[data-pk-learn]')).toHaveCount(0);
    await expect(page.locator('[data-pk-scales="0"]')).toBeVisible();
    await shot(page, `remind-done-${label}`);
  });
}

test('민트 매장과 공중날기 표시, 배틀 가방의 최근 도구', async ({ page }) => {
  await open(page, { stageId: 'ch02_jubilife', bag: { potion: 3, 'jolly-mint': 1 }, recentBattleItem: 'potion' });
  await turnMap(page);
  await expect(mapWords(page)).toContainText('축복시티');
  await expect(page.locator('.pk-root')).not.toContainText('✈');
  await shot(page, 'fly');
  await turnMap(page, false);
  await page.locator('[data-pk-facility="center"]').click();
  const center = page.locator('.pk-modal').last();
  await center.getByRole('tab', { name: '사기' }).click();
  await expect(center.locator('.pk-shop-mints')).toBeVisible();
  await expect(center.locator('[data-pk-shop-item$="-mint"]:visible')).toHaveCount(2);
  await center.locator('[data-pk-shop-item="hasty-mint"]:visible').click();
  await shot(page, 'mint-shop');
  await center.locator('.pk-shopx-detail:visible').getByRole('button', { name: '산다' }).click();
  await expect.poll(async () => (await region(page)).bag['hasty-mint']).toBe(1);
  await page.locator('[data-pk-close]').first().click();
  await page.evaluate(async () => {
    const debug = window.__pkDebug;
    const { createBattle } = await import('/v2/games/pokemon/engine/battle.mjs');
    const { createMon: make } = await import('/v2/games/pokemon/engine/pokemon.mjs');
    const save = debug.getState();
    const rs = save.regions.sinnoh;
    rs.party[0].hp = 20;
    createBattle(debug.getDb(), { kind: 'wild', wildMon: make(debug.getDb(), '399', 3), stageId: rs.stageId, regionState: rs });
    await debug.setState(save);
  });
  await page.getByRole('button', { name: /^가방/ }).last().click();
  const recent = page.locator('.pk-bag-recent');
  await expect(recent).toHaveAccessibleName('최근 상처약 ×3');
  await shot(page, 'battle-recent');
  await recent.click();
  // Healing items always ask who gets them.
  await page.locator('[data-pk-battle-party="item"] .pk-ptc').first().click();
  await expect.poll(async () => (await region(page)).bag.potion).toBe(2);
});

test('장막 백화점 지하 1층에서 민트 21종을 모두 판다', async ({ page }) => {
  await open(page, { stageId: 'ch06_veilstone_gym' });
  await openPlace(page, 'dept_store');
  await page.locator('[data-pk-floor="B1F"]').click();
  await expect(page.locator('[data-pk-fac-item$="-mint"]')).toHaveCount(21);
  await shot(page, 'dept-mint');
});

test('가이드 움직임: 그림은 크기 그대로 미끄러지고, 안내 줄은 메뉴 위로 나오지 않으며, 도중에 다시 눌러도 제자리로 온다', async ({ page }) => {
  await page.setViewportSize({ width: 1180, height: 640 });
  await open(page, { stageId: 'ch02_route_203' });
  const guide = page.locator('.pk-journey');
  const guideSwitch = page.locator('[data-pk-switch="guide"]');
  const off = await layout(page);
  await guideSwitch.click();
  const on = await layout(page);
  await guideSwitch.click();
  expect(await layout(page)).toEqual(off);
  await page.evaluate(() => {
    window.__pkFastAnim = false;
    const q = (s) => document.querySelector(s);
    const movers = () => ['.pk-journey', '.pk-view-row', '.pk-controls-area'].flatMap((s) => q(s).getAnimations());
    const look = () => {
      const [stage, card, slot, line] = ['.pk-stage', '.pk-viewport-card', '.pk-controls-slot', '.pk-journey'].map((s) => q(s).getBoundingClientRect());
      const cut = parseFloat(getComputedStyle(q('.pk-journey')).clipPath.match(/inset\(([\d.]+)px/)?.[1] || 0);
      return { y: stage.top, size: [stage.width, stage.height, slot.height].map((v) => Math.round(v * 10) / 10), line: line.top + cut, tall: line.height, gap: card.top - line.bottom,
        under: slot.top - card.bottom, menu: q('.pk-top').getBoundingClientRect().bottom };
    };
    /** Presses the switch and holds everything still at these moments. */
    window.__slide = (times) => {
      const before = look();
      q('[data-pk-switch="guide"]').click();
      const runs = movers();
      runs.forEach((run) => run.pause());
      return { n: runs.length, before, seen: times.map((ms) => { runs.forEach((run) => { run.currentTime = ms; }); return look(); }) };
    };
    window.__go = () => movers().forEach((run) => run.play());
  });
  const check = ({ n, before, seen }, at) => {
    expect(n, at).toBe(3);
    expect(Math.abs(seen[0].y - before.y), `${at}: it starts where it was seen`).toBeLessThan(1);
    for (const now of seen) {
      expect(now.size, at).toEqual(before.size);
      expect(now.tall, at).toBeCloseTo(before.tall, 1);
      expect(now.line, `${at}: never over the header`).toBeGreaterThanOrEqual(now.menu);
      expect(Math.abs(now.gap - on.gap), `${at}: on the edge of the picture`).toBeLessThan(1);
      expect(Math.abs(now.under - before.under), `${at}: the buttons come along`).toBeLessThan(1);
    }
  };
  const down = await page.evaluate(() => window.__slide([0, 30, 80, 150]));
  check(down, '켜기');
  expect(down.seen.at(-1).y).toBeGreaterThan(down.seen[1].y);
  // Changed their mind half-way, and once more: from where it is seen, never a jump.
  check(await page.evaluate(() => window.__slide([0, 20, 60])), '도중에 끄기');
  check(await page.evaluate(() => window.__slide([0, 20, 60])), '도중에 다시 켜기');
  await page.evaluate(() => window.__go());
  const still = async (want) => {
    await expect(guide).not.toHaveClass(/is-folding/);
    expect(await layout(page)).toEqual(want);
    expect(await page.evaluate(() => ['.pk-journey', '.pk-view-row', '.pk-controls-area'].map((s) => document.querySelector(s).getAttribute('style') || ''))).toEqual(['', '', '']);
  };
  await still(on);
  const up = await page.evaluate(() => window.__slide([0, 40, 100, 159.9]));
  check(up, '끄기');
  await page.evaluate(() => window.__go());
  await still(off);
  // The last moment of the slide is the place itself: nothing jumps when it is over.
  expect(Math.abs(up.seen.at(-1).y - await page.locator('.pk-stage').evaluate((n) => n.getBoundingClientRect().top))).toBeLessThan(1);
  await expect(page.locator('.pk-journey-goal')).toBeHidden();
});

test('가이드를 켜도 꺼도 어느 창에서나 그림 크기와 머리줄이 같고, 스위치는 스피드 바로 옆에 있다', async ({ page }) => {
  const guideSwitch = page.locator('[data-pk-switch="guide"]');
  for (const stageId of ['ch02_route_203', 'ch04_galactic_eterna']) {
    await page.setViewportSize({ width: 1280, height: 800 });
    await open(page, { stageId });
    for (const [width, height] of [[320, 640], [390, 664], [390, 844], [820, 600], [1280, 640], [1440, 790]]) {
      const at = `${stageId} ${width}×${height}`;
      await page.setViewportSize({ width, height });
      const off = await layout(page);
      const [speed, guide] = await page.evaluate(() => ['speed', 'guide'].map((id) => {
        const r = document.querySelector(`[data-pk-switch="${id}"]`).closest('label').getBoundingClientRect();
        return { top: r.top, left: r.left, right: r.right, height: r.height };
      }));
      expect([guide.top, guide.height], at).toEqual([speed.top, speed.height]);
      expect(Math.abs(guide.left - speed.right), at).toBeLessThan(1);
      expect(off.scrolls, at).toEqual([false, false]);
      await guideSwitch.click();
      const on = await layout(page);
      expectOnlyMoved(on, off, at);
      await shot(page, `guide-${stageId}-${width}x${height}`);
      await guideSwitch.click();
      expect(await layout(page), at).toEqual(off);
    }
  }
});

test('441~600px 칸: 배지·돈·이로치·포인트가 모두 있어도 머리줄은 한 줄이다', async ({ page }) => {
  await page.setViewportSize({ width: 600, height: 900 });
  await open(page, { stageId: 'ch02_route_203', shinyBoost: { left: 5 } }, 12345);
  const edge = await page.evaluate(() => innerWidth - document.querySelector('.game-host').clientWidth);
  for (const col of [444, 470, 500, 540, 580, 600]) {
    await page.setViewportSize({ width: col + edge, height: 900 });
    await layout(page);
    const row = await page.evaluate(() => {
      const header = document.querySelector('.pk-header');
      const mid = (s) => { const r = document.querySelector(s).getBoundingClientRect(); return r.width ? Math.round(r.top + r.height / 2) : null; };
      const place = document.querySelector('.pk-location');
      return { mids: ['.pk-location', '.pk-boost-pill', '.pk-badge-pill', '.pk-money-pill', '.pk-points-pill', '.pk-header-toggles'].map(mid), over: header.scrollWidth - header.clientWidth, cut: place.scrollWidth - place.clientWidth };
    });
    // In the narrowest the badges give way to the switch of the map; the trainer card has them.
    if (col < 540) row.mids = row.mids.filter((m, i) => m !== null || i !== 2);
    expect(row.mids, `${col}`).not.toContain(null);
    expect(Math.max(...row.mids) - Math.min(...row.mids), `${col}: ${row.mids}`).toBeLessThanOrEqual(1);
    expect([row.over, row.cut], `${col}`).toEqual([0, 0]);
    await shot(page, `header-${col}`);
  }
});

test('가이드 문장: 두 줄을 넘지 않고, 두 줄이면 마지막 줄에 한 낱말만 남지 않는다', async ({ page }) => {
  const seen = [];
  for (const [width, height] of [[320, 640], [360, 740], [1180, 600]]) {
    await page.setViewportSize({ width, height });
    for (const stageId of ['ch04_galactic_eterna', 'ch01_route_202', 'ch06_route_209', 'ch11_snowpoint_gym']) { // a short sentence and three of the longest
      await open(page, { stageId, guideOn: true });
      const goal = page.locator('.pk-journey-goal');
      await expect(goal).toBeVisible();
      const { lines, clipped } = await goal.evaluate((node) => {
        const range = document.createRange();
        const rows = [];
        const walk = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
        while (walk.nextNode()) {
          for (const { 0: word, index } of walk.currentNode.data.matchAll(/\S+/g)) {
            range.setStart(walk.currentNode, index);
            range.setEnd(walk.currentNode, index + word.length);
            const { top } = range.getClientRects()[0];
            const row = rows.find((r) => Math.abs(r.top - top) < 4);
            if (row) row.words.push(word);
            else rows.push({ top, words: [word] });
          }
        }
        return { lines: rows.map((r) => r.words), clipped: node.scrollHeight - node.clientHeight };
      });
      const at = `${stageId} ${width}×${height}: ${lines.map((l) => l.join(' ')).join(' / ')}`;
      expect(lines.length, at).toBeLessThanOrEqual(2);
      expect(clipped, at).toBeLessThanOrEqual(1);
      if (lines.length === 2 && lines.flat().length > 3) expect(lines[1].length, at).toBeGreaterThan(1);
      seen.push(lines.length);
      await shot(page, `guide-lines-${stageId}-${width}`);
    }
  }
  expect(seen).toContain(2);
});
