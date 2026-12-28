/** 관동 그림: 새 PNG 88장, `sprite_metrics.json`의 사람 26줄, 타운맵 자료 네 쪽 99곳, `ui/assets.mjs`가 만드는 주소. 마지막에 도구·배지 자료와 맞춰 본다. */
import { test, expect } from '@playwright/test';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { inflateSync } from 'node:zlib';

const ROOT = new URL('../../public/v2/games/pokemon/', import.meta.url);
const BASE = `http://127.0.0.1:${process.env.PK_PORT || '4173'}/v2/games/pokemon/`;
const json = (name) => JSON.parse(readFileSync(new URL(`data/${name}.json`, ROOT)));
const words = (text) => text.trim().split(/\s+/);

/** People in battle (80×80) with the see-through share under their feet. */
const FEET = {
  leader_brock: 0.0125, leader_misty: 0, leader_lt_surge: 0, leader_erika: 0, leader_sabrina: 0.0125, leader_blaine: 0,
  blue_ds: 0.0125, bill: 0.0125, daisy: 0.0125, mr_fuji: 0.1125, elite_four_lorelei: 0.0125, elite_four_agatha: 0.0125,
  channeler: 0.0125, cue_ball: 0, engineer: 0.0125, tamer: 0.0125, rocker: 0.0125, gamer: 0.0125, crush_girl: 0, crush_kin: 0.0125,
  sis_and_bro: 0, painter: 0.0125, player_male_front: 0.0125, player_male_back: 0, player_female_front: 0.0125, player_female_back: 0,
};
const TRAINERS = Object.keys(FEET);
/** The rival wears one picture, `blue_ds`; these three of another style must not come in. */
const LEFT_OUT = words('rival_early rival_late champion_rival');
const BADGES = [85, 83, 84, 84, 84, 85, 84, 75];
const SMALL_ITEMS = words('oaks-parcel silph-scope lift-key tea gold-teeth tri-pass rainbow-pass ruby sapphire bike-voucher meteorite');
const WIDE_ITEMS = words('ss-ticket poke-flute secret-key yellow-flute');
/** Pictures only: the shared bag has pockets for the first two, the third belongs to a link game that is not made. */
const UNUSED_ITEMS = words('tm-case berry-pouch powder-jar');
const SCENES = words(`altering_cave berry_forest cerulean_cave digletts_cave dotted_hole icefall_cave lost_cave monean_chamber mt_ember mt_moon
  pokemon_mansion pokemon_tower power_plant rock_tunnel rocket_hideout rocket_warehouse safari_zone seafoam_islands silph_co victory_road viridian_forest`);
const PAGES = words('kanto sevii_123 sevii_45 sevii_67');

/** Every new picture with its size. */
const PICTURES = new Map([
  ...TRAINERS.map((k) => [`trainers/kanto/${k}.png`, [80, 80]]),
  ...words('celio captain mr_fuji bill').map((k) => [`trainers/kanto/ow_${k}.png`, [16, 32]]),
  ...BADGES.map((size, i) => [`ui/kanto/badge_${i + 1}.png`, [size, size]]),
  ...words('card_male card_female').map((k) => [`ui/kanto/${k}.png`, [40, 55]]),
  ...words('head_male head_female fly_icon').map((k) => [`ui/kanto/${k}.png`, [16, 16]]),
  ...words('ride_male ride_female').map((k) => [`ui/kanto/${k}.png`, [32, 32]]),
  ...words('dungeon_icon dungeon_icon_unvisited').map((k) => [`ui/kanto/${k}.png`, [8, 8]]),
  ...PAGES.map((k) => [`maps/${k}_fly_map.png`, [240, 160]]),
  ...[...SMALL_ITEMS, ...UNUSED_ITEMS].map((k) => [`items/${k}.png`, [24, 24]]),
  ...WIDE_ITEMS.map((k) => [`items/${k}.png`, [30, 30]]),
  ...SCENES.map((k) => [`bg/kanto/place_${k}.png`, [240, 112]]),
]);
const info = json('kanto_map_info');
const metrics = json('sprite_metrics');

