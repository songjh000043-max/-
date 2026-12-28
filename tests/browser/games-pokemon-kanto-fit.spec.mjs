/** Kanto's screens and facilities at every size: nothing past the edge of the page or of its window, and no text falls apart where the letters are wider. */
import { test, expect } from '@playwright/test';
import { mkdirSync, readFileSync } from 'node:fs';
import { gameData, openGame, openPlace, patchState, setPane } from './games-kit.mjs';

const SIZES = [[1180, 600], [600, 800], [420, 800], [320, 640], [1440, 900, 420], [1440, 900, 320]];
const SHOTS = process.env.PK_SHOTS_DIR || '';
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
const [STORY, BADGES] = [gameData('kanto_story').stages.map((s) => s.id), gameData('kanto_rules').badges.map((b) => b.id)];
const TOWER = 'kt06_pokemon_tower';
/** The check of the tidy spec itself, so that both always ask the same: what is wrong with the texts of the top window. */
const TIDY = readFileSync(new URL('./games-pokemon-tidy.spec.mjs', import.meta.url), 'utf8').match(/^const TIDY = (\(\) => \{\n[\s\S]*?\n\});$/m)[1];

/** What sticks out sideways: the page, the window, and everything in it that is not inside a box that scrolls by itself. */
const faults = (page) => page.evaluate(() => {
  const root = document.documentElement;
  const out = [];
  if (root.scrollWidth > root.clientWidth) out.push(`page +${root.scrollWidth - root.clientWidth}`);
  const host = document.querySelector('.game-host');
  const top = [...host.querySelectorAll('.pk-modal-backdrop .pk-modal')].at(-1) || host;
  const [box, room] = [top.getBoundingClientRect(), host.getBoundingClientRect()];
  if (box.left < room.left - 1 || box.right > room.right + 1) out.push(`window ${Math.round(box.left)}~${Math.round(box.right)}`);
  for (const body of [top, ...top.querySelectorAll('.pk-modal-body')]) if (body.scrollWidth > body.clientWidth + 1) out.push(`${body.className} scrolls +${body.scrollWidth - body.clientWidth}`);
  const scrolls = (n) => { for (let p = n.parentElement; p && p !== top; p = p.parentElement) if (/(auto|scroll|hidden|clip)/.test(getComputedStyle(p).overflowX)) return true; return false; };
  for (const n of top.querySelectorAll('button, input, p, strong, small, h3, table')) {
    const r = n.getBoundingClientRect();
    if (r.width && r.height && (r.right > Math.min(box.right, root.clientWidth) + 1.5 || r.left < Math.max(0, box.left) - 1.5) && !scrolls(n)) out.push(`${n.className || n.tagName} ${Math.round(r.left)}~${Math.round(r.right)} ${n.textContent.slice(0, 16)}`);
  }
  return out.slice(0, 5);
});

async function openKanto(page) {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.route(/\/data\/regions\.json$/, (route) => route.fulfill({ contentType: 'application/json', body: JSON.stringify(gameData('regions').map((r) => (r.id === 'kanto' ? { ...r, playable: true } : r))) }));
  await openGame(page, { key: 'dc-game:pokemon:kanto-fit', points: 1279 });
  const at = (stageId, { until = null, ...more } = {}) => patchState(page, async (whole, [stage, ids, badges, over]) => {
    const { createEmptyRegionState } = await import('/v2/games/pokemon/engine/state.mjs');
    const { createMon } = await import('/v2/games/pokemon/engine/pokemon.mjs');
    const db = window.__pkDebug.getDb();
    // The longest names and moves there are.
    const longest = (list) => [...list].sort((a, b) => b.nameKo.length - a.nameKo.length);
    const moves = longest(Object.values(db.moves)).slice(0, 4).map((m) => m.slug);
    whole.currentRegion = 'kanto';
    whole.regions.kanto = {
      ...createEmptyRegionState('kanto'), started: true, playerName: '재효재효', starterKey: '1', starterSlug: 'bulbasaur', money: 9999999, stageId: stage, completedStages: ids, badges,
      hms: ['cut', 'strength', 'surf', 'fly'], stageProgress: { dialogueIdx: 999, afterDialogueIdx: 999, trainerIdx: 999, bossDone: true, rivalDone: true, wildBossDone: true },
      bag: { potion: 99, 'poke-ball': 99, 'coin-case': 1, 'dome-fossil': 1, 'helix-fossil': 1, 'full-restore': 3, 'max-potion': 2, revive: 5, 'yellow-flute': 1 }, coins: 9999, repelRemaining: 2, repelActiveType: 'super-repel',
      party: longest(Object.values(db.pokedex.species)).slice(0, 6).map((s) => createMon(db, s.key, 100, { moves, shiny: false, nature: 'naughty' })), ...over,
    };
  }, [stageId, until ? [...STORY.slice(0, STORY.indexOf(until)), ...(more.held ? [] : [until])] : STORY.filter((id) => id !== more.open), BADGES, { championCleared: !until, ...more.over }]);
  return { errors, at };
}
const shut = async (page) => { while (await page.locator('.pk-modal-backdrop [data-pk-close]').count()) await page.locator('.pk-modal-backdrop [data-pk-close]').last().click(); };
const frames = (page) => page.evaluate(() => new Promise((done) => { requestAnimationFrame(() => requestAnimationFrame(done)); }));
const windowUp = (page) => expect(page.locator('.pk-modal-backdrop .pk-modal').last()).toBeVisible();

