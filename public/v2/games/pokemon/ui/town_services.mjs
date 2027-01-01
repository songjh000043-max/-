/** The houses and shops of the region's facilities file (engine/town_services.mjs): one counter each, all in the windows the other facilities use. */
import {
  bargainBought, bargainPrice, bookRead, buyAt, buyBargain, collectorPrice, cornerPrizes, cutHair, dollsOf, facilitiesOf, feesHeld, fillLine, finishQuiz, floorStock, forgetBlock,
  forgetMove, friendLead, friendLine, giveItem, hairDone, heldOf, houseBooks, houseGift, houseLines, housesAt, learnFromTutor, loadFacilities, nameBlock, quizDone,
  readBook, remindFees, remindForFee, restAt, sellToCollector, shopItems, studioHere, takePrize, taughtMoves, tutorBlock, tutorsAt, wrapFilm,
} from '../engine/town_services.mjs';
import { coinsOf, hasCoinCase, prizesOf } from '../engine/game_corner.mjs';
import { itemNameKo } from '../engine/item_sources.mjs';
import { withJosa } from '../engine/josa.mjs';
import { buyMachine, TM_PRICE } from '../engine/machines.mjs';
import { drawLottery, trainerNo } from '../engine/people.mjs';
import { canPay, costTag, itemUseCost, needPointsKo } from '../engine/points.mjs';
import { regionOf } from '../engine/region.mjs';
import { checkNickname, formatStoryText, getLearnablePastMoves, NICKNAME_MAX, remindMove, renameMon } from '../engine/story.mjs';
import { facilityMeta, keepScroll } from './battle_controls.mjs';
import {
  el, facilityPartyPicker, facilityShell, formatMoney, getItem, getSpecies, itemImg, makeImg, monName, monSprite, renderMoveLearnModal,
} from './menus.mjs';
import { getMoney, getPlayerGender, getPlayerName, isEggMon, isOpen, tapOnce } from './menu_kit.mjs';
import { createNotice, facGot, facModal, ptCoin, ptTabs, shopItemRow, shopMachineRow, shopPane, storeSearch } from './pt_fac.mjs';
import { ptButton, ptCategory, ptMenu, ptType } from './pt_kit.mjs';
import { presentButton, presentLabel, takePresent } from './present.mjs';
import { discIcon } from './pt_bag.mjs';
import { playLearn } from './pt_learn.mjs';

/* ------------------------------------------------------------------ */
/* The facilities file for every feature that lives on it              */
/* ------------------------------------------------------------------ */

const waiting = new WeakSet();
/**
 * The file, or null while it is still on its way: whoever asked for it on a screen gets that screen drawn again once it is here (never over a
 * window, a battle or another region). Shared by the contest, the ruins and the houses, so it is one redraw for all of them.
 * `shows` = the file has something for this very screen; without it nothing is drawn again.
 */
export function facilityData(ctx, shows = () => true) {
  const data = facilitiesOf(ctx.db);
  if (data || waiting.has(ctx.db)) return data;
  waiting.add(ctx.db);
  loadFacilities(ctx.db).then(() => {
    const redraw = (tries) => {
      if (regionOf(null) !== regionOf(ctx.db) || !ctx.stageUI.stageEl?.isConnected || ctx.rs().activeBattle) return;
      if (ctx.isBusy() || document.querySelector('.pk-modal-backdrop')) {
        if (tries > 0) setTimeout(redraw, 250, tries - 1);
      } else if (shows()) ctx.renderCurrentView({ instant: true });
    };
    redraw(40);
  }, () => waiting.delete(ctx.db)); // offline: the next view asks again
  return null;
}

function ensureStyle() {
  if (document.getElementById('pk-services-style')) return;
  const R = '.game-host[data-game="pokemon"]';
  const style = document.createElement('style');
  style.id = 'pk-services-style';
  style.textContent = `
${R} .pk-svc-stack { display: grid; gap: 10px; min-width: 0; }
${R} .pk-svc-page { display: flex; flex-direction: column; gap: 8px; min-width: 0; }
${R} .pk-svc-page p { margin: 0; }
${R} .pk-svc-acts { display: flex; flex-wrap: wrap; gap: 8px; }
${R} .pk-svc-acts > .pk-pt-btn { flex: 1 1 130px; min-width: 0; min-height: 44px; white-space: normal; word-break: keep-all; }
${R} .pk-svc-name { display: flex; flex-wrap: wrap; gap: 8px; }
${R} .pk-svc-name input { flex: 1 1 160px; min-width: 0; min-height: 44px; padding: 4px 10px; border: 2px solid #314a62; border-radius: 4px; background: #fff; color: #283038; font: inherit; font-size: 16px; }
${R} .pk-svc-mon { display: grid; justify-items: center; gap: 4px; padding: 10px; border: 2px solid #acbdc5; background: #fff; color: #283038; }
${R} .pk-svc-mon img { width: 80px; height: 80px; object-fit: contain; image-rendering: pixelated; }
${R} .pk-svc-dolls { display: grid; grid-template-columns: repeat(auto-fill, minmax(64px, 1fr)); gap: 6px; margin: 0; padding: 0; list-style: none; }
${R} .pk-svc-dolls > li { display: grid; justify-items: center; gap: 2px; min-width: 0; padding: 6px 2px; border: 2px solid #acbdc5; background: #fff; color: #283038; font-size: 12px; font-weight: 600; text-align: center; word-break: keep-all; }
${R} .pk-svc-dolls img { width: 40px; height: 40px; object-fit: contain; image-rendering: pixelated; }
${R} .pk-svc-number { margin: 0; padding: 8px; border: 2px solid #314a62; background: #fff; color: #283038; font-size: 26px; font-weight: 800; letter-spacing: 8px; text-align: center; font-variant-numeric: tabular-nums; }
`;
  document.head.appendChild(style);
}

/**
 * One window of a facility that is drawn anew from the save: `view()` gives `[key, nodes]`, and another key starts at the top. `load()` reads
 * what it needs first (a failed read can be tried again). Shared by the tournament, the towers, the avenue, the medals and the hollows.
 * Returns the parts of the window with `paint()`, `notice()` and `open()`; `ready()` runs once it is drawn for the first time.
 */
