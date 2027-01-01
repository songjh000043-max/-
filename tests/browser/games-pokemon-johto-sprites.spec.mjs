/** 성도 그림: 새 PNG 287장, `sprite_metrics.json`의 새 줄, 타운맵 자료 63곳, `ui/assets.mjs`가 만드는 주소. 마지막에 도감·도구 자료와 맞춰 본다. */
import { test, expect } from '@playwright/test';
import { readFileSync, readdirSync } from 'node:fs';
import { installMapSeat } from './games-kit.mjs';

const ROOT = new URL('../../public/v2/games/pokemon/', import.meta.url);
const BASE = `http://127.0.0.1:${process.env.PK_PORT || '4173'}/v2/games/pokemon/`;
const json = (name) => JSON.parse(readFileSync(new URL(`data/${name}.json`, ROOT)));
const words = (text) => text.trim().split(/\s+/);

const SPECIES = words('1 2 3 4 5 6 7 8 9 150 151 152 153 154 155 156 157 158 159 160 243 244 245 249 250 251');
/** Were only trainers' species before; their plain pictures are older, the shiny ones came with this region. */
const RAISED = words('328 329 330');
const FRONTS = [...SPECIES, '3_female', '154_female'];
const TRAINERS = words(`player_male_front player_female_front player_male_back player_female_back lance_back rival_silver silver_disguise_passerby
  leader_falkner leader_bugsy leader_whitney leader_morty leader_chuck leader_jasmine leader_pryce leader_clair
  elite_four_will elite_four_koga elite_four_bruno elite_four_karen champion_lance lance red professor_elm kurt kimono_girl eusine
  executive_proton executive_petrel executive_ariana executive_archer rocket_boss_giovanni rocket_grunt_male rocket_grunt_female
  youngster lass bug_catcher twins black_belt ace_trainer_male ace_trainer_female juggler gentleman beauty swimmer_male swimmer_female
  skier school_kid_male burglar firebreather biker poke_maniac bird_keeper teacher super_nerd sage waiter medium elder scientist boarder double_team`);
const APRICORNS = words('red blue yellow green pink white black');
const BALLS = words('level lure moon friend love fast heavy sport');
const ITEMS = [...APRICORNS.map((c) => `${c}-apricorn`), ...BALLS.map((b) => `${b}-ball`), ...words(`safari-ball gs-ball silver-wing rainbow-wing clear-bell tidal-bell
  squirt-bottle secret-potion red-scale rage-candy-bar mystery-egg apricorn-box unown-report card-key basement-key slowpoke-tail berry-juice
  data-card-01 sacred-ash`)];
const LEAGUE = words('will koga bruno karen lance');
const BADGES = [[80, 74], [74, 75], [83, 77], [81, 71], [78, 66], [78, 78], [91, 91], [82, 82]];

/** Every new picture with its size. */
const PICTURES = new Map([
  ...FRONTS.flatMap((k) => ['front', 'back'].flatMap((side) => [k, `${k}_shiny`].map((f) => [`pokemon/${side}/${f}.png`, [80, 80]]))),
  ...RAISED.flatMap((k) => ['front', 'back'].map((side) => [`pokemon/${side}/${k}_shiny.png`, [80, 80]])),
  ...SPECIES.map((k) => [`pokemon/box/${k}.png`, [32, 32]]),
  ...TRAINERS.map((k) => [`trainers/johto/${k}.png`, [80, 80]]),
  ...BADGES.map((size, i) => [`ui/johto/badge_${i + 1}.png`, size]),
  ...words('head_male head_female roam_raikou roam_entei').map((k) => [`ui/johto/${k}.png`, [16, 16]]),
  ...words('ride_male ride_female').map((k) => [`ui/johto/${k}.png`, [32, 32]]),
  ['maps/johto_fly_map.png', [240, 160]],
  ...ITEMS.map((k) => [`items/${k}.png`, [32, 32]]),
  ...BALLS.map((k) => [`ui/ball_throws/${k}_ball.png`, [32, 185]]),
  ...words('will koga bruno lance').map((k) => [`bg/${k}_day.png`, [256, 160]]),
  ...LEAGUE.flatMap((k) => [[`grounds/league_${k}_player_all.png`, [256, 32]], [`grounds/league_${k}_enemy_all.png`, [128, 64]]]),
  ...words('kabuto omanyte aerodactyl ho_oh').map((k) => [`ui/johto/alph_${k}.png`, [32, 512]]),
  ['ui/johto/alph_frame.png', [256, 112]],
  ['ui/johto/alph_buttons.png', [32, 176]],
  ...APRICORNS.map((k) => [`ui/johto/apricorn_tree_${k}.png`, [32, 96]]),
]);
const info = json('johto_map_info');
const metrics = json('sprite_metrics');

