/** Honey trees: the honey seller in Floaroma Meadow, the tree button of a road, and the list of all 21 trees. */
import {
  applyHoney, forceHoneyShake, HONEY_PRICE, honeyTimeLeft, honeyTrees, honeyTreeState, refreshHoney,
  takeHoneyMon, tickHoneyTurns,
} from '../engine/honey.mjs';
import { buyFacilityItem, getStage, isRoadStage, isStageVisited, travelToVisitedStage } from '../engine/story.mjs';
import { withJosa } from '../engine/josa.mjs';
import { createModal, createNotice, el, facilityShell, formatMoney, getItem, itemImg } from './menus.mjs';

const MEADOW = 'side_floaroma_meadow';
const PACKS = [1, 10];
const TICK_MS = 5000;
const SAVE_DELAY_MS = 300;

function ensureStyles() {
  if (document.getElementById('pk-honey-style')) return;
  const root = '.game-host[data-game="pokemon"]';
  const style = document.createElement('style');
  style.id = 'pk-honey-style';
  style.textContent = `
${root} .pk-hny { display: grid; gap: 8px; min-width: 0; }
${root} .pk-hny-bar { display: flex; align-items: center; flex-wrap: wrap; gap: 4px 8px; min-width: 0; font-size: 13px; }
${root} .pk-hny-bar img { width: 26px; height: 26px; object-fit: contain; }
${root} .pk-hny-bar .pk-muted { margin-left: auto; font-size: 12px; }
${root} .pk-hny-title { margin: 6px 2px 0; font-size: 12px; font-weight: 700; color: var(--muted); }
${root} .pk-hny-list { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 6px; }
${root} .pk-hny-row { display: flex; align-items: center; gap: 8px; min-width: 0; min-height: 54px; padding: 6px 8px 6px 12px; border: 1px solid var(--line); border-radius: 12px; background: var(--surface); }
${root} .pk-hny-row.is-here { grid-column: 1 / -1; background: var(--sub); }
${root} .pk-hny-info { flex: 1 1 auto; min-width: 0; display: grid; gap: 2px; }
${root} .pk-hny-info strong { font-size: 13.5px; line-height: 1.3; word-break: keep-all; }
${root} .pk-hny-info span { font-size: 12px; line-height: 1.35; color: var(--muted); word-break: keep-all; font-variant-numeric: tabular-nums; }
${root} .pk-hny-info span.is-shaking { color: var(--good); font-weight: 700; }
${root} .pk-hny-acts { flex: none; display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 6px; }
${root} .pk-modal .pk-hny-acts .pk-btn { min-height: 40px; min-width: 56px; }
${root} .pk-hny-packs { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
${root} .pk-modal .pk-hny-packs .pk-btn, ${root} .pk-modal .pk-hny-wide { min-height: 44px; }
${root} .pk-modal .pk-hny-wide { width: 100%; }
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

  /** Trees at the place on screen: this stage's, or any story stage of the same town / road. */
  function treesHere(rs) {
    const maps = ctx.world()?.stageToMapId || {};
    const stage = getStage(db, rs.stageId);
    const mapId = rs.currentFlyId || (stage?.side || stage?.postgame ? '' : maps[rs.stageId]);
    return honeyTrees(db).filter((t) => (!rs.currentFlyId && t.stageId === rs.stageId)
      || (mapId && maps[t.stageId] === mapId && !getStage(db, t.stageId)?.side));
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
      ctx.toast('싸울 수 있는 포켓몬이 없어요.');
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

  async function travel(tree) {
    if (ctx.isBusy()) return;
    const res = travelToVisitedStage(db, ctx.world(), ctx.rs(), tree.stageId, ctx.devOn());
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
    const { backdrop, panel } = createModal({
      name: 'honey-trees',
      title: '꿀나무',
      subtitle: `신오지방 ${honeyTrees(db).length}곳`,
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
        acts.push(btn('force', '즉시 흔들기', () => {
          forceHoneyShake(db, rs, tree.id);
          ctx.persist();
          paint();
        }));
      }
      if (here && !waiting) acts.push(btn('meet', '흔들리는 나무 살피기', () => meet(tree), { primary: true }));
      else if (here && state.status !== 'coated') {
        acts.push(btn('apply', honey ? '꿀 바르기' : '꿀이 없어요', () => {
          const res = applyHoney(db, rs, tree.id);
          if (res.ok) ctx.persist();
          notice(res.ok ? '나무에 달콤한꿀을 발랐어요! 시간이 지나면 포켓몬이 모여들 거예요.' : res.reason, !res.ok);
          paint();
        }, { primary: true, disabled: !honey }));
      } else if (!here) {
        const open = ctx.devOn() || isStageVisited(rs, tree.stageId);
        acts.push(btn('go', open ? '이동' : '잠김', () => travel(tree), { disabled: !open }));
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
          el('span', { className: 'pk-muted', text: honey || shaking ? (shaking ? `흔들리는 나무 ${shaking}곳` : '') : '꽃향기의 꽃밭에서 살 수 있어요' }),
        ]),
        here.length ? el('h3', { className: 'pk-hny-title', text: '이곳의 나무' }) : null,
        here.length ? el('div', { className: 'pk-hny-list' }, here.map((t) => row(t, true))) : null,
        el('h3', { className: 'pk-hny-title', text: '다른 곳의 나무' }),
        el('div', { className: 'pk-hny-list' }, rest.map((t) => row(t, false))),
      ].filter(Boolean));
    }
    // Everything the list shows, so an open list is redrawn only when a line really changes.
    const signature = () => honeyTrees(db).map((t) => statusKo(honeyTreeState(rs, t.id))).join('|');
    paint();
    const timer = setInterval(() => {
      if (!backdrop.isConnected) {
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
    const item = getItem(db, 'honey');
    const paint = () => {
      const money = Number(rs.money || 0);
      shell.content.replaceChildren(
        el('div', { className: 'pk-item-row' }, [
          itemImg(item, 34),
          el('div', { className: 'pk-item-info' }, [
            el('strong', { text: `${item.nameKo} · 보유 ${Number(rs.bag?.honey || 0)}개` }),
            el('span', { className: 'pk-xs pk-muted', text: item.effectKo }),
          ]),
        ]),
        el('div', { className: 'pk-hny-packs' }, PACKS.map((n) => {
          const total = HONEY_PRICE * n;
          return el('button', {
            type: 'button',
            className: 'pk-btn pk-btn-primary',
            disabled: money < total,
            dataset: { pkHoneyBuy: n },
            text: money < total ? `${n}개 · 돈 부족` : `${n}개 · ${formatMoney(total)}`,
            onClick: () => {
              const res = buyFacilityItem(db, rs, 'honey', n, HONEY_PRICE);
              shell.notice(res.ok ? `${item.nameKo} ${n}개를 샀어요!` : res.reason, !res.ok);
              if (!res.ok) return;
              ctx.persist();
              ctx.updateHeader();
              shell.syncMoney();
              paint();
            },
          });
        })),
        el('button', { type: 'button', className: 'pk-btn pk-hny-wide', dataset: { pkHoney: 'list' }, text: '꿀나무 현황 보기', onClick: openTrees }),
      );
    };
    paint();
    ctx.openModal(shell.backdrop);
  }

  return {
    kind: 'honey',
    facilities: ['honey_shop', 'honey_trees'],
    open: (id) => (id === 'honey_shop' ? openShop() : openTrees()),
    quick(rs) {
      const out = [];
      const stage = getStage(db, rs.stageId);
      if (!rs.currentFlyId && rs.stageId === MEADOW) out.push({ id: 'honey_shop', label: '꿀 가게', sub: `달콤한꿀 · ${formatMoney(HONEY_PRICE)}` });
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
