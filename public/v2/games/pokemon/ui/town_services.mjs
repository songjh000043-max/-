/** The houses and shops of the region's facilities file (engine/town_services.mjs): one counter each, all in the windows the other facilities use. */
import {
  bargainBought, bargainPrice, buyAt, buyBargain, cornerPrizes, cutHair, facilitiesOf, fillLine, finishQuiz, floorStock, forgetBlock, forgetMove, friendLead, friendLine,
  giveItem, hairDone, heldOf, houseGift, houseLines, loadFacilities, nameBlock, quizDone, takePrize,
} from '../engine/town_services.mjs';
import { coinsOf, hasCoinCase, prizesOf } from '../engine/game_corner.mjs';
import { itemNameKo } from '../engine/item_sources.mjs';
import { withJosa } from '../engine/josa.mjs';
import { buyMachine, machineCount, MACHINE_MAX, TM_PRICE } from '../engine/machines.mjs';
import { drawLottery, trainerNo } from '../engine/people.mjs';
import { canPay, costTag, itemUseCost, needPointsKo, payPoints } from '../engine/points.mjs';
import { regionOf } from '../engine/region.mjs';
import { checkNickname, getLearnablePastMoves, NICKNAME_MAX, remindMove, renameMon } from '../engine/story.mjs';
import {
  el, facilityPartyPicker, facilityShell, formatMoney, getItem, getSpecies, itemImg, makeImg, monName, monSprite, renderMoveLearnModal,
} from './menus.mjs';
import { getMoney, getPlayerGender, getPlayerName, isEggMon } from './menu_kit.mjs';
import { facGot, ptCoin, ptTabs, shopItemRow, shopPane } from './pt_fac.mjs';
import { ptButton, ptCategory, ptMenu, ptType } from './pt_kit.mjs';
import { discIcon } from './pt_bag.mjs';
import { playLearn } from './pt_learn.mjs';

/* ------------------------------------------------------------------ */
/* The facilities file for every feature that lives on it              */
/* ------------------------------------------------------------------ */

const waiting = new WeakSet();
/**
 * The file, or null while it is still on its way: whoever asked for it on a screen gets that screen drawn again once it is here (never over a
 * window, a battle or another region). Shared by the contest, the ruins and the houses, so it is one redraw for all of them.
 */
