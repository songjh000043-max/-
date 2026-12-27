/** Trainer Tower: the counter with the record board, the floors of a run and the owner on the roof (facility contract: `features` in main.mjs). Rules live in engine/trainer_tower.mjs. */
import { isOpen } from './menu_kit.mjs';
import * as T from '../engine/trainer_tower.mjs';
import { facilitiesOf, loadFacilities } from '../engine/town_services.mjs';
import { withJosa } from '../engine/josa.mjs';
import { keepScroll } from './battle_controls.mjs';
import { createNotice, el, facilityStockList, getItem, itemImg, makeImg } from './menus.mjs';
import { facCounter, facGot, facModal, facPartyPicker, ptCoin } from './pt_fac.mjs';
import { ptButton } from './pt_kit.mjs';

const TOWER = 'trainer_tower';
const TITLE = '트레이너타워';

const R = '.game-host[data-game="pokemon"]';
const CSS = `
${R} .pk-tt { display: flex; flex-direction: column; gap: 8px; min-width: 0; }
${R} .pk-tt p { margin: 0; }
${R} .pk-tt-courses { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
${R} .pk-tt-box { display: flex; flex-direction: column; gap: 6px; min-width: 0; color: #283038; word-break: keep-all; }
${R} .pk-tt-box > strong { font-size: 16px; }
${R} .pk-tt-box > small { font-size: 12px; line-height: 1.4; color: #506070; }
${R} .pk-tt-best { font-size: 14px; font-weight: 700; }
${R} .pk-tt-box > .pk-pt-btn { margin-top: auto; }
${R} .pk-tt-foes { display: flex; flex-wrap: wrap; gap: 8px; }
${R} .pk-tt-foe { display: flex; flex: 1 1 130px; align-items: center; gap: 8px; min-width: 0; color: #283038; }
${R} .pk-tt-foe img { flex: none; image-rendering: pixelated; }
${R} .pk-tt-foe span { min-width: 0; font-size: 14px; font-weight: 700; line-height: 1.3; word-break: keep-all; }
${R} .pk-tt-foe small { display: block; font-size: 12px; font-weight: 500; color: #506070; }
${R} .pk-tt-foe.is-done img { opacity: .45; }
${R} .pk-tt-acts { display: flex; flex-wrap: wrap; gap: 8px; }
${R} .pk-tt-acts > .pk-pt-btn { flex: 1 1 130px; min-height: 44px; min-width: 0; white-space: normal; word-break: keep-all; }
/* Nobody to choose until an item is: the team is only looked at, not barred. */
${R} .pk-fx .pk-tt .pk-ptc.pk-target-card:disabled > :is(.pk-ptc-plate, .pk-ptc-mon) { filter: none; }
${R} .pk-tt-items { display: flex; flex-wrap: wrap; gap: 6px; }
${R} .pk-tt-items > .pk-pt-btn { display: inline-flex; align-items: center; gap: 4px; min-height: 40px; max-width: 100%; }
/* The slots of the party screen need its width: three figures of HP beside Lv.100, on systems with wide letters too. */
@container pk-modal (max-width: 400px) {
  ${R} .pk-fx > .pk-modal-body .pk-tt .pk-fx-party { margin-inline: -8px; }
}
@container pk-modal (max-width: 340px) {
  ${R} .pk-tt-courses { grid-template-columns: minmax(0, 1fr); }
}
`;

function ensureStyles() {
  if (document.getElementById('pk-trainer-tower-style')) return;
  document.head.appendChild(el('style', { id: 'pk-trainer-tower-style', text: CSS }));
}

const note = (text, dataset) => el('p', { className: 'pk-fx-note', text, dataset });
const btn = (text, onClick, { tone = '', data, ...props } = {}) => ptButton(text, { tone, dataset: data, onClick, ...props });

