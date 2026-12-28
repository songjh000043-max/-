// How a battle opens and closes, and how large the picture stays: the picture never changes size between the boards,
// the buttons are always under it, and there is always something under the lines that answers.
import { test, expect } from '@playwright/test';
import { gameData, installServer, mapOnStage, openGame, openJohto, patchState, sentSave } from './games-kit.mjs';

/** Route 203 with a party. `battle`: a battle at once. `at`: another place. */
async function open(page, { size = { width: 1280, height: 800 }, battle = null, at = null, party = null, rs = {}, fast = true, money = 5000 } = {}) {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.setViewportSize(size);
  await page.goto(`http://127.0.0.1:${process.env.PK_PORT || '4173'}/v2/games/pokemon/data/regions.json`);
  await page.addStyleTag({ url: '/v2/style.css' });
  await page.evaluate(installServer);
  await page.evaluate(async ([battle, at, party, more, fast, money]) => {
    window.__pkFastAnim = fast;
    document.body.innerHTML = '<div class="game-host"></div><div id="toast" hidden></div>';
    const { mount } = await import('/v2/games/pokemon/main.mjs');
    await mount(document.querySelector('.game-host'), {
      store: { key: 'dc-game:pokemon:flow-test', set() {} }, cloud: window.__pkServer('dc-game:pokemon:flow-test'), points: { balance: () => 50, spend: (n) => { window.__spent = (window.__spent || 0) + n; return true; } },
    });
    const { createMon } = await import('/v2/games/pokemon/engine/pokemon.mjs');
    const { createBattle } = await import('/v2/games/pokemon/engine/battle.mjs');
    const debug = window.__pkDebug;
    const db = debug.getDb();
    const make = ([key, level, extra = {}]) => {
      const mon = createMon(db, key, level, { shiny: false });
      const { moves, ...rest } = extra;
      if (moves) mon.moves = moves.map((slug) => ({ slug, pp: 10, maxPp: 10 }));
      return Object.assign(mon, rest);
    };
    const save = debug.getState();
    save.currentRegion = 'sinnoh';
    save.speedMode = false;
    const rs = save.regions.sinnoh;
    const chain = [];
    const by = Object.fromEntries(db.story.stages.map((s) => [s.id, s]));
    for (let s = db.story.stages[0]; s; s = by[s.nextStageId]) chain.push(s.id);
    const id = at || 'ch02_route_203';
    Object.assign(rs, {
      started: true, playerName: '빛나', starterSlug: 'chimchar', starterKey: '390', money, badges: [], stageId: id,
      completedStages: chain.slice(0, chain.indexOf(id)), visitedFlyIds: ['TWINLEAF_TOWN', 'JUBILIFE_CITY'],
      stageProgress: { dialogueIdx: 999, afterDialogueIdx: 999, trainerIdx: 0, wildWins: 0, wildSteps: 9, rivalDone: true, scenes: { rival: 99, rivalWon: 99 } },
      party: (party || [['392', 40, { moves: ['swift', 'flamethrower', 'close-combat', 'slash'] }], ['396', 14], ['399', 12]]).map(make),
      bag: { potion: 3, 'poke-ball': 5, 'x-attack': 1 }, ...more,
    });
    if (battle) {
      const stage = by[id];
      const base = { regionState: rs, stageId: id, bg: stage.bg, enemyGround: stage.enemyGround, playerGround: stage.playerGround };
      const b = battle.wild
        ? createBattle(db, { ...base, kind: 'wild', wildMon: make(battle.wild), catchable: true })
        : createBattle(db, { ...base, kind: 'trainer', enemyTrainer: { id: 'flow-youngster', nameKo: '지훈', title: '반바지 꼬마', sprite: 'trainers/youngster.png', outro: '우와, 정말 강하다!', prizeMoney: 160, team: battle.team }, ...battle.opts });
      if (battle.team) b.enemySide.team = battle.team.map(make);
      rs.activeBattle = b;
    }
    await debug.setState(save);
    // Every line, name tag and foe picture as they come.
    const log = (window.__flow = []);
    const note = () => {
      const q = (s) => document.querySelector(`.game-host ${s}`);
      const shown = (n) => Boolean(n && n.getClientRects().length && getComputedStyle(n).visibility !== 'hidden' && getComputedStyle(n).opacity !== '0');
      const row = {
        text: q('.pk-dialogue-text')?.dataset.pkFull || q('.pk-dialogue-text')?.textContent || '',
        who: shown(q('.pk-speaker-tag')) ? q('.pk-speaker-tag').textContent : '',
        foe: shown(q('.pk-hud-enemy')) ? 'hud' : '',
        evt: shown(q('.pk-evt-line')) ? q('.pk-evt-text').textContent : '',
        cover: !q('.pk-next-cover').hidden,
        plate: q('.pk-next-cover').hidden ? 0 : Math.round(q('.pk-next-cover').getBoundingClientRect().height),
        open: [...document.querySelectorAll('.pk-controls-slot button')].some((b) => !b.disabled && !b.closest('[inert]')),
      };
      const last = log.at(-1);
      if (!last || JSON.stringify(last) !== JSON.stringify(row)) log.push(row);
    };
    new MutationObserver(note).observe(document.querySelector('.game-host'), { childList: true, subtree: true, characterData: true, attributes: true });
    note();
  }, [battle, at, party, rs, fast, money]);
  return errors;
}

