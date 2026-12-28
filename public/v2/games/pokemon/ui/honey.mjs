/** Honey trees: the honey seller in Floaroma Meadow, the tree button of a road, and the list of all 21 trees. */
import { isOpen } from './menu_kit.mjs';
import {
  applyHoney, forceHoneyShake, HONEY_PRICE, honeyTimeLeft, honeyTrees, honeyTreeState, refreshHoney,
  takeHoneyMon, tickHoneyTurns,
} from '../engine/honey.mjs';
import { flyHubStage, getStage, isRoadStage, isStageVisited, travelToVisitedStage } from '../engine/story.mjs';
import { withJosa } from '../engine/josa.mjs';
import { costTag, gateCost } from '../engine/points.mjs';
import { regionOf } from '../engine/region.mjs';
import { createNotice, el, facilityShell, facilityStockList, formatMoney, getItem, itemImg } from './menus.mjs';
import { facModal } from './pt_fac.mjs';
import { ptButton } from './pt_kit.mjs';
import { REST_FIRST_KO } from './wild.mjs';

const MEADOW = 'side_floaroma_meadow';
const TICK_MS = 5000;
const SAVE_DELAY_MS = 300;

function ensureStyles() {
  if (document.getElementById('pk-honey-style')) return;
  const root = '.game-host[data-game="pokemon"]';
  const style = document.createElement('style');
  style.id = 'pk-honey-style';
  style.textContent = `
${root} .pk-hny { display: grid; gap: 8px; min-width: 0; }
${root} .pk-hny-bar { display: flex; align-items: center; flex-wrap: wrap; gap: 4px 8px; min-width: 0; padding: 0 4px; font-size: 14px; color: #fff; text-shadow: 1px 1px 0 #292929; }
${root} .pk-hny-bar img { width: 26px; height: 26px; object-fit: contain; }
${root} .pk-hny-bar strong { margin-right: auto; }
${root} .pk-hny-bar .pk-fx-note { font-size: 13px; font-weight: 600; }
${root} .pk-hny-list { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0 8px; padding: 4px; border: 2px solid #314a62; background: #fff; box-shadow: inset 0 0 0 2px #4a627b, inset 0 0 0 4px #acbdc5; --ink: #283038; --muted: #506070; --good: #186838; color: #283038; }
${root} .pk-hny-row { display: flex; align-items: center; gap: 8px; min-width: 0; min-height: 52px; padding: 4px 8px; border-bottom: 2px solid #dee6ea; }
${root} .pk-hny-row.is-here { grid-column: 1 / -1; }
${root} .pk-hny-info { flex: 1 1 auto; min-width: 0; display: grid; gap: 2px; }
${root} .pk-hny-info strong { font-size: 14px; line-height: 1.3; word-break: keep-all; }
${root} .pk-hny-info span { font-size: 12px; line-height: 1.35; color: var(--muted); word-break: keep-all; font-variant-numeric: tabular-nums; }
${root} .pk-hny-info span.is-shaking { color: var(--good); font-weight: 700; }
${root} .pk-hny-acts { flex: none; display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 6px; }
${root} .pk-modal .pk-hny-acts .pk-btn { min-width: 96px; }
@container pk-modal (max-width: 520px) {
  ${root} .pk-hny-list { grid-template-columns: minmax(0, 1fr); }
}
`;
  document.head.appendChild(style);
}

/** `3시간 12분` (minutes rounded up, so the last minute never reads as zero). */
function durationKo(ms) {
  const min = Math.max(1, Math.ceil(ms / 60000));
  const h = Math.floor(min / 60);
  return [h ? `${h}시간` : '', min % 60 ? `${min % 60}분` : ''].filter(Boolean).join(' ');
}

