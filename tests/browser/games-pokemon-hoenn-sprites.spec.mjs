/** 호연 그림: 새 PNG 479장(새 종 19, 메가·원시 48폼, 사람 96, 배지 8, 도구 83, 지도 …), `sprite_metrics.json`의 새 줄, 타운맵 자료 83곳, `ui/assets.mjs`가 만드는 주소. 마지막에 도감·도구 자료와 맞춰 본다. */
import { test, expect } from '@playwright/test';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { inflateSync } from 'node:zlib';

const ROOT = new URL('../../public/v2/games/pokemon/', import.meta.url);
const BASE = `http://127.0.0.1:${process.env.PK_PORT || '4173'}/v2/games/pokemon/`;
const json = (name) => JSON.parse(readFileSync(new URL(`data/${name}.json`, ROOT)));
const words = (text) => text.trim().split(/\s+/);

const SPECIES = words('252 253 254 255 256 257 258 259 260 366 367 368 380 381 382 383 384 385 386');
/** Keys of the data; the files have underscores (`3_mega.png`), as every form of the game. */
const FORMS = words(`3-mega 6-mega-x 6-mega-y 9-mega 15-mega 18-mega 65-mega 80-mega 94-mega 115-mega 127-mega 130-mega 142-mega 150-mega-x 150-mega-y 181-mega 208-mega
  212-mega 214-mega 229-mega 248-mega 254-mega 257-mega 260-mega 282-mega 302-mega 303-mega 306-mega 308-mega 310-mega 319-mega 323-mega 334-mega
  354-mega 359-mega 362-mega 373-mega 376-mega 380-mega 381-mega 382-primal 383-primal 384-mega 428-mega 445-mega 448-mega 460-mega 475-mega`);
const fileOf = (key) => key.replaceAll('-', '_');
/** People in battle by the see-through share under their feet. */
const FEET = Object.fromEntries([
  [0, words(`acetrainer acetrainerf archie aromalady backpacker beauty birdkeeper blackbelt brawly bugcatcher bugmaniac camper collector delinquent
    dragontamer expert expertf fairytalegirl fisherman flannery freediver gentleman glacia guitarist hexmaniac hiker interviewers kindler
    lady lass lisia magmagrunt matt parasollady phoebe picnicker pokefan pokefanf pokemaniac pokemonbreeder pokemonbreederf pokemonranger
    pokemonrangerf psychic richboy ruinmaniac sailor schoolkid schoolkidf scientist scubadiver streetthug swimmer swimmerf teammates
    triathletebiker triathleterunner tuber tuberf twins wallace winona youngcouple youngster player_male_back player_female_back`)],
  [0.0125, words(`aarune aquagrunt aquagruntf liza magmagruntf maxie mom mrbriney mrstone nita norman sisandbro steven tabitha tate wally`)],
  [0.025, words(`birch courtney roxanne shelly`)],
  [0.0375, words(`brendan may wattson zinnia`)],
  [0.0625, words(`sidney`)],
  [0.1125, words(`drake oldcouple`)],
  [0.225, words(`triathleteswimmer`)],
  [0.3, words(`ninjaboy`)],
  [0.4, words(`battlegirl`)],
].flatMap(([trim, list]) => list.map((k) => [k, trim])));
const PEOPLE = Object.keys(FEET);
/** The new items by the side of their picture. */
const ITEMS = {
  24: words(`letter mach-bike acro-bike soot-sack go-goggles devon-scope eon-ticket wailmer-pail`),
  30: words(`venusaurite charizardite-x charizardite-y blastoisinite beedrillite pidgeotite alakazite slowbronite gengarite kangaskhanite pinsirite
    gyaradosite aerodactylite mewtwonite-x mewtwonite-y ampharosite steelixite scizorite heracronite houndoominite tyranitarite sceptilite
    blazikenite swampertite gardevoirite sablenite mawilite aggronite medichamite manectite sharpedonite cameruptite altarianite banettite absolite
    glalitite salamencite metagrossite latiasite latiosite lopunnite garchompite lucarionite abomasite galladite audinite diancite red-orb blue-orb
    devon-parts mega-bracelet devon-scuba-gear magma-suit aqua-suit eon-flute storage-key intriguing-stone pair-of-tickets meteorite-shard
    safety-goggles eviolite float-stone roseli-berry blue-flute red-flute shoal-salt shoal-shell poke-toy big-nugget pearl-string balm-mushroom
    comet-shard casteliacone lumiose-galette shalour-sable`),
};
const TOOLS = Object.values(ITEMS).flat();

