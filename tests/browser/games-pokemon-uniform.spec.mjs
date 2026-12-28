import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { scanLooks } from './games-looks.mjs';

/** Opens a place of the board: a button of its own, or an entry of the group that holds it (`마을 시설`, `야외 활동`). */
async function openPlace(page, id) {
  const button = page.locator(`[data-pk-facility="${id}"], [data-pk-hub-holds~="${id}"]`).first();
  await button.click();
  if (await button.getAttribute('data-pk-hub-group')) await page.locator(`.pk-hub-menu [data-pk-facility="${id}"]`).click();
}

// Every window and main screen of the Pokémon game is drawn with the same parts: no round cards, no emoji, no site
// buttons, targets of 40px, nothing past the edge, and none of the clipped words (`불가`, `(기본)`, `ON`…).
const ORIGIN = `http://127.0.0.1:${process.env.PK_PORT || '4173'}`;
const SHOT_DIR = process.env.PK_SHOTS_DIR || '';
if (SHOT_DIR) fs.mkdirSync(SHOT_DIR, { recursive: true });
const SIZES = [[1280, 800], [844, 390], [667, 375], [420, 800], [390, 844], [360, 740], [320, 640]];

test.use({ actionTimeout: 8000 });

/** The game alone on a page, with `show(stageId, opts)` to stand anywhere and `modal(node)` for windows without a menu. */
async function mountGame(page) {
  await page.goto(`${ORIGIN}/v2/games/pokemon/data/regions.json`);
  await page.addStyleTag({ url: '/v2/style.css' });
  await page.evaluate(async () => {
    window.__pkFastAnim = true;
    document.body.innerHTML = '<div class="game-host"></div><div id="toast" hidden></div>';
    document.body.style.paddingTop = '20px'; // on the site its own head is above the game: a finger may miss the header upwards
    const { mount } = await import('/v2/games/pokemon/main.mjs');
    let points = 50;
    await mount(document.querySelector('.game-host'), {
      user: { isAdmin: true },
      store: { key: 'dc-game:pokemon:uniform', set() {} },
      points: { balance: () => points, spend: (n) => { points -= n; return true; } },
    });
    const { createMon } = await import('/v2/games/pokemon/engine/pokemon.mjs');
    const { createBattle } = await import('/v2/games/pokemon/engine/battle.mjs');
    window.M = await import('/v2/games/pokemon/ui/menus.mjs');
    const debug = window.__pkDebug;
    const db = window.db = debug.getDb();
    const stages = db.story.stages;
    const ids = stages.map((s) => s.id);
    window.mk = (key, level, more = {}, opts = {}) => Object.assign(createMon(db, key, level, { shiny: false, ...opts }), more);
    window.rs = () => debug.getState().regions.sinnoh;
    window.show = async (id, o = {}) => {
      const save = debug.getState();
      Object.assign(save, { currentRegion: 'sinnoh', speedMode: false, devMode: Boolean(o.dev) });
      const at = ids.indexOf(id);
      const stage = stages[at];
      const rs = save.regions.sinnoh;
      Object.assign(rs, {
        started: true, playerName: '빛나', starterSlug: 'chimchar', starterKey: '390', money: 90000, badges: ['1', '2', '3'],
        completedStages: ids.slice(0, at + (o.done ? 1 : 0)), stageId: id, currentFlyId: null, flyUnlocked: true, unlockedHms: ['rock-smash', 'fly'],
        visitedFlyIds: ['TWINLEAF_TOWN', 'SANDGEM_TOWN', 'JUBILIFE_CITY', 'OREBURGH_CITY', 'ETERNA_CITY'],
        stageProgress: { dialogueIdx: 100, enteredAt: 0, rivalDone: true, trainerIdx: 0, wildWins: 0, wildSteps: 0, wildNeed: 2, bossDone: Boolean(o.done) },
        activeBattle: null, repelRemaining: 0, repelActiveType: '',
        party: [mk('445', 62), mk('398', 50, { status: 'par', hp: 60 }, { shiny: true }), mk('392', 48, { hp: 0 }), mk('133', 20)],
        pokedexSeen: ['387', '390', '393', '396', '445', '398', '392', '133'], pokedexCaught: ['387', '390', '445', '398', '392', '479'],
        bag: { potion: 3, 'poke-ball': 5, repel: 2, 'super-repel': 1, 'town-map': 1 },
      });
      if (o.progress) Object.assign(rs.stageProgress, o.progress);
      if (o.rs) Object.assign(rs, o.rs);
      if (o.battle) {
        const base = { regionState: rs, stageId: id, bg: stage.bg, enemyGround: stage.enemyGround, playerGround: stage.playerGround };
        rs.activeBattle = o.battle === 'wild'
          ? createBattle(db, { ...base, kind: 'wild', wildMon: mk('399', 5), catchable: true })
          : createBattle(db, { ...base, kind: 'trainer', enemyTrainer: structuredClone(stage.trainers[0]) });
      }
      await debug.setState(save);
    };
    window.modal = (node) => {
      document.querySelectorAll('.game-host .pk-modal-backdrop').forEach((n) => n.remove());
      if (node) document.querySelector('.game-host').append(node);
    };
    window.facility = async (id) => {
      const towns = db.world.towns.filter((t) => t.facilities?.includes(id)).map((t) => t.id);
      const stage = ids.filter((s, i) => towns.includes(db.world.stageToTownId[s]) && !stages[i].postgame).at(-1);
      if (!stage) throw new Error(`no town with ${id}`);
      await show(stage, { done: true, progress: { afterDialogueIdx: 100, trainerIdx: 100 } });
    };
  });
}

