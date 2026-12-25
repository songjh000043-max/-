/** Pt 포켓몬 상세 보기: 한 화면에 모두, 기술 드래그, 알, 좁은 화면. */
import { test, expect } from '@playwright/test';

const SHOTS = process.env.PK_SHOTS_DIR;

/** The game alone on a page, with a party of every kind of slot: item, shiny + 마비, 기절, 맹독, 알. */
async function open(page, { width = 1280, height = 800, party = 6 } = {}) {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.setViewportSize({ width, height });
  await page.goto(`http://127.0.0.1:${process.env.PK_PORT || '4173'}/v2/games/pokemon/data/regions.json`);
  await page.addStyleTag({ url: '/v2/style.css' });
  await page.evaluate(async (size) => {
    window.__pkFastAnim = true;
    document.body.innerHTML = '<div class="game-host"></div><div id="toast" hidden></div>';
    const { mount } = await import('/v2/games/pokemon/main.mjs');
    await mount(document.querySelector('.game-host'), {
      store: { key: 'dc-game:pokemon:ptdetail-test', set() {} }, points: { balance: () => 50, spend: (n) => { (window.spent ||= []).push(n); return !window.poor; } },
    });
    const { createMon } = await import('/v2/games/pokemon/engine/pokemon.mjs');
    const debug = window.__pkDebug;
    const db = debug.getDb();
    const save = debug.getState();
    const make = (key, level, more = {}, opts = {}) => Object.assign(createMon(db, key, level, { shiny: false, ...opts }), more);
    const list = [
      make('445', 62, { heldItem: 'leftovers', nickname: '한카리아스대장', gender: 'M' }, { nature: 'jolly', moves: ['earthquake', 'dragon-claw', 'sandstorm', 'slash'] }),
      make('398', 50, { status: 'par', gender: 'F' }, { shiny: true }),
      make('392', 48, { hp: 0 }),
      make('448', 55, { heldItem: 'expert-belt' }),
      make('350', 45, { status: 'tox' }),
      make('447', 1, { isEgg: true, eggStepsLeft: 900, eggStepsMax: 2560 }),
    ];
    list[0].ivs = { hp: 31, atk: 31, def: 20, spa: 4, spd: 31, spe: 31 };
    list[0].evs = { hp: 6, atk: 252, def: 0, spa: 0, spd: 0, spe: 252 };
    save.currentRegion = 'sinnoh';
    const ids = db.story.stages.map((s) => s.id);
    Object.assign(save.regions.sinnoh, {
      started: true, starterSlug: 'chimchar', starterKey: '390', money: 90000, badges: ['1', '2', '3'], hms: ['fly'],
      completedStages: ids.slice(0, ids.indexOf('ch02_route_203') + 1), stageId: 'ch02_route_203',
      stageProgress: { dialogueIdx: 100, trainerIdx: 100, bossDone: true, rivalDone: true, afterDialogueIdx: 100 },
      visitedFlyIds: ['TWINLEAF_TOWN', 'JUBILIFE_CITY'], party: list.slice(0, size), bag: { potion: 3, charcoal: 1, 'oran-berry': 2, 'heart-scale': 1 },
    });
    await debug.setState(save);
  }, party);
  return {
    errors,
    region: () => page.evaluate(() => window.__pkDebug.getState().regions.sinnoh),
    shot: async (name) => { if (SHOTS) await page.screenshot({ path: `${SHOTS}/ptdetail-${name}.png` }); },
  };
}

async function drag(page, from, to) {
  await from.scrollIntoViewIfNeeded();
  const a = await from.boundingBox();
  const b = await to.boundingBox();
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await page.mouse.down();
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 12 });
  return () => page.mouse.up();
}

/** Text cut off, boxes past `root`'s sides, sideways scrolling. */
const overflow = (page, root) => page.evaluate((selector) => {
  const node = document.querySelector(selector);
  const box = node.getBoundingClientRect();
  const bad = document.documentElement.scrollWidth > innerWidth ? ['page'] : [];
  for (const n of node.querySelectorAll('*')) {
    const r = n.getBoundingClientRect();
    if (!r.width) continue;
    const id = `${n.className || n.tagName} "${n.textContent.trim().slice(0, 14)}"`;
    if (r.right > box.right + 1 || r.left < box.left - 1) bad.push(`out ${id}`);
    if (n.scrollWidth > n.clientWidth + 1 && getComputedStyle(n).overflowX !== 'visible') bad.push(`cut ${id}`);
  }
  return bad;
}, root);

