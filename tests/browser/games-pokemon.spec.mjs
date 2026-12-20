import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

test.use({ actionTimeout: 8000 });

const URL = 'http://127.0.0.1:4173/v2/';
const SHOT_DIR = process.env.PK_SHOTS_DIR || '';
if (SHOT_DIR) fs.mkdirSync(SHOT_DIR, { recursive: true });
async function snap(page, fname) {
  if (!SHOT_DIR) return;
  const toast = page.locator('#toast');
  if (await toast.isVisible()) {
    await toast.evaluate((el) => el.click());
    await expect(toast).toBeHidden();
  }
  await page.screenshot({ path: path.join(SHOT_DIR, fname), animations: 'disabled' });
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

async function seedCards(page, targetCards) {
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
}

async function studyCards(page, targetCards) {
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
      consoleErrors.push(`${txt}${loc ? ` (${loc})` : ''}`);
    }
  });

  await page.addInitScript(() => {
    // The local static server has no /favicon.ico. Use the site's bundled icon
    // so Chromium doesn't emit an unrelated 404 and all console errors count.
    document.addEventListener('DOMContentLoaded', () => {
      const icon = document.createElement('link');
      icon.rel = 'icon';
      icon.href = '/icons/icon-192.png';
      document.head.append(icon);
    }, { once: true });
    document.addEventListener('error', (e) => {
      if (e.target instanceof HTMLImageElement && e.target.closest('.game-host')) {
        console.error('Game image failed to load', e.target.src);
      }
    }, true);
  });
  await page.setViewportSize({ width: 1280, height: 800 });
  await openSite(page);
  await page.evaluate(() => { window.__pkFastAnim = true; });

  // Spend the first point in battle, then earn the rest by resuming this deck.
  await seedCards(page, 14);
  await studyCards(page, 1);
  await enableGameAndOpen(page);

  // 1. Region Hub: Sinnoh playable + 8 others greyed '준비중'
  const hub = page.locator('.pk-modal-backdrop[data-pk-modal="region-hub"]');
  await expect(hub).toBeVisible();
  await expect(hub).toContainText('신오지방');
  await expect(hub.getByRole('button', { name: '준비중' })).toHaveCount(8);
  await assertNoBrokenImages(page, 'region-hub');

  // Enter Sinnoh -> Rowan intro
  await hub.getByRole('button', { name: /신오/ }).first().click();
  await expect(hub).not.toBeVisible();
  await expect(page.locator('.pk-dialogue')).toContainText('마박사');
  await assertNoBrokenImages(page, 'rowan-intro');

  const dialogue = page.locator('.pk-dialogue');
  const controls = page.locator('.pk-controls-slot');
  const skip = dialogue.getByRole('button', { name: '이 장면 건너뛰기' });
  const choices = controls.locator('.pk-btn-choice');
  const next = controls.locator('button.pk-btn-primary');
  const region = () => page.evaluate(() => window.__pkDebug.getState().regions.sinnoh);
  await expect(controls.getByRole('button', { name: /계속/ })).toHaveCount(0);
  await page.setViewportSize({ width: 320, height: 844 });
  const initialHeight = (await dialogue.boundingBox()).height;
  const lineCounts = new Set();
  const dialogueLines = () => dialogue.locator('.pk-dialogue-text').evaluate((el) => {
    const range = document.createRange();
    range.selectNodeContents(el);
    return new Set([...range.getClientRects()].map(({ top }) => Math.round(top))).size;
  });
  for (let i = 0; i < 8; i++) {
    lineCounts.add(await dialogueLines());
    await dialogue.click();
    expect((await dialogue.boundingBox()).height).toBeCloseTo(initialHeight, 0);
  }
  await expect(dialogue).toContainText('특집 방송');
  lineCounts.add(await dialogueLines());
  expect((await dialogue.boundingBox()).height).toBeCloseTo(initialHeight, 0);
  expect([...lineCounts].sort()).toEqual([1, 2]);
  await expect(page.locator('.pk-stage img[src*="rowan"]:visible')).toHaveCount(0);
  await page.setViewportSize({ width: 1280, height: 800 });
  await snap(page, '02_scene_cut_tv.png');

  async function setStage(stageId, dialogueIdx = 0, progress = {}) {
    await page.evaluate(async ({ stageId, dialogueIdx, progress }) => {
      const debug = window.__pkDebug;
      const save = debug.getState();
      Object.assign(save.regions.sinnoh, { stageId, activeBattle: null, stageProgress: { dialogueIdx, ...progress } });
      await debug.setState(save);
    }, { stageId, dialogueIdx, progress });
  }

  await skip.click();
  await expect(dialogue).not.toContainText('특집 방송');
  await setStage('ch01_starter_pick');
  await skip.click();
  await choices.filter({ hasText: '잘 모르겠어요' }).click();
  await dialogue.click();
  await dialogue.click();
  await expect(choices).toHaveCount(2);
  await choices.filter({ hasText: '진심으로 좋아해요' }).click();
  await dialogue.click();
  await dialogue.click();
  await skip.click();
  const starterModal = page.locator('.pk-modal-backdrop[data-pk-modal="starter-picker"]');
  await controls.getByRole('button', { name: '파트너 선택하기' }).click();
  await expect(starterModal).toBeVisible();
  await expect(starterModal).toContainText('모부기');
  await expect(starterModal).toContainText('불꽃숭이');
  await expect(starterModal).toContainText('팽도리');
  await assertNoBrokenImages(page, 'starter-picker');

  // Select Chimchar (불꽃숭이) and start rival 1 battle
  await starterModal.getByRole('button', { name: /여자 주인공/ }).click();
  await starterModal.getByLabel('주인공 이름').fill('재효');
  await starterModal.getByRole('button', { name: /불꽃숭이/ }).click();
  await starterModal.getByRole('button', { name: /이 파트너와 모험 시작/ }).click();
  await expect(starterModal).not.toBeVisible();
  await expect(page.locator('.pk-stage.is-battle')).toBeVisible();
  await expect(page.locator('.pk-hud-enemy')).toContainText('팽도리');
  await assertNoBrokenImages(page, 'battle-start');

  // Open the moves grid and verify it remains visible in both themes.
  await page.locator('.pk-cmd-fight').click();
  await expect(page.locator('.pk-moves-grid')).toBeVisible();

  // Verify dark mode styling on live battle
  await page.evaluate(() => { document.documentElement.dataset.theme = 'dark'; });
  await expect(page.locator('.pk-moves-grid')).toBeVisible();
  await page.evaluate(() => { document.documentElement.dataset.theme = 'light'; });

  // 3. Battle turn spends exactly 1 P (1 P -> 0 P)
  await page.locator('.pk-moves-grid .pk-move-btn').first().click();
  await expect(page.locator('#pointsChip b')).toHaveText('0 P');
  await expect(page.locator('.pk-header')).toContainText('0 P');

  // 4. Pause & Resume keeps live battle intact without remounting
  await navTo(page, 'home');
  await navTo(page, 'game');
  await expect(page.locator('.pk-stage.is-battle')).toBeVisible();
  await expect(page.locator('#pointsChip b')).toHaveText('0 P');

  // 5. Reload the saved battle. No point means no turn or HP change.
  const savedBattle = (await region()).activeBattle;
  await page.reload();
  await page.evaluate(() => { window.__pkFastAnim = true; });
  await navTo(page, 'game');
  await expect(page.locator('.pk-stage.is-battle')).toBeVisible();
  await page.locator('.pk-cmd-fight').click();
  await page.locator('.pk-moves-grid .pk-move-btn').first().click();
  await expect(page.locator('.pk-low-points-banner')).toContainText('학습 포인트가 부족해요');
  expect((await region()).activeBattle).toEqual(savedBattle);
  await navTo(page, 'home');
  await page.locator('.decktile').filter({ hasText: 'PointSeed' }).locator('[data-action="study"][data-mode="continue"]').click();
  const embedded = page.locator('#studyGameSlot .pk-root');
  await expect(embedded).toBeVisible();
  const gameRoot = await embedded.elementHandle();
  const resize = page.getByRole('separator', { name: '게임창 크기 조절' });
  const widthBefore = await resize.getAttribute('aria-valuenow');
  await resize.press('ArrowLeft');
  await expect(resize).not.toHaveAttribute('aria-valuenow', widthBefore);
  await page.getByRole('button', { name: '게임창 숨기기' }).click();
  await expect(embedded).toBeHidden();
  await page.getByRole('button', { name: '게임창 보이기' }).click();
  await expect(embedded).toBeVisible();
  await snap(page, '01_split_study_game.png');
  for (let i = 0; i < 11; i++) {
    await page.locator('[data-action="study-submit"]').click();
    await page.locator('[data-action="study-rate"][data-rating="known"]').click();
    if (i === 0) expect(await embedded.evaluate((root, original) => root === original, gameRoot)).toBe(true);
  }
  await navTo(page, 'game');
  await expect(page.locator('.pk-low-points-banner')).toHaveCount(0);

  // A level-13 starter one XP short of evolving wins on the next turn.
  await page.evaluate(async () => {
    const { expForLevel } = await import('/v2/games/pokemon/engine/pokemon.mjs');
    const debug = window.__pkDebug;
    const save = debug.getState();
    const rs = save.regions.sinnoh;
    const battle = rs.activeBattle;
    const db = debug.getDb();
    const starter = rs.party[0];
    const exp = expForLevel((db.pokedex.species || db.pokedex)['390'].growthRate, 14, db.rules) - 1;
    for (const mon of [starter, battle.playerSide.team[0]]) {
      Object.assign(mon, { level: 13, exp, hp: mon.maxHp });
      mon.stats.spe = 999;
    }
    battle.enemySide.team[0].hp = 1;
    await debug.setState(save);
    window.__pkFastAnim = false;
  });
  await page.locator('.pk-cmd-fight').click();
  await page.locator('.pk-move-btn').filter({ hasText: '할퀴기' }).click();
  await expect(page.locator('#pointsChip b')).toHaveText('10 P');
  const evolution = page.locator('[data-pk-modal="evolution"]');
  const evoStage = evolution.locator('.pk-evo-stage');
  await expect(evoStage).toHaveCSS('background-image', /rgb\(111, 189, 240\)/);
  await expect(evoStage).toHaveAttribute('data-phase', /glow|morph/);
  await expect(evoStage.locator('.pk-evo-from')).toHaveCSS('filter', /drop-shadow/);
  await evolution.getByRole('button', { name: '진화 취소' }).click();
  await expect(evolution).toBeHidden();
  await page.evaluate(() => { window.__pkFastAnim = true; });
  expect((await region()).battlesWon).toBe(1);

  const quizIndex = await page.evaluate(() => window.__pkDebug.getDb().story.stages
    .find((stage) => stage.id === 'ch02_jubilife').dialogues
    .findIndex((line) => line.choices?.some((choice) => choice.label === 'X')));
  await setStage('ch02_jubilife', quizIndex);
  const beforeQuiz = (await region()).bag;
  await snap(page, '03_clown_ox_quiz.png');
  for (const ordinal of ['첫 번째', '두 번째', '세 번째']) {
    await expect(dialogue).toContainText(ordinal);
    await choices.getByText('X', { exact: true }).click();
    await dialogue.click();
    await expect(dialogue).toContainText(ordinal);
    await choices.getByText('O', { exact: true }).click();
    await dialogue.click();
  }
  await dialogue.click();
  await expect(dialogue).toContainText('마침 잘 왔구나');
  // The items are stage rewards, granted after the battle and closing dialogue.
  await setStage('ch02_jubilife', 25, { trainerIdx: 1, bossDone: true, rivalDone: true });
  await skip.click();
  expect((await region()).bag.potion).toBeGreaterThan(beforeQuiz.potion || 0);
  expect((await region()).bag['poke-ball']).toBeGreaterThan(beforeQuiz['poke-ball'] || 0);
  await setStage('ch01_route_202');
  await skip.click();
  // 6. Test Route + Repel skip + 5 P Center + Mart Premier Ball bonus + all 7 menus
  await page.evaluate(async () => {
    const st = window.__pkDebug.getState();
    const rs = st.regions.sinnoh;
    rs.activeBattle = null;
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
  const centerButton = controls.getByRole('button', { name: '포켓몬센터', exact: true });
  await expect(centerButton).toHaveCount(0);
  await expect(controls.getByRole('button', { name: /상점/ })).toHaveCount(0);
  const center = page.locator('[data-pk-modal="center"]');
  for (const town of ['ch01_sandgem_lab', 'ch02_jubilife']) {
    await setStage(town, 100, { afterDialogueIdx: 100, trainerIdx: 100, bossDone: true });
    await expect(centerButton).toBeVisible();
    await centerButton.click();
    await expect(center.getByRole('tab', { name: '회복 (5 P)' })).toBeVisible();
    await expect(center.getByText('간호순', { exact: true })).toBeVisible();
    if (town === 'ch01_sandgem_lab') await page.keyboard.press('Escape');
  }
  await snap(page, '04_center_tabs.png');
  await center.getByRole('button', { name: '포켓몬을 쉬게 하기 · 5 P' }).click();
  await expect(page.locator('#pointsChip b')).toHaveText('5 P');
  const restored = (await region()).party[0];
  expect(restored.hp).toBe(restored.maxHp);

  // Open Shop & buy 10 Poke Balls -> Premier Ball bonus!
  await center.getByRole('tab', { name: '프렌들리숍' }).click();
  const shopModal = center;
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
  const city = mapModal.locator('[data-pk-map-zone="OREBURGH_CITY"]');
  await expect(city).toHaveClass(/is-visited/);
  const unvisited = mapModal.locator('.pk-tmap-zone.is-locked').first();
  await expect(unvisited.locator('.pk-tmap-piece').first()).toHaveCSS('backdrop-filter', /grayscale/);
  await expect(city.locator('.pk-tmap-piece').first()).toHaveCSS('backdrop-filter', 'none');
  await expect(mapModal.locator('.pk-map-pin-dot')).toHaveCount(0);
  await expect(mapModal).not.toContainText('방문한 지역 빠른 선택');
  const info = mapModal.locator('.pk-tmap-info');
  for (const [id, label, description] of [
    ['ROUTE_202', '202번도로', /잔모래마을.*축복시티/],
    ['LAKE_VERITY', '진실호수', /엠라이트/],
  ]) {
    await mapModal.locator(`[data-pk-map-zone="${id}"] .pk-tmap-piece`).first().hover();
    await expect(info).toContainText(label);
    await expect(info).toContainText(description);
  }
  await city.locator('.pk-tmap-piece').first().hover();
  await expect(info).toContainText('체육관');
  await expect(mapModal.locator('.pk-tmap-info')).toContainText('무쇠시티');
  await snap(page, '05_town_map_hover.png');
  await city.locator('.pk-tmap-piece').first().click();
  await expect(mapModal).toBeHidden();
  await expect(page.locator('.pk-header')).toContainText('무쇠시티');
  expect((await region()).stageId).toBe('ch02_jubilife');
  await page.locator('.pk-quick-menu button', { hasText: '타운맵' }).click();
  await expect(city).toHaveClass(/is-current/);
  await page.keyboard.press('Escape');
  await controls.getByRole('button', { name: /다음 스토리/ }).click();
  await expect(page.locator('.pk-header')).toContainText('축복시티');

  // Bag + HM Field Skills tab
  await page.locator('.pk-quick-menu button', { hasText: '가방' }).click();
  const bagModal = page.locator('.pk-modal-backdrop[data-pk-modal="bag"]');
  await expect(bagModal).toBeVisible();
  await expect(bagModal.locator('.pk-bagx-sprite')).toHaveCSS('background-image', /bag_sprite_female/);
  await assertNoBrokenImages(page, 'bag');
  await bagModal.getByRole('button', { name: /비전스킬/ }).click();
  await expect(bagModal).toContainText('바위깨기');
  await expect(bagModal).toContainText('공중날기');
  await page.keyboard.press('Escape');

  // Party + Summary
  await page.locator('.pk-quick-menu button', { hasText: '포켓몬' }).click();
  const partyModal = page.locator('.pk-modal-backdrop[data-pk-modal="party"]');
  await expect(partyModal).toBeVisible();
  await expect(partyModal.locator('.pk-party-card')).toHaveCount(6);
  await partyModal.getByRole('button', { name: '상세보기' }).first().click();
  await expect(partyModal).toContainText('능력치');
  await assertNoBrokenImages(page, 'party-summary');
  await page.keyboard.press('Escape');

  // Pokédex
  await page.locator('.pk-quick-menu button', { hasText: '도감' }).click();
  const dexModal = page.locator('.pk-modal-backdrop[data-pk-modal="pokedex"]');
  await expect(dexModal).toBeVisible();
  await dexModal.locator('.pk-dexx-row.is-caught').filter({ hasText: '불꽃숭이' }).click();
  await expect(dexModal.locator('.pk-dexx-detail')).toContainText('불꽃숭이');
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
  await expect(pcModal.locator('.pk-pcx-slot')).toHaveCount(30);
  const wallpaper = pcModal.getByRole('button', { name: /벽지/ });
  await wallpaper.click();
  await expect(pcModal.locator('.pk-pcx-box')).toHaveCSS('background-image', /wallpaper_02/);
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
  await page.keyboard.press('Escape');

  // Boss AI uses one potion before our status move and updates the enemy HUD.
  await page.evaluate(async () => {
    const st = window.__pkDebug.getState();
    const rs = st.regions.sinnoh;
    const gym = window.__pkDebug.getDb().story.stages.find((s) => s.id === 'ch02_oreburgh_gym');
    rs.stageId = gym.id;
    rs.repelRemaining = 0;
    rs.repelActiveType = null;
    rs.stageProgress = { dialogueIdx: gym.dialogues.length, trainerIdx: gym.trainers.length };
    await window.__pkDebug.setState(st);
  });
  await next.click();
  await expect(page.locator('.pk-cmd-fight')).toBeEnabled();
  await page.evaluate(async () => {
    const st = window.__pkDebug.getState();
    st.regions.sinnoh.activeBattle.enemySide.team[0].hp = 1;
    await window.__pkDebug.setState(st);
  });
  await page.locator('.pk-cmd-fight').click();
  await page.locator('.pk-move-btn').filter({ hasText: '째려보기' }).click();
  await expect(page.locator('.pk-cmd-fight')).toBeEnabled();
  const bossBattle = (await region()).activeBattle;
  expect(bossBattle.enemyHealItems).toEqual(['potion']);
  expect(bossBattle.log.filter((line) => line.includes('상처약'))).toHaveLength(1);
  const enemy = bossBattle.enemySide.team[0];
  expect(enemy.hp).toBe(21);
  await expect(page.locator('.pk-hud-enemy .pk-hp-text')).toHaveText(Math.ceil(2100 / enemy.maxHp) + '%');

  await setStage('ch02_jubilife', quizIndex);
  await page.evaluate(async () => {
    const debug = window.__pkDebug;
    const save = debug.getState();
    Object.assign(save.regions.sinnoh.party[0].stats, { atk: 999, spa: 999, spe: 999 });
    await debug.setState(save);
  });
  const speed = page.locator('.pk-speed-pill');
  const speedModal = page.locator('[data-pk-modal="speed"]');
  const beforeSpeed = await region();
  await speed.click();
  await expect(speedModal.getByRole('button', { name: '앞으로 쌓이는 포인트만' })).toBeVisible();
  await speedModal.getByRole('button', { name: '취소' }).click();
  await expect(speed).toHaveAttribute('aria-pressed', 'false');
  await speed.click();
  await page.evaluate(() => {
    const addedModals = [];
    const observer = new MutationObserver((records) => {
      for (const { addedNodes } of records) {
        for (const node of addedNodes) {
          if (node instanceof HTMLElement && node.matches('[data-pk-modal]')) {
            addedModals.push(node.dataset.pkModal);
          }
        }
      }
    });
    observer.observe(document.querySelector('.game-host'), { childList: true, subtree: true });
    window.__pkSpeedModalCheck = () => {
      observer.disconnect();
      return addedModals;
    };
  });
  await speedModal.getByRole('button', { name: /전부 사용/ }).click();
  await expect(speedModal).toBeHidden();
  await expect(speed).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#pointsChip b')).toHaveText('0 P');
  await expect.poll(async () => (await region()).pointsSpent).toBeGreaterThan(beforeSpeed.pointsSpent);
  await expect.poll(async () => (await region()).completedStages).toContain('ch02_jubilife');
  await expect(page.locator('[data-pk-modal]:visible')).toHaveCount(0);
  expect(await page.evaluate(() => window.__pkSpeedModalCheck())).toEqual([]);
  await snap(page, '06_speed_mode.png');

  const spentBeforeStudy = (await region()).pointsSpent;
  await navTo(page, 'home');
  await page.locator('.decktile').filter({ hasText: 'PointSeed' }).locator('[data-action="study"][data-mode="continue"]').click();
  await page.locator('[data-action="study-submit"]').click();
  await page.locator('[data-action="study-rate"][data-rating="known"]').click();
  await navTo(page, 'game');
  await expect.poll(async () => (await region()).pointsSpent).toBe(spentBeforeStudy + 1);
  await speed.click();
  await expect(speed).toHaveAttribute('aria-pressed', 'false');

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
  await skip.click();
  await page.locator('.pk-controls-slot button', { hasText: '탐험하기' }).click();
  await expect(page.locator('.pk-stage.is-battle')).toBeVisible();
  await page.locator('.pk-cmd-fight').click();
  const mobileOverflowBattle = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
  expect(mobileOverflowBattle, 'Mobile battle should not overflow horizontally').toBe(true);
  await assertNoBrokenImages(page, 'mobile-battle');
  await snap(page, '07_mobile_battle.png');

  await page.locator('.pk-quick-menu button', { hasText: '지방' }).click();
  await expect(page.locator('.pk-modal-backdrop[data-pk-modal="region-hub"]')).toBeVisible();
  const mobileOverflowHub = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
  expect(mobileOverflowHub, 'Mobile region hub should not overflow horizontally').toBe(true);
  await page.keyboard.press('Escape');

  await navTo(page, 'home');
  await page.locator('.decktile').filter({ hasText: 'PointSeed' }).locator('[data-action="study"][data-mode="continue"]').click();
  await page.locator('[data-action="study-submit"]').click();
  await page.locator('[data-action="study-rate"][data-rating="known"]').click();
  await navTo(page, 'game');
  const resetPoints = page.locator('#pointsChip b');
  await expect(resetPoints).toHaveText('1 P');
  await page.locator('.pk-quick-menu button', { hasText: '지방' }).click();
  await hub.getByRole('button', { name: '현재 지방 초기화' }).click();
  await expect(hub.getByRole('button', { name: '초기화하기' })).toHaveCount(0);
  await hub.getByRole('button', { name: '계속', exact: true }).click();
  expect((await region()).party).toHaveLength(1);
  await hub.getByRole('button', { name: '초기화하기' }).click();
  await expect.poll(async () => (await region()).party).toHaveLength(0);
  await expect(resetPoints).toHaveText('1 P');

  // 8. Unmount cleanly when Game Mode turned off
  await hub.getByRole('button', { name: '신오 모험 시작' }).click();
  await expect(hub).toBeHidden();
  await navTo(page, 'settings');
  await page.locator('#gameModeSwitch').uncheck();
  await expect(page.locator('[data-nav="game"]')).toHaveCount(0);

  expect(await page.evaluate(() => typeof window.__pkDebug)).toBe('undefined');
  expect(pageErrors, 'Zero page errors expected').toEqual([]);
  expect(consoleErrors, 'Zero console errors expected').toEqual([]);
});