const ROAD = 'ch02_route_203';
const menu = (id) => async (page) => {
  await page.evaluate(([road, id]) => show(road).then(() => window.__pkDebug.openMenu(id)), [ROAD, id]);
};
const built = (fn) => async (page) => {
  await page.evaluate((road) => show(road), ROAD);
  await page.evaluate(fn);
};

/** [window name, how to open it] */
const WINDOWS = [
  ['town-map', menu('map')],
  ['trainer-card', menu('cards')],
  ['region-hub', menu('regions')],
  ['pokedex', menu('pokedex')],
  ['journey', menu('journey')],
  ['dev', menu('dev')],
  ['bag', menu('bag')],
  ['bag:pick', async (page) => { // what the item does for each of them, beside levels of one to three digits
    await page.evaluate((road) => show(road, { rs: { bag: { protein: 2 }, party: [mk('445', 100), mk('398', 50, { evs: { hp: 0, atk: 252, def: 0, spa: 0, spd: 0, spe: 0 } }), mk('399', 24, { evs: { hp: 255, atk: 0, def: 255, spa: 0, spd: 0, spe: 0 } }), mk('392', 100), mk('133', 5)] } })
      .then(() => window.__pkDebug.openMenu('bag')), ROAD);
    const bag = page.locator('[data-pk-modal="bag"]');
    await bag.locator('[data-pk-bag-peek="item:protein"]').first().click();
    await bag.getByRole('button', { name: /^사용한다/ }).click();
    await expect(bag.locator('.pk-bagx-hint')).toHaveCount(5);
  }],
  ['party', menu('party')],
  ['party:100', async (page) => {
    await page.evaluate((road) => show(road, { rs: { party: ['445', '143', '242', '392', '130', '398'].map((k) => mk(k, 100)) } }).then(() => window.__pkDebug.openMenu('party')), ROAD);
  }],
  ['pc-box', menu('pc')],
  ['starter-picker', built(() => modal(M.renderStarterPicker(db, { onPick() {}, onClose() {} })))],
  ['move-learn', built(() => modal(M.renderMoveLearnModal(db, rs().party[0], 'fire-blast', { onReplace() {}, onSkip() {} })))],
  ['evolution-choice', built(() => modal(M.renderEvolutionChoice(db, mk('133', 20),
    ['196', '197', '470'].map((k) => ({ toKey: k, nameKo: db.pokedex.species[k].nameKo })), () => {}, () => {})))],
  ['evolution', built(() => modal(M.renderEvolutionModal(db, mk('396', 14), '397', { onConfirm() {}, onCancel() {} })))],
  ['hall-of-fame', built(() => modal(M.renderHallOfFameModal(db, rs(), { onContinue() {}, onOpenRegions() {} })))],
  ['save-choice', built(() => modal(M.renderSaveChoiceModal(db, ['이 기기', '다른 기기'].map((titleKo, i) =>
    ({ id: String(i), titleKo, save: window.__pkDebug.getState(), at: Date.now() - i * 9e6 })), { onPick() {}, onClose() {} })))],
  ['arrival', built(() => modal(M.renderArrivalChoices([{ stageId: '1', titleKo: '트레이너 준호' }, { stageId: '2', titleKo: '관장 강석' }],
    { title: '무쇠시티 체육관 · 재대결', onPick() {}, onClose() {} })))],
  ['spray-picker', built(() => modal(M.renderSprayPickerModal(db, [{ slug: 'repel', nameKo: '벌레회피스프레이', trainers: 3, qty: 2 }],
    { onPick() {}, onClose() {} })))],
  ['spray-expire', built(() => modal(M.renderSprayExpireModal(db, { slug: 'repel', nameKo: '벌레회피스프레이', remainingInBag: 2 }, { onYes() {}, onNo() {} })))],
];

const facility = (id) => async (page) => {
  await page.evaluate((id) => window.facility(id), id);
  await openPlace(page, id);
};
const FACILITY_WINDOWS = [
  ['center', facility('center')], ['daycare', facility('daycare')], ['herb', facility('herb')], ['flower', facility('flower')],
  ['dept-store', facility('dept_store')], ['fossil', facility('fossil')], ['rotom-room', facility('rotom_room')],
  ['lab', facility('lab')], ['massage', facility('massage')], ['safari', facility('safari')], ['underground_man', facility('underground_man')],
];

