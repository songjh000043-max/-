/** Apricorn trees by the road, the Apricorn Box, Kurt's workshop and the Aprijuice shaker; rules in engine/apricorn.mjs. */
import {
  addToBlender, apricornOf, apricornState, apricornTrees, BOX_ITEM, BOX_MAX, buyDrink, COLORS, craftBalls, craftBlock, DRINKS,
  drinkJuice, effectKo, emptyBlender, giveBlender, hasBlender, hasBox, JUICE_MAX, juiceState, kurtOpen, pickApricorn, pickBlock, tickApricorn,
  treesHere, treesKo, treeState,
} from '../engine/apricorn.mjs';
import { withJosa } from '../engine/josa.mjs';
import { payPoints } from '../engine/points.mjs';
import { playerArt } from '../engine/region.mjs';
import { isRoadStage, getStage } from '../engine/story.mjs';
import { ensureApricornStyle, treeArt } from './apricorn_style.mjs';
import { el, facilityPartyPicker, facilityShell, formatMoney, getItem, itemImg, monName } from './menus.mjs';
import { getPlayerGender, getPlayerName, qtyPicker } from './menu_kit.mjs';
import { ptCoin } from './pt_fac.mjs';
import { ptButton } from './pt_kit.mjs';

const TREE = 'apricorn_tree';
const BOX = 'apricorn_box';
const KURT = 'kurt';
const JUICE = 'aprijuice';
const STAND = 'juice_stand';
const SAVE_DELAY_MS = 300;
const SMITH = ['trainers/johto/kurt.png', '강집'];
const BARISTA = ['trainers/pokefan_female.png', '규드링크숍 점원'];