const box = (page, sel) => page.locator(sel).first().evaluate((n) => { const b = n.getBoundingClientRect(); return [b.width, b.height].map(Math.round); });
const live = (page) => page.evaluate(() => window.__pkDebug.getState().regions.sinnoh);
/** The save as a reload would find it. */
const onDisk = async (page) => (await sentSave(page, 'dc-game:pokemon:flow-test')).regions.sinnoh;
const seen = (page) => page.evaluate(() => [...new Set(window.__flow.flatMap((r) => [r.text, r.evt]).filter(Boolean))]);
/** The lines whose first letters matter, in the order they came. */
const order = (lines, wanted) => wanted.map((w) => lines.findIndex((l) => l.includes(w)));
const rising = (list) => list.every((v, i) => v >= 0 && (i === 0 || v > list[i - 1]));
/** Press on until `done` holds, as a reader does: whatever `다음` is on the screen. */
async function readOn(page, done, plate = '.pk-next-plate:visible') {
  for (let i = 0; i < 60; i += 1) {
    if (await done()) return;
    const next = page.locator(plate).first();
    if (await next.count()) await next.click({ timeout: 1000 }).catch(() => {});
    else await page.waitForTimeout(80);
  }
  throw new Error('the lines never ended');
}
const onRoad = async (page) => await page.locator('.pk-ctrl-road').isVisible() && !(await page.locator('.pk-next-cover').isVisible());
const atCommands = (page) => () => page.locator('.pk-ctrl-battle .pk-cmd-pad').isVisible().then(async (v) => v && !(await page.locator('.pk-next-cover').isVisible()));

for (const [name, size] of [
  ['넓고 낮은 창', { width: 1280, height: 600 }], ['데스크톱', { width: 1280, height: 860 }],
  ['폰', { width: 390, height: 844 }], ['작은 폰', { width: 320, height: 640 }]]) {
  test(`게임 화면 크기: ${name}(${size.width}×${size.height})에서 판을 바꿔도 그대로, 버튼은 화면 아래, 스크롤 없음`, async ({ page }) => {
    const errors = await open(page, { size, battle: { wild: ['399', 5] } });
    await expect.poll(atCommands(page)).toBe(true);
    const stage = await box(page, '.pk-stage');
    const same = async (label) => {
      await page.waitForTimeout(120);
      expect(await box(page, '.pk-stage'), label).toEqual(stage);
      expect(await page.evaluate(() => [document.documentElement.scrollHeight - innerHeight > 1, document.documentElement.scrollWidth > innerWidth]), label).toEqual([false, false]);
      // The buttons are under the picture, in line with it.
      expect(await page.evaluate(() => {
        const s = document.querySelector('.pk-viewport-card').getBoundingClientRect();
        const c = document.querySelector('.pk-controls-slot > *').getBoundingClientRect();
        return [c.top >= s.bottom, Math.abs((c.left + c.right) - (s.left + s.right)) <= 2];
      }), `${label}: 버튼 자리`).toEqual([true, true]);
    };
    await same('명령');
    for (const [cls, label] of [['fight', '기술'], ['bag', '가방'], ['mon', '포켓몬']]) {
      await page.locator(`.pk-ctrl-battle .pk-cmd-${cls}`).click();
      await same(label);
      await page.locator('.pk-ctrl-battle .pk-pt-back').click();
    }
    // The way back to the road, and a town, keep the size too.
    await page.locator('.pk-ctrl-battle .pk-cmd-run').click();
    await readOn(page, () => onRoad(page));
    await same('길');
    expect(errors).toEqual([]);
  });
}