const screen = (id, opts = {}) => (page) => page.evaluate(([id, opts]) => show(id, opts), [id, opts]);
const SCREENS = [
  ['road', screen(ROAD)],
  ['road-trainer', screen(ROAD, { progress: { wildWins: 9, wildSteps: 9 } })],
  ['road-done', screen(ROAD, { done: true, progress: { wildWins: 9, trainerIdx: 99 } })],
  ['talk', screen(ROAD, { progress: { dialogueIdx: 0 } })],
  ['town', screen('ch02_jubilife', { done: true })],
  ['spray-on', screen(ROAD, { rs: { repelRemaining: 3, repelActiveType: 'super-repel' } })],
  ['battle-wild', screen(ROAD, { battle: 'wild' })],
  ...['fight', 'bag', 'mon'].map((sub) => [`battle-${sub}`, async (page) => {
    await screen(ROAD, { battle: 'wild' })(page);
    const back = page.locator('.pk-ctrl-battle .pk-pt-back'); // the last sub-screen stays open
    if (await back.count()) await back.click();
    await page.locator(`.pk-cmd-${sub}`).click();
  }]),
  ['battle-bag-again', async (page) => { // three pockets, the last tool and the way back beside the title
    await screen(ROAD, { battle: 'wild', rs: { recentBattleItem: 'potion' } })(page);
    const back = page.locator('.pk-ctrl-battle .pk-pt-back');
    if (await back.count()) await back.click();
    await page.locator('.pk-cmd-bag').click();
    await expect(page.locator('.pk-bagb .pk-bag-recent')).toBeVisible();
  }],
  ['battle-berries', async (page) => { // the longest things an item can do
    await screen(ROAD, { battle: 'wild', rs: { bag: { 'oran-berry': 2, 'full-restore': 3, 'max-revive': 1, 'lum-berry': 1 } } })(page);
    const back = page.locator('.pk-ctrl-battle .pk-pt-back');
    if (await back.count()) await back.click();
    await page.locator('.pk-cmd-bag').click();
    await page.locator('.pk-bag-tabs button', { hasText: '회복' }).click();
    await expect(page.locator('.pk-bag-item')).toHaveCount(4);
  }],
  ['battle-berry-ask', async (page) => { // what one of them does, and whether to use it
    await page.locator('.pk-bag-item').first().click();
    await expect(page.locator('[data-pk-bag-use]')).toHaveCount(2);
  }],
  ['battle-egg', async (page) => { // what an egg says, on the lowest card there is
    await page.evaluate((road) => show(road, { battle: 'wild', rs: { party: [mk('445', 62), mk('133', 1, { isEgg: true, eggStepsMax: 100, eggStepsLeft: 40 }), mk('133', 1, { isEgg: true, eggStepsMax: 100, eggStepsLeft: 90 })] } }), ROAD);
    const back = page.locator('.pk-ctrl-battle .pk-pt-back');
    while (await back.count()) await back.click(); // out of the question, then out of the bag
    await page.locator('.pk-cmd-mon').click();
    await expect(page.locator('.pk-ptb .is-egg')).toHaveCount(2);
  }],
  ['battle-trainer', screen(ROAD, { battle: 'trainer' })],
  ['dev-on', screen(ROAD, { dev: true })],
];

/** What breaks the common look inside `scope`. The title bar of a window is shared and older, so it is left out. */
const audit = (page, scope) => page.evaluate((scope) => {
  const top = document.querySelector(scope);
  const inHead = (n) => n.closest('.pk-modal-head');
  const shown = (n) => n.getClientRects().length && getComputedStyle(n).visibility !== 'hidden' && !n.closest('[aria-hidden="true"][hidden]');
  const tag = (n) => `${String(n.className?.baseVal ?? n.className).split(' ').slice(0, 3).join('.')}|${(n.textContent || '').trim().slice(0, 14)}`;
  const nodes = [...top.querySelectorAll('*')].filter((n) => !(n instanceof SVGElement) && !inHead(n) && shown(n));
  const isModal = scope.includes('modal');
  const round = !isModal ? [] : nodes.filter((n) => {
    if (n.matches('.pk-modal, .pk-tmap-player-ring')) return false; // the shell belongs to the title bar; the ring is a map mark
    const cs = getComputedStyle(n);
    const r = n.getBoundingClientRect();
    const raw = cs.borderTopLeftRadius;
    const px = raw.endsWith('%') ? (parseFloat(raw) / 100) * r.width : parseFloat(raw);
    const painted = cs.backgroundColor !== 'rgba(0, 0, 0, 0)' || cs.backgroundImage !== 'none' || parseFloat(cs.borderTopWidth) > 0;
    return painted && Math.min(px, r.width / 2, r.height / 2) > 8;
  }).map(tag);
  // A window of `facModal` (`.pk-fx`) draws every `.pk-btn` as the shared plate.
  const siteButtons = !isModal ? [] : nodes.filter((n) => n.tagName === 'BUTTON' && n.matches('.pk-btn, .btn, .button') && !n.matches('.pk-pt-btn') && !n.closest('.pk-fx')).map(tag);
  const words = [];
  const say = (text, where) => {
    const odd = text.match(/\(기본\)|불가(?!사의|능)|소모|상한|(?<![A-Za-z])(?:ON|OFF)(?![A-Za-z])/);
    // ▶ ▼ are the cursors of the games; ♂ ♀ belong to names and genders.
    const emoji = text.replace(/[▶◀▼▲♂♀©®™]/gu, '').match(/\p{Extended_Pictographic}|[★☆✈⚑✓✔✕✨]/u);
    if (odd) words.push(`${odd[0]} ← ${where}`);
    if (emoji) words.push(`${emoji[0]} ← ${where}`);
  };
  for (const n of nodes) {
    for (const c of n.childNodes) if (c.nodeType === 3 && c.textContent.trim()) say(c.textContent, tag(n));
    if (n.getAttribute('aria-label')) say(n.getAttribute('aria-label'), tag(n));
  }
  // The height a finger can really hit: up and down from the middle until something else answers.
  const small = [];
  for (const n of nodes) {
    if (!n.matches('button, input, select, [role="button"], [role="tab"], a[href]') || n.disabled || n.matches('.pk-stage *, .pk-tmap-zone')) continue; // places on a map have their own size
    if (!n.closest('.pk-quick-menu, .pk-header, .pk-progress-bar')) n.scrollIntoView({ block: 'center', inline: 'center' });
    const r = n.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) continue;
    const x = r.left + r.width / 2;
    const y = r.top + r.height / 2;
    const label = n.closest('label');
    const mine = (yy) => { const hit = document.elementFromPoint(x, yy); return Boolean(hit) && (n.contains(hit) || (label && label.contains(hit))); };
    if (!mine(y)) continue;
    let up = 0;
    let down = 0;
    while (up + down < 39 && mine(y - up - 1)) up += 1;
    while (up + down < 39 && mine(y + down + 1)) down += 1;
    if (up + down + 1 < (innerWidth > 1000 && n.matches('.pk-bag-item') ? 34 : 39.5)) small.push(`${tag(n)} ${up + down + 1}px`);
  }
  const doc = document.scrollingElement;
  const body = top.querySelector('.pk-modal-body') || top;
  const over = [doc.scrollWidth - doc.clientWidth, body.scrollWidth - body.clientWidth].filter((v) => v > 0);
  return Object.entries({ round, siteButtons, words, small, over }).flatMap(([kind, list]) => [...new Set(list)].map((x) => `${kind}: ${x}`));
}, scope);

