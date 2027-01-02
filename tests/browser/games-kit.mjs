/** Helpers of the specs that are not tied to one region: the test region of tests/fixtures/pk-region and playing by button. */
import { expect } from '@playwright/test';
import { readFileSync } from 'node:fs';

const GAME = new URL('../../public/v2/games/pokemon/', import.meta.url);
const FIXTURES = new URL('../fixtures/pk-region/', import.meta.url);
const read = (base, name) => JSON.parse(readFileSync(new URL(`${name}.json`, base)));

export const TEST_REGION = 'testland';
/** A data file of the game / of the test region. */
export const gameData = (name) => read(new URL('data/', GAME), name);
export const fixture = (kind) => read(FIXTURES, `${TEST_REGION}_${kind}`);

/** The exact numbers of the whole game (`games-census.json`, counted in `census`). Read it in Node: the page has no such file. */
export const readCensus = () => JSON.parse(readFileSync(new URL('./games-census.json', import.meta.url)));
/** `regions.json`, in its own order. */
export const readRegions = () => gameData('regions');
/** Ids of the regions whose story has a beginning, open to everybody or not. */
export const startedRegions = () => readRegions().filter((r) => r.startStageId).map((r) => r.id);
/** Ids of the regions anybody can enter. */
export const openRegions = () => readRegions().filter((r) => r.playable === true).map((r) => r.id);
/** Ids of the regions that still say `준비 중`. */
export const closedRegions = () => readRegions().filter((r) => r.playable !== true).map((r) => r.id);
/** Ids of every region with a story but this one: what one region has must not show up there. */
export const othersOf = (id) => startedRegions().filter((r) => r !== id);

/**
 * Lets the game see the test region: `regions.json` and the Pokédex are answered with it added, `testland_*.json` from the fixtures.
 * Returns `{ asked, block }`: the data files asked for so far, and kinds of the test region (`story`, …) that fail while they are in it.
 */
export async function routeTestRegion(page, over = {}) {
  const asked = [];
  const block = new Set();
  const json = (route, body) => route.fulfill({ contentType: 'application/json', body: JSON.stringify(body) });
  await page.route(/\/v2\/games\/pokemon\/data\/\w+\.json$/, (route) => {
    const name = new URL(route.request().url()).pathname.split('/').at(-1).replace('.json', '');
    asked.push(name);
    if (name === 'regions') return json(route, [...gameData(name), { ...fixture('region'), ...over }]);
    if (name === 'pokedex') {
      const dex = gameData(name);
      return json(route, { ...dex, dexes: { ...dex.dexes, [TEST_REGION]: fixture('dex') } });
    }
    if (!name.startsWith(`${TEST_REGION}_`)) return route.continue();
    const kind = name.slice(TEST_REGION.length + 1);
    return block.has(kind) ? route.abort() : json(route, fixture(kind));
  });
  return { asked, block };
}

/**
 * Runs in the page: `window.__pkServer(key)` = the `api.cloud` of one account. What was saved outlives the page (localStorage of the test's
 * browser stands for the server). `window.__pkNet`: `down` = every call fails, `calls` counts the saves that went through.
 */
export const installServer = () => {
  window.__pkNet = { down: false, calls: 0 };
  window.__pkServer = (key) => {
    const at = `server:${key}`;
    const read = () => JSON.parse(localStorage.getItem(at) || 'null');
    const reach = () => { if (window.__pkNet.down) throw new Error('offline'); };
    return {
      load: async () => { reach(); return read(); },
      save: async (data, baseRev = null) => {
        reach();
        const rev = read()?.rev ?? null;
        if (rev !== baseRev) return { ok: false, conflict: true };
        localStorage.setItem(at, JSON.stringify({ rev: (rev ?? 0) + 1, savedAt: Date.now(), data }));
        window.__pkNet.calls += 1;
        return { ok: true, rev: (rev ?? 0) + 1 };
      },
    };
  };
};
/** What the server has for `key`, unpacked: `{ rev, savedAt, save, session }` or null. */
export const onServer = (page, key) => page.evaluate(async (at) => {
  const { readServer } = await import('/v2/games/pokemon/engine/cloud.mjs');
  return readServer({ load: async () => JSON.parse(localStorage.getItem(`server:${at}`) || 'null') });
}, key);

