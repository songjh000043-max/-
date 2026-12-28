/** The Game Corner: Voltorb Flip on the green table, the prize exchange and how to play (engine/game_corner.mjs). */
import {
  buyPrize, CARDS, claimKeepsake, coinsOf, cornerWords, dealRound, flipCard, hasCoinCase, monPrizesOf, nextLevel, OUTCOME,
  prizeMax, prizesOf, quitRound, readRound, SIDE, toggleMemo,
} from '../engine/game_corner.mjs';
import { itemNameKo } from '../engine/item_sources.mjs';
import { withJosa } from '../engine/josa.mjs';
import { configOf } from '../engine/region.mjs';
import { machineBlock } from '../engine/machines.mjs';
import { takePrize } from '../engine/town_services.mjs';
import { assetUrl } from './assets.mjs';
import { el, getItem, getSpecies, itemImg, makeImg, monName } from './menus.mjs';
import { createNotice, getParty, menuFastAnim } from './menu_kit.mjs';
import { discIcon } from './pt_bag.mjs';
import { facCounter, facModal, facTell, ptCoin, ptTabs, shopPane } from './pt_fac.mjs';
import { ptButton, ptCategory, ptSay, ptType } from './pt_kit.mjs';

const ID = 'game_corner';
const FRAME_MS = 45; // four frames a card
const BLAST_MS = 80;
const LINE_KO = ['첫째', '둘째', '셋째', '넷째', '다섯째'];
const MARK_KO = ['찌리리공', '1', '2', '3'];
/** Cells of voltorb.png (24 px each): the face of a card by value, its half-turned face below; the back; the edge. */
const FACE = [0, 3, 2, 1];
const BACK = 4;
const EDGE = 5;
const num = (n) => Number(n).toLocaleString('ko-KR');
const coinKo = (n) => `${num(n)}코인`;

