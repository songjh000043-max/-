/**
 * Braille on the walls (`regiSeal` of the region's facilities file): the seal that asks for two Pokémon, and the ruins it opens with one question each.
 * The conditions are those of the region (engine/region.mjs `ownOf(db).seal`). Free, and nothing is lost by a wrong answer. A sign always stands
 * with its reading and the table of letters.
 */
import { withJosa } from '../engine/josa.mjs';
import { hasHM, hmBadgeLockKo, ownOf } from '../engine/region.mjs';
import { settleRuleStages } from '../engine/story.mjs';
import { brailleLetters, brailleSign, ensureStyle as ensurePuzzleStyle } from './dungeon_puzzle.mjs';
import { habitatLines } from './habitats.mjs';
import { el, getSpecies, isOpen, makeImg, tapOnce } from './menu_kit.mjs';
import { facModal } from './pt_fac.mjs';
import { ptButton, ptSay } from './pt_kit.mjs';
import { facilityData } from './town_services.mjs';

const ID = 'regi_seal';
const MAX_PLACES = 3;
const DIRS = { up: ['▲', '위'], left: ['◀', '왼쪽'], down: ['▼', '아래'], right: ['▶', '오른쪽'] };
const KEYS = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' };
const SPOTS = [['nw', '왼쪽 위'], ['n', '위'], ['ne', '오른쪽 위'], ['w', '왼쪽'], ['center', '한가운데'], ['e', '오른쪽'], ['sw', '왼쪽 아래'], ['s', '아래'], ['se', '오른쪽 아래']];

function ensureStyle() {
  ensurePuzzleStyle();
  if (document.getElementById('pk-seal-style')) return;
  const R = '.game-host[data-game="pokemon"]';
  document.head.append(el('style', { id: 'pk-seal-style', text: `
${R} .pk-seal-read { margin: 0; padding: 6px 10px; color: #283038; font-size: 15px; font-weight: 700; line-height: 1.4; text-align: center; word-break: keep-all; }
${R} .pk-dp-table.is-fixed > section:first-child { padding-top: 4px; }
${R} .pk-seal-slots { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
${R} .pk-seal-slot { display: grid; justify-items: center; align-content: start; gap: 4px; min-width: 0; padding: 8px; color: #283038; font-size: 13px; text-align: center; word-break: keep-all; }
${R} .pk-seal-slot strong { font-size: 15px; }
${R} .pk-seal-slot.is-gone > img { filter: brightness(0); opacity: .55; }
${R} .pk-seal-slot > .pk-pt-btn { min-height: 44px; }
${R} .pk-seal-slot ul { margin: 0; padding: 0; list-style: none; font-size: 12px; line-height: 1.4; }
${R} .pk-seal-room { display: grid; grid-template-columns: repeat(3, 56px); gap: 4px; }
${R} .pk-seal-room > button { height: 56px; padding: 0; border: 2px solid #4a4030; border-radius: 0; background: #d8c89c; color: #283038; font: inherit; cursor: pointer; }
${R} .pk-seal-room > button[aria-pressed="true"] { background: #fff0c8; box-shadow: inset 0 0 0 3px #f05800; }
` }));
}

const reading = (text) => el('p', { className: 'pk-seal-read pk-pt-win', text });
const table = (letters) => el('div', { className: 'pk-dp-table is-fixed', role: 'group', 'aria-label': '점자 글자표' }, brailleLetters(letters));
const acts = (...buttons) => el('div', { className: 'pk-dp-acts' }, buttons.filter(Boolean));