test('새 그림 287장: 모두 있고, 끝까지 온전한 PNG이며 정한 크기다', () => {
  expect(PICTURES.size).toBe(289);
  const wrong = [];
  for (const [rel, [w, h]] of PICTURES) {
    let raw;
    try { raw = readFileSync(new URL(`assets/${rel}`, ROOT)); } catch { wrong.push(`${rel} 없음`); continue; }
    if (raw.toString('latin1', 0, 8) !== '\x89PNG\r\n\x1a\n' || raw.toString('latin1', raw.length - 8, raw.length - 4) !== 'IEND') wrong.push(`${rel} 깨짐`);
    else if (raw.readUInt32BE(16) !== w || raw.readUInt32BE(20) !== h) wrong.push(`${rel} ${raw.readUInt32BE(16)}×${raw.readUInt32BE(20)}`);
  }
  expect(wrong).toEqual([]);
  // Nothing in the folders of the region that this list does not know.
  for (const dir of ['trainers/johto', 'ui/johto']) {
    const there = readdirSync(new URL(`assets/${dir}/`, ROOT)).filter((f) => !f.startsWith('.')).map((f) => `${dir}/${f}`);
    expect(there.filter((rel) => !PICTURES.has(rel))).toEqual([]);
  }
});

test('발 위치와 그림자: 새 종 26개와 암컷 2장, 사람 61명, 사천왕 발판 5장이 모두 적혀 있다', () => {
  for (const k of FRONTS) {
    const file = `pokemon/front/${k}.png`;
    expect(metrics.bottomTrim[file], file).toBeGreaterThanOrEqual(0);
    expect(metrics.bottomTrim[file], file).toBeLessThan(0.5);
    const pose = metrics.pose[file];
    expect(Object.keys(pose || {}), file).toEqual(['addlY', 'floatLift', 'shadow', 'shadowX']);
    expect(pose.floatLift, file).toBeCloseTo(pose.addlY / 80, 4);
    expect(['small', 'medium', 'large'], file).toContain(pose.shadow);
  }
  // They hover: from the original, not to be flattened to 0.
  expect(['249', '250', '251', '151'].map((k) => metrics.pose[`pokemon/front/${k}.png`].addlY)).toEqual([8, 8, 26, 22]);
  expect(TRAINERS.filter((k) => !(metrics.bottomTrim[`trainers/johto/${k}.png`] >= 0))).toEqual([]);
  for (const k of LEAGUE) {
    expect(metrics._meta.enemyBase[`grounds/league_${k}_enemy_all.png`], k)
      .toEqual({ w: 128, h: 64, centerYRatio: 0.5234, opaqueTopRatio: 0.2812, opaqueBottomRatio: 0.7656 });
  }
  // The rows that were there before.
  expect(metrics.pose['pokemon/front/330.png']).toEqual({ addlY: 12, floatLift: 0.15, shadow: 'small', shadowX: -0.1375 });
  expect(metrics.bottomTrim['pokemon/front/330.png']).toBe(0.075);
});