/** Every new picture with its size. */
const PICTURES = new Map([
  ...SPECIES.flatMap((k) => ['front', 'back'].flatMap((side) => [`${side}/${k}`, `${side}/${k}_shiny`])).map((k) => [`pokemon/${k}.png`, [80, 80]]),
  ...SPECIES.map((k) => [`pokemon/box/${k}.png`, [32, 32]]),
  ...FORMS.map(fileOf).flatMap((k) => ['front', 'back'].flatMap((side) => [`${side}/${k}`, `${side}/${k}_shiny`])).map((k) => [`pokemon/${k}.png`, [96, 96]]),
  ...PEOPLE.map((k) => [`trainers/hoenn/${k}.png`, [80, 80]]),
  ...Array.from({ length: 8 }, (_, i) => [`ui/hoenn/badge_${i + 1}.png`, [120, 120]]),
  ...words('head_male head_female').map((k) => [`ui/hoenn/${k}.png`, [16, 16]]),
  ...words('ride_male ride_female').map((k) => [`ui/hoenn/${k}.png`, [32, 32]]),
  ...Object.entries(ITEMS).flatMap(([side, list]) => list.map((k) => [`items/${k}.png`, [+side, +side]])),
  ['maps/hoenn_fly_map.png', [240, 160]],
]);
const info = json('hoenn_map_info');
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

test('새 그림 479장: 모두 있고, 끝까지 온전한 PNG이며 정한 크기다', () => {
  expect([SPECIES.length, FORMS.length, PEOPLE.length, TOOLS.length, new Set(TOOLS).size, PICTURES.size]).toEqual([19, 48, 96, 83, 83, 479]);
  const wrong = [];
  for (const [rel, size] of PICTURES) {
    const file = new URL(`assets/${rel}`, ROOT);
    const fault = existsSync(file) ? faultOf(readFileSync(file), size) : '없음';
    if (fault) wrong.push(`${rel} ${fault}`);
  }
  expect(wrong).toEqual([]);
  // Every person of the folder is on the list.
  expect(readdirSync(new URL('assets/trainers/hoenn/', ROOT)).filter((f) => f.endsWith('.png') && !PICTURES.has(`trainers/hoenn/${f}`))).toEqual([]);
  // The two forms whose species is not in the game have no picture, and no form is written with a hyphen.
  const fronts = readdirSync(new URL('assets/pokemon/front/', ROOT));
  expect(fronts.filter((f) => /^(531|719)_mega|-(mega|primal)/.test(f))).toEqual([]);
  // The one person who is not of this folder: 핸섬 wears his picture of Sinnoh.
  expect(existsSync(new URL('assets/trainers/looker.png', ROOT))).toBe(true);
});

test('발 위치: 새 종 19·폼 48·사람 96이 모두 적혀 있고, 먼저 있던 줄은 그대로다', () => {
  for (const [keys, side] of [[SPECIES, 80], [FORMS.map(fileOf), 96]]) {
    for (const k of keys) {
      const file = `pokemon/front/${k}.png`;
      expect(metrics.bottomTrim[file], file).toBeGreaterThanOrEqual(0);
      expect(metrics.bottomTrim[file], file).toBeLessThan(0.5);
      const pose = metrics.pose[file];
      expect(Object.keys(pose || {}), file).toEqual(['addlY', 'floatLift', 'shadow', 'shadowX']);
      expect(pose.floatLift, file).toBeCloseTo(pose.addlY / side, 3);
      expect(['none', 'small', 'medium', 'large'], file).toContain(pose.shadow);
    }
  }
  const mine = Object.entries(metrics.bottomTrim).filter(([k]) => k.startsWith('trainers/hoenn/'));
  expect(Object.fromEntries(mine)).toEqual(Object.fromEntries(PEOPLE.map((k) => [`trainers/hoenn/${k}.png`, FEET[k]])));
  // Those that hover do, those that stand do not.
  for (const k of words('380 381 384 385 386 380_mega 381_mega 384_mega 15_mega 127_mega 376_mega')) expect(metrics.pose[`pokemon/front/${k}.png`].floatLift, k).toBeGreaterThan(0);
  for (const k of words('383 383_primal 260 306_mega 248_mega')) expect(metrics.pose[`pokemon/front/${k}.png`].floatLift, k).toBeLessThanOrEqual(0.03);
  // The rows that were there before.
  expect(metrics.bottomTrim['pokemon/front/330.png']).toBe(0.075);
  expect(metrics.bottomTrim['trainers/kanto/mr_fuji.png']).toBe(0.1125);
  expect(metrics.pose['pokemon/front/251.png']).toEqual({ addlY: 26, floatLift: 0.325, shadow: 'small', shadowX: 0 });
});