export function createRegiSealFeature(ctx) {
  const { db } = ctx;
  const cfg = () => (ownOf(db).seal ? facilityData(ctx)?.regiSeal || null : null);
  const answered = new Set(); // ruins whose question was answered since the page was opened
  const placeOf = (rs) => (rs.currentFlyId ? null : rs.stageId);
  const ruinOf = (rs) => cfg()?.ruins.find((r) => r.stage === placeOf(rs)) || null;
  const atSeal = (rs) => Boolean(cfg()?.seal.rooms.includes(placeOf(rs)));
  const broken = (rs) => ownOf(db).seal.broken(rs);
  const isDone = (rs) => (atSeal(rs) ? broken(rs) : answered.has(placeOf(rs)) || Boolean(rs.completedStages?.includes(placeOf(rs))));

  const leaveWindow = () => {
    ctx.closeModal();
    if (!ctx.isBusy()) ctx.renderCurrentView({ instant: true });
  };

  /** The window both kinds stand in: a line, what is on the wall and the buttons. `show(...nodes)` draws it anew and keeps the focus inside. */
  function wall({ titleKo, placeKo, line }) {
    ensureStyle();
    const say = ptSay(line, { dataset: { pkSealSay: '1' }, 'aria-live': 'polite' });
    const stage = el('div', { className: 'pk-dp-stack' });
    const { backdrop, panel, body } = facModal({
      cls: 'pk-dp', name: 'regi-seal', title: titleKo, subtitle: placeKo, size: 'pk-modal-md', onClose: leaveWindow, bodyChildren: [el('div', { className: 'pk-dp-stack' }, [say, stage])],
    });
    let shown = false;
    return {
      panel,
      tell: (text) => { if (text) say.firstChild.textContent = text; },
      show(step, ...nodes) {
        const old = panel.contains(document.activeElement) ? document.activeElement.dataset.pkSeal || 'main' : null;
        stage.replaceChildren(...nodes.filter(Boolean));
        if (panel.dataset.pkStep !== step) body.scrollTop = 0;
        panel.dataset.pkStep = step;
        if (!shown) ctx.openModal(backdrop);
        shown = true;
        if (old) (stage.querySelector(`[data-pk-seal="${old}"]:not(:disabled)`) || stage.querySelector('.is-main:not(:disabled)') || panel.querySelector('[data-pk-close]'))?.focus({ preventScroll: true });
      },
    };
  }

  /* ---------------- the seal ---------------- */

  function openSeal() {
    const { seal } = cfg();
    const { lines } = seal;
    const rs = ctx.rs();
    const win = wall({ ...seal, line: broken(rs) ? lines.after : lines.start });
    let at = 0;
    const outer = () => win.show('outer',
      el('p', { className: 'pk-dp-info', text: `바깥방의 판 ${at + 1}/${seal.outer.length}` }),
      brailleSign(seal.outer[at]), reading(seal.outer[at]),
      acts(
        at ? ptButton('이전 판', { dataset: { pkSeal: 'back' }, onClick: () => { at -= 1; outer(); } }) : null,
        ptButton('안쪽 벽으로 간다', { tone: at === seal.outer.length - 1 ? 'main' : '', dataset: { pkSeal: 'inner' }, onClick: tapOnce(inner) }),
        at < seal.outer.length - 1 ? ptButton('다음 판', { tone: 'main', dataset: { pkSeal: 'next' }, onClick: () => { at += 1; outer(); } }) : null,
      ),
      table(seal.table));
    const inner = () => {
      win.tell(lines.wall);
      win.show('wall', brailleSign(seal.wall), reading(seal.wall),
        acts(ptButton('바깥방으로', { dataset: { pkSeal: 'outer' }, onClick: tapOnce(outer) }), ptButton('구멍파기', { tone: 'main', dataset: { pkSeal: 'dig' }, onClick: tapOnce(() => { win.tell(`${lines.dug} ${lines.plate}`); plate(); }) })),
        table(seal.table));
    };
    const plate = () => {
      const needs = ownOf(db).seal.needs(db, rs);
      const ready = ctx.devOn() || Object.values(needs).every(Boolean);
      const open = broken(rs);
      win.show('plate', brailleSign(seal.plate), reading(seal.plate),
        el('div', { className: 'pk-seal-slots' }, seal.slots.map((s) => slot(s, needs[s.need]))),
        needs.dive ? null : el('p', { className: 'pk-dp-info', text: '다이빙을 쓸 수 있어야 해요.' }),
        acts(open ? ptButton('닫기', { tone: 'main', dataset: { pkSeal: 'close' }, onClick: leaveWindow })
          : ptButton('봉인에 손을 댄다', { tone: 'main', disabled: !ready, dataset: { pkSeal: 'touch' }, onClick: tapOnce(touch) })),
        table(seal.table));
      if (ready && !open) win.tell(lines.ready);
    };
    /** Broken for good: the ruins open, and the stage of the seal is over with it. */
    async function touch() {
      if (ctx.isBusy() || !ownOf(db).seal.open(db, rs, ctx.devOn())) return;
      settleRuleStages(db, rs, ctx.world());
      await ctx.persist(); // kept before it is told
      ctx.updateHeader();
      if (!isOpen(win.panel)) return;
      win.tell(lines.open);
      win.show('open', reading(cfg().ruins.map((r) => db.story.stages.find((s) => s.id === r.stage)?.locationKo).filter(Boolean).join(' · ')),
        ...seal.told.map((text) => ptSay(text)),
        acts(ptButton('닫기', { tone: 'main', dataset: { pkSeal: 'close' }, onClick: leaveWindow })));
    }
    if (broken(rs)) plate();
    else outer();
  }

  /** One of the two places in front of the plate. Who is missing says where it is met. */
  function slot({ key }, held) {
    const sp = getSpecies(db, key);
    const rs = ctx.rs();
    const stored = !held && (rs.boxes || []).flat().some((mon) => mon && !mon.isEgg && String(mon.key) === key);
    const places = el('ul', { hidden: true });
    const more = held || stored ? null : ptButton('만나는 곳', { 'aria-expanded': 'false', dataset: { pkSealFind: key }, onClick: () => {
      if (!places.firstChild) places.append(...habitatLines(db, rs, key).slice(0, MAX_PLACES).map((text) => el('li', { text })));
      places.hidden = !places.hidden;
      more.setAttribute('aria-expanded', String(!places.hidden));
    } });
    return el('div', { className: `pk-seal-slot pk-pt-win ${held ? '' : 'is-gone'}`.trim(), dataset: { pkSealSlot: key, pkHeld: held ? '1' : '0' } }, [
      makeImg(sp.sprites?.front, '', { size: 80, pixel: true }),
      el('strong', { text: sp.nameKo }),
      el('span', { text: held ? '함께 있어요' : stored ? 'PC에서 데려올 수 있어요' : `${withJosa(sp.nameKo, '이', '가')} 있어야 해요` }),
      more, places,
    ]);
  }

  /* ---------------- the ruins ---------------- */

  function openRuin(ruin) {
    const rs = ctx.rs();
    const { seal, openKo } = cfg();
    const lack = ruin.need && !ctx.devOn() && !hasHM(rs, ruin.need, db) ? hmBadgeLockKo(db, rs, ruin.need) || `${withJosa(ruin.doKo, '을', '를')} 쓸 수 있어야 해요.` : '';
    const win = wall({ titleKo: ruin.titleKo, placeKo: db.story.stages.find((s) => s.id === ruin.stage)?.locationKo, line: lack || seal.lines.start });
    let steps = [];
    let spot = null;
    const answer = (right) => {
      steps = [];
      spot = null;
      if (!right) {
        win.tell(ruin.wrongKo);
        paint();
        return;
      }
      answered.add(ruin.stage);
      win.tell(openKo);
      win.show('open', acts(ptButton('안으로 들어간다', { tone: 'main', dataset: { pkSeal: 'close' }, onClick: leaveWindow })));
    };
    const walk = (dir) => {
      steps = [...steps, dir].slice(-ruin.steps.length);
      win.tell(steps.map((d) => DIRS[d][0]).join(' '));
      paint();
    };
    const doIt = (ready, right) => ptButton(ruin.doKo, { tone: 'main', disabled: Boolean(lack) || !ready, dataset: { pkSeal: 'do' }, onClick: tapOnce(() => answer(right())) });
    const ASK = {
      steps: () => [
        el('div', { className: 'pk-dp-stage' }, [el('div', { className: 'pk-dp-pad', role: 'group', 'aria-label': '걷기' }, Object.entries(DIRS).map(([dir, [icon, ko]]) => ptButton(icon, {
          'aria-label': ko, dataset: { pkDir: dir, pkSeal: `dir-${dir}` }, onClick: () => walk(dir),
        })))]),
        acts(ptButton('처음부터', { disabled: !steps.length, dataset: { pkSeal: 'reset' }, onClick: () => { steps = []; win.tell(seal.lines.start); paint(); } }), doIt(steps.length, () => steps.join() === ruin.steps.join())),
      ],
      choice: () => [el('div', { className: 'pk-dp-ways', role: 'group', 'aria-label': '무엇을 할까' }, ruin.options.map(([id, text]) => el('button', {
        type: 'button', className: 'pk-dp-way', dataset: { pkSeal: id }, onClick: tapOnce(() => answer(id === ruin.answer)),
      }, [el('strong', { text })])))],
      spot: () => [
        el('div', { className: 'pk-dp-stage' }, [el('div', { className: 'pk-seal-room', role: 'group', 'aria-label': '설 자리' }, SPOTS.map(([id, ko]) => el('button', {
          type: 'button', 'aria-label': ko, 'aria-pressed': String(spot === id), dataset: { pkSeal: id }, onClick: () => { spot = id; win.tell(`방의 ${ko}에 섰다.`); paint(); },
        })))]),
        acts(doIt(spot, () => spot === ruin.answer)),
      ],
    };
    const paint = () => win.show('ask', brailleSign(ruin.sign), reading(ruin.sign), ...ASK[ruin.kind](), table(seal.table));
    if (ruin.kind === 'steps') {
      win.panel.addEventListener('keydown', (ev) => {
        if (!KEYS[ev.key] || ev.altKey || ev.ctrlKey || ev.metaKey || win.panel.dataset.pkStep !== 'ask') return;
        ev.preventDefault();
        ev.stopPropagation();
        walk(KEYS[ev.key]);
      });
    }
    paint();
  }

  function open() {
    if (ctx.isBusy()) return;
    const rs = ctx.rs();
    const ruin = ruinOf(rs);
    if (ruin) openRuin(ruin);
    else if (atSeal(rs)) openSeal();
  }

  const buttonOf = () => ctx.stageUI.stageEl?.querySelector(`:scope > .pk-puzzle-open[data-pk-facility="${ID}"]`);

  return {
    kind: 'regiSeal',
    facilities: [ID],
    opens: (id) => id === ID && Boolean(cfg()),
    open,
    quick(rs) {
      const ruin = ruinOf(rs);
      if (!ruin && !atSeal(rs)) return [];
      return [{ id: ID, label: ruin ? ruin.titleKo : cfg().seal.titleKo, sub: isDone(rs) ? '다시 읽어 보기' : '벽의 글자 읽기' }];
    },
    leave() {
      buttonOf()?.remove();
    },
    /** A story scene has no room for facilities in its panel, so the way to the wall stands on the picture. */
    onView(rs) {
      const old = buttonOf();
      if (rs.activeBattle || !(ruinOf(rs) || atSeal(rs)) || isDone(rs)) {
        old?.remove();
        return;
      }
      if (old) return;
      ensureStyle();
      ctx.stageUI.stageEl.append(el('button', {
        type: 'button', className: 'pk-puzzle-open', dataset: { pkFacility: ID }, text: '점자 읽기', onClick: (ev) => { ev.stopPropagation(); open(); },
      }));
    },
    blocksSpeed: () => (document.querySelector('[data-pk-modal="regi-seal"]') ? '점자를 다 읽으면 이어서 나아가요' : ''),
  };
}