test('타운맵 자료: 신오와 같은 꼴, 63곳(공중날기 15 + 나머지 48), 모든 칸이 그림 안의 8px 눈금에 있다', () => {
  const older = json('sinnoh_map_info');
  expect(Object.keys(info).filter((k) => k !== 'seaColor')).toEqual(Object.keys(older).filter((k) => k !== 'seaColor')); // the sea beside the picture
  expect(info.region).toBe('johto');
  expect(info.image).toEqual({ src: 'maps/johto_fly_map.png', width: 240, height: 160, view: [0, 0, 240, 160] });
  const keysOf = (list) => [...new Set(list.flatMap((e) => Object.keys(e)))].sort();
  expect(keysOf(older.places)).toEqual(expect.arrayContaining(keysOf(info.places)));
  expect(keysOf(older.terrain)).toEqual(expect.arrayContaining(keysOf(info.terrain)));

  const all = [...info.places, ...info.terrain];
  const ids = all.map((e) => e.id);
  expect(new Set(ids).size).toBe(63);
  expect(ids).toHaveLength(63);
  expect(info.places.map((e) => e.id).sort()).toEqual(words(`AZALEA_TOWN BATTLE_FRONTIER BLACKTHORN_CITY CHERRYGROVE_CITY CIANWOOD_CITY ECRUTEAK_CITY
    GOLDENROD_CITY INDIGO_PLATEAU LAKE_OF_RAGE MAHOGANY_TOWN MT_SILVER NEW_BARK_TOWN OLIVINE_CITY SAFARI_ZONE_GATE VIOLET_CITY`));
  // Roads 26 to 48 of this side, none of the other region.
  expect(ids.filter((id) => id.startsWith('ROUTE_')).sort()).toEqual(Array.from({ length: 23 }, (_, i) => `ROUTE_${i + 26}`));

  for (const e of all) {
    for (const [x, y, w, h] of [e.rect, ...(e.rects || [])]) {
      // Two green markers are round and smaller than their cell.
      const grid = ['BATTLE_FRONTIER', 'SAFARI_ZONE_GATE'].includes(e.id) ? 2 : 8;
      expect([x, y, w, h].every((n) => Number.isInteger(n) && n % grid === 0), e.id).toBe(true);
      expect(x >= 0 && y >= 0 && w > 0 && h > 0 && x + w <= 240 && y + h <= 160, `${e.id} ${[x, y, w, h]}`).toBe(true);
    }
    expect(e.nameKo && e.summaryKo, e.id).toBeTruthy();
    expect(e.summaryKo.length, e.id).toBeLessThanOrEqual(56);
  }
  expect(info.places.every((e) => e.flyable && e.flyId === e.id && ['red', 'blue', 'green'].includes(e.color) && e.buildings.length)).toBe(true);
  expect(info.terrain.every((e) => !e.flyable && ['route', 'lake', 'mountain', 'forest', 'facility', 'cave', 'island', 'marsh'].includes(e.kind))).toBe(true);
  // Spot checks against the original table.
  const at = (id) => all.find((e) => e.id === id);
  expect(at('GOLDENROD_CITY').rect).toEqual([72, 96, 24, 16]);
  expect(at('AZALEA_TOWN').rect).toEqual([96, 128, 16, 8]); // the well stands on its right half
  expect(at('ROUTE_26').rect).toEqual([224, 88, 8, 32]);
  expect(at('DARK_CAVE').rects).toEqual([[136, 80, 8, 8], [152, 96, 8, 8], [160, 64, 8, 8]]);
});