test('Pokémon DEV: administrator tools, free battle and exact save restoration', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  await page.addInitScript(() => {
    window.__pkFastAnim = true;
    document.addEventListener('DOMContentLoaded', () => {
      const icon = document.createElement('link');
      icon.rel = 'icon';
      icon.href = '/icons/icon-192.png';
      document.head.append(icon);
    }, { once: true });
    document.addEventListener('error', (event) => {
      if (event.target instanceof HTMLImageElement && event.target.closest('.game-host')) {
        console.error('Game image failed to load', event.target.src);
      }
    }, true);
  });

  const adminEmail = 'songjh000043@gmail.com';
  const dev = page.locator('.pk-dev-pill');
  const panel = page.locator('[data-pk-modal="dev"]');
  const close = page.locator('.pk-modal-backdrop .pk-close-btn');
  const points = page.locator('.pk-points-pill');
  const region = () => page.evaluate(() => window.__pkDebug.getState().regions.sinnoh);

  await openSite(page);
  await enableGameAndOpen(page);
  const hub = page.locator('[data-pk-modal="region-hub"]');
  await hub.getByRole('button', { name: /신오/ }).first().click();
  await expect(dev).toHaveCount(0);
  await page.evaluate((email) => window.__dcSetGameUser({ email, isAdmin: false }), adminEmail);
  await expect(page.locator('.pk-dialogue')).toBeVisible();
  await expect(dev).toHaveCount(0);
  await page.evaluate((email) => window.__dcSetGameUser({ email, isAdmin: true }), adminEmail);
  await expect(dev).toHaveText('DEV');

  await page.evaluate(async () => {
    const { createMon } = await import('/v2/games/pokemon/engine/pokemon.mjs');
    const debug = window.__pkDebug;
    const save = debug.getState();
    const rs = save.regions.sinnoh;
    rs.party = [createMon(debug.getDb(), '390', 12)];
    rs.bag = { potion: 3, repel: 2 };
    rs.money = 4321;
    await debug.setState(save);
  });
  const original = await region();
  const originalPoints = await points.textContent();
  expect(originalPoints).toContain('0 P');
  await dev.click();
  await panel.getByRole('button', { name: '켜기', exact: true }).click();
  await expect(dev).toHaveText('DEV ON');
  await expect(panel.getByRole('button', { name: '끄기', exact: true })).toBeVisible();

  const arceus = (await region()).party[0];
  expect(arceus).toMatchObject({ key: '493', level: 100, shiny: true });
  expect(arceus.moves.map(({ slug }) => slug)).toEqual([
    'judgment', 'spacial-rend', 'roar-of-time', 'phantom-force',
  ]);
  await page.evaluate(() => { document.documentElement.dataset.theme = 'dark'; });
  await page.evaluate(() => { document.documentElement.dataset.theme = 'light'; });

  for (const destination of ['파티에 추가', 'PC 박스에 추가']) {
    await panel.getByLabel('포켓몬 검색').fill('445');
    await expect(panel.getByLabel('포켓몬 선택')).toHaveValue('445');
    await panel.getByRole('button', { name: destination, exact: true }).click();
  }
  await expect.poll(async () => (await region()).party.map(({ key }) => key)).toContain('445');
  await expect.poll(async () => (await region()).boxes.flat().map(({ key }) => key)).toContain('445');

  await panel.getByRole('button', { name: '기술머신 ×999' }).click();
  await page.getByLabel('기술머신 검색').fill('splash');
  const tm = page.locator('[data-pk-tm="splash"]');
  await expect(tm).toContainText('×999');
  await tm.getByRole('button', { name: '가르치기' }).click();
  await page.locator('.pk-target-card').filter({ hasText: '한카리아스' }).click();
  await page.locator('[data-pk-modal="move-learn"] .is-pick').first().click();
  await expect(tm).toContainText('×999');
  expect((await region()).party.find(({ key }) => key === '445').moves.map(({ slug }) => slug)).toContain('splash');
  await close.click();

  await dev.click();
  await panel.getByLabel('이동할 스토리').selectOption('ch02_route_203');
  await panel.getByRole('button', { name: '이동', exact: true }).click();
  await expect.poll(async () => (await region()).stageId).toBe('ch02_route_203');
  await dev.click();
  await panel.getByRole('button', { name: '← 직전으로' }).click();
  await expect.poll(async () => (await region()).stageId).toBe(original.stageId);
  await expect(panel).toBeVisible();
  await panel.getByLabel('이동할 스토리').selectOption('ch02_route_203');
  await panel.getByRole('button', { name: '이동', exact: true }).click();
  await expect.poll(async () => (await region()).stageId).toBe('ch02_route_203');
  const skipScene = page.getByRole('button', { name: '이 장면 건너뛰기' });
  await skipScene.click();
  const explore = page.getByRole('button', { name: /탐험하기|트레이너 직행/ });
  await expect(explore).toContainText('탐험하기');

  await dev.click();
  const wild = panel.locator('[data-pk-dev="toggle-wild"]');
  await wild.click();
  await expect(wild).toHaveText('야생 차단 ON');
  await close.click();
  await expect(explore).toContainText('야생 차단');
  await dev.click();
  await wild.click();
  await expect(wild).toHaveText('야생 차단 OFF');
  await close.click();
  await expect(explore).toContainText('탐험하기');

  expect(Object.values((await region()).bag).every((quantity) => quantity === 999)).toBe(true);
  await page.getByRole('button', { name: '스프레이 사용', exact: true }).click();
  await expect(page.locator('.pk-header')).toContainText('스프레이 3회');
  expect((await region()).bag.repel).toBe(999);
  await explore.click();
  const fight = page.locator('.pk-cmd-fight');
  await expect(fight).toBeVisible();
  // Make the opponent land a damaging move with guaranteed paralysis before Arceus acts.
  await page.evaluate(async () => {
    const debug = window.__pkDebug;
    const save = debug.getState();
    const enemy = save.regions.sinnoh.activeBattle.enemySide.team[0];
    enemy.stats.spe = 1000;
    enemy.moves = [{ slug: 'nuzzle', pp: 20, maxPp: 20 }];
    await debug.setState(save);
  });
  const shiny = page.locator('.pk-stage img[src$="493_shiny.png"]:visible');
  await expect.poll(() => shiny.first().evaluate((img) => img.naturalWidth)).toBeGreaterThan(0);
  await assertNoBrokenImages(page, 'DEV battle');

  await fight.click();
  const moves = page.locator('.pk-move-btn');
  await expect(moves).toHaveCount(4);
  for (const name of ['심판의뭉치', '공간절단', '시간의포효', '고스트다이브']) {
    await expect(moves.filter({ hasText: name })).toBeVisible();
  }
  const before = (await region()).activeBattle;
  expect(before.enemySide.team[0].hp).toBe(before.enemySide.team[0].maxHp);
  await moves.filter({ hasText: '심판의뭉치' }).click();
  await expect(fight).toBeEnabled();
  const after = await region();
  expect(after.activeBattle.enemySide.team[0].hp).toBe(0);
  expect(after.activeBattle.enemySide.team[0].moves[0].pp).toBe(19);
  expect(after.activeBattle.playerSide.team[0]).toMatchObject({
    hp: before.playerSide.team[0].hp,
    status: null,
    moves: before.playerSide.team[0].moves,
  });
  expect(after.pointsSpent).toBe(original.pointsSpent);
  await expect(points).toHaveText(originalPoints);

  await page.getByRole('button', { name: 'DEV 배틀 스킵', exact: true }).click();
  await expect.poll(async () => (await region()).activeBattle).toBeNull();
  expect((await region()).battlesWon).toBe(after.battlesWon + 1);
  await dev.click();
  await panel.getByRole('button', { name: '끄기', exact: true }).click();
  await expect(dev).toHaveText('DEV');
  expect(await region()).toEqual(original);
  await expect(points).toHaveText(originalPoints);
  await assertNoBrokenImages(page, 'DEV disabled');
  expect(errors).toEqual([]);
});
