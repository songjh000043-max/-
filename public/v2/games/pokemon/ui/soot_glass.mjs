/** The glass workshop (`sootGlass` of the region's facilities file): the ash gathered on the road is blown into flutes. Nothing here costs points or money. */
import { withJosa } from '../engine/josa.mjs';
import { ownOf } from '../engine/region.mjs';
import { fillLine, giveItem, heldOf } from '../engine/town_services.mjs';
import { createNotice, el, getItem, isOpen, itemImg, tapOnce } from './menu_kit.mjs';
import { facCounter, facGot, facModal, ptCoin } from './pt_fac.mjs';
import { ptButton, ptGauge } from './pt_kit.mjs';
import { facilityData } from './town_services.mjs';

const ID = 'soot_glass';
const gramsKo = (n) => `${n.toLocaleString('ko-KR')}g`;

function ensureStyle() {
  if (document.getElementById('pk-soot-style')) return;
  const R = '.game-host[data-game="pokemon"]';
  document.head.append(el('style', { id: 'pk-soot-style', text: `
${R} .pk-soot { display: grid; gap: 8px; min-width: 0; }
${R} .pk-soot-sack { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; align-items: center; gap: 8px; padding: 6px 10px; color: #283038; font-size: 14px; font-weight: 700; }
${R} .pk-soot-list { display: grid; padding: 0 4px; color: #283038; }
${R} .pk-soot-row { display: grid; grid-template-columns: 32px minmax(0, 1fr) auto; align-items: center; gap: 8px; min-height: 56px; padding: 4px; border-bottom: 2px solid #dee6ea; }
${R} .pk-soot-row:last-child { border-bottom: 0; }
${R} .pk-soot-row > span { display: grid; min-width: 0; word-break: keep-all; }
${R} .pk-soot-row strong { font-size: 15px; }
${R} .pk-soot-row small { color: #4a5862; font-size: 12px; line-height: 1.35; }
${R} .pk-soot-row > em { padding: 0 6px; color: #2c7c44; font-size: 13px; font-style: normal; font-weight: 700; }
${R} .pk-soot-row > .pk-pt-btn { min-width: 84px; min-height: 44px; }
${R} .pk-soot-acts { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 8px; }
${R} .pk-soot-acts > .pk-pt-btn { min-height: 44px; }
` }));
}