test('한 줄 배치: 메뉴·가이드·그림·버튼의 너비가 같고, 낮은 창에서는 그림이 먼저 자리를 갖는다', async ({ page }) => {
  const errors = await open(page, { size: { width: 1000, height: 900 }, battle: { wild: ['399', 5] } });
  await expect.poll(atCommands(page)).toBe(true);
  const look = () => page.evaluate(() => {
    const w = (s) => Math.round(document.querySelector(s).getBoundingClientRect().width);
    return { widths: ['.pk-header', '.pk-quick-menu', '.pk-journey', '.pk-viewport-card', '.pk-controls-slot > *'].map(w), classes: [...document.querySelector('.pk-root').classList].filter((c) => /^is-low/.test(c)) };
  });
  // From roomy to low: each step gives way only when the picture would lose its width, and the column stays one.
  for (const [h, card, classes] of [[900, 600, []], [740, 540, ['is-low']], [640, 400, ['is-low', 'is-lower']]]) {
    await page.setViewportSize({ width: 1000, height: h });
    await page.waitForTimeout(150);
    const { widths, classes: got } = await look();
    expect(new Set(widths).size, `${h}: ${widths}`).toBe(1);
    expect(Math.abs(widths[0] - card), `${h}: ${widths[0]}`).toBeLessThan(45);
    expect(got, String(h)).toEqual(classes);
  }
  // The smallest picture: neither HP window lies over the foe.
  await page.setViewportSize({ width: 360, height: 500 });
  await page.waitForTimeout(150);
  expect(await page.evaluate(() => {
    const b = (s) => document.querySelector(s).getBoundingClientRect();
    const foe = b('.pk-sprite-enemy');
    const over = (r) => Math.max(0, Math.min(r.right, foe.right) - Math.max(r.left, foe.left)) * Math.max(0, Math.min(r.bottom, foe.bottom) - Math.max(r.top, foe.top));
    return Math.max(over(b('.pk-hud-enemy')), over(b('.pk-hud-player'))) / (foe.width * foe.height);
  })).toBeLessThan(0.3);
  expect(errors).toEqual([]);
});

// 366×440 has just enough room for a picture above its smallest.
for (const { lowest = true, ...size } of [{ width: 1100, height: 505 }, { width: 366, height: 440, lowest: false }, { width: 366, height: 438 }]) {
  test(`${size.width}×${size.height} 가장 낮은 창: 그림이 더 작아지지 않는 대신 단추가 잘리지 않는다`, async ({ page }) => {
    const errors = await open(page, { size, at: 'ch03_route_204', rs: { guideOn: true, repelRemaining: 12, repelActiveType: 'super-repel' } });
    await expect.poll(() => onRoad(page)).toBe(true);
    const hidden = () => page.locator('.pk-controls-slot').evaluate((n) => n.scrollHeight - n.clientHeight);
    if (lowest) await expect(page.locator('.pk-root')).toHaveClass(/is-lowest/);
    await expect(page.locator('.pk-spray-switch small')).toHaveText('12명 동안');
    expect(await page.locator('.pk-spray-switch small').evaluate((n) => n.getBoundingClientRect().height)).toBeLessThan(24); // one line, not one letter per line
    expect(await hidden(), '길').toBeLessThanOrEqual(6);
    const stage = await box(page, '.pk-stage');
    await page.locator('[data-pk-action="wild"]').click();
    await readOn(page, atCommands(page));
    expect(await box(page, '.pk-stage')).toEqual(stage);
    for (const cls of ['fight', 'bag', 'mon']) {
      await page.locator(`.pk-ctrl-battle .pk-cmd-${cls}`).click();
      await page.waitForTimeout(120);
      expect(await hidden(), cls).toBeLessThanOrEqual(6);
      await page.locator('.pk-ctrl-battle .pk-pt-back').click();
    }
    expect(errors).toEqual([]);
  });
}

test('배치가 떨리지 않는다: 동작 줄이기를 켠 창에서도 크기가 한 번에 정해진다', async ({ page }) => {
  // The site makes every transition a very short one here: sizes read in the same frame were still the last ones.
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page, { rs: { stageProgress: { dialogueIdx: 100, trainerIdx: 100, bossDone: true, rivalDone: true, afterDialogueIdx: 100 } } });
  for (const [width, height] of [[900, 700], [1280, 640], [1440, 790], [1710, 700], [820, 600], [390, 664], [360, 600]]) {
    await page.setViewportSize({ width, height });
    const seen = await page.evaluate(async () => {
      const frame = () => new Promise((resolve) => requestAnimationFrame(resolve));
      for (let i = 0; i < 6; i += 1) await frame();
      const out = new Set();
      for (let i = 0; i < 12; i += 1) {
        await frame();
        out.add(['.pk-quick-btn[data-menu="pc"]', '.pk-stage', '.pk-controls-slot'].map((s) => {
          const r = document.querySelector(s).getBoundingClientRect();
          return [r.left, r.top, r.width, r.height].map(Math.round).join();
        }).join(' '));
      }
      return [...out];
    });
    expect(seen, `${width}×${height}`).toHaveLength(1);
  }
});

