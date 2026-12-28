/** The picture of a road on the stage: `road_paint.mjs` on an `<img>`, so that the change of scene can fade it like any other picture. */
import { el } from './assets.mjs';
import { H, W, paintRoad } from './road_paint.mjs';

/** `view(recipe, sky, name)` → the element for `showTownScene({ view })`; the same place at the same hour is painted once. */
export function createRoadScene() {
  let shown = '';
  let picture = null;
  return function view(recipe, sky, name) {
    const key = `${sky}|${name}|${recipe}`;
    if (key !== shown) {
      const canvas = el('canvas', { width: W, height: H });
      canvas.getContext('2d').putImageData(new ImageData(paintRoad(recipe, sky, name), W, H), 0, 0);
      shown = key;
      picture = el('img', { class: 'pk-road-view', src: canvas.toDataURL(), alt: '', draggable: 'false' });
    }
    return picture;
  };
}
