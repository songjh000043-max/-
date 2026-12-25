/** The houses where somebody gives a Pokémon away (`world.gifts[].facility`): a button for each that is there (engine/gifts.mjs). */
import { giftOffer } from '../engine/gifts.mjs';
import { isNamedFacility } from './battle_controls.mjs';
import { renderGiftModal } from './menus.mjs';

export function createGiftsFeature(ctx) {
  const { db } = ctx;
  const offerAt = (rs, id) => giftOffer(db, ctx.world(), rs, id);
  return {
    kind: 'gifts',
    opens: (id) => !isNamedFacility(id) && Boolean(offerAt(ctx.rs(), id)),
    quick(rs) {
      const ids = (ctx.townHere(rs)?.facilities || []).filter((id) => !isNamedFacility(id));
      return ids.flatMap((id) => {
        const offer = offerAt(rs, id);
        return offer ? [{ id, label: `${offer.last.titleKo}${offer.open.length ? ' · 선물' : ''}`, sub: '이야기하기' }] : [];
      });
    },
    open(id) {
      if (ctx.isBusy()) return;
      ctx.openModal(renderGiftModal(db, ctx.rs(), offerAt(ctx.rs(), id), {
        onChange: () => {
          ctx.persist();
          ctx.updateHeader();
        },
        onClose: () => {
          ctx.closeModal();
          ctx.renderCurrentView({ instant: true });
        },
      }));
    },
  };
}
