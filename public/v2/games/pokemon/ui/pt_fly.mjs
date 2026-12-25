// 공중날기 (HM02 Fly) on the stage: cut-in → the bird lifts the player away → black → landing.

import { assetUrl, el, getSpecies, isEggMon, monKey, monName } from './menu_kit.mjs';
import { lookOf } from '../engine/looks.mjs';
import { configOf } from '../engine/region.mjs';
import { getPokemonSprite, withLook } from './assets.mjs';

export const FLY_MS = Object.freeze({ cut: 800, rise: 650, dark: 120, land: 750, fade: 125 });
const SCENE_WAIT_MS = 500; // longest extra black while the destination's pictures load

/** The region's own flyer, for a party without one (`config.fallbackFlyKey`). */
export const fallbackFlyKey = (db) => String(configOf(db).fallbackFlyKey || '398');

/** Who flies: a party Pokémon that knows 공중날기, then a Flying type, then the region's own flyer. Eggs and fainted ones stay home. */
export function pickFlyMon(db, rs) {
  const able = (rs?.party || []).filter((m) => m && !isEggMon(m) && Number(m.hp ?? 1) > 0);
  const mon = able.find((m) => (m.moves || []).some((mv) => (typeof mv === 'string' ? mv : mv?.slug) === 'fly'))
    || able.find((m) => getSpecies(db, monKey(m))?.types?.includes('flying'))
    || { speciesKey: fallbackFlyKey(db), key: fallbackFlyKey(db) };
  const species = withLook(db, getSpecies(db, monKey(mon)), lookOf(db, mon));
  return { mon, species, nameKo: monName(db, mon) };
}

const ready = (img) => (img?.src ? img.decode().catch(() => {}) : Promise.resolve());

/**
 * Plays over `stageEl`. `onDark()` runs once, under full black, and must put the destination on the stage.
 * `short` = a plain 250ms fade (reduced motion). A tap on the stage jumps to the landing's end.
 * Returns `{ done, cancel }`: `done` resolves true at the end and false when cancelled; `onDark` has run either way.
 */