function ensureStyle() {
  if (document.getElementById('pk-corner-style')) return;
  const R = '.game-host[data-game="pokemon"] .pk-vf';
  const art = `url("${assetUrl('ui/gamecorner/voltorb.png')}")`;
  const style = document.createElement('style');
  style.id = 'pk-corner-style';
  // --z = one DS pixel (whole numbers only), --g = the gap between two cards.
  style.textContent = `
${R} { --z: 3; --g: 8px; }
.game-host[data-game="pokemon"] .pk-modal.pk-corner { width: min(712px, 100%); }
.game-host[data-game="pokemon"] .pk-corner .pk-pt-tab { flex: 1 1 auto; }
${R} .pk-vf-table { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 8px 12px; }
${R} .pk-vf-board {
  --card: calc(24px * var(--z)); --side: calc(21px * var(--z));
  position: relative; display: grid; grid-template-columns: repeat(${SIDE}, var(--card)) var(--side); grid-template-rows: repeat(${SIDE + 1}, var(--card)); gap: var(--g);
  padding: var(--pad, 8px); background-color: #29a46a; background-image: conic-gradient(#209c62 25%, #29a46a 0 50%, #209c62 0 75%, #29a46a 0); background-size: calc(16px * var(--z)) calc(16px * var(--z)); touch-action: manipulation; user-select: none; -webkit-user-select: none;
}
${R} .pk-vf-lane { --c: #e67352; z-index: 0; background: var(--c); border: 0 solid #d5eee6; pointer-events: none; }
${R} .pk-vf-lane.is-row { grid-column: 1 / -1; align-self: center; height: calc(6px * var(--z)); border-width: calc(1px * var(--z)) 0; }
${R} .pk-vf-lane.is-col { grid-row: 1 / -1; justify-self: center; width: calc(6px * var(--z)); border-width: 0 calc(1px * var(--z)); }
${R} :is(.pk-vf-card, .pk-vf-line) { position: relative; z-index: 1; min-width: 0; margin: 0; padding: 0; border: 0; border-radius: 0; font: inherit; }
${R} .pk-vf-card { width: var(--card); height: var(--card); background: none; cursor: pointer; touch-action: manipulation; }
${R} .pk-vf-card[aria-disabled="true"] { cursor: default; }
${R} .pk-vf-card:focus-visible { outline: calc(1px * var(--z) + 1px) solid #ff3b3b; outline-offset: -1px; z-index: 2; }
${R} :is(.pk-vf-face, .pk-vf-digit, .pk-vf-ball, .pk-vf-mark, .pk-vf-blast) { display: block; background-image: ${art}; background-size: calc(144px * var(--z)) calc(96px * var(--z)); background-position: calc(var(--x) * -1px * var(--z)) calc(var(--y) * -1px * var(--z)); image-rendering: pixelated; pointer-events: none; }
${R} .pk-vf-face { width: 100%; height: 100%; }
${R} .pk-vf-card.is-rest > .pk-vf-face { filter: brightness(0.72); }
${R} .pk-vf-digit { width: calc(8px * var(--z)); height: calc(8px * var(--z)); }
${R} .pk-vf-ball { --x: 84; --y: 48; width: calc(10px * var(--z)); height: calc(10px * var(--z)); }
${R} .pk-vf-mark { width: calc(8px * var(--z)); height: calc(8px * var(--z)); }
${R} .pk-vf-card > .pk-vf-mark { position: absolute; }
${R} .pk-vf-card > .pk-vf-mark:is([data-m="0"], [data-m="2"]) { left: calc(3px * var(--z)); }
${R} .pk-vf-card > .pk-vf-mark:is([data-m="1"], [data-m="3"]) { right: calc(2px * var(--z)); }
${R} .pk-vf-card > .pk-vf-mark:is([data-m="0"], [data-m="1"]) { top: calc(3px * var(--z)); }
${R} .pk-vf-card > .pk-vf-mark:is([data-m="2"], [data-m="3"]) { bottom: calc(2px * var(--z)); }
${R} .pk-vf-blast { position: absolute; z-index: 3; left: calc(-4px * var(--z)); top: calc(-4px * var(--z)); width: calc(32px * var(--z)); height: calc(32px * var(--z)); --y: 64; }
${R} .pk-vf-line { display: grid; grid-template-rows: calc(9px * var(--z)) 1fr; box-sizing: border-box; border: calc(1px * var(--z)) solid #d5eee6; background: var(--c); }
${R} .pk-vf-line > span { display: flex; align-items: center; justify-content: flex-end; }
${R} .pk-vf-line > span + span { justify-content: space-between; border-top: calc(1px * var(--z)) solid #d5eee6; }
${R} .pk-vf-line.is-col > span + span { padding-left: calc(2px * var(--z)); }
${R} :is(.pk-vf-lane, .pk-vf-line)[data-c="1"] { --c: #41ac41; }
${R} :is(.pk-vf-lane, .pk-vf-line)[data-c="0"] { --c: #e67352; }
${R} :is(.pk-vf-lane, .pk-vf-line)[data-c="2"] { --c: #eea439; }
${R} :is(.pk-vf-lane, .pk-vf-line)[data-c="3"] { --c: #3194ff; }
${R} :is(.pk-vf-lane, .pk-vf-line)[data-c="4"] { --c: #c562e6; }
${R} .pk-vf-memo.pk-pt-btn { z-index: 1; width: var(--side); height: var(--card); min-height: 40px; padding: 0; font-size: 14px; }
${R} .pk-vf-side { display: flex; flex-direction: column; gap: 8px; min-width: 0; }
${R} .pk-vf-info { display: grid; gap: 2px; margin: 0; }
${R} .pk-vf-info > div { display: flex; align-items: baseline; justify-content: space-between; gap: 6px; min-width: 0; font-size: 14px; font-weight: 700; line-height: 1.5; white-space: nowrap; }
${R} .pk-vf-info dd { margin: 0; font-variant-numeric: tabular-nums; }
${R} .pk-vf-info > .is-level { font-size: 18px; }
${R} .pk-vf-say.pk-ptp-say { --px: 1; align-items: flex-start; min-height: 128px; font-size: 15px; line-height: 1.4; }
${R} .pk-vf-foot { display: grid; gap: 8px; margin-top: auto; }
${R} .pk-vf-marks { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 4px; }
${R} .pk-vf-marks[hidden] { display: none; }
${R} .pk-vf-marks > .pk-pt-btn { min-height: 44px; padding: 0; --f: #18835f; --h: #41ac7a; --d: #0c5a40; }
${R} .pk-vf-marks > .pk-pt-btn[aria-pressed="true"] { --h: #ffcd31; --d: #ffcd31; }
${R} .pk-vf-marks .pk-vf-mark { --z: 2; }
${R} .pk-vf-acts { display: grid; grid-auto-flow: column; grid-auto-columns: minmax(0, 1fr); gap: 6px; }
${R} .pk-vf-acts > .pk-pt-btn { min-height: 44px; padding: 0 4px; }
${R} .pk-vf-how { display: grid; gap: 0; margin: 0; padding: 4px 8px; }
${R} .pk-vf-how > li { display: grid; grid-template-columns: 58px minmax(0, 1fr); align-items: center; gap: 10px; min-height: 60px; padding: 4px 0; border-bottom: 2px solid #dee6ea; font-size: 14px; font-weight: 600; line-height: 1.4; word-break: keep-all; list-style: none; }
${R} .pk-vf-how > li:last-child { border-bottom: 0; }
${R} .pk-vf-how .pk-vf-pic { --z: 2; --card: 48px; --side: 42px; display: grid; justify-items: center; }
${R} .pk-vf-how .pk-vf-pic > :is(.pk-vf-face, .pk-vf-card) { width: 48px; height: 48px; cursor: default; }
${R} .pk-vf-how .pk-vf-line { width: 42px; height: 48px; }
@media (max-height: 700px) { ${R} { --z: 2; } }
@container pk-modal (max-width: 640px) {
  ${R} { --z: 2; --g: 10px; }
  ${R} .pk-vf-table { grid-template-columns: minmax(0, 1fr); gap: 6px; }
  ${R} .pk-vf-board { justify-content: center; }
  ${R} .pk-vf-side { gap: 6px; }
  ${R} .pk-vf-info { --px: 1; grid-template-columns: auto 1fr 1fr; align-items: center; gap: 2px 10px; }
  ${R} .pk-vf-info > div { font-size: 13px; }
  ${R} .pk-vf-info > .is-level { font-size: 16px; }
  ${R} .pk-vf-say.pk-ptp-say { align-items: center; min-height: 58px; font-size: 14px; line-height: 1.3; }
  ${R} .pk-vf-foot { display: grid; grid-template-columns: minmax(0, 1.6fr) minmax(0, 1fr); gap: 6px; }
  ${R} .pk-vf-foot.is-wide { grid-template-columns: minmax(0, 1fr); }
}
@container pk-modal (max-width: 520px) { ${R} .pk-shopx-list.pk-shopx-list { max-height: clamp(108px, calc(100dvh - 532px), 256px); } }
@container pk-modal (max-width: 350px) {
  ${R} { --g: 2px; --pad: 4px 0; }
  .game-host[data-game="pokemon"] .pk-corner > .pk-modal-body { gap: 5px; padding: 4px; }
  .game-host[data-game="pokemon"] .pk-corner .pk-pt-tab { padding: 0 4px; }
  ${R} .pk-vf-info { gap: 2px 6px; }
  ${R} .pk-vf-info > div { gap: 3px; }
  ${R} .pk-vf-say.pk-ptp-say { min-height: 48px; font-size: 13px; }
  ${R} .pk-vf-how > li { min-height: 56px; font-size: 13px; }
}
`;
  document.head.append(style);
}

