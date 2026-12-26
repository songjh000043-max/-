/**
 * Items lying about and hidden ones of the place on screen (engine/finds.mjs): the list, looking around (a study point each time)
 * and the switch of the Dowsing Machine, which costs more and stays on until the player leaves.
 */
import { countFinds, DOWSER, dowsingAt, dropDowsingElsewhere, hasDowser, inReach, lookAround } from '../engine/finds.mjs';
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
${R} .pk-fnd-act { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
${R} .pk-fnd-act > * { min-height: 56px; }
${R} .pk-fnd-look { display: grid; align-content: center; justify-items: center; gap: 1px; }
${R} .pk-fnd-look small { font-size: 13px; font-weight: 700; }
${R} .pk-pt-switch.pk-fnd-dowser { display: grid; grid-template-columns: 32px minmax(0, 1fr) auto; width: 100%; box-sizing: border-box; padding: 4px 10px 4px 8px; color: #283038; font-size: 15px; text-align: left; text-shadow: none; }
${R} .pk-fnd-dowser img { width: 32px; height: 32px; object-fit: contain; image-rendering: pixelated; }
${R} .pk-fnd-dowser > span { display: grid; min-width: 0; line-height: 1.25; }
${R} .pk-fnd-dowser small { font-size: 12.5px; font-weight: 600; color: #58606a; white-space: normal; word-break: keep-all; }
${R} .pk-fnd-dowser:disabled { opacity: 1; cursor: default; }
${R} .pk-fnd-dowser:disabled > img { opacity: .5; }
${R} .pk-fnd-dowser:disabled > i { display: none; }
${R} .pk-fnd-list { display: grid; align-content: start; gap: 10px; box-sizing: border-box; padding: 10px 14px; min-width: 0; }
${R} .pk-fnd-place { display: grid; gap: 2px; min-width: 0; }
${R} .pk-fnd-place > strong { font-size: 14px; }
${R} .pk-fnd-place > small { font-size: 13px; color: #58606a; }
${R} .pk-fnd .pk-road-items { flex-wrap: wrap; gap: 2px 14px; }
${R} .pk-fnd .pk-road-item.is-missing { color: #58606a; }
${R} .pk-fnd .pk-road-item-tag { font-size: 12px; }
${R} .pk-fnd .pk-road-item.is-hidden-item.is-missing::before { content: ""; flex: none; width: 20px; height: 20px; background: url("${assetUrl('items/dowsing-machine.png')}") 50% 50% / contain no-repeat; image-rendering: pixelated; filter: grayscale(1); }
@media (max-width: 480px) { ${R} .pk-fnd-act:has(.pk-fnd-dowser) { grid-template-columns: minmax(0, 1fr); } }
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

  /** What the player can do here now. `on`: the machine is on. */
  function look(rs, here) {
    const reach = inReach(ctx.world(), rs, here.id, beaten(rs, here));
    const on = dowsingAt(ctx.world(), rs, here.id);
    // On a road the machine also answers to what a beaten wild Pokémon leaves behind.
    return { on, lying: reach.lying.length, hidden: reach.hidden.length, open: reach.lying.length + (on ? reach.hidden.length : 0), useful: reach.hidden.length > 0 || here.road };
  }

  const costOf = (key) => (ctx.devOn() ? 0 : db.rules.pointCosts[key]);
  const costKo = (key) => (costOf(key) ? `${costOf(key)} P` : '무료');

  function sayKo(rs, here, c, now, got) {
    if (now.lying) return got ? '더 있을지도 모른다. 조금 더 살펴볼까?' : '여기저기 둘러보면 무언가 떨어져 있을 것 같다!';
    if (now.on && now.hidden) return got ? '다우징머신이 또 반응한다! 아직 무언가 숨어 있다.' : '다우징머신이 반응한다! 가까이에 무언가 숨어 있다.';
    if (now.hidden) return hasDowser(rs) ? '눈에 띄는 것은 없다. 다우징머신을 켜면 숨은 도구를 찾을 수 있을 것 같다.' : '눈에 띄는 것은 없다. 어딘가에 무언가 숨어 있는 것 같기도 한데……';
    if (c.allDone) return here.road ? '이 길의 도구는 모두 찾았다!' : '이곳의 도구는 모두 찾았다!';
    if (here.road && c.items.some((it) => !it.collected && !it.lockKo)) return '길에 떨어진 도구는 트레이너를 이기고 나아가면 눈에 띌 것 같다.';
    return '지금 갈 수 있는 곳은 모두 살펴보았다.';
  }

  function dowserKo(rs, now) {
    if (!hasDowser(rs)) {
      const { giverPlaceKo = '길', giverKo = '{assistant}' } = configOf(db).finds || {};
      return `${giverPlaceKo}에서 ${formatStoryText(giverKo, rs, db)}에게 받으면 숨은 도구를 찾을 수 있어요`;
    }
    if (now.on) return '켜짐 · 이곳을 떠나면 꺼져요';
    return now.useful ? `${costKo('dowsing')} · 이곳을 떠날 때까지` : '지금 찾을 수 있는 숨은 도구가 없어요';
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
    const costEl = el('small', { text: costKo('look') });
    const lookEl = ptButton('', { tone: 'main', cls: 'pk-fnd-look', dataset: { pkFinds: 'look' }, onClick: () => {
      if (!look(rs, here).open) return;
      pay({ cost: costOf('look'), reasonKo: '포켓몬 도구 찾기', whatKo: '주위를 살펴보려면', run: (r) => {
        const got = lookAround(db, ctx.world(), r, here.id, beaten(r, here));
        return { ok: Boolean(got), got, reason: '지금 갈 수 있는 곳은 모두 살펴보았다.' };
      } }, ({ got }) => paint(got));
    } }, [el('span', { text: '주위를 살펴본다' }), costEl]);
    const noteEl = el('small', { text: '' });
    const dowserEl = el('button', {
      type: 'button', role: 'switch', className: 'pk-pt-switch pk-fnd-dowser pk-pt-win', dataset: { pkFinds: 'dowser' }, onClick: () => {
        const now = look(rs, here);
        if (now.on) shell.say('다우징머신은 이곳을 떠나면 저절로 꺼진다. 그때까지는 켜 두자.');
        else if (hasDowser(rs) && now.useful) {
          pay({ cost: costOf('dowsing'), reasonKo: '포켓몬 다우징머신', whatKo: '다우징머신을 켜려면', run: (r) => {
            r.dowsing = here.id;
            return { ok: true };
          } }, () => paint());
        }
      },
    }, [itemImg(getItem(db, DOWSER), 32), el('span', {}, [el('strong', { text: getItem(db, DOWSER).nameKo }), noteEl]), el('i', { 'aria-hidden': 'true' })]);
    const start = count(rs, here);
    const quest = look(rs, here).hidden > 0;
    const act = el('div', { className: 'pk-fnd-act' }, [start.hiddenTotal || quest || here.road ? dowserEl : null, lookEl]);
    shell.content.append(el('div', { className: 'pk-fnd' }, [gotEl, start.allDone && !quest && !here.road ? null : act, listEl]));

    function paint(got = null) {
      const c = count(rs, here);
      const now = look(rs, here);
      points.set(`${(ctx.api?.points?.balance?.() ?? 0).toLocaleString('ko-KR')} P`);
      shell.say(sayKo(rs, here, c, now, got));
      if (got) gotEl.dataset.pkFound = got.slug;
      else delete gotEl.dataset.pkFound;
      gotEl.replaceChildren(...(got ? [icon(got.slug), el('strong', { text: `${got.hidden ? '숨겨진 ' : ''}${withJosa(`${got.nameKo}${got.qty > 1 ? ` ${got.qty}개` : ''}`, '을', '를')} 찾았다!` })]
        : [el('strong', { text: totalKo(c) })]));
      dowserEl.classList.toggle('is-on', now.on);
      dowserEl.setAttribute('aria-checked', String(now.on));
      dowserEl.disabled = !now.on && !(hasDowser(rs) && now.useful);
      noteEl.textContent = dowserKo(rs, now);
      const held = document.activeElement === lookEl;
      lookEl.disabled = !now.open;
      if (held && lookEl.disabled) (dowserEl.isConnected && !dowserEl.disabled ? dowserEl : shell.panel.querySelector('[data-pk-close]'))?.focus({ preventScroll: true });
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
    if (now.on) return { id: ID, label: '도구 찾기', sub: '다우징머신 켜짐' };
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