/** What is wrong with a PNG (its size, its pixel data, its end), or ''. */
function faultOf(raw, [w, h]) {
  if (raw.toString('latin1', 0, 8) !== '\x89PNG\r\n\x1a\n') return '머리 깨짐';
  const data = [];
  let head = null;
  let last = '';
  for (let at = 8; at < raw.length;) {
    const size = raw.readUInt32BE(at);
    last = raw.toString('latin1', at + 4, at + 8);
    const body = raw.subarray(at + 8, at + 8 + size);
    if (last === 'IHDR') head = body;
    if (last === 'IDAT') data.push(body);
    at += 12 + size;
  }
  if (!head || last !== 'IEND') return '끝이 없음';
  if (head.readUInt32BE(0) !== w || head.readUInt32BE(4) !== h) return `${head.readUInt32BE(0)}×${head.readUInt32BE(4)}`;
  const line = Math.ceil((w * head[8] * { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }[head[9]]) / 8) + 1;
  try {
    return head[12] || inflateSync(Buffer.concat(data)).length === line * h ? '' : '픽셀 모자람';
  } catch { return '픽셀 깨짐'; }
}

test('새 그림 88장: 모두 있고, 끝까지 온전한 PNG이며 정한 크기다', () => {
  expect(PICTURES.size).toBe(90);
  const wrong = [];
  for (const [rel, size] of PICTURES) {
    const file = new URL(`assets/${rel}`, ROOT);
    const fault = existsSync(file) ? faultOf(readFileSync(file), size) : '없음';
    if (fault) wrong.push(`${rel} ${fault}`);
  }
  expect(wrong).toEqual([]);
  // Nothing in the folders of the region that this list does not know: the three pictures left out are not there either.
  for (const dir of ['trainers/kanto', 'ui/kanto', 'bg/kanto']) {
    const there = readdirSync(new URL(`assets/${dir}/`, ROOT)).filter((f) => !f.startsWith('.')).map((f) => `${dir}/${f}`);
    expect(there.filter((rel) => !PICTURES.has(rel))).toEqual([]);
  }
  expect(PICTURES.has('trainers/kanto/blue_ds.png')).toBe(true);
  expect(LEFT_OUT.filter((k) => PICTURES.has(`trainers/kanto/${k}.png`) || existsSync(new URL(`assets/trainers/kanto/${k}.png`, ROOT)))).toEqual([]);
});

test('발 위치: 사람 26명이 모두 적혀 있고, 먼저 있던 줄은 그대로다', () => {
  const mine = Object.entries(metrics.bottomTrim).filter(([k]) => k.startsWith('trainers/kanto/'));
  expect(mine).toHaveLength(26);
  expect(Object.fromEntries(mine)).toEqual(Object.fromEntries(TRAINERS.map((k) => [`trainers/kanto/${k}.png`, FEET[k]])));
  // The rows that were there before.
  expect(Object.keys(metrics.bottomTrim).length - mine.length).toBeGreaterThanOrEqual(748);
  expect(Object.keys(metrics.pose).length).toBeGreaterThanOrEqual(622);
  expect(metrics.bottomTrim['pokemon/front/330.png']).toBe(0.075);
  expect(metrics.bottomTrim['trainers/johto/boarder.png']).toBe(0.0375);
  expect(metrics.pose['pokemon/front/251.png']).toEqual({ addlY: 26, floatLift: 0.325, shadow: 'small', shadowX: 0 });
  expect(metrics._meta.enemyBase['grounds/league_will_enemy_all.png'].centerYRatio).toBe(0.5234);
});

