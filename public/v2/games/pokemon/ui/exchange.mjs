/** `포인트 교환소`, the window behind the points of the header: a wild Pokémon called by name, the shiny boost, today's goods (engine/exchange.mjs). */
import { createBattle } from '../engine/battle.mjs';
import { bagRoom, boostKo, boostLeft, boostMeets, goodsToday, startBoost, takeGoods } from '../engine/exchange.mjs';
import { itemNameKo } from '../engine/item_sources.mjs';
import { withJosa } from '../engine/josa.mjs';
import { callable, callPerks, callWild, wildBattleOpts } from '../engine/wild.mjs';
import { createNotice, el, getItem, getSpecies, makeImg, tapOnce } from './menu_kit.mjs';
import { facAsk, facModal, ptCoin, ptTabs, shopItemRow, shopPane } from './pt_fac.mjs';
import { ptButton, ptFacts, ptSay } from './pt_kit.mjs';
import { hasFighter, NO_FIGHTER_KO, noWildKo, wildHere } from './wild.mjs';

const TABS = [['call', '특별한 만남'], ['boost', '이로치 부스트'], ['goods', '오늘의 물건']];
const COUNT_KO = ['', '하나', '둘', '셋', '넷', '다섯', '여섯'];
const points = (n) => `${Number(n).toLocaleString('ko-KR')} P`;
const amountKo = (nameKo, qty) => withJosa(qty > 1 ? `${nameKo} ${qty}개` : nameKo, '을', '를');
const lvRange = ({ minLv, maxLv }) => (minLv === maxLv ? `Lv.${minLv}` : `Lv.${minLv}~${maxLv}`);