test('꾹 누르고 있어도 장면·지도·버튼이 줄거나 움직이지 않는다', async ({ page }) => {
  const errors = await open(page, { size: { width: 1100, height: 800 }, at: 'ch03_route_204' });
  await expect.poll(() => onRoad(page)).toBe(true);
  // The site shrinks what is pressed; here the "button" is a whole picture, and its frame would show behind it.
  const held = async (sel) => {
    const at = page.locator(sel).first();
    const where = () => at.evaluate((n) => { const b = n.getBoundingClientRect(); return [b.x, b.y, b.width, b.height, getComputedStyle(n).transform]; });
    const before = await where();
    await page.mouse.move(before[0] + before[2] / 2, before[1] + before[3] / 2);
    await page.mouse.down();
    await page.waitForTimeout(250);
    expect(await where(), sel).toEqual(before);
    await page.mouse.move(1, 1);
    await page.mouse.up();
  };
  await held('.pk-road-view');
  await page.evaluate(async () => {
    const save = window.__pkDebug.getState();
    save.regions.sinnoh.stageId = 'ch02_jubilife';
    await window.__pkDebug.setState(save);
  });
  await held('.pk-road-view'); // a town has its picture too
  await mapOnStage(page);
  await held('.pk-town-layer.is-clickable');
  // In the dark the sea beside the map is dimmed just like the map, or its edges show.
  const dim = await page.evaluate(() => {
    const root = document.documentElement;
    const was = root.dataset.theme;
    const look = () => [getComputedStyle(document.querySelector('.pk-town-map')).filter, getComputedStyle(document.querySelector('.pk-town-layer'), '::before').filter];
    root.dataset.theme = 'dark';
    const dark = look();
    if (was) root.dataset.theme = was;
    else delete root.dataset.theme;
    return dark;
  });
  expect(dim[0]).toContain('brightness');
  expect(dim[1]).toBe(dim[0]);
  await page.evaluate(async () => {
    const save = window.__pkDebug.getState();
    save.regions.sinnoh.stageId = 'ch03_route_204';
    await window.__pkDebug.setState(save);
  });
  await held('.pk-ctrl-road [data-pk-action="wild"]');
  await page.evaluate(async () => {
    window.__pkFastAnim = false; // the scene stays until it is pressed
    const { renderMoveLearnModal } = await import('/v2/games/pokemon/ui/pt_windows.mjs');
    const mon = window.__pkDebug.getState().regions.sinnoh.party[0];
    document.querySelector('.game-host').append(renderMoveLearnModal(window.__pkDebug.getDb(), mon, 'mach-punch', { onReplace() {}, onSkip() {} }));
  });
  await page.locator('.pk-move-card.is-pick').first().click();
  await held('.pk-learn');
  expect(errors).toEqual([]);
});

test('배틀 시작: 승부를 걸어왔다 → 상대가 내보냈다 → 가랏, 그 사이 늘 다음 판이 눌린다', async ({ page }) => {
  const errors = await open(page, { size: { width: 390, height: 844 }, fast: false });
  await page.locator('.pk-ctrl-road [data-pk-action="wild"]').click();
  await readOn(page, async () => {
    const vs = page.locator('.pk-vs-banner:visible');
    if (await vs.count()) await vs.click().catch(() => {});
    return atCommands(page)();
  });
  const lines = await seen(page);
  expect(rising(order(lines, ['승부를 걸어왔다!', '내보냈다!', '가랏! 초염몽!'])), lines.join('\n')).toBe(true);
  // The one who asks is the one who sends out, and the Pokémon named is the one that stands there.
  const [, who] = lines.find((l) => l.includes('승부를 걸어왔다!')).match(/^(.+?)[이가] 승부를 걸어왔다!/);
  expect(lines.find((l) => l.includes('내보냈다!'))).toContain(who);
  expect(lines.find((l) => l.includes('내보냈다!'))).toContain((await page.locator('.pk-hud-enemy .pk-hud-name').textContent()).trim());
  // A board of dead buttons with nothing to press is what must never stand there.
  const flow = await page.evaluate(() => window.__flow);
  expect(flow.filter((r) => r.text.includes('내보냈다!') || r.text.startsWith('가랏!')).every((r) => r.cover || r.open)).toBe(true);
  expect(errors).toEqual([]);
});

test('배틀 끝: 이겼다 → 상대가 다시 나와 한마디 → 상금, 길로 돌아온다', async ({ page }) => {
  const errors = await open(page, { size: { width: 390, height: 844 }, battle: { team: [['396', 3, { moves: ['splash'], hp: 1 }]] } });
  await expect.poll(atCommands(page)).toBe(true);
  await page.locator('.pk-ctrl-battle .pk-cmd-fight').click();
  await page.locator('.pk-move-btn').first().click();
  await readOn(page, () => onRoad(page));
  const lines = await seen(page);
  expect(rising(order(lines, ['승부에서 이겼다!', '우와, 정말 강하다!', '상금'])), lines.join('\n')).toBe(true);
  // While the trainer speaks, the name tag is theirs and the HP window of the fallen Pokémon is gone.
  const word = (await page.evaluate(() => window.__flow)).filter((r) => r.text.includes('우와, 정말 강하다!'));
  expect(word.at(-1)).toMatchObject({ who: expect.stringContaining('지훈'), foe: '' });
  expect((await live(page)).money).toBeGreaterThan(5000);
  // One size of the `다음` plate through the whole turn.
  expect(new Set((await page.evaluate(() => window.__flow)).map((r) => r.plate).filter(Boolean)).size).toBe(1);
  expect(errors).toEqual([]);
});

