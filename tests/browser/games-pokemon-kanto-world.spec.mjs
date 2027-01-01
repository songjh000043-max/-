/** Kanto, Wave 2-A: the doors of 144 places, the guide that never falls silent, the ships of the Sevii Islands, the lines with names in them and the town map of four pages. */
import { existsSync, readFileSync } from 'node:fs';
import { inflateSync } from 'node:zlib';
import { test, expect } from '@playwright/test';
import * as story from '../../public/v2/games/pokemon/engine/story.mjs';
import { createEmptyRegionState, normalizeRegionState } from '../../public/v2/games/pokemon/engine/state.mjs';
import { createMon } from '../../public/v2/games/pokemon/engine/pokemon.mjs';
import { regionRule } from '../../public/v2/games/pokemon/engine/region.mjs';
import { PT_FAC_CSS } from '../../public/v2/games/pokemon/ui/pt_fac_style.mjs';
import { gameData, installMapSeat, othersOf } from './games-kit.mjs';

const BASE = '/v2/games/pokemon/';
const shared = Object.fromEntries(['pokedex', 'moves', 'abilities', 'items'].map((name) => [name, gameData(name)]));
const dbOf = (id) => ({
  ...shared, region: gameData('regions').find((r) => r.id === id), rules: { ...gameData('rules'), ...gameData(`${id}_rules`) },
  story: gameData(`${id}_story`), world: gameData(`${id}_world`),
});
const db = dbOf('kanto');
const { world } = db;
const map = gameData('kanto_map_info');
const LEAGUE = db.region.leagueStageIds;
const stage = (id) => story.getStage(db, id);
const chain = [];
for (let s = db.story.stages[0]; s; s = stage(s.nextStageId)) chain.push(s.id);
const upTo = (id) => chain.slice(0, chain.indexOf(id) + 1);
const HUB = { dialogueIdx: 999, afterDialogueIdx: 999, trainerIdx: 999, bossDone: true, rivalDone: true, wildBossDone: true };
const party = [createMon(db, '1', 60)];
const KEYS = { bicycle: 1, 'ss-ticket': 1, tea: 1, 'silph-scope': 1, 'poke-flute': 1, 'card-key': 1, 'gold-teeth': 1, 'secret-key': 1, meteorite: 1, ruby: 1, sapphire: 1, 'oaks-parcel': 1 };
/** What the story hands over, by the place: the doors of this file ask for no other item. */
const GIVEN = {
  kt01_viridian_city: 'oaks-parcel', kt04_bill_cottage: 'ss-ticket', kt07_celadon_city: 'tea', kt07_rocket_hideout: 'silph-scope', kt08_mr_fuji: 'poke-flute', kt09_silph_co: 'card-key',
  kt10_safari_zone: 'gold-teeth', kt11_pokemon_mansion: 'secret-key', kt12_one_island: 'meteorite', kpg_ruby_path: 'ruby', kpg_rocket_warehouse: 'sapphire',
};
const bagAt = (id) => ({ bicycle: 1, ...Object.fromEntries(upTo(id).filter((x) => GIVEN[x]).map((x) => [GIVEN[x], 1])) });
const save = (done, over = {}) => normalizeRegionState({
  ...createEmptyRegionState('kanto'), started: true, starterKey: '1', starterSlug: 'bulbasaur', party, completedStages: [...done], stageId: done.at(-1), stageProgress: { ...HUB },
  hms: done.map((x) => stage(x).unlockHm).filter(Boolean), badges: done.map((x) => db.rules.badges.find((b) => b.index === stage(x).unlockBadge)?.id).filter(Boolean),
  bag: KEYS, championCleared: done.includes(LEAGUE.at(-1)), ...over,
}, 'kanto');
const gates = (rs) => story.getStageGates(db, world, rs);
const door = (rs, to) => gates(rs).find((g) => g.to === to);
const rows = Object.entries(world.gates).flatMap(([from, list]) => list.map((g) => ({ from, ...g })));

/* ------------------------------------------------------------------ doors */