/** A piece of the sheet: `x`, `y` = its corner in DS pixels. */
function at(cls, x, y, props = {}) {
  const node = el('i', { className: cls, 'aria-hidden': 'true', ...props });
  node.style.setProperty('--x', x);
  node.style.setProperty('--y', y);
  return node;
}
const digit = (d) => at('pk-vf-digit', Number(d) * 8, 48);
const markPic = (m) => at('pk-vf-mark', m * 8, 56, { dataset: { m } });
const facePic = (cell, half = 0) => at('pk-vf-face', cell * 24, half * 24);

/** The coloured number cell of a line: points above, Voltorbs below. */
function lineCell(i, [sum, voltorbs], { col = false } = {}) {
  return el('div', {
    className: `pk-vf-line${col ? ' is-col' : ''}`, role: 'img', dataset: { c: i, pkVfLine: `${col ? 'c' : 'r'}${i}:${sum}/${voltorbs}` },
    'aria-label': `${LINE_KO[i]} ${col ? '칸' : '줄'}, 합 ${sum}, 찌리리공 ${voltorbs}개`, style: { gridArea: col ? `${SIDE + 1} / ${i + 1}` : `${i + 1} / ${SIDE + 1}` },
  }, [el('span', {}, [...String(sum).padStart(2, '0')].map(digit)), el('span', {}, [at('pk-vf-ball', 84, 48), digit(voltorbs)])]);
}