test('타운맵 자료: 한 장에 83곳(공중날기 18 + 나머지 65), 모든 칸이 보기 영역 안 8px 눈금에 있다', () => {
  expect(info.region).toBe('hoenn');
  expect(info.image).toEqual({ src: 'maps/hoenn_fly_map.png', width: 240, height: 160, view: [8, 16, 224, 120] });
  const all = [...info.places, ...info.terrain];
  expect([info.places.length, info.terrain.length, new Set(all.map((e) => e.id)).size]).toEqual([18, 65, 83]);
  expect(info.places.map((e) => e.id).sort()).toEqual(words(`BATTLE_RESORT DEWFORD_TOWN EVER_GRANDE_CITY FALLARBOR_TOWN FORTREE_CITY LAVARIDGE_TOWN LILYCOVE_CITY
    LITTLEROOT_TOWN MAUVILLE_CITY MOSSDEEP_CITY OLDALE_TOWN PACIFIDLOG_TOWN PETALBURG_CITY POKEMON_LEAGUE RUSTBORO_CITY SLATEPORT_CITY SOOTOPOLIS_CITY VERDANTURF_TOWN`));
  expect(all.map((e) => e.id).filter((id) => id.startsWith('ROUTE_')).sort()).toEqual(Array.from({ length: 34 }, (_, i) => `ROUTE_${i + 101}`));
  const older = json('sinnoh_map_info');
  const keysOf = (list) => [...new Set(list.flatMap((e) => Object.keys(e)))].sort();
  expect(keysOf(older.places)).toEqual(expect.arrayContaining(keysOf(info.places)));
  expect(keysOf(older.terrain)).toEqual(expect.arrayContaining(keysOf(info.terrain)));
  const [x0, y0, vw, vh] = info.image.view;
  const box = (rects) => {
    const [x, y] = [0, 1].map((i) => Math.min(...rects.map((r) => r[i])));
    return [x, y, Math.max(...rects.map((r) => r[0] + r[2])) - x, Math.max(...rects.map((r) => r[1] + r[3])) - y];
  };
  for (const e of all) {
    if (e.rects) expect(box(e.rects), e.id).toEqual(e.rect);
    for (const [x, y, w, h] of [e.rect, ...(e.rects || [])]) {
      expect([x, y, w, h].every((n) => Number.isInteger(n) && n % 8 === 0), e.id).toBe(true);
      expect(w > 0 && h > 0 && x >= x0 && y >= y0 && x + w <= x0 + vw && y + h <= y0 + vh, `${e.id} ${[x, y, w, h]}`).toBe(true);
    }
    expect(e.nameKo && e.summaryKo, e.id).toBeTruthy();
    expect(e.summaryKo.length, e.id).toBeLessThanOrEqual(56);
  }
  expect(info.places.every((e) => e.flyable && e.flyId === e.id && ['red', 'blue', 'green'].includes(e.color) && e.buildings.length)).toBe(true);
  expect(info.terrain.every((e) => !e.flyable && ['route', 'lake', 'mountain', 'forest', 'facility', 'cave', 'island', 'marsh'].includes(e.kind))).toBe(true);
  // No two Fly points on one cell.
  expect(new Set(info.places.map((e) => String(e.rect))).size).toBe(18);
  // Spot checks against the original table; the Battle Resort stands on the island of its Battle Frontier.
  const at = (id) => all.find((e) => e.id === id);
  expect(at('LITTLEROOT_TOWN').rect).toEqual([40, 104, 8, 8]);
  expect(at('SLATEPORT_CITY').rect).toEqual([72, 96, 8, 16]);
  expect(at('BATTLE_RESORT').rect).toEqual([184, 112, 8, 8]);
  expect(at('SOUTHERN_ISLAND').rect).toEqual([104, 128, 8, 8]);
  expect(at('ROUTE_126').rects.some((r) => String(r) === String(at('SOOTOPOLIS_CITY').rect))).toBe(false);
  // Inside places stand on the one they are entered from.
  for (const [inside, outside] of [['CAVE_OF_ORIGIN', 'SOOTOPOLIS_CITY'], ['VICTORY_ROAD', 'EVER_GRANDE_CITY']]) expect(at(inside).rect, inside).toEqual(at(outside).rect);
});