test('관동: 게이트 340줄, 모든 줄이 있는 곳·있는 조건을 가리키고 144곳에 모두 걸어서 닿는다', () => {
  expect([rows.length, db.story.stages.length, chain.length]).toEqual([340, 144, 94]);
  const ids = new Set(db.story.stages.map((s) => s.id));
  for (const g of rows) {
    const { requireStageCleared, requireItem, requireHm, hmPath, requireRule } = g.unlock || {};
    for (const id of [g.from, g.to, g.after, g.until, requireStageCleared].flat().filter(Boolean)) expect(ids.has(id), `${g.from}→${g.to}: ${id}`).toBe(true);
    if (requireItem) expect(db.items[requireItem], requireItem).toBeTruthy();
    if (hmPath || requireHm) expect(world.hmPaths[hmPath]?.hm, `${g.from}→${g.to}`).toBe(requireHm);
    if (requireRule) expect(g.unlock.lockReasonKo, `${g.from}→${g.to}`).toBeTruthy();
  }
  const seen = new Set([chain[0]]);
  for (const id of seen) for (const to of [...(world.gates[id] || []).map((g) => g.to), LEAGUE.includes(id) ? stage(id).nextStageId : null]) if (to) seen.add(to);
  expect([...ids].filter((id) => !seen.has(id))).toEqual([]);
});

test('관동: 이야기를 앞질러 가는 문은 제때가 정해진 길(storyAfter)뿐이다 (94단계)', () => {
  const skips = [];
  for (const last of chain.slice(1)) {
    if (LEAGUE.includes(last) && last !== LEAGUE.at(-1)) continue;
    const rs = save(upTo(last), { bag: bagAt(last) });
    for (let more = true; more;) {
      more = false;
      const seen = new Set([last]);
      for (const id of seen) {
        for (const { to, unlocked } of story.getStageGates(db, world, { ...rs, stageId: id, stageProgress: { ...HUB } }, id)) {
          if (!unlocked || seen.has(to)) continue;
          if (!rs.completedStages.includes(to)) {
            const late = Boolean(stage(to).storyAfter);
            if (chain.includes(to) && !late) {
              const next = chain.find((x) => !story.isStoryPast(db, rs, x));
              if (next !== to) skips.push(`${last}: ${id}→${to}`);
              continue;
            }
            rs.completedStages.push(to);
            more = true;
          }
          seen.add(to);
        }
      }
    }
  }
  expect(skips).toEqual([]);
  // Route 21 is open water from the start of the sea: Cinnabar still waits for the Seafoam Islands.
  const early = save(upTo('kt11_route_20'), { stageId: 'krt_route_21' });
  expect(door(early, 'kt11_cinnabar_island').unlocked).toBe(false);
  expect(door(save(upTo('kt11_seafoam_islands'), { stageId: 'krt_route_21' }), 'kt11_cinnabar_island').unlocked).toBe(true);
});

test('관동: 2번도로가 잠긴 까닭은 심부름 앞에서도 뒤에서도 맞는 말이다', () => {
  const at = { stageId: 'kt01_viridian_city' };
  for (const last of ['kt01_viridian_city', 'kt01_oaks_parcel']) {
    expect(door(save(upTo(last), at), 'kt02_route_2'), last).toMatchObject({ unlocked: false, lockReasonKo: '할아버지에게 포켓몬 잡는 법을 배우면 열려요' });
  }
  expect(door(save(upTo('kt01_catch_lesson'), at), 'kt02_route_2')).toMatchObject({ unlocked: true, lockReasonKo: null });
});

