/** Unova from the first line to the last by the buttons on the screen: the side of 나래. The other side is a spec of its own, so that two shards can share them. */
import { test } from '@playwright/test';
import { registerRegions, useRegion } from '../../public/v2/games/pokemon/engine/region.mjs';
import { DB, db, REGIONS, runUnovaPlaythrough } from './games-unova-qa-kit.mjs';

registerRegions(REGIONS);
// The region the engine falls back on is shared by every spec of a worker: Sinnoh again when this one is over.
test.beforeAll(() => { useRegion(db); });
test.afterAll(() => { useRegion(DB.sinnoh); });

test('완주(나래): 지방 선택부터 여덟 배지와 리그, 엔딩 뒤 두 도시까지 화면의 단추만으로 가고, 버전 이름은 한 번도 나오지 않는다', async ({ page }) => {
  test.setTimeout(420000);
  await runUnovaPlaythrough(page, 'black2');
});