test('화면: 그림 주소가 모두 맞고, 479장이 오류 없이 풀리며, 도구는 칸 가운데에 있다', async ({ page }) => {
  const failed = [];
  page.on('response', (r) => { if (r.status() >= 400) failed.push(r.url()); });
  page.on('pageerror', (e) => failed.push(e.message));
  await page.goto(`${BASE}data/regions.json`);
  const got = await page.evaluate(async ({ base, pictures, species, forms, people, tools }) => {
    const A = await import(`${base}ui/assets.mjs`);
    await A.loadSpriteMetrics();
    const rel = (url) => url.split('/assets/')[1];
    const mon = (key, file = key) => ({ key, sprites: Object.fromEntries(['front', 'back', 'box'].map((side) => [side, `pokemon/${side}/${file}.png`])) });
    const four = (m) => ['front', 'back'].flatMap((side) => [false, true].map((shiny) => rel(A.getPokemonSprite(m, side, shiny))));
    const broken = [];
    const off = [];
    await Promise.all(pictures.map(async ([path, [w, h]]) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.src = A.assetUrl(path);
      try {
        await img.decode();
        if (img.naturalWidth !== w || img.naturalHeight !== h) broken.push(`${path} ${img.naturalWidth}×${img.naturalHeight}`);
        const ctx = Object.assign(document.createElement('canvas'), { width: w, height: h }).getContext('2d');
        ctx.drawImage(img, 0, 0);
        const { data } = ctx.getImageData(0, 0, w, h);
        let [seen, left, top, right, bottom] = [0, w, h, 0, 0];
        for (let i = 3; i < data.length; i += 4) {
          if (!data[i]) continue;
          const [x, y] = [((i - 3) / 4) % w, Math.floor((i - 3) / 4 / w)];
          seen += 1;
          [left, top, right, bottom] = [Math.min(left, x), Math.min(top, y), Math.max(right, x + 1), Math.max(bottom, y + 1)];
        }
        // The map fills its frame; everything else stands on a see-through ground.
        if (!seen || path.startsWith('maps/') !== (seen === w * h)) broken.push(`${path} 투명도 ${seen}/${w * h}`);
        const far = Math.max(Math.abs((left + right) / 2 / w - 0.5), Math.abs((top + bottom) / 2 / h - 0.5));
        if (path.startsWith('items/') && far > 0.08) off.push(`${path} ${far.toFixed(3)}`);
      } catch { broken.push(`${path} 안 열림`); }
    }));
    return {
      broken,
      off,
      species: species.map((k) => four(mon(k))),
      forms: forms.map((k) => four(mon(k, k.replaceAll('-', '_')))),
      poses: forms.map((k) => A.getSpritePose(`pokemon/front/${k.replaceAll('-', '_')}_shiny.png`).shadow),
      people: people.map((k) => rel(A.getTrainerSprite(`trainers/hoenn/${k}.png`))),
      feet: people.map((k) => A.getSpriteBottomTrim(A.getTrainerSprite(`trainers/hoenn/${k}.png`))),
      badges: Array.from({ length: 8 }, (_, i) => rel(A.getBadgeIcon({ index: i + 1, icon: `ui/hoenn/badge_${i + 1}.png` }))),
      tools: tools.map((k) => rel(A.getItemIcon(k))),
      older: [A.getTrainerSprite('looker'), A.getTrainerSprite('trainers/kanto/bill.png'), A.getBadgeIcon(3)].map(rel),
    };
  }, { base: BASE, pictures: [...PICTURES], species: SPECIES, forms: FORMS, people: PEOPLE, tools: TOOLS });
  const four = (k) => ['front', 'back'].flatMap((side) => [`pokemon/${side}/${k}.png`, `pokemon/${side}/${k}_shiny.png`]);
  expect(got.broken).toEqual([]);
  expect(got.off).toEqual([]);
  // A key missing from SHINY_SPRITE_KEYS would give the plain picture.
  expect(got.species).toEqual(SPECIES.map(four));
  expect(got.forms).toEqual(FORMS.map((k) => four(fileOf(k))));
  expect(got.poses).toEqual(FORMS.map((k) => metrics.pose[`pokemon/front/${fileOf(k)}.png`].shadow));
  expect(got.people).toEqual(PEOPLE.map((k) => `trainers/hoenn/${k}.png`));
  expect(got.feet).toEqual(PEOPLE.map((k) => FEET[k]));
  expect(got.badges).toEqual(Array.from({ length: 8 }, (_, i) => `ui/hoenn/badge_${i + 1}.png`));
  expect(got.tools).toEqual(TOOLS.map((k) => `items/${k}.png`));
  expect(got.older).toEqual(['trainers/looker.png', 'trainers/kanto/bill.png', 'ui/badge_3.png']);
  expect(failed).toEqual([]);
});