test('관동: 잠만보·바위깨기처럼 이야기 밖의 일이 길을 막으면 그 일로 안내하고, 자전거가 없으면 12번도로로 돌아간다', () => {
  const west = upTo('kt10_route_16');
  const bike = save(west);
  expect(door(bike, 'kt10_route_17')).toMatchObject({ unlocked: false, lockReasonKo: '잠든 잠만보가 길을 막고 있어요' });
  expect(story.nextStoryHop(db, world, bike)).toMatchObject({ gate: { to: 'krt_snorlax_16', unlocked: true }, goal: { id: 'krt_snorlax_16' } });
  const awake = [...west, 'krt_snorlax_16'];
  expect(story.nextStoryHop(db, world, save(awake, { stageId: 'kt10_route_16' }))).toMatchObject({ gate: { to: 'kt10_route_17', unlocked: true } });

  const onFoot = { bag: { ...KEYS, bicycle: 0 }, stageId: 'kt10_route_16' };
  expect(door(save(awake, onFoot), 'kt10_route_17')).toMatchObject({ unlocked: false, lockReasonKo: '자전거가 필요해요' });
  const rs = save(west, onFoot);
  const errands = new Set();
  for (let i = 0; i < 40 && rs.stageId !== 'kt10_fuchsia_city'; i += 1) {
    const hop = story.nextStoryHop(db, world, rs);
    expect(hop?.gate.unlocked, `${rs.stageId} → ${hop?.gate.to}`).toBe(true);
    errands.add(hop.goal.id);
    Object.assign(rs, { stageId: hop.gate.to, stageProgress: { ...HUB } });
    if (!rs.completedStages.includes(hop.gate.to)) rs.completedStages.push(hop.gate.to);
  }
  expect([rs.stageId, [...errands]]).toEqual(['kt10_fuchsia_city', ['krt_snorlax_12', 'kt10_fuchsia_city']]);

  // Ruby Path lies behind cracked rocks: the move is taught at the spa, off the story.
  const ruby = save(upTo('kpg_celio_request'), { stageId: 'kt12_one_island' });
  expect(story.nextStoryHop(db, world, ruby)?.gate.unlocked).toBe(true);
});

test('관동: 석영고원에서는 다음에 이길 방 하나로만 다시 들어가고, 챔피언 뒤에는 이야기가 이어진다', () => {
  const pre = upTo('kt13_indigo_plateau');
  LEAGUE.forEach((room, i) => {
    const rs = save([...pre, ...LEAGUE.slice(0, i)], { stageId: 'kt13_indigo_plateau' });
    expect(gates(rs).filter((g) => LEAGUE.includes(g.to)).map((g) => [g.to, g.unlocked])).toEqual([[room, true]]);
    expect(story.nextStoryHop(db, world, rs)).toMatchObject({ gate: { to: room }, goal: { id: room } });
  });
  const won = save(upTo(LEAGUE.at(-1)), { stageId: 'kt13_indigo_plateau' });
  expect(gates(won).filter((g) => LEAGUE.includes(g.to))).toEqual([]);
  expect(story.nextStoryHop(db, world, won)).toMatchObject({ goal: { id: 'kpg_national_dex' } });
});

test('관동: 상트앙느호가 떠나면 갈색시티로 나오고, 배로 가는 문은 사라진다', () => {
  const sailed = save(upTo('kt05_ss_anne_captain'), { stageId: 'kt05_ss_anne' });
  expect(door(sailed, 'kt05_vermilion_city')).toMatchObject({ unlocked: true });
  expect(gates(save(upTo('kt05_ss_anne_captain'), { stageId: 'kt05_vermilion_city' })).filter((g) => g.to.includes('ss_anne'))).toEqual([]);
  expect(door(save(upTo('kt05_vermilion_city'), { bag: {} }), 'kt05_ss_anne')).toMatchObject({ unlocked: false, lockReasonKo: '승선티켓이 필요해요' });
});

/* ------------------------------------------------------------------ ships */

const PORTS = world.ferries.ports.map((p) => p.at);
const sails = (id, over) => new Set(PORTS.flatMap((from) => gates(save(upTo(id), { stageId: from, ...over })).filter((g) => g.kind === 'ferry' && g.unlocked).map((g) => [from, g.to].sort().join('|'))));

test('일곱섬 배편: 항구 8곳 28쌍, 첫 항해 → 트라이패스 → 레인보우패스 순으로 열린다', () => {
  const pairs = new Set(rows.filter((g) => g.kind === 'ferry' && !g.until).map((g) => [g.from, g.to].sort().join('|')));
  expect([PORTS.length, pairs.size]).toEqual([8, 28]);
  for (const g of rows.filter((x) => x.kind === 'ferry')) expect(g.labelKo).toMatch(/행 배 타기$/);
  expect([...sails('kt11_seafoam_islands')]).toEqual([]);
  expect([...sails('kt11_cinnabar_gym')]).toEqual(['kt11_cinnabar_island|kt12_one_island']);
  expect(sails('kt12_one_island_return').size).toBe(6);
  expect(sails('kpg_rainbow_pass').size).toBe(28);
  const early = save(upTo('kt12_one_island'), { stageId: 'kt12_one_island' });
  expect(door(early, 'kt12_two_island')).toMatchObject({ unlocked: false, lockReasonKo: '트라이패스가 있으면 탈 수 있어요' });
  expect(gates(early).some((g) => g.to === 'kpg_four_island')).toBe(false); // nobody speaks of those islands yet
  expect(door(save(upTo('kpg_ruby_path'), { stageId: 'kt12_one_island' }), 'kpg_four_island')).toMatchObject({ unlocked: false, lockReasonKo: '레인보우패스가 있으면 탈 수 있어요' });
  const rule = (id, name) => regionRule(db, save(upTo(id)), name);
  expect([rule('kt12_one_island', 'triPass'), rule('kt12_celio', 'triPass'), rule('kpg_ruby_path', 'rainbowPass'), rule('kpg_rainbow_pass', 'rainbowPass')]).toEqual([false, true, false, true]);
});

