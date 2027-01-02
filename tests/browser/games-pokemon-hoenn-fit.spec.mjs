/** Hoenn's screens at every size: nothing past the edge of the page or of its window, the Mega switch inside the button board, and no text falls apart where the letters are wider. */
import { test, expect } from '@playwright/test';
import { mkdirSync, readFileSync } from 'node:fs';
import { gameData, openGame, openPlace, patchState } from './games-kit.mjs';

const SIZES = [[320, 640], [360, 640], [390, 844], [420, 740], [844, 390], [1180, 600]];
const SHOTS = process.env.PK_SHOTS_DIR || '';
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
const RULES = gameData('hoenn_rules');
const STORY = gameData('hoenn_story').stages.map((s) => s.id);
const GYMS = Object.keys(gameData('hoenn_gym_puzzles').gyms);
/** The check of the tidy spec itself, so that both always ask the same: what is wrong with the texts of the top window. */
const TIDY = readFileSync(new URL('./games-pokemon-tidy.spec.mjs', import.meta.url), 'utf8').match(/^const TIDY = (\(\) => \{\n[\s\S]*?\n\});$/m)[1];

/** What sticks out sideways: the page, the window, and everything in it that is not inside a box that scrolls by itself. */
const faults = (page) => page.evaluate(() => {
  const root = document.documentElement;
  const out = [];
  if (root.scrollWidth > root.clientWidth) out.push(`page +${root.scrollWidth - root.clientWidth}`);
  const host = document.querySelector('.game-host');
  const top = [...host.querySelectorAll('.pk-pkd-layer .pk-pcx-layer-card, .pk-modal-backdrop .pk-modal')].at(-1) || host;
  const [box, room] = [top.getBoundingClientRect(), host.getBoundingClientRect()];
  if (box.left < room.left - 1 || box.right > room.right + 1) out.push(`window ${Math.round(box.left)}~${Math.round(box.right)}`);
  if (top !== host && (box.top < -1 || box.bottom > innerHeight + 1)) out.push(`window ${Math.round(box.top)}~${Math.round(box.bottom)} of ${innerHeight}`);
  for (const name of top.querySelectorAll('.pk-mdv-plate strong')) if (name.scrollWidth > name.clientWidth + 1) out.push(`name cut ${name.textContent}`);
  for (const body of [top, ...top.querySelectorAll('.pk-modal-body')]) if (body.scrollWidth > body.clientWidth + 1) out.push(`${body.className} scrolls +${body.scrollWidth - body.clientWidth}`);
  const scrolls = (n) => { for (let p = n.parentElement; p && p !== top; p = p.parentElement) if (/(auto|scroll|hidden|clip)/.test(getComputedStyle(p).overflowX)) return true; return false; };
  for (const n of top.querySelectorAll('button, input, p, strong, small, h3, table')) {
    const r = n.getBoundingClientRect();
    if (r.width && r.height && (r.right > Math.min(box.right, root.clientWidth) + 1.5 || r.left < Math.max(0, box.left) - 1.5) && !scrolls(n)) out.push(`${n.className || n.tagName} ${Math.round(r.left)}~${Math.round(r.right)} ${n.textContent.slice(0, 16)}`);
  }
  return out.slice(0, 5);
});

async function openHoenn(page) {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.route(/\/data\/regions\.json$/, (route) => route.fulfill({ contentType: 'application/json', body: JSON.stringify(gameData('regions').map((r) => (r.id === 'hoenn' ? { ...r, playable: true } : r))) }));
  await openGame(page, { key: 'dc-game:pokemon:hoenn-fit', points: 1279 });
  /** `open`: the stage not done yet, with everything before it behind the player. */
  const at = (stageId, { open = null, party = null, ...more } = {}) => patchState(page, async (whole, [stage, ids, badges, hms, team, over]) => {
    const { createEmptyRegionState, normalizeRegionState } = await import('/v2/games/pokemon/engine/state.mjs');
    const { createMon } = await import('/v2/games/pokemon/engine/pokemon.mjs');
    const db = window.__pkDebug.getDb();
    // The longest names and moves there are, and the two with two Mega forms.
    const longest = (list) => [...list].sort((a, b) => b.nameKo.length - a.nameKo.length);
    const moves = longest(Object.values(db.moves)).slice(0, 4).map((m) => m.slug);
    const make = ([key, level, opts]) => createMon(db, key, level, { moves, shiny: false, nature: 'naughty', ...opts });
    const stones = Object.fromEntries(Object.values(db.pokedex.megaForms).filter((f) => f.item && db.pokedex.species[f.base]).map((f) => [f.item, 1]));
    whole.currentRegion = 'hoenn';
    whole.regions.hoenn = normalizeRegionState({
      ...createEmptyRegionState('hoenn'), started: true, variant: 'ruby', playerName: '재효재효', starterKey: '252', starterSlug: 'treecko', money: 9999999, stageId: stage, completedStages: ids, badges, hms,
      stageProgress: { dialogueIdx: 999, afterDialogueIdx: 999, trainerIdx: 999, bossDone: true, rivalDone: true, wildBossDone: true }, hoenn: { soot: 3000, megaSeen: ['6-mega-x', '150-mega-y'], regiSeal: false },
      bag: { potion: 99, 'poke-ball': 99, 'full-restore': 3, 'mega-bracelet': 1, 'soot-sack': 1, 'eon-flute': 1, 'root-fossil': 1, 'claw-fossil': 1, 'mach-bike': 1, ...stones },
      party: (team || [['6', 100, { heldItem: 'charizardite-x' }], ['150', 100, { heldItem: 'mewtwonite-y' }], ...longest(Object.values(db.pokedex.species)).slice(0, 4).map((s) => [s.key, 100])]).map(make), ...over,
    }, 'hoenn');
  }, [stageId, open ? STORY.slice(0, STORY.indexOf(open)) : STORY, RULES.badges.map((b) => b.id), RULES.hms.map((h) => h.id), party, { championCleared: !open, nationalDex: !open, ...more }]);
  return { errors, at };
}
const shut = async (page) => { while (await page.locator('.pk-modal-backdrop [data-pk-close]').count()) await page.locator('.pk-modal-backdrop [data-pk-close]').last().click(); };
const frames = (page) => page.evaluate(() => new Promise((done) => { requestAnimationFrame(() => requestAnimationFrame(done)); }));
const windowUp = (page) => expect(page.locator('.pk-modal-backdrop .pk-modal').last()).toBeVisible();