async function openDetail(page, idx = 0) {
  await page.locator('[data-menu="party"]').click();
  await page.locator('[data-pk-modal="party"] .pk-party-card').nth(idx).click();
  await page.locator('[data-pk-party-detail]').click();
  const layer = page.locator('.pk-pkd-layer');
  await expect(layer).toBeVisible();
  return layer;
}

test('1280×800 한눈에: 능력치·IV·EV·특성·기술 4개가 탭 없이 함께 보인다', async ({ page }) => {
  const g = await open(page);
  const layer = await openDetail(page);
  await expect(layer.locator('[role="tab"], [role="tablist"]')).toHaveCount(0);
  const parts = ['hp', 'atk', 'def', 'spa', 'spd', 'spe'].flatMap((k) => [`[data-pk-base="${k}"]`, `[data-pk-stat-val="${k}"]`, `[data-pk-iv="${k}"]`, `[data-pk-ev="${k}"]`]);
  parts.push('.pk-mdv-stage', '[data-pk-detail="ability"]', '[data-pk-detail-held]', '[data-pk-detail-mark="5"]', '[data-pk-detail="exp"]', '[data-pk-detail="remind"]',
    ...[0, 1, 2, 3].map((i) => `[data-pk-move="${i}"]`));
  const hidden = await page.evaluate((list) => list.filter((selector) => {
    const n = document.querySelector(`.pk-pkd-layer ${selector}`);
    const r = n?.getBoundingClientRect();
    const hit = r && document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    return !r?.height || r.top < 0 || r.bottom > innerHeight || !(n.contains(hit) || hit?.contains(n));
  }), parts);
  expect(hidden).toEqual([]);
  expect(await layer.locator('.pk-pcx-layer-card').evaluate((n) => n.scrollHeight <= n.clientHeight)).toBe(true);

  await expect(layer).toContainText('개체값 (IV)');
  await expect(layer).toContainText('노력치 (EV)');
  await expect(layer).toContainText('실수치');
  await expect(layer.locator('[data-pk-total="bst"]')).toHaveText('종족값 합 (BST) 600');
  await expect(layer.locator('[data-pk-total="iv"]')).toHaveText('개체값 합 148 / 186');
  await expect(layer.locator('[data-pk-total="ev"]')).toHaveText('노력치 합 510 / 510');
  await expect(layer.locator('[data-pk-iv="atk"]')).toHaveClass(/is-max/);
  await expect(layer.locator('[data-pk-iv="def"]')).not.toHaveClass(/is-max/);
  await expect(layer.locator('[data-pk-ev="spe"]')).toHaveClass(/is-max/);
  await expect(layer.locator('[data-pk-stat="spe"] .pk-nat')).toHaveText('▲');
  await expect(layer.locator('[data-pk-stat="spa"] .pk-nat')).toHaveText('▼');
  await expect(layer.locator('.pk-mdv-head .pk-modal-title-wrap')).toHaveText(/한카리아스대장♂Lv\.62/);
  await expect(layer.locator('[data-pk-move="0"] [data-pk-type]')).toHaveText('땅');
  await expect(layer.locator('[data-pk-move="0"] [data-pk-category]')).toHaveAttribute('data-pk-category', 'physical');
  await expect(layer.locator('[data-pk-move="0"]')).toContainText('위력 100 · 명중 100');
  await expect(layer.locator('[data-pk-ribbon-badge="effort"]')).toHaveText('노력 리본');

  // The page keeps its colours in both themes (the title bar is the common one and follows the theme).
  const look = () => layer.evaluate((n) => ['.pk-ivev-row:last-child', '.pk-mdv-bar', '.pk-mvrow'].map((s) => {
    const cs = getComputedStyle(n.querySelector(s));
    return [cs.color, cs.backgroundColor, cs.backgroundImage];
  }));
  const light = await look();
  await g.shot('1280');
  await page.evaluate(() => { document.documentElement.dataset.theme = 'dark'; });
  await page.waitForTimeout(300);
  expect(await look()).toEqual(light);
  expect(g.errors).toEqual([]);
});

