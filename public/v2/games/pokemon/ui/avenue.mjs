/** The avenue the player runs: the street with its eight shops, the visitors in line and the counter of a shop. Rules live in engine/avenue.mjs. */
import * as A from '../engine/avenue.mjs';
import { withJosa } from '../engine/josa.mjs';
import { learnOrReplaceMove } from '../engine/pokemon.mjs';
import { el, facilityPartyPicker, formatMoney, getItem, itemImg, makeImg, monSprite, renderMoveLearnModal } from './menus.mjs';
import { getMoney, tapOnce } from './menu_kit.mjs';
import { facCounter, facGot, ptCoin } from './pt_fac.mjs';
import { ptButton } from './pt_kit.mjs';
import { facilityData, facilityPage, pageActs, pageNote } from './town_services.mjs';

const KIND = 'joinAvenue';
const TOWN = 'join_avenue';
const CLERK = ['trainers/unova/clerk_f.png', '애버뉴 안내원'];

const R = '.game-host[data-game="pokemon"]';
const CSS = `
${R} .pk-avenue-street { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 4px; }
${R} .pk-avenue-shop { display: grid; justify-items: center; align-content: start; gap: 2px; min-width: 0; min-height: 92px; padding: 4px 2px; border: 2px solid #314a62; border-radius: 0; background: #fff; color: #283038; font: inherit; font-size: 12px; font-weight: 700; line-height: 1.3; text-align: center; word-break: keep-all; cursor: pointer; }
${R} .pk-avenue-shop img { image-rendering: pixelated; }
${R} .pk-avenue-shop small { color: #506070; font-size: 12px; font-weight: 500; }
${R} .pk-avenue-shop:disabled { opacity: 1; border-style: dashed; background: #e4ecf0; color: #506070; cursor: default; }
${R} .pk-avenue-shop:focus-visible { outline: 3px solid #f0a030; outline-offset: 1px; }
${R} .pk-avenue-list { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(250px, 100%), 1fr)); gap: 6px; margin: 0; padding: 0; list-style: none; }
${R} .pk-avenue-row { display: flex; align-items: center; gap: 8px; min-width: 0; min-height: 52px; padding: 4px 8px; border: 2px solid #acbdc5; background: #fff; color: #283038; }
${R} .pk-avenue-row img { flex: none; image-rendering: pixelated; }
${R} .pk-avenue-row > span { flex: 1; min-width: 0; font-size: 14px; font-weight: 700; line-height: 1.35; word-break: keep-all; }
${R} .pk-avenue-row small { display: block; color: #506070; font-size: 12px; font-weight: 500; }
@container pk-modal (min-width: 680px) { ${R} .pk-avenue-street { grid-template-columns: repeat(8, minmax(0, 1fr)); } }
`;
function ensureStyles() {
  if (document.getElementById('pk-avenue-style')) return;
  document.head.appendChild(el('style', { id: 'pk-avenue-style', text: CSS }));
}
const btn = (text, onClick, { tone = '', data, ...props } = {}) => ptButton(text, { tone, dataset: data, onClick, ...props });