test('화면: 그림 주소가 모두 맞고, 287장이 오류 없이 풀린다', async ({ page }) => {
  const failed = [];
  page.on('response', (r) => { if (r.status() >= 400) failed.push(r.url()); });
  page.on('pageerror', (e) => failed.push(e.message));
  await page.goto(`${BASE}data/regions.json`);
  const got = await page.evaluate(async ({ base, pictures, species, fronts, balls, items, trainers }) => {
    const A = await import(`${base}ui/assets.mjs`);
    await A.loadSpriteMetrics();
    const rel = (url) => url.split('/assets/')[1];
    const mon = (key) => ({ key, sprites: Object.fromEntries(['front', 'back', 'box'].map((side) => [side, `pokemon/${side}/${key}.png`])) });
    const looks = { pokedex: { looks: { 3: { female: 'fb' }, 154: { female: 'fb' } } } };
    const urls = new Set();
    const use = (url) => { urls.add(url); return rel(url); };
    const out = {
      plain: species.map((k) => ['front', 'back', 'box'].map((side) => use(A.getPokemonSprite(mon(k), side)))),
      shiny: species.map((k) => ['front', 'back'].map((side) => use(A.getPokemonSprite(mon(k), side, true)))),
      female: ['3', '154'].map((k) => ['front', 'back'].flatMap((side) => [false, true].map((s) => use(A.getPokemonSprite(A.withLook(looks, mon(k), 'female'), side, s))))),
      noShiny: fronts.filter((k) => !A.hasShinySprite({ key: k })),
      balls: balls.map((b) => use(A.getBallIcon(`${b}-ball`))),
      oldBalls: ['quick-ball', 'no-such-ball'].map((b) => rel(A.getBallIcon(b))),
      items: items.map((k) => use(A.getItemIcon(k))),
      badges: Array.from({ length: 8 }, (_, i) => use(A.getBadgeIcon({ index: i + 1, icon: `ui/johto/badge_${i + 1}.png` }))),
      numberOnly: rel(A.getBadgeIcon(3)),
      trainers: trainers.map((k) => use(A.getTrainerSprite(`trainers/johto/${k}.png`))),
      oldTrainer: rel(A.getTrainerSprite('oak')),
      pose: [A.getSpritePose('pokemon/front/251_shiny.png'), A.getSpritePose(A.getTrainerSprite('trainers/johto/boarder.png'))],
      pad: A.getEnemyBaseMeta('grounds/league_will_enemy_all.png').centerYRatio,
    };
    const broken = [];
    await Promise.all(pictures.map(async ([path, [w, h]]) => {
      const img = new Image();
      img.src = A.assetUrl(path);
      try {
        await img.decode();
        if (img.naturalWidth !== w || img.naturalHeight !== h) broken.push(`${path} ${img.naturalWidth}×${img.naturalHeight}`);
        const ctx = Object.assign(document.createElement('canvas'), { width: w, height: h }).getContext('2d');
        ctx.drawImage(img, 0, 0);
        const { data } = ctx.getImageData(0, 0, w, h);
        let seen = 0;
        for (let i = 3; i < data.length; i += 4) if (data[i]) seen += 1;
        // Backgrounds and the map fill their frame; everything else stands on a see-through ground.
        const full = /^(bg|maps)\//.test(path);
        if (!seen || (full && seen !== w * h) || (/^(pokemon|trainers|items|ui\/johto\/(badge|head|roam|apricorn))/.test(path) && seen === w * h)) broken.push(`${path} 투명도 ${seen}/${w * h}`);
      } catch { broken.push(`${path} 안 열림`); }
    }));
    return { ...out, broken, unknown: [...urls].map(rel).filter((p) => !pictures.some(([path]) => path === p)) };
  }, { base: BASE, pictures: [...PICTURES], species: SPECIES, fronts: FRONTS, balls: BALLS, items: ITEMS, trainers: TRAINERS });

  expect(got.broken).toEqual([]);
  expect(got.unknown).toEqual([]);
  expect(got.plain).toEqual(SPECIES.map((k) => ['front', 'back', 'box'].map((side) => `pokemon/${side}/${k}.png`)));
  expect(got.shiny).toEqual(SPECIES.map((k) => ['front', 'back'].map((side) => `pokemon/${side}/${k}_shiny.png`)));
  expect(got.female).toEqual(['3', '154'].map((k) => ['front', 'back'].flatMap((side) => ['', '_shiny'].map((s) => `pokemon/${side}/${k}_female${s}.png`))));
  expect(got.noShiny).toEqual([]);
  expect(got.balls).toEqual(BALLS.map((b) => `ui/ball_throws/${b}_ball.png`));
  expect(got.oldBalls).toEqual(['ui/ball_throws/quick_ball.png', 'ui/ball_throws/poke_ball.png']);
  expect(got.badges[7]).toBe('ui/johto/badge_8.png');
  expect(got.numberOnly).toBe('ui/badge_3.png');
  expect(got.oldTrainer).toBe('trainers/oak.png');
  expect(got.pose[0]).toEqual({ bottomTrim: 0.25, addlY: 26, floatLift: 0.325, shadow: 'small', shadowX: 0 });
  expect(got.pose[1]).toMatchObject({ bottomTrim: 0.0375, shadow: 'none' });
  expect(got.pad).toBe(0.5234);
  expect(failed).toEqual([]);
});

test('자료와 그림: 새 종 26·승격 3의 앞·뒤·이로치·상자, 새 도구 33개의 아이콘이 모두 있고 화면에서 열린다', async ({ page }) => {
  expect(json('regions').find((r) => r.id === 'johto').playable).toBe(true);
  const { species } = json('pokedex');
  const items = json('items');
  const mons = [...SPECIES, ...RAISED];
  const tools = Object.keys(items).filter((k) => items[k].regionKo === '성도지방' || k === 'safari-ball'); // The Safari Ball belongs to no one region.
  expect([mons.length, tools.length]).toEqual([29, 33]);
  expect(mons.filter((k) => !species[k])).toEqual([]);
  expect(tools.filter((k) => !ITEMS.includes(k))).toEqual([]);
  const failed = [];
  page.on('response', (r) => { if (r.status() >= 400) failed.push(r.url()); });
  page.on('pageerror', (e) => failed.push(e.message));
  await page.goto(`${BASE}data/regions.json`);
  // The game's own records through the game's own addresses: a key missing from SHINY_SPRITE_KEYS would give the plain picture.
  const got = await page.evaluate(async ({ base, records, icons }) => {
    const A = await import(`${base}ui/assets.mjs`);
    const size = async (url) => {
      const img = new Image();
      img.src = url;
      try { await img.decode(); } catch { return `${url} 안 열림`; }
      return [url.split('/assets/')[1], img.naturalWidth, img.naturalHeight].join(' ');
    };
    return {
      noShiny: records.filter((sp) => !A.hasShinySprite(sp)).map((sp) => sp.key),
      mons: await Promise.all(records.flatMap((sp) => [['front'], ['back'], ['front', true], ['back', true], ['box']].map((how) => size(A.getPokemonSprite(sp, ...how))))),
      items: await Promise.all(icons.map((item) => size(A.getItemIcon(item)))),
    };
  }, { base: BASE, records: mons.map((k) => species[k]), icons: tools.map((k) => items[k]) });
  expect(got.noShiny).toEqual([]);
  expect(got.mons).toEqual(mons.flatMap((k) => [`front/${k}.png 80 80`, `back/${k}.png 80 80`, `front/${k}_shiny.png 80 80`, `back/${k}_shiny.png 80 80`, `box/${k}.png 32 32`].map((x) => `pokemon/${x}`)));
  expect(got.items).toEqual(tools.map((k) => `items/${k}.png 32 32`));
  expect(failed).toEqual([]);
});

