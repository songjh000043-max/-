/**
 * Items lying about and hidden ones of the place on screen (engine/finds.mjs): the list, and one button that finds the next of them for a
 * study point. It is the Dowsing Machine for whoever has it; without it only what lies about is found.
 */
import { countFinds, DOWSER, dropDowsingElsewhere, hasDowser, inReach, lookAround } from '../engine/finds.mjs';
import { withJosa } from '../engine/josa.mjs';
import { configOf, playerArt } from '../engine/region.mjs';
import { formatStoryText, getStage, getTownForStage, isRoadStage, isStageCleared } from '../engine/story.mjs';
import { assetUrl } from './assets.mjs';
import { itemChips } from './battle_controls.mjs';
import { el, facilityShell, getItem, itemImg } from './menus.mjs';
import { getPlayerGender, getPlayerName } from './menu_kit.mjs';
import { discIcon } from './pt_bag.mjs';
import { facGot, ptCoin } from './pt_fac.mjs';
import { ptButton } from './pt_kit.mjs';

const ID = 'finds';

function ensureStyle() {
  if (document.getElementById('pk-finds-style')) return;
  const R = '.game-host[data-game="pokemon"]';
  const style = document.createElement('style');
  style.id = 'pk-finds-style';
  style.textContent = `
${R} .pk-fnd { display: grid; grid-template-columns: minmax(0, 1fr); gap: 8px; min-width: 0; }
${R} .pk-fnd-act { display: grid; grid-template-columns: minmax(0, 1fr); gap: 6px; }
${R} .pk-fnd-look { display: flex; align-items: center; justify-content: center; gap: 10px; min-height: 56px; }
${R} .pk-fnd-look img { flex: none; width: 32px; height: 32px; object-fit: contain; image-rendering: pixelated; }
${R} .pk-fnd-look:disabled img { opacity: .5; }
${R} .pk-fnd-look > span { display: grid; justify-items: center; gap: 1px; min-width: 0; }
${R} .pk-fnd-look small { font-size: 13px; font-weight: 700; }
${R} .pk-fnd-note { margin: 0; padding: 6px 12px; font-size: 13px; line-height: 1.35; color: #283038; text-align: center; word-break: keep-all; text-wrap: balance; }
${R} .pk-fnd-list { display: grid; align-content: start; gap: 10px; box-sizing: border-box; padding: 10px 14px; min-width: 0; }
${R} .pk-fnd-place { display: grid; gap: 2px; min-width: 0; }
${R} .pk-fnd-place > strong { font-size: 14px; }
${R} .pk-fnd-place > small { font-size: 13px; color: #58606a; }
${R} .pk-fnd .pk-road-items { flex-wrap: wrap; gap: 2px 14px; }
${R} .pk-fnd .pk-road-item.is-missing { color: #58606a; }
${R} .pk-fnd .pk-road-item-tag { font-size: 12px; }
${R} .pk-fnd .pk-road-item.is-hidden-item.is-missing::before { content: ""; flex: none; width: 20px; height: 20px; background: url("${assetUrl('items/dowsing-machine.png')}") 50% 50% / contain no-repeat; image-rendering: pixelated; filter: grayscale(1); }
`;
  document.head.append(style);
}

