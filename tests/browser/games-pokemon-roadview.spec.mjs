/** 장소 그림: 모든 지방의 도로·동굴·마을이 저마다 그림을 갖고, 무대에 지도 대신 나오며, 시간대에 따라 색이 바뀐다. */
import { test, expect } from '@playwright/test';
import { ROAD_WORDS, paintRoad } from '../../public/v2/games/pokemon/ui/road_paint.mjs';
import { expectNoOverflow, gameData, mapOnStage, openGame, patchState } from './games-kit.mjs';

const WORDS = { ground: new Set(ROAD_WORDS.grounds), more: new Set([...ROAD_WORDS.flat, ...ROAD_WORDS.things, ...ROAD_WORDS.air]), far: new Set(ROAD_WORDS.far) };

for (const { id, nameKo } of gameData('regions').filter((r) => r.startStageId)) {
  test(`${nameKo}: 도로와 마을마다 제 그림이 있고, 아는 낱말로만 적혀 있고, 빈 곳 없이 칠해진다`, () => {
    const { stages } = gameData(`${id}_story`);
    const { pictures, towns } = gameData(`${id}_world`);
    const info = gameData(`${id}_map_info`);
    const roads = stages.filter((s) => s.type === 'route');
    expect(roads.length).toBeGreaterThan(30);
    expect(roads.filter((s) => !s.scenery?.picture && !s.scenery?.bridge).map((s) => s.id)).toEqual([]);
    // Every other name a place can have on the stage: of a stage, a town, a place one can fly to.
    const drawn = new Set(roads.map((s) => s.locationKo));
    const names = new Set([...stages.flatMap((s) => [s, ...Object.values(s.variants?.map || {})]).map((s) => s.locationKo).filter(Boolean), ...towns.map((x) => x.nameKo), ...(info.pages || [info]).flatMap((p) => p.places).filter((p) => p.flyable).map((p) => p.nameKo)]);
    expect(Object.keys(pictures).sort()).toEqual([...names].filter((x) => !drawn.has(x)).sort());
    const seen = new Map();
    const all = [...roads.filter((s) => s.scenery.picture).map((s) => [s.id, s.locationKo, s.scenery.picture]),
      // What a dive shows below the same water: painted from words of its own.
      ...stages.filter((s) => s.scenery?.underPicture).map((s) => [`${s.id} 바닷속`, `${s.locationKo} 바닷속`, s.scenery.underPicture]), ...Object.entries(pictures).map(([name, picture]) => [name, name, picture])];
    for (const [at, locationKo, picture] of all) {
      const [ground, ...rest] = picture.split(/\s+/);
      expect(WORDS.ground, at).toContain(ground.split(':')[0]);
      for (const word of rest) {
        const [head, args = ''] = word.split(':');
        if (head === 'far') expect(WORDS.far, `${at} ${word}`).toContain(args.split(',')[0]);
        else expect(new Set([...WORDS.more, ...WORDS.far]), `${at} ${word}`).toContain(head);
      }
      expect(seen.get(picture), `${at} looks like another place`).toBeUndefined();
      seen.set(picture, at);
      const pixels = paintRoad(picture, 'day', locationKo);
      expect(pixels).toHaveLength(256 * 160 * 4);
      for (let i = 3; i < pixels.length; i += 4) if (pixels[i] !== 255) throw new Error(`${at}: a hole at ${(i >> 2) % 256}, ${(i >> 2) >> 8}`);
    }
  });
}

test('계절 그림: 계절이 도는 지방의 아홉 곳은 네 철이 모두 다르고, 겨울은 눈이고 비가 오지 않으며, 가을에만 단풍이 든다', () => {
  const { stages } = gameData('unova_story');
  const { pictures, seasonPictures } = gameData('unova_world');
  const places = [...stages.filter((s) => s.scenery?.seasonPictures).map((s) => [s.locationKo, s.scenery.seasonPictures, s.scenery.picture]), ...Object.entries(seasonPictures).map(([name, four]) => [name, four, pictures[name]])];
  expect(places.map(([name]) => name).sort()).toEqual(['20번도로', '6번도로', '7번도로', '8번도로', '물결만', '설화시티', '설화의 습지초원', '용나선탑', '태엽산'].sort());
  const all = new Map(stages.filter((s) => s.scenery?.picture).map((s) => [s.scenery.picture, s.locationKo]).concat(Object.entries(pictures).map(([name, p]) => [p, name])));
  expect(all.size).toBe(93);
  const seen = new Set();
  for (const [name, four, always] of places) {
    expect(Object.keys(four), name).toEqual(['spring', 'summer', 'autumn', 'winter']);
    expect(always, name).toBeTruthy();
    const drawn = new Set();
    for (const [season, picture] of Object.entries(four)) {
      const at = `${name} ${season}`;
      const [ground, ...rest] = picture.split(/\s+/);
      expect(WORDS.ground, at).toContain(ground.split(':')[0]);
      for (const word of rest) {
        const [head, args = ''] = word.split(':');
        if (head === 'far') expect(WORDS.far, `${at} ${word}`).toContain(args.split(',')[0]);
        else expect(new Set([...WORDS.more, ...WORDS.far]), `${at} ${word}`).toContain(head);
      }
      // The same words twice, or those of another place: no season of its own.
      expect(seen.has(picture), at).toBe(false);
      seen.add(picture);
      expect([undefined, name], at).toContain(all.get(picture));
      const pixels = paintRoad(picture, 'day', name);
      expect(pixels).toHaveLength(256 * 160 * 4);
      for (let i = 3; i < pixels.length; i += 4) if (pixels[i] !== 255) throw new Error(`${at}: a hole at ${(i >> 2) % 256}, ${(i >> 2) >> 8}`);
      drawn.add(Buffer.from(pixels).toString('base64'));
      if (season === 'winter') {
        expect(picture, at).toMatch(name === '물결만' ? /^sea .*snowfall/ : /^snow .*far:snowpeaks.*snowfall/);
        // Nothing green stands in the snow and it does not rain.
        expect(rest.filter((w) => /^(rain|flowers|mud|bog|sandstorm|leaves)\b/.test(w) || /^grass:(?!.*,snow$)/.test(w) || /^(woods|tree|bush):.*,(green|deep|autumn|red|yellow)\b/.test(w)), at).toEqual([]);
      } else expect(picture, at).not.toMatch(/^snow|snowfall/);
      expect(/leaves:autumn/.test(picture), at).toBe(season === 'autumn' && name !== '물결만');
    }
    expect(drawn.size, name).toBe(4);
  }
  expect(seen.size).toBe(36);
});