test('글꼴: α와 Ω를 게임의 글꼴이 그린다', async ({ page }) => {
  const css = readFileSync(new URL('style.css', ROOT), 'utf8').match(/@font-face \{[^}]*"Pk Signs"[^}]*\}/)[0];
  for (const code of words('U+03A9 U+03B1 U+2640 U+2642 U+2605 U+25B6 U+266A')) expect(css).toContain(code);
  await page.goto(`${BASE}data/regions.json`);
  const widths = await page.evaluate(async (face) => {
    document.head.append(Object.assign(document.createElement('style'), { textContent: face }));
    const loaded = await document.fonts.load('100px "Pk Signs"', 'αΩ♀');
    const ctx = document.createElement('canvas').getContext('2d');
    ctx.font = '100px "Pk Signs"';
    return [loaded.length, ...[...'αΩ♀'].map((ch) => Math.round(ctx.measureText(ch).width))];
  }, css);
  expect(widths).toEqual([1, 80, 88, 72]);
});

test('자료와 그림: 호연의 새 종·폼·도구·배지가 이 그림을 부르고, 공중날기 자리가 지도와 같다', () => {
  // The region has a bare `준비 중` entry until its data comes in.
  const { species, megaForms } = json('pokedex');
  test.skip(!species['252'] || !megaForms, '호연 자료(pokedex.json의 새 종과 megaForms)가 아직 없다');
  expect(SPECIES.map((k) => species[k]?.sprites.front)).toEqual(SPECIES.map((k) => `pokemon/front/${k}.png`));
  const drawn = JSON.stringify(megaForms).match(/pokemon\/(?:front|back|box)\/[^"]+\.png/g) || [];
  expect(drawn.filter((rel) => !PICTURES.has(rel) && !/\/(531|719)_/.test(rel) && !existsSync(new URL(`assets/${rel}`, ROOT)))).toEqual([]);
  const items = json('items');
  expect(TOOLS.map((k) => [k, items[k]?.icon])).toEqual(TOOLS.map((k) => [k, `items/${k}.png`]));
  expect(json('hoenn_rules').badges.map((b) => b.icon)).toEqual(Array.from({ length: 8 }, (_, i) => `ui/hoenn/badge_${i + 1}.png`));
  const hoenn = json('regions').find((r) => r.id === 'hoenn');
  if (hoenn.startFlyId) expect(info.places.map((e) => e.id)).toContain(hoenn.startFlyId);
});
