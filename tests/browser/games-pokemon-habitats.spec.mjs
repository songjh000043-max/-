import { test, expect } from '@playwright/test';

test('신오 획득처 233종과 계정별 떠돌이 상태', async ({ page }) => {
  await page.goto('http://127.0.0.1:4173/v2/games/pokemon/data/regions.json');
  const result = await page.evaluate(async () => {
    const root = '/v2/games/pokemon/';
    const { habitatLines } = await import(root + 'ui/habitats.mjs');
    const [story, pokedex, items, moves] = await Promise.all(
      ['sinnoh_story', 'pokedex', 'items', 'moves'].map(name =>
        fetch(root + 'data/' + name + '.json').then(response => response.json())),
    );
    const db = { story, pokedex, items, moves };
    const lines = (key, rs = {}) => habitatLines(db, rs, key);
    const active = lines(481, { championCleared: true, roamers: { 481: {} } });
    const caught = lines(481, { pokedexCaught: ['481'] });
    const dex = Object.fromEntries(Object.keys(pokedex.species).map(key => [key, lines(key)]));
    return { dex, active, caught };
  });
  const { dex, active, caught } = result;
  expect(Object.keys(dex)).toHaveLength(233);
  for (const rows of Object.values(dex)) {
    expect(rows.length).toBeGreaterThan(0);
    expect(new Set(rows).size).toBe(rows.length);
    expect(rows.join('')).not.toMatch(/undefined|null|[\r\n]/);
  }
  expect(dex[399]).toContain('야생 · 202번도로 (Lv.2~4)');
  expect(dex[387][0]).toContain('스타팅 · 201번도로');
  expect(dex['487-origin'][0]).toContain('야생 보스 · 깨어진 세계');
  expect(dex[408][0]).toContain('두개화석');
  expect(dex[443][0]).toContain('한바이트 암컷');
  expect(dex[444]).toContain('진화 · 딥상어동 (Lv.24 이상)');
  expect(dex[447][0]).toContain('획득처 없음');
  expect(active[0]).toContain('출현 중');
  expect(caught[0]).toContain('포획 완료');
  expect(dex[481][0]).toContain('진실호수 이벤트 후');
});