for (const width of [1200, 390]) {
  test(`타운맵 화면(${width}): 공용 지도가 성도 그림을 3:2로 펼치고 63곳을 제자리에 놓는다`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    const failed = [];
    page.on('response', (r) => { if (r.status() >= 400) failed.push(r.url()); });
    page.on('pageerror', (e) => failed.push(e.message));
    await page.goto(`${BASE}style.css`);
    await page.setContent('<!doctype html><div class="game-host" data-game="pokemon"></div>');
    await page.addStyleTag({ url: '/v2/style.css' });
    await page.addStyleTag({ url: `${BASE}style.css` });
    await page.evaluate(installMapSeat);
    await page.evaluate(async (base) => {
      const { loadTownMap, createTownMapView } = await import(`${base}ui/town_map.mjs`);
      const db = { region: { id: 'johto', nameKo: '성도지방', totalBadges: 8 }, world: { config: { text: { flyLockKo: '진청시티', rumourTitleKo: '성도의 소문' }, fallbackFlyKey: '18' } } };
      await loadTownMap(db);
      window.__seatMap((onWords) => createTownMapView({
        db, onWords, visited: new Set(['NEW_BARK_TOWN', 'VIOLET_CITY']), currentId: '', currentMapId: 'ROUTE_31', flyUnlocked: true, onFly() {},
      }), document.querySelector('.game-host'));
    }, BASE);
    const map = page.locator('.pk-tmap-img');
    await expect(map).toHaveAttribute('src', /maps\/johto_fly_map\.png$/);
    await expect(map).toHaveAttribute('alt', '성도지방 타운맵');
    await expect.poll(() => map.evaluate((img) => img.naturalWidth)).toBe(240);
    await expect(page.locator('[data-pk-map-zone]')).toHaveCount(63);
    await expect(page.locator('[data-pk-map-player="ROUTE_31"]')).toBeVisible();
    await expect(page.locator('.pk-map-name')).toHaveText('31번도로');
    const { ratio, off, wide } = await page.evaluate(() => {
      const frame = document.querySelector('.pk-tmap-frame').getBoundingClientRect();
      const outside = [...document.querySelectorAll('.pk-tmap-piece')].filter((n) => {
        const r = n.getBoundingClientRect();
        return !r.width || r.left < frame.left - 1 || r.top < frame.top - 1 || r.right > frame.right + 1 || r.bottom > frame.bottom + 1;
      });
      const canvas = document.querySelector('.pk-tmap-canvas').getBoundingClientRect();
      return { ratio: canvas.width / canvas.height, off: outside.map((n) => n.parentElement.dataset.pkMapZone), wide: document.documentElement.scrollWidth - innerWidth };
    });
    expect(ratio).toBeCloseTo(1.5, 1);
    expect(off).toEqual([]);
    expect(wide).toBeLessThanOrEqual(0);
    if (process.env.PK_SHOTS_DIR) await page.screenshot({ path: `${process.env.PK_SHOTS_DIR}/johto-map-${width}.png` });
    // The small mouth of the cave lies on top of the road it opens from.
    await page.locator('[data-pk-map-zone="DARK_CAVE"] .pk-tmap-piece').first().hover();
    await expect(page.locator('.pk-map-name')).toHaveText('어둠의 동굴');
    await page.locator('[data-pk-map-zone="VIOLET_CITY"] .pk-tmap-piece').hover();
    await expect(page.getByRole('button', { name: '공중날기' })).toBeEnabled();
    expect(failed).toEqual([]);
  });
}