/** The save as the page keeps it: what goes to the server next. */
export const heldOnPage = (page, key) => page.evaluate(async (at) => (await import('/v2/games/pokemon/engine/state.mjs')).heldSave({ store: { key: at } }), key);
/** What the server has once this window sent everything it kept. */
export const sentSave = async (page, key) => {
  await page.evaluate(() => window.__pkDebug.sendNow());
  return (await onServer(page, key))?.save;
};
/**
 * Gives the game of the whole site an account to save to, on every page `page` opens from now on. The site itself stays without a login; its
 * saves are read with `sentSave(page, SITE_KEY)`.
 */
export const SITE_KEY = 'site';
export async function withServer(page) {
  await page.addInitScript(installServer);
  await page.route((url) => url.pathname.endsWith('/games/pokemon/main.mjs') && !url.searchParams.has('real'), (route) => {
    const real = new URL(route.request().url());
    real.searchParams.set('real', '1');
    return route.fulfill({ contentType: 'text/javascript', body: `import { mount as real } from ${JSON.stringify(real.href)};
export const mount = (host, api) => real(host, { ...api, cloud: window.__pkServer(${JSON.stringify(SITE_KEY)}) });` });
  });
}

/** Puts the game alone on a page of the site's origin. Calling it again is closing and opening the app: the save is read back. */
export async function openGame(page, { isAdmin = false, points = 500, key = 'dc-game:pokemon:kit' } = {}) {
  // Closing the app sends what is left; a page torn away by the test would not wait for it.
  await page.evaluate(() => window.__pkDebug?.sendNow?.()).catch(() => {});
  page.setDefaultTimeout(10000);
  await page.goto(`http://127.0.0.1:${process.env.PK_PORT || '4173'}/v2/games/pokemon/style.css`);
  await page.setContent('<!doctype html><div class="game-host"></div><div id="toast" hidden></div>');
  await page.addStyleTag({ url: '/v2/style.css' });
  await page.evaluate(installServer);
  await page.evaluate(async (opts) => {
    window.__pkFastAnim = true;
    const { mount } = await import('/v2/games/pokemon/main.mjs');
    let left = opts.points;
    await mount(document.querySelector('.game-host'), {
      user: { isAdmin: opts.isAdmin },
      toast() {},
      store: { key: opts.key, set() {} },
      cloud: window.__pkServer(opts.key),
      points: { balance: () => left, spend: (n) => { left -= n; return true; }, onChange: () => () => {} },
    });
  }, { isAdmin, points, key });
}

/** A copy of the whole save. */
export const readState = (page) => page.evaluate(() => window.__pkDebug.getState());

/** Changes a copy of the save in the page (`fn(save, arg)`), then opens the game on it. */
export const patchState = (page, fn, arg) => page.evaluate(async ([body, value]) => {
  const save = window.__pkDebug.getState();
  await (0, eval)(`(${body})`)(save, value);
  await window.__pkDebug.setState(save);
}, [String(fn), arg]);

/** One command of the game's menu (`bag`, `party`, `pc`, `pokedex`, `cards`, `regions`, `points`), by hand. The menu may be open already: it is after a window of its own was closed. */
export async function openFromMenu(page, id) {
  const row = page.locator(`.pk-start-row[data-menu="${id}"]`);
  if (!(await row.isVisible())) await page.locator('.pk-menu-btn').click();
  await row.click();
}

/** The town map over the picture, by its switch in the corner of the picture: put on (the default) or away. Returns the map. */
export async function turnMap(page, on = true) {
  const map = page.locator('.pk-map-layer');
  const mark = page.locator('input[data-pk-switch="map"]');
  await expect(mark).toBeEnabled();
  if ((await mark.isChecked()) !== on) await mark.click();
  await (on ? expect(map.locator('.pk-tmap')) : expect(map)).toBeVisible({ visible: on });
  return map;
}

/** Runs in the page: `window.__seatMap(make, host)` seats a map made on its own as the stage would: its buttons, the map over a stage of 3:2, its words, the rumours. */
export const installMapSeat = () => {
  window.__seatMap = (make, host) => {
    const box = (name) => { const n = document.createElement('div'); n.className = name; return n; };
    const [stage, name, kind, text] = ['pk-map-layer', 'pk-map-name', 'pk-map-kind', 'pk-map-text'].map(box);
    stage.style.cssText = 'position:relative; width:min(100%, 640px); aspect-ratio:3/2';
    const fly = document.createElement('button');
    fly.className = 'pk-map-fly';
    const view = make((w) => {
      [name.textContent, kind.textContent, text.textContent, fly.textContent] = [w.nameKo, w.kindKo, w.text, w.flyKo];
      fly.hidden = !w.flyKo;
    });
    fly.addEventListener('click', () => view.fly());
    stage.append(view.node);
    host.append(...[view.panel, stage, name, kind, text, fly, view.rumours].filter(Boolean));
  };
};