/** Arrow keys walk to the nearest button that way, on the board as long as there is one; anything else is left to the window. */
function walk(ev) {
  const dir = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowDown: [0, 1], ArrowUp: [0, -1] }[ev.key];
  const from = ev.target.closest?.('button');
  if (!dir || !from) return;
  const mid = (node) => { const r = node.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };
  const [x, y] = mid(from);
  const nearest = (box) => {
    let best = null;
    for (const node of box?.querySelectorAll('button:not(:disabled)') || []) {
      if (node === from || !node.getClientRects().length) continue;
      const [nx, ny] = mid(node);
      const [ahead, aside] = dir[0] ? [(nx - x) * dir[0], Math.abs(ny - y)] : [(ny - y) * dir[1], Math.abs(nx - x)];
      if (ahead < 8) continue;
      const far = ahead + aside * 3;
      if (!best || far < best.far) best = { node, far };
    }
    return best?.node;
  };
  (nearest(from.closest('.pk-vf-board')) || nearest(ev.currentTarget))?.focus({ preventScroll: true });
  ev.preventDefault();
  ev.stopPropagation();
}

export function createGameCornerFeature(ctx) {
  const { db } = ctx;
  const words = cornerWords(db, configOf(db).gameCorner);
  const wait = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });

  /* ------------------------------------------------------------------ the table */

  function table(rs) {
    const still = () => menuFastAnim();
    const board = el('div', { className: 'pk-vf-board', role: 'group', 'aria-label': '찌리리공 뒤집기 판' });
    const fact = (label, dataset, cls = '') => {
      const value = el('dd', { dataset });
      return { value, node: el('div', { className: cls }, [el('dt', { text: label }), value]) };
    };
    const level = el('dt', { dataset: { pkVf: 'level' } });
    const pot = fact('이번 판 코인', { pkVf: 'pot' });
    const purse = fact('가진 코인', { pkVf: 'coins' });
    const say = ptSay('', { className: 'pk-ptp-say pk-pt-talk pk-vf-say', dataset: { pkVf: 'say' } });
    const marks = el('div', { className: 'pk-vf-marks', role: 'group', 'aria-label': '메모할 표시' });
    const acts = el('div', { className: 'pk-vf-acts' });
    const foot = el('div', { className: 'pk-vf-foot' }, [marks, acts]);
    const node = el('div', { className: 'pk-vf-table', onKeyDown: walk }, [board, el('div', { className: 'pk-vf-side' }, [
      el('dl', { className: 'pk-vf-info pk-pt-win' }, [el('div', { className: 'is-level' }, [level]), pot.node, purse.node]), say, foot,
    ])]);

    let cards = []; // { node, face, busy } of the 25 cards
    let memo = false;
    let mark = 0;
    let asking = false;
    let show = null; // a promise while the end of a round is played
    const memoBtn = ptButton('메모', { cls: 'pk-vf-memo', 'aria-pressed': 'false', dataset: { pkVf: 'memo' }, style: { gridArea: `${SIDE + 1} / ${SIDE + 1}` }, onClick: () => setMemo(!memo) });
    const markBtns = MARK_KO.map((ko, m) => ptButton('', {
      'aria-label': `${ko} 메모`, 'aria-pressed': 'false', dataset: { pkVfMark: m }, onClick: () => { const same = memo && mark === m; mark = m; setMemo(!same); },
    }, [markPic(m)]));
    marks.replaceChildren(...markBtns);

    const tell = (text) => { say.firstChild.textContent = text; };
    const over = () => (readRound(rs)?.outcome ?? OUTCOME.QUIT) !== OUTCOME.NONE;

    function setMemo(on) {
      if (over()) return;
      memo = on;
      asking = false;
      paintTools();
      tell(memo ? `카드를 누르면 ${MARK_KO[mark]} 표시를 적거나 지워요. 다시 누르면 메모를 마쳐요.` : '뒤집을 카드를 골라 주세요.');
    }

    function paintTools() {
      const done = over();
      memoBtn.setAttribute('aria-pressed', String(memo));
      memoBtn.disabled = done;
      board.classList.toggle('is-memo', memo);
      markBtns.forEach((btn, m) => {
        btn.disabled = done;
        btn.setAttribute('aria-pressed', String(memo && mark === m));
      });
      // Two answers take the room of the marks, which are of no use then.
      foot.classList.toggle('is-wide', asking || done);
      marks.hidden = asking || done;
      acts.replaceChildren(...(asking ? [
        ptButton('계속한다', { dataset: { pkVf: 'stay' }, onClick: () => stay() }),
        ptButton('그만두다', { tone: 'main', dataset: { pkVf: 'leave' }, onClick: () => leaveRound() }),
      ] : done ? [
        ptButton('한 판 더', { tone: 'main', dataset: { pkVf: 'again' }, disabled: Boolean(show), onClick: () => deal() }),
        ptButton('나간다', { dataset: { pkVf: 'quit' }, onClick: () => ctx.closeModal() }),
      ] : [ptButton('그만두다', { dataset: { pkVf: 'quit' }, onClick: () => ask() })]));
    }

    function paintInfo() {
      const round = readRound(rs);
      level.textContent = `Lv.${round?.level ?? nextLevel(rs.gameCorner?.history)}`;
      pot.value.textContent = num(round?.payout ?? 0);
      purse.value.textContent = num(coinsOf(rs));
    }

    const setFace = (card, cell, half = 0) => {
      card.face.style.setProperty('--x', cell * 24);
      card.face.style.setProperty('--y', half * 24);
    };

    /** What a card is to the eye and the ear, from the save. `open` = shown because the round is over. */
    function paintCard(i, { face = true } = {}) {
      const c = readRound(rs).cards[i];
      const card = cards[i];
      const done = over();
      const open = c.up || (done && card.shown);
      if (face) setFace(card, open ? FACE[c.value] : BACK);
      card.node.classList.toggle('is-rest', open && !c.up);
      card.node.setAttribute('aria-disabled', String(open || done));
      card.node.dataset.pkUp = c.up ? 'up' : open ? 'rest' : 'down';
      if (open) card.node.dataset.pkValue = c.value;
      else delete card.node.dataset.pkValue;
      const notes = MARK_KO.filter((_, m) => c.memo & (1 << m));
      card.node.setAttribute('aria-label', `${LINE_KO[Math.floor(i / SIDE)]} 줄 ${LINE_KO[i % SIDE]} 칸, ${open ? (c.value ? c.value : '찌리리공') : `뒷면${notes.length ? `, 메모 ${notes.join(' ')}` : ''}`}`);
      card.node.replaceChildren(card.face, ...(open ? [] : MARK_KO.map((_, m) => m).filter((m) => c.memo & (1 << m)).map(markPic)));
    }

    /** Back → half → edge → half face → face, a fifth of a second. */
    async function turn(i, value) {
      const card = cards[i];
      if (!still()) {
        for (const [cell, half] of [[BACK, 1], [EDGE, 0], [FACE[value], 1]]) {
          setFace(card, cell, half);
          await wait(FRAME_MS);
        }
      }
      setFace(card, FACE[value]);
    }

    async function blast(i) {
      if (still()) return;
      const fire = at('pk-vf-blast', 0, 64);
      cards[i].node.append(fire);
      for (let f = 0; f < 4; f += 1) {
        fire.style.setProperty('--x', f * 32);
        await wait(BLAST_MS);
      }
      fire.remove();
    }

    /** The cards that were left, all turned over together. */
    async function reveal() {
      const { cards: now } = readRound(rs);
      const rest = now.map((_, i) => i).filter((i) => !now[i].up);
      for (const i of rest) { cards[i].shown = true; paintCard(i, { face: false }); }
      await Promise.all(rest.map(async (i) => {
        if (!still()) await wait((i % SIDE) * FRAME_MS);
        await turn(i, now[i].value);
      }));
    }

    function endKo({ outcome, payout, got, keepsake }) {
      const next = nextLevel(rs.gameCorner.history);
      const was = readRound(rs).level;
      const then = next === was ? '' : ` 다음 판은 Lv.${withJosa(String(next), '으로', '로')} ${next > was ? '올라가요!' : '내려가요.'}`;
      const coins = !payout ? '' : got < payout ? ` 코인케이스가 가득 차서 코인 ${num(got)}개만 받았어요.` : ` 코인 ${num(got)}개를 받았어요!`;
      const gift = keepsake ? ` 기념품으로 ${itemNameKo(db, 'tm-explosion')}도 받았어요!` : '';
      const head = outcome === OUTCOME.WON ? '게임 클리어!' : outcome === OUTCOME.LOST ? '찌리리공이다! 이번 판 코인이 0개가 됐어요.' : '판을 그만뒀어요.';
      return `${head}${coins}${gift}${then}`;
    }

    async function finish(res, i = -1) {
      memo = false;
      asking = false;
      const mine = {};
      show = mine;
      paintTools();
      if (res.outcome === OUTCOME.LOST) await blast(i);
      tell(endKo(res));
      await reveal();
      if (show !== mine) return;
      show = null;
      paintInfo();
      paintTools();
      if (node.isConnected) acts.querySelector('[data-pk-vf="again"]').focus({ preventScroll: true });
    }

    function press(i) {
      if (over()) return;
      if (asking) stay();
      if (memo) {
        if (!toggleMemo(rs, i, mark)) return;
        paintCard(i);
        ctx.persist();
        return;
      }
      const before = readRound(rs).payout;
      const res = flipCard(rs, i);
      if (!res.ok) return;
      // Saved before anything moves: closing the window never takes a card back.
      ctx.persist();
      paintCard(i, { face: false });
      if (res.outcome === OUTCOME.NONE) {
        tell(!before ? `코인 ${num(res.payout)}개를 찾았어요!` : res.value > 1 ? `×${res.value}! 이번 판 코인이 ${num(res.payout)}개가 됐어요.` : `×1! 이번 판 코인은 그대로 ${num(res.payout)}개예요.`);
        paintInfo();
      } else pot.value.textContent = num(res.payout);
      const turned = turn(i, res.value);
      if (res.outcome !== OUTCOME.NONE) {
        show = {};
        paintTools();
        turned.then(() => finish(res, i));
      }
    }

    function ask() {
      asking = true;
      memo = false;
      paintTools();
      const { payout } = readRound(rs);
      tell(payout ? `지금 그만두면 코인 ${num(payout)}개를 받아요. 그만둘까요?` : '아직 찾은 코인이 없어요. 그래도 그만둘까요?');
      acts.lastChild.focus({ preventScroll: true });
    }

    function stay() {
      asking = false;
      paintTools();
      tell('뒤집을 카드를 골라 주세요.');
      acts.firstChild.focus({ preventScroll: true });
    }

    function leaveRound() {
      const res = quitRound(rs);
      if (!res.ok) return;
      ctx.persist();
      finish(res);
    }

    function lay() {
      const round = readRound(rs);
      const done = over();
      cards = round.cards.map((c, i) => {
        const face = facePic(BACK);
        const btn = el('button', { type: 'button', className: 'pk-vf-card', dataset: { pkCard: i }, style: { gridArea: `${Math.floor(i / SIDE) + 1} / ${(i % SIDE) + 1}` }, onClick: () => press(i) }, [face]);
        return { node: btn, face, shown: done };
      });
      const lanes = Array.from({ length: SIDE }, (_, i) => [
        el('i', { className: 'pk-vf-lane is-row', 'aria-hidden': 'true', dataset: { c: i }, style: { gridRow: i + 1 } }),
        el('i', { className: 'pk-vf-lane is-col', 'aria-hidden': 'true', dataset: { c: i }, style: { gridColumn: i + 1 } }),
      ]).flat();
      const lines = round.lines.rows.flatMap((line, r) => [...cards.slice(r * SIDE, r * SIDE + SIDE).map((c) => c.node), lineCell(r, line)]);
      board.replaceChildren(...lanes, ...lines, ...round.lines.cols.map((line, c) => lineCell(c, line, { col: true })), memoBtn);
      for (let i = 0; i < CARDS; i += 1) paintCard(i);
    }

    function deal() {
      const res = dealRound(rs);
      if (!res.ok) {
        tell(res.reason);
        return false;
      }
      ctx.persist();
      show = null;
      lay();
      paintInfo();
      paintTools();
      tell(res.gained > 0 ? `게임 레벨이 Lv.${withJosa(String(res.level), '으로', '로')} 올랐어요! 코인을 더 많이 모을 수 있어요.`
        : res.gained < 0 ? `게임 레벨이 Lv.${withJosa(String(res.level), '으로', '로')} 내려갔어요.` : '카드를 뒤집어 코인을 모아요! 뒤집을 카드를 골라 주세요.');
      if (node.isConnected) cards[0].node.focus({ preventScroll: true });
      return true;
    }

    // The round goes on where it was left; a finished one makes room for the next.
    if (readRound(rs) && !over()) {
      lay();
      tell(readRound(rs).flips || /[^0]/.test(rs.gameCorner.round.memo) ? '하던 판을 이어서 해요. 뒤집을 카드를 골라 주세요.' : '카드를 뒤집어 코인을 모아요! 뒤집을 카드를 골라 주세요.');
    } else if (!deal() && readRound(rs)) lay();
    paintInfo();
    paintTools();
    return { node, focus: () => cards[0]?.node.focus({ preventScroll: true }), escape: () => { if (!asking) return false; stay(); return true; } };
  }

  /* ------------------------------------------------------------------ the exchange */

  function exchange(rs, notice) {
    const purse = ptCoin('', { dataset: { pkCorner: 'coins' } });
    const sync = () => purse.set(coinKo(coinsOf(rs)));
    sync();
    const counter = facCounter({ sprite: 'trainers/pokemoncenterlady.png', name: '경품 교환원', line: '모은 코인을 경품으로 바꿔 드려요. 어떤 것이 좋으세요?', coins: [purse] });
    const pane = shopPane({
      label: '경품', price: coinKo, verb: '바꾼다', short: '코인이 모자라요',
      onTrade: (entry, qty, _total, done) => {
        const res = entry.mon ? takePrize(db, db.facilities, rs, entry.key) : buyPrize(rs, entry.key, qty, db);
        const got = entry.mon ? `${withJosa(entry.name, '을', '를')} 받았어요!${res.storedIn === 'pc' ? ' 지닌 포켓몬이 가득 차서 PC로 보냈어요.' : ''}` : entry.once ? `${entry.name} 기술머신을 받았어요. 몇 번이든 가르칠 수 있어요.` : `${entry.name} ${qty}개를 받았어요.`;
        notice(res.ok ? got : res.reason, !res.ok);
        if (res.ok) {
          ctx.persist();
          sync();
        }
        done(res.ok);
      },
    });
    const prizes = prizesOf(db);
    pane.set([...prizes.map(([slug, price], i) => {
      const move = slug.startsWith('tm-') ? db.moves[slug.slice(3)] : null;
      const item = move ? null : getItem(db, slug);
      const learners = () => getParty(rs).filter((mon) => !machineBlock(db, rs, mon, move.slug)).map((mon) => monName(db, mon));
      return {
        key: slug,
        icon: (size) => (move ? discIcon(move.type) : itemImg(item, size)),
        name: move ? move.nameKo : item.nameKo,
        unit: price,
        count: () => Number(rs.bag?.[slug] || 0),
        once: Boolean(move),
        full: () => Boolean(move) && Number(rs.bag?.[slug]) > 0,
        max: () => prizeMax(rs, slug, price),
        badges: move ? () => [ptType(db, move.type), ptCategory(move.category)] : null,
        meta: move ? () => `위력 ${move.power || '-'} · 명중 ${move.accuracy ?? '-'} · PP ${move.pp ?? '-'}` : null,
        text: move ? String(move.descKo || '').split(' | ').at(-1) : item.effectKo,
        get tip() {
          if (!move) return '';
          const names = learners();
          return names.length ? `배울 수 있는 포켓몬 · ${names.join(', ')}` : '';
        },
        sec: i === 0 ? '도구' : move && !prizes[i - 1][0].startsWith('tm-') ? '기술머신' : '',
        data: { pkPrize: slug },
        btnData: { pkPrizeBuy: slug },
      };
    }), ...monPrizesOf(db).map((p, i) => {
      const sp = getSpecies(db, p.key);
      return {
        key: p.key,
        mon: true,
        icon: (size) => makeImg(sp.sprites?.box || `pokemon/box/${p.key}.png`, '', { size, pixel: true }),
        name: sp.nameKo,
        unit: p.coins,
        count: () => 0,
        max: () => (coinsOf(rs) >= p.coins ? 1 : 0),
        badges: () => sp.types.map((t) => ptType(db, t)),
        text: `Lv.${p.level} ${sp.nameKo}`,
        sec: i === 0 ? '포켓몬' : '',
        data: { pkPrize: p.key },
        btnData: { pkPrizeBuy: p.key },
      };
    })]);
    return el('div', { className: 'pk-fac-content' }, [counter.node, pane.node]);
  }

  /* ------------------------------------------------------------------ how to play */

  function howTo() {
    const row = (pic, text) => el('li', {}, [el('span', { className: 'pk-vf-pic', 'aria-hidden': 'true' }, [pic]), el('span', { text })]);
    return el('ul', { className: 'pk-vf-how pk-pt-win' }, [
      row(facePic(FACE[2]), '첫 카드는 적힌 수만큼 코인이 되고, 다음 카드부터는 모은 코인에 그 수를 곱해요.'),
      row(facePic(FACE[0]), '찌리리공을 뒤집으면 이번 판 코인이 0개가 되고 판이 끝나요.'),
      row(lineCell(0, [7, 1]), '줄 끝의 수는 위가 그 줄에 적힌 수의 합, 아래가 숨은 찌리리공의 수예요.'),
      row(facePic(FACE[3]), '2와 3을 모두 찾으면 클리어! 코인을 받고 다음 판의 레벨이 올라가요.'),
      row(facePic(BACK), '위험해 보이면 그만둬요. 그때까지 모은 코인을 받아요. 하던 판은 창을 닫아도 남아 있어요.'),
      row(el('span', { className: 'pk-vf-card' }, [facePic(BACK), ...MARK_KO.map((_, m) => markPic(m))]), '메모를 켜고 카드를 누르면 숨은 것을 짐작해 적어 둘 수 있어요. 방향키와 Enter로도 해요.'),
    ]);
  }

  return {
    kind: ID,
    facilities: [ID],
    open() {
      if (ctx.isBusy()) return;
      ensureStyle();
      const rs = ctx.rs();
      if (!hasCoinCase(rs)) {
        ctx.openModal(facTell({
          name: ID, title: words.titleKo, onClose: ctx.closeModal,
          say: words.caseSayKo,
          extra: [el('p', { className: 'pk-fac-note pk-fx-note', text: words.caseHintKo })],
        }).backdrop);
        return;
      }
      const { backdrop, panel, body } = facModal({ cls: 'pk-corner', name: ID, title: words.titleKo, subtitle: words.cityKo, onClose: ctx.closeModal });
      const notice = createNotice(panel);
      const pane = el('div', { className: 'pk-vf' });
      let game = null;
      const show = (id) => {
        // A prize bought meanwhile changes the coins: every tab is drawn from the save.
        game = id === 'flip' ? table(rs) : null;
        pane.replaceChildren(game ? game.node : id === 'prizes' ? exchange(rs, notice) : howTo());
      };
      const tabs = ptTabs('게임코너', [['flip', '찌리리공 뒤집기'], ['prizes', '경품 교환'], ['how', '놀이 방법']], 'flip', show, { data: 'pkCornerTab' });
      const late = claimKeepsake(rs);
      show('flip');
      body.append(tabs.node, pane);
      backdrop.pkEscape = () => Boolean(game?.escape());
      ctx.openModal(backdrop);
      game.focus({ preventScroll: true });
      if (late) {
        notice(`맡아 두었던 ${withJosa(itemNameKo(db, 'tm-explosion'), '을', '를')} 받았어요.`);
        ctx.persist();
      }
    },
  };
}