/* ------------------------------------------------------------------ lines */

test('자리표 11종과 조사: 받침, ㄹ, 숫자를 따르고, 모르는 값은 그대로 둔다', () => {
  const rs = { playerName: '지훈', rivalName: '민호' };
  const say = (text, values) => story.formatStoryText(text, rs, db, values);
  const told = { species: '151', species2: '143', item: 'poke-flute', move: 'surf', badge: 1, place: 'kt12_one_island', count: 10, count2: 7, size: 12.5, money: 12000, name: '서울' };
  expect(say('{species}은 {species2}을 {item}을 {move}을 {badge}을 {place}으로 {count}로 {count2}으로 {size}cm {money}원 {name}으로', told))
    .toBe('뮤는 잠만보를 포켓몬피리를 파도타기를 회색배지를 1섬으로 10으로 7로 12.5cm 12,000원 서울로');
  expect(say('{player}로 {rival}으로 {player}로부터 {rival}으로부터 {name}으로부터', told)).toBe('지훈으로 민호로 지훈으로부터 민호로부터 서울로부터');
  expect(say('{player}다! {rival}이다! {player}인가? {rival}인가? {player}야말로 {rival}이야말로')).toBe('지훈이다! 민호다! 지훈인가? 민호인가? 지훈이야말로 민호야말로');
  expect(say('{player}다운 {count}번')).toBe('지훈다운 {count}번');
});

/* ------------------------------------------------------------------ town map */

test('타운맵 자료: 네 쪽의 틀이 같고 id가 겹치지 않으며, 144곳이 모두 어느 쪽에 있다', () => {
  expect(map.pages.map((p) => [p.id, p.gate])).toEqual([['kanto', null], ['sevii_123', 'triPass'], ['sevii_45', 'rainbowPass'], ['sevii_67', 'rainbowPass']]);
  expect(new Set(map.pages.map((p) => JSON.stringify([p.image.width, p.image.height, p.image.view]))).size).toBe(1);
  const ids = map.pages.flatMap((p) => [...p.places, ...p.terrain].map((e) => e.id));
  expect(new Set(ids).size).toBe(ids.length);
  expect(db.story.stages.filter((s) => !ids.includes(world.stageToMapId[s.id])).map((s) => s.id)).toEqual([]);
});

const GAME = new URL('../../public/v2/games/pokemon/', import.meta.url);
/** The pixels of an RGBA picture, as `(x, y)` → `r,g,b,a`. */
function pixelsOf(src) {
  const file = readFileSync(new URL(`assets/${src}`, GAME));
  const [width, height] = [file.readUInt32BE(16), file.readUInt32BE(20)];
  expect([...file.subarray(24, 29)], src).toEqual([8, 6, 0, 0, 0]);
  const parts = [];
  for (let i = 8; i < file.length; i += 12 + file.readUInt32BE(i)) if (file.toString('latin1', i + 4, i + 8) === 'IDAT') parts.push(file.subarray(i + 8, i + 8 + file.readUInt32BE(i)));
  const raw = inflateSync(Buffer.concat(parts));
  const line = width * 4;
  const out = Buffer.alloc(line * height);
  for (let y = 0; y < height; y += 1) {
    const filter = raw[y * (line + 1)];
    for (let x = 0; x < line; x += 1) {
      const a = x > 3 ? out[y * line + x - 4] : 0;
      const b = y ? out[(y - 1) * line + x] : 0;
      const c = x > 3 && y ? out[(y - 1) * line + x - 4] : 0;
      const [pa, pb, pc] = [Math.abs(b - c), Math.abs(a - c), Math.abs(a + b - 2 * c)];
      const paeth = pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      out[y * line + x] = raw[y * (line + 1) + 1 + x] + [0, a, b, (a + b) >> 1, paeth][filter];
    }
  }
  return { width, height, at: (x, y) => out.subarray((y * width + x) * 4, (y * width + x) * 4 + 4).join() };
}