export function createSootGlassFeature(ctx) {
  const { db } = ctx;
  const cfg = () => facilityData(ctx)?.sootGlass || null;
  const ash = () => ownOf(db).soot;
  const at = (rs) => Boolean(cfg() && ash()) && !rs.currentFlyId && rs.stageId === cfg().at;

  const leaveWindow = () => {
    ctx.closeModal();
    if (!ctx.isBusy()) ctx.renderCurrentView({ instant: true });
  };

  function open() {
    const shop = cfg();
    if (!shop || !ash() || ctx.isBusy()) return;
    ensureStyle();
    const rs = ctx.rs();
    const nameOf = (slug) => getItem(db, slug)?.nameKo || slug;
    const say = (key, values = {}) => fillLine(shop.say[key], values, withJosa);
    const hasSack = heldOf(rs, shop.sack) > 0;
    const made = () => shop.goods.every((g) => heldOf(rs, g.slug) > 0);
    const hello = () => (!hasSack ? `${say('hello')} ${say('noSack')}` : made() ? say('all') : shop.goods.some((g) => !heldOf(rs, g.slug) && ash().held(rs) >= g.grams) ? say('rich') : say('hello'));
    const coin = ptCoin('');
    const counter = facCounter({ sprite: shop.who[0], name: shop.who[1], line: hello(), coins: [coin] });
    const stage = el('div', { className: 'pk-soot' });
    const { backdrop, panel } = facModal({ name: 'soot-glass', title: shop.titleKo, subtitle: shop.placeKo, size: 'pk-modal-md', onClose: leaveWindow, bodyChildren: [el('div', { className: 'pk-soot' }, [counter.node, stage])] });
    const notice = createNotice(panel);

    /** `asked` = the flute being talked about, `got` = the one just handed over. */
    function paint({ asked = null, got = null } = {}) {
      const had = panel.contains(document.activeElement) && document.activeElement.dataset.pkSoot;
      const held = ash().held(rs);
      coin.set(`화산재 ${gramsKo(held)}`);
      stage.replaceChildren(...[
        hasSack ? el('div', { className: 'pk-soot-sack pk-pt-win', dataset: { pkSootHeld: held } }, [
          el('span', { text: nameOf(shop.sack) }), ptGauge((held / ash().max) * 100, 'egg'), el('span', { text: `${gramsKo(held)} / ${gramsKo(ash().max)}` }),
        ]) : null,
        got ? facGot([itemImg(getItem(db, got.slug), 32)], `${withJosa(nameOf(got.slug), '을', '를')} 받았다!`, { dataset: { pkSootGot: got.slug } }) : null,
        el('div', { className: 'pk-soot-list pk-pt-win', role: 'group', 'aria-label': '만들 수 있는 것' }, shop.goods.map((good) => el('div', { className: 'pk-soot-row' }, [
          itemImg(getItem(db, good.slug), 32),
          el('span', {}, [el('strong', { text: nameOf(good.slug) }), el('small', { text: good.useKo })]),
          heldOf(rs, good.slug) > 0 ? el('em', { text: '가지고 있어요' })
            : ptButton(gramsKo(good.grams), { 'aria-label': `${nameOf(good.slug)} 만들기, 화산재 ${gramsKo(good.grams)}`, 'aria-pressed': String(asked === good), dataset: { pkSoot: good.slug }, onClick: () => ask(good) }),
        ]))),
        asked ? el('div', { className: 'pk-soot-acts' }, [
          ptButton('그만둔다', { dataset: { pkSoot: 'no' }, onClick: () => { counter.say(say('no')); paint(); } }),
          ptButton('만들어 달라고 한다', { tone: 'main', dataset: { pkSoot: 'yes' }, onClick: tapOnce(() => make(asked)) }),
        ]) : null,
      ].filter(Boolean));
      if (had) (stage.querySelector(asked ? '[data-pk-soot="yes"]' : `[data-pk-soot="${had}"]`) || stage.querySelector('[data-pk-soot]') || panel.querySelector('[data-pk-close]'))?.focus({ preventScroll: true });
    }

    function ask(good) {
      const left = good.grams - ash().held(rs);
      const item = nameOf(good.slug);
      counter.say(!hasSack ? say('noSack') : left > 0 ? say('short', { left: left.toLocaleString('ko-KR'), item }) : say('ask', { item }));
      paint({ asked: hasSack && left <= 0 ? good : null });
    }

    async function make(good) {
      const res = await ctx.payFor({
        cost: 0, reasonKo: '포켓몬 유리 세공', whatKo: '유리로 도구를 만들려면',
        run: (r) => (!heldOf(r, good.slug) && ash().spend(r, good.grams) && giveItem(r, good.slug) ? { ok: true } : { ok: false, reason: '지금은 만들 수 없어요.' }),
      });
      if (!res) return;
      if (res.ok) await ctx.persist(); // kept before it is told
      if (!isOpen(panel)) return;
      if (!res.ok) notice(res.reason, true);
      else counter.say(`${say('make')} ${say('done', { item: nameOf(good.slug) })}`);
      paint({ got: res.ok ? good : null });
    }

    paint();
    ctx.openModal(backdrop);
  }

  return {
    kind: 'sootGlass',
    facilities: [ID],
    opens: (id) => id === ID && Boolean(cfg()),
    open,
    quick: (rs) => (at(rs) ? [{ id: ID, label: cfg().titleKo, sub: heldOf(rs, cfg().sack) ? `화산재 ${gramsKo(ash().held(rs))}` : '화산재로 만드는 도구' }] : []),
  };
}