test('쓰러지면 체력 창도 떠난다: 상대가 쓰러진 뒤와 다음 포켓몬을 묻는 동안 비어 있고, 내보내면 새 창', async ({ page }) => {
  const errors = await open(page, { size: { width: 390, height: 844 }, battle: { team: [['396', 3, { moves: ['splash'], hp: 1 }], ['399', 3, { moves: ['splash'] }]] } });
  await expect.poll(atCommands(page)).toBe(true);
  const hud = page.locator('.pk-hud-enemy');
  await expect(hud).toContainText('찌르꼬');
  await page.locator('.pk-ctrl-battle .pk-cmd-fight').click();
  await page.locator('.pk-move-btn').first().click();
  await expect(page.locator('[data-pk-battle-ask]')).toBeVisible({ timeout: 15000 });
  await expect(hud).toBeHidden();
  await page.locator('.pk-ask-pad .pk-cmd-fight').click();
  await expect(hud).toContainText('비버니');
  await expect(hud).toBeVisible();
  expect(errors).toEqual([]);
});

test('패배: 어두운 화면에서 한 줄씩, 마지막에 쉬는 곳', async ({ page }) => {
  const errors = await open(page, { size: { width: 390, height: 844 }, party: [['390', 3, { hp: 1, moves: ['splash'] }]], battle: { team: [['445', 60, { moves: ['slash'] }]] } });
  await expect.poll(atCommands(page)).toBe(true);
  await page.locator('.pk-ctrl-battle .pk-cmd-fight').click();
  await page.locator('.pk-move-btn').first().click();
  const dark = page.locator('.pk-ctrl-whiteout .pk-next-plate');
  await readOn(page, () => dark.isVisible(), '.pk-next-cover .pk-next-plate:visible');
  const said = [];
  for (let i = 0; i < 6 && await dark.isVisible(); i += 1) {
    said.push(await page.locator('.pk-dialogue-text').textContent());
    await dark.click();
    await page.waitForTimeout(150);
  }
  expect(said.length).toBeGreaterThanOrEqual(2);
  expect(new Set(said).size).toBe(said.length);
  const rs = await live(page);
  expect(rs.party[0].hp).toBeGreaterThan(1);
  expect(errors).toEqual([]);
});

test('모험하기: 이겨야 할 트레이너가 모두 몇 명 남았는지 단추가 말한다', async ({ page }) => {
  const at = 'ch05_route_206_207';
  await open(page, { at, rs: { stageProgress: { dialogueIdx: 999, afterDialogueIdx: 0, trainerIdx: 0, wildWins: 0, wildSteps: 9, rivalDone: true, scenes: { rival: 99, rivalWon: 99 } } } });
  const go = page.locator('.pk-ctrl-road [data-pk-action="wild"]');
  const [total, own] = await page.evaluate(async (id) => {
    const { mustCount } = await import('/v2/games/pokemon/engine/trainers.mjs');
    const db = window.__pkDebug.getDb();
    const road = db.story.stages.find((s) => s.id === id);
    return [mustCount(db, null, road).total, road.trainers.length];
  }, at);
  expect(total).toBeGreaterThan(own);
  await expect(go).toContainText(`트레이너 ${total}명 남음`);
  await page.evaluate(async (n) => { const s = window.__pkDebug.getState(); s.regions.sinnoh.stageProgress.trainerIdx = n; await window.__pkDebug.setState(s); }, own);
  await expect(go).toContainText(`트레이너 ${total - own}명 남음`);
});

test('야생 배틀의 글: 상대가 아니라 야생, 쓰러지면 군말 없이 길로', async ({ page }) => {
  const errors = await open(page, { size: { width: 390, height: 844 }, battle: { wild: ['399', 5, { moves: ['tackle'], hp: 1 }] } });
  await expect.poll(atCommands(page)).toBe(true);
  await page.locator('.pk-ctrl-battle .pk-cmd-fight').click();
  await page.locator('.pk-move-btn').first().click();
  await readOn(page, () => onRoad(page));
  const lines = await seen(page);
  expect(lines).toContain('야생 비버니는 쓰러졌다!');
  expect(lines.filter((l) => l.includes('상대 ') || l.includes('이겼다') || l.includes('물리쳤다'))).toEqual([]);
  expect(errors).toEqual([]);
});

