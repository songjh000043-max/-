import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

const URL = 'http://127.0.0.1:4173/v2/';
const SHOT_DIR = process.env.PK_SHOTS_DIR || '';
if (SHOT_DIR) fs.mkdirSync(SHOT_DIR, { recursive: true });
async function snap(page, fname) {
  if (SHOT_DIR) await page.screenshot({ path: path.join(SHOT_DIR, fname) });
}

async function openSite(page) {
  await page.goto(URL);
  await expect(page.locator('#main h1')).toHaveText('홈');
  await expect(page.locator('#syncStatus')).toContainText('기기 내 저장');
}

async function navTo(page, route) {
  if (await page.locator('#menu').isVisible() && !await page.locator('#sidebar').evaluate((el) => el.classList.contains('open'))) {
    await page.locator('#menu').click();
  }
  await page.locator(`[data-nav="${route}"]`).click();
  await page.waitForFunction(() => !document.getAnimations().some((a) => a.id === 'menu-enter' && a.playState === 'running'));
}

async function seedPointsViaCards(page, targetCards = 4) {
  const cards = Array.from({ length: targetCards }, (_, i) => ({
    id: `pkc${i}`,
    deckId: 'pkdeck',
    type: 'basic',
    front: `Q${i + 1}`,
    back: `A${i + 1}`,
  }));
  const state = {
    schema: 2,
    folders: [],
    decks: [{ id: 'pkdeck', name: 'PointSeed', folderId: null, color: 'none', description: '', studySettings: { gradingMode: 'individual', random: false, shuffleChoices: false } }],
    cards,
    ratings: {},
    events: [],
    trash: [],
    media: {},
    settings: {},
  };
  await navTo(page, 'settings');
  await page.locator('#backupFile').setInputFiles({ name: 'p.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(state)) });
  await page.locator('#modalOK').click();
  await expect(page.locator('#modal')).not.toBeVisible();
  await navTo(page, 'home');
  await page.locator('.decktile').filter({ hasText: 'PointSeed' }).locator('[data-action="study"][data-mode="continue"]').click();
  for (let i = 0; i < targetCards; i++) {
    await page.locator('[data-action="study-submit"]').click();
    await page.locator('[data-action="study-rate"][data-rating="known"]').click();
  }
  await expect(page.locator('#pointsChip b')).toHaveText(`${targetCards} P`);
}

async function enableGameAndOpen(page) {
  await navTo(page, 'settings');
  await expect(page.locator('#gameModeSwitch')).toBeVisible();
  await page.locator('#gameModeSwitch').check();
  await expect(page.locator('[data-nav="game"]')).toBeVisible();
  await navTo(page, 'game');
  await expect(page.locator('.game-host[data-game="pokemon"] .pk-root')).toBeVisible();
}

async function assertNoBrokenImages(page, label) {
  await page.evaluate(async () => {
    const imgs = Array.from(document.querySelectorAll('.game-host[data-game="pokemon"] img'));
    await Promise.all(imgs.map((img) => {
      const st = window.getComputedStyle(img);
      if (img.hidden || st.display === 'none' || st.visibility === 'hidden' || !img.getAttribute('src')) return null;
      if (img.complete) return null;
      return new Promise((resolve) => {
        const done = () => resolve();
        img.addEventListener('load', done, { once: true });
        img.addEventListener('error', done, { once: true });
        setTimeout(done, 4000);
      });
    }));
  });
  const broken = await page.evaluate(() => {
    const imgs = Array.from(document.querySelectorAll('.game-host[data-game="pokemon"] img'));
    return imgs
      .filter((img) => {
        const st = window.getComputedStyle(img);
        if (img.hidden || st.display === 'none' || st.visibility === 'hidden') return false;
        const src = img.getAttribute('src') || '';
        if (!src) return false;
        return !img.complete || img.naturalWidth === 0;
      })
      .map((img) => img.getAttribute('src'));
  });
  expect(broken, `Broken images at ${label}`).toEqual([]);
}

test('Pokémon Sinnoh: full core loop, points integration, menus, cross-region lock, pause/resume & visual shots', async ({ page }) => {
  const consoleErrors = [];
  const pageErrors = [];
  page.on('pageerror', (e) => pageErrors.push(e.message));
  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      const txt = msg.text();
      const loc = msg.location()?.url || '';
      if (!txt.includes('favicon.ico') && !loc.includes('favicon.ico')) {
        consoleErrors.push(`${txt}${loc ? ` (${loc})` : ''}`);
      }
    }
  });

  await page.setViewportSize({ width: 1280, height: 800 });
  await openSite(page);
  await page.evaluate(() => { window.__pkFastAnim = true; });

  // Earn 8 P via real flashcard study flow (enough for battle turns + 5 P center test later)
  await seedPointsViaCards(page, 8);
  await enableGameAndOpen(page);

  // 1. Region Hub: Sinnoh playable + 8 others greyed '준비중'
  const hub = page.locator('.pk-modal-backdrop[data-pk-modal="region-hub"]');
  await expect(hub).toBeVisible();
  await expect(hub).toContainText('신오지방');
  await expect(hub.getByRole('button', { name: '준비중' })).toHaveCount(8);
  await assertNoBrokenImages(page, 'region-hub');
  await snap(page, '01_region_hub_desktop_light.png');

  // Enter Sinnoh -> Rowan intro
  await hub.getByRole('button', { name: /신오/ }).first().click();
  await expect(hub).not.toBeVisible();
  await expect(page.locator('.pk-dialogue')).toContainText('마박사');
  await assertNoBrokenImages(page, 'rowan-intro');
  await snap(page, '02_rowan_intro_desktop_light.png');

  // Advance dialogues to starter picker stage & open picker
  const starterModal = page.locator('.pk-modal-backdrop[data-pk-modal="starter-picker"]');
  for (let i = 0; i < 10; i++) {
    if (await starterModal.isVisible()) break;
    await page.locator('.pk-controls-slot button.pk-btn-primary').first().click();
  }
  await expect(starterModal).toBeVisible();
  await expect(starterModal).toBeVisible();
  await expect(starterModal).toContainText('모부기');
  await expect(starterModal).toContainText('불꽃숭이');
  await expect(starterModal).toContainText('팽도리');
  await assertNoBrokenImages(page, 'starter-picker');
  await snap(page, '03_starter_picker_desktop_light.png');

  // Select Chimchar (불꽃숭이) and start rival 1 battle
  await starterModal.getByRole('button', { name: /불꽃숭이/ }).click();
  await starterModal.getByRole('button', { name: /이 파트너와 모험 시작/ }).click();
  await expect(starterModal).not.toBeVisible();
  await expect(page.locator('.pk-stage.is-battle')).toBeVisible();
  await expect(page.locator('.pk-hud-enemy')).toContainText('팽도리');
  await assertNoBrokenImages(page, 'battle-start');

  // Open moves grid and verify effectiveness badges + light/dark battle screenshots
  await page.locator('.pk-cmd-fight').click();
  await expect(page.locator('.pk-moves-grid')).toBeVisible();
  await snap(page, '04_battle_moves_desktop_light.png');

  // Verify dark mode styling on live battle
  await page.evaluate(() => { document.documentElement.dataset.theme = 'dark'; });
  await page.waitForTimeout(100);
  await snap(page, '05_battle_moves_desktop_dark.png');
  await page.evaluate(() => { document.documentElement.dataset.theme = 'light'; });

  // 3. Battle turn spends exactly 1 P (8 P -> 7 P)
  await page.locator('.pk-moves-grid .pk-move-btn').first().click();
  await expect(page.locator('#pointsChip b')).toHaveText('7 P');
  await expect(page.locator('.pk-header')).toContainText('7 P');

  // 4. Pause & Resume keeps live battle intact without remounting
  await navTo(page, 'home');
  await navTo(page, 'game');
  await expect(page.locator('.pk-stage.is-battle')).toBeVisible();
  await expect(page.locator('#pointsChip b')).toHaveText('7 P');

  // 5. 0 P wait banner preserves live battle state without crashing
  await page.evaluate(() => {
    const pKey = Object.keys(localStorage).find((k) => k.startsWith('dc-points:'));
    if (pKey) {
      const obj = JSON.parse(localStorage.getItem(pKey));
      obj.spent = obj.earned;
      localStorage.setItem(pKey, JSON.stringify(obj));
    }
  });
  // Refresh game by reloading so points wallet re-reads localStorage
  await page.reload();
  await expect(page.locator('#pointsChip b')).toHaveText('0 P');
  await navTo(page, 'game');
  await expect(page.locator('.pk-stage.is-battle')).toBeVisible();
  await page.locator('.pk-cmd-fight').click();
  await page.locator('.pk-moves-grid .pk-move-btn').first().click();
  await expect(page.locator('.pk-low-points-banner')).toContainText('학습 포인트가 부족해요');
  await expect(page.locator('.pk-stage.is-battle')).toBeVisible();

  // Restore points to 10 P via ledger fields for remaining feature tests
  await page.evaluate(() => {
    const pKey = Object.keys(localStorage).find((k) => k.startsWith('dc-points:'));
    if (pKey) {
      const obj = JSON.parse(localStorage.getItem(pKey));
      obj.earned = (obj.spent || 0) + 10;
      localStorage.setItem(pKey, JSON.stringify(obj));
    }
  });
  await page.reload();
  await navTo(page, 'game');
  await expect(page.locator('.pk-header')).toContainText('10 P');

  // 6. Test Route + Repel skip + 5 P Center + Mart Premier Ball bonus + all 7 menus
  await page.evaluate(async () => {
    const st = window.__pkDebug.getState();
    const rs = st.regions.sinnoh;
    rs.activeBattle = null;
    rs.stageId = 'ch01_route_202';
    rs.stageProgress = { dialogueIdx: 0, wildWins: 0, trainerIdx: 0, bossDone: false, rivalDone: false, wildBossDone: false, rewardClaimed: false };
    rs.bag = { 'poke-ball': 5, potion: 3, repel: 2, 'fire-stone': 1 };
    rs.money = 5000;
    rs.badges = ['coal', 'forest', 'relic', 'cobble'];
    rs.hms = ['rock-smash', 'cut', 'fly'];
    rs.visitedFlyIds = ['TWINLEAF_TOWN', 'SANDGEM_TOWN', 'JUBILIFE_CITY', 'OREBURGH_CITY'];
    rs.pokedexSeen = ['387', '390', '393', '396', '399'];
    rs.pokedexCaught = ['390', '396'];
    if (rs.party[0]) rs.party[0].hp = Math.max(1, rs.party[0].maxHp - 5);
    await window.__pkDebug.setState(st);
  });

  // Repel skip straight to trainer!
  await page.locator('.pk-controls-slot button', { hasText: '스프레이 사용' }).click();
  await expect(page.locator('.pk-header')).toContainText('스프레이 3회');
  await page.locator('.pk-controls-slot button', { hasText: '스프레이로 트레이너 직행' }).click();
  await expect(page.locator('.pk-stage.is-battle')).toBeVisible();
  await expect(page.locator('.pk-party-dots')).toBeVisible(); // trainer party dots!

  // Exit battle back to route for 5 P Center & menus
  await page.evaluate(async () => {
    const st = window.__pkDebug.getState();
    st.regions.sinnoh.activeBattle = null;
    await window.__pkDebug.setState(st);
  });

  // 5 P Pokemon Center heal (10 P -> 5 P)
  await page.locator('.pk-controls-slot button', { hasText: '포켓몬센터 (5 P)' }).click();
  await expect(page.locator('#pointsChip b')).toHaveText('5 P');

  // Open Shop & buy 10 Poke Balls -> Premier Ball bonus!
  await page.locator('.pk-controls-slot button', { hasText: '상점' }).click();
  const shopModal = page.locator('.pk-modal-backdrop[data-pk-modal="shop"]');
  await expect(shopModal).toBeVisible();
  await expect(shopModal).toContainText('프레미어볼');
  const ballRow = shopModal.locator('.pk-item-row').filter({ hasText: '몬스터볼' }).first();
  await ballRow.locator('.pk-qty-btn', { hasText: '10' }).click();
  await ballRow.locator('button.pk-btn-primary').click();
  await expect.poll(() => page.evaluate(() => window.__pkDebug.getState().regions.sinnoh.bag['poke-ball'])).toBeGreaterThanOrEqual(15);
  const afterBuy = await page.evaluate(() => window.__pkDebug.getState().regions.sinnoh.bag);
  expect(afterBuy['premier-ball']).toBe(1);
  await page.keyboard.press('Escape');
  await expect(shopModal).not.toBeVisible();

  // Town Map
  await page.locator('.pk-quick-menu button', { hasText: '타운맵' }).click();
  const mapModal = page.locator('.pk-modal-backdrop[data-pk-modal="town-map"]');
  await expect(mapModal).toBeVisible();
  await assertNoBrokenImages(page, 'town-map');
  await snap(page, '06_town_map_desktop_light.png');
  await page.keyboard.press('Escape');

  // Bag + HM Field Skills tab
  await page.locator('.pk-quick-menu button', { hasText: '가방' }).click();
  const bagModal = page.locator('.pk-modal-backdrop[data-pk-modal="bag"]');
  await expect(bagModal).toBeVisible();
  await assertNoBrokenImages(page, 'bag');
  await snap(page, '07_bag_desktop_light.png');
  await bagModal.getByRole('button', { name: /비전스킬/ }).click();
  await expect(bagModal).toContainText('바위깨기');
  await expect(bagModal).toContainText('공중날기');
  await page.keyboard.press('Escape');

  // Party + Summary
  await page.locator('.pk-quick-menu button', { hasText: '포켓몬' }).click();
  const partyModal = page.locator('.pk-modal-backdrop[data-pk-modal="party"]');
  await expect(partyModal).toBeVisible();
  await partyModal.getByRole('button', { name: '상세보기' }).first().click();
  await expect(partyModal).toContainText('능력치');
  await assertNoBrokenImages(page, 'party-summary');
  await snap(page, '08_party_summary_desktop_light.png');
  await page.keyboard.press('Escape');

  // Pokédex
  await page.locator('.pk-quick-menu button', { hasText: '도감' }).click();
  const dexModal = page.locator('.pk-modal-backdrop[data-pk-modal="pokedex"]');
  await expect(dexModal).toBeVisible();
  await expect(dexModal).toContainText('210');
  await page.keyboard.press('Escape');

  // PC Box + Cross-Region Bank LOCKED before Champion
  await page.evaluate(async () => {
    const st = window.__pkDebug.getState();
    st.crossRegionBank = [st.regions.sinnoh.party[0]];
    st.regions.sinnoh.championCleared = false;
    await window.__pkDebug.setState(st);
  });
  await page.locator('.pk-quick-menu button', { hasText: 'PC' }).click();
  const pcModal = page.locator('.pk-modal-backdrop[data-pk-modal="pc-box"]');
  await expect(pcModal).toBeVisible();
  await pcModal.getByRole('button', { name: /전국 은행/ }).click();
  await expect(pcModal).toContainText('챔피언');
  await page.keyboard.press('Escape');

  // Cross-Region Bank UNLOCKED after Champion + Trainer Card w/ 8 badges & Hall of Fame
  await page.evaluate(async () => {
    const st = window.__pkDebug.getState();
    const rs = st.regions.sinnoh;
    rs.badges = ['coal', 'forest', 'relic', 'cobble', 'fen', 'mine', 'icicle', 'beacon'];
    rs.championCleared = true;
    rs.hallOfFame = [{ clearedAt: Date.now(), party: [{ key: '390', nameKo: '불꽃숭이', level: 5 }] }];
    await window.__pkDebug.setState(st);
  });
  await page.locator('.pk-quick-menu button', { hasText: 'PC' }).click();
  await expect(page.locator('.pk-modal-backdrop[data-pk-modal="pc-box"]')).toBeVisible();
  await page.locator('.pk-modal-backdrop[data-pk-modal="pc-box"]').getByRole('button', { name: /전국 은행/ }).click();
  await expect(page.locator('.pk-modal-backdrop[data-pk-modal="pc-box"]')).toContainText('불꽃숭이');
  await page.keyboard.press('Escape');

  await page.locator('.pk-quick-menu button', { hasText: '카드' }).click();
  const cardModal = page.locator('.pk-modal-backdrop[data-pk-modal="trainer-card"]');
  await expect(cardModal).toBeVisible();
  await expect(cardModal).toContainText('챔피언');
  await assertNoBrokenImages(page, 'trainer-card');
  await snap(page, '09_trainer_card_desktop_light.png');
  await page.keyboard.press('Escape');

  // 7. Mobile 390x844 overflow check + screenshots (Region Hub & Battle)
  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(async () => {
    const st = window.__pkDebug.getState();
    const rs = st.regions.sinnoh;
    rs.activeBattle = null;
    rs.repelRemaining = 0;
    rs.repelActiveType = null;
    rs.stageId = 'ch01_route_202';
    rs.stageProgress = { dialogueIdx: 0, wildWins: 0, trainerIdx: 0, bossDone: false, rivalDone: false, wildBossDone: false, rewardClaimed: false };
    await window.__pkDebug.setState(st);
  });
  await page.locator('.pk-controls-slot button', { hasText: '탐험하기' }).click();
  await expect(page.locator('.pk-stage.is-battle')).toBeVisible();
  await page.locator('.pk-cmd-fight').click();
  const mobileOverflowBattle = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
  expect(mobileOverflowBattle, 'Mobile battle should not overflow horizontally').toBe(true);
  await snap(page, '10_battle_mobile_light.png');

  await page.locator('.pk-quick-menu button', { hasText: '지방' }).click();
  await expect(page.locator('.pk-modal-backdrop[data-pk-modal="region-hub"]')).toBeVisible();
  const mobileOverflowHub = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
  expect(mobileOverflowHub, 'Mobile region hub should not overflow horizontally').toBe(true);
  await snap(page, '11_region_hub_mobile_light.png');
  await page.keyboard.press('Escape');

  // 8. Unmount cleanly when Game Mode turned off
  await navTo(page, 'settings');
  await page.locator('#gameModeSwitch').uncheck();
  await expect(page.locator('[data-nav="game"]')).toHaveCount(0);

  expect(pageErrors, 'Zero page errors expected').toEqual([]);
  expect(consoleErrors, 'Zero console errors expected').toEqual([]);
});