test('기술을 끌어 순서를 바꾸고, 마킹·지닌 도구·기술 떠올리기가 저장된다', async ({ page }) => {
  const g = await open(page);
  const layer = await openDetail(page);
  const slugs = () => g.region().then((rs) => rs.party[0].moves.map((m) => m.slug));
  const drop = await drag(page, layer.locator('[data-pk-move="0"]'), layer.locator('[data-pk-move="2"]'));
  await expect(layer.locator('[data-pk-move="2"]')).toHaveClass(/is-drop/);
  await g.shot('drag-1280');
  await drop();
  await expect.poll(slugs).toEqual(['dragon-claw', 'sandstorm', 'earthquake', 'slash']);
  await expect(layer.locator('[data-pk-move="2"]')).toHaveAttribute('data-pk-move-slug', 'earthquake');

  await layer.locator('[data-pk-detail-mark="3"]').click();
  await expect.poll(async () => (await g.region()).party[0].markings?.[3]).toBe(true);
  await layer.locator('[data-pk-detail="take-item"]').click();
  await expect(layer.locator('[data-pk-detail-held=""]')).toContainText('없음');
  await layer.locator('[data-pk-detail="give-item"]').click();
  await layer.locator('[data-pk-detail-give="oran-berry"]').click();
  await expect(layer.locator('[data-pk-detail-held]')).toContainText('오랭열매');
  expect((await g.region()).party[0].heldItem).toBe('oran-berry');

  await layer.locator('[data-pk-detail="remind"]').click();
  const pick = layer.locator('[data-pk-remind]').first();
  const learned = await pick.getAttribute('data-pk-remind');
  await pick.click();
  await layer.locator('[data-pk-forget="1"]').click();
  await expect.poll(slugs).toEqual(['dragon-claw', learned, 'earthquake', 'slash']);
  expect(g.errors).toEqual([]);
});

test('기술을 떠올리면 "1, 2, 3… 짠!" 장면이 나오고, 하트비늘이 없으면 고를 수 없다', async ({ page }) => {
  const g = await open(page);
  const layer = await openDetail(page);
  await page.evaluate(() => { window.__pkFastAnim = false; });
  await layer.locator('[data-pk-detail="remind"]').click();
  await expect(layer.locator('[data-pk-scales="1"]')).toContainText('하트비늘 한 개로');
  await g.shot('remind-list');
  const pick = layer.locator('[data-pk-remind]').first();
  const learned = await pick.locator('strong').textContent();
  await pick.click();
  await layer.locator('[data-pk-forget="0"]').click();
  const scene = page.locator('[data-pk-learn]');
  const say = scene.locator('.pk-ptp-say');
  await expect(say).toHaveText(/^1, 2, /);
  await expect(say).toHaveText(/1, 2, 3… 짠!\s*한카리아스대장은 지진의 사용법을 깨끗이 잊었다!/);
  await g.shot('learn-forgot');
  await page.keyboard.press('Enter');
  await expect(say).toHaveText(new RegExp(`그리고…\\s*한카리아스대장은 새로 ${learned}[을를] 배웠다!`));
  await g.shot('learn-new');
  await scene.click();
  await expect(scene).toHaveCount(0);
  await expect(layer).toBeVisible();
  await expect(layer.locator('[data-pk-scales="0"]')).toContainText('하트비늘이 있어야');
  await expect(layer.locator('[data-pk-remind]').first()).toBeDisabled();
  await g.shot('remind-none');
  expect((await g.region()).bag['heart-scale']).toBeUndefined();
  expect(g.errors).toEqual([]);
});