/** Goes past everything there is to look at and calls `look(name)` at each stop. */
async function tour(page, at, look) {
  await at('kt07_celadon_city');
  await look('town');
  for (const menu of ['map', 'cards', 'pokedex', 'journey', 'bag', 'party', 'pc', 'regions']) {
    await page.evaluate((m) => window.__pkDebug.openMenu(m), menu);
    await windowUp(page);
    await look(menu);
    await shut(page);
  }
  for (const [stage, id] of [
    ['kt07_celadon_city', 'dept_store'], ['kt07_celadon_city', 'game_corner'], ['kt10_fuchsia_city', 'safari'], ['kpg_four_island', 'daycare'], ['kt05_route_5', 'daycare_solo'],
    ['kpg_seven_island', 'trainer_tower'], ['kt11_cinnabar_island', 'fossil_lab'], ['kt02_pewter_city', 'tutor_seismic_toss'],
  ]) {
    await at(stage);
    await look(`place-${id}`);
    await openPlace(page, id);
    await windowUp(page);
    await look(id);
    if (id === 'trainer_tower') {
      await page.locator('[data-tt-start="knockout"]').click();
      await page.locator('[data-tt-bag]').click();
      await look('tower-floor');
    }
    await shut(page);
    if (id === 'safari') {
      await openPlace(page, id);
      await page.locator('[data-pk-safari="enter"]').click();
      await expect(page.locator('.pk-sfr')).toBeVisible();
      await look('safari-game');
    }
  }
  for (const [stage, id] of [['kt05_vermilion_gym', 'vermilion_trash'], ['kt07_rocket_hideout', 'hideout_spin'], ['kt09_silph_co', 'silph_warp'], ['kt09_saffron_gym', 'saffron_warp'], ['kpg_dotted_hole', 'dotted_hole'], ['kpg_tanoby_key', 'tanoby_key']]) {
    await at(stage, { open: stage });
    await page.locator('.pk-puzzle-open').click();
    await windowUp(page);
    await look(id);
    await shut(page);
  }
  await at(TOWER, { until: TOWER });
  await look('road');
  await page.getByRole('switch', { name: '스프레이' }).click(); // off: nobody wild comes while it is on
  await page.locator('[data-pk-action="wild"]').click();
  await expect(page.locator('.pk-cmd-fight')).toBeEnabled({ timeout: 20000 });
  await look('ghost');
  for (const board of ['fight', 'bag', 'mon']) {
    await page.locator(`.pk-cmd-${board}`).click();
    await look(`ghost-${board}`);
    await page.locator('.pk-ctrl-battle .pk-pt-back').click();
  }
}

