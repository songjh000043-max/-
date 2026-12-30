// No text falls apart: on a phone, in the study pane and on a computer no word is stacked letter by letter or split in its
// middle, no two texts lie on each other, nothing is cut without `…` or hangs out of its button. The screens are the most
// crowded ones: spray on, developer switches, long names, three-figure HP, every way of the place.
import { test, expect } from '@playwright/test';
import { gameData, installServer } from './games-kit.mjs';

/** Every region with a story to play. */
const REGIONS = gameData('regions').filter((r) => r.startStageId).map((r) => r.id);

/** In the page: what is wrong with the texts of the top window (or of the whole game). */
const TIDY = () => {
  const scope = [...document.querySelectorAll('[data-pk-modal]')].at(-1) || document.querySelector('.pk-root');
  const word = /[\p{L}\p{N}]/u;
  const out = [], texts = [], range = document.createRange();
  const walk = document.createTreeWalker(scope, NodeFilter.SHOW_TEXT);
  for (let t = walk.nextNode(); t; t = walk.nextNode()) {
    const p = t.parentElement, s = t.data;
    if (!s.trim() || p.closest('style, svg, [inert], .pk-notice, .pk-alert') || !p.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
    range.selectNodeContents(t);
    const rects = [...range.getClientRects()].filter((r) => r.width > 0.5 && r.height > 0.5);
    if (!rects.length) continue;
    const say = (kind, more = '') => out.push(`${kind}: ${s.trim().slice(0, 24)} ${more} (${p.className || p.tagName})`);
    if (rects.length > 1) {
      const lines = [];
      let top = null, prev = '';
      for (let i = 0; i < s.length; i += 1) {
        range.setStart(t, i); range.setEnd(t, i + 1);
        const r = range.getClientRects()[0];
        if (r?.width && (top === null || Math.abs(r.top - top) > r.height / 2)) {
          if (lines.length && word.test(prev) && word.test(s[i])) say('낱말 꺾임', `${lines.at(-1).slice(-3)}|${s.slice(i, i + 3)}`);
          lines.push('');
          top = r.top;
        }
        if (lines.length) lines[lines.length - 1] += s[i];
        prev = s[i];
      }
      const lens = lines.map((l) => l.trim().length).filter(Boolean);
      if (lens.length > 1 && (Math.max(...lens) <= 3 || lens.filter((n) => n <= 2).length > 1)) say('세로 글자', lines.join('/'));
    }
    const box = { l: Math.min(...rects.map((r) => r.left)), r: Math.max(...rects.map((r) => r.right)), t: Math.min(...rects.map((r) => r.top)), b: Math.max(...rects.map((r) => r.bottom)) };
    let away = false; // scrolled off, put away on purpose, or already told
    for (let a = p; a && a !== document.body && !away; a = a.parentElement) {
      const c = getComputedStyle(a), r = a.getBoundingClientRect();
      const x = c.overflowX !== 'visible', y = c.overflowY !== 'visible';
      const rolls = /auto|scroll/.test(c.overflowX + c.overflowY);
      const gone = (y && (box.t >= r.bottom - 1 || box.b <= r.top + 1)) || (x && (box.l >= r.right - 1 || box.r <= r.left + 1));
      if (gone || (rolls && (box.b > r.bottom + 1 || box.t < r.top - 1))) away = true;
      else if (!rolls && ((x && (box.r > r.right + 1.5 || box.l < r.left - 1.5)) || (y && (box.b > r.bottom + 3 || box.t < r.top - 3)))) {
        away = true;
        if (c.textOverflow !== 'ellipsis' && c.webkitLineClamp === 'none') say('잘림');
      }
      if (c.position === 'fixed') break; // a window: nothing around it cuts it
    }
    const btn = p.closest('button')?.getBoundingClientRect();
    if (btn && !away && (box.r > btn.right + 1 || box.l < btn.left - 1 || box.b > btn.bottom + 3 || box.t < btn.top - 3)) say('단추 밖');
    if (!away) texts.push({ p, s, rects, box });
  }
  // A menu or an event line lies over the rest and hides it: only texts of the same layer can clash.
  const layer = (n) => n.closest('.pk-ptp-menu, .pk-pkd-layer, .pk-evt-line, .pk-next-plate, .pk-tip, .pk-modal-head, [data-pk-modal]');
  texts.forEach((A, i) => texts.slice(i + 1).forEach((B) => {
    if (A.box.r <= B.box.l + 2 || B.box.r <= A.box.l + 2 || A.box.b <= B.box.t + 2 || B.box.b <= A.box.t + 2 || layer(A.p) !== layer(B.p)) return;
    const clash = A.rects.some((a) => B.rects.some((b) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 2
      && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > Math.min(a.height, b.height) * 0.35));
    if (clash) out.push(`겹침: ${A.s.trim().slice(0, 20)} × ${B.s.trim().slice(0, 20)}`);
  }));
  return out;
};

/** `trial`: played without an account: no developer switches, and the header says that nothing is saved. */
async function open(page, { width, height, top, host, wide = 0, trial = false }) {
  await page.setViewportSize({ width, height });
  await page.goto(`http://127.0.0.1:${process.env.PK_PORT || '4173'}/v2/games/pokemon/data/regions.json`);
  await page.addStyleTag({ url: '/v2/style.css' });
  if (wide) await page.addStyleTag({ content: `.game-host, .game-host * { letter-spacing: ${wide}em !important; }` });
  await page.evaluate(installServer);
  await page.evaluate(async ([top, host, trial]) => {
    window.__pkFastAnim = true;
    document.body.innerHTML = `<div style="height:${top}px"></div><div style="padding:0 12px"><div class="game-host" style="width:${host};margin:0 auto"></div></div>`;
    document.body.style.margin = '0';
    const { mount } = await import('/v2/games/pokemon/main.mjs');
    await mount(document.querySelector('.game-host'), {
      user: { isAdmin: !trial }, cloud: trial ? null : window.__pkServer('tidy'), store: { key: 'dc-game:pokemon:tidy-test', set() {} }, points: { balance: () => 1279, spend: () => true },
    });
    const { createMon } = await import('/v2/games/pokemon/engine/pokemon.mjs');
    const { createBattle } = await import('/v2/games/pokemon/engine/battle.mjs');
    window.__at = async (region, id, { foe = false, done = false, ...more } = {}) => {
      const debug = window.__pkDebug;
      if (debug.getState().currentRegion !== region) {
        const first = debug.getState();
        first.currentRegion = region;
        await debug.setState(first);
      }
      const save = debug.getState(), db = debug.getDb(), rs = save.regions[region];
      const ids = db.story.stages.map((s) => s.id);
      // The longest names there are, and the longest moves.
      const longest = (list) => [...list].sort((a, b) => b.nameKo.length - a.nameKo.length);
      const moves = longest(Object.values(db.moves)).slice(0, 4).map((m) => m.slug);
      const party = longest(Object.values(db.pokedex.species)).slice(0, 6).map((s) => createMon(db, s.key, 100, { moves, shiny: false, nature: 'naughty' }));
      party[1].status = 'par';
      const starterKey = db.region.starterIds[1];
      Object.assign(rs, {
        started: true, playerName: '재효재효', starterSlug: db.pokedex.species[starterKey].slug, starterKey,
        stageId: id, currentFlyId: '', activeBattle: null, completedStages: done ? ids : ids.slice(0, ids.indexOf(id)), stageProgress: { dialogueIdx: 100, trainerIdx: 0 },
        party, money: 9999999, repelRemaining: 2, repelActiveType: 'super-repel', bag: { potion: 99, 'poke-ball': 99, 'moon-ball': 9, 'thunder-stone': 3 }, ...more,
      });
      if (foe) rs.activeBattle = createBattle(db, { kind: 'wild', wildMon: createMon(db, party[2].key, 100, { shiny: false }), catchable: true, stageId: id, regionState: rs });
      await debug.setState(save);
    };
  }, [top, host, trial]);
}

const SIZES = [
  ['폰', { width: 360, height: 640, top: 170, host: 'auto' }],
  // Other systems have wider letters than this one.
  ['글자가 넓은 폰', { width: 360, height: 640, top: 170, host: 'auto', wide: 0.06 }],
  ['글자가 넓은 아이폰', { width: 402, height: 706, top: 60, host: 'auto', wide: 0.06 }],
  ['학습 옆 창', { width: 415, height: 850, top: 60, host: 'auto' }],
  ['컴퓨터', { width: 1200, height: 900, top: 130, host: '100%' }],
];

for (const [name, size] of SIZES) {
  test(`${name}: 글자가 꺾이거나 겹치거나 잘리지 않는다`, async ({ page }) => {
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await open(page, size);
    const check = async (label) => {
      await page.waitForTimeout(120);
      expect(await page.evaluate(TIDY), label).toEqual([]);
    };
    const at = (...args) => page.evaluate((a) => window.__at(...a), args);
    for (const [region, id, more] of [
      ['sinnoh', 'ch06_route_210_215'], ['sinnoh', 'ch06_route_210_215', { stageProgress: { dialogueIdx: 0, trainerIdx: 0 } }],
      ['sinnoh', 'ch06_solaceon_town'], ['sinnoh', 'rt_mt_coronet_1f'], ['sinnoh', 'ch12_galactic_cyrus'],
      ['johto', 'jh04_goldenrod_city'], ['johto', 'jh07_route_42'], ['johto', 'jh11_indigo_plateau', { done: true }],
    ]) {
      await at(region, id, more);
      await check(`${id} ${JSON.stringify(more || '')}`);
    }
    // What is left of the spray: one short line, whole.
    await at('johto', 'jh07_route_42');
    expect(await page.locator('.pk-spray-switch > small').evaluate((n) => n.getBoundingClientRect().height)).toBeLessThan(20);
    for (const id of ['map', 'bag', 'party', 'pc', 'pokedex', 'cards', 'center', 'shop', 'regions', 'journey']) {
      await page.evaluate((menu) => window.__pkDebug.openMenu(menu), id);
      await check(`창 ${id}`);
    }
    // An entry of the Pokédex that says everything: the heaviest there is, and a long English name.
    const sized = await page.evaluate(async () => {
      const save = window.__pkDebug.getState(), db = window.__pkDebug.getDb(), rs = save.regions[save.currentRegion];
      const all = Object.keys(db.pokedex.species);
      rs.pokedexSeen = rs.pokedexCaught = Object.fromEntries(all.map((k) => [k, 1]));
      await window.__pkDebug.setState(save);
      window.__pkDebug.openMenu('pokedex');
      const here = new Set([...document.querySelectorAll('.pk-dexx-row-name')].map((n) => n.textContent));
      const list = Object.values(db.pokedex.species).filter((x) => here.has(x.nameKo));
      const top = (score) => list.reduce((a, b) => (score(b) > score(a) ? b : a)).nameKo;
      return [here.size, top((x) => String(x.weightKg).length * 1e4 + x.weightKg), top((x) => Math.max(...String(x.nameEn || '').split(/[ -]/).map((w) => w.length)))];
    });
    expect(sized.shift()).toBeGreaterThan(100);
    for (const nameKo of sized) {
      await page.locator('.pk-dexx-win input').first().fill(nameKo);
      await page.locator('.pk-dexx-row', { hasText: nameKo }).first().click({ timeout: 5000 });
      await expect(page.locator('.pk-dexx-ribbon .pk-dexx-name')).toHaveText(nameKo);
      await check(`도감 ${nameKo}`);
    }
    await page.evaluate(() => window.__pkDebug.openMenu('party'));
    await page.locator('.pk-ptc').first().click();
    await page.locator('.pk-ptp-menu button', { hasText: '능력치를 본다' }).click();
    await check('상세 보기');
    await at('johto', 'jh07_route_42', { foe: true });
    await check('배틀');
    for (const board of ['fight', 'bag', 'mon']) {
      await page.locator(`.pk-cmd-${board}`).click();
      await check(`배틀 ${board}`);
      await page.locator('.pk-ctrl-battle .pk-pt-back').click();
    }
    expect(errors).toEqual([]);
  });
}

test('컴퓨터의 좁은 칸: 스프레이를 켜도 지금 있는 곳의 이름이 잘리지 않는다', async ({ page }) => {
  await open(page, { width: 1100, height: 850, top: 130, host: '100%' });
  for (const id of ['jh07_route_42', 'jh04_goldenrod_city']) {
    await page.evaluate((a) => window.__at(...a), ['johto', id]);
    const cut = await page.locator('.pk-location').evaluate((n) => n.scrollWidth - n.clientWidth);
    expect(cut, id).toBeLessThanOrEqual(0);
  }
});

// Every place of every region, on the way through and once it is all done: the line under the name of a button is one line, a
// name takes two at most, and no button grows to three lines. The header says the whole name of the place, developer switches and all.
for (const width of [360, 391]) {
  test(`${width}폭: 어느 장소에서도 단추의 글이 세 줄로 꺾이거나 장소 이름이 잘리지 않는다`, async ({ page }) => {
    test.setTimeout(60_000 * REGIONS.length);
    await open(page, { width, height: 700, top: 60, host: 'auto' });
    const bad = await page.evaluate(async (regions) => {
      const lines = (n) => {
        const range = document.createRange(), tops = [];
        range.selectNodeContents(n);
        for (const r of range.getClientRects()) if (r.width > 0.5 && !tops.some((t) => Math.abs(t - r.top) < r.height / 2)) tops.push(r.top);
        return tops.length;
      };
      const out = new Set(), seen = new Set();
      for (const region of regions) {
        await window.__at(region, window.__pkDebug.getDb().story.stages[0].id);
        const ids = window.__pkDebug.getDb().story.stages.map((s) => s.id);
        // The story told and its trainers waiting, the same with every line heard, and all of it done.
        const times = [{ dialogueIdx: 100, trainerIdx: 0 }, { dialogueIdx: 100, afterDialogueIdx: 100, trainerIdx: 0 }, null];
        for (const id of ids) for (const stageProgress of times) {
          await window.__at(region, id, stageProgress ? { stageProgress } : { done: true });
          const place = document.querySelector('.pk-location');
          const unsaved = document.querySelector('.pk-unsaved-pill');
          const was = unsaved.hidden;
          for (const hidden of [true, false]) { // `저장 안 됨` comes and goes with the server
            unsaved.hidden = hidden;
            if (innerWidth > 380 && place.scrollWidth > place.clientWidth) out.add(`머리글 ${place.innerText} ${place.clientWidth}/${place.scrollWidth}${hidden ? '' : ' 저장 안 됨'}`);
          }
          unsaved.hidden = was;
          for (const b of document.querySelectorAll('.pk-hub-btn, .pk-spray-switch')) {
            const name = b.querySelector('strong'), note = b.querySelector('small');
            const [n, m] = [name ? lines(name) : 0, note ? lines(note) : 0];
            seen.add(name?.innerText);
            if (m > 1 || n + m > 2) out.add(`${b.innerText.replace(/\s+/g, ' ')} ${n}+${m} (${id}${stageProgress ? '' : ' 끝난 뒤'})`);
          }
        }
      }
      return { out: [...out], seen: [...seen] };
    }, REGIONS);
    expect(bad.seen).toEqual(expect.arrayContaining(['승부하기', '모험하기', '스프레이', '사람 만나기', '도구 찾기', '야외 활동']));
    expect(bad.out).toEqual([]);
  });
}

test('로그인하지 않아 `저장 안 됨`이 보여도 어느 폭에서도 장소 이름이 잘리지 않고 글이 겹치지 않는다', async ({ page }) => {
  test.setTimeout(120_000);
  await open(page, { width: 391, height: 700, top: 60, host: 'auto', trial: true });
  await expect(page.locator('.pk-unsaved-pill')).toBeVisible();
  const longest = await page.evaluate(async (regions) => {
    const all = [];
    for (const region of regions) {
      await window.__at(region, window.__pkDebug.getDb().story.stages[0].id);
      for (const s of window.__pkDebug.getDb().story.stages) all.push([region, s.id, (s.locationKo || s.nameKo || '').length]);
    }
    return regions.flatMap((r) => all.filter((x) => x[0] === r).sort((a, b) => b[2] - a[2]).slice(0, 12));
  }, REGIONS);
  const bad = [];
  for (const [width, height] of [[360, 640], [391, 700], [402, 844], [470, 700], [520, 800], [600, 800], [1280, 800]]) {
    await page.setViewportSize({ width, height });
    for (const [region, id] of longest) {
      await page.evaluate((a) => window.__at(...a), [region, id]);
      const cut = await page.locator('.pk-location').evaluate((n) => [n.innerText, n.clientWidth, n.scrollWidth]);
      if (width > 380 && cut[2] > cut[1]) bad.push(`${width} ${cut.join(' ')}`);
    }
    bad.push(...(await page.evaluate(TIDY)).map((x) => `${width} ${x}`));
  }
  expect(bad).toEqual([]);
});
