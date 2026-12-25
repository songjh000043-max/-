/** Amity Square north of Hearthome: pick a cute Pokémon, walk it past the five spots (engine/amity.mjs). */
import { amityBlock, amitySpots, walkAmity } from '../engine/amity.mjs';
import { timedArt } from '../engine/clock.mjs';
import { withJosa } from '../engine/josa.mjs';
import { assetUrl, el, facilityPartyPicker, facilityShell, getItem, getSpecies, itemImg, monSprite } from './menus.mjs';
import { menuFastAnim } from './menu_kit.mjs';
import { discIcon } from './pt_bag.mjs';
import { ptButton, ptMenu, ptSay } from './pt_kit.mjs';

const ID = 'amity_square';

function ensureStyle() {
  if (document.getElementById('pk-amity-style')) return;
  const R = '.game-host[data-game="pokemon"]';
  const style = document.createElement('style');
  style.id = 'pk-amity-style';
  style.textContent = `
${R} .pk-amity { display: grid; gap: 8px; min-width: 0; }
${R} .pk-amity-field { position: relative; height: 192px; overflow: hidden; border: 4px solid #283038; background: 50% 50% / cover; image-rendering: pixelated; }
${R} .pk-amity-spot { position: absolute; bottom: 14px; width: 40px; height: 40px; margin-left: -20px; display: grid; place-items: end center; }
${R} .pk-amity-spot::before { content: ""; position: absolute; inset: auto 0 0; height: 8px; background: #5a9c3a; clip-path: polygon(8px 0, calc(100% - 8px) 0, 100% 50%, calc(100% - 8px) 100%, 8px 100%, 0 50%); }
${R} .pk-amity-spot > img { position: relative; width: 24px; height: 24px; }
${R} .pk-amity-mon { position: absolute; bottom: -2px; width: 96px; height: 96px; margin-left: -48px; transition: left 700ms steps(14); }
${R} .pk-amity-mon > * { width: 96px; height: 96px; object-fit: contain; object-position: 50% 100%; }
/* Held up over the Pokémon that found it, once it has got there */
${R} .pk-amity-found { position: absolute; left: clamp(28px, var(--x), calc(100% - 28px)); top: 12px; display: grid; place-items: center; width: 56px; height: 56px; margin-left: -28px; box-sizing: border-box; border: 4px solid #283038; background: #fff; }
${R} .pk-amity-found.is-late { animation: pk-amity-found 0s 700ms backwards; }
@keyframes pk-amity-found { from { visibility: hidden; } }
${R} .pk-fx-top[hidden] { display: none; }
${R} .pk-amity .pk-ptp-menu { position: static; width: 100%; max-width: none; }
${R} .pk-amity .pk-ptp-say { position: static; width: 100%; max-width: none; min-height: 56px; }
@container pk-modal (max-width: 350px) { ${R} .pk-amity-field { height: 126px; } }
@media (prefers-reduced-motion: reduce) { ${R} .pk-amity-mon { transition: none; } ${R} .pk-amity-found.is-late { animation: none; } }
`;
  document.head.append(style);
}

export function createAmityFeature(ctx) {
  const { db } = ctx;
  const place = db.world.amitySquare;

  function open() {
    ensureStyle();
    const rs = ctx.rs();
    let mon = null;
    let at = place.spots[0].id;
    let found = null;
    let text = '';
    const shell = facilityShell(rs, {
      name: 'amity', title: place.nameKo, subtitle: '연고시티', npc: 'amity',
      line: '귀여운 포켓몬과 함께 산책하는 광장이에요. 누구와 들어가시겠어요?', money: false, onClose: ctx.closeModal,
    });

    // The guide stands at the gate: inside there is only the Pokémon.
    const atGate = (on) => { shell.panel.querySelector('.pk-fx-top').hidden = !on; };
    const names = [...new Set(place.allowed.map((key) => getSpecies(db, key)?.nameKo).filter(Boolean))];
    function paintPick() {
      atGate(true);
      shell.content.replaceChildren(
        facilityPartyPicker(db, rs, {
          check: (m) => {
            const reason = amityBlock(db, m);
            return { ok: !reason, label: reason ? (reason.includes('기절') ? reason : '못 들어가요') : '산책한다' };
          },
          onPick: (idx) => {
            mon = rs.party[idx];
            at = place.spots[0].id;
            found = null;
            text = `${withJosa(mon.nickname, '과', '와')} 함께 ${withJosa(place.nameKo, '으로', '로')} 들어왔다! 어디로 가 볼까?`;
            paintWalk();
            shell.content.querySelector('[data-pk-amity-spot]').focus({ preventScroll: true });
          },
        }),
        el('p', { className: 'pk-fac-note pk-fx-note', style: { margin: '0' }, dataset: { pkAmity: 'rule' }, text: `들어갈 수 있는 포켓몬 · ${names.join(', ')}` }),
      );
    }

    function paintWalk({ moved = false } = {}) {
      atGate(false);
      const spots = amitySpots(db, rs);
      const sprite = el('div', { className: 'pk-amity-mon', style: { left: `${spots.find((s) => s.id === at).x}%` } }, [monSprite(db, mon, 'front', 96)]);
      const field = el('div', { className: 'pk-amity-field', 'aria-hidden': 'true', style: { backgroundImage: `url("${assetUrl(timedArt('bg/plain_day.png'))}")` } }, [
        ...spots.map((s) => el('span', { className: 'pk-amity-spot', style: { left: `${s.x}%` } }, [s.left ? itemImg(getItem(db, 'poke-ball'), 24) : null])),
        sprite,
        found ? el('span', { className: `pk-amity-found ${moved ? 'is-late' : ''}`.trim() }, [found.slug.startsWith('tm-') ? discIcon(db.moves[found.slug.slice(3)].type) : itemImg(getItem(db, found.slug), 40)]) : null,
      ]);
      field.style.setProperty('--x', `${spots.find((s) => s.id === at).x}%`);
      const menu = ptMenu('산책할 곳', spots.map((s) => [
        s.nameKo,
        { dataset: { pkAmitySpot: s.id }, onClick: () => walk(s.id) },
        s.left ? { tail: '무언가 떨어져 있다' } : undefined,
      ]));
      shell.content.replaceChildren(el('div', { className: 'pk-amity' }, [
        field,
        ptSay(text, { dataset: { pkAmity: 'say' } }),
        menu,
        ptButton('다른 포켓몬과 산책한다', { tone: 'quiet', cls: 'pk-fx-wide', dataset: { pkAmity: 'back' }, onClick: paintPick }),
      ]));
      return sprite;
    }

    function walk(id) {
      const from = amitySpots(db, rs).find((s) => s.id === at).x;
      const res = walkAmity(db, rs, mon, id);
      if (!res.ok) {
        shell.notice(res.reason, true);
        return;
      }
      at = id;
      found = res.found;
      text = res.msg;
      const sprite = paintWalk({ moved: from !== res.spot.x && !menuFastAnim() });
      if (from !== res.spot.x) {
        sprite.style.left = `${from}%`;
        sprite.getBoundingClientRect(); // starts the walk from the old spot
        sprite.style.left = `${res.spot.x}%`;
      }
      shell.content.querySelector(`[data-pk-amity-spot="${id}"]`)?.focus({ preventScroll: true });
      if (found) ctx.persist();
    }

    paintPick();
    ctx.openModal(shell.backdrop);
  }

  return {
    kind: 'amity',
    facilities: [ID],
    open: () => { if (!ctx.isBusy()) open(); },
  };
}