async function auditAll(page, list, scopeOf, sizes = SIZES) {
  await mountGame(page);
  const found = {};
  for (const [w, h] of sizes) {
    await page.setViewportSize({ width: w, height: h });
    for (const [name, open] of list) {
      await page.evaluate(() => modal(null));
      await open(page);
      const scope = scopeOf(name);
      await expect(page.locator(scope).first(), name).toBeVisible();
      await page.waitForTimeout(120);
      if (SHOT_DIR) await page.screenshot({ path: path.join(SHOT_DIR, `${name}-${w}.png`), animations: 'disabled' });
      const looks = await page.evaluate(scanLooks);
      for (const problem of [...await audit(page, scope), ...looks]) (found[problem] ||= []).push(`${name}@${w}`);
    }
  }
  expect(found).toEqual({});
}

const half = Math.ceil(WINDOWS.length / 2);
for (const [part, list] of [[1, WINDOWS.slice(0, half)], [2, WINDOWS.slice(half)]]) {
  test(`모든 창이 같은 부품으로 되어 있다 (${part}/2)`, async ({ page }) => {
    test.setTimeout(150000);
    await auditAll(page, list, (name) => `[data-pk-modal="${name.split(':')[0]}"]`);
  });
}
test('시설과 상점 창도 같은 부품으로 되어 있다', async ({ page }) => {
  test.setTimeout(150000);
  await auditAll(page, FACILITY_WINDOWS, (name) => `[data-pk-modal="${name.split(':')[0]}"]`);
});

test('메인 화면의 글자, 누르는 자리, 가로 폭', async ({ page }) => {
  test.setTimeout(150000);
  await auditAll(page, SCREENS, () => '.pk-root', [...SIZES, [393, 640]]); // an iPhone below the head of the site
});

test('기술 단추: 가장 긴 이름, 배율, PP가 글자가 넓은 아이폰에서도 단추 안에 있고, ♀ ♂는 우리 글꼴이 그린다', async ({ page }) => {
  await mountGame(page);
  await page.addStyleTag({ content: 'body { box-sizing: border-box; padding: 215px 12px 0 !important; }' }); // the head and the edges of the site
  for (const [w, h] of [[430, 840], [393, 760], [390, 700], [360, 680], [320, 600]]) {
    await page.setViewportSize({ width: w, height: h });
    await page.evaluate(async (road) => {
      const { createBattle } = await import('/v2/games/pokemon/engine/battle.mjs');
      await show(road, { rs: { party: [mk('392', 50, {}, { moves: ['flare-blitz', 'close-combat', 'stomping-tantrum', 'flame-wheel'] })] } });
      const save = window.__pkDebug.getState();
      const rs = save.regions.sinnoh;
      rs.activeBattle = createBattle(db, { kind: 'wild', wildMon: mk('81', 35), catchable: true, stageId: road, regionState: rs });
      await window.__pkDebug.setState(save);
    }, ROAD);
    const back = page.locator('.pk-ctrl-battle .pk-pt-back');
    if (await back.count()) await back.click();
    await page.locator('.pk-cmd-fight').click();
    await expect(page.locator('.pk-eff-badge')).toHaveCount(4);
    await page.waitForTimeout(120);
    if (SHOT_DIR) await page.screenshot({ path: path.join(SHOT_DIR, `moves-${w}.png`) });
    expect(await page.evaluate(scanLooks, { wide: '.05em' }), `${w}`).toEqual([]);
  }
  expect(await page.evaluate(async () => {
    await document.fonts.load('700 14px "Pk Signs"', '♀♂');
    return [document.fonts.check('700 14px "Pk Signs"', '♀♂'), getComputedStyle(document.querySelector('.pk-hud-name')).fontFamily.startsWith('"Pk Signs"')];
  })).toEqual([true, true]);
});