test('320·420·600·1180×600과 학습 옆 창: 관동의 화면과 시설이 가로로 넘치지 않는다', async ({ page }) => {
  test.setTimeout(240000);
  const { errors, at } = await openKanto(page);
  const bad = [];
  await tour(page, at, async (name) => {
    for (const [width, height, pane = 0] of SIZES) {
      await page.setViewportSize({ width, height });
      await setPane(page, pane);
      await frames(page);
      const found = await faults(page);
      if (found.length) bad.push(`${name} ${pane ? `옆창 ${pane}` : `${width}×${height}`}: ${found.join(' / ')}`);
      if (SHOTS) await page.screenshot({ path: `${SHOTS}/kanto-${name}-${width}x${height}${pane || ''}.png` });
    }
    await setPane(page, 0);
    await page.setViewportSize({ width: 1180, height: 800 });
  });
  expect(bad).toEqual([]);
  expect(errors).toEqual([]);
});

/** The site on a phone: `top` above the game, 12px beside it, letters 6% wider than here. */
async function asPhone(page, { width, height, top }) {
  await page.setViewportSize({ width, height });
  await page.addStyleTag({ content: '.game-host, .game-host * { letter-spacing: 0.06em !important; }' });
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
for (const size of [{ width: 360, height: 640, top: 170 }, { width: 402, height: 706, top: 60 }]) {
  test(`글자가 6% 넓은 폰 ${size.width}×${size.height}: 관동에서도 글자가 꺾이거나 겹치거나 잘리지 않는다`, async ({ page }) => {
    test.setTimeout(120000);
    const { errors, at } = await openKanto(page);
    await asPhone(page, size);
    const bad = [];
    await tour(page, at, async (name) => {
      await page.waitForTimeout(120);
      const found = await page.evaluate(`(${TIDY})()`);
      if (found.length) bad.push(`${name}: ${found.join(' / ')}`);
      if (SHOTS) await page.screenshot({ path: `${SHOTS}/kanto-wide-${name}-${size.width}.png` });
    });
    expect(bad).toEqual([]);
    expect(errors).toEqual([]);
  });
}

for (const width of [360, 391]) {
  test(`${width}폭: 관동의 어느 장소에서도 단추의 글이 세 줄로 꺾이거나 장소 이름이 잘리지 않는다`, async ({ page }) => {
    test.setTimeout(180000);
    const { errors, at } = await openKanto(page);
    await page.setViewportSize({ width, height: 700 });
    await at(STORY[0]);
    const bad = await page.evaluate(async (ids) => {
      const lines = (n) => {
        const range = document.createRange(), tops = [];
        range.selectNodeContents(n);
        for (const r of range.getClientRects()) if (r.width > 0.5 && !tops.some((t) => Math.abs(t - r.top) < r.height / 2)) tops.push(r.top);
        return tops.length;
      };
      const out = new Set();
      let seen = 0;
      for (const [i, id] of ids.entries()) for (const done of [false, true]) {
        const save = window.__pkDebug.getState();
        const { safari, ...rs } = save.regions.kanto;
        save.regions.kanto = { ...rs, stageId: id, currentFlyId: '', activeBattle: null, completedStages: done ? ids : ids.slice(0, i), stageProgress: { dialogueIdx: 100, trainerIdx: done ? 100 : 0 } };
        await window.__pkDebug.setState(save);
        const place = document.querySelector('.pk-location');
        if (innerWidth > 380 && place.scrollWidth > place.clientWidth) out.add(`머리글 ${place.innerText} ${place.clientWidth}/${place.scrollWidth}`);
        if (document.documentElement.scrollWidth > innerWidth) out.add(`가로 넘침 ${id}`);
        for (const b of document.querySelectorAll('.pk-hub-btn, .pk-spray-switch')) {
          const [name, note] = [b.querySelector('strong'), b.querySelector('small')];
          const [n, m] = [name ? lines(name) : 0, note ? lines(note) : 0];
          seen += 1;
          if (m > 1 || n + m > 2) out.add(`${b.innerText.replace(/\s+/g, ' ')} ${n}+${m} (${id}${done ? ' 끝난 뒤' : ''})`);
        }
      }
      return { out: [...out], seen };
    }, STORY);
    expect(bad.seen).toBeGreaterThan(STORY.length * 2);
    expect(bad.out).toEqual([]);
    expect(errors).toEqual([]);
  });
}
