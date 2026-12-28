import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { buyMachine, machineCatalog, teachMachine } from '../../public/v2/games/pokemon/engine/machines.mjs';

/** Opens a place of the board: a button of its own, or an entry of the group that holds it (`마을 시설`, `야외 활동`). */
async function openPlace(page, id) {
  const button = page.locator(`[data-pk-facility="${id}"], [data-pk-hub-holds~="${id}"]`).first();
  await button.click();
  if (await button.getAttribute('data-pk-hub-group')) await page.locator(`.pk-hub-menu [data-pk-facility="${id}"]`).click();
}

const db = Object.fromEntries(['pokedex', 'moves'].map(name =>
  [name, JSON.parse(readFileSync(new URL('../../public/v2/games/pokemon/data/' + name + '.json', import.meta.url)))]));

test('기술머신은 한 번만 사고, 몇 번을 가르쳐도 가방에 남는다', () => {
  const mon = { key: '133', moves: [] };
  const rs = { money: 5000, party: [mon], bag: {} };
  expect(machineCatalog(db).size).toBe(297);
  expect(buyMachine(db, rs, 'splash').ok).toBe(false);
  expect(teachMachine(db, rs, mon, 'dig').ok).toBe(false);
  expect(buyMachine(db, rs, 'dig').ok).toBe(true);
  expect(buyMachine(db, rs, 'dig')).toEqual({ ok: false, reason: '이미 가지고 있는 기술머신이에요.' });
  expect(rs.money).toBe(3000);
  expect(buyMachine(db, { money: 1999, bag: {} }, 'dig').reason).toBe('돈이 모자라요.');
  const teach = () => teachMachine(db, rs, mon, 'dig').ok;
  mon.isEgg = true;
  expect(teach()).toBe(false);
  mon.isEgg = false;
  rs.activeBattle = {};
  expect(teach()).toBe(false);
  rs.activeBattle = null;
  mon.key = '129';
  expect(teach()).toBe(false);
  mon.key = '133';
  mon.moves = [{ slug: 'dig' }];
  expect(teach()).toBe(false);
  expect(rs.bag['tm-dig']).toBe(1);
  mon.moves = [];
  expect(teach()).toBe(true);
  expect(mon.moves[0].slug).toBe('dig');
  expect(rs.bag).toEqual({ 'tm-dig': 1 });
  // The next one learns from the same machine; a save from before may hold several, and keeps them.
  const other = { key: '133', moves: [] };
  rs.party.push(other);
  rs.bag['tm-dig'] = 3;
  expect(teachMachine(db, rs, other, 'dig').ok).toBe(true);
  expect(rs.bag).toEqual({ 'tm-dig': 3 });
});

async function game(page) {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`http://127.0.0.1:${process.env.PK_PORT || '4173'}/v2/games/pokemon/data/regions.json`);
  await page.addStyleTag({ url: '/v2/style.css' });
  await page.evaluate(async () => {
    window.__pkFastAnim = true;
    document.body.innerHTML = '<div class="game-host"></div><div id="toast" hidden>사이트 알림</div>';
    const { mount } = await import('../main.mjs');
    const { createMon } = await import('../engine/pokemon.mjs');
    await mount(document.querySelector('.game-host'), {
      store: { key: 'dc-game:pokemon:comfort-test', set() {} }, points: { balance: () => 50, spend: () => true },
    });
    const debug = window.__pkDebug, save = debug.getState();
    save.currentRegion = 'sinnoh';
    const stageId = 'ch06_veilstone_gym';
    Object.assign(save.regions.sinnoh, {
      started: true, stageId, completedStages: [stageId], money: 4000, bag: {},
      stageProgress: { dialogueIdx: 100, afterDialogueIdx: 100, trainerIdx: 100, bossDone: true, rivalDone: true },
      pokedexSeen: ['133', '399'], pokedexCaught: ['133'],
      party: [createMon(debug.getDb(), '133', 20, { shiny: true, moves: ['growl', 'tackle', 'tail-whip', 'swift'] }),
        createMon(debug.getDb(), '129', 7, { shiny: false })],
    });
    await debug.setState(save);
  });
}
const shot = async (page, name) => {
  if (process.env.PK_SHOTS_DIR) await page.screenshot({ path: process.env.PK_SHOTS_DIR + '/' + name + '.png' });
};