test('마을 시설 메뉴: 가장 긴 이름과 옆의 설명이 어느 폭에서도 겹치지 않는다', async ({ page }) => {
  await mountGame(page);
  for (const [w, h] of [...SIZES, [402, 740]]) {
    await page.setViewportSize({ width: w, height: h });
    await screen('ch02_jubilife', { done: true, progress: { afterDialogueIdx: 100, trainerIdx: 100 } })(page);
    if (!await page.locator('.pk-hub-menu').count()) await page.locator('[data-pk-hub-group]').first().click();
    await page.locator('.pk-hub-menu .has-parts').first().evaluate((n) => { // the longest row of the three regions
      n.querySelector('.pk-ptp-what').textContent = '손가락을 흔드는 연구원';
      n.querySelector('.pk-ptp-tail').textContent = '기술가르침 · 손가락흔들기';
      n.closest('.pk-hub-menu').style.left = '4px'; // it was placed by the width of its old rows
    });
    await page.waitForTimeout(120);
    if (SHOT_DIR) await page.screenshot({ path: path.join(SHOT_DIR, `hub-long-${w}.png`) });
    const lines = await page.locator('.pk-hub-menu .pk-ptp-tail').first().evaluate((n) => { const r = document.createRange(); r.selectNodeContents(n); return new Set([...r.getClientRects()].map((x) => Math.round(x.top))).size; });
    expect(lines, `${w}`).toBeLessThanOrEqual(2);
    expect((await page.evaluate(scanLooks)).filter((x) => x.includes('pk-hub-menu') || x.includes('pk-ptp-')), `${w}`).toEqual([]);
  }
});

test('넓은 창의 알림은 제목 옆 설명을 가리지 않고, 창의 종이는 그림이 오기 전에도 희다', async ({ page }) => {
  await mountGame(page);
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.evaluate(() => modal(null));
  await facility('center')(page);
  const seen = await page.evaluate(async () => {
    const root = document.querySelector('[data-pk-modal="center"]');
    const sub = root.querySelector('.pk-modal-sub');
    sub.textContent = '여섯 자리에 서로 다른 에리어를 하나씩 놓을 수 있어요';
    return { width: root.querySelector('.pk-modal-head').getBoundingClientRect().width, paper: getComputedStyle(root.querySelector('.pk-pt-talk')).backgroundColor };
  });
  expect(seen.width).toBeGreaterThan(600);
  expect(seen.paper).toBe('rgb(255, 255, 255)');
  await page.locator('[data-pk-modal="center"]').getByRole('button', { name: /포켓몬을 쉬게 한다/ }).click();
  await expect(page.locator('.pk-alert')).toBeVisible();
  const at = await page.evaluate(() => Object.fromEntries(Object.entries({ note: '.pk-alert', sub: '[data-pk-modal="center"] .pk-modal-sub', close: '[data-pk-modal="center"] .pk-close-btn' }).map(([k, s]) => [k, document.querySelector(s).getBoundingClientRect().toJSON()])));
  expect(at.note.left).toBeGreaterThan(at.sub.right);
  expect(at.note.right).toBeLessThan(at.close.left);
});

test('안내 글은 마지막 낱말 하나만 다음 줄로 떨어뜨리지 않고, 나아가는 단추는 어느 창에서나 같은 판이다', async ({ page }) => {
  await mountGame(page);
  for (const [w, h] of [[430, 840], [393, 760], [360, 700]]) {
    await page.setViewportSize({ width: w, height: h });
    await page.evaluate(() => modal(null));
    await facility('center')(page);
    const lonely = await page.locator('[data-pk-modal="center"]').evaluate((root) => {
      const said = root.querySelector('.pk-ptp-say > span');
      const out = [];
      for (const text of ['프렌들리숍도 이곳에서 이용하실 수 있어요.', '하루에 한 번, 열매 하나를 그냥 받을 수 있어요.', '드래곤타입 최고의 기술, 용성군! 너와 깊이 마음이 통한 드래곤이 있다면 가르쳐 주마.']) {
        said.textContent = text;
        const range = document.createRange();
        range.selectNodeContents(said);
        const lines = [...range.getClientRects()].map((r) => r.width);
        if (lines.length > 1 && lines.at(-1) < Math.max(...lines) * 0.25) out.push(`${text} ${lines.map(Math.round)}`);
      }
      return out;
    });
    expect(lonely, `${w}`).toEqual([]);
  }
  for (const [name, text] of [['hall-of-fame', '모험 계속하기'], ['starter-picker', '이 파트너와 모험 시작']]) {
    await page.evaluate(() => modal(null));
    await WINDOWS.find(([id]) => id === name)[1](page);
    await expect(page.locator(`[data-pk-modal="${name}"]`).getByRole('button', { name: text })).toHaveClass(/pk-pt-btn is-main/);
  }
});

test('눕힌 폰: 창이 화면 높이를 다 쓰고, PC의 박스와 진화의 말이 보인다', async ({ page }) => {
  await mountGame(page);
  for (const [w, h] of [[844, 390], [667, 375]]) {
    await page.setViewportSize({ width: w, height: h });
    const opened = async (name) => {
      await page.evaluate(() => modal(null));
      await WINDOWS.find(([id]) => id === name)[1](page);
      await expect(page.locator(`[data-pk-modal="${name}"]`)).toBeVisible();
    };
    await opened('pc-box');
    const box = await page.locator('.pk-pcx-grid').evaluate((grid) => {
      const rows = [...grid.children].map((slot) => slot.getBoundingClientRect().height);
      const win = grid.closest('.pk-modal'), body = win.querySelector('.pk-modal-body');
      body.scrollTop = body.scrollHeight;
      return { row: Math.min(...rows), win: win.offsetHeight, end: win.querySelector('.pk-pcx-bar').getBoundingClientRect().bottom <= win.getBoundingClientRect().bottom + 1 };
    });
    expect(box.row, `${w}: 박스 한 칸`).toBeGreaterThanOrEqual(40);
    expect([box.win, box.end], `${w}: PC 창`).toEqual([h - 12, true]);
    await opened('evolution');
    expect(await page.locator('[data-pk-modal="evolution"]').evaluate((win) => {
      const words = win.querySelector('[role="status"]').getBoundingClientRect(), body = win.querySelector('.pk-modal-body').getBoundingClientRect();
      return words.height > 0 && words.bottom <= body.bottom;
    }), `${w}: 진화의 말`).toBe(true);
  }
});