test('같은 곳은 늘 같은 그림이고, 바깥은 시간대에 따라 색이 바뀌고, 동굴은 바뀌지 않는다', () => {
  const same = (a, b) => Buffer.compare(Buffer.from(a), Buffer.from(b)) === 0;
  const road = (sky) => paintRoad('meadow far:hills path:s woods:both,tree', sky, '가');
  const cave = (sky) => paintRoad('cave:brown rock:60,136,brown', sky, '가');
  expect(same(road('day'), road('day'))).toBe(true);
  expect(same(road('day'), road('evening'))).toBe(false);
  expect(same(road('evening'), road('night'))).toBe(false);
  expect(same(cave('day'), cave('night'))).toBe(true);
});

for (const [label, size] of [['phone', { width: 320, height: 640 }], ['pc', { width: 1280, height: 800 }]]) {
  test(`화면(${label}): 도로와 마을에 서면 무대를 가득 채운 그림이 나오고, 눌러도 아무 창도 뜨지 않으며, 그림이 없는 곳에는 지도가 나온다`, { tag: '@clock' }, async ({ page }) => {
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.setViewportSize(size);
    await openGame(page);
    const stand = (stageId) => patchState(page, async (whole, at) => {
      const { createMon } = await import('/v2/games/pokemon/engine/pokemon.mjs');
      const db = window.__pkDebug.getDb();
      const ids = db.story.stages.map((s) => s.id);
      whole.currentRegion = 'sinnoh';
      Object.assign(whole.regions.sinnoh, {
        started: true, starterSlug: 'turtwig', starterKey: '387', badges: ['1', '2', '3'], stageId: at, completedStages: ids.slice(0, ids.indexOf('ch07_route_214_213') + 1),
        stageProgress: { dialogueIdx: 100, trainerIdx: 100, bossDone: true, rivalDone: true, afterDialogueIdx: 100 }, party: [createMon(db, '389', 50, { shiny: false })],
      });
    }, stageId);
    const view = page.locator('.pk-stage:not(.pk-stage-ghost) .pk-road-view');
    const pictures = new Set();
    for (const [at, name] of [['ch01_route_202', '202번도로'], ['rt_route_205', '205번도로 남쪽'], ['ch04_eterna_forest', '영원의숲'], ['ch02_oreburgh_mine', '무쇠탄갱'], ['ch07_route_214_213', '213번도로'], ['ch02_jubilife', '축복시티'], ['ch02_oreburgh_city', '무쇠시티'], ['ch03_floaroma_town', '꽃향기마을']]) {
      await stand(at);
      await expect(page.locator('.pk-town-name')).toHaveText(name);
      await expect(view).toBeVisible();
      await expect(page.locator('.pk-town-map')).toBeHidden();
      const seen = await view.evaluate(async (img) => {
        await img.decode();
        const [a, b] = [img, img.closest('.pk-town-layer')].map((n) => n.getBoundingClientRect());
        return { natural: [img.naturalWidth, img.naturalHeight], fills: Math.abs(a.width - b.width) < 1 && Math.abs(a.height - b.height) < 1, src: img.src };
      });
      expect(seen).toMatchObject({ natural: [256, 160], fills: true });
      pictures.add(seen.src);
      await page.locator('.pk-town-layer').click({ position: { x: 60, y: 60 } });
      await expect(page.locator('.pk-modal')).toHaveCount(0);
      if (process.env.PK_SHOTS_DIR) await page.screenshot({ path: `${process.env.PK_SHOTS_DIR}/roadview-${label}-${at}.png` });
    }
    expect(pictures.size).toBe(8);
    await expect(page.locator('.pk-town-layer.is-clickable')).toHaveCount(0);
    await expectNoOverflow(page);
    await stand('ch02_jubilife');
    await mapOnStage(page);
    await expect(page.locator('.pk-town-map')).toBeVisible();
    await expect(view).toBeHidden();
    expect(errors).toEqual([]);
  });
}