test('타운맵 자료: 네 쪽 99곳(공중날기 20 + 나머지 79), 모든 칸이 자기 쪽의 보기 영역 안 8px 눈금에 있다', () => {
  expect(info.region).toBe('kanto');
  expect(info.pages.map((p) => [p.id, p.nameKo, p.labelKo, p.gate, p.places.length, p.terrain.length])).toEqual([
    ['kanto', '관동 본토', '본토', null, 13, 42],
    ['sevii_123', '1~3섬', '1·2·3섬', 'triPass', 3, 9],
    ['sevii_45', '4~5섬', '4·5섬', 'rainbowPass', 2, 7],
    ['sevii_67', '6~7섬', '6·7섬', 'rainbowPass', 2, 21],
  ]);
  const older = json('sinnoh_map_info');
  const keysOf = (list) => [...new Set(list.flatMap((e) => Object.keys(e)))].sort();
  const all = info.pages.flatMap((p) => [...p.places, ...p.terrain]);
  const places = info.pages.flatMap((p) => p.places);
  const terrain = info.pages.flatMap((p) => p.terrain);
  expect([all.length, new Set(all.map((e) => e.id)).size]).toEqual([99, 99]); // one id, one page
  expect(keysOf(older.places)).toEqual(expect.arrayContaining(keysOf(places)));
  expect(keysOf(older.terrain)).toEqual(expect.arrayContaining(keysOf(terrain)));
  expect(places.map((e) => e.id).sort()).toEqual(words(`CELADON_CITY CERULEAN_CITY CINNABAR_ISLAND FIVE_ISLAND FOUR_ISLAND FUCHSIA_CITY INDIGO_PLATEAU
    LAVENDER_TOWN ONE_ISLAND PALLET_TOWN PEWTER_CITY ROUTE_10_POKECENTER ROUTE_4_POKECENTER SAFFRON_CITY SEVEN_ISLAND SIX_ISLAND THREE_ISLAND
    TWO_ISLAND VERMILION_CITY VIRIDIAN_CITY`));
  expect(all.map((e) => e.id).filter((id) => /^ROUTE_\d+$/.test(id)).sort()).toEqual(Array.from({ length: 25 }, (_, i) => `ROUTE_${i + 1}`).sort());
  expect(all.filter((e) => /NAVEL_ROCK|BIRTH_ISLAND|SEVII_ISLE/.test(e.id))).toEqual([]);

  for (const page of info.pages) {
    expect(page.image).toEqual({ src: `maps/${page.id}_fly_map.png`, width: 240, height: 160, view: [24, 16, 192, 144] });
    const [x0, y0, vw, vh] = page.image.view;
    for (const e of [...page.places, ...page.terrain]) {
      if (e.rects) expect(e.rects[0], e.id).toEqual(e.rect);
      for (const [x, y, w, h] of [e.rect, ...(e.rects || [])]) {
        expect([x, y, w, h].every((n) => Number.isInteger(n) && n % 8 === 0), e.id).toBe(true);
        expect(w > 0 && h > 0 && x >= x0 && y >= y0 && x + w <= x0 + vw && y + h <= y0 + vh, `${e.id} ${[x, y, w, h]}`).toBe(true);
      }
      expect(e.nameKo && e.summaryKo, e.id).toBeTruthy();
      expect(e.summaryKo.length, e.id).toBeLessThanOrEqual(56);
    }
  }
  expect(places.every((e) => e.flyable && e.flyId === e.id && ['red', 'blue', 'green'].includes(e.color) && e.buildings.length)).toBe(true);
  expect(terrain.every((e) => !e.flyable && ['route', 'lake', 'mountain', 'forest', 'facility', 'cave', 'island', 'marsh'].includes(e.kind))).toBe(true);
  // Spot checks against the original table.
  const at = (id) => all.find((e) => e.id === id);
  expect(at('PALLET_TOWN').rect).toEqual([64, 120, 8, 8]);
  expect(at('ROUTE_20')).toMatchObject({ nameKo: '20번수로', rect: [72, 144, 56, 8] });
  expect(at('DIGLETTS_CAVE').rects).toEqual([[64, 72, 8, 8], [152, 104, 8, 8]]);
  expect(at('RUIN_VALLEY').rect).toEqual([160, 88, 16, 16]);
  // Inside places without a cell of their own stand on the one they are entered from.
  for (const [inside, outside] of [['S_S_ANNE', 'VERMILION_CITY'], ['ROCKET_HIDEOUT', 'CELADON_CITY'], ['SILPH_CO', 'SAFFRON_CITY'],
    ['POKEMON_LEAGUE', 'INDIGO_PLATEAU'], ['MONEAN_CHAMBER', 'TANOBY_CHAMBERS'], ['VIAPOIS_CHAMBER', 'TANOBY_CHAMBERS']]) {
    expect(at(inside).rect, inside).toEqual(at(outside).rect);
  }
});