test('지닌 물건을 바꿀 때는 한 번 묻고, Escape는 그 창만 닫는다. 약과 볼도 건넬 수 있다', async ({ page }) => {
  const g = await open(page);
  const layer = await openDetail(page);
  const held = async () => { const rs = await g.region(); return [rs.party[0].heldItem, rs.bag.potion || 0, rs.bag.leftovers || 0]; };
  await layer.locator('[data-pk-detail="give-item"]').click();
  await layer.locator('[data-pk-detail-give="potion"]').click();
  const ask = layer.locator('.pk-ptp-menu');
  await expect(ask).toContainText('한카리아스대장은 이미 먹다남은음식을 지니고 있어요. 상처약으로 바꿀까요?');
  await page.keyboard.press('Escape');
  await expect(ask).toHaveCount(0);
  await expect(layer).toBeVisible();
  expect(await held()).toEqual(['leftovers', 3, 0]);
  await layer.locator('[data-pk-detail-give="potion"]').click();
  await layer.locator('[data-pk-swap="yes"]').click();
  await expect.poll(held).toEqual(['potion', 2, 1]);
  await expect(layer.locator('[data-pk-detail-held="potion"]')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(layer).toHaveCount(0);
  expect(g.errors).toEqual([]);
});

test('개체값·노력치 막대: 눈금이 없고, 값에 맞는 길이로 틀 안에 있으며, 1도 보인다', async ({ page }) => {
  const g = await open(page);
  await page.evaluate(async () => {
    const save = window.__pkDebug.getState();
    const mon = save.regions.sinnoh.party[0];
    mon.ivs = { hp: 31, atk: 16, def: 1, spa: 0, spd: 1, spe: 31 };
    mon.evs = { hp: 252, atk: 126, def: 1, spa: 0, spd: 4, spe: 6 };
    await window.__pkDebug.setState(save);
  });
  const layer = await openDetail(page);
  const bars = await layer.locator('.pk-ivev-cell .pk-pt-gauge').evaluateAll((list) => list.map((n) => {
    const [fill, track] = [n.querySelector('i'), n.querySelector('.pk-pt-gauge-track')];
    const [f, t, b] = [fill, track, n].map((e) => e.getBoundingClientRect());
    return { w: f.width, pct: f.width / t.width, h: b.height, inside: f.right <= t.right + 0.01 && t.right <= b.right, ticks: /repeating/.test(getComputedStyle(fill).backgroundImage + getComputedStyle(track).backgroundImage) };
  }));
  expect(bars).toHaveLength(12);
  expect(bars.every((b) => b.inside && !b.ticks)).toBe(true);
  const hp = await layer.locator('.pk-pt-gauge.is-hp').first().boundingBox();
  expect(new Set(bars.map((b) => b.h))).toEqual(new Set([hp.height]));
  const [iv, ev] = [bars.filter((_, i) => i % 2 === 0), bars.filter((_, i) => i % 2 === 1)];
  expect(iv[0].pct).toBeCloseTo(1, 2);
  expect(iv[1].pct).toBeCloseTo(16 / 31, 1);
  expect(ev[1].pct).toBeCloseTo(0.5, 1);
  for (const row of [iv[2], ev[2]]) expect(row.w).toBeGreaterThanOrEqual(2);
  for (const row of [iv[3], ev[3]]) expect(row.w).toBe(0);
  await expect(layer.locator('.pk-mdv-page')).toHaveCount(0);
  expect(g.errors).toEqual([]);
});

test('알 상세: 그림과 부화까지 남은 걸음만 보인다', async ({ page }) => {
  const g = await open(page);
  const layer = await openDetail(page, 5);
  await expect(layer.locator('.pk-mdv-head .pk-modal-title')).toHaveText('알');
  await expect(layer.locator('[data-pk-egg-line]')).not.toBeEmpty();
  await expect(layer.locator('[data-pk-egg-steps]')).toHaveText('900');
  await expect(layer.locator('.pk-mdv-egg-bar')).toHaveAttribute('aria-label', '부화 진행 65%');
  await expect(layer).not.toContainText(/리오르|격투|Lv\.|No\.|[♂♀]/);
  await expect(layer.locator('[data-pk-move], [data-pk-iv], .pk-pt-type, [data-pk-detail="give-item"]')).toHaveCount(0);
  await expect(layer.locator('img')).toHaveAttribute('src', /egg_front/);
  await g.shot('egg-1280');
  expect(g.errors).toEqual([]);
});

for (const width of [420, 390, 320]) {
  test(`${width}px: 한 줄로 쌓이고 가로로 넘치지 않으며, 닫기는 늘 보인다`, async ({ page }) => {
    const g = await open(page, { width, height: width === 320 ? 640 : 844 });
    const layer = await openDetail(page);
    expect(await overflow(page, '.pk-pcx-layer-card')).toEqual([]);
    const cols = await layer.locator('.pk-mdv-col').evaluateAll((list) => list.map((n) => Math.round(n.getBoundingClientRect().left)));
    expect(cols[0]).toBe(cols[1]);
    await expect(layer.locator('[data-pk-move]')).toHaveCount(4);
    await layer.locator('.pk-pcx-layer-card').evaluate((n) => { n.scrollTop = n.scrollHeight; });
    await expect(layer.locator('[data-pk-move="3"]')).toBeInViewport();
    await expect(layer.locator('[data-pk-detail="close"]')).toBeInViewport();
    await g.shot(`end-${width}`);
    await layer.locator('[data-pk-detail="remind"]').click();
    expect(await overflow(page, '.pk-pcx-layer-card')).toEqual([]);
    await layer.locator('[data-pk-detail="close"]').click();
    await expect(layer).toHaveCount(0);

    // `도구` opens the held-item list right under the title bar, without moving the page.
    await page.locator('.pk-party-card').first().click();
    await page.locator('[data-pk-party-cmd="item"]').click();
    await expect(layer.locator('[data-pk-detail-give]').first()).toBeInViewport();
    expect(await page.evaluate(() => scrollY)).toBe(0);
    expect(await overflow(page, '.pk-pcx-layer-card')).toEqual([]);
    expect(g.errors).toEqual([]);
  });
}

test('별명: 학습 포인트가 모자라거나 같은 이름이면 그대로이고, 배틀 중에는 못 바꾼다', async ({ page }) => {
  const { errors, region } = await open(page, { width: 390, height: 844 });
  await page.evaluate(() => { window.poor = true; });
  const layer = await openDetail(page);
  const name = async () => (await region()).party[0].nickname;
  const [button, input, save, notice] = [layer.locator('[data-pk-detail="rename"]'), layer.locator('[data-pk-name="input"]'), layer.locator('[data-pk-name="save"]'), layer.locator('.pk-notice.is-on')];
  await button.click();
  await expect(button).toHaveText('접기');
  await save.click();
  await expect(notice).toContainText('지금 별명과 같아요');
  await input.fill('   ');
  await save.click();
  await expect(notice).toContainText('입력해 주세요');
  expect(await page.evaluate(() => window.spent)).toBeUndefined();
  await input.fill('번개');
  await save.click();
  await expect(notice).toHaveText('별명을 바꾸려면 학습 포인트 3 P가 있어야 해요.');
  await expect(input).toHaveValue('번개'); // what was typed stays
  expect([await name(), (await region()).pointsSpent || 0]).toEqual(['한카리아스대장', 0]);
  expect(await overflow(page, '.pk-pcx-layer-card')).toEqual([]);
  await page.evaluate(() => { window.poor = false; });
  await save.click();
  await expect(layer.locator('.pk-modal-title')).toHaveText('번개');
  expect([await name(), (await region()).pointsSpent]).toEqual(['번개', 3]);
  await button.click();
  await input.press('Escape');
  await expect(input).toHaveCount(0);
  await expect(layer).toBeVisible();
  const refused = await page.evaluate(async () => {
    const { renameMon } = await import('/v2/games/pokemon/engine/story.mjs');
    const rs = window.__pkDebug.getState().regions.sinnoh;
    const at = (idx) => ({ area: 'party', idx });
    return [renameMon(rs, at(5), '알').ok, renameMon(rs, at(0), '열글자가넘는아주긴이름').nickname, renameMon({ ...rs, activeBattle: {} }, at(0), '새 이름').reason];
  });
  expect(refused).toEqual([false, '열글자가넘는아주긴이', '배틀이 끝난 뒤에 할 수 있어요.']);
  expect(errors).toEqual([]);
});
