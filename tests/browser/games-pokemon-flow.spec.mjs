// How a battle opens and closes, and how large the picture stays: the picture never changes size between the boards,
// a wide and low window puts the buttons beside it, and there is always something under the lines that answers.
import { test, expect } from '@playwright/test';

/** Route 203 with a party. `battle`: a battle at once. `at`: another place. */
async function open(page, { size = { width: 1280, height: 800 }, battle = null, at = null, party = null, rs = {}, fast = true, money = 5000 } = {}) {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.setViewportSize(size);
  await page.goto(`http://127.0.0.1:${process.env.PK_PORT || '4173'}/v2/games/pokemon/data/regions.json`);
  await page.addStyleTag({ url: '/v2/style.css' });
  await page.evaluate(async ([battle, at, party, more, fast, money]) => {
    window.__pkFastAnim = fast;
    document.body.innerHTML = '<div class="game-host"></div><div id="toast" hidden></div>';
    const { mount } = await import('/v2/games/pokemon/main.mjs');
    await mount(document.querySelector('.game-host'), {
      store: { key: 'dc-game:pokemon:flow-test', set() {} }, points: { balance: () => 50, spend: () => true },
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
        : createBattle(db, { ...base, kind: 'trainer', enemyTrainer: { id: 'flow-youngster', nameKo: '지훈', title: '반바지 꼬마', sprite: 'trainers/youngster.png', outro: '우와, 정말 강하다!', prizeMoney: 160, team: battle.team } });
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

for (const [name, size, side] of [
  ['넓고 낮은 창', { width: 1280, height: 600 }, true], ['데스크톱', { width: 1280, height: 860 }, false],
  ['폰', { width: 390, height: 844 }, false], ['작은 폰', { width: 320, height: 640 }, false]]) {
  test(`게임 화면 크기: ${name}(${size.width}×${size.height})에서 판을 바꿔도 그대로, 스크롤 없음`, async ({ page }) => {
    const errors = await open(page, { size, battle: { wild: ['399', 5] } });
    await expect.poll(atCommands(page)).toBe(true);
    const root = page.locator('.pk-root');
    await expect.poll(() => root.evaluate((n) => n.classList.contains('is-side'))).toBe(side);
    const stage = await box(page, '.pk-stage');
    const same = async (label) => {
      await page.waitForTimeout(120);
      expect(await box(page, '.pk-stage'), label).toEqual(stage);
      expect(await page.evaluate(() => [document.documentElement.scrollHeight - innerHeight > 1, document.documentElement.scrollWidth > innerWidth]), label).toEqual([false, false]);
      if (side) {
        const [, card] = await box(page, '.pk-viewport-card');
        const [, board] = await box(page, '.pk-controls-slot > *');
        expect(Math.abs(card - board), `${label}: 판과 화면의 높이`).toBeLessThanOrEqual(1);
      }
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
    if (side) expect(stage[0]).toBeGreaterThanOrEqual(520);
    expect(errors).toEqual([]);
  });
}

test('옆 배치: 창 높이가 바뀌면 자연스럽게 오가고, 명령 넷은 원작의 터치스크린 자리', async ({ page }) => {
  const errors = await open(page, { size: { width: 1280, height: 600 }, battle: { wild: ['399', 5] } });
  await expect.poll(atCommands(page)).toBe(true);
  const root = page.locator('.pk-root');
  await expect(root).toHaveClass(/is-side/);
  const at = await page.evaluate(() => Object.fromEntries(['fight', 'bag', 'run', 'mon'].map((k) => {
    const b = document.querySelector(`.pk-ctrl-battle .pk-cmd-${k}`).getBoundingClientRect();
    return [k, { l: b.left, t: b.top, w: b.width, h: b.height }];
  })));
  expect(at.fight.w).toBeGreaterThan(at.bag.w * 2.5);
  expect(at.bag.t).toBe(at.run.t);
  expect(at.run.t).toBe(at.mon.t);
  expect(at.bag.t).toBeGreaterThan(at.fight.t + at.fight.h);
  expect(at.bag.l < at.run.l && at.run.l < at.mon.l).toBe(true);
  // The buttons are to the right of the picture, their tops in line.
  expect(await page.evaluate(() => {
    const s = document.querySelector('.pk-viewport-card').getBoundingClientRect();
    const c = document.querySelector('.pk-controls-area').getBoundingClientRect();
    return [Math.round(c.left - s.right), Math.round(c.top - s.top)];
  })).toEqual([8, 0]);
  await page.setViewportSize({ width: 1280, height: 900 });
  await expect(root).not.toHaveClass(/is-side/);
  expect(await box(page, '.pk-stage')).toEqual([596, 373]);
  await page.setViewportSize({ width: 480, height: 640 });
  await expect(root).not.toHaveClass(/is-side/);
  await page.setViewportSize({ width: 1280, height: 600 });
  await expect(root).toHaveClass(/is-side/);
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

test('모험하기: 이야기 트레이너를 다 이긴 뒤에야 곁 트레이너가 나오고, 단추가 몇 명 남았는지 말한다', async ({ page }) => {
  await open(page);
  const go = page.locator('.pk-ctrl-road [data-pk-action="wild"]');
  const total = await page.evaluate(() => window.__pkDebug.getDb().story.stages.find((s) => s.id === 'ch02_route_203').trainers.length);
  await expect(go).toContainText(`트레이너 ${total}명 남음`);
  await page.evaluate(async (n) => { const s = window.__pkDebug.getState(); s.regions.sinnoh.stageProgress.trainerIdx = n; await window.__pkDebug.setState(s); }, total);
  await expect(go).not.toContainText('남음');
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