test('가이드 바는 좁은 화면에서 긴 문장을 두 줄까지 자르지 않고 보여 준다', async ({ page }) => {
  await mountGame(page);
  const LONG = '204번도로의 트레이너를 모두 이기고 꽃향기마을로 가세요 · 트레이너 3/7';
  for (const [w, h] of SIZES) {
    await page.setViewportSize({ width: w, height: h });
    await page.evaluate((road) => show(road, { rs: { guideOn: true } }), ROAD);
    const stageH = () => page.locator('.pk-stage').evaluate((n) => n.getBoundingClientRect().height);
    await page.waitForTimeout(100); // the new window size is fitted on the next frame
    const before = await stageH();
    await page.locator('.pk-journey-goal').evaluate((n, text) => { n.textContent = text; }, LONG);
    await page.waitForTimeout(150);
    const m = await page.evaluate(() => {
      const goal = document.querySelector('.pk-journey-goal');
      const range = document.createRange();
      range.selectNodeContents(goal);
      const text = range.getBoundingClientRect();
      const bar = document.querySelector('.pk-journey').getBoundingClientRect();
      const doc = document.scrollingElement;
      return { lines: Math.round(text.height / parseFloat(getComputedStyle(goal).lineHeight)), inside: text.top >= bar.top && text.bottom <= bar.bottom && text.right <= bar.right,
        over: [doc.scrollWidth - doc.clientWidth, doc.scrollHeight - doc.clientHeight] };
    });
    if (SHOT_DIR) await page.screenshot({ path: path.join(SHOT_DIR, `guide-${w}.png`) });
    expect(m.lines, `${w}`).toBeLessThanOrEqual(2);
    expect(m, `${w}`).toMatchObject({ inside: true, over: [0, 0] });
    expect(await stageH(), `${w}: the stage keeps its size`).toBe(before);
  }
});

/** Wins the running battle with one move; the lead then levels up. */
async function winBattle(page, lead) {
  await page.evaluate(async ([road, lead]) => {
    const { createBattle } = await import('/v2/games/pokemon/engine/battle.mjs');
    const { expForLevel } = await import('/v2/games/pokemon/engine/pokemon.mjs');
    const mon = mk(lead.key, lead.level, {}, { moves: lead.moves });
    mon.exp = expForLevel(db.pokedex.species[lead.key].growthRate, lead.level + 1, db.rules) - 1;
    mon.stats.spe = 999;
    mon.stats.atk = 999;
    await show(road, { rs: { party: [mon] } });
    const save = window.__pkDebug.getState();
    const rs = save.regions.sinnoh;
    const stage = db.story.stages.find((s) => s.id === road);
    // The next trainer already waits: no wild steps in between.
    Object.assign(rs.stageProgress, { wildWins: 99, wildSteps: 99, wildNeed: 0 });
    rs.activeBattle = createBattle(db, { kind: 'trainer', regionState: rs, stageId: road, enemyTrainer: structuredClone(stage.trainers[0]) });
    rs.activeBattle.enemySide.team.splice(1);
    rs.activeBattle.enemySide.team[0].hp = 1;
    rs.activeBattle.playerSide.team[0].stats.spe = 999;
    await window.__pkDebug.setState(save);
  }, [ROAD, lead]);
  await page.locator('.pk-cmd-fight').click();
  await page.locator('.pk-move-btn').first().click();
}

