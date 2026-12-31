// 공중날기 (HM02 Fly) on the stage: cut-in → the bird lifts the player away → black → landing.

import { loadImage } from './assets.mjs';
import { assetUrl, el } from './menu_kit.mjs';
import { configOf, playerArt } from '../engine/region.mjs';
import { pickFieldMon, playShow } from './stage_show.mjs';

export const FLY_MS = Object.freeze({ rise: 650, land: 750 });

/** The region's own flyer, for a party without one (`config.fallbackFlyKey`). */
export const fallbackFlyKey = (db) => String(configOf(db).fallbackFlyKey || '398');

/** Who flies: a party Pokémon that knows 공중날기, else the region's own flyer. */
export const pickFlyMon = (db, rs) => pickFieldMon(db, rs, 'fly', fallbackFlyKey(db));

/**
 * Plays over `stageEl` (`playShow`): cut-in, take-off, black, landing. `onDark()` puts the destination on the stage. `head` = the player's
 * on the map. `short` = a plain fade.
 */
export function playFly(stageEl, { mon, species, nameKo = '', destNameKo = '', head: headArt = playerArt(null, 'male', 'head'), short = false, onDark } = {}) {
  const birdArt = assetUrl('ui/fly/bird.png');
  const bird = el('span', { className: 'pk-fly-bird', style: { backgroundImage: `url("${birdArt}")` } });
  const head = el('img', { className: 'pk-fly-player pk-px', alt: '', src: assetUrl(headArt) });
  const shadow = el('span', { className: 'pk-fly-shadow' });
  const wind = el('span', { className: 'pk-fly-wind' }, Array.from({ length: 9 }, (_, i) => el('i', { style: { left: `${6 + i * 11}%`, height: `${18 + ((i * 7) % 4) * 9}%`, top: `${((i * 5) % 7) * 11}%` } })));
  const ring = el('span', { className: 'pk-fly-ring' });
  const flyer = el('span', { className: 'pk-fly-flyer' }, [bird]);
  const air = el('div', { className: 'pk-fly-air' }, [shadow, ring, wind, head, flyer]);

  /** The spot of the action: the player's mark on the map, or the middle of a scene without one. */
  const aim = () => {
    const box = stageEl.getBoundingClientRect();
    const mark = stageEl.querySelector('.pk-town-player')?.getBoundingClientRect();
    const on = mark?.width > 0;
    air.style.setProperty('--fly-x', `${on ? mark.left + mark.width / 2 - box.left : box.width / 2}px`);
    air.style.setProperty('--fly-y', `${on ? mark.top + mark.height / 2 - box.top : box.height * 0.55}px`);
    air.style.setProperty('--fly-head', `${on ? mark.width : 32}px`);
  };

  async function full({ cover, band, caption, phase, play, wait, cutIn, goDark, finish }) {
    air.hidden = true;
    // 1. Cut-in.
    if (!(await cutIn())) return;

    // 2. Take-off: down from the upper left to the player, then straight up with them.
    aim();
    phase('rise');
    band.hidden = caption.hidden = true;
    air.hidden = false;
    ring.hidden = true;
    const GRAB = 0.46;
    play(flyer, [
      { transform: 'translate(-260px, -230px)', easing: 'cubic-bezier(.3,.1,.5,1)' },
      { transform: 'translate(0, -38px)', offset: GRAB },
      { transform: 'translate(0, -34px)', offset: GRAB + 0.1, easing: 'cubic-bezier(.6,0,.9,.5)' },
      { transform: 'translate(0, -420px)' },
    ], FLY_MS.rise);
    play(head, [
      { transform: 'translate(0, 0)', offset: 0 }, { transform: 'translate(0, 0)', offset: GRAB + 0.1, easing: 'cubic-bezier(.6,0,.9,.5)' }, { transform: 'translate(0, -386px)' },
    ], FLY_MS.rise);
    play(shadow, [{ transform: 'scale(1)', opacity: 0.5 }, { transform: 'scale(1.25)', opacity: 0.6, offset: GRAB + 0.1 }, { transform: 'scale(0.2)', opacity: 0 }], FLY_MS.rise);
    play(wind, [{ opacity: 0, transform: 'translateY(-10%)', offset: 0 }, { opacity: 0, transform: 'translateY(-10%)', offset: GRAB }, { opacity: 0.9, transform: 'translateY(30%)', offset: 0.75 }, { opacity: 0, transform: 'translateY(90%)' }], FLY_MS.rise);
    play(cover, [{ opacity: 0 }, { opacity: 0, offset: 0.68 }, { opacity: 1 }], FLY_MS.rise);
    if (!(await wait(FLY_MS.rise))) return;

    // 3. Black: the destination is put on the stage underneath.
    if (!(await goDark())) return;

    // 4. Landing: straight down, a gust on touch-down, then the bird leaves to the upper right.
    aim();
    phase('land');
    ring.hidden = false;
    const DOWN = 0.48;
    play(cover, [{ opacity: 1 }, { opacity: 0, offset: 0.3 }, { opacity: 0 }], FLY_MS.land);
    play(flyer, [
      { transform: 'translate(0, -420px)', easing: 'cubic-bezier(.1,.6,.4,1)' },
      { transform: 'translate(0, -36px)', offset: DOWN },
      { transform: 'translate(0, -42px)', offset: DOWN + 0.12, easing: 'cubic-bezier(.5,0,.9,.5)' },
      { transform: 'translate(400px, -430px)' },
    ], FLY_MS.land);
    play(head, [
      { transform: 'translate(0, -384px)', easing: 'cubic-bezier(.1,.6,.4,1)' }, { transform: 'translate(0, 0)', offset: DOWN },
      { transform: 'translate(0, -4px)', offset: DOWN + 0.08 }, { transform: 'translate(0, 0)', offset: DOWN + 0.16 }, { transform: 'translate(0, 0)' },
    ], FLY_MS.land);
    play(shadow, [{ transform: 'scale(0.2)', opacity: 0 }, { transform: 'scale(1.25)', opacity: 0.6, offset: DOWN }, { transform: 'scale(0.8)', opacity: 0.5 }], FLY_MS.land);
    play(ring, [{ opacity: 0, transform: 'scale(0.3)', offset: 0 }, { opacity: 0, transform: 'scale(0.3)', offset: DOWN - 0.02 }, { opacity: 1, transform: 'scale(0.6)', offset: DOWN + 0.04 }, { opacity: 0, transform: 'scale(2.1)', offset: 0.86 }, { opacity: 0 }], FLY_MS.land);
    play(wind, [{ opacity: 0.9, transform: 'translateY(60%) scaleY(-1)' }, { opacity: 0, transform: 'translateY(-40%) scaleY(-1)', offset: DOWN }, { opacity: 0 }], FLY_MS.land);
    if (await wait(FLY_MS.land)) finish(true);
  }

  const art = loadImage(birdArt);
  return playShow(stageEl, {
    mon, species, text: `${nameKo}의 공중날기!`, label: destNameKo ? `공중날기로 ${destNameKo} 가는 중` : '공중날기', parts: [air], art: [head, art], short, onDark, full,
  });
}
