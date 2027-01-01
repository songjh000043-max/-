// 본가 Pt 화면 v2: 도감·트레이너 카드·지방 허브가 원본 그림으로 뜨고, 넘침·깨진 그림·예전 문구가 없다.
import { test, expect } from '@playwright/test';
import { installMapSeat } from './games-kit.mjs';

test.use({ actionTimeout: 8000 });

async function open(page, { width, height, theme }) {
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('response', (r) => { if (r.status() >= 400) errors.push(`${r.status()} ${r.url()}`); });
  await page.setViewportSize({ width, height });
  await page.goto(`http://127.0.0.1:${process.env.PK_PORT || '4173'}/v2/games/pokemon/data/regions.json`);
  await page.addStyleTag({ url: '/v2/style.css' });
  await page.addStyleTag({ content: '*{transition:none!important}' });
  await page.evaluate(async (theme) => {
    document.documentElement.dataset.theme = theme;
    window.__pkFastAnim = true;
    document.body.innerHTML = '<div class="game-host"></div><div id="toast" hidden></div>';
    const { mount } = await import('../main.mjs');
    const { createMon } = await import('../engine/pokemon.mjs');
    await mount(document.querySelector('.game-host'), {
      user: { email: 'tester' }, store: { key: 'dc-game:pokemon:ptscreens-test', set() {} },
      points: { balance: () => 50, spend: () => true },
    });
    const debug = window.__pkDebug, db = debug.getDb(), save = debug.getState();
    const ids = db.story.stages.map((s) => s.id);
    save.currentRegion = 'sinnoh';
    Object.assign(save.regions.sinnoh, {
      started: true, stageId: 'ch01_route_202', completedStages: ids.slice(0, ids.indexOf('ch01_route_202')), activeBattle: null,
      badges: db.rules.badges.slice(0, 3).map((b) => b.id), hms: [], money: 12340, bag: { potion: 2 },
      stageProgress: { dialogueIdx: 100, trainerIdx: 0, wildWins: 0, wildSteps: 0, wildNeed: 2 },
      pokedexSeen: ['387', '392', '396'], pokedexCaught: ['387', '392'],
      party: [createMon(db, '392', 40), createMon(db, '448', 41)],
    });
    await debug.setState(save);
  }, theme);
  return errors;
}