/** What the talk window says of the place chosen on the map. */
export const mapWords = (page) => page.locator('.pk-dialogue.is-map .pk-map-say');

/** A flight by hand: the place on the map, then the button beside its name in the talk window. */
export async function flyOnMap(page, id) {
  const map = await turnMap(page);
  await map.locator(`[data-pk-map-zone="${id}"] .pk-tmap-piece`).first().click();
  await page.locator('.pk-map-fly').click();
  await expect(map).toBeHidden();
}

/** The region map on the stage, as a place without a picture of its own shows it: the pictures of this region's towns are put away. */
export const mapOnStage = (page) => page.evaluate(async () => {
  window.__pkDebug.getDb().world.pictures = {};
  await window.__pkDebug.setState(window.__pkDebug.getState());
});

/** Wins the battle on screen by hand, in as few turns as there are foes: they are down to 1 HP and the first move always reaches them. */
export async function winBattle(page) {
  const fight = page.locator('.pk-cmd-fight');
  await expect(fight).toBeEnabled({ timeout: 20000 });
  await page.evaluate(async () => {
    const save = window.__pkDebug.getState();
    const b = save.regions[save.currentRegion].activeBattle;
    b.enemyHealItems = [];
    for (const m of b.enemySide.team) Object.assign(m, { hp: 1, ability: null, heldItem: null, stats: { ...m.stats, spe: 1, spa: 1, atk: 1 } });
    for (const m of b.playerSide.team) if (m.moves?.length) m.moves[0] = { slug: 'surf', pp: 15, maxPp: 15 };
    await window.__pkDebug.setState(save);
  });
  const over = () => page.evaluate(() => { const s = window.__pkDebug.getState(); const b = s.regions[s.currentRegion].activeBattle; return !b || Boolean(b.outcome); });
  await expect(async () => {
    if (await over()) return;
    // The same button keeps the Pokémon that is out when the next foe is announced.
    if (await fight.isVisible()) await fight.click({ timeout: 1000 });
    const move = page.locator('.pk-move-btn').first();
    if (await move.isVisible()) await move.click({ timeout: 1000 });
    await page.waitForTimeout(60);
    expect(await over()).toBe(true);
  }).toPass({ timeout: 30000, intervals: [50] });
}

/** Presses whatever comes next (a line, a battle, its result) until `done(region state)` with no window left open. */
export async function playUntil(page, done) {
  let still = 0;
  const tap = (node) => node.first().click({ timeout: 1500 }).catch(() => {});
  for (let i = 0; i < 400; i += 1) {
    const save = await readState(page);
    const rs = save.regions[save.currentRegion];
    const answer = page.locator('[data-pk-result-ok], .pk-modal-backdrop button:text-matches("^(확인|배우지 않는다|그만둔다|그만두다|아니오)$")');
    if (await answer.count()) await tap(answer);
    else if (done(rs)) {
      if ((still += 1) > 4) return rs;
    } else {
      const button = page.locator('.pk-ctrl-choices .pk-btn-choice, button.pk-move-btn:enabled, .pk-cmd-pad .pk-cmd-btn:enabled, '
        + '.pk-controls-slot [data-pk-action="wild"]:enabled, .pk-controls-slot [data-pk-action="next"]:enabled');
      await tap(await button.count() ? button : page.locator('.pk-dialogue'));
    }
    await page.waitForTimeout(40);
  }
  throw new Error(`막힘: ${JSON.stringify(await readState(page)).slice(0, 600)}`);
}

/** Presses `button` until it is gone: a press on the very spot of the one just before (`tapOnce`) does nothing, and a test is that fast. */
export async function pressAway(button) {
  await expect(async () => {
    if (await button.count()) await button.click({ timeout: 1000 });
    await expect(button).toHaveCount(0, { timeout: 450 });
  }).toPass({ timeout: 15000 });
}

export async function expectNoOverflow(page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
}

/** Opens a place of the board: a button of its own, or an entry of the group that holds it (`마을 시설`, `근처 시설`). */
export async function openPlace(page, id) {
  await page.locator(`[data-pk-facility="${id}"], [data-pk-hub-holds~="${id}"]`).first().click();
  const entry = page.locator(`.pk-hub-menu [data-pk-facility="${id}"]`);
  if (await entry.count()) await entry.click();
}