/** Everybody has fainted; an egg does not count. */
const DOWN = [['392', 40, { hp: 0 }], ['396', 14, { hp: 0 }], ['447', 1, { isEgg: true }]];
const NOBODY = '싸울 수 있는 포켓몬이 없어요.';
const spent = (page) => page.evaluate(() => window.__spent || 0);
const dark = (page) => page.locator('.pk-ctrl-whiteout .pk-next-plate');
/** Reads the dark screen to its end and gives its lines back. */
async function readDark(page) {
  const said = [];
  for (let i = 0; i < 6 && await dark(page).isVisible(); i += 1) {
    said.push(await page.locator('.pk-dialogue-text').textContent());
    await dark(page).click();
    await page.waitForTimeout(150);
  }
  return said;
}

test('전원 기절: 길의 모험하기와 이야기의 다음은 배틀도 포인트도 없이 알려만 준다', async ({ page }) => {
  const errors = await open(page, { party: DOWN });
  const nothing = async (press) => {
    const was = await live(page);
    await press.click();
    await expect(page.locator('.game-host')).toContainText(NOBODY);
    await page.waitForTimeout(300);
    const now = await live(page);
    expect([now.activeBattle, now.stageId, now.party.map((m) => m.hp), now.stageProgress, await spent(page)])
      .toEqual([null, was.stageId, was.party.map((m) => m.hp), was.stageProgress, 0]);
    await expect(dark(page)).toHaveCount(0);
  };
  await nothing(page.locator('.pk-ctrl-road [data-pk-action="wild"]'));
  // The rival at the beginning of the same road.
  await open(page, { party: DOWN, rs: { stageProgress: { dialogueIdx: 999, afterDialogueIdx: 0, trainerIdx: 0, wildWins: 0, wildSteps: 0, rivalDone: false, scenes: { rival: 99 } } } });
  await nothing(page.locator('.pk-controls-slot [data-pk-opens="boss"]'));
  expect(errors).toEqual([]);
});

test('전원 기절: 이야기 중의 리그 방에서는 승부 없이 알리고, 그 방의 센터에서 회복한다', async ({ page }) => {
  const room = 'ch17_e4_bertha';
  const errors = await open(page, { at: room, party: DOWN, rs: { badges: ['1', '2', '3', '4', '5', '6', '7', '8'], stageProgress: { dialogueIdx: 999, afterDialogueIdx: 0, trainerIdx: 0, rivalDone: true, bossDone: false } } });
  await page.locator('.pk-controls-slot [data-pk-action="next"]').click();
  await expect(page.locator('.game-host')).toContainText(NOBODY);
  await page.waitForTimeout(300);
  let rs = await live(page);
  expect([rs.activeBattle, rs.stageId, rs.party[0].hp, await spent(page)]).toEqual([null, room, 0, 0]);
  await expect(dark(page)).toHaveCount(0);
  // Nobody is shut in: the League has its own Pokémon Center.
  await page.locator('.pk-controls-slot').getByRole('button', { name: '포켓몬센터' }).click();
  await page.locator('[data-pk-action="center-heal"]').click();
  await expect.poll(async () => (await live(page)).party.filter((m) => !m.isEgg).every((m) => m.hp === m.maxHp)).toBe(true);
  rs = await live(page);
  expect([rs.stageId, await spent(page)]).toEqual([room, 1]);
  expect(errors).toEqual([]);
});

test('전원 기절: 문도 길도 센터도 없는 곳에서는 0P로 마지막 포켓몬센터에 돌아가 모두 회복한다', async ({ page }) => {
  const road = 'kt10_route_17'; // the slope of the Cycling Road, before its end was reached
  const { errors, at, region } = await openJohto(page, { key: 'dc-game:pokemon:flow-kanto' });
  const { stages } = gameData('kanto_story');
  const by = Object.fromEntries(stages.map((s) => [s.id, s]));
  const past = [];
  for (let s = stages[0]; s.id !== road; s = by[s.nextStageId]) past.push(s.id);
  await at(road, { championCleared: false, nationalDex: false, completedStages: past, lastCenterStageId: 'kt07_celadon_city', stageProgress: { dialogueIdx: 999, afterDialogueIdx: 0, trainerIdx: 0, wildWins: 0, wildSteps: 9 } }, 'kanto');
  await patchState(page, (save) => { for (const m of save.regions.kanto.party) m.hp = 0; });
  const was = await region('kanto');
  await page.locator('.pk-ctrl-road [data-pk-action="wild"]').click();
  await expect(dark(page)).toBeVisible();
  const said = await readDark(page);
  expect(said[0]).toBe(NOBODY);
  expect(said[1]).toContain('포켓몬센터로 달려갔다');
  const rs = await region('kanto');
  expect(rs.stageId).toBe('kt07_celadon_city');
  expect(rs.party.every((m) => m.hp === m.maxHp)).toBe(true);
  expect([rs.activeBattle, rs.money, rs.pointsSpent || 0]).toEqual([null, was.money, was.pointsSpent || 0]);
  expect(errors).toEqual([]);
});