test('진화 축하는 진화 창에서만 하고, 다음 트레이너를 만나면 대사창에는 그 사람의 말만 있다', async ({ page }) => {
  test.setTimeout(60000);
  await page.setViewportSize({ width: 1280, height: 800 });
  await mountGame(page);
  // The steps to the next trainer are rolled when this one is beaten: none, so that no wild Pokémon comes in between.
  await page.evaluate(() => { window.roll = Math.random; Math.random = () => 0; });
  await winBattle(page, { key: '396', level: 13, moves: ['tackle'] });
  const evo = page.locator('[data-pk-modal="evolution"]');
  await expect(evo).toContainText('축하합니다! 찌르꼬는 찌르버드로 진화했다!', { timeout: 20000 });
  await page.evaluate(() => { Math.random = window.roll; });
  if (SHOT_DIR) await page.screenshot({ path: path.join(SHOT_DIR, 'evo-done.png') });
  // From here at real speed: an event line would wait for a tap.
  await page.evaluate(() => {
    window.__pkFastAnim = false;
    window.__seen = [];
    const look = () => {
      const line = document.querySelector('.pk-evt-line');
      const who = document.querySelector('.pk-sprite-enemy.pk-is-trainer');
      const seen = who && who.getClientRects().length && getComputedStyle(who).visibility !== 'hidden';
      if (seen && !line.hidden && !document.querySelector('.pk-stage').classList.contains('is-battle')) window.__seen.push(line.textContent);
    };
    // After each frame is drawn: what the player really saw.
    const tick = () => { setTimeout(look, 0); requestAnimationFrame(tick); };
    tick();
  });
  await expect(evo.locator('[data-pk-evo="confirm"]')).toHaveClass(/pk-pt-btn is-main/);
  await evo.locator('[data-pk-evo="confirm"]').click();
  await expect(evo).toHaveCount(0);
  const learn = page.locator('[data-pk-modal="move-learn"]');
  await page.waitForTimeout(500);
  if (await learn.count()) {
    await learn.getByRole('button', { name: '배우지 않기' }).click();
    await learn.getByRole('button', { name: '배우지 않는다' }).click();
  }
  const next = await page.evaluate((road) => {
    const p = rs().stageProgress;
    return { name: db.story.stages.find((s) => s.id === road).trainers[p.trainerIdx]?.nameKo, idx: p.trainerIdx, wild: p.wildNeed };
  }, ROAD);
  expect(next).toMatchObject({ idx: 1, wild: 0 });
  // Lines of the road itself (a found item) may come first: nobody stands there meanwhile.
  const line = page.locator('.pk-evt-line');
  for (let i = 0; i < 5 && await line.isVisible(); i++) {
    await expect(line).not.toContainText('진화');
    await page.waitForTimeout(400);
    await line.click({ timeout: 1500 }).catch(() => {}); // announced before the switch to real speed: it leaves by itself
  }
  await expect(line).toBeHidden();
  await expect(page.locator('.pk-dialogue-text')).not.toContainText('진화했다');
  await expect(page.locator('.pk-sprite-enemy.pk-is-trainer:visible')).toHaveCount(0); // nobody waits on the road
  await page.locator('[data-pk-action="wild"]').click();
  await expect(page.locator('.pk-sprite-enemy.pk-is-trainer')).toBeVisible();
  await expect(page.locator('.pk-speaker-tag')).toContainText(next.name);
  await expect(page.locator('.pk-dialogue-text')).not.toContainText('진화했다');
  await page.waitForTimeout(1200);
  if (SHOT_DIR) await page.screenshot({ path: path.join(SHOT_DIR, 'evo-next-trainer.png') });
  expect(await page.evaluate(() => window.__seen)).toEqual([]);
});

test('이벤트 줄이 떠 있는 동안 무대의 사람은 가려지고, 지나가면 그 사람의 대사와 함께 나온다', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await mountGame(page);
  const out = await page.evaluate(async () => {
    window.__pkFastAnim = false;
    const { createStageUI } = await import('/v2/games/pokemon/ui/stage.mjs');
    const host = document.querySelector('.game-host');
    host.replaceChildren();
    const ui = createStageUI(host, {});
    window.ui = ui;
    await ui.showSpeaker({ sprite: 'trainers/youngster.png', nameKo: '지수', text: '승부하자!', instant: true });
    ui.announce('상처약을 손에 넣었다!', { icon: '/v2/games/pokemon/assets/items/potion.png' });
    ui.announce('포켓몬들이 모두 건강해졌다!');
    return Object.keys(ui).length > 0;
  });
  expect(out).toBe(true);
  const who = page.locator('.pk-stage:not(.pk-stage-ghost) .pk-sprite-enemy');
  const line = page.locator('.pk-evt-line');
  for (const [text, item] of [['상처약을 손에 넣었다!', true], ['포켓몬들이 모두 건강해졌다!', false]]) {
    await expect(line).toContainText(text);
    await expect(who).toBeHidden();
    await expect(page.locator('.pk-evt-item')).toBeVisible({ visible: item });
    if (SHOT_DIR && item) await page.screenshot({ path: path.join(SHOT_DIR, 'evt-item.png') });
    await page.waitForTimeout(500);
    await line.click();
  }
  await expect(line).toBeHidden();
  await expect(who).toBeVisible();
  await expect(page.locator('.pk-speaker-tag')).toHaveText('지수');
  await expect(page.locator('.pk-dialogue-text')).toHaveText('승부하자!');
});

for (const closeEarly of [false, true]) {
  test(`레벨이 올라 기술을 바꾸면 잊고 배우는 장면이 나온다${closeEarly ? ' (장면 도중에 창을 닫아도 배운다)' : ''}`, async ({ page }) => {
    test.setTimeout(60000);
    await page.setViewportSize({ width: 390, height: 844 });
    await mountGame(page);
    // Chimchar learns 도발 at level 9.
    const slug = 'taunt';
    await winBattle(page, { key: '390', level: 8, moves: ['scratch', 'leer', 'ember', 'growl'] });
    const learn = page.locator('[data-pk-modal="move-learn"]');
    await expect(learn).toBeVisible({ timeout: 20000 });
    await page.evaluate(() => { window.__pkFastAnim = false; });
    await learn.locator('.is-pick').nth(1).click();
    const scene = learn.locator('[data-pk-learn]');
    await expect(scene).toContainText('1, 2, 3… 짠!');
    const name = await page.evaluate((slug) => db.moves[slug].nameKo, slug);
    if (closeEarly) {
      await page.keyboard.press('Escape');
    } else {
      await expect(scene).toContainText('째려보기의 사용법을 깨끗이 잊었다!');
      if (SHOT_DIR) await page.screenshot({ path: path.join(SHOT_DIR, 'learn-scene.png') });
      await scene.click();
      await expect(scene).toContainText('그리고…');
      await expect(scene).toContainText(name);
      await expect(scene).toHaveClass(/is-ready/);
      await scene.click();
    }
    await expect(learn).toHaveCount(0);
    expect(await page.evaluate(() => rs().party[0].moves.map((m) => m.slug))).toEqual(['scratch', slug, 'ember', 'growl']);
    // The scene has told it: no second "새로 배웠다" line.
    await expect(page.locator('.pk-evt-line')).not.toContainText('배웠다');
  });
}

