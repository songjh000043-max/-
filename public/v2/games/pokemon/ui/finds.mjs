/** Items lying about and hidden ones of the place on screen (engine/finds.mjs): the list, and looking around where nobody walks a road. */
import { countFinds, lookAround } from '../engine/finds.mjs';
import { withJosa } from '../engine/josa.mjs';
import { getStage, getTownForStage, isRoadStage, isStageCleared } from '../engine/story.mjs';
import { itemChips } from './battle_controls.mjs';
import { el, facilityShell, getItem, itemImg } from './menus.mjs';
import { getPlayerGender, getPlayerName } from './menu_kit.mjs';
import { discIcon } from './pt_bag.mjs';
import { ptButton } from './pt_kit.mjs';

const ID = 'finds';

function ensureStyle() {
  if (document.getElementById('pk-finds-style')) return;
  const R = '.game-host[data-game="pokemon"]';
  const style = document.createElement('style');
  style.id = 'pk-finds-style';
  style.textContent = `
${R} .pk-fnd { display: grid; gap: 8px; min-width: 0; }
${R} .pk-fnd-got { display: grid; justify-items: center; gap: 2px; padding: 8px 14px 10px; text-align: center; }
${R} .pk-fnd-got img { image-rendering: pixelated; }
${R} .pk-fnd-act { display: flex; justify-content: center; }
${R} .pk-fnd-list { display: grid; gap: 10px; padding: 10px 14px; min-width: 0; }
${R} .pk-fnd-place { display: grid; gap: 2px; min-width: 0; }
${R} .pk-fnd-place > strong { font-size: 14px; }
${R} .pk-fnd-place > small { font-size: 13px; color: #58606a; }
${R} .pk-fnd .pk-road-items { flex-wrap: wrap; gap: 2px 14px; }
${R} .pk-fnd .pk-road-item.is-missing { color: #58606a; }
`;
  document.head.append(style);
}

export function createFindsFeature(ctx) {
  const { db } = ctx;

  /** The place on screen: `{ id, nameKo, road }`. On a road the items turn up while walking it, elsewhere the player looks around. */
  function placeHere(rs) {
    const town = rs.currentFlyId ? ctx.world().towns.find((t) => t.mapId === rs.currentFlyId) : getTownForStage(ctx.world(), rs.stageId);
    if (town) return { id: town.id, nameKo: town.nameKo, road: false };
    const stage = getStage(db, rs.stageId);
    if (!stage) return null;
    const road = isRoadStage(stage);
    return road || isStageCleared(db, rs, stage.id) ? { id: stage.id, nameKo: stage.locationKo || stage.nameKo, road } : null;
  }

  const count = (rs, here) => countFinds(ctx.world(), rs, here.id, db);
  const totalKo = (c) => `찾은 도구 ${c.fieldDone + c.hiddenDone}/${c.items.length}`;
  const icon = (slug) => (slug.startsWith('tm-') ? discIcon(db.moves[slug.slice(3)].type) : itemImg(getItem(db, slug), 40));

  /** One block for each part of the place, in the order it is walked. */
  function list(c) {
    const parts = [...new Set(c.items.map((it) => it.labelKo))];
    return el('div', { className: 'pk-fnd-list pk-pt-win' }, parts.map((labelKo) => {
      const items = c.items.filter((it) => it.labelKo === labelKo);
      return el('div', { className: 'pk-fnd-place', dataset: { pkFindsPlace: labelKo } }, [
        el('strong', { text: labelKo }),
        itemChips({ items: items.map((it) => ({ ...it, labelKo: '' })) }, { label: `${labelKo}의 도구` }),
        ...[...new Set(items.map((it) => it.lockKo).filter(Boolean))].map((ko) => {
          const n = items.filter((it) => it.lockKo === ko).length;
          return el('small', { text: `${n}개는 ${ko}` });
        }),
      ]);
    }));
  }

  function open() {
    if (ctx.isBusy()) return;
    const rs = ctx.rs();
    const here = placeHere(rs);
    if (!here || !count(rs, here).items.length) return;
    ensureStyle();
    const shell = facilityShell(rs, {
      name: ID,
      title: here.road ? '찾은 도구' : '도구 찾기',
      subtitle: here.nameKo,
      who: [`trainers/player_${getPlayerGender(rs) === 'female' ? 'female' : 'male'}_front.png`, getPlayerName(rs)],
      money: false,
      onClose: () => { ctx.closeModal(); ctx.renderCurrentView({ instant: true }); },
    });
    const body = el('div', { className: 'pk-fnd' });
    shell.content.append(body);
    const paint = (got = null) => {
      const c = count(rs, here);
      if (here.road) {
        shell.say(c.allDone ? '이 길의 도구는 모두 찾았다!' : '길에 떨어진 도구는 트레이너를 이기고 나아가면, 숨은 도구는 야생 포켓몬을 이기다 보면 눈에 띌 것 같다.');
      } else if (c.missing.open) shell.say(got ? '더 있을지도 모른다. 조금 더 살펴볼까?' : '여기저기 둘러보면 무언가 떨어져 있을 것 같다!');
      else shell.say(c.allDone ? '이곳의 도구는 모두 찾았다!' : '지금 갈 수 있는 곳은 모두 살펴보았다.');
      body.replaceChildren(...[
        got && el('div', { className: 'pk-fnd-got pk-pt-win', role: 'status', dataset: { pkFound: got.slug } }, [
          icon(got.slug),
          el('strong', { text: `${got.hidden ? '숨겨진 ' : ''}${withJosa(`${got.nameKo}${got.qty > 1 ? ` ${got.qty}개` : ''}`, '을', '를')} 찾았다!` }),
        ]),
        !here.road && c.missing.open ? el('div', { className: 'pk-fnd-act' }, [
          ptButton('주위를 살펴본다', { tone: 'main', dataset: { pkFinds: 'look' }, onClick: () => {
            const item = lookAround(db, ctx.world(), rs, here.id);
            if (!item) return;
            paint(item);
            ctx.persist();
            body.querySelector('[data-pk-finds="look"]')?.focus({ preventScroll: true });
          } }),
        ]) : null,
        list(c),
      ].filter(Boolean));
    };
    paint();
    ctx.openModal(shell.backdrop);
  }

  return {
    kind: ID,
    facilities: [ID],
    quick(rs) {
      const here = placeHere(rs);
      if (!here || here.road) return []; // the road's own count opens the list
      const c = count(rs, here);
      if (!c.items.length || c.allDone) return [];
      return [{ id: ID, label: '도구 찾기', sub: c.missing.open ? totalKo(c) : c.items.find((it) => it.lockKo).lockKo }];
    },
    open,
  };
}