test('타운맵 그림: 보이는 곳 바로 바깥 1px은 안쪽과 같은 색이라, 폭이 딱 떨어지지 않아도 줄이 비치지 않는다', () => {
  let maps = 0;
  for (const { id } of gameData('regions')) {
    if (!existsSync(new URL(`data/${id}_map_info.json`, GAME))) continue;
    const info = gameData(`${id}_map_info`);
    for (const { image } of info.pages || [info]) {
      const [left, top, w, h] = image.view;
      const { width, height, at } = pixelsOf(image.src);
      expect([width, height], image.src).toEqual([image.width, image.height]);
      const into = (n, from, size) => Math.min(Math.max(n, from), from + size - 1);
      const wrong = [];
      for (let y = Math.max(0, top - 1); y <= Math.min(height - 1, top + h); y += 1) {
        for (let x = Math.max(0, left - 1); x <= Math.min(width - 1, left + w); x += 1) {
          if (at(x, y) !== at(into(x, left, w), into(y, top, h))) wrong.push([x, y]);
        }
      }
      expect(wrong, image.src).toEqual([]);
      maps += 1;
    }
  }
  expect(maps).toBeGreaterThanOrEqual(6);
});

async function mountMap(page, region, opts, width = 390) {
  await page.setViewportSize({ width, height: 844 });
  const failed = [];
  page.on('response', (r) => { if (r.status() >= 400) failed.push(r.url()); });
  page.on('pageerror', (e) => failed.push(e.message));
  await page.goto(`http://127.0.0.1:${process.env.PK_PORT || '4173'}${BASE}style.css`);
  await page.setContent('<!doctype html><div class="game-host" data-game="pokemon"><div class="pk-modal"></div></div>');
  await page.addStyleTag({ url: '/v2/style.css' });
  await page.addStyleTag({ url: `${BASE}style.css` });
  await page.addStyleTag({ content: PT_FAC_CSS }); // the windows of the game bring it along
  await page.evaluate(installMapSeat);
  await page.evaluate(async ([base, id, given]) => {
    const { loadTownMap, createTownMapView } = await import(`${base}ui/town_map.mjs`);
    const json = (name) => fetch(`${base}data/${name}.json`).then((r) => r.json());
    const own = { region: (await json('regions')).find((r) => r.id === id), world: await json(`${id}_world`) };
    await loadTownMap(own);
    window.__did = [];
    window.__seatMap((onWords) => createTownMapView({
      db: own, ...given, onWords, visited: new Set(given.visited), pageOpen: given.open ? (gate) => given.open.includes(gate) : null,
      onFly: (to) => window.__did.push(['fly', to]), onLead: (to, fly) => window.__did.push(['lead', to, Boolean(fly)]),
    }), document.querySelector('.pk-modal'));
  }, [BASE, region, opts]);
  return failed;
}
const tab = (page, id) => page.locator(`[data-pk-map-page="${id}"]`);