test('전원 기절: 리그 재도전은 되살릴 도구가 있으면 알리기만 하고, 없으면 0P로 센터에 돌아간다', async ({ page }) => {
  const again = async (bag) => {
    const errors = await open(page, { at: 'pg_home', party: DOWN, rs: { bag, lastCenterStageId: 'ch02_jubilife', championCleared: true, leagueRun: { step: 2 } } });
    await page.locator('.pk-controls-slot [data-pk-action="next"]').click();
    return errors;
  };
  const errors = await again({ potion: 2, revive: 1 });
  await expect(page.locator('.game-host')).toContainText(NOBODY);
  await page.waitForTimeout(300);
  let rs = await live(page);
  expect([rs.leagueRun, rs.activeBattle, rs.bag.revive, rs.party[0].hp, await spent(page)]).toEqual([{ step: 2 }, null, 1, 0, 0]);
  await expect(dark(page)).toHaveCount(0);

  errors.push(...await again({ potion: 2 }));
  await expect(dark(page)).toBeVisible();
  const said = await readDark(page);
  expect(said[0]).toBe(NOBODY);
  expect(said[1]).toContain('포켓몬센터로 달려갔다');
  rs = await live(page);
  expect([rs.leagueRun, rs.activeBattle, rs.bag.potion, await spent(page)]).toEqual([null, null, 2, 0]);
  expect(rs.party.filter((m) => !m.isEgg).every((m) => m.hp === m.maxHp)).toBe(true);
  expect(errors).toEqual([]);
});

// A battle lost after a level was won in it: what the Pokémon may learn and become is asked first, then the dark screen.
/** Grotle (31, 1 EXP short of 32 = leech-seed, and Torterra with earthquake) beats the first foe; the second one takes it down. */
const grotle = () => {
  const { species } = gameData('pokedex');
  return [['388', 31, { hp: 1, exp: gameData('rules').expTables[species['388'].growthRate][31] - 1, moves: ['razor-leaf', 'tackle', 'bite', 'absorb'] }]];
};
const LOST = { team: [['396', 3, { moves: ['splash'], hp: 1 }], ['445', 60, { moves: ['slash'] }]] };
const FINE = 32 * 8; // the strongest is Lv.32 by now, no badge
const learn = (page) => page.locator('[data-pk-modal="move-learn"]');
const evolving = (page) => page.locator('[data-pk-modal="evolution"]');
/** Fights with the first move until the question of `leech-seed` stands there. */
async function loseToQuestion(page) {
  await expect.poll(atCommands(page)).toBe(true);
  await readOn(page, async () => {
    if (await learn(page).isVisible()) return true;
    if (await atCommands(page)()) await page.locator('.pk-ctrl-battle .pk-cmd-fight').click({ timeout: 1000 }).catch(() => {});
    const move = page.locator('.pk-move-btn').first();
    if (await move.isVisible()) await move.click({ timeout: 1000 }).catch(() => {});
    return false;
  }, '.pk-next-cover .pk-next-plate:visible');
  await expect(learn(page)).toContainText('씨뿌리기');
  await expect(dark(page)).toHaveCount(0);
}
const slugs = (mon) => mon.moves.map((m) => m.slug);

test('진 배틀 뒤: 기술 → 진화 → 진화한 뒤의 기술을 묻고 나서 암전 두 줄, 센터. 돈은 한 번만 준다', async ({ page }) => {
  const errors = await open(page, { size: { width: 390, height: 844 }, party: grotle(), battle: LOST });
  await loseToQuestion(page);
  await learn(page).getByRole('button', { name: '흡수를 잊고 배우기' }).click();
  await expect(evolving(page)).toBeVisible();
  await expect(dark(page)).toHaveCount(0);
  await evolving(page).locator('[data-pk-evo="confirm"]').click();
  await expect(learn(page)).toContainText('지진');
  await expect(dark(page)).toHaveCount(0);
  await learn(page).getByRole('button', { name: '몸통박치기를 잊고 배우기' }).click();
  await expect(dark(page)).toBeVisible();
  const said = await readDark(page);
  expect(said).toHaveLength(2);
  expect(said[0]).toContain(`${FINE}원을 건넸다…`);
  expect(said[1]).toContain('포켓몬센터로 달려갔다');
  await expect(page.locator('.pk-dialogue-text')).toContainText('포켓몬센터입니다.');
  await expect(page.locator('.pk-modal-backdrop')).toHaveCount(0);
  const rs = await live(page);
  const [mon] = rs.party;
  expect([mon.key, mon.level, slugs(mon), mon.hp]).toEqual(['389', 32, ['razor-leaf', 'earthquake', 'bite', 'leech-seed'], mon.maxHp]);
  expect([rs.activeBattle, rs.money]).toEqual([null, 5000 - FINE]);
  expect(errors).toEqual([]);
});

