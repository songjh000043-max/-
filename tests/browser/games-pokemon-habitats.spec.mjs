import { test, expect } from '@playwright/test';
import { readCensus } from './games-kit.mjs';

test('신오 획득처 모든 종과 계정별 떠돌이 상태', async ({ page }) => {
  await page.goto(`http://127.0.0.1:${process.env.PK_PORT || '4173'}/v2/games/pokemon/data/regions.json`);
  const result = await page.evaluate(async () => {
    const root = '/v2/games/pokemon/';
    const { habitatLines } = await import(root + 'ui/habitats.mjs');
    const [story, pokedex, items, moves, world] = await Promise.all(
      ['sinnoh_story', 'pokedex', 'items', 'moves', 'sinnoh_world'].map(name =>
        fetch(root + 'data/' + name + '.json').then(response => response.json())),
    );
    const db = { story, pokedex, items, moves, world };
    const lines = (key, rs = {}) => habitatLines(db, rs, key);
    const active = lines(481, { championCleared: true, roamers: { 481: {} } });
    const caught = lines(481, { pokedexCaught: ['481'] });
    const found = lines(443, { foundPlaces: ['ch05_wayward_cave'] });
    const dex = Object.fromEntries(Object.keys(pokedex.species).map(key => [key, lines(key)]));
    return { dex, active, caught, found };
  });
  const { dex, active, caught, found } = result;
  expect(Object.keys(dex)).toHaveLength(readCensus().species); // 신오에 사는 곳이 없는 종은 사는 지방을 알린다
  for (const rows of Object.values(dex)) {
    expect(rows.length).toBeGreaterThan(0);
    expect(new Set(rows).size).toBe(rows.length);
    expect(rows.join('')).not.toMatch(/undefined|null|[\r\n]/);
  }
  expect(dex[399]).toContain('야생 · 202번도로 (Lv.2~4)');
  expect(dex[387][0]).toContain('첫 파트너 · 201번도로');
  expect(dex['487-origin'][0]).toContain('이벤트 · 깨어진세계');
  expect(dex[408][0]).toContain('두개의화석');
  for (const [key, fossil] of [[138, '조개화석'], [140, '껍질화석'], [142, '비밀의호박'], [345, '뿌리화석'], [347, '발톱화석']]) {
    expect(dex[key][0]).toBe(`화석 복원 · 무쇠시티 (${fossil}, Lv.20)`);
  }
  expect(dex[58].slice(0, 2)).toEqual(['야생 · 201번도로 (Lv.2)', '야생 · 202번도로 (Lv.2)']);
  expect(dex[24]).toContain('사파리 · 대습초원 모든 구역 (Lv.28~30)');
  for (const [key, line] of [[12, '진화 · 단데기 (Lv.10 이상)'], [205, '진화 · 피콘 (Lv.31 이상)'], [59, '진화 · 가디 (불꽃의돌 사용)']]) expect(dex[key].filter((row) => !row.startsWith('알'))).toEqual([line]);
  expect(dex[443][0]).toBe('야생 · 206번도로에 숨은 동굴 (Lv.17~20)'); // named once the player has found it
  expect(found[0]).toBe('야생 · 미혹의동굴 (Lv.17~20)');
  expect(dex[443].join('\n')).toContain('한바이트 암컷');
  expect(dex[444]).toContain('진화 · 딥상어동 (Lv.24 이상)');
  expect(Object.keys(dex).filter(key => dex[key].join('').includes('미발견'))).toEqual([]);
  expect(dex[447]).toContain('선물 · 강철섬 현이 (알)');
  expect(dex[133]).toContain('선물 · 연고시티 비비 (Lv.20)');
  expect(dex[425]).toContain('이벤트 · 골짜기발전소 풍차 앞 (Lv.15)');
  expect(dex[455]).toEqual(['사파리 · 대습초원 오늘의 희귀종, 구역은 매일 바뀜 (Lv.27~30)', '알 · 신수마을 키우미집 (무스틈니 암컷과 호환되는 수컷)']);
  expect(dex[194]).toContain('사파리 · 대습초원 모든 구역 (Lv.26~30)');
  expect(dex[214]).toContain('달콤한꿀 나무 · 신오 21곳 (Lv.5~15)');
  expect(dex[446]).toContain('달콤한꿀 나무 · 21곳 중 4그루에서만 아주 드물게 (Lv.5~15)');
  for (const key of [144, 145, 146, 150, 151]) expect(dex[key]).toEqual(['관동지방에서 만날 수 있다']);
  for (const key of [1, 9, 152, 160, 243, 244, 245, 249, 250, 251, 328, 330]) expect(dex[key]).toEqual(['성도지방에서 만날 수 있다']);
  for (const key of [377, 378, 379]) expect(dex[key]).toEqual(['호연지방에서 만날 수 있다']);
  expect(active[0]).toContain('출현 중');
  expect(caught[0]).toContain('포획 완료');
  expect(dex[481][0]).toContain('진실호수 이벤트 후');
});