export function facilityData(ctx) {
  const data = facilitiesOf(ctx.db);
  if (data || waiting.has(ctx.db)) return data;
  waiting.add(ctx.db);
  loadFacilities(ctx.db).then(() => {
    const redraw = (tries) => {
      if (regionOf(null) !== regionOf(ctx.db) || !ctx.stageUI.stageEl?.isConnected || ctx.rs().activeBattle) return;
      if (ctx.isBusy() || document.querySelector('.pk-modal-backdrop')) {
        if (tries > 0) setTimeout(redraw, 250, tries - 1);
      } else ctx.renderCurrentView({ instant: true });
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
${R} .pk-svc-name { display: flex; flex-wrap: wrap; gap: 8px; }
${R} .pk-svc-name input { flex: 1 1 160px; min-width: 0; min-height: 44px; padding: 4px 10px; border: 2px solid #314a62; border-radius: 4px; background: #fff; color: #283038; font: inherit; font-size: 16px; }
${R} .pk-svc-mon { display: grid; justify-items: center; gap: 4px; padding: 10px; border: 2px solid #acbdc5; background: #fff; color: #283038; }
${R} .pk-svc-mon img { width: 80px; height: 80px; object-fit: contain; image-rendering: pixelated; }
${R} .pk-svc-number { margin: 0; padding: 8px; border: 2px solid #314a62; background: #fff; color: #283038; font-size: 26px; font-weight: 800; letter-spacing: 8px; text-align: center; font-variant-numeric: tabular-nums; }
`;
  document.head.appendChild(style);
}

const CORNER = 'corner_prizes';
const UNDER = 'underground_path';

export function createTownServicesFeature(ctx) {
  ensureStyle();
  const { db } = ctx;
  const data = () => facilityData(ctx);
  const fill = (text, values) => fillLine(text, values, withJosa);
  const houseOf = (id) => facilitiesOf(db)?.houses.find((h) => h.id === id) || null;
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

  /* ---------------- shops ---------------- */

  /** Shelf of items and TMs, each at its own price. `once(slug)` = one of a kind, already gone. */
  function shelf(shell, { items = [], tms = [], priceOf = (slug) => db.items[slug]?.buyPrice, single = false, max = null, buy, thanks = '' }) {
    const rs = ctx.rs();
    const pane = shopPane({
      label: '파는 물건',
      empty: '지금은 파는 물건이 없어요.',
      single,
      onTrade: (entry, qty, total, done) => {
        const res = entry.tm ? buyMachine(db, rs, entry.tm, qty) : buy ? buy(entry.key) : buyAt(db, rs, entry.key, qty, entry.unit);
        shell.notice(res.ok ? `${withJosa(`${entry.name} ${qty}개`, '을', '를')} 샀어요.` : res.reason, !res.ok);
        if (res.ok) {
          saved();
          shell.syncMoney();
          if (thanks) shell.say(thanks);
        }
        done(res.ok);
      },
    });
    const money = (unit) => Math.floor(getMoney(rs) / unit);
    pane.set([
      ...items.filter((slug) => db.items[slug]).map((slug) => {
        const unit = priceOf(slug);
        return shopItemRow(rs, getItem(db, slug), {
          unit, max: () => Math.min(money(unit), 999 - heldOf(rs, slug), max ? max(slug) : 999), data: { pkFacItem: slug }, btnData: { pkFacBuy: slug },
        });
      }),
      ...tms.filter((slug) => db.moves[slug.slice(3)]).map((slug) => {
        const move = db.moves[slug.slice(3)];
        return {
          key: slug, tm: move.slug, icon: () => discIcon(move.type), name: move.nameKo, unit: TM_PRICE,
          count: () => machineCount(rs, move.slug), max: () => Math.min(money(TM_PRICE), MACHINE_MAX - machineCount(rs, move.slug)),
          badges: () => [ptType(db, move.type), ptCategory(move.category)],
          meta: () => `위력 ${move.power || '-'} · 명중 ${move.accuracy ?? '-'} · PP ${move.pp ?? '-'}`,
          text: String(move.descKo || '').split(' | ')[1] || '',
          data: { pkTm: move.slug }, btnData: { pkBuyTm: move.slug },
        };
      }),
    ]);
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
        stock.tms.length ? el('p', { className: 'pk-fx-note', text: `기술머신은 한 개에 ${formatMoney(TM_PRICE)}이고, 한 번 가르치면 없어져요.` }) : null,
        empty ? null : shelf(shell, stock),
      ].filter(Boolean));
    };
    const tabs = ptTabs('층', store.floors.map((f) => [f.id, f.id, { 'aria-label': `${f.id} ${f.labelKo}` }]), store.floors[floor].id, (id) => {
      floor = store.floors.findIndex((f) => f.id === id);
      paint();
    }, { data: 'pkFloor', cls: 'pk-fac-floors' });
    shell.show(tabs.node, pane);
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
    const coin = ptCoin(`${coinsOf(rs).toLocaleString('ko-KR')} 코인`, { dataset: { pkCornerCoins: '1' } });
    const shell = counter({ name: 'corner-prizes', title: '포켓몬 경품', subtitle: data().gameCorner.placeKo, who: ['trainers/clerk.png', '경품 교환원'], line: got || '모은 코인을 포켓몬과 바꿔 드려요! 레벨은 모두 15예요.', money: false, coins: [coin] });
    const pane = shopPane({
      label: '경품', empty: '', single: true, verb: '바꾼다', short: '코인이 모자라요', price: (n) => `${n.toLocaleString('ko-KR')} 코인`,
      onTrade: (entry, qty, total, done) => {
        const res = takePrize(db, data(), rs, entry.key);
        done(res.ok);
        if (!res.ok) {
          shell.notice(res.reason, true);
          return;
        }
        saved();
        coin.set(`${coinsOf(rs).toLocaleString('ko-KR')} 코인`);
        shell.say(`${withJosa(entry.name, '을', '를')} 받았다!${res.storedIn === 'pc' ? ' 지닌 포켓몬이 가득해서 PC 박스로 보냈다.' : ''}`);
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
    const res = drawLottery(rs, trainerNo(getPlayerName(rs), getPlayerGender(rs)));
    const shell = counter({ name: 'radio-tower', title: '행운의 번호', subtitle: house.title, who: house.who, money: false });
    if (res.state !== 'done') saved();
    shell.say(res.state === 'done' ? '오늘은 이미 번호를 맞춰 봤어요. 내일 또 도전해 주세요!'
      : res.state === 'won' ? `${monName(db, res.mon)}의 ID와 끝 ${res.digits}자리가 같아요! 축하합니다!` : '아쉽지만 맞는 번호가 없네요. 내일 또 도전해 주세요!');
    shell.show(
      el('p', { className: 'pk-svc-number', dataset: { pkLucky: res.state }, text: res.number }),
      ...res.items.map((it) => facGot([itemImg(getItem(db, it.slug), 40)], `${withJosa(itemNameKo(db, it.slug), '을', '를')} 받았다!`)),
    );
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
    const rows = [
      house.kind === 'radio' ? ['행운의 번호를 맞춰 본다', { dataset: { pkService: 'lucky' }, onClick: () => openLucky(house) }] : null,
      house.kind === 'radio' && !quizDone(rs, house.quiz) ? ['퀴즈에 도전한다', { dataset: { pkService: 'quiz' }, onClick: () => openQuiz(house) }] : null,
      gift ? [gift.labelKo, {
        dataset: { pkService: 'gift' },
        onClick: () => {
          if (!houseGift(data(), rs, house) || !giveItem(rs, gift.slug)) return;
          saved();
          shell.show(facGot([itemImg(getItem(db, gift.slug), 40)], `${withJosa(itemNameKo(db, gift.slug), '을', '를')} 받았다!`), talk(shell, [...gift.pages, ...gift.after]));
        },
      }] : null,
      ...(house.books || []).map((b) => [b.labelKo, { dataset: { pkService: 'book' }, onClick: () => shell.show(talk(shell, b.pages)) }]),
      ['그만둔다', { dataset: { pkService: 'leave' }, onClick: leave }],
    ].filter(Boolean);
    let steps = null;
    let menu = null;
    steps = talk(shell, houseLines(data(), rs, house), () => {
      menu = ptMenu('할 일', rows);
      shell.content.replaceChildren(menu);
    });
    shell.show(steps || menu);
    shell.open();
  }

  function openShop(house) {
    const lines = houseLines(data(), ctx.rs(), house);
    const shell = counter({ name: 'town-house', title: house.title, who: house.who, line: lines.join(' ') });
    shell.panel.dataset.pkHouse = house.id;
    shell.show(shelf(shell, { items: house.items, priceOf: (slug) => house.prices?.[slug] ?? db.items[slug].buyPrice, thanks: house.bought || '' }));
    shell.open();
  }

  function openNames(house) {
    const rs = ctx.rs();
    const cost = ctx.devOn() ? 0 : db.rules?.pointCosts?.rename ?? 3;
    const shell = counter({ name: 'town-house', title: house.title, who: house.who, line: houseLines(data(), rs, house).join(' '), money: false });
    shell.panel.dataset.pkHouse = house.id;
    let paying = false;
    const list = () => facilityPartyPicker(db, rs, {
      check: (mon) => ({ ok: !nameBlock(mon), label: nameBlock(mon) || monName(db, mon) }),
      onPick: (idx) => {
        shell.say(house.say.ask);
        const mon = rs.party[idx];
        const input = el('input', { type: 'text', maxLength: NICKNAME_MAX, value: mon.nickname, 'aria-label': '새 별명', dataset: { pkServiceName: '1' } });
        const go = async () => {
          if (paying) return;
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
          paying = true;
          const paid = await payPoints(rs, ctx.api, cost, { reasonKo: '포켓몬 별명 바꾸기', whatKo: '별명을 바꾸려면', devMode: ctx.devOn() });
          paying = false;
          if (!paid.ok) {
            shell.notice(paid.msg, true);
            return;
          }
          renameMon(rs, { area: 'party', idx }, input.value);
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
    const lines = houseLines(data(), rs, house);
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
    const cost = ctx.devOn() ? 0 : itemUseCost(db, SCALE);
    const shell = counter({ name: 'town-house', title: house.title, who: house.who, money: false });
    shell.panel.dataset.pkHouse = house.id;
    const have = el('p', { className: 'pk-fx-note' });
    const count = () => {
      have.dataset.pkScales = String(heldOf(rs, SCALE));
      have.textContent = `가진 ${itemNameKo(db, SCALE)} ${heldOf(rs, SCALE)}개`;
    };
    const party = () => {
      count();
      shell.show(have, facilityPartyPicker(db, rs, {
        check: (mon) => {
          const n = getLearnablePastMoves(db, mon).length;
          return { ok: n > 0, label: isEggMon(mon) ? '알이에요' : n ? `떠올릴 기술 ${n}개` : '떠올릴 기술이 없어요' };
        },
        onPick: moves,
      }));
    };
    const teach = async (idx, slug) => {
      const mon = rs.party[idx];
      const finish = async (at) => {
        const res = await ctx.payItem(SCALE, (r) => remindMove(db, r, { area: 'party', idx }, slug, at));
        if (res?.ok) saved();
        return res;
      };
      if (mon.moves.length >= 4 && heldOf(rs, SCALE) > 0) {
        // Choosing plays the scene of the new move at once, so a point that is missing is told first.
        if (!canPay(ctx.api, cost)) {
          shell.notice(needPointsKo('이 도구를 쓰려면', cost), true);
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
      if (!shell.backdrop.isConnected) return;
      shell.say(res.msg);
      party();
    };
    function moves(idx) {
      const mon = rs.party[idx];
      shell.say(heldOf(rs, SCALE) ? house.say.move : house.say.poor);
      const pane = shopPane({
        label: '떠올릴 기술', single: true, verb: '떠올린다', short: '하트비늘이 없어요', price: (n) => `하트비늘 ${n}개${costTag(cost)}`,
        onTrade: (entry, _qty, _total, done) => { done(true); teach(idx, entry.key); },
      });
      pane.set(getLearnablePastMoves(db, mon).map(({ slug, level }) => {
        const move = db.moves[slug];
        return {
          key: slug, icon: () => discIcon(move.type), name: move.nameKo, unit: 1, count: () => 0, max: () => Math.min(1, heldOf(rs, SCALE)),
          badges: () => [ptType(db, move.type), ptCategory(move.category)],
          meta: () => `${level ? `Lv.${level}` : '진화 기술'} · 위력 ${move.power || '-'} · 명중 ${move.accuracy ?? '-'} · PP ${move.pp ?? '-'}`,
          text: String(move.descKo || '').split(' | ')[1] || '', data: { pkRemindMove: slug }, btnData: { pkRemindGo: slug },
        };
      }));
      shell.show(have, pane.node, el('div', { className: 'pk-fx-acts' }, [ptButton('돌아간다', { onClick: () => { shell.say(house.say.ask); party(); } })]));
    }
    shell.say(line || (heldOf(rs, SCALE) ? `${house.say.scale} ${house.say.ask}` : houseLines(data(), rs, house).join(' ')));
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
        label: '잊을 기술', single: true, verb: '잊게 한다', price: () => '',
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
            onClick: async () => {
              const res = forgetMove(rs, idx, slug);
              if (!res.ok) {
                shell.notice(res.reason, true);
                return;
              }
              saved(); // kept before it is told
              await playLearn(shell.panel, db, mon, { forgot: slug });
              if (!shell.backdrop.isConnected) return;
              shell.say(fill(house.say.done, { move }));
              party();
            },
          }],
          ['아니오', { dataset: { pkForget: 'no' }, onClick: () => { shell.say(house.say.no); party(); } }],
        ]),
      );
    }
    shell.show(talk(shell, [...houseLines(data(), rs, house), house.say.ask], party));
    shell.open();
  }

  const KINDS = { talk: openTalk, radio: openTalk, shop: openShop, name: openNames, friend: openFriend, remind: openRemind, forget: openForget };

  return {
    kind: 'townServices',
    /** `dept_store` has a button of its own; here it is the store of this region. */
    opens: (id) => Boolean(facilitiesOf(db)) && (['dept_store', UNDER, CORNER].includes(id) || Boolean(houseOf(id))),
    open(id) {
      if (ctx.isBusy()) return;
      if (id === 'dept_store') openStore();
      else if (id === UNDER) openUnderground();
      else if (id === CORNER) openPrizes();
      else {
        const house = houseOf(id);
        KINDS[house.kind](house);
      }
    },
    quick(rs) {
      const all = data();
      if (!all) return [];
      const under = { id: UNDER, label: all.undergroundPath.placeKo, sub: '미용실 · 한방약 · 할인도구점' };
      const town = ctx.townHere(rs)?.id;
      if (!town) return !rs.currentFlyId && rs.stageId === all.undergroundPath.stageId ? [under] : [];
      return [
        ...all.houses.filter((h) => h.town === town).map((h) => ({ id: h.id, label: `${h.label}${houseGift(all, rs, h) ? ' · 선물' : ''}`, sub: h.sub })),
        ...(town === all.undergroundPath.town ? [under] : []),
        ...(town === all.gameCorner.town && hasCoinCase(rs) ? [{ id: CORNER, label: '포켓몬 경품', sub: '게임코너 코인 교환' }] : []),
      ];
    },
  };
}