export function facilityPage(ctx, { name, title, subtitle = '', size = 'pk-modal-md', load = null, view, ready = null, onClose = ctx.closeModal }) {
  ensureStyle();
  const content = el('div', { className: 'pk-svc-page' });
  const { backdrop, panel, body } = facModal({ name, title, subtitle, size, onClose, bodyChildren: [content] });
  const page = { backdrop, panel, body, content, notice: createNotice(panel), isOpen: () => isOpen(backdrop) };
  let drawn = null;
  page.paint = () => {
    const [key, nodes] = view(page);
    const focused = document.activeElement;
    const held = focused && content.contains(focused);
    keepScroll(content, () => content.replaceChildren(...nodes.filter(Boolean)));
    if (drawn !== key) body.scrollTop = 0;
    drawn = key;
    if (held) (content.querySelector('button:not(:disabled)') || panel.querySelector('[data-pk-close]'))?.focus({ preventScroll: true });
  };
  const draw = () => {
    page.paint();
    ready?.(page);
  };
  const read = async () => {
    content.replaceChildren(el('div', { className: 'pk-empty', text: '불러오는 중이에요…' }));
    try {
      await load();
    } catch {
      if (page.isOpen()) content.replaceChildren(el('div', { className: 'pk-empty', text: '정보를 불러오지 못했어요.' }), pageActs(ptButton('다시 불러온다', { tone: 'main', dataset: { pkSvcAgain: '1' }, onClick: read })));
      return;
    }
    if (page.isOpen()) draw();
  };
  page.open = () => {
    if (!load) page.paint();
    ctx.openModal(backdrop);
    if (load) read();
    else ready?.(page);
  };
  return page;
}
/** The row of buttons under such a window, each as wide as the others. */
export const pageActs = (...buttons) => el('div', { className: 'pk-svc-acts' }, buttons.filter(Boolean));
/** White text right on the slate. */
export const pageNote = (text, dataset) => el('p', { className: 'pk-fx-note', text, dataset });

const CORNER = 'corner_prizes';
const UNDER = 'underground_path';
const STUDIO = 'film_studio';