test('한 줄 대사는 치는 동안에도, 다 친 뒤에도 같은 자리에 있다', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await mountGame(page);
  const seen = await page.evaluate(async (road) => {
    window.__pkFastAnim = false;
    const save = window.__pkDebug.getState();
    const rs = save.regions.sinnoh;
    Object.assign(rs, { stageId: road, activeBattle: null, stageProgress: { dialogueIdx: 100, rivalDone: true, trainerIdx: 0, wildSteps: 100, wildWins: 100 } });
    const tops = new Map();
    let run = true;
    const look = () => {
      const text = document.querySelector('.pk-dialogue-text');
      const node = [...text.querySelectorAll('span')].find((n) => n.textContent && !n.classList.contains('pk-untyped')) || text.firstChild;
      if (node?.textContent) {
        const range = document.createRange();
        range.selectNodeContents(node);
        const [first] = range.getClientRects();
        const key = `${node.textContent.slice(0, 2)} ${Math.round(first?.top)}`; // the line before may stand elsewhere
        if (first) tops.set(key, (tops.get(key) || 0) + 1);
      }
      if (run) requestAnimationFrame(look);
    };
    await window.__pkDebug.setState(save);
    requestAnimationFrame(look);
    await new Promise((r) => { setTimeout(r, 2500); });
    run = false;
    return { tops: [...tops], text: document.querySelector('.pk-dialogue-text').textContent };
  }, ROAD);
  expect(seen.text).toContain('탐험해 보세요');
  const start = seen.text.slice(0, 2);
  expect(seen.tops.filter(([key]) => key.startsWith(start)).length, JSON.stringify(seen)).toBe(1);
});

/** Every place that answers a press shows the pointing hand, and nothing else does. `listens` = the elements a click was asked of. */
const handScan = (scope) => {
  const top = document.querySelector(scope);
  const found = new Set();
  const press = 'button, select, summary, a[href], label, [role="button"], [role="tab"], [role="option"], [role="switch"], input[type="checkbox"], input[type="radio"], input[type="range"]';
  const tag = (n) => `${n.tagName.toLowerCase()}.${String(n.className?.baseVal ?? n.className).split(' ').slice(0, 3).join('.')}`;
  // The sheet behind a window, and the whole stage, take a tap anywhere: they are no buttons. The picture of a road opens nothing (the map of a town does).
  const loose = '.pk-town-layer:not(.is-clickable), .game-host, .pk-root, .pk-modal-backdrop, .pk-modal, .pk-stage, .pk-viewport-card, .pk-dialogue:not(.is-story), .pk-controls-slot';
  const answers = (n) => (n.matches(press) || window.listens.has(n)) && !n.matches(loose);
  const off = (n) => Boolean(n.closest(':disabled, [aria-disabled="true"], [inert]')) || getComputedStyle(n).pointerEvents === 'none';
  for (const n of top.querySelectorAll('*')) {
    if (!n.getClientRects().length || getComputedStyle(n).visibility === 'hidden') continue;
    const { cursor } = getComputedStyle(n);
    if (answers(n) && !off(n) && !n.matches('input:not([type="checkbox"], [type="radio"], [type="range"]), textarea, label') && !/pointer|grab/.test(cursor)) found.add(`no hand: ${tag(n)}`);
    if (cursor === 'pointer') {
      let up = n;
      while (up && !answers(up)) up = up.parentElement;
      if (!up) found.add(`a hand for nothing: ${tag(n)}`);
      else if (up.matches(':disabled')) found.add(`a hand on what is off: ${tag(n)}`);
    }
  }
  return [...found];
};
test('컴퓨터에서 누를 수 있는 곳은 모두 손가락 커서이고, 누를 수 없는 곳은 아니다', async ({ page }) => {
  test.setTimeout(150000);
  await page.addInitScript(() => {
    window.listens = new WeakSet();
    const add = EventTarget.prototype.addEventListener;
    EventTarget.prototype.addEventListener = function listen(type, ...rest) {
      if (type === 'click' && this instanceof Element) window.listens.add(this);
      return add.call(this, type, ...rest);
    };
  });
  await page.setViewportSize({ width: 1280, height: 800 });
  await mountGame(page);
  const found = {};
  for (const [name, openIt] of [...WINDOWS, ...FACILITY_WINDOWS, ...SCREENS]) {
    await page.evaluate(() => modal(null));
    await openIt(page);
    const scope = SCREENS.some(([id]) => id === name) ? '.pk-root' : `[data-pk-modal="${name.split(':')[0]}"]`;
    await expect(page.locator(scope).first(), name).toBeVisible();
    for (const problem of await page.evaluate(handScan, scope)) (found[problem] ||= []).push(name);
  }
  expect(found).toEqual({});
});