export function createApricornFeature(ctx) {
  const { db } = ctx;
  const item = (color) => getItem(db, apricornOf(color).item);
  const nameKo = (color) => item(color)?.nameKo || '규토리';
  const cost = () => (ctx.devOn() ? 0 : db.rules?.pointCosts?.look ?? 0);
  const costKo = () => (cost() ? ` · ${cost()} P` : '');
  const me = (rs) => [playerArt(db, getPlayerGender(rs)), getPlayerName(rs)];
  let paying = false;
  let saveTimer = 0;

  /** Turns that went by are written shortly after, once; a battle in progress saves by itself. */
  function saveSoon() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => { if (!ctx.isBusy()) ctx.persist(); }, SAVE_DELAY_MS);
  }

  /** A window with the points of the player beside the counter. `redraw`: the screen behind it shows what was done here. */
  function windowOf(rs, { redraw = false, ...options }) {
    ensureApricornStyle();
    const points = ptCoin('');
    const shell = facilityShell(rs, { money: false, coins: [points], ...options, onClose: options.onClose || (() => { ctx.closeModal(); if (redraw && !ctx.isBusy()) ctx.renderCurrentView({ instant: true }); }) });
    const body = el('div', { className: 'pk-apr' });
    shell.content.append(body);
    const sync = () => { points.set(`${ctx.api?.points?.balance?.() ?? 0} P`); shell.syncMoney(); };
    sync();
    return { ...shell, sync, show: (...nodes) => { sync(); body.replaceChildren(...nodes.filter(Boolean)); }, aim: (query) => body.querySelector(query)?.focus({ preventScroll: true }) };
  }

  /** One payment at a time. What was refused is said in the window and nothing changes. */
  async function pay(shell, words, then) {
    if (paying) return;
    paying = true;
    const rs = ctx.rs();
    const res = await payPoints(rs, ctx.api, cost(), { ...words, devMode: ctx.devOn() }).finally(() => { paying = false; });
    if (!res.ok) {
      shell.say(res.msg);
      return;
    }
    then(rs);
    ctx.persist();
    ctx.updateHeader();
  }

  /* ------------------------------------------------------------------ trees */

  const here = (rs) => treesHere(db, ctx.world(), rs, ctx.townHere(rs));

  function openTrees() {
    const rs = ctx.rs();
    const trees = here(rs);
    if (!trees.length) return;
    const shell = windowOf(rs, { name: TREE, title: '규토리나무', subtitle: trees[0].placeKo, who: me(rs), line: '규토리 나무가 있다!', redraw: true });
    const paint = () => {
      const { box } = apricornState(rs);
      shell.show(
        el('div', { className: 'pk-apr-list' }, trees.map((tree) => {
          const state = treeState(db, rs, tree);
          const block = pickBlock(db, rs, tree);
          return el('div', { className: `pk-apr-row ${state.ripe ? '' : 'is-bare'}`.trim() }, [
            el('span', { className: 'pk-apr-tree', 'aria-hidden': 'true', style: { backgroundImage: treeArt(tree.color) } }),
            el('div', {}, [
              el('strong', { text: nameKo(tree.color) }),
              el('small', { text: block || `열매가 열려 있어요 · 케이스에 ${box[tree.color]}개` }),
            ]),
            ptButton(state.ripe ? `딴다${costKo()}` : '빈 나무', {
              tone: 'main', disabled: Boolean(block), dataset: { pkTree: tree.id }, onClick: () => pick(tree),
            }),
          ]);
        })),
        hasBox(rs) ? el('div', { className: 'pk-apr-acts' }, [ptButton('규토리케이스를 연다', { dataset: { pkApricornOpen: 'box' }, onClick: openBox })]) : null,
      );
    };
    const pick = (tree) => {
      const block = pickBlock(db, rs, tree);
      if (block) {
        shell.say(block);
        return;
      }
      pay(shell, { reasonKo: '포켓몬 규토리 따기', whatKo: '규토리 나무를 살펴보려면' }, () => {
        const res = pickApricorn(db, rs, tree.id);
        shell.say(res.ok ? `${withJosa(nameKo(tree.color), '을', '를')} 1개 땄다! 규토리케이스에 넣었다.` : res.reason);
        paint();
      });
    };
    paint();
    ctx.openModal(shell.backdrop);
  }

  /* ------------------------------------------------------------------ the box */

  const cell = (color, n, props = {}) => el(props.onClick ? 'button' : 'div', { ...(props.onClick && { type: 'button' }), 'aria-label': `${nameKo(color)} ${n}개`, ...props, className: 'pk-apr-cell' }, [itemImg(item(color), 32), el('span', { text: `${n}` })]);

  function openBox() {
    const rs = ctx.rs();
    if (!hasBox(rs)) {
      ctx.toast('규토리케이스는 30번도로의 규토리 아저씨가 줘요.');
      return;
    }
    const { box, made } = apricornState(rs);
    const total = COLORS.reduce((sum, c) => sum + box[c], 0);
    const shell = windowOf(rs, { name: BOX, title: getItem(db, BOX_ITEM)?.nameKo || '규토리케이스', subtitle: `색마다 ${BOX_MAX}개까지`, who: me(rs), line: total ? '모은 규토리가 들어 있다.' : '케이스가 비어 있다. 규토리 나무를 찾아보자!', redraw: true });
    shell.show(
      el('div', { className: 'pk-apr-box' }, COLORS.map((c) => cell(c, box[c], { dataset: { pkApricorn: c } }))),
      hasBlender(rs) ? el('div', { className: 'pk-apr-acts' }, [ptButton('규드링크 만들기', { tone: 'main', dataset: { pkApricornOpen: 'juice' }, onClick: openJuice })]) : null,
      el('h3', { className: 'pk-fx-title', text: `규토리 나무 · ${treesKo(db)}` }),
      el('div', { className: 'pk-apr-list pk-apr-where' }, apricornTrees(db).map((tree) => {
        const state = treeState(db, rs, tree);
        return el('div', { className: `pk-apr-row ${state.ripe ? '' : 'is-bare'}`.trim(), dataset: { pkTreeAt: tree.id } }, [
          el('span', { className: 'pk-apr-tree is-small', 'aria-hidden': 'true', style: { backgroundImage: treeArt(tree.color) } }),
          el('div', {}, [el('strong', { text: tree.placeKo }), el('small', { text: `${nameKo(tree.color)} · ${state.ripe ? '열림' : `${state.turns}턴`}` })]),
        ]);
      })),
      made ? el('p', { className: 'pk-fx-note', text: `지금까지 강집에게 볼 ${made}개를 받았어요.` }) : null,
    );
    ctx.openModal(shell.backdrop);
  }

  /* ------------------------------------------------------------------ Kurt */

  function openKurt() {
    const rs = ctx.rs();
    if (!kurtOpen(db, rs)) {
      ctx.toast('강집은 지금 볼을 만들 겨를이 없어요.');
      return;
    }
    const has = () => COLORS.filter((c) => apricornState(rs).box[c] > 0);
    let color = has()[0] || '';
    const shell = windowOf(rs, {
      name: KURT, title: '강집의 공방', subtitle: ctx.townHere(rs)?.nameKo || '', who: SMITH, redraw: true,
      line: color ? '오옷 규토리를 가지고 있구나! 좋아 볼을 만들어주지!' : '각지에 있는 규토리 나무를 조사해서 열매를 모아오면 좋을 게다. 그러면 내가 볼을 만들어주지.',
    });
    const paint = () => {
      const { box } = apricornState(rs);
      shell.show(
        el('div', { className: 'pk-apr-box', role: 'group', 'aria-label': '맡길 규토리' }, COLORS.map((c) => cell(c, box[c], {
          disabled: !box[c], 'aria-pressed': String(c === color), dataset: { pkApricorn: c }, onClick: () => { color = c; paint(); shell.aim(`[data-pk-apricorn="${c}"]`); },
        }))),
        color ? order() : null,
      );
    };
    function order() {
      const ball = getItem(db, apricornOf(color).ball);
      const btn = ptButton('', { tone: 'main', dataset: { pkCraft: 'ok' }, onClick: () => make(picker.qty()) });
      const picker = qtyPicker({
        label: `${nameKo(color)} 개수`,
        allLabel: '전부',
        max: () => apricornState(rs).box[color],
        onChange: (n) => { btn.textContent = `볼 ${n}개를 만든다${costKo()}`; },
      });
      return el('div', { className: 'pk-apr-make' }, [
        el('div', { className: 'pk-apr-swap', 'aria-hidden': 'true' }, [itemImg(item(color), 32), '▶', itemImg(ball, 32)]),
        el('p', {}, [el('strong', { text: ball.nameKo }), ` · 가진 수 ${rs.bag?.[ball.slug] || 0}`, el('br'), ball.effectKo]),
        el('div', { className: 'pk-apr-pay' }, [picker.node, btn]),
      ]);
    }
    function make(qty) {
      const block = craftBlock(rs, color, qty, db);
      if (block) {
        shell.say(block);
        return;
      }
      const asked = color;
      pay(shell, { reasonKo: '포켓몬 규토리볼 만들기', whatKo: '볼을 맡기려면' }, () => {
        const res = craftBalls(rs, asked, qty, db);
        if (!apricornState(rs).box[color]) color = has()[0] || '';
        paint();
        shell.say(res.ok ? `잘 만들어졌구먼! ${getItem(db, res.ball).nameKo} ${res.qty}개다. 그것으로 잡을 수 있는지 포켓몬과 승부해보게!` : res.reason);
      });
    }
    paint();
    ctx.openModal(shell.backdrop);
  }

  /* ------------------------------------------------------------------ Aprijuice */

  /** The party, each with what it drank last; a press gives it the drink. */
  const drinkers = (rs, onPick) => facilityPartyPicker(db, rs, {
    check: (mon) => ({ ok: !mon.isEgg, label: mon.isEgg ? '알' : effectKo(mon.aprijuice) || '아직 안 마셨어요' }),
    onPick: (idx) => onPick(rs.party[idx]),
  });
  const drankKo = (mon, res) => `${withJosa(monName(db, mon), '이', '가')} ${withJosa(res.nameKo, '을', '를')} 마셨다! ${effectKo(res.effect) || '달라진 것은 없는 것 같다.'}`;

  function openJuice() {
    const rs = ctx.rs();
    if (!hasBlender(rs)) {
      ctx.toast('규셰이커는 포켓슬론돔의 규드링크숍에서 받을 수 있어요.');
      return;
    }
    const shell = windowOf(rs, { name: JUICE, title: '규셰이커', subtitle: '규드링크 만들기', who: me(rs), redraw: true });
    let sure = false;
    const say = (now) => ({
      empty: '규토리를 셰이커에 넣을 수 있습니다. 1개로도 만들 수 있지만 많이 넣으면 맛도 좋아진다!',
      shaking: now.turnsLeft > 2 ? '아직 셰이킹이 부족한 것 같다…' : '조금만 더 하면 드링크가 될 것 같다!',
      ready: '규드링크가 만들어졌습니다!',
    }[now.state]);
    function paint(line = '') {
      const now = juiceState(rs);
      const { box } = apricornState(rs);
      shell.say(line || say(now));
      shell.show(
        el('div', { className: 'pk-apr-shaker', dataset: { pkJuice: now.state } }, [
          el('span', {}, Array.from({ length: JUICE_MAX }, (_, i) => el('i', { className: now.colors[i] ? 'is-full' : '' }, [now.colors[i] ? itemImg(item(now.colors[i]), 32) : null]))),
          el('strong', { text: now.state === 'ready' ? `${now.nameKo} · ${now.servings}회분` : now.state === 'shaking' ? `배틀 ${now.turnsLeft}턴이면 완성` : '비어 있음' }),
          el('small', { text: now.state === 'empty' ? `앞으로 ${now.room}개 넣을 수 있습니다` : `${effectKo(now.effect) || '능력 변화 없음'} · 매끄러움 ${now.smooth}` }),
        ]),
        now.room ? el('div', { className: 'pk-apr-box', role: 'group', 'aria-label': '넣을 규토리' }, COLORS.map((c) => cell(c, box[c], {
          disabled: !box[c], dataset: { pkJuiceAdd: c }, onClick: () => {
            const res = addToBlender(db, rs, c);
            sure = false;
            if (res.ok) ctx.persist();
            paint(res.ok ? `${withJosa(nameKo(c), '을', '를')} 넣었다! 배틀을 하면서 셰이킹하자!` : res.reason);
            shell.aim(`[data-pk-juice-add="${c}"]:enabled`);
          },
        }))) : null,
        now.state === 'ready' ? el('h3', { className: 'pk-fx-title', text: '누구에게 먹일까?' }) : null,
        now.state === 'ready' ? drinkers(rs, (mon) => {
          const res = drinkJuice(rs, mon);
          if (res.ok) ctx.persist();
          paint(res.ok ? drankKo(mon, res) : res.reason);
        }) : null,
        now.colors.length ? el('div', { className: 'pk-apr-acts' }, [ptButton(sure ? '정말 비운다' : '셰이커를 비운다', { tone: sure ? 'warn' : 'quiet', dataset: { pkJuiceEmpty: '1' }, onClick: () => {
          if (sure && emptyBlender(rs)) ctx.persist();
          sure = !sure;
          paint();
          shell.aim('[data-pk-juice-empty]');
        } })]) : null,
      );
    }
    paint();
    ctx.openModal(shell.backdrop);
  }

  /** The juice stand of the dome: the shaker on the first visit, and five drinks ready to give. */
  function openStand() {
    const rs = ctx.rs();
    const given = giveBlender(rs);
    if (given) ctx.persist();
    const hello = given ? '규드링크숍에 잘 왔어! 규드링크를 모르는구나! 그런 너한테 이걸 주지! 규셰이커를 규토리케이스에 넣었다!' : '우정의 에너지 충전! 규드링크를 부탁해! 자자 옆의 선반에서 선택하렴!';
    const shell = windowOf(rs, { name: STAND, title: '규드링크숍', subtitle: ctx.townHere(rs)?.nameKo || '', who: BARISTA, line: hello, money: true });
    const shelf = () => shell.show(
      el('div', { className: 'pk-apr-list' }, DRINKS.map((d) => {
        const poor = !ctx.devOn() && (rs.money || 0) < d.price;
        return el('div', { className: 'pk-apr-row' }, [
          el('div', {}, [el('strong', { text: `${d.makerKo}의 ${d.nameKo}` }), el('small', { text: effectKo(d.effect) })]),
          ptButton(poor ? '돈이 모자라요' : formatMoney(d.price), { tone: 'main', disabled: poor, dataset: { pkDrink: d.id }, onClick: () => choose(d) }),
        ]);
      })),
      hasBox(rs) ? el('div', { className: 'pk-apr-acts' }, [ptButton('규셰이커를 연다', { dataset: { pkApricornOpen: 'juice' }, onClick: openJuice })]) : null,
    );
    function choose(d) {
      shell.say(`${withJosa(d.nameKo, '을', '를')} 누구에게 먹일까?`);
      shell.show(
        drinkers(rs, (mon) => {
          const res = buyDrink(rs, mon, d.id);
          if (res.ok) {
            ctx.persist();
            ctx.updateHeader();
          }
          shelf();
          shell.say(res.ok ? drankKo(mon, res) : res.reason);
        }),
        el('div', { className: 'pk-apr-acts' }, [ptButton('다른 드링크를 고른다', { tone: 'quiet', onClick: () => { shelf(); shell.say('자자 옆의 선반에서 선택하렴!'); } })]),
      );
    }
    shelf();
    ctx.openModal(shell.backdrop);
  }

  const OPEN = { [TREE]: openTrees, [BOX]: openBox, [KURT]: openKurt, [JUICE]: openJuice, [STAND]: openStand };

  return {
    kind: 'apricorn',
    facilities: Object.keys(OPEN),
    open: (id) => { if (!ctx.isBusy()) (OPEN[id] || openBox)(); },
    quick(rs) {
      const town = ctx.townHere(rs);
      const out = [];
      if (town?.facilities?.includes(KURT) && kurtOpen(db, rs)) out.push({ id: KURT, label: '강집의 공방', sub: '규토리로 볼 만들기' });
      if (town?.facilities?.includes(STAND)) out.push({ id: STAND, label: '규드링크숍', sub: '규드링크' });
      const trees = hasBox(rs) ? here(rs) : [];
      if (trees.length) {
        const ripe = trees.filter((t) => { const s = treeState(db, rs, t); return s.ripe && !s.lockKo; }).length;
        const note = ripe ? `열매 ${ripe}개` : '빈 나무';
        const road = !rs.currentFlyId && isRoadStage(getStage(db, rs.stageId));
        out.push({ id: TREE, label: road ? `규토리나무 · ${note}` : '규토리나무', sub: note });
      }
      return out;
    },
    tick(rs, turns) {
      const { changed, juice } = tickApricorn(rs, turns);
      if (changed) saveSoon();
      if (juice) ctx.toast('규드링크가 만들어졌습니다!');
    },
  };
}