/** Each stop calls `look(name)`. */
const TOURS = {
  async 메뉴(page, at, look) {
    await at('hn_tw_lilycove');
    await look('town');
    for (const menu of ['cards', 'pokedex', 'journey', 'bag', 'party', 'pc', 'regions']) {
      await page.evaluate((m) => window.__pkDebug.openMenu(m), menu);
      await windowUp(page);
      await look(menu);
      await shut(page);
    }
    // Both with two forms: three buttons beside the name.
    await page.evaluate(() => window.__pkDebug.openMenu('party'));
    for (const [i, met, unmet] of [[0, '6-mega-x', '6-mega-y'], [1, '150-mega-y', '150-mega-x']]) {
      await page.locator('.pk-ptx-card').nth(i).click();
      await page.locator('.pk-ptp-cmd').first().click();
      await look(`detail-${i}`);
      for (const key of [met, unmet]) {
        await page.locator(`[data-pk-form="${key}"]`).click();
        await look(`detail-${key}`);
      }
      await page.locator('[data-pk-detail="close"]').click();
    }
    await shut(page);
    // The longest name of a form, beside its one switch.
    await at('hn_tw_lilycove', { party: [['214', 100, { heldItem: 'heracronite' }]], hoenn: { megaSeen: ['214-mega'] } });
    await page.evaluate(() => window.__pkDebug.openMenu('party'));
    await page.locator('.pk-ptx-card').first().click();
    await page.locator('.pk-ptp-cmd').first().click();
    await page.locator('[data-pk-form="214-mega"]').click();
    await look('detail-214-mega');
    await page.locator('[data-pk-detail="close"]').click();
    await shut(page);
  },
  async 시설(page, at, look) {
    for (const [stage, id] of [
      ['hn_tw_rustboro', 'fossil'], ['hn_tw_lilycove', 'dept_store'], ['hn_pg_battle_resort', 'frontier'], ['hn_pg_battle_resort', 'daycare_second'], ['hn_rt113', 'soot_glass'], ['hn_trick_house', 'trick_house'],
      ['hn_sealed_chamber', 'regi_seal'], ['hn_tw_mossdeep', 'soaring'], ['hn_tw_mauville', 'food_court'], ['hn_tw_mauville', 'ultimate_studio'], ['hn_tw_slateport', 'market'], ['hn_tw_lavaridge', 'hot_spring'],
    ]) {
      await at(stage);
      await look(`place-${id}`);
      await openPlace(page, id);
      await windowUp(page);
      await look(id);
      await shut(page);
    }
  },
  async 체육관과배틀(page, at, look) {
    for (const id of GYMS) {
      await at(id, { open: id, stageProgress: { dialogueIdx: 999, trainerIdx: 0 } });
      await expect(page.locator('.pk-gym-canvas')).toHaveAttribute('data-pk-gym-canvas', id);
      await look(id);
    }
    await at('hn_mi_cave');
    await look('mirage');
    await at('hn_rt113');
    await page.locator('[data-pk-action="wild"]').click();
    await expect(page.locator('.pk-cmd-fight')).toBeEnabled({ timeout: 20000 });
    await look('battle');
    for (const board of ['fight', 'bag', 'mon']) {
      await page.locator(`.pk-cmd-${board}`).click();
      if (board === 'fight') await expect(page.locator('.pk-mega-btn')).toHaveAttribute('data-pk-mega', 'ready');
      await look(`battle-${board}`);
      await page.locator('.pk-ctrl-battle .pk-pt-back').click();
    }
  },
};