/**
 * The game in Johto, which is not open for everybody yet. `at(stageId, more)` stands the player there with the whole story up to
 * `more.until` (default: everything) behind them; `errors` = whatever the page complained about, `asked` = the data files it read.
 */
export async function openJohto(page, { key = 'dc-game:pokemon:johto-kit', isAdmin = false } = {}) {
  const errors = [];
  const asked = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !m.location().url.endsWith('favicon.ico')) errors.push(`${m.text()} ${m.location().url}`); });
  page.on('request', (r) => { const name = r.url().match(/\/data\/(\w+)\.json$/)?.[1]; if (name) asked.push(name); });
  await page.route(/\/data\/regions\.json$/, (route) => route.fulfill({ contentType: 'application/json', body: JSON.stringify(gameData('regions').map((r) => (r.id === 'johto' ? { ...r, playable: true } : r))) }));
  const open = () => openGame(page, { key, isAdmin });
  await open();
  const at = (stageId, more = {}, id = 'johto') => patchState(page, async (whole, [region, stage, { until, party, ...value }]) => {
    const { createEmptyRegionState, normalizeRegionState } = await import('/v2/games/pokemon/engine/state.mjs');
    const { createMon } = await import('/v2/games/pokemon/engine/pokemon.mjs');
    const read = async (name) => (await fetch(`/v2/games/pokemon/data/${name}.json`)).json();
    const [db, { stages }, { badges }] = [window.__pkDebug.getDb(), await read(`${region}_story`), await read(`${region}_rules`)];
    const ids = stages.map((s) => s.id);
    whole.currentRegion = region;
    whole.regions[region] = normalizeRegionState({
      ...createEmptyRegionState(region), started: true, playerName: '금선', playerGender: 'female', starterKey: '152', starterSlug: 'chikorita', money: 50000,
      championCleared: !until, nationalDex: !until, badges: badges.map((b) => b.id), hms: ['cut', 'surf', 'strength', 'fly', 'rock-smash', 'whirlpool', 'waterfall', 'rock-climb'], stageId: stage,
      completedStages: [...new Set([...(until ? ids.slice(0, ids.indexOf(until) + 1) : ids), stage])],
      stageProgress: { dialogueIdx: 999, afterDialogueIdx: 999, trainerIdx: 999, bossDone: true, rivalDone: true, wildBossDone: true },
      party: (party || [['157', 60], ['149', 60], ['133', 20]]).map(([k, level]) => createMon(db, k, level, { shiny: false })), ...value,
    }, region);
  }, [id, stageId, more]);
  const region = async (id = 'johto') => (await readState(page)).regions[id];
  const reopen = async () => { await page.evaluate(() => window.__pkDebug.saveNow()); await open(); };
  return { errors, asked, at, region, reopen };
}

/** The game in the pane beside a study card, `width` pixels of a wide window (0 = the whole page again). */
export const setPane = (page, width) => page.evaluate((w) => {
  const host = document.querySelector('.game-host');
  let pane = document.querySelector('.study-game-pane, .was-pane');
  if (!pane) {
    if (!w) return;
    pane = document.createElement('div');
    host.before(pane);
    pane.append(host);
  }
  pane.className = w ? 'study-game-pane' : 'was-pane';
  pane.style.cssText = w ? `position:fixed;top:84px;right:20px;width:${w}px;height:800px;animation:none` : '';
  host.style.height = w ? '100%' : '';
}, width);

/** Pictures on screen that did not load. */
export const brokenImages = (page) => page.evaluate(async () => {
  const all = [...document.querySelectorAll('.game-host img')].filter((i) => i.getAttribute('src'));
  await Promise.all(all.map((i) => (i.complete ? null : new Promise((done) => { i.addEventListener('load', done, { once: true }); i.addEventListener('error', done, { once: true }); setTimeout(done, 4000); }))));
  return all.filter((i) => i.complete && !i.naturalWidth).map((i) => i.getAttribute('src'));
});

/** Takes what a person hands over, at the pace of a hand: a press on the spot of the one just before is a double tap (`tapOnce`) and does nothing. */
export async function takeGift(page) {
  const button = page.locator('[data-pk-people="take"]');
  await expect(button).toBeVisible();
  await page.waitForTimeout(450);
  await button.click();
}
