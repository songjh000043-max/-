/** Pt 포켓몬 선택창: 2열 지그재그 6칸, 상태별 색, 커맨드 메뉴, 순서 바꾸기, 배틀 교체창. */
import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { planQuickHeal, quickHeal } from '../../public/v2/games/pokemon/engine/story.mjs';
import { depositToCrossRegionBank, depositToPC, moveOrSwapSlot, normalizeRegionState, releasePokemon, reorderParty } from '../../public/v2/games/pokemon/engine/state.mjs';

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
      store: { key: 'dc-game:pokemon:ptparty-test', set() {} }, points: { balance: () => 50, spend: () => true },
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
      visitedFlyIds: ['TWINLEAF_TOWN', 'JUBILIFE_CITY'], party: list.slice(0, size), bag: { potion: 3, charcoal: 1, 'oran-berry': 2 },
    });
    await debug.setState(save);
  }, party);
  return {
    errors,
    region: () => page.evaluate(() => window.__pkDebug.getState().regions.sinnoh),
    shot: async (name) => { if (SHOTS) await page.screenshot({ path: `${SHOTS}/ptparty-${name}.png` }); },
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

const keys = (g) => g.region().then((rs) => rs.party.map((m) => m.key));
/** Which decoded Platinum plate a slot wears, e.g. `lead_normal`. */
const face = (card) => card.locator('.pk-ptc-plate').evaluate((n) => getComputedStyle(n).borderImageSource.match(/panel_(\w+)\.png/)[1]);

async function openParty(page) {
  await page.locator('[data-menu="party"]').click();
  const modal = page.locator('[data-pk-modal="party"]');
  await expect(modal).toBeVisible();
  return { modal, cards: modal.locator('.pk-party-card'), say: modal.locator('.pk-ptp-say'), cmd: (id) => modal.locator(`[data-pk-party-cmd="${id}"]`) };
}

/** Slots per column with the vertical offset of the right column. */
const board = (cards) => cards.evaluateAll((list) => {
  const r = list.map((n) => n.getBoundingClientRect());
  return { left: new Set([r[0], r[2], r[4]].map((b) => Math.round(b.left))).size, right: new Set([r[1], r[3], r[5]].map((b) => Math.round(b.left))).size,
    apart: r[1].left - r[0].right, drops: [0, 2, 4].map((i) => (r[i + 1].top - r[i].top) / r[i].height) };
});

test('2열 지그재그 6칸: 오른쪽 열이 원작의 8px만큼 낮고, 빈 칸도 남고, 상태마다 색이 다르다', async ({ page }) => {
  const g = await open(page);
  const { modal, cards, say } = await openParty(page);
  await expect(cards).toHaveCount(6);
  const at = await board(cards);
  expect([at.left, at.right]).toEqual([1, 1]);
  expect(at.apart).toBeGreaterThanOrEqual(0);
  // 128 × 48 slots, as on the original screen.
  const slot = await cards.nth(0).boundingBox();
  expect(slot.width / slot.height).toBeCloseTo(128 / 48, 1);
  await expect(modal.locator('.pk-ptc-item')).toHaveCount(0);
  for (const drop of at.drops) {
    expect(drop).toBeCloseTo(8 / 48, 2);
  }
  expect(await face(cards.nth(0))).toBe('lead_normal');
  expect(await face(cards.nth(2))).toBe('back_fainted');
  expect(await face(cards.nth(3))).toBe('back_normal');
  await expect(cards.nth(1).locator('[data-pk-status="par"]')).toHaveText('마비');
  await expect(cards.nth(2).locator('[data-pk-status="fnt"]')).toHaveText('기절');
  await expect(cards.nth(3).locator('.pk-pt-hold')).toHaveAttribute('title', '달인의띠');
  await expect(cards.nth(3).locator('.pk-pt-hp-n')).toHaveText(/^\d+ \/ \d+$/);
  await expect(say).toHaveText('포켓몬을 선택해 주세요.');

  // An egg tells nothing about its species.
  const egg = cards.nth(5);
  await expect(egg.locator('.pk-ptc-name')).toHaveText('알');
  await expect(egg).not.toContainText(/리오르|Lv\.|HP|[♂♀]/);
  expect(await egg.getAttribute('aria-label')).toBe('알');
  await g.shot('1280');

  await page.keyboard.press('Escape');
  await page.evaluate(async () => {
    const save = window.__pkDebug.getState();
    save.regions.sinnoh.party.length = 2;
    await window.__pkDebug.setState(save);
  });
  await openParty(page);
  await expect(cards).toHaveCount(6);
  await expect(page.locator('.pk-party-card.is-empty')).toHaveCount(4);
  expect((await board(cards)).drops.every((d) => Math.abs(d - 8 / 48) < 0.01)).toBe(true);
  expect(g.errors).toEqual([]);
});

test('카드를 누르면 커맨드 메뉴: 조사가 맞고, 카드는 움직이지 않고, 강함·지닌 물건으로 이어진다', async ({ page }) => {
  const g = await open(page);
  const { modal, cards, say, cmd } = await openParty(page);
  const before = await cards.nth(1).boundingBox();
  await cards.nth(1).click();
  await expect(say).toHaveText('찌르호크를 어떻게 할까요?');
  expect(await face(cards.nth(1))).toBe('back_picked');
  await expect(cards.nth(1).locator('.pk-pt-ball')).toHaveClass(/is-open/);
  await expect(modal.locator('.pk-ptp-menu button')).toHaveText(['능력치를 본다', '순서를 바꾼다', '지닌 물건', '그만두다']);
  expect(await cards.nth(1).boundingBox()).toEqual(before);
  const menuTop = (await modal.locator('.pk-ptp-menu').boundingBox()).y;
  const last = await cards.nth(5).boundingBox();
  expect(menuTop).toBeGreaterThanOrEqual(last.y + last.height);
  // The whole bottom row shows without scrolling, on a small laptop and on a tall screen
  const size = page.viewportSize();
  for (const height of [600, 640, 720, 768, 800, 900, 1080]) {
    await page.setViewportSize({ width: 1280, height });
    const fit = await modal.evaluate((el) => {
      const cut = [...el.querySelectorAll('*')].filter((n) => n.scrollHeight > n.clientHeight + 1 && /auto|scroll|hidden/.test(getComputedStyle(n).overflowY) && n.querySelector('.pk-party-card'));
      const row = [...el.querySelectorAll('.pk-party-card')].pop().getBoundingClientRect();
      return { cut: cut.map((n) => `${n.className} ${n.scrollHeight}>${n.clientHeight}`), gap: el.querySelector('.pk-ptp-menu').getBoundingClientRect().top - row.bottom };
    });
    expect(fit.cut, `${height}px: party slots cut`).toEqual([]);
    expect(fit.gap, `${height}px: menu over the last slot`).toBeGreaterThanOrEqual(0);
  }
  await page.setViewportSize(size);
  await g.shot('menu-1280');

  await cmd('cancel').click();
  await expect(say).toHaveText('포켓몬을 선택해 주세요.');
  await cards.nth(4).click();
  await expect(say).toHaveText('밀로틱을 어떻게 할까요?');
  await cards.nth(5).click();
  await expect(say).toHaveText('알을 어떻게 할까요?');
  await expect(cmd('item')).toBeDisabled();

  await cards.nth(1).click();
  await cmd('item').click();
  const layer = page.locator('.pk-pkd-layer');
  await layer.locator('[data-pk-detail-give="charcoal"]').click();
  await expect.poll(async () => (await g.region()).party[1].heldItem).toBe('charcoal');
  await page.keyboard.press('Escape');
  await expect(layer).toHaveCount(0);
  await expect(cards.nth(1).locator('.pk-pt-hold')).toHaveAttribute('title', '목탄');
  await expect(say).toHaveText('포켓몬을 선택해 주세요.');
  await cards.nth(1).click();
  await page.keyboard.press('Escape');
  await expect(say).toHaveText('포켓몬을 선택해 주세요.');

  // Keyboard: Enter opens the menu and lands on its first command.
  await cards.nth(1).focus();
  await page.keyboard.press('Enter');
  await expect(modal.locator('[data-pk-party-detail]')).toBeFocused();
  await modal.locator('.pk-ptp-end, [data-pk-party-cmd="cancel"]').click();
  await modal.locator('.pk-ptp-end').click();
  await expect(modal).toHaveCount(0);
  expect(g.errors).toEqual([]);
});

test('순서 바꾸기: 메뉴는 초록 칸과 다음에 고른 카드를 맞바꾸고, 끌어서도 바뀐다', async ({ page }) => {
  const g = await open(page);
  const { cards, say, cmd } = await openParty(page);
  await cards.nth(1).click();
  await cmd('swap').click();
  expect(await face(cards.nth(1))).toBe('back_swap');
  await expect(say).toHaveText('누구와 자리를 바꿀까요?');
  await g.shot('swap-1280');
  await cmd('swap-cancel').click();
  await expect(say).toHaveText('찌르호크를 어떻게 할까요?');
  await cmd('swap').click();
  await expect(page.locator('.pk-party-card.is-swap')).toHaveCount(1);
  await page.keyboard.press('Escape');
  await expect(cmd('swap')).toBeVisible();
  expect(await keys(g)).toEqual(['445', '398', '392', '448', '350', '447']);
  await cmd('swap').click();
  await cards.nth(3).click();
  await expect.poll(() => keys(g)).toEqual(['445', '448', '392', '398', '350', '447']);
  await expect(say).toHaveText('포켓몬을 선택해 주세요.');

  const drop = await drag(page, cards.nth(4), cards.nth(0));
  expect(await face(cards.nth(4))).toBe('back_swap');
  expect(await face(cards.nth(0))).toBe('lead_picked');
  await g.shot('drag-1280');
  await drop();
  await expect.poll(() => keys(g)).toEqual(['350', '448', '392', '398', '445', '447']);
  await expect(page.locator('.pk-notice.is-on')).toContainText('밀로틱이 선두가 되었어요!');
  expect(await face(cards.nth(0))).toBe('lead_normal');
  expect(g.errors).toEqual([]);
});

for (const [name, vp] of [['desktop', { width: 1200, height: 900 }], ['short', { width: 1280, height: 800 }], ['mobile', { width: 390, height: 844 }], ['small', { width: 320, height: 640 }]]) {
  test(`배틀 교체창 (${name}): 6칸이 스크롤 없이 한 화면에, 싸우는 중·기절·알은 내보낼 수 없다`, async ({ page }) => {
    const g = await open(page, vp);
    // Alone with the wild Pokémon: no trainer steps up.
    await page.evaluate(() => { Math.random = () => 0.9; });
    await page.locator('[data-pk-action="wild"]').click();
    await page.locator('.pk-cmd-pad').getByRole('button', { name: /포켓몬/ }).click();
    const picker = page.locator('[data-pk-battle-party="free"]');
    const cards = picker.locator('.pk-ptc');
    await expect(cards).toHaveCount(6);
    await expect(cards.nth(0)).not.toContainText('중');
    await expect(cards.nth(0)).toHaveAttribute('aria-label', /배틀 중/);
    expect(await face(cards.nth(0))).toBe('lead_picked');
    expect(await face(cards.nth(1))).toBe('back_normal');
    await expect(cards.nth(5).locator('.pk-ptc-name')).toHaveText('알');
    await expect(cards.nth(5)).not.toContainText('Lv.');
    // Three slots in a row where there is room, two on a phone; rows are level and the slots keep a card's shape.
    const boxes = await cards.evaluateAll((nodes) => nodes.map((n) => { const b = n.getBoundingClientRect(); return [b.x, b.y, b.width, b.height]; }));
    const columns = vp.width > 500 ? 3 : 2;
    expect(boxes.map((b) => Math.round(b[1]))).toEqual(boxes.map((_, i) => Math.round(boxes[i - (i % columns)][1])));
    expect(new Set(boxes.map((b) => Math.round(b[1]))).size).toBe(6 / columns);
    for (const b of boxes) expect(b[2] / b[3]).toBeLessThan(4.2);
    const end = await page.evaluate(() => ({ y: scrollY, bottom: Math.max(...[...document.querySelectorAll('.pk-controls-slot button')].map((n) => n.getBoundingClientRect().bottom)), height: innerHeight }));
    expect(end.y).toBe(0);
    expect(end.bottom).toBeLessThanOrEqual(end.height);
    expect(await overflow(page, '.pk-ptb')).toEqual([]);
    await g.shot(`battle-${name}`);
    await expect(picker.locator('.pk-ptp-say')).toHaveCount(0);
    const say = page.locator('.pk-dialogue-text');
    const cmd = (id) => picker.locator(`[data-pk-battle-cmd="${id}"]`);
    const turn = () => page.evaluate(() => window.__pkDebug.getState().regions.sinnoh.activeBattle?.turn);
    const before = [await turn(), (await picker.boundingBox()).height];
    for (const [i, why] of [[0, '한카리아스대장은 이미 나와 있어요!'], [2, '초염몽은 싸울 힘이 남아 있지 않아요!'], [5, '알은 싸울 수 없어요!']]) {
      await cards.nth(i).click();
      await expect(picker.locator('.pk-ptp-menu button')).toHaveText(['교체한다', '능력치를 본다', '그만두다']);
      await cmd('switch').click();
      await expect(say).toHaveText(why);
      await expect(picker.locator('.pk-ptp-menu')).toHaveCount(0);
    }
    await cards.nth(0).click();
    await cmd('cancel').click();
    await expect(say).toHaveText('포켓몬을 골라 주세요.');
    await cards.nth(3).click();
    expect(await overflow(page, '.pk-ptb')).toEqual([]);
    const menu = await picker.locator('.pk-ptp-menu').boundingBox();
    expect(menu.y + menu.height).toBeLessThanOrEqual(vp.height);
    await g.shot(`battle-menu-${name}`);
    await cmd('detail').click();
    const card = page.locator('[data-pk-modal="mon-detail"]');
    await expect(card).toContainText('루카리오');
    await card.locator('.pk-close-btn').click();
    await expect(card).toHaveCount(0);
    if (!(await cmd('switch').count())) await cards.nth(3).click();
    expect([await turn(), (await picker.boundingBox()).height]).toEqual(before);
    await cmd('switch').click();
    await expect.poll(async () => page.locator('.pk-hud').last().textContent()).toContain('루카리오');
    expect(g.errors).toEqual([]);
  });
}

test('기절 뒤 교체는 필수: 뒤로 버튼이 없다', async ({ page }) => {
  const g = await open(page);
  const picked = await page.evaluate(async () => {
    const { renderControls } = await import('/v2/games/pokemon/ui/battle_controls.mjs');
    const slot = document.querySelector('.pk-controls-slot');
    const party = window.__pkDebug.getState().regions.sinnoh.party;
    const actions = [];
    window.said = [];
    renderControls(slot, { mode: 'battle', db: window.__pkDebug.getDb(), party, activeIndex: 2, battle: { forcedSwitch: true }, onSay: (t) => window.said.push(t), onBattleAction: (a) => actions.push(a) });
    slot.querySelectorAll('.pk-party-btn')[1].click();
    if (actions.length) throw new Error('one tap must not switch');
    slot.querySelector('[data-pk-battle-cmd="switch"]').click();
    return actions;
  });
  expect(picked).toEqual([{ type: 'switch', index: 1 }]);
  const picker = page.locator('[data-pk-battle-party="forced"]');
  await expect(picker.locator('.pk-ptp-menu')).toHaveCount(0);
  await picker.locator('.pk-party-btn').nth(2).click();
  await picker.locator('[data-pk-battle-cmd="cancel"]').click();
  // An empty line = the question again (`다음에 내보낼 포켓몬을 골라 주세요!`).
  expect(await page.evaluate(() => window.said.at(-1))).toBe('');
  await expect(picker.getByRole('button', { name: /뒤로|돌아가기/ })).toHaveCount(0);
  expect(g.errors).toEqual([]);
});

for (const width of [420, 390, 320]) {
  test(`${width}px: 2열 6칸이 그대로고 넘치는 글자가 없으며, 메뉴가 카드를 가리지 않는다`, async ({ page }) => {
    const g = await open(page, { width, height: width === 320 ? 640 : 844 });
    await page.evaluate(async () => {
      const save = window.__pkDebug.getState();
      save.regions.sinnoh.party[4].nickname = '로토무(프로스트로토무)';
      save.regions.sinnoh.party[4].level = 100;
      await window.__pkDebug.setState(save);
    });
    const { cards, modal, cmd } = await openParty(page);
    const at = await board(cards);
    expect([at.left, at.right]).toEqual([1, 1]);
    expect(at.drops.every((d) => Math.abs(d - 8 / 48) < 0.01)).toBe(true);
    expect(await overflow(page, '.pk-modal')).toEqual([]);
    await cards.nth(1).click();
    expect(await overflow(page, '.pk-modal')).toEqual([]);
    const menu = await modal.locator('.pk-ptp-menu').boundingBox();
    const last = await cards.nth(5).boundingBox();
    expect(menu.y).toBeGreaterThanOrEqual(last.y + last.height);
    expect((await cmd('swap').boundingBox()).height).toBeGreaterThanOrEqual(36);
    await g.shot(`menu-${width}`);
    expect(g.errors).toEqual([]);
  });
}

/** The name of each slot as it is drawn: its text, its lines and how far its letters run past the name window. */
const nameLines = (cards) => cards.evaluateAll((list) => list.map((card) => {
  const label = card.querySelector('.pk-ptc-name > strong');
  const room = card.querySelector('.pk-ptc-name').getBoundingClientRect();
  const lines = [];
  let over = 0;
  const walk = document.createTreeWalker(label, NodeFilter.SHOW_TEXT);
  while (walk.nextNode()) {
    for (let i = 0; i < walk.currentNode.length; i += 1) {
      const range = document.createRange();
      range.setStart(walk.currentNode, i);
      range.setEnd(walk.currentNode, i + 1);
      const r = range.getBoundingClientRect();
      if (!r.width) continue;
      over = Math.max(over, r.right - room.right, room.left - r.left);
      const line = lines.find((l) => Math.abs(l.y - r.top) < 4);
      if (line) line.text += range.toString();
      else lines.push({ y: r.top, text: range.toString() });
    }
  }
  return { text: label.textContent, lines: lines.map((l) => l.text.trim()), over, clipped: getComputedStyle(label).overflowX === 'hidden' };
}));

for (const [width, height] of [[320, 640], [390, 844]]) {
  test(`${width}px: \`이름(폼)\`은 괄호 앞에서만 꺾이고, 괄호가 든 별명도 이름 칸을 넘지 않는다`, async ({ page }) => {
    const g = await open(page, { width, height });
    const fill = (from) => page.evaluate(async (start) => {
      const { createMon } = await import('/v2/games/pokemon/engine/pokemon.mjs');
      const debug = window.__pkDebug;
      const db = debug.getDb();
      const forms = Object.values(db.pokedex.species).filter((sp) => sp.formKo).sort((a, b) => b.formKo.length - a.formKo.length);
      const list = forms.slice(start, start + 5).map((sp) => Object.assign(createMon(db, sp.key, 50, { shiny: false }), { nickname: `${sp.nameKo}(${sp.formKo})` }));
      list.push(Object.assign(createMon(db, '398', 50, { shiny: false }), { nickname: '가나다라마바사(아)' }));
      const save = debug.getState();
      save.regions.sinnoh.party = list;
      await debug.setState(save);
      return { names: list.map((m) => m.nickname), left: forms.length - start - 5 };
    }, from);
    /** Whole pieces: one line, or the name and then its form. */
    const whole = (row) => {
      const cut = row.text.indexOf('(');
      expect([[row.text], [row.text.slice(0, cut), row.text.slice(cut)]], JSON.stringify(row)).toContainEqual(row.lines);
    };
    let left = 1;
    for (let from = 0; left > 0; from += 5) {
      const now = await fill(from);
      left = now.left;
      const { cards } = await openParty(page);
      const rows = await nameLines(cards.filter({ has: page.locator('.pk-ptc-name') }));
      expect(rows.map((r) => r.text)).toEqual(now.names);
      for (const row of rows) expect(row.over, JSON.stringify(row)).toBeLessThanOrEqual(0.5);
      rows.slice(0, -1).forEach(whole);
      expect(await overflow(page, '.pk-modal')).toEqual([]);
      if (!from) await g.shot(`forms-${width}`);
      await page.keyboard.press('Escape');
      await expect(page.locator('[data-pk-modal="party"]')).toHaveCount(0);
    }

    // The board of the battle: a slot that keeps one line cuts it where it did, the others hold the whole name.
    await fill(0);
    await page.evaluate(() => { Math.random = () => 0.9; });
    await page.locator('[data-pk-action="wild"]').click();
    await page.locator('.pk-cmd-pad').getByRole('button', { name: /포켓몬/ }).click();
    const slots = page.locator('[data-pk-battle-party="free"] .pk-ptc');
    await expect(slots).toHaveCount(6);
    for (const row of (await nameLines(slots)).slice(0, -1)) {
      expect(row.lines, row.text).not.toContain(')');
      if (row.clipped) expect(row.lines).toEqual([row.text]);
      else {
        whole(row);
        expect(row.over, JSON.stringify(row)).toBeLessThanOrEqual(0.5);
      }
    }
    await g.shot(`forms-battle-${width}`);
    expect(g.errors).toEqual([]);
  });
}

test('배틀 중인 포켓몬은 박스에도 전국 PC에도 맡길 수 없고 놓아줄 수도 없다. 순서는 바뀌고, 배틀이 끝나면 맡겨진다', () => {
  const mon = (uid) => ({ uid, key: '387', level: 10, hp: 10, moves: [] });
  const rs = normalizeRegionState({ started: true, championCleared: true, party: ['a', 'b', 'c', 'late'].map(mon) }, 'sinnoh');
  rs.boxes[0][0] = mon('boxed');
  // `late` came to the party after the battle had begun (an egg that hatched, a gift): it is not in it.
  rs.activeBattle = { kind: 'trainer', outcome: null, playerSide: { activeIdx: 0, team: ['a', 'b', 'c'].map(mon) } };
  const save = { regions: { sinnoh: rs }, crossRegionBank: [] };
  const uids = () => [rs.party, rs.boxes.flat().filter(Boolean), save.crossRegionBank].map((list) => list.map((m) => m.uid));
  const party = (idx) => ({ area: 'party', idx }), box = (slotIdx) => ({ area: 'box', boxIdx: 0, slotIdx });
  const before = uids();
  for (const [name, res] of Object.entries({
    bank: depositToCrossRegionBank(save, 'sinnoh', 'party', 0), benched: depositToCrossRegionBank(save, 'sinnoh', 'party', 1),
    box: depositToPC(rs, 0), move: moveOrSwapSlot(rs, party(0), box(5)), swap: moveOrSwapSlot(rs, party(0), box(0)),
    swapBack: moveOrSwapSlot(rs, box(0), party(0)), release: releasePokemon(rs, party(0)),
  })) expect(res, name).toMatchObject({ ok: false, reason: '배틀 중인 포켓몬이에요.' });
  expect(uids()).toEqual(before);

  expect(reorderParty(rs, 0, 1).ok).toBe(true);
  expect(moveOrSwapSlot(rs, party(1), party(0)).ok).toBe(true);
  expect(depositToCrossRegionBank(save, 'sinnoh', 'party', 3).ok).toBe(true);
  expect(depositToCrossRegionBank(save, 'sinnoh', 'box', 0, 0).ok).toBe(true);
  // The contest speaks first.
  rs.bugContest = { run: { leadUid: 'a', npcs: Array.from({ length: 5 }, (_, id) => ({ id, score: 1, species: '10' })), balls: 9, phase: 'battle' } };
  expect(depositToPC(rs, 0).reason).toBe('곤충채집 대회에 참가 중인 포켓몬이에요.');
  delete rs.bugContest;
  rs.activeBattle.outcome = 'win';
  expect(depositToPC(rs, 0).ok).toBe(true);
  rs.activeBattle = null;
  expect(depositToCrossRegionBank(save, 'sinnoh', 'party', 0).ok).toBe(true);
  expect(uids()).toEqual([['c'], ['a'], ['late', 'boxed', 'b']]);
});

test('낮은 창(1180×600): 평소에도, 명령 창을 열어도, 긴 별명이어도 여섯 칸이 잘리지 않고 제자리다', async ({ page }) => {
  const g = await open(page, { width: 1180, height: 600 });
  await page.evaluate(async () => {
    const save = window.__pkDebug.getState();
    save.regions.sinnoh.party[4].nickname = '로토무(프로스트로토무)';
    await window.__pkDebug.setState(save);
  });
  const { modal, cards, say } = await openParty(page);
  const look = () => modal.evaluate((el) => {
    const list = [...el.querySelectorAll('.pk-party-card')].map((n) => n.getBoundingClientRect());
    const body = el.querySelector('.pk-modal-body');
    const desk = el.querySelector('.pk-ptp-desk').getBoundingClientRect();
    return { cut: body.scrollHeight - body.clientHeight, under: desk.top - Math.max(...list.map((r) => r.bottom)), over: desk.bottom - innerHeight, spots: list.map((r) => [r.x, r.y, r.width, r.height].map(Math.round)) };
  });
  const fine = (now, at) => {
    expect(now.cut, `${at}: slots cut`).toBeLessThanOrEqual(0);
    expect(now.under, `${at}: the desk over the last slot`).toBeGreaterThanOrEqual(0);
    expect(now.over, `${at}: the desk below the screen`).toBeLessThanOrEqual(0);
  };
  const before = await look();
  fine(before, '평소');
  await g.shot('low-1180x600');
  for (const i of [1, 4]) {
    await cards.nth(i).click();
    await expect(say).toContainText('어떻게 할까요?');
    const now = await look();
    fine(now, `명령 창 ${i}`);
    expect(now.spots).toEqual(before.spots);
    const cmds = await modal.locator('.pk-ptp-menu button').evaluateAll((all) => all.map((n) => { const r = n.getBoundingClientRect(); return { h: r.height, x: Math.round(r.x), y: Math.round(r.y), cut: n.scrollWidth - n.clientWidth }; }));
    expect(cmds.every((c) => c.h >= 40 && c.cut <= 0), JSON.stringify(cmds)).toBe(true);
    expect([new Set(cmds.map((c) => c.x)).size, new Set(cmds.map((c) => c.y)).size]).toEqual([2, 2]);
    expect(await overflow(page, '.pk-modal')).toEqual([]);
    await g.shot(`low-menu-${i}-1180x600`);
  }
  expect(g.errors).toEqual([]);
});

/* ------------------------------ 빠른 회복 ------------------------------ */

const items = JSON.parse(readFileSync(new URL('../../public/v2/games/pokemon/data/items.json', import.meta.url)));

test('빠른 회복: 약한 상처약부터, 남는 것은 쓰지 않고, 기절·상태 이상·알과 아끼는 약은 건드리지 않는다', () => {
  const db = { items };
  const hurt = (hp, maxHp, more = {}) => ({ nickname: '가', hp, maxHp, status: null, moves: [], ...more });
  const run = (party, bag) => {
    const rs = { party, bag: { ...bag } };
    const idxs = party.map((_, i) => i);
    const plan = planQuickHeal(db, rs, idxs);
    expect(rs.bag).toEqual(bag); // telling takes nothing
    const res = quickHeal(db, rs, idxs);
    return { rs, plan, res };
  };
  // 20 + 20 is enough for 40; the strong one stays.
  let r = run([hurt(60, 100)], { potion: 5, 'hyper-potion': 2 });
  expect(r.plan.uses).toEqual([{ slug: 'potion', qty: 2 }]);
  expect([r.rs.party[0].hp, r.rs.bag, r.res.short]).toEqual([100, { potion: 3, 'hyper-potion': 2 }, false]);
  // 20 + 120 for 110: the first potion was needless.
  r = run([hurt(10, 120)], { potion: 1, 'hyper-potion': 1 });
  expect(r.plan.uses).toEqual([{ slug: 'hyper-potion', qty: 1 }]);
  expect([r.rs.party[0].hp, r.rs.bag]).toEqual([120, { potion: 1 }]);
  // Too few: the first in line gets them, and it says so.
  r = run([hurt(10, 60), hurt(10, 60)], { potion: 3 });
  expect([r.plan.short, r.rs.party.map((m) => m.hp), r.rs.bag]).toEqual([true, [60, 10], {}]);
  // Nobody here takes part.
  const rest = [hurt(0, 60), hurt(60, 60, { status: 'par' }), hurt(5, 60, { isEgg: true })];
  r = run(structuredClone(rest), { potion: 9 });
  expect([r.plan.hurt, r.res.ok, r.rs.party, r.rs.bag]).toEqual([0, false, rest, { potion: 9 }]);
  // The full ones, herbs and berries are the player's to give.
  r = run([hurt(1, 60, { status: 'psn' })], { 'max-potion': 1, 'full-restore': 1, 'energy-root': 1, 'sitrus-berry': 4 });
  expect([r.plan.hurt, r.plan.steps, r.res.ok, r.rs.party[0].hp]).toEqual([1, [], false, 1]);
  // During a battle the party in the save is not the one that fights.
  const rs = { party: [hurt(10, 60)], bag: { potion: 5 }, activeBattle: { outcome: null } };
  expect([quickHeal(db, rs, [0]).ok, rs.bag.potion, rs.party[0].hp]).toEqual([false, 5, 10]);
});

for (const [name, width, height] of [['desktop', 1200, 900], ['short', 1280, 600], ['mobile', 390, 844], ['small', 320, 640]]) {
  test(`빠른 회복 (${name}): 한 마리는 바로, 파티는 무엇을 쓰는지 보여 준 뒤에. 칸은 움직이지 않는다`, async ({ page }) => {
    const g = await open(page, { width, height });
    const setUp = (bag) => page.evaluate(async (given) => {
      const save = window.__pkDebug.getState();
      const rs = save.regions.sinnoh;
      rs.party[0].hp = rs.party[0].maxHp - 30;
      rs.party[1].hp = rs.party[1].maxHp - 50;
      rs.party[3].hp = rs.party[3].maxHp - 70;
      rs.bag = given;
      await window.__pkDebug.setState(save);
    }, bag);
    await setUp({ potion: 7, 'super-potion': 1 });
    const { modal, cards, say, cmd } = await openParty(page);
    const heal = modal.locator('[data-pk-party-heal]');
    const lost = async () => (await g.region()).party.map((m) => m.maxHp - m.hp).filter((_, i) => [0, 1, 3].includes(i));
    const where = () => cards.evaluateAll((list) => list.map((n) => Math.round(n.getBoundingClientRect().top)));
    const at = await where();
    await expect(heal).toHaveText('파티 모두 회복');
    expect(await overflow(page, '.pk-ptp')).toEqual([]);
    await g.shot(`heal-idle-${name}`);
    // One Pokémon: a single press, like the original.
    await cards.nth(0).click();
    await expect(heal).toHaveText('상처약으로 회복');
    expect(await where()).toEqual(at);
    expect(await overflow(page, '.pk-ptp')).toEqual([]);
    expect((await heal.boundingBox()).height).toBeGreaterThanOrEqual(39.5);
    await g.shot(`heal-one-${name}`);
    await heal.dblclick();
    await expect.poll(lost).toEqual([0, 50, 70]);
    expect((await g.region()).bag).toEqual({ potion: 5, 'super-potion': 1 });
    await expect(page.locator('.pk-notice.is-on')).toHaveText('상처약 2개로 한카리아스대장을 회복했어요.');
    await expect(heal).toHaveCount(0); // full now
    await page.keyboard.press('Escape');
    // The party: told first, and 그만두다 and Escape take nothing.
    await heal.click();
    await expect(say).toHaveText('상처약 4개, 좋은상처약 1개를 쓸까요? 기절과 상태 이상은 그대로예요.');
    expect(await where()).toEqual(at);
    expect(await overflow(page, '.pk-ptp')).toEqual([]);
    await g.shot(`heal-ask-${name}`);
    await cmd('heal-cancel').click();
    await expect(heal).toBeFocused(); // the keyboard goes on from where it was
    await heal.click();
    await page.keyboard.press('Escape');
    await expect(modal).toBeVisible();
    await expect(heal).toBeFocused();
    await cards.nth(1).click();
    await cmd('swap').click();
    await expect(cards.nth(1)).toBeFocused();
    await cmd('swap-cancel').click();
    await expect(modal.locator('.pk-ptp-cmd').first()).toBeFocused();
    await cmd('cancel').click();
    await expect(cards.nth(1)).toBeFocused();
    expect((await g.region()).bag).toEqual({ potion: 5, 'super-potion': 1 });
    await heal.click();
    await cmd('heal').click();
    await expect.poll(lost).toEqual([0, 0, 0]);
    expect((await g.region()).bag).toEqual({ potion: 1 }); // 70 = 20 + 60, not 20 + 20 + 60
    expect((await g.region()).party.map((m) => [m.status || null, m.hp > 0])).toEqual([[null, true], ['par', true], [null, false], [null, true], ['tox', true], [null, true]]);
    await expect(heal).toHaveCount(0);
    await expect(say).toHaveText('포켓몬을 선택해 주세요.');
    await modal.locator('.pk-ptp-end').click();
    // Nothing to use: the button says so.
    await setUp({ 'max-potion': 1 });
    await page.locator('[data-menu="party"]').click();
    await expect(heal).toHaveText('쓸 상처약이 없어요');
    await expect(heal).toBeDisabled();
    // Seven kinds at once: two by name and how many in all, in the same window.
    await modal.locator('.pk-ptp-end').click();
    await page.evaluate(async () => {
      const save = window.__pkDebug.getState();
      const rs = save.regions.sinnoh;
      for (const i of [0, 1, 3]) Object.assign(rs.party[i], { hp: 5, maxHp: 700 });
      rs.bag = { potion: 2, 'fresh-water': 2, 'soda-pop': 2, 'super-potion': 2, lemonade: 2, 'moomoo-milk': 2, 'hyper-potion': 2 };
      await window.__pkDebug.setState(save);
    });
    await page.locator('[data-menu="party"]').click();
    const before = await where();
    await heal.click();
    await expect(say).toHaveText('상처약 2개, 맛있는물 2개 등 모두 14개를 쓸까요? 다 채우기에는 모자라요. 기절과 상태 이상은 그대로예요.');
    expect(await where()).toEqual(before);
    expect(await overflow(page, '.pk-ptp')).toEqual([]);
    expect(await say.evaluate((n) => n.scrollHeight - n.clientHeight)).toBeLessThanOrEqual(1);
    await g.shot(`heal-many-${name}`);
    expect(g.errors).toEqual([]);
  });
}