test('진 배틀 뒤: 배우지 않고 진화도 멈추면 그대로 암전과 센터로 이어진다', async ({ page }) => {
  const errors = await open(page, { size: { width: 390, height: 844 }, party: grotle(), battle: LOST });
  await loseToQuestion(page);
  await learn(page).getByRole('button', { name: '배우지 않기' }).click();
  await page.locator('[data-pk-learn-skip="yes"]').click();
  await evolving(page).locator('[data-pk-evo="cancel"]').click();
  await expect(dark(page)).toBeVisible();
  expect(await readDark(page)).toHaveLength(2);
  await expect(page.locator('.pk-dialogue-text')).toContainText('포켓몬센터입니다.');
  await expect(page.locator('.pk-modal-backdrop')).toHaveCount(0);
  const rs = await live(page);
  const [mon] = rs.party;
  expect([mon.key, mon.level, slugs(mon), mon.hp]).toEqual(['388', 32, ['razor-leaf', 'tackle', 'bite', 'absorb'], mon.maxHp]);
  expect([rs.activeBattle, rs.money]).toEqual([null, 5000 - FINE]);
  expect(errors).toEqual([]);
});

test('진 배틀 뒤: 첫 라이벌전은 져도 묻고 나서 암전 없이 라이벌의 말로 이어진다', async ({ page }) => {
  const at = 'ch01_starter_pick';
  const { scenes } = gameData('sinnoh_story').stages.find((s) => s.id === at);
  const errors = await open(page, {
    size: { width: 390, height: 844 }, at, party: grotle(), battle: { ...LOST, opts: { kind: 'boss', special: { kind: 'story', softLoss: true } } },
    rs: { rivalName: '용식', stageProgress: { dialogueIdx: 999, afterDialogueIdx: 0, trainerIdx: 0, rivalDone: false, scenes: { names: 99, rival: 99 } } },
  });
  await loseToQuestion(page);
  await learn(page).getByRole('button', { name: '흡수를 잊고 배우기' }).click();
  await evolving(page).locator('[data-pk-evo="cancel"]').click();
  await expect(page.locator('.pk-dialogue-text')).toContainText(scenes.rivalLost[0].text.split('!')[0]);
  await expect(dark(page)).toHaveCount(0);
  let rs = await live(page);
  expect([rs.activeBattle, rs.money, rs.stageProgress.rivalDone, slugs(rs.party[0])[3]]).toEqual([null, 5000, true, 'leech-seed']);
  // The story goes on from there: the rest of the scene, and out of the stage's battle for good.
  // Looked up in the lines shown so far: a second press can land before the first one has moved the line on.
  await readOn(page, async () => (await seen(page)).some((l) => l.includes('졌다고 풀 죽을 것 없다')));
  rs = await live(page);
  expect([rs.activeBattle, rs.money]).toEqual([null, 5000]);
  expect(errors).toEqual([]);
});

test('진 배틀 뒤: 묻는 동안 새로고침하면 센터에서 다시 묻고, 돈이 또 줄지 않는다', async ({ page }) => {
  const errors = await open(page, { size: { width: 390, height: 844 }, party: grotle(), battle: LOST });
  await loseToQuestion(page);
  const was = await live(page);
  expect(was.money).toBe(5000 - FINE);
  const reload = async () => {
    await openGame(page, { key: 'dc-game:pokemon:flow-test' }); // nothing is saved by hand: the loss was, before the question
    await expect(page.locator('.pk-controls-slot button:enabled').first()).toBeVisible();
    await expect(dark(page)).toHaveCount(0);
    const rs = await live(page);
    expect([rs.stageId, rs.lastCenterStageId, rs.activeBattle, rs.money, rs.party[0].key, rs.party[0].level]).toEqual([was.stageId, was.lastCenterStageId, null, 5000 - FINE, '388', 32]);
    expect(rs.party[0].hp).toBe(rs.party[0].maxHp);
    await expect(page.locator('.pk-controls-slot').getByRole('button', { name: '포켓몬센터', includeHidden: true })).toBeVisible();
  };
  for (let i = 0; i < 2; i += 1) { // the question left open comes back, however often the page is read again
    await reload();
    await expect(learn(page)).toContainText('씨뿌리기');
  }
  await learn(page).getByRole('button', { name: '흡수를 잊고 배우기' }).click();
  await evolving(page).locator('[data-pk-evo="cancel"]').click();
  await expect(page.locator('.pk-modal-backdrop')).toHaveCount(0);
  await expect(dark(page)).toHaveCount(0); // the way to the Center was gone already
  await expect.poll(async () => (await onDisk(page)).pendingAsk?.length ?? 0).toBe(0); // the server, not the screen: a reload reads only that
  await reload(); // and what was answered is not asked again
  await page.waitForTimeout(300);
  await expect(page.locator('.pk-modal-backdrop')).toHaveCount(0);
  expect(slugs((await live(page)).party[0])[3]).toBe('leech-seed');
  expect(errors).toEqual([]);
});