for (const [name, tour] of Object.entries(TOURS)) {
  test(`${name}: 여섯 화면 크기에서 가로로 넘치지 않고 창이 화면 안에 선다`, async ({ page }) => {
    test.setTimeout(150000);
    const { errors, at } = await openHoenn(page);
    const bad = [];
    await tour(page, at, async (stop) => {
      for (const [width, height] of SIZES) {
        await page.setViewportSize({ width, height });
        await frames(page);
        const found = await faults(page);
        if (found.length) bad.push(`${stop} ${width}×${height}: ${found.join(' / ')}`);
        if (SHOTS) await page.screenshot({ path: `${SHOTS}/hoenn-${stop}-${width}x${height}.png` });
      }
      await page.setViewportSize({ width: 1180, height: 800 });
    });
    expect(bad).toEqual([]);
    expect(errors).toEqual([]);
  });

  test(`${name}: 글자가 6% 넓은 폰에서도 글자가 꺾이거나 겹치거나 잘리지 않는다`, async ({ page }) => {
    test.setTimeout(150000);
    const { errors, at } = await openHoenn(page);
    await asPhone(page, { width: 360, height: 640, top: 170, wide: true });
    const bad = [];
    await tour(page, at, async (stop) => {
      await page.waitForTimeout(120);
      const found = await page.evaluate(`(${TIDY})()`);
      if (found.length) bad.push(`${stop}: ${found.join(' / ')}`);
      if (SHOTS) await page.screenshot({ path: `${SHOTS}/hoenn-wide-${stop}.png` });
    });
    expect(bad).toEqual([]);
    expect(errors).toEqual([]);
  });
}

/** The site on a phone: `top` above the game, 12px beside it, with `wide` letters 6% wider than here. */
async function asPhone(page, { width, height, top, wide = false }) {
  await page.setViewportSize({ width, height });
  if (wide) await page.addStyleTag({ content: '.game-host, .game-host * { letter-spacing: 0.06em !important; }' });
  await page.evaluate((px) => {
    const host = document.querySelector('.game-host');
    document.body.style.margin = '0';
    const [head, wrap] = [document.createElement('div'), document.createElement('div')];
    head.style.height = `${px}px`;
    wrap.style.padding = '0 12px';
    host.before(head, wrap);
    wrap.append(host);
  }, top);
}

for (const [width, height] of [[320, 640], [360, 640], [390, 664], [390, 844]]) {
  test(`폰 ${width}×${height}: 메가 스위치가 있어도 싸우기 판의 높이와 무대 크기가 그대로다(낮은 폰은 170px 안)`, async ({ page }) => {
    test.setTimeout(60000);
    const { errors, at } = await openHoenn(page);
    await asPhone(page, { width, height, top: 170 });
    const look = () => page.evaluate(() => {
      const slot = document.querySelector('.pk-controls-slot');
      const box = (n) => { const r = n.getBoundingClientRect(); return { x: r.x, y: r.y, r: r.right, b: r.bottom }; };
      const buttons = [...slot.querySelectorAll('button')].filter((b) => b.offsetWidth).map((b) => ({ name: b.className.split(' ')[0], ...box(b) }));
      const room = box(slot);
      return {
        stage: ['width', 'height'].map((k) => Math.round(document.querySelector('.pk-stage').getBoundingClientRect()[k])),
        panel: Math.round(slot.firstElementChild.getBoundingClientRect().height),
        out: buttons.filter((b) => b.x < room.x - 1 || b.r > room.r + 1 || b.b > innerHeight + 1).map((b) => b.name),
        over: buttons.flatMap((a, i) => buttons.slice(i + 1).filter((b) => a.x < b.r - 1 && b.x < a.r - 1 && a.y < b.b - 1 && b.y < a.b - 1).map((b) => `${a.name} ${b.name}`)),
        small: buttons.filter((b) => b.r - b.x < 39.5 || b.b - b.y < 31.5).map((b) => b.name),
      };
    });
    const fight = async (bag) => {
      await at('hn_rt113', { bag });
      await page.locator('[data-pk-action="wild"]').click();
      await expect(page.locator('.pk-cmd-fight')).toBeEnabled({ timeout: 20000 });
      await page.locator('.pk-cmd-fight').click();
      await expect(page.locator('.pk-mega-btn')).toHaveCount(bag['mega-bracelet'] ? 1 : 0);
      await page.waitForTimeout(120);
      return look();
    };
    const plain = await fight({});
    const mega = await fight({ 'mega-bracelet': 1 });
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/hoenn-mega-phone-${width}x${height}.png` });
    expect(mega).toMatchObject({ stage: plain.stage, out: [], over: [], small: [] });
    expect(Math.abs(mega.panel - plain.panel)).toBeLessThanOrEqual(1); // a height rounded either way
    if (height < 700) expect(mega.panel).toBeLessThanOrEqual(170); // a taller page has room for a line of its own above the moves
    expect(errors).toEqual([]);
  });
}