export function createTrainerTowerFeature(ctx) {
  ensureStyles();
  const { db } = ctx;
  let modal = null;
  let notice = null;
  let starting = false;
  let data = null; // `trainerTower` of the region's facilities file
  // On screen only; everything that matters is saved in rs.trainerTower.
  // `talk`: { who, pages, at }, `done`: how the last course ended, `item`: the medicine chosen, `leave`: asked whether to go back.
  let ui = {};
  const tower = () => T.towerOf(ctx.rs());

  async function openWindow(keep = {}) {
    if (starting) return;
    ui = { ...keep };
    const content = el('div', { className: 'pk-tt' });
    modal = facModal({ name: TOWER, title: TITLE, size: 'pk-modal-md', onClose: ctx.closeModal, bodyChildren: [content] });
    modal.content = content;
    notice = createNotice(modal.panel);
    const mine = modal;
    data = facilitiesOf(db)?.trainerTower || null;
    if (data) paint();
    else content.append(el('div', { className: 'pk-empty', text: '불러오는 중이에요…' }));
    ctx.openModal(modal.backdrop);
    if (!data) {
      try {
        data = (await loadFacilities(db)).trainerTower;
      } catch {
        if (mine === modal && isOpen(mine.backdrop)) {
          content.replaceChildren(el('div', { className: 'pk-empty', text: '정보를 불러오지 못했어요.' }), btn('다시 불러온다', () => openWindow(keep), { tone: 'main' }));
        }
        return;
      }
      if (mine !== modal || !isOpen(mine.backdrop)) return;
      paint();
    }
    const got = T.claimPrizes(ctx.rs());
    if (!got.length) return;
    ctx.persist();
    notice(`맡아 둔 ${withJosa(got.map((slug) => getItem(db, slug).nameKo).join(', '), '을', '를')} 받았어요!`);
  }

  function paint() {
    const { content, body } = modal;
    const view = ui.talk ? 'talk' : tower().run ? 'run' : ui.shop ? 'shop' : 'lobby';
    const focused = document.activeElement;
    const back = focused && content.contains(focused);
    const nodes = { talk: talkView, run: runView, shop: shopView, lobby: lobbyView }[view]();
    keepScroll(content, () => content.replaceChildren(...nodes.filter(Boolean)));
    if (content.dataset.ttView !== view) body.scrollTop = 0;
    content.dataset.ttView = view;
    if (back) content.querySelector('button:not(:disabled)')?.focus({ preventScroll: true });
  }
  const set = (next) => { ui = { ...ui, leave: false, ...next }; paint(); };

  const counter = (line, who = data.who, coins = []) => facCounter({ sprite: who[0], name: who[1], line, coins }).node;

  /* ---------------- counter ---------------- */

  function talkView() {
    const { who, pages, at, got } = ui.talk;
    const last = at >= pages.length - 1;
    return [
      counter(pages[at], who),
      got ? facGot([itemImg(getItem(db, got.slug), 32)], got.text, { dataset: { ttPrize: got.slug } }) : null,
      el('div', { className: 'pk-tt-acts' }, [
        btn(last ? '접수처로 돌아간다' : '계속', () => set({ talk: last ? null : { ...ui.talk, at: at + 1 } }), { tone: 'main', data: { ttNext: String(at) } }),
      ]),
    ];
  }

  function lobbyView() {
    const rs = ctx.rs();
    const { best, clears } = tower();
    const why = T.towerBlock(rs);
    return [
      counter(ui.lost ? data.say.lost[1] : why ? data.say.noMon[1] : data.say.ask[0]),
      ui.lost ? note(`${withJosa(ui.lost.jobKo, '이', '가')} 말했다. 「${ui.lost.winKo}」`, { ttLost: ui.lost.id }) : null,
      el('div', { className: 'pk-tt-courses' }, T.COURSE_IDS.map((id) => {
        const { nameKo, ruleKo } = T.COURSES[id];
        return el('section', { className: 'pk-fx-paper pk-tt-box', 'aria-label': nameKo, dataset: { ttBoard: `${id}:${best[id]}:${clears[id]}` } }, [
          el('strong', { text: nameKo }),
          el('small', { text: `${T.FLOORS}층 · ${ruleKo}` }),
          el('span', { className: 'pk-tt-best', text: best[id] ? `최고 기록 ${best[id]}턴` : '아직 기록이 없어요' }),
          el('small', { text: clears[id] ? `${clears[id]}번 올랐어요` : '처음 오르면 상품을 받아요' }),
          btn('도전한다', () => start(id), { tone: 'main', disabled: Boolean(why), data: { ttStart: id }, 'aria-label': `${nameKo} 코스에 도전한다` }),
        ]);
      })),
      note('들어갈 때 모두 회복하고, 층 사이에는 쉬지 않아요. 상대는 내 파티의 가장 높은 레벨에 맞춰 나와요.'),
      note('끝나거나 그만두면 파티는 들어오기 전 모습 그대로예요. 쓴 도구는 돌아오지 않아요.'),
      el('div', { className: 'pk-tt-acts' }, [
        btn('설명을 듣는다', () => set({ talk: { who: data.who, pages: data.say.explain, at: 0 } }), { data: { ttExplain: '1' } }),
        btn('도구를 산다', () => set({ shop: true }), { data: { ttShop: '1' } }),
      ]),
    ];
  }

  function shopView() {
    const money = () => `${Number(ctx.rs().money || 0).toLocaleString('ko-KR')}원`;
    const purse = ptCoin(money());
    const stock = facilityStockList(db, ctx.rs(), data.shop, {
      notice,
      onBought: () => {
        ctx.persist();
        ctx.updateHeader();
        purse.set(money());
      },
    });
    return [
      counter(data.say.hello[0], data.who, [purse]),
      stock.listEl,
      el('div', { className: 'pk-tt-acts' }, [btn('뒤로', () => set({ shop: false }), { data: { ttBack: '1' } })]),
    ];
  }

  function start(course) {
    const res = T.startTower(ctx.rs(), course);
    if (!res.ok) {
      notice(res.reason, true);
      return;
    }
    ctx.persist();
    set({ lost: null, item: null, fresh: true });
  }

  /* ---------------- on the way up ---------------- */

  function runView() {
    const { run } = tower();
    const { nameKo } = T.COURSES[run.course];
    const foes = T.floorTrainers(data, run);
    const ready = T.canGoOn(run);
    return [
      counter(!ready ? '싸울 수 있는 포켓몬이 없습니다. 도구로 기운을 차리게 해 주세요' : ui.fresh ? data.say.go[0] : data.say.keepOn[0], data.who, [ptCoin(`${run.turns}턴`, { dataset: { ttTurns: String(run.turns) } })]),
      note(`${nameKo} · ${run.floor}층 / ${T.FLOORS}층 · 상대는 모두 Lv.${run.level}`, { ttFloor: `${run.floor}:${run.bout}` }),
      el('div', { className: 'pk-tt-foes' }, foes.map((foe, i) => el('div', {
        className: `pk-fx-paper pk-tt-foe ${i < run.bout ? 'is-done' : ''}`, dataset: { ttFoe: foe.id },
      }, [
        makeImg(foe.sprite, '', { size: 56 }),
        el('span', {}, [foe.jobKo, el('small', { text: i < run.bout ? '이겼어요' : i === run.bout ? `포켓몬 ${foe.mons.length}마리` : '다음 차례' })]),
      ]))),
      ...teamView(run),
      note('창을 닫아도 지금 층이 저장돼요. 다음에 이어서 오를 수 있어요.'),
      // The second tap has to land on the other button, so a double tap never ends a run.
      ui.leave ? el('div', { className: 'pk-tt-acts' }, [
        btn('계속 오른다', () => set({}), { data: { ttStay: '1' } }),
        btn('정말 돌아간다', leave, { tone: 'warn', data: { ttLeaveYes: '1' } }),
      ]) : el('div', { className: 'pk-tt-acts' }, [
        btn('승부한다', fight, { tone: 'main', disabled: !ready, data: { ttFight: '1' } }),
        btn('로비로 돌아간다', () => set({ leave: true }), { data: { ttLeave: '1' } }),
      ]),
    ];
  }

  /** The copies that fight here, and the medicine for them. */
  function teamView(run) {
    const rs = ctx.rs();
    const items = T.towerMedicine(db, rs);
    const item = items.includes(ui.item) ? ui.item : null;
    return [
      facPartyPicker(db, { party: run.team }, {
        label: item ? '도구를 쓸 포켓몬' : '도전하는 포켓몬',
        check: () => ({ ok: Boolean(item), label: '' }),
        onPick: (idx) => {
          const res = T.useTowerItem(db, rs, item, idx);
          notice(res.msg, !res.ok);
          if (!res.ok) return;
          ctx.persist();
          paint();
        },
      }),
      ui.bag ? note(!items.length ? '가방에 회복 도구가 없어요.' : item ? `${withJosa(getItem(db, item).nameKo, '을', '를')} 누구에게 쓸까요?` : '쓸 도구를 골라 주세요.') : null,
      ui.bag ? el('div', { className: 'pk-tt-items', role: 'group', 'aria-label': '회복 도구' }, items.map((slug) => ptButton('', {
        'aria-pressed': String(item === slug), dataset: { ttItem: slug }, onClick: () => set({ item: item === slug ? null : slug }),
      }, [itemImg(getItem(db, slug), 24), `${getItem(db, slug).nameKo} ×${rs.bag[slug]}`]))) : null,
      el('div', { className: 'pk-tt-acts' }, [
        btn(ui.bag ? '가방을 닫는다' : '가방에서 회복한다', () => set({ bag: !ui.bag, item: null }), { 'aria-expanded': String(Boolean(ui.bag)), data: { ttBag: '1' } }),
      ]),
    ];
  }

  function leave() {
    T.leaveTower(ctx.rs());
    ctx.persist();
    set({ item: null, bag: false, fresh: false });
    notice(data.say.bye[0]);
  }

  async function fight() {
    const rs = ctx.rs();
    if (starting || ctx.isBusy() || rs.activeBattle) return;
    const battle = T.beginTowerBattle(db, data, rs, { devMode: ctx.devOn() });
    if (!battle) return;
    starting = true;
    try {
      ctx.closeModal();
      rs.activeBattle = battle;
      await ctx.startBattle({ kind: battle.kind, enemyTrainer: battle.enemyTrainer }, { prebuilt: battle, word: battle.enemyTrainer.intro });
    } finally {
      starting = false;
    }
  }

  /** What the owner on the roof says after the last floor. */
  function ownerTalk({ turns, record, prize, owed }) {
    const { owner, gift, record: best, slower, again } = data.say;
    const item = getItem(db, prize);
    return {
      who: data.owner, at: 0,
      pages: [...owner, ...(item ? gift : []), ...(record ? best : [...slower, ...again])],
      got: item ? { slug: prize, text: `${turns}턴 만에 올랐어요! ${owed ? `가방이 가득 차 ${withJosa(item.nameKo, '을', '를')} 접수처에 맡겼어요.` : `${withJosa(item.nameKo, '을', '를')} 받았어요!`}` } : null,
    };
  }

  return {
    kind: T.TOWER_KIND,
    facilities: ['trainer_tower'],
    ownsLoss: true,
    /** At the foot of the tower, and in a town that lists it. */
    quick(rs) {
      const spot = facilitiesOf(db)?.trainerTower;
      const here = spot && ((!rs.currentFlyId && rs.stageId === spot.stageId) || ctx.townHere(rs)?.facilities?.includes('trainer_tower'));
      if (!here) return [];
      const { run } = T.towerOf(rs);
      return [{ id: TOWER, label: TITLE, sub: run ? `${run.floor}층에서 이어서` : '턴 수 기록 도전' }];
    },
    open: () => { openWindow(); },
    battleState: T.towerState,
    guideKo(rs) {
      const at = rs.activeBattle?.special;
      return at?.kind === T.TOWER_KIND ? `${TITLE} ${T.COURSES[at.course].nameKo} ${at.floor}층이에요. 적은 턴으로 이겨 보세요` : '';
    },
    afterBattle(outcome, battle) {
      const spot = facilitiesOf(db)?.trainerTower;
      const foe = T.nextFoe(spot, T.towerOf(ctx.rs()).run);
      const res = T.finishTowerBattle(spot, ctx.rs(), battle, outcome);
      data = spot;
      ui = { talk: res?.result === 'clear' ? ownerTalk(res) : null, lost: res?.result === 'lost' ? foe : null };
    },
    resumeView() {
      ctx.renderCurrentView({ instant: true });
      openWindow(ui);
      return true;
    },
    blocksSpeed: (rs) => (starting || rs.trainerTower?.run ? '트레이너타워 도전은 직접 마쳐 주세요' : ''),
  };
}