for (const width of [1200, 390, 320]) {
  test(`타운맵 네 쪽(${width}): 지금 있는 쪽이 먼저 열리고, 눌러서·←→로 넘기며, 다른 쪽 마을로도 난다`, async ({ page }) => {
    const failed = await mountMap(page, 'kanto', { visited: ['PALLET_TOWN', 'ONE_ISLAND', 'FOUR_ISLAND'], currentMapId: 'ONE_ISLAND', currentId: 'ONE_ISLAND', flyUnlocked: true }, width);
    await expect(page.locator('[data-pk-map-page]')).toHaveText(['본토', '1·2·3섬', '4·5섬', '6·7섬']);
    await expect(tab(page, 'sevii_123')).toHaveAttribute('aria-selected', 'true');
    await expect(page.locator('.pk-tmap-img')).toHaveAttribute('src', /sevii_123_fly_map\.png$/);
    await expect(page.locator('.pk-tmap-player')).toBeVisible();
    const boxes = await page.locator('[data-pk-map-page]').evaluateAll((list) => list.map((n) => n.getBoundingClientRect()).map((r) => [r.top, r.height, r.width]));
    expect(new Set(boxes.map(([top]) => Math.round(top))).size).toBe(1);
    expect(boxes.filter(([, height, wide]) => height < 40 || wide < 64), '손가락보다 작은 탭').toEqual([]);
    const frame = await page.locator('.pk-tmap-frame').boundingBox();

    await tab(page, 'kanto').click();
    await expect(page.locator('.pk-tmap-img')).toHaveAttribute('src', /kanto_fly_map\.png$/);
    await expect(page.locator('.pk-tmap-player')).toBeHidden();
    await expect(tab(page, 'sevii_123')).toHaveAttribute('aria-label', '1·2·3섬 · 지금 있는 곳');
    expect(await page.locator('.pk-tmap-frame').boundingBox()).toEqual(frame);
    await page.locator('[data-pk-map-zone="PALLET_TOWN"]').click();
    expect(await page.evaluate(() => window.__did)).toEqual([]); // the first press looks, the button (or a second press) flies
    await page.locator('[data-pk-map-zone="PALLET_TOWN"]').click();
    expect(await page.evaluate(() => window.__did)).toEqual([['fly', 'PALLET_TOWN']]);

    await tab(page, 'kanto').focus();
    await page.keyboard.press('ArrowLeft');
    await expect(tab(page, 'sevii_67')).toBeFocused();
    await expect(tab(page, 'sevii_67')).toHaveAttribute('aria-selected', 'true');
    await page.keyboard.press('Home');
    await page.keyboard.press('ArrowRight');
    await expect(tab(page, 'sevii_123')).toBeFocused();
    await expect(page.locator('.pk-tmap-player')).toBeVisible();
    if (process.env.PK_SHOTS_DIR) await page.screenshot({ path: `${process.env.PK_SHOTS_DIR}/kanto-map-${width}.png` });
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    expect(failed).toEqual([]);
  });
}

test('타운맵: 아직 못 가는 섬은 쪽이 없고, 소문을 누르면 그 쪽으로 넘어가며, 한 장짜리 지방에는 탭이 없다', async ({ page }) => {
  const failed = await mountMap(page, 'kanto', { visited: ['PALLET_TOWN'], currentMapId: 'PALLET_TOWN', flyUnlocked: true });
  await expect(page.locator('[data-pk-map-page]')).toHaveCount(0);
  await mountMap(page, 'kanto', { visited: ['PALLET_TOWN'], currentMapId: 'PALLET_TOWN', flyUnlocked: true, open: ['triPass'] });
  await expect(page.locator('[data-pk-map-page]')).toHaveText(['본토', '1·2·3섬']);
  await mountMap(page, 'kanto', {
    visited: ['PALLET_TOWN', 'ONE_ISLAND'], currentMapId: 'PALLET_TOWN', flyUnlocked: true,
    leads: [{ stageId: 'krt_moltres', mapId: 'MT_EMBER', titleKo: '등불산 정상', state: 'open', hintKo: '산꼭대기가 뜨겁다' }],
  });
  await expect(tab(page, 'sevii_123')).toHaveAttribute('aria-label', '1·2·3섬 · 소문이 있는 곳');
  await page.locator('[data-pk-lead="krt_moltres"]').click();
  await expect(tab(page, 'sevii_123')).toHaveAttribute('aria-selected', 'true');
  await expect(page.locator('.pk-map-name')).toHaveText('등불산');
  for (const region of othersOf('kanto')) {
    await mountMap(page, region, { visited: [], flyUnlocked: true });
    await expect(page.locator('.pk-tmap-frame')).toBeVisible();
    expect(await page.locator('[role="tablist"]').count(), region).toBe(0);
    expect(await page.locator('.pk-tmap').evaluate((n) => [...n.children].map((c) => c.classList[0])), region).toEqual(['pk-tmap-frame', 'pk-tmap-tags']);
  }
  expect(failed).toEqual([]);
});
