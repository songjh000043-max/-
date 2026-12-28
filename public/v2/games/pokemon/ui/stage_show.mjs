// A short sequence over the stage: cut-in of a Pokémon → its scene → black, under which the place is drawn anew. 공중날기 and the field moves.

import { el, getSpecies, isEggMon, monKey, monName } from './menu_kit.mjs';
import { lookOf } from '../engine/looks.mjs';
import { getPokemonSprite, withLook } from './assets.mjs';

export const SHOW_MS = Object.freeze({ cut: 800, dark: 120, fade: 125 });
export const SCENE_WAIT_MS = 500; // longest extra wait for pictures

export const ready = (img) => (img?.src ? img.decode().catch(() => {}) : Promise.resolve());

/** Who uses the move `slug` outside a battle: a party Pokémon that knows it, else `fallbackKey`. Eggs and fainted ones stay out of it. */
export function pickFieldMon(db, rs, slug, fallbackKey) {
  const knows = (m) => (m.moves || []).some((mv) => (typeof mv === 'string' ? mv : mv?.slug) === slug);
  const mon = (rs?.party || []).find((m) => m && !isEggMon(m) && Number(m.hp ?? 1) > 0 && knows(m)) || { speciesKey: fallbackKey, key: fallbackKey };
  return { mon, species: withLook(db, getSpecies(db, monKey(mon)), lookOf(db, mon)), nameKo: monName(db, mon) };
}

/**
 * Plays over `stageEl`. `text` = the line under the cut-in, `label` = the sequence for a screen reader, `parts` = the scene (below the
 * black cover), `art` = pictures that have to be there before it starts, `full(show)` = the whole sequence.
 * `onDark()` runs once, under full black, and must put the next place on the stage. `short` = a plain 250ms fade instead of `full`.
 * A tap jumps to the end. Returns `{ done, cancel }`: `done` resolves true at the end and false when cancelled; `onDark` has run either way.
 */
export function playShow(stageEl, { cls = '', mon, species, text = '', label = text, parts = [], art = [], short = false, onDark, full }) {
  const timers = new Map();
  let over = false;
  let swapped = false;
  const swap = () => {
    if (swapped) return;
    swapped = true;
    onDark?.();
  };

  const front = el('img', { className: 'pk-fly-mon pk-px', alt: '', src: species ? getPokemonSprite(species, 'front', mon?.shiny === true) : '' });
  const band = el('div', { className: 'pk-fly-band' }, [
    el('span', { className: 'pk-fly-lines is-far' }),
    el('span', { className: 'pk-fly-lines is-near' }),
    front,
    el('span', { className: 'pk-fly-glint' }),
  ]);
  const caption = el('div', { className: 'pk-fly-caption', text });
  const cover = el('div', { className: 'pk-fly-cover' });
  const root = el('div', {
    className: `pk-fly ${cls}`.trim(),
    role: 'img',
    'aria-label': label,
    dataset: { pkFlyPhase: short ? 'fade' : 'cut', pkFlyMode: short ? 'short' : 'full' },
  }, [...parts, cover, band, caption]);

  const phase = (name) => { root.dataset.pkFlyPhase = name; };
  /** Full black from this frame on: on a busy device the timer can run out before the cover's own fade does. */
  const blackout = () => cover.getAnimations().forEach((a) => a.finish());
  const play = (node, frames, duration, opts = {}) => node.animate(frames, { duration, fill: 'both', ...opts });
  /** Resolves true after `ms`, false when the sequence is over early. */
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

  /** The band opens, the Pokémon rushes in from the right, holds with a glint, leaves to the left. `dim` = how black it is behind the band; 1 stays black. */
  function cutIn(dim = 0.72) {
    play(cover, [{ opacity: 0 }, { opacity: dim, offset: 0.14 }, { opacity: dim, offset: 0.86 }, { opacity: dim < 1 ? 0 : 1 }], SHOW_MS.cut);
    play(band, [
      { clipPath: 'inset(50% 0)' }, { clipPath: 'inset(0 0)', offset: 0.14 }, { clipPath: 'inset(0 0)', offset: 0.88 }, { clipPath: 'inset(50% 0)' },
    ], SHOW_MS.cut);
    play(front, [
      { transform: 'translate(-50%, -50%) translateX(320px)', easing: 'cubic-bezier(.1,.8,.3,1)' },
      { transform: 'translate(-50%, -50%) translateX(8px)', offset: 0.32 },
      { transform: 'translate(-50%, -50%) translateX(-8px)', offset: 0.74, easing: 'cubic-bezier(.7,0,.9,.4)' },
      { transform: 'translate(-50%, -50%) translateX(-420px)' },
    ], SHOW_MS.cut);
    play(front, [
      { filter: 'brightness(1)', offset: 0 }, { filter: 'brightness(1)', offset: 0.3 }, { filter: 'brightness(2.6)', offset: 0.36 }, { filter: 'brightness(1)', offset: 0.46 }, { filter: 'brightness(1)' },
    ], SHOW_MS.cut);
    play(band.querySelector('.pk-fly-glint'), [
      { opacity: 0, transform: 'translate(-50%, -50%) scale(0.3)', offset: 0 }, { opacity: 0, transform: 'translate(-50%, -50%) scale(0.3)', offset: 0.32 },
      { opacity: 1, transform: 'translate(-50%, -50%) scale(1)', offset: 0.4 }, { opacity: 0, transform: 'translate(-50%, -50%) scale(1.4) rotate(45deg)', offset: 0.52 }, { opacity: 0 },
    ], SHOW_MS.cut);
    play(caption, [{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none', offset: 0.16 }, { opacity: 1, transform: 'none', offset: 0.88 }, { opacity: 0, transform: 'none' }], SHOW_MS.cut);
    return wait(SHOW_MS.cut);
  }

  /** Full black: the next place is put on the stage underneath, and its pictures get up to `SCENE_WAIT_MS` to load. False = over. */
  async function goDark() {
    blackout();
    phase('dark');
    swap();
    if (over) return false;
    const pictures = [...stageEl.querySelectorAll('img')].filter((img) => img.src && !root.contains(img) && !img.closest('[hidden]'));
    await Promise.all([wait(SHOW_MS.dark), Promise.race([wait(SCENE_WAIT_MS), Promise.all(pictures.map(ready))])]);
    return !over;
  }

  /** The cover alone, from what is on the stage to the next place. */
  async function fade() {
    for (const node of [band, caption, ...parts]) node.hidden = true;
    play(cover, [{ opacity: 0 }, { opacity: 1 }], SHOW_MS.fade);
    if (!(await wait(SHOW_MS.fade))) return;
    blackout();
    swap();
    play(cover, [{ opacity: 1 }, { opacity: 0 }], SHOW_MS.fade);
    if (await wait(SHOW_MS.fade)) finish(true);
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
      fade();
    } else {
      // The pictures are decoded first, so no part comes in blank.
      root.style.visibility = 'hidden';
      stageEl.append(root);
      Promise.race([Promise.all([front, ...art].map(ready)), wait(SCENE_WAIT_MS)]).then(() => {
        if (over) return;
        root.style.visibility = '';
        full({ root, cover, band, caption, phase, play, wait, cutIn, goDark, finish, over: () => over });
      });
    }
  }
  return { done, cancel: () => finish(false) };
}