// Every picture the screen uses (img and CSS art) has to decode; nothing may be wider than its window.
const inspect = (root) => root.evaluate(async (n) => {
  const urls = new Set([...n.querySelectorAll('img[src]')].map((i) => i.src));
  for (const e of [n, ...n.querySelectorAll('*')]) {
    for (const pseudo of [null, '::before', '::after']) {
      const s = getComputedStyle(e, pseudo);
      for (const v of [s.backgroundImage, s.borderImageSource]) for (const m of v.matchAll(/url\("([^"]+)"\)/g)) urls.add(m[1]);
    }
  }
  const broken = (await Promise.all([...urls].map(async (u) => {
    const i = new Image(); i.src = u;
    return i.decode().then(() => null, () => u);
  }))).filter(Boolean);
  const body = n.querySelector('.pk-modal-body');
  return {
    broken, art: [...urls].map((u) => u.split('/assets/')[1]).filter(Boolean),
    over: Math.max(document.documentElement.scrollWidth - innerWidth, body.scrollWidth - body.clientWidth),
    padding: getComputedStyle(body).padding, old: n.innerText.includes('강함을 ' + '본다'), color: getComputedStyle(body).backgroundColor, stripes: getComputedStyle(body).backgroundImage !== 'none',
  };
});

const SCREENS = [
  ['pokedex', 'ui/pokedex/name_tag.png', '.pk-dexx-detail'],
  ['cards', 'ui/trainer_card/front_0.png', '.pk-badge-case'],
  ['regions', 'ui/hub/standard_field.png', '[data-pk-reset]'],
];

for (const [width, height, theme] of [[1280, 800, 'light'], [1280, 800, 'dark'], [420, 800, 'light'], [390, 844, 'light'], [320, 640, 'dark']]) {
  test(`${width}px ${theme}: 도감·트레이너 카드·지방 허브가 원본 그림으로 꽉 차게 뜬다`, async ({ page }) => {
    const errors = await open(page, { width, height, theme });
    for (const [id, art, part] of SCREENS) {
      await page.evaluate((m) => window.__pkDebug.openMenu(m), id);
      const modal = page.locator('.pk-modal').first();
      await expect(modal.locator(part).first(), id).toBeVisible();
      const look = await inspect(modal);
      expect(look.broken, id).toEqual([]);
      expect(look.art, id).toContain(art);
      expect(look.over, id).toBeLessThanOrEqual(0);
      // Full bleed: any inset shows the screen's own colour, never the site's window behind it.
      if (look.padding !== '0px' && !look.stripes) expect(look.color, id).not.toMatch(/^(rgba\(0, 0, 0, 0\)|rgb\(255, 255, 255\))$/);
      expect(look.old, id).toBe(false);
      await page.locator('.pk-modal [data-pk-close]').first().click();
      await expect(page.locator('.pk-modal')).toHaveCount(0);
    }
    expect(errors).toEqual([]);
  });
}

test('트레이너 카드: 별은 업적 수만큼, 배지를 누르면 관장 정보, 기록은 열자마자 보인다', async ({ page }) => {
  const errors = await open(page, { width: 1280, height: 800, theme: 'light' });
  await page.evaluate(() => window.__pkDebug.openMenu('cards'));
  const modal = page.locator('.pk-modal').first();
  await expect(modal.locator('.pk-tcx')).toHaveClass(/is-star0/);
  await expect(modal).toContainText('12,340원');
  await expect(modal).toContainText('전당 등록 기록');
  await expect(modal.locator('.pk-badge-slot-btn.is-earned')).toHaveCount(3);
  const caption = modal.locator('.pk-tcx-caption');
  const before = await caption.textContent();
  await modal.locator('.pk-badge-slot-btn').first().click();
  await expect(caption).not.toHaveText(before);
  expect(errors).toEqual([]);
});

/** Puts one window on the page: `make(W, M, db, rs, createMon)` builds it (W = pt_windows.mjs, M = menus.mjs). */
const show = (page, make, arg) => page.evaluate(async ([code, arg]) => {
  document.querySelectorAll('.pk-modal-backdrop').forEach((n) => n.remove());
  const [W, M, { createMon }] = await Promise.all([import('../ui/pt_windows.mjs'), import('../ui/menus.mjs'), import('../engine/pokemon.mjs')]);
  const debug = window.__pkDebug, save = debug.getState();
  document.querySelector('.game-host').append(new Function(`return (${code})`)()({ W, M, db: debug.getDb(), rs: save.regions.sinnoh, save, createMon, arg }));
}, [make.toString(), arg]);

/** Changes the save, then opens a menu of the game. */
const openWith = (page, menu, patch) => page.evaluate(async ([menu, patch]) => {
  const save = window.__pkDebug.getState();
  Object.assign(save.regions.sinnoh, patch);
  await window.__pkDebug.setState(save);
  window.__pkDebug.openMenu(menu);
}, [menu, patch]);

test('타운맵: 지금 있는 곳부터 보이고, 소문 줄을 누르면 그곳이 골라지고, 조용한 소문은 한 줄 안내로만 남는다', async ({ page }) => {
  const errors = await open(page, { width: 390, height: 844, theme: 'light' });
  await page.mouse.move(2, 2);
  const map = page.locator('.pk-map-layer');
  const board = page.locator('.pk-tmap-leads');
  const words = page.locator('.pk-map-name, .pk-map-kind');
  await page.evaluate(() => window.__pkDebug.openMenu('map'));
  await expect(words.first()).toContainText('202번도로');
  await expect(words.nth(1)).toContainText('지금 있는 곳');
  await expect(page.locator('[data-pk-lead-waiting]')).toHaveCount(0);

  const lead = (id, mapId, state, more) => ({ stageId: id, mapId, titleKo: id, kind: 'legend', hintKo: '소문이 있어요', lockReasonKo: '', state, ...more });
  await page.evaluate(installMapSeat);
  const mount = (leads) => page.evaluate(async (told) => {
    const { renderTownMap } = await import('../ui/pt_windows.mjs');
    const host = document.querySelector('.game-host');
    host.replaceChildren();
    const rs = window.__pkDebug.getState().regions.sinnoh, db = window.__pkDebug.getDb();
    Object.assign(rs, { hms: ['fly'], badges: db.rules.badges.map((b) => b.id) });
    window.__seatMap((onWords) => renderTownMap(db, rs, { leads: told, onLead() {}, onFly() {}, onWords }), host);
  }, leads);
  const quiet = lead('b', 'LAKE_VERITY', 'locked', { quiet: true, lockReasonKo: '숨은 까닭' });
  await mount([quiet]);
  await expect(page.locator('[data-pk-lead-waiting]')).toHaveText('난천과 다시 겨뤄 이기면 전설의 포켓몬 소문이 들려와요');
  await expect(map.locator('.pk-tmap-mark')).toHaveCount(0);
  await expect(board).not.toContainText('숨은 까닭');

  await mount([lead('진실호수', 'LAKE_VERITY', 'open'), quiet]);
  await expect(board.locator('button.pk-tmap-lead')).toHaveCount(1);
  await expect(page.locator('[data-pk-lead-waiting]')).toHaveCount(1);
  await board.locator('button.pk-tmap-lead').click();
  await expect(words.first()).toHaveText('진실호수');
  expect(errors).toEqual([]);
});

test('클리어: 전당 창 첫 줄, 지방 표시, 모든 이야기를 마친 스토리 가이드', async ({ page }) => {
  const errors = await open(page, { width: 390, height: 844, theme: 'light' });
  const modal = page.locator('.pk-modal').first();
  await show(page, ({ W, db, rs }) => W.renderHallOfFameModal(db, rs, { onContinue() {}, onOpenRegions() {} }));
  await expect(modal.locator('.pk-win-clear')).toHaveText('신오지방 클리어!');
  await expect(modal).toContainText('전국 PC');
  await show(page, ({ M, db, save, rs }) => { rs.championCleared = true; return M.renderRegionHub(db.regions, save, { currentRegionId: 'sinnoh' }); });
  await expect(modal.locator('.pk-region-card').first().locator('.pk-hubx-title')).toContainText('클리어');
  await expect(modal).not.toContainText('전당 등록');
  await show(page, ({ W, db, rs }) => W.renderJourneyLog(db, rs, '', {}));
  await expect(modal.locator('.pk-win-goal')).toHaveText('모든 이야기를 마쳤다!');
  expect(errors).toEqual([]);
});

test('도감은 열린 항목의 줄이 목록에 보이는 채로 열리고, 하나만 찾으면 바로 열린다', async ({ page }) => {
  const errors = await open(page, { width: 1280, height: 800, theme: 'light' });
  await openWith(page, 'pokedex', { pokedexSeen: ['479'], pokedexCaught: [] });
  const dex = page.locator('[data-pk-modal="pokedex"]');
  await expect(dex.locator('.pk-dexx-entry')).toContainText('로토무');
  await expect(dex.locator('[data-pk-dex-key="479"]')).toBeInViewport({ ratio: 1 });
  await dex.locator('input[type="search"]').fill('럭시오');
  await expect(dex.locator('.pk-dexx-entry')).toContainText('럭시오');
  await dex.locator('input[type="search"]').fill('');
  await expect(dex.locator('[data-pk-dex-key="404"]')).toBeInViewport({ ratio: 1 });
  expect(errors).toEqual([]);
});

test('가방: 빈 주머니는 무엇이 들어가는지 말하고, 비전머신은 번호 순서, 하나뿐인 중요한 도구에는 수가 없다', async ({ page }) => {
  const errors = await open(page, { width: 390, height: 844, theme: 'light' });
  await openWith(page, 'bag', { bag: { 'town-map': 1, 'pp-up': 3 } });
  const bag = page.locator('[data-pk-modal="bag"]');
  const pocket = (id) => bag.locator(`[data-pk-bag-tab="${id}"]`).click();
  await pocket('balls');
  await expect(bag.locator('.pk-bagx-list')).toContainText('이 주머니는 비어 있어요.');
  await pocket('hms');
  const codes = (await bag.locator('.pk-bagx-name').allTextContents()).map((t) => t.slice(0, 4));
  expect(codes).toEqual([...codes].sort());
  await pocket('key');
  await expect(bag.locator('[data-pk-bag-peek="item:town-map"] .pk-bagx-count')).toHaveCount(0);
  await pocket('medicine');
  await bag.locator('[data-pk-bag-peek="item:pp-up"]').click();
  await bag.locator('[data-pk-bag-act="use"]').click();
  await bag.locator('.pk-ptc').first().click();
  await expect(bag.locator('.pk-ptp-ask')).toHaveText('어느 기술의 PP를 늘릴까요?');
  await expect(bag.locator('[data-pk-pp-up="0"] small')).toHaveText(/^PP \d+/);
  expect(errors).toEqual([]);
});

test('PC: 빈 전국 PC는 맡기는 법을 알려 주고, 한 쪽뿐이면 넘기는 단추가 꺼진다', async ({ page }) => {
  const errors = await open(page, { width: 390, height: 844, theme: 'light' });
  await openWith(page, 'pc', { championCleared: true });
  const pc = page.locator('[data-pk-modal="pc-box"]');
  await pc.locator('[data-pk-pc="multi"]').click();
  await expect(pc.locator('.pk-pcx-multi-n')).toHaveText('포켓몬을 골라 주세요');
  await pc.locator('[data-pk-pc="multi"]').click();
  await expect(pc.locator('.pk-pcx-nav').first()).toBeEnabled();
  await pc.locator('[data-pk-pc-mode="bank"]').click();
  await expect(pc.locator('.pk-pcx-lock')).toContainText('전국 PC가 비어 있어요');
  for (const nav of await pc.locator('.pk-pcx-nav').all()) await expect(nav).toBeDisabled();
  expect(errors).toEqual([]);
});

test('시설: 같은 말을 알림과 대사로 두 번 하지 않고, 창 높이는 탭을 바꿔도 줄지 않는다', async ({ page }) => {
  const errors = await open(page, { width: 390, height: 844, theme: 'light' });
  const modal = page.locator('.pk-modal').first();
  const line = modal.locator('.pk-ptp-say').first();
  const alone = async (text) => {
    await expect(line).toContainText(text);
    await expect(modal.locator('.pk-notice.is-on')).toHaveCount(0);
  };
  await show(page, ({ M, db, rs }) => { rs.massageStamp = ''; return M.renderMassageModal(db, rs, {}); });
  await modal.locator('.pk-fx-party button').first().click();
  await alone('기분이 좋아 보인다');
  await show(page, ({ M, db, rs }) => { rs.bag['skull-fossil'] = 1; return M.renderFossilModal(db, rs, {}); });
  await modal.locator('[data-pk-fossil-restore="skull-fossil"]').click();
  await alone('두개도스');
  await show(page, ({ M, db, rs }) => { rs.flowerClaimedStamp = ''; const ctx = { priceOf: () => 1, payFor: async ({ run }) => run(rs), persist() {}, updateHeader() {} }; return M.renderFlowerShopModal(db, rs, { ctx }); });
  await modal.locator('[data-pk-flower="free"]').click();
  await alone('받았다!');
  await show(page, ({ M, db, rs }) => {
    const [d, two] = [new Date(), (n) => String(n).padStart(2, '0')];
    rs.flowerClaimedStamp = `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
    return M.renderFlowerShopModal(db, rs, { ctx: { priceOf: () => 1 } });
  });
  await expect(line).toHaveText('어서 오세요! 천천히 둘러보세요.');
  // A second present, for a trainer with Shaymin: it waits on its own paper until it is taken.
  await show(page, ({ M, db, rs }) => {
    delete rs.bag.gracidea;
    rs.party[0] = { ...rs.party[0], key: '492' };
    return M.renderFlowerShopModal(db, rs, { ctx: { priceOf: () => 1, payFor: async ({ run }) => run(rs), persist() {}, updateHeader() {} } });
  });
  await expect(line).toContainText('그라시데아꽃을 드릴게요');
  const flower = modal.locator('[data-pk-flower="gracidea"]');
  await expect(flower).toHaveText('받는다 · 1 P');
  if (process.env.PK_SHOTS_DIR) await page.screenshot({ path: `${process.env.PK_SHOTS_DIR}/flower-390.png` });
  await flower.click();
  await expect(modal).toContainText('그라시데아꽃을 받았다!');
  await expect(flower).toHaveCount(0);

  await show(page, ({ M, db, rs }) => M.renderDaycareModal(db, rs, {}));
  await modal.locator('[data-pk-dc="deposit"]').first().click();
  await expect(modal.locator('[data-pk-dc="deposit"]')).toHaveText(['그만두다', '맡긴다']);
  await modal.locator('.pk-fx-party button').first().click();
  await alone('잘 맡아 두마');

  await show(page, ({ M, db, rs }) => M.renderPokemonCenter(db, rs, ['poke-ball', 'great-ball', 'ultra-ball', 'potion', 'super-potion', 'hyper-potion', 'antidote'],
    { getPoints: () => 50, onHeal() {}, onBuy() {}, onSell() {} }));
  const tab = (i) => modal.locator('.pk-center-tabs button').nth(i);
  await tab(1).click();
  const top = async () => Math.round((await tab(0).boundingBox()).y);
  const at = await expect.poll(top).toBeGreaterThan(0).then(top);
  for (const i of [2, 0, 1]) {
    await tab(i).click();
    expect(await top()).toBe(at);
  }
  expect(errors).toEqual([]);
});
