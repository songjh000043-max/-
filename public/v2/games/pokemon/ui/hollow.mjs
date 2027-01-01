/** Hidden hollows beside the roads: a look inside, and what was found there. Rules live in engine/hollow.mjs. */
import { hollowNow, hollowsAt, searchHollow, takeHollow } from '../engine/hollow.mjs';
import { withJosa } from '../engine/josa.mjs';
import { canPay, costTag, needPointsKo } from '../engine/points.mjs';
import { wildBattleOpts } from '../engine/wild.mjs';
import { el, getItem, itemImg, monSprite } from './menus.mjs';
import { tapOnce } from './menu_kit.mjs';
import { ptButton, ptSay } from './pt_kit.mjs';
import { facilityData, facilityPage, pageActs } from './town_services.mjs';
import { hasFighter, NO_FIGHTER_KO } from './wild.mjs';

const TITLE = '은혈';
const WHAT = '은혈을 다시 살펴보려면';
const R = '.game-host[data-game="pokemon"]';
const CSS = `
${R} .pk-hollow-pic { display: grid; place-items: center; min-height: 132px; border: 2px solid #314a62; background: radial-gradient(ellipse at 50% 100%, #8fbf6a 0 34%, #3f6b3c 35% 62%, #1d3527 63%); }
${R} .pk-hollow-pic img { image-rendering: pixelated; }
${R} .pk-hollow-pic.is-empty::before { content: ""; width: 84px; height: 62px; border: 3px solid #16281d; border-radius: 50% 50% 12% 12%; background: #0e1a13; }
`;
function ensureStyles() {
  if (document.getElementById('pk-hollow-style')) return;
  document.head.appendChild(el('style', { id: 'pk-hollow-style', text: CSS }));
}

export function createHollowFeature(ctx) {
  ensureStyles();
  const { db } = ctx;
  let starting = false;
  const here = (rs) => (facilityData(ctx) && !rs.currentFlyId ? hollowsAt(db, rs.stageId) : []);

  function openHollow(id) {
    if (starting || ctx.isBusy() || !hollowNow(db, ctx.rs(), id)) return;
    let told = '';
    const page = facilityPage(ctx, { name: 'hollow', title: TITLE, size: 'pk-modal-sm', view });
    page.panel.dataset.pkHollow = id;

    function view() {
      const now = hollowNow(db, ctx.rs(), id);
      const there = now.found && !now.found.taken ? now.found : null;
      const line = there ? (there.kind === 'mon' ? `앗! ${withJosa(there.nameKo, '이', '가')} 있다!` : '무언가 떨어져 있다!') : now.found ? '지금은 아무것도 없다.' : '나무 사이로 들어갈 수 있을 것 같다.';
      const cost = ctx.devOn() ? 0 : now.cost;
      return [id, [
        ptSay(told || line, { dataset: { pkHollowSay: '1' }, 'aria-live': 'polite' }),
        el('div', { className: `pk-hollow-pic ${there ? '' : 'is-empty'}` }, there ? [there.kind === 'mon' ? monSprite(db, { key: there.key, nickname: there.nameKo }, 'front', 96) : itemImg(getItem(db, there.key), 48)] : []),
        pageActs(
          there ? ptButton(there.kind === 'mon' ? '다가간다' : '줍는다', { tone: 'main', dataset: { pkHollowGo: 'take' }, onClick: tapOnce(() => take(there)) })
            : ptButton(now.open ? `${now.found ? '다시 살펴본다' : '안을 살펴본다'}${costTag(cost)}` : now.whyKo, { tone: 'main', disabled: !now.open, dataset: { pkHollowGo: 'look' }, onClick: tapOnce(() => look(cost)) }),
          ptButton('그만두다', { dataset: { pkHollowGo: 'leave' }, onClick: ctx.closeModal }),
        ),
      ]];
    }

    async function look(cost) {
      if (!canPay(ctx.api, cost)) {
        page.notice(needPointsKo(WHAT, cost), true);
        return;
      }
      const seed = Math.floor(Math.random() * 4294967296); // drawn once: what is paid for runs twice
      const res = await ctx.payFor({ cost, reasonKo: '포켓몬 은혈', whatKo: WHAT, run: (rs) => { const r = searchHollow(db, rs, id, seed); return r.ok ? r : { ok: false, reason: r.msg }; } });
      if (!res) return;
      if (res.ok) {
        await ctx.persist(); // kept before it is told
        ctx.updateHeader();
      }
      told = '';
      if (!page.isOpen()) return;
      page.paint();
      if (!res.ok) page.notice(res.reason, true);
    }

    function take(there) {
      const rs = ctx.rs();
      if (there.kind === 'mon') {
        meet();
        return;
      }
      const res = takeHollow(db, rs, id);
      if (!res.ok) {
        page.notice(res.msg, true);
        return;
      }
      ctx.persist(); // kept before it is told
      told = res.msg;
      page.paint();
    }

    async function meet() {
      const rs = ctx.rs();
      if (starting || ctx.isBusy() || rs.activeBattle) return;
      if (!hasFighter(rs)) {
        page.notice(NO_FIGHTER_KO, true);
        return;
      }
      const found = takeHollow(db, rs, id);
      if (!found.ok) {
        page.notice(found.msg, true);
        return;
      }
      starting = true;
      try {
        ctx.closeModal();
        await ctx.startBattle({ ...wildBattleOpts(found), special: { kind: 'wild' } }, { introText: `은혈에서 ${withJosa(found.mon.nickname, '이', '가')} 나타났다!` });
      } finally {
        starting = false;
      }
    }
    page.open();
  }

  return {
    kind: 'hiddenGrotto',
    opens: (id) => Boolean(facilityData(ctx)?.hiddenHollows?.places.some((p) => p.id === id)),
    open: openHollow,
    quick(rs) {
      return here(rs).map((p) => hollowNow(db, rs, p.id)).filter((now) => now.open).map((now, i, all) => ({
        id: now.id, label: all.length > 1 ? `${TITLE} ${i + 1}` : TITLE,
        sub: !now.found ? '수풀 속의 숨은 자리' : now.found.taken ? `다시 살펴보기${ctx.devOn() ? '' : costTag(now.cost)}` : '아직 무언가 있어요',
      }));
    },
  };
}