test('장막백화점에서 구매, 가방에서 기술 교체 취소와 학습, 모바일 알림 및 저장', async ({ page }) => {
  await game(page);
  const tm = page.locator('[data-pk-tm="dig"]'); // the row itself is pressed; the buy button is in the window below
  await openPlace(page, 'dept_store');
  await page.locator('[data-pk-floor="3F"]').click();
  await page.getByRole('tab', { name: '기술머신', exact: true }).click();
  await page.getByLabel('기술머신 검색').fill('구멍파기');
  await tm.click();
  await expect(page.locator('.pk-shopx-detail:visible')).toContainText('이브이');
  await shot(page, 'tm-store');
  await page.locator('[data-pk-buy-tm="dig"]').click();
  const note = page.locator('.pk-notice.is-on');
  await expect(note).toContainText('구멍파기 기술머신을 샀어요. 몇 번이든 가르칠 수 있어요.');
  await note.click();
  await expect(note).toBeHidden();
  await page.locator('.pk-close-btn').first().click();
  await page.evaluate(() => window.__pkDebug.openMenu('bag'));
  await page.locator('[data-pk-bag-tab="tms"]').click();
  const teach = async () => {
    await page.locator('[data-pk-bag-peek="tm:dig"]').click();
    await page.locator('[data-pk-bag-act="teach"]').click();
  };
  await teach();
  const targets = page.locator('.pk-target-card');
  await expect(targets.nth(1)).toBeDisabled();
  await expect(targets.first().locator('.pk-pt-shiny')).toBeVisible();
  await shot(page, 'tm-bag');
  await targets.first().click();
  // Giving the move up is asked once more: the button, × and Escape all go through the question.
  const learn = page.locator('[data-pk-modal="move-learn"]');
  const sure = learn.getByRole('group', { name: '배우지 않기' });
  await learn.getByRole('button', { name: '배우지 않기' }).click();
  await expect(sure).toContainText('정말 구멍파기를 배우지 않을까요?');
  await shot(page, 'tm-skip-ask');
  await sure.getByRole('button', { name: '다시 고른다' }).click();
  await expect(sure).toHaveCount(0);
  await learn.locator('[data-pk-close]').click();
  await expect(sure).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(sure).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(sure).toBeVisible();
  await expect(learn.locator('.is-pick')).toHaveCount(4);
  await sure.getByRole('button', { name: '배우지 않는다' }).click();
  await expect(learn).toHaveCount(0);
  await expect(page.locator('[data-pk-tm="dig"]')).toHaveText(/^구멍파기(?!.*×)/); // no amount: it is there for good
  await teach();
  await targets.first().click();
  await page.evaluate(() => { window.__pkFastAnim = false; });
  await page.locator('.is-pick').first().click();
  // The "1, 2, 3… 짠!" scene tells it, so no alert repeats it in the bag.
  const scene = page.locator('[data-pk-learn]');
  await expect(scene).toContainText('잊었다!');
  await scene.click();
  await expect(scene).toContainText('구멍파기를 배웠다!');
  await expect(scene).toHaveClass(/is-ready/);
  await shot(page, 'tm-scene');
  await scene.click();
  await expect(page.locator('[data-pk-modal="bag"]')).toBeVisible();
  await expect(page.locator('[data-pk-modal="bag"] .pk-alert')).toBeHidden();
  await expect(page.locator('[data-pk-tm="dig"]')).toHaveCount(1);
  const rs = await page.evaluate(async () => {
    const { loadSave } = await import('../engine/state.mjs');
    return (await loadSave({ store: { key: 'dc-game:pokemon:comfort-test' } })).regions.sinnoh;
  });
  expect(rs.money).toBe(2000);
  expect(rs.bag['tm-dig']).toBe(1);
  expect(rs.party[0].moves[0].slug).toBe('dig');
});

test('도감은 못 만난 종도 획득처를 보여 주고, 이로치는 발견한 종만 표시', async ({ page }) => {
  await game(page);
  await page.evaluate(() => window.__pkDebug.openMenu('pokedex'));
  const place = page.locator('.pk-dexx-habitat');
  await page.locator('[data-pk-dex-key="387"]').click();
  await expect(place).toContainText('첫 파트너');
  await expect(page.locator('[data-pk-dex="shiny"]')).toHaveCount(0);
  await page.locator('[data-pk-dex-key="399"]').click();
  await expect(place).toContainText('202번도로');
  await expect(page.locator('[data-pk-dex="shiny"]')).toHaveCount(0);
  await shot(page, 'dex-area');
  await page.locator('[data-pk-dex-key="133"]').click();
  await page.locator('[data-pk-dex="shiny"]').click();
  await expect(page.locator('.pk-dexx-big')).toHaveAttribute('src', /133_shiny.png/);
  await shot(page, 'dex-shiny');
});