export function playFly(stageEl, { mon, species, nameKo = '', destNameKo = '', playerGender = 'male', short = false, onDark } = {}) {
  const timers = new Map();
  let over = false;
  let swapped = false;
  const swap = () => {
    if (swapped) return;
    swapped = true;
    onDark?.();
  };

  const front = el('img', { className: 'pk-fly-mon pk-px', alt: '', src: species ? getPokemonSprite(species, 'front', mon?.shiny === true) : '' });
  const bird = el('span', { className: 'pk-fly-bird', style: { backgroundImage: `url("${assetUrl('ui/fly/bird.png')}")` } });
  const head = el('img', { className: 'pk-fly-player pk-px', alt: '', src: assetUrl(`ui/map/head_${playerGender === 'female' ? 'female' : 'male'}.png`) });
  const shadow = el('span', { className: 'pk-fly-shadow' });
  const wind = el('span', { className: 'pk-fly-wind' }, Array.from({ length: 9 }, (_, i) => el('i', { style: { left: `${6 + i * 11}%`, height: `${18 + ((i * 7) % 4) * 9}%`, top: `${((i * 5) % 7) * 11}%` } })));
  const ring = el('span', { className: 'pk-fly-ring' });
  const flyer = el('span', { className: 'pk-fly-flyer' }, [bird]);
  const air = el('div', { className: 'pk-fly-air' }, [shadow, ring, wind, head, flyer]);
  const band = el('div', { className: 'pk-fly-band' }, [
    el('span', { className: 'pk-fly-lines is-far' }),
    el('span', { className: 'pk-fly-lines is-near' }),
    front,
    el('span', { className: 'pk-fly-glint' }),
  ]);
  const caption = el('div', { className: 'pk-fly-caption', text: `${nameKo}의 공중날기!` });
  const cover = el('div', { className: 'pk-fly-cover' });
  const root = el('div', {
    className: 'pk-fly',
    role: 'img',
    'aria-label': destNameKo ? `공중날기로 ${destNameKo} 가는 중` : '공중날기',
    dataset: { pkFlyPhase: short ? 'fade' : 'cut', pkFlyMode: short ? 'short' : 'full' },
  }, [air, cover, band, caption]);

  const phase = (name) => { root.dataset.pkFlyPhase = name; };
  /** The spot of the action: the player's mark on the map, or the middle of a scene without one. */
  const aim = () => {
    const box = stageEl.getBoundingClientRect();
    const mark = stageEl.querySelector('.pk-town-player')?.getBoundingClientRect();
    const on = mark?.width > 0;
    air.style.setProperty('--fly-x', `${on ? mark.left + mark.width / 2 - box.left : box.width / 2}px`);
    air.style.setProperty('--fly-y', `${on ? mark.top + mark.height / 2 - box.top : box.height * 0.55}px`);
    air.style.setProperty('--fly-head', `${on ? mark.width : 32}px`);
  };
  /** Full black from this frame on: on a busy device the timer can run out before the cover's own fade does. */
  const blackout = () => cover.getAnimations().forEach((a) => a.finish());
  const play = (node, frames, duration, opts = {}) => node.animate(frames, { duration, fill: 'both', ...opts });
  /** Resolves true after `ms`, false when the flight is over early. */
  const wait = (ms) => new Promise((resolve) => {
    if (over) {
      resolve(false);
      return;
    }
    const id = setTimeout(() => {
      timers.delete(id);
      resolve(!over);
    }, ms);
    timers.set(id, resolve);
  });

  let finish;
  const done = new Promise((resolve) => {
    finish = (played) => {
      if (over) return;
      over = true;
      for (const [id, release] of timers) {
        clearTimeout(id);
        release(false);
      }
      timers.clear();
      swap();
      root.remove();
      resolve(played);
    };
  });

  /** Destination pictures loaded (or `SCENE_WAIT_MS` passed), at least `ms` of black. */
  const sceneReady = (ms) => Promise.all([
    wait(ms),
    Promise.race([
      wait(SCENE_WAIT_MS),
      Promise.all([...stageEl.querySelectorAll('img')].filter((img) => img.src && !root.contains(img) && !img.closest('[hidden]')).map(ready)),
    ]),
  ]).then(() => !over);

  async function runShort() {
    band.hidden = caption.hidden = air.hidden = true;
    play(cover, [{ opacity: 0 }, { opacity: 1 }], FLY_MS.fade);
    if (!(await wait(FLY_MS.fade))) return;
    blackout();
    swap();
    play(cover, [{ opacity: 1 }, { opacity: 0 }], FLY_MS.fade);
    if (await wait(FLY_MS.fade)) finish(true);
  }

  async function runFull() {
    air.hidden = true;
    // 1. Cut-in: the band opens, the flyer rushes in from the right, holds with a glint, leaves to the left.
    play(cover, [{ opacity: 0 }, { opacity: 0.72, offset: 0.14 }, { opacity: 0.72, offset: 0.86 }, { opacity: 0 }], FLY_MS.cut);
    play(band, [
      { clipPath: 'inset(50% 0)' }, { clipPath: 'inset(0 0)', offset: 0.14 }, { clipPath: 'inset(0 0)', offset: 0.88 }, { clipPath: 'inset(50% 0)' },
    ], FLY_MS.cut);
    play(front, [
      { transform: 'translate(-50%, -50%) translateX(320px)', easing: 'cubic-bezier(.1,.8,.3,1)' },
      { transform: 'translate(-50%, -50%) translateX(8px)', offset: 0.32 },
      { transform: 'translate(-50%, -50%) translateX(-8px)', offset: 0.74, easing: 'cubic-bezier(.7,0,.9,.4)' },
      { transform: 'translate(-50%, -50%) translateX(-420px)' },
    ], FLY_MS.cut);
    play(front, [
      { filter: 'brightness(1)', offset: 0 }, { filter: 'brightness(1)', offset: 0.3 }, { filter: 'brightness(2.6)', offset: 0.36 }, { filter: 'brightness(1)', offset: 0.46 }, { filter: 'brightness(1)' },
    ], FLY_MS.cut);
    play(band.querySelector('.pk-fly-glint'), [
      { opacity: 0, transform: 'translate(-50%, -50%) scale(0.3)', offset: 0 }, { opacity: 0, transform: 'translate(-50%, -50%) scale(0.3)', offset: 0.32 },
      { opacity: 1, transform: 'translate(-50%, -50%) scale(1)', offset: 0.4 }, { opacity: 0, transform: 'translate(-50%, -50%) scale(1.4) rotate(45deg)', offset: 0.52 }, { opacity: 0 },
    ], FLY_MS.cut);
    play(caption, [{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none', offset: 0.16 }, { opacity: 1, transform: 'none', offset: 0.88 }, { opacity: 0, transform: 'none' }], FLY_MS.cut);
    if (!(await wait(FLY_MS.cut))) return;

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
    blackout();
    phase('dark');
    swap();
    if (over || !(await sceneReady(FLY_MS.dark))) return;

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

  if (!stageEl?.isConnected || typeof root.animate !== 'function') {
    finish(true);
  } else {
    root.addEventListener('click', (e) => {
      e.stopPropagation();
      finish(true);
    });
    if (short) {
      stageEl.append(root);
      runShort();
    } else {
      // The pictures are decoded first, so no part flies in blank.
      const art = new Image();
      art.src = assetUrl('ui/fly/bird.png');
      root.style.visibility = 'hidden';
      stageEl.append(root);
      Promise.race([Promise.all([front, head, art].map(ready)), wait(SCENE_WAIT_MS)]).then(() => {
        if (over) return;
        root.style.visibility = '';
        runFull();
      });
    }
  }
  return { done, cancel: () => finish(false) };
}