export function createTownServicesFeature(ctx) {
  ensureStyle();
  const { db } = ctx;
  const data = () => facilityData(ctx, () => service.quick(ctx.rs()).length > 0);
  const fill = (text, values) => fillLine(text, values, withJosa);
  /** A line of the story's own kind: `{player}`, `{species}`, `{move}` with the particles behind them. */
  const tale = (text, values = null) => formatStoryText(text, ctx.rs(), db, values);
  const linesOf = (house) => houseLines(data(), ctx.rs(), house).map((t) => tale(t));
  const tutorsOf = (id) => (facilitiesOf(db)?.tutors || []).filter((t) => (t.group || t.id) === id);
  const houseOf = (id) => facilitiesOf(db)?.houses?.find((h) => h.id === id) || null;
  const saved = () => {
    ctx.persist();
    ctx.updateHeader();
  };
  const leave = () => {
    ctx.closeModal();
    if (!ctx.isBusy()) ctx.renderCurrentView({ instant: true });
  };
  let floor = 0;

  /** A counter window; `open` puts it on the screen. */
  function counter(options) {
    const shell = facilityShell(ctx.rs(), { size: 'pk-modal-md', onClose: leave, ...options });
    return { ...shell, show: (...nodes) => shell.content.replaceChildren(...nodes.filter(Boolean)), open: () => ctx.openModal(shell.backdrop) };
  }

  /** What the person says, one box after another; the rest of the window waits below. */
  function talk(shell, pages, onEnd = null) {
    let at = 0;
    const row = el('div', { className: 'pk-fx-acts' });
    const step = () => {
      shell.say(pages[at]);
      if (at >= pages.length - 1) {
        row.remove();
        onEnd?.();
      }
    };
    row.append(ptButton('다음', { tone: 'main', dataset: { pkService: 'next' }, onClick: () => { at += 1; step(); } }));
    step();
    return at >= pages.length - 1 ? null : row;
  }

  /** `talk` with the names filled in, put on the screen; `onEnd` comes once the last page is there, a single page too. */
  function tell(shell, pages, onEnd = null, values = null) {
    let shown = false;
    let ended = false;
    const row = talk(shell, pages.map((t) => tale(t, values)), () => {
      if (shown) onEnd?.();
      ended = true;
    });
    shell.show(row);
    shown = true;
    if (ended) onEnd?.();
  }

  /* ---------------- shops ---------------- */

  const inHand = (unit) => Math.floor(getMoney(ctx.rs()) / unit);

  /** The rows of a shelf: items and TMs, each at its own price. */
  const shelfRows = ({ items = [], tms = [], priceOf = (slug) => db.items[slug]?.buyPrice, max = null }) => [
    ...items.filter((slug) => db.items[slug]).map((slug) => {
      const unit = priceOf(slug);
      return shopItemRow(ctx.rs(), getItem(db, slug), {
        unit, max: () => Math.min(inHand(unit), 999 - heldOf(ctx.rs(), slug), max ? max(slug) : 999), data: { pkFacItem: slug }, btnData: { pkFacBuy: slug },
      });
    }),
    ...tms.map((slug) => db.moves[slug.slice(3)]).filter(Boolean).map((move) => shopMachineRow(db, ctx.rs(), move)),
  ];

  /** What `산다` does. */
  const sellTo = (shell, { buy, thanks = '' } = {}) => (entry, qty, total, done) => {
    const rs = ctx.rs();
    const res = entry.tm ? buyMachine(db, rs, entry.tm) : buy ? buy(entry.key) : buyAt(db, rs, entry.key, qty, entry.unit);
    shell.notice(res.ok ? entry.tm ? `${entry.name} 기술머신을 샀어요. 몇 번이든 가르칠 수 있어요.` : `${withJosa(`${entry.name} ${qty}개`, '을', '를')} 샀어요.` : res.reason, !res.ok);
    if (res.ok) {
      saved();
      shell.syncMoney();
      if (thanks) shell.say(thanks);
    }
    done(res.ok);
  };

  /** A shelf with its detail window. `max(slug)` = how many of a thing may be had, `buy(slug)` = a way of buying of its own, `short` as in `shopPane`. */
  function shelf(shell, { single = false, buy, thanks, short, ...stock }) {
    const pane = shopPane({ label: '파는 물건', empty: '지금은 파는 물건이 없어요.', single, short, onTrade: sellTo(shell, { buy, thanks }) });
    pane.set(shelfRows(stock));
    pane.node.classList.add('pk-fac-stock');
    return pane.node;
  }

  function openStore() {
    const store = data().departmentStore;
    const shell = counter({ name: 'dept-store', title: store.placeKo, subtitle: ctx.townHere(ctx.rs())?.nameKo || '', who: store.who, line: store.floors[0].lineKo });
    const pane = el('div', { className: 'pk-svc-stack' });
    const paint = () => {
      const f = store.floors[floor];
      const stock = floorStock(data(), ctx.rs(), f);
      const empty = !stock.items.length && !stock.tms.length;
      shell.say((empty && f.lineKo) || (floor ? `${f.id} ${f.labelKo} 매장이에요.` : f.lineKo));
      pane.replaceChildren(...[
        stock.tms.length ? el('p', { className: 'pk-fx-note', text: `기술머신은 하나에 ${formatMoney(TM_PRICE)}이고, 한 번 사면 몇 번이든 가르칠 수 있어요.` }) : null,
        empty ? null : shelf(shell, stock),
      ].filter(Boolean));
    };
    const tabs = ptTabs('층', store.floors.map((f) => [f.id, f.id, { 'aria-label': `${f.id} ${f.labelKo}` }]), store.floors[floor].id, (id) => {
      floor = store.floors.findIndex((f) => f.id === id);
      finder.clear();
      paint();
    }, { data: 'pkFloor', cls: 'pk-fac-floors' });
    const finder = storeSearch({
      goods: () => store.floors.map((f) => [f.id, shelfRows(floorStock(data(), ctx.rs(), f))]),
      tabs,
      paneEl: pane,
      say: shell.say,
      onTrade: sellTo(shell),
      onLeave: () => {
        tabs.set(store.floors[floor].id);
        paint();
      },
    });
    shell.show(tabs.node, finder.node, pane);
    paint();
    shell.open();
  }

  /* ---------------- underground passage ---------------- */

  function openUnderground(first = 'elder') {
    const under = data().undergroundPath;
    const rs = ctx.rs();
    const shops = [...under.barbers.map((b) => [b.id, b.nameKo]), ['herb', '한방약'], ['bargain', '할인도구점'], ['tools', '도구 가게']];
    let tab = first;
    let shell = null;

    const barberPane = (barber) => {
      const { lines } = barber;
      const done = hairDone(rs);
      shell.say(done ? lines.closed : lines.hello.join(' '));
      const box = el('div', { className: 'pk-svc-stack' });
      const paint = (result = null) => box.replaceChildren(...[
        result && el('div', { className: 'pk-svc-mon', role: 'status', dataset: { pkHair: result.base } }, [monSprite(db, result.mon, 'front', 80), el('strong', { text: fill(result.textKo, { mon: monName(db, result.mon) }) })]),
        facilityPartyPicker(db, rs, {
          check: (mon) => (isEggMon(mon) ? { ok: false, label: '못 받아요' } : { ok: !hairDone(rs), label: `친밀도 ${Number(mon.happiness ?? 70)}` }),
          onPick: (idx) => {
            const res = cutHair(under, rs, barber.id, idx);
            if (!res.ok) {
              shell.say(res.reason);
              return;
            }
            saved(); // kept before it is told
            shell.syncMoney();
            shell.say(`${lines.go} ${lines.done}`);
            paint(res);
          },
        }),
      ].filter(Boolean));
      paint();
      return box;
    };

    const panes = {
      herb: () => shelf(shell, { items: under.herb.items }),
      tools: () => shelf(shell, { items: under.tools.items }),
      bargain: () => shelf(shell, {
        items: under.bargain.items,
        single: true,
        priceOf: (slug) => bargainPrice(db, under, slug),
        max: (slug) => (bargainBought(rs).includes(slug) ? 0 : 1),
        short: ({ key }) => (bargainBought(rs).includes(key) ? '오늘은 이미 샀어요' : ''),
        buy: (slug) => buyBargain(db, under, rs, slug),
        thanks: under.bargain.thanks,
      }),
    };
    // Each shop has its own person, so another tab is another counter in the same window.
    const draw = (again) => {
      const barber = under.barbers.find((b) => b.id === tab);
      const who = barber || under[tab];
      shell = counter({ name: 'underground-path', title: under.placeKo, subtitle: who.nameKo, who: [who.sprite, who.nameKo], line: who.line || '' });
      shell.panel.dataset.pkShop = tab;
      shell.show(
        ptTabs('가게', shops, tab, (id) => { tab = id; draw(true); }, { data: 'pkPathShop' }).node,
        tab === 'bargain' ? el('p', { className: 'pk-fx-note', text: `모든 도구가 하루에 하나씩이에요. ${bargainBought(rs).length ? `오늘 산 도구: ${bargainBought(rs).map((s) => itemNameKo(db, s)).join(', ')}` : ''}` }) : null,
        barber ? barberPane(barber) : panes[tab](),
      );
      shell.open();
      if (again) shell.panel.querySelector('[data-pk-path-shop].is-active')?.focus({ preventScroll: true });
    };
    draw(false);
  }

  /* ---------------- prizes of the Game Corner ---------------- */

  const SHARED = () => prizesOf(db).map(([slug]) => slug);

  function openPrizes(got = null) {
    const rs = ctx.rs();
    const levels = [...new Set(cornerPrizes(data(), rs, SHARED()).filter((p) => p.key).map((p) => p.level))];
    const coin = ptCoin(`${coinsOf(rs).toLocaleString('ko-KR')}코인`, { dataset: { pkCornerCoins: '1' } });
    const shell = counter({ name: 'corner-prizes', title: '포켓몬 경품', subtitle: data().gameCorner.placeKo, who: ['trainers/clerk.png', '경품 교환원'], line: got || `모은 코인을 포켓몬과 바꿔 드려요!${levels.length === 1 ? ` 모두 Lv.${levels[0]}!` : ''}`, money: false, coins: [coin] });
    const pane = shopPane({
      label: '경품', empty: '', single: true, verb: '바꾼다', short: '코인이 모자라요', price: (n) => `${n.toLocaleString('ko-KR')}코인`,
      onTrade: (entry, qty, total, done) => {
        const res = takePrize(db, data(), rs, entry.key);
        done(res.ok);
        if (!res.ok) {
          shell.notice(res.reason, true);
          return;
        }
        saved();
        coin.set(`${coinsOf(rs).toLocaleString('ko-KR')}코인`);
        shell.say(`${withJosa(entry.name, '을', '를')} 받았다!${res.storedIn === 'pc' ? ' 지닌 포켓몬이 가득 차서 PC로 보냈어요.' : ''}`);
      },
    });
    const coins = () => coinsOf(rs);
    pane.set(cornerPrizes(data(), rs, SHARED()).map((p) => {
      const sp = p.key && getSpecies(db, p.key);
      const item = p.slug && getItem(db, p.slug);
      return {
        key: p.key || p.slug, name: sp ? sp.nameKo : item.nameKo, unit: p.coins,
        icon: (size) => (sp ? makeImg(sp.sprites?.box || `pokemon/box/${p.key}.png`, '', { size, pixel: true }) : itemImg(item, size)),
        count: () => (sp ? 0 : heldOf(rs, p.slug)), max: () => (coins() >= p.coins ? 1 : 0),
        badges: sp ? () => sp.types.map((t) => ptType(db, t)) : null,
        text: sp ? `Lv.${p.level} ${sp.nameKo}` : item.effectKo || '',
        data: { pkPrize: p.key || p.slug }, btnData: { pkPrizeTake: p.key || p.slug },
      };
    }));
    shell.show(hasCoinCase(rs) ? null : el('p', { className: 'pk-fx-note', text: '코인케이스가 있으면 코인을 모을 수 있어요.' }), pane.node);
    shell.open();
  }

  /* ---------------- houses ---------------- */

  function openLucky(house) {
    const rs = ctx.rs();
    const mine = trainerNo(getPlayerName(rs), getPlayerGender(rs));
    const res = drawLottery(rs, mine, { take: false });
    const shell = counter({ name: 'radio-tower', title: '행운의 번호', subtitle: house.title, who: house.who, money: false });
    if (res.state !== 'done') saved();
    shell.say(res.state === 'done' ? '오늘은 이미 번호를 맞춰 봤어요. 내일 또 도전해 주세요!'
      : res.state === 'won' ? `${monName(db, res.mon)}의 ID와 끝 ${res.digits}자리가 같아요! 축하합니다!` : '아쉽지만 맞는 번호가 없네요. 내일 또 도전해 주세요!');
    const paint = (prize) => shell.show(el('p', { className: 'pk-svc-number', dataset: { pkLucky: res.state }, text: res.number }), prize);
    paint(res.ok ? el('div', { className: 'pk-fx-acts' }, [presentButton(ctx, {
      run: (r) => drawLottery(r, mine), notice: shell.notice, dataset: { pkService: 'lucky-take' },
      got: ({ items: [it] }) => paint(facGot([itemImg(getItem(db, it.slug), 40)], `${withJosa(itemNameKo(db, it.slug), '을', '를')} 받았다!`)),
    })]) : null);
    shell.open();
  }

  function openQuiz(house) {
    const { quiz } = house;
    const rs = ctx.rs();
    const player = getPlayerName(rs);
    const shell = counter({ name: 'radio-tower', title: '라디오 퀴즈', subtitle: house.title, who: house.who, money: false });
    const end = (pages) => shell.show(talk(shell, pages.map((t) => fill(t, { player }))));
    const ask = (i) => {
      const row = quiz.rows[i];
      shell.say(`${i ? `${quiz.right}! ` : ''}${i + 1}번 문제! ${row.askKo}`);
      const answer = (yes) => {
        if (yes !== row.yes) end(quiz.wrong);
        else if (i + 1 < quiz.rows.length) ask(i + 1);
        else {
          finishQuiz(rs, quiz);
          saved();
          end(quiz.win);
        }
      };
      shell.show(ptMenu('대답', [['예', { dataset: { pkQuiz: 'yes' }, onClick: () => answer(true) }], ['아니오', { dataset: { pkQuiz: 'no' }, onClick: () => answer(false) }]]));
    };
    shell.show(talk(shell, quiz.open, () => shell.content.append(ptMenu('퀴즈', [
      ['예', { dataset: { pkQuiz: 'yes' }, onClick: () => ask(0) }],
      ['아니오', { dataset: { pkQuiz: 'no' }, onClick: () => end(quiz.no) }],
    ]))));
    shell.open();
  }

  /** The lines, the present waiting behind them, and what can be done here. */
  function openTalk(house) {
    const rs = ctx.rs();
    const shell = counter({ name: 'town-house', title: house.title, who: house.who, money: false, size: 'pk-modal-sm' });
    shell.panel.dataset.pkHouse = house.id;
    const gift = houseGift(data(), rs, house);
    const books = houseBooks(data(), house);
    const back = () => shell.content.append(ptMenu('할 일', rowsNow()));
    const rowsNow = () => [
      house.kind === 'radio' ? ['행운의 번호를 맞춰 본다', { dataset: { pkService: 'lucky' }, onClick: () => openLucky(house) }] : null,
      house.kind === 'radio' && !quizDone(rs, house.quiz) ? ['퀴즈에 도전한다', { dataset: { pkService: 'quiz' }, onClick: () => openQuiz(house) }] : null,
      gift ? [presentLabel(ctx, gift.labelKo), {
        dataset: { pkService: 'gift' },
        onClick: async () => {
          const res = await takePresent(ctx, { notice: shell.notice, run: (r) => ({ ok: Boolean(houseGift(data(), r, house)) && giveItem(r, gift.slug), reason: '더 이상 담을 수 없어요.' }) });
          if (res) shell.show(facGot([itemImg(getItem(db, gift.slug), 40)], `${withJosa(itemNameKo(db, gift.slug), '을', '를')} 받았다!`), talk(shell, [...gift.pages, ...gift.after]));
        },
      }] : null,
      house.heal ? [house.heal.labelKo, {
        dataset: { pkService: 'heal' },
        onClick: () => {
          if (!restAt(rs, house)) return;
          saved(); // kept before it is told
          tell(shell, house.heal.pages, back);
        },
      }] : null,
      house.dolls ? [house.dolls.labelKo, { dataset: { pkService: 'dolls' }, onClick: () => showDolls(shell, house, back) }] : null,
      ...books.map((b) => [b.labelKo, {
        dataset: { pkService: 'book', ...(b.id ? { pkBook: b.id } : {}) },
        onClick: () => {
          if (readBook(db, rs, b)) saved();
          tell(shell, b.pages, back);
        },
      }, b.id && bookRead(db, rs, b) ? { tail: '읽음' } : {}]),
      ['그만두다', { dataset: { pkService: 'leave' }, onClick: leave }],
    ].filter(Boolean);
    let steps = null;
    let menu = null;
    steps = talk(shell, linesOf(house), () => {
      menu = ptMenu('할 일', rowsNow());
      shell.content.replaceChildren(menu);
    });
    shell.show(steps || menu);
    shell.open();
  }

  /** The dolls on the shelf, one for each entry in the Hall of Fame. */
  function showDolls(shell, house, back) {
    const keys = dollsOf(ctx.rs(), house);
    shell.say(keys.length ? tale(house.dolls.pages[0]) : '진열장이 아직 비어 있다.');
    shell.show(
      keys.length ? el('ul', { className: 'pk-svc-dolls', 'aria-label': '인형' }, keys.map((key) => {
        const sp = getSpecies(db, key);
        return el('li', { dataset: { pkDoll: key } }, [makeImg(sp.sprites?.box || `pokemon/box/${key}.png`, '', { size: 40, pixel: true }), el('span', { text: sp.nameKo })]);
      })) : null,
      el('p', { className: 'pk-fx-note', text: keys.length < house.dolls.keys.length ? '전당등록을 할 때마다 인형이 하나씩 늘어나요.' : '인형이 모두 모였어요!' }),
    );
    back();
  }

  function openShop(house) {
    const lines = linesOf(house);
    const shell = counter({ name: 'town-house', title: house.title, who: house.who, line: lines.join(' ') });
    shell.panel.dataset.pkHouse = house.id;
    shell.show(shelf(shell, { items: shopItems(data(), ctx.rs(), house), tms: house.tms, priceOf: (slug) => house.prices?.[slug] ?? db.items[slug].buyPrice, thanks: tale(house.bought || '') }));
    shell.open();
  }

  /** Somebody who pays far more for relics than any shop. */
  function openCollector(house) {
    const rs = ctx.rs();
    const relics = Object.values(db.items).filter((item) => collectorPrice(db, item.slug) > 0).sort((a, b) => collectorPrice(db, a.slug) - collectorPrice(db, b.slug));
    const held = () => relics.filter((item) => heldOf(rs, item.slug) > 0);
    const shell = counter({ name: 'town-house', title: house.title, who: house.who });
    shell.panel.dataset.pkHouse = house.id;
    const pane = shopPane({
      label: '희귀한 도구', sell: true, voice: null, empty: '팔 수 있는 희귀한 도구가 없어요.',
      onTrade: (entry, qty, total, done) => {
        const res = sellToCollector(db, rs, entry.key, qty);
        if (res.ok) saved(); // kept before it is told
        shell.notice(res.ok ? `${withJosa(`${entry.name} ${qty}개`, '을', '를')} ${formatMoney(res.money)}에 팔았어요.` : res.reason, !res.ok);
        done(res.ok);
        if (!res.ok) return;
        shell.syncMoney();
        shell.say(held().length ? house.say.bought : `${house.say.bought} ${house.say.bye}`);
        pane.set(rows());
      },
    });
    const rows = () => held().map((item) => shopItemRow(rs, item, { unit: collectorPrice(db, item.slug), sell: true, data: { pkRelic: item.slug }, btnData: { pkRelicSell: item.slug } }));
    shell.show(talk(shell, [...linesOf(house), held().length ? heldOf(rs, relics.at(-1).slug) ? house.say.crown : house.say.bye : house.say.none], () => {
      if (held().length) shell.content.replaceChildren(pane.node);
    }));
    pane.set(rows());
    shell.open();
  }

  /* ---------------- the film studio ---------------- */

  /** One short film: a move for each cut, and an end whatever was played. */
  function openStudio() {
    const film = data().pokestar;
    const shell = counter({ name: 'film-studio', title: film.nameKo, subtitle: film.titleKo, who: film.who, money: false });
    const mon = { key: film.hero.key, nickname: getSpecies(db, film.hero.key).nameKo };
    const actor = (note) => el('div', { className: 'pk-svc-mon' }, [monSprite(db, mon, 'front', 80), el('strong', { text: note })]);
    const end = (played) => {
      const res = wrapFilm(db, data(), ctx.rs(), played);
      saved(); // kept before it is told
      shell.panel.dataset.pkFilm = String(res.good);
      tell(shell, [res.endKo, film.bye], () => shell.content.append(actor(`${film.titleKo} · 대본대로 ${res.good}/${film.cuts.length}`), ptMenu('할 일', [
        ['한 번 더 찍는다', { dataset: { pkService: 'film-again' }, onClick: () => shoot(0, []) }],
        ['그만두다', { dataset: { pkService: 'leave' }, onClick: leave }],
      ])));
    };
    const shoot = (i, played) => {
      const cut = film.cuts[i];
      shell.say(cut.lineKo);
      shell.show(
        actor(`장면 ${i + 1} · 대본: ${cut.cueKo}`),
        ptMenu('쓸 기술', film.hero.moves.map((slug) => [db.moves[slug].nameKo, {
          dataset: { pkFilmMove: slug },
          onClick: tapOnce(() => {
            const next = [...played, slug];
            shell.say(slug === cut.move ? cut.goodKo : cut.badKo);
            shell.show(actor(`${withJosa(mon.nickname, '은', '는')} ${withJosa(db.moves[slug].nameKo, '을', '를')} 썼다!`), el('div', { className: 'pk-fx-acts' }, [
              ptButton(i + 1 < film.cuts.length ? '다음 장면' : '영화를 본다', { tone: 'main', dataset: { pkService: 'next' }, onClick: () => (i + 1 < film.cuts.length ? shoot(i + 1, next) : end(next)) }),
            ]));
          }),
        }])),
      );
    };
    tell(shell, film.hello, () => shell.content.append(ptMenu('할 일', [
      ['영화를 찍는다', { dataset: { pkService: 'film' }, onClick: () => shoot(0, []) }],
      ['그만두다', { dataset: { pkService: 'leave' }, onClick: leave }],
    ])));
    shell.open();
  }

  function openNames(house) {
    const rs = ctx.rs();
    const cost = ctx.devOn() ? 0 : db.rules?.pointCosts?.rename ?? 3;
    const shell = counter({ name: 'town-house', title: house.title, who: house.who, line: linesOf(house).join(' '), money: false });
    shell.panel.dataset.pkHouse = house.id;
    const list = () => facilityPartyPicker(db, rs, {
      check: (mon) => ({ ok: !nameBlock(mon), label: nameBlock(mon) || monName(db, mon) }),
      onPick: (idx) => {
        shell.say(house.say.ask);
        const mon = rs.party[idx];
        const input = el('input', { type: 'text', maxLength: NICKNAME_MAX, value: mon.nickname, 'aria-label': '새 별명', dataset: { pkServiceName: '1' } });
        const go = async () => {
          const check = checkNickname(rs, { area: 'party', idx }, input.value);
          if (!check.ok) {
            shell.notice(check.reason, true);
            return;
          }
          if (check.same) {
            shell.say(fill(house.say.same, { new: check.nickname }));
            shell.show(list());
            return;
          }
          const res = await ctx.payFor({ cost, reasonKo: '포켓몬 별명 바꾸기', whatKo: '별명을 바꾸려면', run: (r) => renameMon(r, { area: 'party', idx }, check.nickname) });
          if (!res) return;
          if (!res.ok) {
            shell.notice(res.reason, true);
            return;
          }
          saved();
          shell.say(fill(house.say.done, { new: check.nickname }));
          shell.show(list());
        };
        shell.show(el('div', { className: 'pk-svc-stack' }, [
          el('div', { className: 'pk-svc-mon' }, [monSprite(db, mon, 'front', 80), el('strong', { text: monName(db, mon) })]),
          el('div', { className: 'pk-svc-name' }, [input, ptButton(`이 이름으로 · ${cost} P`, { tone: 'main', dataset: { pkService: 'rename' }, onClick: go })]),
          el('div', { className: 'pk-fx-acts' }, [ptButton('돌아간다', { onClick: () => { shell.say(house.say.no); shell.show(list()); } })]),
        ]));
      },
    });
    shell.show(list());
    shell.open();
  }

  function openFriend(house) {
    const rs = ctx.rs();
    const mon = friendLead(rs);
    const lines = linesOf(house);
    const shell = counter({ name: 'town-house', title: house.title, who: house.who, money: false, size: 'pk-modal-sm' });
    shell.panel.dataset.pkHouse = house.id;
    const rest = mon ? el('div', { className: 'pk-svc-mon' }, [monSprite(db, mon, 'front', 80), el('strong', { text: monName(db, mon) })]) : null;
    shell.show(rest, talk(shell, mon ? [...lines, friendLine(house, mon)] : [lines[0]]));
    shell.open();
  }

  /** The move maniac: the move reminder of the detail view, across a counter. */
  function openRemind(house, line = '') {
    const rs = ctx.rs();
    const SCALE = 'heart-scale';
    const fees = remindFees(house);
    let fee = feesHeld(rs, house)[0] || fees[0];
    const feeKo = (f) => `${itemNameKo(db, f.slug)} ${f.qty}개`;
    const costOf = () => (ctx.devOn() ? 0 : itemUseCost(db, fee.slug));
    const canFee = () => heldOf(rs, fee.slug) >= fee.qty;
    const shell = counter({ name: 'town-house', title: house.title, who: house.who, money: false });
    shell.panel.dataset.pkHouse = house.id;
    const have = el('p', { className: 'pk-fx-note' });
    const count = () => {
      have.dataset.pkScales = String(heldOf(rs, fees[0].slug));
      have.textContent = `가진 ${fees.map((f) => `${itemNameKo(db, f.slug)} ${heldOf(rs, f.slug)}개`).join(' · ')}`;
    };
    const party = () => {
      count();
      shell.show(have, facilityPartyPicker(db, rs, {
        check: (mon) => {
          const n = getLearnablePastMoves(db, mon).length;
          return { ok: n > 0, label: isEggMon(mon) ? '알이에요' : n ? `떠올릴 기술 ${n}개` : '떠올릴 기술이 없어요' };
        },
        onPick: pay,
      }));
    };
    /** Two kinds of fee at hand: which one is it to be? */
    function pay(idx) {
      const held = feesHeld(rs, house);
      if (held.length < 2) {
        fee = held[0] || fees[0];
        moves(idx);
        return;
      }
      shell.say(house.say.fee);
      shell.show(have, ptMenu('무엇을 줄까요?', [
        ...held.map((f) => [feeKo(f), { dataset: { pkFee: f.slug }, onClick: () => { fee = f; moves(idx); } }]),
        ['돌아간다', { onClick: () => { shell.say(house.say.ask); party(); } }],
      ]));
    }
    const teach = async (idx, slug) => {
      const mon = rs.party[idx];
      const finish = async (at) => {
        const paid = fee;
        const res = await ctx.payItem(paid.slug, (r) => (paid.slug === SCALE && paid.qty === 1
          ? remindMove(db, r, { area: 'party', idx }, slug, at)
          : remindForFee(db, r, idx, slug, at, paid, getLearnablePastMoves(db, r.party[idx]))));
        if (res?.ok) saved();
        return res?.ok && paid.paidKo ? { ...res, msg: `${tale(paid.paidKo)} ${res.msg}` } : res;
      };
      if (mon.moves.length >= 4 && canFee()) {
        // Choosing plays the scene of the new move at once, so a point that is missing is told first.
        if (!canPay(ctx.api, costOf())) {
          shell.notice(needPointsKo('이 도구를 쓰려면', costOf()), true);
          return;
        }
        ctx.openModal(renderMoveLearnModal(db, mon, slug, {
          onReplace: async (at) => { const res = await finish(at); if (res) openRemind(house, res.msg || res.reason); },
          onSkip: () => openRemind(house),
        }));
        return;
      }
      const res = await finish(null);
      if (!res) return;
      if (!res.ok) {
        shell.notice(res.reason, true);
        return;
      }
      await playLearn(shell.panel, db, mon, { learned: slug });
      if (!isOpen(shell.backdrop)) return;
      shell.say(res.msg);
      party();
    };
    function moves(idx) {
      const mon = rs.party[idx];
      shell.say(canFee() ? house.say.move : house.say.poor);
      const pane = shopPane({
        label: '떠올릴 기술', single: true, voice: null, verb: '떠올린다', short: `${withJosa(itemNameKo(db, fee.slug), '이', '가')} ${heldOf(rs, fee.slug) ? '모자라요' : '없어요'}`, price: () => `${feeKo(fee)}${costTag(costOf())}`,
        onTrade: (entry, _qty, _total, done) => { done(true); teach(idx, entry.key); },
      });
      pane.set(getLearnablePastMoves(db, mon).map(({ slug, level }) => {
        const move = db.moves[slug];
        return {
          key: slug, icon: () => discIcon(move.type), name: move.nameKo, unit: 1, count: () => 0, max: () => (canFee() ? 1 : 0),
          badges: () => [ptType(db, move.type), ptCategory(move.category)],
          meta: () => `${level ? `Lv.${level}` : '진화 기술'} · 위력 ${move.power || '-'} · 명중 ${move.accuracy ?? '-'} · PP ${move.pp ?? '-'}`,
          text: String(move.descKo || '').split(' | ')[1] || '', data: { pkRemindMove: slug }, btnData: { pkRemindGo: slug },
        };
      }));
      shell.show(have, pane.node, el('div', { className: 'pk-fx-acts' }, [ptButton('돌아간다', { onClick: () => { shell.say(house.say.ask); party(); } })]));
    }
    shell.say(line || (feesHeld(rs, house).length ? `${house.say.scale} ${house.say.ask}` : linesOf(house).join(' ')));
    party();
    shell.open();
  }

  /** The move deleter: one Pokémon, one of its moves, and asked once more before it is gone. */
  function openForget(house) {
    const rs = ctx.rs();
    const shell = counter({ name: 'town-house', title: house.title, who: house.who, money: false });
    shell.panel.dataset.pkHouse = house.id;
    const back = (label, onClick) => el('div', { className: 'pk-fx-acts' }, [ptButton(label, { dataset: { pkService: 'back' }, onClick })]);
    const party = () => shell.show(facilityPartyPicker(db, rs, {
      check: (mon) => ({ ok: !forgetBlock(mon), label: forgetBlock(mon) || `기술 ${mon.moves.length}개` }),
      onPick: moves,
    }));
    const askParty = () => { shell.say(house.say.ask); party(); };
    function moves(idx) {
      shell.say(house.say.move);
      const pane = shopPane({
        label: '잊을 기술', single: true, voice: null, verb: '잊게 한다', price: () => '',
        onTrade: (entry, _qty, _total, done) => { done(true); sure(idx, entry.key); },
      });
      pane.set(rs.party[idx].moves.map(({ slug }) => {
        const move = db.moves[slug];
        return {
          key: slug, icon: () => discIcon(move.type), name: move.nameKo, unit: 0, count: () => 0, max: () => 1,
          badges: () => [ptType(db, move.type), ptCategory(move.category)],
          meta: () => `위력 ${move.power || '-'} · 명중 ${move.accuracy ?? '-'} · PP ${move.pp ?? '-'}`,
          text: String(move.descKo || '').split(' | ')[1] || '', data: { pkForgetMove: slug }, btnData: { pkForgetGo: slug },
        };
      }));
      shell.show(pane.node, back('돌아간다', askParty));
    }
    function sure(idx, slug) {
      const mon = rs.party[idx];
      const move = db.moves[slug].nameKo;
      shell.say(fill(house.say.sure, { move }));
      shell.show(
        el('div', { className: 'pk-svc-mon' }, [monSprite(db, mon, 'front', 80), el('strong', { text: `${monName(db, mon)} · ${move}` })]),
        ptMenu('대답', [
          ['예', {
            dataset: { pkForget: 'yes' },
            onClick: tapOnce(async () => {
              const res = forgetMove(rs, idx, slug);
              if (!res.ok) {
                shell.notice(res.reason, true);
                return;
              }
              saved(); // kept before it is told
              await playLearn(shell.panel, db, mon, { forgot: slug });
              if (!isOpen(shell.backdrop)) return;
              shell.say(fill(house.say.done, { move }));
              party();
            }),
          }],
          ['아니오', { dataset: { pkForget: 'no' }, onClick: () => { shell.say(house.say.no); party(); } }],
        ]),
      );
    }
    shell.show(talk(shell, [...houseLines(data(), rs, house), house.say.ask], party));
    shell.open();
  }

  /* ---------------- move tutors ---------------- */

  /** What the learning of `tutor.move` looks like: the choice of the move to forget, the scene, and what the tutor says to it. */
  async function teach(shell, tutor, idx, { before = [], after, again }) {
    const rs = ctx.rs();
    const mon = rs.party[idx];
    const values = { species: mon.key, move: tutor.move };
    const learn = (slot) => {
      const res = learnFromTutor(db, data(), rs, tutor.id, idx, slot);
      if (res.ok) saved(); // kept before it is told
      return res;
    };
    const end = (target) => tell(target, after, () => again(target), values);
    if (mon.moves.length >= 4) {
      ctx.openModal(renderMoveLearnModal(db, mon, tutor.move, {
        onReplace: (slot) => {
          const res = learn(slot);
          const next = tutorCounter(tutor);
          if (res.ok) end(next);
          else {
            next.say(res.reason);
            again(next);
          }
          next.open();
        },
        onSkip: () => openTutor(tutor.group || tutor.id, tutor.say?.no),
      }));
      return;
    }
    const res = learn(null);
    if (!res.ok) {
      shell.notice(res.reason, true);
      return;
    }
    if (before.length) await new Promise((next) => { tell(shell, before, () => shell.content.append(el('div', { className: 'pk-fx-acts' }, [ptButton('배운다', { tone: 'main', dataset: { pkTutor: 'go' }, onClick: next })])), values); });
    await playLearn(shell.panel, db, mon, { learned: tutor.move });
    if (isOpen(shell.backdrop)) end(shell);
  }

  const tutorCounter = (tutor) => {
    const shell = counter({ name: 'move-tutor', title: tutor.label, subtitle: tutor.title, who: tutor.npc, money: false });
    shell.panel.dataset.pkTutorOf = tutor.group || tutor.id;
    return shell;
  };
  const tutorNote = (text) => el('p', { className: 'pk-fx-note', text: `${text} 이 지방에서 배운 기술 ${taughtMoves(db, ctx.rs()).length}/${data().tutors.length}` });
  const tutorEnd = (id) => (shell) => shell.content.append(ptMenu('할 일', [
    ['한 번 더 배운다', { dataset: { pkTutor: 'again' }, onClick: () => openTutor(id) }], ['그만두다', { dataset: { pkTutor: 'leave' }, onClick: leave }],
  ]));

  /** A move tutor: free, and as often as wanted. `line` = what is said instead of the greeting. */
  function openTutor(id, line = '') {
    const rs = ctx.rs();
    const all = tutorsOf(id);
    const [tutor] = all;
    if (all.length > 1) {
      (tutor.need?.lead ? openMaster : openShards)(id, all, line);
      return;
    }
    const { item, qty = 1 } = tutor.need || {};
    const move = db.moves[tutor.move].nameKo;
    const shell = tutorCounter(tutor);
    const again = tutorEnd(id);
    const choose = () => {
      shell.say(tale(tutor.say.ask));
      const party = facilityPartyPicker(db, rs, {
        check: (mon) => { const why = tutorBlock(db, rs, tutor, mon); return { ok: !why, label: why || '배울 수 있어요' }; },
        onPick: (idx) => teach(shell, tutor, idx, { after: (rs.playerGender === 'female' && tutor.say.doneF) || tutor.say.done, again }),
      });
      shell.show(tutorNote(item ? `${itemNameKo(db, item)} ${qty}개를 건네고 배워요.` : '몇 번이든 무료로 배울 수 있어요.'), party);
    };
    const menu = () => shell.content.append(ptMenu('대답', [
      [`${withJosa(move, '을', '를')} 배운다`, { dataset: { pkTutor: 'yes' }, onClick: choose }],
      ['그만두다', { dataset: { pkTutor: 'no' }, onClick: () => { shell.say(tale(tutor.say.no)); shell.show(); again(shell); } }],
    ]));
    if (item && heldOf(rs, item) < qty) {
      shell.say(tale(tutor.say.poor));
      shell.show(tutorNote(`${itemNameKo(db, item)} ${qty}개가 있으면 ${withJosa(move, '을', '를')} 배울 수 있어요.`));
    } else tell(shell, line ? [line] : tutor.say.teach, menu);
    shell.open();
  }

  /** The one who looks at the Pokémon in front, and has one move for each of three. */
  function openMaster(id, all, line) {
    const rs = ctx.rs();
    const { say } = all.find((t) => t.say);
    const lead = rs.party?.[0] || null;
    const tutor = all.find((t) => t.need.lead === String(lead?.key)) || null;
    const why = tutor ? tutorBlock(db, rs, tutor, lead) : '';
    const shell = tutorCounter(all[0]);
    const values = { species: lead?.key, move: tutor?.move };
    if (tutor && (lead.moves || []).some((m) => m.slug === tutor.move)) tell(shell, say.known);
    else if (!tutor || why) {
      const names = all.map((t) => getSpecies(db, t.need.lead).nameKo).join(' · ');
      const hint = tutorNote(`${names} 가운데 하나를 맨 앞에 두고 친밀도를 ${all[0].need.happiness}까지 올리면 배울 수 있어요.${why ? ` 지금은 ${why}.` : ''}`);
      tell(shell, [say.hello[0], say.other], () => shell.content.append(hint), values);
    } else {
      tell(shell, line ? [line] : [...say.hello, ...say.teach], () => shell.content.append(ptMenu('대답', [
        [`${withJosa(db.moves[tutor.move].nameKo, '을', '를')} 배운다`, { dataset: { pkTutor: 'yes' }, onClick: () => teach(shell, { ...tutor, say }, 0, { before: say.go, after: say.done, again: () => {} }) }],
        ['그만두다', { dataset: { pkTutor: 'no' }, onClick: () => tell(shell, [say.no]) }],
      ])), values);
    }
    shell.open();
  }

  /** Somebody who teaches many moves, each for some of one kind of shard and a point: the move first, then who learns it. */
  function openShards(id, all, line) {
    const rs = ctx.rs();
    const cost = ctx.devOn() ? 0 : 1;
    const { item } = all[0].need;
    const shell = tutorCounter(all[0]);
    const have = el('p', { className: 'pk-fx-note' });
    const count = () => {
      have.dataset.pkShards = String(heldOf(rs, item));
      have.textContent = `가진 ${itemNameKo(db, item)} ${heldOf(rs, item)}개 · 이 지방에서 배운 기술 ${taughtMoves(db, rs).length}/${data().tutors.length}`;
    };
    const list = (say) => {
      count();
      shell.say(say);
      const pane = shopPane({
        label: '배울 기술', single: true, voice: null, verb: '배운다', short: `${withJosa(itemNameKo(db, item), '이', '가')} 모자라요`, price: (n) => `${itemNameKo(db, item)} ${n}개${costTag(cost)}`,
        onTrade: (entry, _qty, _total, done) => { done(true); party(all.find((t) => t.move === entry.key)); },
      });
      pane.set(all.map((t) => {
        const move = db.moves[t.move];
        return {
          key: t.move, icon: () => discIcon(move.type), name: move.nameKo, unit: t.need.qty, count: () => 0, max: () => (heldOf(rs, item) >= t.need.qty ? 1 : 0),
          badges: () => [ptType(db, move.type), ptCategory(move.category)],
          meta: () => `위력 ${move.power || '-'} · 명중 ${move.accuracy ?? '-'} · PP ${move.pp ?? '-'}`,
          text: String(move.descKo || '').split(' | ')[1] || '', data: { pkShardMove: t.move }, btnData: { pkShardGo: t.move },
        };
      }));
      shell.show(have, pane.node);
    };
    const party = (tutor) => {
      const move = db.moves[tutor.move].nameKo;
      shell.say(`어느 포켓몬에게 ${withJosa(move, '을', '를')} 가르칠까요?`);
      const back = ptButton('돌아간다', { dataset: { pkService: 'back' }, onClick: () => list('어떤 기술을 가르쳐 줄까요?') });
      shell.show(have, facilityPartyPicker(db, rs, {
        check: (mon) => { const why = tutorBlock(db, rs, tutor, mon); return { ok: !why, label: why || '배울 수 있어요' }; },
        onPick: (idx) => learn(tutor, idx),
      }), el('div', { className: 'pk-fx-acts' }, [back]));
    };
    const learn = async (tutor, idx) => {
      const mon = rs.party[idx];
      const pay = async (slot) => {
        const res = await ctx.payFor({ cost, reasonKo: '포켓몬 기술가르침', whatKo: '기술을 배우려면', run: (r) => learnFromTutor(db, data(), r, tutor.id, idx, slot) });
        if (res?.ok) saved(); // kept before it is told
        return res;
      };
      const told = `${withJosa(mon.nickname, '은', '는')} ${withJosa(db.moves[tutor.move].nameKo, '을', '를')} 배웠다!`;
      if (mon.moves.length >= 4) {
        // Choosing plays the scene of the new move at once, so a point that is missing is told first.
        if (!canPay(ctx.api, cost)) {
          shell.notice(needPointsKo('기술을 배우려면', cost), true);
          return;
        }
        ctx.openModal(renderMoveLearnModal(db, mon, tutor.move, {
          onReplace: async (slot) => { const res = await pay(slot); if (res) openTutor(id, res.ok ? told : res.reason); },
          onSkip: () => openTutor(id),
        }));
        return;
      }
      const res = await pay(null);
      if (!res) return;
      if (!res.ok) {
        shell.notice(res.reason, true);
        return;
      }
      await playLearn(shell.panel, db, mon, { learned: tutor.move });
      if (isOpen(shell.backdrop)) list(told);
    };
    list(line || `${withJosa(itemNameKo(db, item), '을', '를')} 가져오면 기술을 가르쳐 줄게요!`);
    shell.open();
  }

  const KINDS = { talk: openTalk, radio: openTalk, shop: openShop, name: openNames, friend: openFriend, remind: openRemind, forget: openForget, collector: openCollector };

  const service = {
    kind: 'townServices',
    /** `dept_store` has a button of its own; here it is the store of this region. */
    opens(id) {
      const all = facilitiesOf(db);
      const own = { dept_store: all?.departmentStore, [UNDER]: all?.undergroundPath, [CORNER]: all?.gameCorner, [STUDIO]: all?.pokestar };
      return Boolean(own[id] || (all && (houseOf(id) || tutorsOf(id).length)));
    },
    open(id) {
      if (ctx.isBusy()) return;
      if (id === 'dept_store') openStore();
      else if (id === UNDER) openUnderground();
      else if (id === CORNER) openPrizes();
      else if (id === STUDIO) openStudio();
      else if (houseOf(id)) KINDS[houseOf(id).kind](houseOf(id));
      else openTutor(id);
    },
    quick(rs) {
      const all = data();
      if (!all) return [];
      // Not every region has a passage or prizes of its own.
      const { undergroundPath: path, gameCorner: corner } = all;
      const under = path?.placeKo ? [{ id: UNDER, label: path.placeKo }] : [];
      const town = ctx.townHere(rs)?.id || null;
      const stage = rs.currentFlyId ? null : rs.stageId;
      const seen = new Set();
      const tutors = tutorsAt(all, rs, [town, stage].filter(Boolean)).filter((t) => !seen.has(t.group || t.id) && seen.add(t.group || t.id));
      const { departmentStore: store } = all;
      return [
        // A store on a road: one in a town has its button there.
        ...(store?.at && store.at === stage ? [{ id: 'dept_store', label: store.placeKo, sub: store.floors.map((f) => f.labelKo).join(' · ') }] : []),
        ...(studioHere(all, rs, ctx.townHere(rs)) ? [{ id: STUDIO, label: '영화 촬영', sub: all.pokestar.titleKo }] : []),
        ...housesAt(all, { town, stage, done: rs.completedStages }).map((h) => ({ id: h.id, label: `${h.label}${houseGift(all, rs, h) ? ' · 선물' : ''}`, sub: h.sub })),
        ...((town ? path?.town === town : path?.stageId && path.stageId === stage) ? under : []),
        ...(town && corner?.town === town && hasCoinCase(rs) ? [{ id: CORNER, label: '포켓몬 경품' }] : []),
        // A window of the game itself whose door is on this road (`elsewhere[].at`).
        ...(all.elsewhere || []).filter((e) => e.at && e.at === stage).map(({ id }) => ({ id, ...facilityMeta(id) })),
        ...tutors.map((t) => ({ id: t.group || t.id, label: t.label, sub: t.need?.lead || t.group ? '' : db.moves[t.move].nameKo })),
      ];
    },
  };
  return service;
}