export function createAvenueFeature(ctx) {
  ensureStyles();
  const { db } = ctx;
  let page = null;
  // On screen only: the `visitor` being spoken to, the `shop` looked into, its `good` for one Pokémon, a shop to `swap`, the name being written, the `line` last said.
  let ui = {};
  const own = () => A.avenueOf(db, ctx.rs());
  const data = () => A.avenueData(db);
  const saved = () => {
    ctx.persist(); // kept before it is told
    ctx.updateHeader();
  };
  const set = (next) => { ui = { ...ui, line: '', got: null, ...next }; page.paint(); };

  function openWindow(keep = {}) {
    if (ctx.isBusy() || !facilityData(ctx) || !A.isAvenueOpen(db, ctx.rs())) return;
    const fresh = !own().visits;
    A.openAvenue(db, ctx.rs());
    if (fresh) ctx.persist(); // the first visitors are the same ones when the window is opened again
    ui = { naming: !own().nameKo, ...keep };
    page = facilityPage(ctx, { name: 'avenue', title: A.avenueName(db, own()), size: 'pk-modal-lg', view });
    page.open();
  }

  function view() {
    if (ui.naming) return ['name', nameView()];
    if (ui.visitor != null && own().waiting[ui.visitor]) return [`visitor:${ui.visitor}`, visitorView(own().waiting[ui.visitor])];
    if (ui.shop != null) return [`shop:${ui.shop}:${ui.good ?? ''}`, shopView(A.shopRow(db, ctx.rs(), ui.shop))];
    return ['street', streetView()];
  }
  const host = (line) => facCounter({ sprite: CLERK[0], name: CLERK[1], line, coins: [ptCoin(`랭크 ${own().rank}`, { dataset: { avenueRank: String(own().rank) } })] }).node;
  /** What a visit or a sale did to the shop and to the avenue. */
  const grownKo = (res, shop) => [res.shopUp ? `${withJosa(shop.nameKo, '이', '가')} 레벨 ${withJosa(String(res.shopUp), '으로', '로')} 올랐어요!` : '', res.rankUp ? `애버뉴 랭크가 ${withJosa(String(res.rankUp), '으로', '로')} 올랐어요!` : ''].filter(Boolean).join(' ');

  /* ---------------- the name ---------------- */

  function nameView() {
    const input = el('input', { type: 'text', maxLength: data().nameMax, value: own().nameKo, placeholder: data().defaultKo, 'aria-label': '애버뉴의 이름', dataset: { avenueName: '1' }, autocomplete: 'off', enterkeyhint: 'done',
      onKeydown: (ev) => {
        ev.stopPropagation();
        if (ev.key === 'Enter' && !ev.isComposing) done(input.value);
        if (ev.key === 'Escape') ctx.closeModal();
      } });
    const done = tapOnce((name) => {
      const res = A.nameAvenue(db, ctx.rs(), name || data().defaultKo);
      if (!res.ok) {
        page.notice(res.reason, true);
        return;
      }
      saved();
      openWindow({ line: `${withJosa(res.nameKo, '이라니', '라니')} 멋진 이름이에요!` });
    });
    return [
      host('이 애버뉴의 이름을 지어 주세요!'),
      el('div', { className: 'pk-svc-name' }, [input, btn('정했다', () => done(input.value), { tone: 'main', data: { avenueNamed: '1' } })]),
      own().nameKo ? pageActs(btn('돌아간다', () => set({ naming: false }), { data: { avenueBack: '1' } })) : null,
    ];
  }

  /* ---------------- the street ---------------- */

  const shopButton = (i, { note, disabled = false, onClick, pick }) => {
    const shop = A.shopRow(db, ctx.rs(), i);
    return el('button', { type: 'button', className: 'pk-avenue-shop', disabled: disabled || (!shop && !pick), dataset: { avenueShop: String(i) }, onClick }, shop ? [
      makeImg(shop.sprite, '', { size: 40 }), shop.kindKo, el('small', { text: note || `Lv.${shop.level}` }),
    ] : ['빈자리', pick ? el('small', { text: '여기에 연다' }) : null].filter(Boolean));
  };
  const street = (of) => el('div', { className: 'pk-avenue-street', role: 'group', 'aria-label': '가게' }, Array.from({ length: data().slots }, (_, i) => shopButton(i, of(i))));
  const rowOf = (sprite, name, note, action) => el('li', { className: 'pk-avenue-row' }, [makeImg(sprite, '', { size: 40 }), el('span', {}, [name, el('small', { text: note })]), action]);

  function streetView() {
    const mine = own();
    const { need, ko } = A.rankRow(db, mine.rank);
    const left = A.battlesLeft(db, mine);
    return [
      host(ui.line || (mine.waiting.length ? `손님 ${mine.waiting.length}명이 안내를 기다리고 있어요!` : '지금은 기다리는 손님이 없어요.')),
      ui.got,
      pageNote(`${ko}${need ? ` · 다음 랭크까지 ${(need - mine.popularity).toLocaleString('ko-KR')}` : ''}`),
      street((i) => ({ onClick: () => set({ shop: i, good: null }) })),
      pageNote(left ? `배틀을 ${left}번 더 마치면 새 손님이 와요.` : '손님 줄이 가득 찼어요. 안내하면 다시 새 손님이 와요.', { avenueLeft: String(left) }),
      el('ul', { className: 'pk-avenue-list', 'aria-label': '기다리는 손님' }, mine.waiting.map((visitor, i) => {
        const [name, classKo, sprite] = data().people[visitor.who];
        return rowOf(sprite, `${classKo} ${name}`, `${withJosa(data().kinds[visitor.ask], '을', '를')} 찾아요`, btn('말을 건다', () => set({ visitor: i, swap: null }), { data: { avenueVisitor: String(i) } }));
      })),
      pageActs(btn('이름을 바꾼다', () => set({ naming: true }), { data: { avenueRename: '1' } }), btn('나간다', ctx.closeModal, { data: { avenueLeave: '1' } })),
    ];
  }

  /* ---------------- a visitor ---------------- */

  function visitorView(visitor) {
    const rs = ctx.rs();
    const mine = own();
    const [name, classKo, sprite, dream] = data().people[visitor.who];
    const kinds = data().kinds;
    const back = btn('돌아간다', () => set(ui.opening ? { opening: false, swap: null } : { visitor: null }), { data: { avenueBack: '1' } });
    const head = (line) => facCounter({ sprite, name: `${classKo} ${name}`, line }).node;
    if (ui.swap != null) {
      const shop = A.shopRow(db, rs, ui.swap);
      return [
        head(`${shop.nameKo} 자리에 ${withJosa(kinds[dream], '을', '를')} 열까요?`),
        pageNote(`지금 있는 가게와 레벨 ${shop.level}의 기록은 사라져요.`),
        pageActs(btn('그만둔다', () => set({ swap: null }), { data: { avenueSwapNo: '1' } }), btn('바꾼다', tapOnce(() => build(ui.swap)), { tone: 'warn', data: { avenueSwapYes: '1' } })),
      ];
    }
    if (ui.opening) {
      const at = mine.shops.length;
      return [
        head(`제 꿈은 ${withJosa(kinds[dream], '을', '를')} 여는 거예요!`),
        pageNote('어느 자리에 열까요?'),
        street((i) => {
          const why = A.openBlock(db, rs, i);
          return { pick: i === at, disabled: Boolean(why), note: mine.shops[i] && !why ? '바꾸기' : undefined, onClick: tapOnce(() => (mine.shops[i] ? set({ swap: i }) : build(i))) };
        }),
        mine.shops.length >= data().slots && A.openBlock(db, rs, 0) ? pageNote(A.openBlock(db, rs, 0)) : null,
        pageActs(back),
      ];
    }
    return [
      head(`${kinds[visitor.ask]}에 가고 싶은데, 어디로 가면 될까요?`),
      pageNote(mine.shops.length ? '안내할 가게를 골라 주세요. 바라던 가게로 안내하면 더 기뻐해요.' : '아직 가게가 없어요. 먼저 이 손님에게 가게를 열어 달라고 해 보세요.'),
      mine.shops.length ? street((i) => ({ note: mine.shops[i]?.kind === visitor.ask ? '바라던 곳' : undefined, onClick: tapOnce(() => guide(i)) })) : null,
      pageActs(btn('가게를 열어 달라고 한다', () => set({ opening: true }), { tone: mine.shops.length ? '' : 'main', data: { avenueOpen: '1' } }), back),
    ];
  }

  function guide(at) {
    const shop = A.shopRow(db, ctx.rs(), at);
    const res = A.guideVisitor(db, ctx.rs(), ui.visitor, at);
    if (!res.ok) {
      page.notice(res.reason, true);
      return;
    }
    saved();
    const gift = res.gift && getItem(db, res.gift.slug);
    set({
      visitor: null, line: [`${withJosa(shop.nameKo, '으로', '로')} 안내했어요.`, res.liked ? '손님이 무척 기뻐했어요!' : '', grownKo(res, shop)].filter(Boolean).join(' '),
      got: gift ? facGot([itemImg(gift, 32)], `손님에게 ${withJosa(gift.nameKo, '을', '를')} 받았다!`, { dataset: { avenueGift: gift.slug } }) : null,
    });
  }
  function build(at) {
    const res = A.openShop(db, ctx.rs(), ui.visitor, at);
    if (!res.ok) {
      page.notice(res.reason, true);
      return;
    }
    saved();
    set({ visitor: null, opening: false, swap: null, line: `${withJosa(A.shopRow(db, ctx.rs(), at).nameKo, '이', '가')} 문을 열었어요!` });
  }

  /* ---------------- a shop ---------------- */

  function shopView(shop) {
    const rs = ctx.rs();
    const good = shop.goods.find((g) => g.id === ui.good);
    const head = facCounter({ sprite: shop.sprite, name: `${shop.classKo} ${shop.who}`, line: ui.line || (good ? `어느 포켓몬에게 해 줄까요?` : shop.used ? '오늘은 여기까지예요. 다음 손님이 오면 또 들러 주세요!' : '어서 오세요!'), coins: [ptCoin(formatMoney(getMoney(rs)), { dataset: { avenueMoney: '1' } })] }).node;
    if (good) {
      return [
        head,
        pageNote(`${A.goodName(db, good)} · ${formatMoney(good.price)} · ${A.goodDesc(db, good)}`),
        facilityPartyPicker(db, rs, { check: (mon) => { const why = A.goodBlock(db, good, mon); return { ok: !why, label: why || '고르기' }; }, onPick: tapOnce((idx) => buy(shop, good, idx)) }),
        pageActs(btn('돌아간다', () => set({ good: null }), { data: { avenueBack: '1' } })),
      ];
    }
    return [
      head, ui.got,
      pageNote(`${shop.nameKo} · ${shop.kindKo} Lv.${shop.level}${shop.next ? ` · 다음 레벨까지 ${shop.next - shop.exp}` : ''}`, { avenueShopName: String(shop.i) }),
      el('ul', { className: 'pk-avenue-list', 'aria-label': '파는 것' }, shop.goods.map((g) => {
        const poor = getMoney(rs) < g.price;
        return el('li', { className: 'pk-avenue-row', dataset: { avenueGood: String(g.id) } }, [
          g.t === 'item' ? itemImg(getItem(db, g.slug), 32) : null,
          el('span', {}, [A.goodName(db, g), el('small', { text: A.goodDesc(db, g) })]),
          btn(g.price ? formatMoney(g.price) : '뽑는다', tapOnce(() => (A.needsMon(g) ? set({ good: g.id }) : buy(shop, g))), { disabled: shop.used || poor, 'aria-label': `${A.goodName(db, g)} ${g.price ? `${formatMoney(g.price)}${poor ? ', 돈이 모자라요' : ''}` : '뽑기'}`, data: { avenueBuy: String(g.id) } }),
        ].filter(Boolean));
      })),
      pageActs(btn('거리로 돌아간다', () => set({ shop: null }), { data: { avenueBack: '1' } })),
    ];
  }

  function buy(shop, good, partyIdx = null) {
    const rs = ctx.rs();
    const res = A.buyGood(db, rs, shop.i, good.id, { partyIdx });
    if (!res.ok) {
      page.notice(res.reason, true);
      return;
    }
    saved();
    const mon = partyIdx == null ? null : rs.party[partyIdx];
    const notes = [
      ...(res.newMoves || []).map((slug) => `${withJosa(db.moves[slug].nameKo, '을', '를')} 배웠다!`),
      res.evolutions?.length ? '다음에 레벨이 오르면 진화할 수 있어요.' : '', grownKo(res, shop),
    ].filter(Boolean).join(' ');
    const after = { shop: shop.i, good: null, line: notes, got: facGot([mon ? monSprite(db, mon, 'box', 40) : itemImg(getItem(db, res.got.slug), 32)], res.textKo, { dataset: { avenueGot: String(good.id) } }) };
    if (res.pendingMoves?.length) askMoves(mon, [...res.pendingMoves], after);
    else set(after);
  }
  /** Moves of the new levels where four are known already, one window after the other; then back to the shop. */
  function askMoves(mon, slugs, after) {
    const slug = slugs.shift();
    if (!slug) {
      openWindow(after);
      return;
    }
    const next = () => askMoves(mon, slugs, after);
    ctx.openModal(renderMoveLearnModal(db, mon, slug, {
      onReplace: (slot) => {
        learnOrReplaceMove(db, mon, slug, slot);
        saved();
        next();
      },
      onSkip: next,
    }));
  }

  return {
    kind: KIND,
    opens: (id) => id === KIND,
    open: () => openWindow(),
    quick(rs) {
      if (!facilityData(ctx) || ctx.townHere(rs)?.id !== TOWN || !A.isAvenueOpen(db, rs)) return [];
      const n = rs[db.region.id]?.joinAvenue?.waiting?.length || 0;
      return [{ id: KIND, label: '애버뉴 돌보기', sub: n ? `기다리는 손님 ${n}명` : '가게 여덟과 손님' }];
    },
    /** Visitors come with battles. Nothing is told in the middle of one; the button counts them. */
    battleEnd(rs, n) {
      if (A.avenueData(db)) A.battlesPass(db, rs, n);
    },
  };
}