export function createFindsFeature(ctx) {
  const { db } = ctx;

  /** The place on screen: `{ id, nameKo, road }`. On a road items also turn up while walking it. */
  function placeHere(rs) {
    const town = rs.currentFlyId ? ctx.world().towns.find((t) => t.mapId === rs.currentFlyId) : getTownForStage(ctx.world(), rs.stageId);
    if (town) return { id: town.id, nameKo: town.nameKo, road: false };
    const stage = getStage(db, rs.stageId);
    if (!stage) return null;
    const road = isRoadStage(stage);
    // Nothing is picked up by walking the Cycling Road (`trainersStay`): looking around works from the start.
    return road || stage.trainersStay || isStageCleared(db, rs, stage.id) ? { id: stage.id, nameKo: stage.locationKo || stage.nameKo, road } : null;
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

  /** Trainers behind the player on a road they are still on: nothing further ahead can be found yet. */
  const beaten = (rs, here) => (here.road && !rs.completedStages.includes(here.id) ? rs.stageProgress?.trainerIdx || 0 : Infinity);

  /** What the player can do here now. */
  function look(rs, here) {
    const reach = inReach(ctx.world(), rs, here.id, beaten(rs, here), db);
    return { lying: reach.lying.length, hidden: reach.hidden.length, open: reach.lying.length + (hasDowser(rs) ? reach.hidden.length : 0) };
  }

  const costOf = () => (ctx.devOn() ? 0 : db.rules.pointCosts.look);

  function sayKo(rs, here, c, now, got) {
    if (now.lying) return got ? '더 있을지도 모른다. 조금 더 살펴볼까?' : '여기저기 둘러보면 무언가 떨어져 있을 것 같다!';
    if (now.hidden && hasDowser(rs)) return got ? '다우징머신이 또 반응한다! 아직 무언가 숨어 있다.' : '다우징머신이 반응한다! 가까이에 무언가 숨어 있다.';
    if (now.hidden) return '눈에 띄는 것은 없다. 어딘가에 무언가 숨어 있는 것 같기도 한데……';
    if (c.allDone) return here.road ? '이 길의 도구는 모두 찾았다!' : '이곳의 도구는 모두 찾았다!';
    if (here.road && c.items.some((it) => !it.collected && !it.lockKo)) return '길에 떨어진 도구는 트레이너를 이기고 나아가면 눈에 띌 것 같다.';
    return '지금 갈 수 있는 곳은 모두 살펴보았다.';
  }

  /** Who gives the machine, for a player without it. */
  function giverKo(rs) {
    const { giverPlaceKo = '길', giverKo: who = '{assistant}' } = configOf(db).finds || {};
    return `${giverPlaceKo}에서 ${formatStoryText(who, rs, db)}에게 다우징머신을 받으면 숨은 도구도 찾을 수 있어요`;
  }

  function open() {
    if (ctx.isBusy()) return;
    const rs = ctx.rs();
    const here = placeHere(rs);
    if (!here || !count(rs, here).items.length) return;
    ensureStyle();
    const points = ptCoin('');
    const shell = facilityShell(rs, {
      name: ID,
      title: '도구 찾기',
      subtitle: here.nameKo,
      who: [playerArt(db, getPlayerGender(rs)), getPlayerName(rs)],
      money: false,
      coins: [points],
      onClose: () => { ctx.closeModal(); ctx.renderCurrentView({ instant: true }); },
    });
    /** `deed` as for `ctx.payFor`, `then(res)` shows it; what is missing is said in the window and nothing changes. */
    async function pay(deed, then) {
      const res = await ctx.payFor(deed);
      if (!res) return;
      if (!res.ok) {
        shell.say(res.reason);
        return;
      }
      then(res);
      ctx.persist();
      ctx.updateHeader();
    }

    const gotEl = facGot([], '', { className: 'pk-fnd-got' });
    const listEl = el('div', { className: 'pk-fnd' });
    const dowser = hasDowser(rs);
    const lookEl = ptButton('', { tone: 'main', cls: 'pk-fnd-look', dataset: { pkFinds: 'look' }, onClick: () => {
      if (!look(rs, here).open) return;
      pay({ cost: costOf(), reasonKo: '포켓몬 도구 찾기', whatKo: dowser ? '다우징머신으로 찾으려면' : '주위를 살펴보려면', run: (r) => {
        const got = lookAround(db, ctx.world(), r, here.id, beaten(r, here));
        return { ok: Boolean(got), got, reason: '지금 갈 수 있는 곳은 모두 살펴보았다.' };
      } }, ({ got }) => paint(got));
    } }, [dowser ? itemImg(getItem(db, DOWSER), 32) : null, el('span', {}, [
      el('span', { text: dowser ? '다우징머신으로 찾는다' : '주위를 살펴본다' }), el('small', { text: costOf() ? `${costOf()} P` : '무료' }),
    ])].filter(Boolean));
    const start = count(rs, here);
    const quest = look(rs, here).hidden > 0;
    const act = el('div', { className: 'pk-fnd-act' }, [lookEl,
      !dowser && (start.hiddenTotal || quest) ? el('p', { className: 'pk-fnd-note pk-pt-win', text: giverKo(rs) }) : null].filter(Boolean));
    shell.content.append(el('div', { className: 'pk-fnd' }, [gotEl, start.allDone && !quest ? null : act, listEl]));

    function paint(got = null) {
      const c = count(rs, here);
      const now = look(rs, here);
      points.set(`${(ctx.api?.points?.balance?.() ?? 0).toLocaleString('ko-KR')} P`);
      shell.say(sayKo(rs, here, c, now, got));
      if (got) gotEl.dataset.pkFound = got.slug;
      else delete gotEl.dataset.pkFound;
      gotEl.replaceChildren(...(got ? [icon(got.slug), el('strong', { text: `${got.hidden ? '숨겨진 ' : ''}${withJosa(`${got.nameKo}${got.qty > 1 ? ` ${got.qty}개` : ''}`, '을', '를')} 찾았다!` })]
        : [el('strong', { text: totalKo(c) })]));
      const held = document.activeElement === lookEl;
      lookEl.disabled = !now.open;
      if (held && lookEl.disabled) shell.panel.querySelector('[data-pk-close]')?.focus({ preventScroll: true });
      listEl.replaceChildren(list(c));
    }
    paint();
    ctx.openModal(shell.backdrop);
    // Room for every name from the start, so that the window keeps its height while they turn up.
    const all = list({ items: start.items.map((it) => ({ ...it, collected: true })) });
    listEl.replaceChildren(all);
    listEl.style.setProperty('min-height', `${all.offsetHeight}px`);
    paint();
  }

  /** The button of the hub: `{ id, label, sub }`, null where there is nothing (left) to find. */
  function entry(rs) {
    const here = placeHere(rs);
    const c = here && count(rs, here);
    if (!c?.items.length) return null;
    const now = look(rs, here);
    if (c.allDone && !now.hidden) return null;
    const locked = !c.missing.open && c.items.find((it) => it.lockKo);
    return { id: ID, label: '도구 찾기', sub: locked ? locked.lockKo : totalKo(c) };
  }

  return {
    kind: ID,
    facilities: [ID],
    /** On a road the count of its items opens the window (`collectibles`); `roadEntry` is the same button for it. */
    quick: (rs) => (placeHere(rs)?.road ? [] : [entry(rs)].filter(Boolean)),
    roadEntry: (rs) => (placeHere(rs)?.road ? entry(rs) : null),
    onView: (rs) => dropDowsingElsewhere(ctx.world(), rs),
    open,
  };
}