export function createHoneyFeature(ctx) {
  ensureStyles();
  const { db } = ctx;
  let saveTimer = 0;

  /** Tree changes made while drawing or by study points are written shortly after, once. */
  function saveSoon() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      if (!ctx.isBusy()) ctx.persist(); // a battle turn in progress saves by itself
    }, SAVE_DELAY_MS);
  }

  function sync(rs) {
    if (refreshHoney(db, rs)) saveSoon();
  }

  /** Trees at the place on screen: this stage's, or any story stage that goes by the same place name. */
  function treesHere(rs) {
    const stage = rs.currentFlyId ? flyHubStage(db, ctx.world(), rs) : getStage(db, rs.stageId);
    return honeyTrees(db).filter((t) => t.stageId === stage?.id
      || (stage?.locationKo && getStage(db, t.stageId)?.locationKo === stage.locationKo));
  }

  function summaryKo(rs, trees) {
    const states = trees.map((t) => honeyTreeState(rs, t.id));
    if (states.some((t) => t.status === 'shaking')) return '흔들려요!';
    const waits = states.filter((t) => t.status === 'coated').map((t) => honeyTimeLeft(t).ms);
    return waits.length ? `${durationKo(Math.min(...waits))} 남음` : '빈 나무';
  }

  function statusKo(tree) {
    if (tree.status === 'shaking') return '흔들려요!';
    if (tree.status === 'expired') return tree.missed ? '아무도 오지 않았어요' : '기다리다 떠났어요';
    if (tree.status !== 'coated') return '빈 나무';
    const left = honeyTimeLeft(tree);
    return `${durationKo(left.ms)} 또는 ${left.turns}턴 남음`;
  }

  /* ---------------- actions ---------------- */

  function meet(tree) {
    if (ctx.isBusy()) return;
    const rs = ctx.rs();
    if (!(rs.party || []).some((m) => m && !m.isEgg && m.hp > 0)) {
      ctx.toast(REST_FIRST_KO);
      return;
    }
    const mon = takeHoneyMon(db, rs, tree.id);
    if (!mon) {
      ctx.toast('나무가 조용해졌어요.');
      return;
    }
    const stage = getStage(db, tree.stageId);
    const wildBg = /\/(plain|forest)/.test(stage?.bg || '');
    ctx.closeModal();
    ctx.startBattle({
      kind: 'wild',
      wildMon: mon,
      catchable: true,
      special: { kind: 'honey', treeId: tree.id },
      stageId: null,
      bg: wildBg ? stage.bg : 'bg/plain_day.png',
      enemyGround: 'grounds/grass_enemy_day.png',
      playerGround: 'grounds/grass_player_day.png',
    }, { introText: `꿀 냄새에 이끌려 온 야생 ${withJosa(mon.nickname, '이', '가')} 나타났다!` });
    ctx.persist(); // the tree is empty from now on: reloading the page cannot draw another Pokémon
  }

  /** Going to a tree is a walk to another place, at the price of a gate. */
  function wayCost(tree) {
    const rs = ctx.rs();
    return ctx.devOn() ? 0 : gateCost(db, ctx.world(), flyHubStage(db, ctx.world(), rs)?.id || rs.stageId, tree.stageId);
  }

  async function travel(tree) {
    if (ctx.isBusy()) return;
    const res = await ctx.payFor({
      cost: wayCost(tree), reasonKo: '포켓몬 이동', whatKo: '다른 곳으로 가려면',
      run: (r) => travelToVisitedStage(db, ctx.world(), r, tree.stageId, ctx.devOn()),
    });
    if (!res) return;
    if (!res.ok) {
      ctx.toast(res.reason);
      return;
    }
    ctx.closeModal();
    await ctx.persist();
    ctx.renderCurrentView();
  }

  /* ---------------- the 21 trees ---------------- */

  function openTrees() {
    if (ctx.isBusy()) return;
    const rs = ctx.rs();
    const list = el('div', { className: 'pk-hny' });
    const { backdrop, panel } = facModal({
      name: 'honey-trees',
      title: '꿀나무',
      subtitle: `${regionOf(db).nameKo} ${honeyTrees(db).length}곳`,
      size: 'pk-modal-md',
      onClose: () => {
        clearInterval(timer);
        ctx.closeModal();
        if (!ctx.isBusy()) ctx.renderCurrentView({ instant: true });
      },
      bodyChildren: [list],
    });
    const notice = createNotice(panel);

    function row(tree, here) {
      const state = honeyTreeState(rs, tree.id);
      const honey = Number(rs.bag?.honey || 0);
      const btn = (id, text, onClick, { primary = false, disabled = false } = {}) => el('button', {
        type: 'button', className: `pk-btn ${primary ? 'pk-btn-primary' : ''}`, disabled, text, dataset: { pkHoney: id }, onClick,
      });
      const acts = [];
      const waiting = state.status !== 'shaking';
      if (ctx.devOn() && waiting && (here || state.status === 'coated')) {
        acts.push(btn('force', '바로 흔든다', () => {
          forceHoneyShake(db, rs, tree.id);
          ctx.persist();
          paint();
        }));
      }
      if (here && !waiting) acts.push(btn('meet', '살펴본다', () => meet(tree), { primary: true }));
      else if (here && state.status !== 'coated') {
        acts.push(btn('apply', honey ? `꿀을 바른다${costTag(ctx.priceOf('field'))}` : '꿀이 없어요', async () => {
          const res = await ctx.payFor({ cost: ctx.priceOf('field'), reasonKo: '포켓몬 꿀 바르기', whatKo: '꿀을 바르려면', run: (r) => applyHoney(db, r, tree.id) });
          if (!res) return;
          if (res.ok) {
            ctx.persist();
            ctx.updateHeader();
          }
          notice(res.ok ? '나무에 달콤한꿀을 발랐어요! 시간이 지나면 포켓몬이 모여들 거예요.' : res.reason, !res.ok);
          paint();
        }, { primary: true, disabled: !honey }));
      } else if (!here) {
        const open = ctx.devOn() || isStageVisited(rs, tree.stageId);
        acts.push(btn('go', open ? `간다${costTag(wayCost(tree))}` : '아직 못 가요', () => travel(tree), { disabled: !open }));
      }
      return el('div', { className: `pk-hny-row ${here ? 'is-here' : ''}`, dataset: { pkHoneyTree: tree.id, pkHoneyState: state.status } }, [
        el('div', { className: 'pk-hny-info' }, [
          el('strong', { text: tree.nameKo }),
          el('span', { className: waiting ? '' : 'is-shaking', text: statusKo(state) }),
        ]),
        acts.length ? el('div', { className: 'pk-hny-acts' }, acts) : null,
      ]);
    }

    let shown = '';
    function paint() {
      sync(rs);
      const here = treesHere(rs);
      const rest = honeyTrees(db).filter((t) => !here.includes(t));
      const shaking = honeyTrees(db).filter((t) => honeyTreeState(rs, t.id).status === 'shaking').length;
      const honey = Number(rs.bag?.honey || 0);
      shown = signature();
      list.replaceChildren(...[
        el('div', { className: 'pk-hny-bar' }, [
          itemImg(getItem(db, 'honey'), 26),
          el('strong', { text: `달콤한꿀 ${honey}개` }),
          el('span', { className: 'pk-fx-note', text: honey || shaking ? (shaking ? `흔들리는 나무 ${shaking}곳` : '') : '꽃향기의 꽃밭에서 살 수 있어요' }),
        ]),
        here.length ? el('h3', { className: 'pk-fx-title', text: '이곳의 나무' }) : null,
        here.length ? el('div', { className: 'pk-hny-list' }, here.map((t) => row(t, true))) : null,
        el('h3', { className: 'pk-fx-title', text: '다른 곳의 나무' }),
        el('div', { className: 'pk-hny-list' }, rest.map((t) => row(t, false))),
      ].filter(Boolean));
    }
    // Everything the list shows, so an open list is redrawn only when a line really changes.
    const signature = () => honeyTrees(db).map((t) => statusKo(honeyTreeState(rs, t.id))).join('|');
    paint();
    const timer = setInterval(() => {
      if (!isOpen(backdrop)) {
        clearInterval(timer);
        return;
      }
      sync(rs);
      if (signature() !== shown) paint();
    }, TICK_MS);
    ctx.openModal(backdrop);
  }

  /* ---------------- honey seller ---------------- */

  function openShop() {
    if (ctx.isBusy()) return;
    const rs = ctx.rs();
    const shell = facilityShell(rs, {
      name: 'honey-shop',
      title: '꿀 가게',
      subtitle: '꽃향기의 꽃밭',
      npc: 'honey',
      line: `달콤한꿀이 하나에 ${formatMoney(HONEY_PRICE)}이란다. 나무에 발라 보렴!`,
      onClose: ctx.closeModal,
    });
    const { listEl } = facilityStockList(db, rs, ['honey'], {
      priceOf: () => HONEY_PRICE,
      voice: 'elder',
      notice: shell.notice,
      onBought: () => {
        ctx.persist();
        ctx.updateHeader();
        shell.syncMoney();
      },
    });
    shell.content.replaceChildren(listEl, ptButton('꿀나무를 본다', { cls: 'pk-fx-wide', dataset: { pkHoney: 'list' }, onClick: openTrees }));
    ctx.openModal(shell.backdrop);
  }

  return {
    kind: 'honey',
    facilities: ['honey_shop', 'honey_trees'],
    open: (id) => (id === 'honey_shop' ? openShop() : openTrees()),
    quick(rs) {
      const out = [];
      const stage = getStage(db, rs.stageId);
      if (!rs.currentFlyId && rs.stageId === MEADOW && rs.completedStages.includes(MEADOW)) out.push({ id: 'honey_shop', label: '꿀 가게', sub: `달콤한꿀 · ${formatMoney(HONEY_PRICE)}` });
      const trees = treesHere(rs);
      if (trees.length) {
        sync(rs);
        const sub = summaryKo(rs, trees);
        // A road's compact button has no second line, so the state goes into its label.
        out.push({ id: 'honey_trees', label: !rs.currentFlyId && isRoadStage(stage) ? `꿀나무 · ${sub}` : '꿀나무', sub });
      }
      return out;
    },
    tick(rs, turns) {
      if (tickHoneyTurns(db, rs, turns)) saveSoon();
    },
  };
}