test('화면: 사람·배지·도구의 그림 주소가 맞고, 88장이 오류 없이 풀린다', async ({ page }) => {
  const failed = [];
  page.on('response', (r) => { if (r.status() >= 400) failed.push(r.url()); });
  page.on('pageerror', (e) => failed.push(e.message));
  await page.goto(`${BASE}data/regions.json`);
  const icons = [...SMALL_ITEMS, ...WIDE_ITEMS];
  const got = await page.evaluate(async ({ base, pictures, trainers, icons: slugs }) => {
    const A = await import(`${base}ui/assets.mjs`);
    await A.loadSpriteMetrics();
    const rel = (url) => url.split('/assets/')[1];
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
        // Scenes and maps fill their frame; everything else stands on a see-through ground.
        const full = /^(bg|maps)\//.test(path);
        if (!seen || full !== (seen === w * h)) broken.push(`${path} 투명도 ${seen}/${w * h}`);
      } catch { broken.push(`${path} 안 열림`); }
    }));
    return {
      broken,
      trainers: trainers.map((k) => rel(A.getTrainerSprite(`trainers/kanto/${k}.png`))),
      feet: trainers.map((k) => A.getSpriteBottomTrim(A.getTrainerSprite(`trainers/kanto/${k}.png`))),
      badges: Array.from({ length: 8 }, (_, i) => rel(A.getBadgeIcon({ index: i + 1, icon: `ui/kanto/badge_${i + 1}.png` }))),
      items: slugs.map((k) => rel(A.getItemIcon(k))),
      // Of the other regions, as before.
      older: [A.getTrainerSprite('oak'), A.getTrainerSprite('trainers/johto/red.png'), A.getBadgeIcon(3)].map(rel),
    };
  }, { base: BASE, pictures: [...PICTURES], trainers: TRAINERS, icons });
  expect(got.broken).toEqual([]);
  expect(got.trainers).toEqual(TRAINERS.map((k) => `trainers/kanto/${k}.png`));
  expect(got.trainers).toContain('trainers/kanto/leader_brock.png');
  expect(got.feet).toEqual(TRAINERS.map((k) => FEET[k]));
  expect(got.badges).toEqual(BADGES.map((_, i) => `ui/kanto/badge_${i + 1}.png`));
  expect(got.items).toEqual(icons.map((k) => `items/${k}.png`));
  expect(got.older).toEqual(['trainers/oak.png', 'trainers/johto/red.png', 'ui/badge_3.png']);
  expect(failed).toEqual([]);
});

test('자료와 그림: 관동의 새 도구 15개와 배지 8개가 이 그림을 부르고, 공중날기 자리가 지도와 같다', () => {
  // The list had a bare `준비중` entry long before; the real one knows where the story starts.
  const kanto = json('regions').find((r) => r.id === 'kanto');
  test.skip(!kanto?.startStageId, '관동 자료(regions.json의 startStageId)가 아직 없다');
  const items = json('items');
  const tools = [...SMALL_ITEMS, ...WIDE_ITEMS];
  expect(tools).toHaveLength(15);
  expect(tools.map((k) => [k, items[k]?.icon])).toEqual(tools.map((k) => [k, `items/${k}.png`]));
  expect(UNUSED_ITEMS.filter((k) => items[k])).toEqual([]);
  // Every tool of the region has a picture of this list.
  expect(Object.keys(items).filter((k) => items[k].regionKo === '관동지방' && !PICTURES.has(items[k].icon))).toEqual([]);
  expect(json('kanto_rules').badges.map((b) => b.icon)).toEqual(BADGES.map((_, i) => `ui/kanto/badge_${i + 1}.png`));
  expect(info.pages[0].places.map((e) => e.id)).toContain(kanto.startFlyId);
});
