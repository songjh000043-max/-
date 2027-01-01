import { test, expect } from '@playwright/test';
import { readCensus } from './games-kit.mjs';

test('이로치 모든 종의 앞뒤 도트 경로와 배치가 일반 폼과 일치한다', async ({ page }) => {
  await page.goto(`http://127.0.0.1:${process.env.PK_PORT || '4173'}/v2/games/pokemon/data/pokedex.json`);
  const result = await page.evaluate(async () => {
    const { getPokemonSprite, hasShinySprite, assetUrl } = await import('../ui/assets.mjs');
    const dex = Object.values((await (await fetch(location.href)).json()).species);
    const errors = [];
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    function pixels(img) {
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      ctx.drawImage(img, 0, 0);
      return ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    }
    async function check(sp, side) {
      const normal = getPokemonSprite(sp, side);
      const shiny = getPokemonSprite(sp, side, true);
      if (!hasShinySprite(sp) || normal !== assetUrl(sp.sprites[side]) ||
          shiny !== normal.replace(/\.png$/, '_shiny.png')) {
        errors.push([sp.key, side, shiny]);
        return;
      }
      const [a, b] = await Promise.all([normal, shiny].map(async src => {
        const img = new Image();
        img.src = src;
        await img.decode();
        return img;
      }));
      const x = pixels(a), y = pixels(b);
      if (a.width !== b.width || a.height !== b.height ||
          x.some((v, i) => i % 4 === 3 && v !== y[i])) errors.push([sp.key, side, '배치']);
    }
    for (let i = 0; i < dex.length; i += 12) {
      await Promise.all(dex.slice(i, i + 12).flatMap(sp => ['front', 'back'].map(side => check(sp, side))));
    }
    const unknown = { key: 'unknown', dexId: 487, sprites: { front: 'fallback.png' } };
    return [dex.length, errors, hasShinySprite(unknown), getPokemonSprite(unknown, 'front', true) === assetUrl('fallback.png')];
  });
  expect(result).toEqual([readCensus().species, [], false, true]);
});