export function createExchangeFeature(ctx) {
  const { db } = ctx;
  let tab = TABS[0][0]; // the tab looked at last, until the game is closed
  let shown = null; // the window on screen: `sync()` after the points or the bag changed

  const balance = () => Math.max(0, Math.floor(Number(ctx.api?.points?.balance?.()) || 0));
  /** Prices of the goods stand in their table; developer mode is free like everywhere. */
  const priced = (cost) => (ctx.devOn() ? 0 : cost);
  const askFrom = () => db.rules.pointShop.askFrom;

  function open({ say = '', bad = false } = {}) {
    const purse = ptCoin('', { dataset: { pkExchange: 'points' }, 'aria-label': '가진 포인트' });
    const content = el('div', { className: 'pk-fac-content', role: 'tabpanel' });
    const modal = facModal({
      cls: 'pk-fx-exchange',
      name: 'exchange',
      title: '포인트 교환소',
      size: 'pk-modal-md',
      onClose: () => {
        shown = null;
        ctx.closeModal();
      },
    });
    const notice = createNotice(modal.panel);
    const view = { node: modal.backdrop, notice, pane: null, sync };
    const VIEWS = { call: callView, boost: boostView, goods: goodsView };
    function paint() {
      view.pane = null;
      content.dataset.pkExchangeView = tab;
      content.replaceChildren(...VIEWS[tab](view).filter(Boolean));
      sync();
    }
    function sync() {
      purse.set(points(balance()));
      view.pane?.sync();
    }
    view.paint = paint;
    modal.body.append(
      el('div', { className: 'pk-fx-purse' }, [
        purse.node,
        ptButton('카드 학습하러 가기', { dataset: { pkExchange: 'study' }, onClick: () => { shown = null; ctx.openMenu('study'); } }),
      ]),
      ptTabs('포인트로 하는 일', TABS, tab, (id) => { tab = id; paint(); }, { data: 'pkExchangeTab', cls: 'pk-fx-thirds' }).node,
      content,
    );
    shown = view;
    paint();
    ctx.openModal(modal.backdrop);
    if (say) notice(say, bad);
  }

  /** One more question before many points go. Both answers lead back to the window, unless `onYes` goes somewhere else. */
  function ask({ title, say, extra, yesKo, cost, onYes }) {
    shown = null;
    const { backdrop } = facAsk({
      name: 'exchange-ask',
      title,
      say,
      extra,
      rows: [
        [yesKo, { dataset: { pkExchangeAsk: 'yes' }, onClick: tapOnce(onYes) }, cost > 0 ? { tail: points(cost) } : undefined],
        ['그만두다', { dataset: { pkExchangeAsk: 'no' }, onClick: () => open() }],
      ],
      onClose: () => open(),
    });
    ctx.openModal(backdrop);
  }

  /* ---------------- 특별한 만남 ---------------- */

  /** `{ here, met, unmet }`, or `{ whyKo }` while nobody can be called. */
  function answering() {
    const rs = ctx.rs();
    if (rs.activeBattle && !rs.activeBattle.outcome) return { whyKo: '배틀이 끝난 뒤에 부를 수 있어요.' };
    if (ctx.screenTaken()) return { whyKo: '지금 하던 일을 마친 뒤에 부를 수 있어요.' };
    if (ctx.devOn() && rs.devNoWild) return { whyKo: noWildKo(rs, true) };
    const here = wildHere(db, ctx.world(), rs);
    if (here.whyKo) return here;
    if (!hasFighter(rs)) return { whyKo: NO_FIGHTER_KO };
    const { met, unmet } = callable(db, here.place, rs, here);
    if (met.length) return { here, met, unmet };
    return { whyKo: unmet ? '여기에는 아직 만나 본 포켓몬이 없어요. 한 번 만난 포켓몬부터 부를 수 있어요.' : '지금은 여기에서 부를 수 있는 야생 포켓몬이 없어요.', unmet };
  }

  const unmetNote = (n) => (n > 0 ? el('p', { className: 'pk-fx-note', dataset: { pkUnmet: n }, text: `아직 못 만난 포켓몬 ${n}마리` }) : null);

  function perksKo(key) {
    const { ability, ivs } = callPerks(db, key);
    return `${ability ? `숨겨진 특성 ${db.abilities[ability].nameKo} · ` : ''}개체값 ${withJosa(COUNT_KO[ivs], '이', '가')} 최고`;
  }

  function callView() {
    const { here, met, unmet, whyKo } = answering();
    if (whyKo) return [ptSay(whyKo, { dataset: { pkExchangeWhy: '1' } }), unmetNote(unmet)];
    const cost = ctx.priceOf('lure');
    return [
      ptSay(`${here.place.locationKo || here.place.nameKo}에서 누구를 부를까요?${cost ? ` 한 번에 ${points(cost)}예요.` : ''}`),
      el('div', { className: 'pk-fx-mons', role: 'group', 'aria-label': '부를 수 있는 포켓몬' }, met.map((row) => {
        const species = getSpecies(db, row.key);
        return el('button', { type: 'button', className: 'pk-fx-mon', dataset: { pkCall: row.key }, onClick: tapOnce(() => askCall(row.key)) }, [
          makeImg(species.sprites?.front, '', { size: 64, pixel: true }),
          el('strong', { text: species.nameKo }),
          el('small', { text: lvRange(row) }),
        ]);
      })),
      unmetNote(unmet),
    ];
  }

  function askCall(key) {
    const { here, met, whyKo } = answering();
    const row = met?.find((r) => r.key === key);
    if (!row) {
      open({ say: whyKo || '지금은 그 포켓몬이 여기에 없어요.', bad: true });
      return;
    }
    const species = getSpecies(db, key);
    ask({
      title: '특별한 만남',
      say: `${withJosa(species.nameKo, '을', '를')} 부를까요?`,
      extra: [el('div', { className: 'pk-fx-show' }, [
        makeImg(species.sprites?.front, '', { size: 80, pixel: true }),
        el('strong', { text: `${species.nameKo} ${lvRange(row)}` }),
        el('span', { className: 'pk-fx-perks', dataset: { pkCallPerks: key } }, ptFacts(perksKo(key))),
      ])],
      yesKo: '부른다',
      cost: ctx.priceOf('lure'),
      onYes: () => call(here, row),
    });
  }

  /** The battle is made on a copy first, then paid, then made for good: whoever has paid stands in it, even after a reload. */
  async function call(here, row) {
    if (ctx.isBusy()) {
      open({ say: '잠시 뒤에 다시 눌러 주세요.', bad: true });
      return;
    }
    let opts = null;
    const res = await ctx.payFor({
      cost: ctx.priceOf('lure'),
      reasonKo: '포켓몬 특별한 만남',
      whatKo: '포켓몬을 부르려면',
      run: (r) => {
        if (!opts) { // only at the try: once it is paid nothing may refuse
          const why = answering().whyKo;
          if (why) return { ok: false, msg: why };
          opts = {
            ...wildBattleOpts(callWild(db, here.place, r, row), here.stageId),
            ...(here.stageId ? {} : { special: { kind: 'wild' } }),
            lure: true,
          };
        }
        return { ok: true, battle: createBattle(db, { ...opts, regionState: r, devMode: ctx.devOn() }) };
      },
    });
    if (!res) return;
    if (!res.ok) {
      open({ say: res.msg, bad: true });
      return;
    }
    shown = null;
    ctx.persist();
    ctx.closeModal();
    await ctx.startBattle(opts, { prebuilt: res.battle, introText: `부르는 소리에 야생 ${withJosa(opts.wildMon.nickname, '이', '가')} 나타났다!` });
  }

  /* ---------------- 이로치 부스트 ---------------- */

  function boostView() {
    const rs = ctx.rs();
    const left = boostLeft(rs);
    const cost = ctx.priceOf('shinyBoost');
    return [
      ptSay(left ? boostKo(rs) : `야생 포켓몬을 ${boostMeets(db)}번 만나는 동안 이로치가 꼭 한 번 나와요.`, { dataset: { pkBoostSay: left } }),
      el('div', { className: 'pk-fx-paper pk-fx-boost' }, [
        el('ul', {}, [
          '몇 번째에 나올지는 그때그때 달라요.',
          '놓치거나 쓰러뜨려도 괜찮아요. 잡을 때까지 다음 만남에 또 이로치가 나와요.',
          '전설의 포켓몬과 이야기에 나오는 포켓몬, 사파리나 대회의 포켓몬은 세지 않아요.',
        ].map((text) => el('li', { text }))),
        ptButton(left ? `켜져 있어요 · 남은 만남 ${left}번` : `부스트를 켠다${cost ? ` · ${points(cost)}` : ''}`, {
          tone: 'main', cls: 'pk-fx-wide', disabled: left > 0, dataset: { pkExchange: 'boost' }, onClick: tapOnce(askBoost),
        }),
      ]),
    ];
  }

  function askBoost() {
    const cost = ctx.priceOf('shinyBoost');
    ask({
      title: '이로치 부스트',
      say: `이로치 부스트를 켤까요? 앞으로 야생 포켓몬을 ${boostMeets(db)}번 만나는 동안 이로치가 꼭 나와요.`,
      yesKo: '켠다',
      cost,
      onYes: async () => {
        const res = await ctx.payFor({ cost, reasonKo: '포켓몬 이로치 부스트', whatKo: '이로치 부스트를 켜려면', run: (r) => startBoost(db, r) });
        if (!res) return;
        if (res.ok) {
          ctx.persist();
          ctx.updateHeader();
        }
        open({ say: res.msg, bad: !res.ok });
      },
    });
  }

  /* ---------------- 오늘의 물건 ---------------- */

  const goodsRow = (slug) => goodsToday(db, ctx.rs()).find((r) => r.slug === slug);

  function goodsView(view) {
    const rs = ctx.rs();
    const pane = shopPane({
      label: '오늘의 물건',
      price: points,
      verb: '바꾼다',
      short: ({ key }) => (!goodsRow(key)?.left ? '오늘은 다 바꿨어요' : !bagRoom(rs, key) ? '가방이 가득해요' : '포인트가 모자라요'),
      onTrade: (entry, qty, total, done) => {
        if (total < askFrom()) {
          trade(entry.key, qty, total).then((res) => {
            if (!res) return;
            if (res.gone) view.paint();
            if (view.node.isConnected) view.notice(res.msg, !res.ok);
            done(res.ok);
          });
          return;
        }
        ask({
          title: '오늘의 물건',
          say: `${amountKo(entry.name, qty)} 바꿀까요?`,
          yesKo: '바꾼다',
          cost: total,
          onYes: async () => {
            const res = await trade(entry.key, qty, total);
            if (res) open({ say: res.msg, bad: !res.ok });
          },
        });
      },
    });
    let group = '';
    pane.set(goodsToday(db, rs).map(({ slug, cost, groupKo }) => {
      const sec = groupKo === group ? '' : groupKo;
      group = groupKo;
      const unit = priced(cost);
      const row = shopItemRow(rs, getItem(db, slug), {
        unit,
        max: () => Math.min(goodsRow(slug)?.left ?? 0, bagRoom(rs, slug), unit ? Math.floor(balance() / unit) : Infinity),
        sec,
        data: { pkGoods: slug },
        btnData: { pkGoodsBuy: slug },
      });
      return { ...row, meta: () => `오늘 남은 수 ${goodsRow(slug)?.left ?? 0}` };
    }));
    view.pane = pane;
    return [pane.node, el('p', { className: 'pk-fx-note', text: '밤 12시가 지나면 새 물건이 들어와요.' })];
  }

  /** null = this tap came while another one is being paid. */
  async function trade(slug, qty, total) {
    const nameKo = itemNameKo(db, slug);
    const res = await ctx.payFor({ cost: total, reasonKo: `포켓몬 교환 ${nameKo}`, whatKo: '이 물건을 바꾸려면', run: (r) => takeGoods(db, r, slug, qty) });
    if (!res?.ok) return res;
    ctx.persist();
    ctx.updateHeader();
    return { ...res, msg: `${amountKo(nameKo, qty)} 받았어요!` };
  }

  return {
    kind: 'exchange',
    open,
    onView: () => { if (shown?.node.isConnected) shown.sync(); },
  };
}
