/**
 * 지하통로 screens: the kit from 지하 아저씨, and one modal with 벽 파기 / 교역상 / 비밀기지.
 * Rules live in `engine/underground.mjs`. The wall never puts a buried treasure into the page:
 * a cell gets its picture only when it is bare.
 */
import { getStageProgressSummary } from '../engine/story.mjs';
import {
  BASE_CELLS, BASE_COLS, BASE_ROWS, CRACK_MAX, DECOR, DIG_TOOLS, SPHERE_COLORS, SPHERE_NAMES, TREASURES, WALL_CELLS, WALL_COLS, WALL_ROWS,
  baseInfo, claimExplorerKit, clearBoulder, currentWall, exposedPiece, hasExplorerKit, hitWall, isBoulder, mergeSpheres,
  moveDecor, nextWall, offerName, openBase, placeDecor, rankInfo, sellTreasure, sellableTreasures, sphereTotal, splitSphere, suggestPayment, takeDecor,
  tradeOffer, treasureInfo, visitTrader,
} from '../engine/underground.mjs';
import { withJosa } from '../engine/josa.mjs';
import { costTag } from '../engine/points.mjs';
import { regionShortKo } from '../engine/region.mjs';
import { assetUrl } from './assets.mjs';
import { createNotice, el, facilityShell, getItem, itemImg, makeImg } from './menus.mjs';
import { tapOnce } from './menu_kit.mjs';
import { facModal } from './pt_fac.mjs';
import { presentLabel, takePresent } from './present.mjs';

const SHEET_URL = assetUrl('ui/underground/sheet.png');
const SHEET_COLS = 10;
const SHEET_ROWS = 9;
/** Cells along a slot: a buried thing's cell is 16 px, the rest of the pictures fill their 96 px. */
const SLOT = 6;
/** Pictures of the sheet in order. */
const SHEET = ['skull-fossil', 'armor-fossil', 'helix-fossil', 'dome-fossil', 'claw-fossil', 'root-fossil', 'old-amber',
  'odd-keystone', 'rare-bone', 'heart-scale', 'fire-stone', 'water-stone', 'thunder-stone', 'leaf-stone', 'moon-stone',
  'sun-stone', 'hard-stone', 'everstone', 'revive', 'max-revive', 'star-piece', 'red-shard', 'blue-shard', 'yellow-shard',
  'green-shard', 'light-clay', 'iron-ball', 'icy-rock', 'smooth-rock', 'heat-rock', 'damp-rock', 'red-s', 'red-l',
  'blue-s', 'blue-l', 'green-s', 'green-l', 'diamond-s', 'diamond-l', 'pearl-s', 'pearl-l', 'rock-line', 'rock-sq',
  'rock-t', 'rock-z', 'rock-s', 'rock-big', 'rock-rect', 'flame-plate', 'splash-plate', 'zap-plate', 'meadow-plate',
  'icicle-plate', 'fist-plate', 'toxic-plate', 'earth-plate', 'sky-plate', 'mind-plate', 'insect-plate', 'stone-plate',
  'spooky-plate', 'draco-plate', 'dread-plate', 'iron-plate', 'pixie-plate', 'shiny-stone', 'dusk-stone', 'dawn-stone',
  'explorer-kit', 'table', 'chair', 'plant', 'bigplant', 'shelf', 'lamp', 'globe', 'tv', 'mat', 'crystal', 'drum',
  'cushion', 'trophy-bronze', 'trophy-silver', 'trophy-gold', 'trophy-platinum', 'boulder', 'pickaxe', 'hammer', 'tiles'];

const SAVE_DELAY = 350;
const STYLE_ID = 'pk-underground-style';
const G = '.game-host[data-game="pokemon"]';
const CSS = `
${G} .pk-ug-modal .pk-tab { min-height: 40px; padding: 5px 16px; font-size: 13px; }
${G} .pk-ug-kit .pk-fac-money { display: none; }
${G} .pk-ug-kit .pk-fac-content { align-items: center; }
${G} .pk-ug-kit .pk-fac-content .pk-btn { min-height: 44px; min-width: min(260px, 100%); }
${G} .pk-ug-pane { display: flex; flex-direction: column; gap: 10px; min-width: 0; flex: none; }
${G} .pk-ug-pane > *, ${G} .pk-ug-dig > * { flex: none; }
${G} .pk-ug-pic { display: block; flex: none; background-image: url("${SHEET_URL}"); background-repeat: no-repeat; image-rendering: pixelated; }

${G} .pk-ug-top { display: flex; align-items: center; justify-content: space-between; gap: 8px; min-height: 34px; font-size: 14px; color: #fff; text-shadow: 1px 1px 0 #292929; }
${G} .pk-ug-slots { display: flex; gap: 5px; }
${G} .pk-ug-slot { width: 32px; height: 32px; border-radius: 0; background: var(--sub); border: 2px solid #314a62; display: grid; place-items: center; color: #506070; font-size: 16px; font-weight: 700; line-height: 1; text-shadow: none; }
${G} .pk-ug-dig { width: 100%; max-width: max(280px, min(580px, calc((min(88dvh, 780px) - 300px) * 1.3))); margin: 0 auto; display: flex; flex-direction: column; gap: 10px; }
${G} .pk-ug-gauge { display: flex; align-items: center; gap: 8px; font-size: 12px; color: #fff; font-variant-numeric: tabular-nums; white-space: nowrap; }
${G} .pk-ug-bar { flex: 1; height: 10px; border-radius: 0; background: #20242c; border: 2px solid #314a62; overflow: hidden; }
${G} .pk-ug-bar > i { display: block; height: 100%; width: 100%; background: #62d6f8; transform-origin: left; transition: transform 120ms ease-out; }
${G} .pk-ug-bar.is-danger > i { background: #f05840; }
/* Whole-pixel cells: no hairlines between the parts of one picture. */
${G} .pk-ug-frame { width: 100%; width: round(down, 100%, ${WALL_COLS}px); align-self: center; position: relative; border-radius: 0; overflow: hidden; background: #43342f; }
${G} .pk-ug-wall {
  display: grid; grid-template-columns: repeat(${WALL_COLS}, minmax(0, 1fr)); grid-template-rows: repeat(${WALL_ROWS}, minmax(0, 1fr));
  aspect-ratio: ${WALL_COLS} / ${WALL_ROWS}; width: 100%; cursor: pointer; touch-action: none; user-select: none; -webkit-user-select: none;
  -webkit-touch-callout: none; -webkit-tap-highlight-color: transparent; outline-offset: -3px;
}
${G} .pk-ug-cell { position: relative; min-width: 0; min-height: 0; overflow: hidden; cursor: pointer; }
${G} .pk-ug-cell > .pk-ug-pic { position: absolute; inset: 0; }
${G} .pk-ug-cell.is-found > .pk-ug-pic { filter: brightness(1.12); }
${G} .pk-ug-cell.is-cursor::after { content: ''; position: absolute; inset: 0; border: 2px solid #fff; box-shadow: inset 0 0 0 1px #000; }
${G} .pk-ug-wall:not(:focus-visible) .is-cursor::after { display: none; }
${G} .pk-ug-tools { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
${G} .pk-ug-tool {
  min-height: 56px; padding: 6px 10px; border-radius: 0; border: 2px solid #314a62; background: var(--surface); color: var(--ink);
  display: flex; align-items: center; justify-content: center; gap: 10px; text-align: left; cursor: pointer; touch-action: manipulation;
}
${G} .pk-ug-tool strong { display: block; font-size: 14px; }
${G} .pk-ug-tool small { display: block; font-size: 12px; color: var(--muted); font-weight: 500; }
${G} .pk-ug-tool.is-active { border-color: #f05800; box-shadow: inset 0 0 0 2px #f05800; }
${G} .pk-ug-result { position: absolute; inset: 0; display: grid; place-items: center; padding: 8px; background: rgba(20, 16, 14, 0.5); }
${G} .pk-ug-result-card {
  width: min(360px, 100%); max-height: 100%; overflow-y: auto; padding: 12px; border-radius: 0; background: var(--surface); color: var(--ink);
  display: flex; flex-direction: column; align-items: center; gap: 8px; text-align: center; font-size: 13px;
}
${G} .pk-ug-result-card > strong { font-size: 15px; }
${G} .pk-ug-result-card .pk-btn { min-height: 42px; min-width: 160px; }
${G} .pk-ug-loot { display: flex; flex-wrap: wrap; justify-content: center; gap: 4px 12px; }
${G} .pk-ug-loot span { display: inline-flex; align-items: center; gap: 5px; }

${G} .pk-ug-pouch { display: grid; grid-template-columns: repeat(${SPHERE_COLORS.length}, minmax(0, 1fr)); gap: 6px; }
${G} .pk-ug-color {
  min-height: 62px; padding: 6px 2px; border-radius: 0; border: 2px solid #314a62; background: var(--surface); color: var(--ink);
  display: flex; flex-direction: column; align-items: center; gap: 2px; font-size: 12px; font-weight: 600; cursor: pointer;
}
${G} .pk-ug-color small { font-size: 12px; font-weight: 500; color: var(--muted); }
${G} .pk-ug-color.is-active { border-color: #f05800; box-shadow: inset 0 0 0 2px #f05800; }
${G} .pk-ug-box { padding: 10px; border-radius: 0; background: var(--sub); display: flex; flex-direction: column; gap: 8px; font-size: 13px; }
${G} .pk-ug-modal .pk-ug-box .pk-fx-note { padding: 0; color: inherit; text-shadow: none; }
${G} .pk-ug-chips { display: flex; flex-wrap: wrap; gap: 6px; }
${G} .pk-ug-chip {
  min-width: 44px; min-height: 40px; padding: 4px 10px; border-radius: 0; border: 2px solid #314a62; background: var(--surface);
  color: var(--ink); font-size: 14px; font-weight: 600; font-variant-numeric: tabular-nums; cursor: pointer;
}
${G} .pk-ug-chip[aria-pressed="true"] { border-color: var(--ink); background: var(--ink); color: var(--surface); }
${G} .pk-ug-act { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; min-height: 42px; }
${G} .pk-ug-act > span { flex: 1 1 130px; min-width: 0; word-break: keep-all; }
${G} .pk-ug-act .pk-btn { min-height: 40px; }
${G} .pk-ug-split { display: flex; align-items: center; gap: 10px; }
${G} .pk-ug-split input { flex: 1; min-width: 0; height: 40px; accent-color: var(--ink); }
${G} .pk-ug-offers { display: flex; flex-direction: column; gap: 6px; }
${G} .pk-ug-offer { border: 2px solid #314a62; border-radius: 0; background: var(--surface); overflow: hidden; }
${G} .pk-ug-offer-row {
  width: 100%; min-height: 54px; padding: 8px 10px; border: 0; border-radius: 0; background: transparent; color: var(--ink); text-align: left;
  display: flex; align-items: center; gap: 10px; cursor: pointer; font-size: 14px;
}
${G} .pk-ug-offer-row:disabled { opacity: 1; background: #e4ecf0; color: #5f6b73; cursor: default; }
${G} .pk-ug-offer-row > strong { flex: 1; min-width: 0; word-break: keep-all; }
${G} .pk-ug-offer-row > strong small { display: block; font-size: 12px; font-weight: 500; color: var(--muted); }
${G} .pk-ug-offer-row:disabled > strong small { color: inherit; }
${G} .pk-ug-offer-row:disabled > :is(img, .pk-ug-pic) { opacity: .5; }
${G} .pk-ug-price { flex: none; display: inline-flex; align-items: center; gap: 5px; font-size: 13px; font-weight: 600; font-variant-numeric: tabular-nums; }
${G} .pk-ug-offer .pk-ug-box { border-radius: 0; border-top: 1px solid var(--line); }

${G} .pk-ug-rank { display: flex; align-items: center; gap: 10px; font-size: 13px; color: #fff; text-shadow: 1px 1px 0 #292929; }
${G} .pk-ug-rank > div { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 5px; }
${G} .pk-ug-rank small { font-size: 12px; color: #dfe6ec; word-break: keep-all; }
${G} .pk-ug-room {
  display: grid; grid-template-columns: repeat(${BASE_COLS}, minmax(0, 1fr)); grid-template-rows: repeat(${BASE_ROWS}, minmax(0, 1fr)); width: 100%; max-width: max(260px, min(440px, calc((min(88dvh, 780px) - 370px) * 1.2))); margin: 0 auto;
  aspect-ratio: ${BASE_COLS} / ${BASE_ROWS}; border-radius: 0; overflow: hidden; border: 4px solid #5a4336; background: #5a4336;
}
${G} .pk-ug-spot {
  position: relative; min-width: 0; min-height: 0; padding: 0; border: 0; border-radius: 0; display: grid; place-items: center; cursor: pointer;
  background: #d8bd92; box-shadow: inset 0 0 0 0.5px #b99a6c; touch-action: manipulation;
}
${G} .pk-ug-spot:nth-child(odd) { background: #d2b588; }
@media (hover: hover) { ${G} .pk-ug-spot:hover { background: #e4cda6; } }
${G} .pk-ug-spot > * { position: absolute; left: 8%; top: 8%; width: 84%; height: 84%; }
${G} .pk-ug-spot > img { object-fit: contain; image-rendering: pixelated; }
${G} .pk-ug-spot[aria-pressed="true"] { box-shadow: inset 0 0 0 3px #21382e; background: #f0e0bf; }
${G} .pk-ug-hint { min-height: 42px; display: flex; align-items: center; justify-content: space-between; gap: 8px; color: #fff; font-size: 13px; text-shadow: 1px 1px 0 #292929; word-break: keep-all; }
${G} .pk-ug-hint .pk-btn { min-height: 40px; flex: none; }
${G} .pk-ug-store { display: grid; grid-template-columns: repeat(auto-fill, minmax(92px, 1fr)); gap: 6px; }
${G} .pk-ug-item {
  min-height: 76px; padding: 6px 4px; border-radius: 0; border: 2px solid #314a62; background: var(--surface); color: var(--ink);
  display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 3px; font-size: 12px; font-weight: 600; cursor: pointer; word-break: keep-all;
}
${G} .pk-ug-item img { width: 36px; height: 36px; object-fit: contain; }
${G} .pk-ug-item[aria-pressed="true"] { border-color: #f05800; box-shadow: inset 0 0 0 2px #f05800; }
${G} .pk-ug-empty { display: flex; flex-direction: column; align-items: center; gap: 12px; padding: 28px 12px; text-align: center; word-break: keep-all; color: #fff; text-shadow: 1px 1px 0 #292929; }
${G} .pk-ug-empty .pk-btn { min-height: 44px; min-width: 180px; }
@container pk-modal (max-width: 380px) {
  ${G} .pk-ug-modal .pk-modal-body { padding: 12px 10px 14px; }
  ${G} .pk-ug-modal .pk-tab { padding: 5px 13px; }
  ${G} .pk-ug-tool { gap: 6px; padding: 6px; }
}
`;

function ensureStyle() {
  if (document.getElementById(STYLE_ID)) return;
  document.head.appendChild(el('style', { id: STYLE_ID, text: CSS }));
}

const still = () => Boolean(globalThis.__pkFastAnim || globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches);

/** Shows cells `x, y … + span` (six to a slot) of a sheet picture on `node`. */
function setPic(node, id, x = 0, y = 0, span = 1) {
  const i = SHEET.indexOf(id);
  const cols = (SHEET_COLS * SLOT) / span;
  const rows = (SHEET_ROWS * SLOT) / span;
  const px = ((i % SHEET_COLS) * SLOT + x) / span;
  const py = (Math.floor(i / SHEET_COLS) * SLOT + y) / span;
  node.style.backgroundSize = `${cols * 100}% ${rows * 100}%`;
  node.style.backgroundPosition = `${(px / (cols - 1)) * 100}% ${(py / (rows - 1)) * 100}%`;
  return node;
}

function pic(id, size, span = SLOT) {
  return setPic(el('span', { className: 'pk-ug-pic', 'aria-hidden': 'true', style: size ? { width: `${size}px`, height: `${size}px` } : {} }), id, 0, 0, span);
}

const spherePic = (color, size) => pic(`${color}-s`, size, 2);
const thingPic = (db, id, size) => (TREASURES[id]?.sphere ? pic(id, size, TREASURES[id].mask.length) : itemImg(getItem(db, id), size));
const decorPic = (id, size) => (DECOR[id].mon
  ? makeImg(`pokemon/box/${DECOR[id].mon}.png`, '', { size, pixel: true })
  : pic(id, size));

let toolId = 'pickaxe';

export function createUndergroundFeature(ctx) {
  const { db } = ctx;
  const devOn = () => ctx.devOn() === true;
  const stageSummary = (rs) => getStageProgressSummary(db, rs);

  /** Why the Underground cannot be entered now (`''` = it can). */
  function closedReason(rs) {
    if (rs.activeBattle && !rs.activeBattle.outcome) return '배틀 중에는 지하통로로 갈 수 없어요.';
    if (rs.safari?.active) return '사파리 게임을 마치면 지하통로로 갈 수 있어요.';
    if (!rs.currentFlyId) {
      const { stage, phase } = stageSummary(rs);
      if (stage?.type === 'league' && !(rs.completedStages || []).includes(stage.id)) return '포켓몬리그 도전 중에는 지하통로로 갈 수 없어요.';
      if (phase === 'dialogue' || phase === 'afterDialogue') return '이야기가 끝나면 지하통로로 갈 수 있어요.';
    }
    if (!hasExplorerKit(rs)) return '영원시티의 지하 아저씨에게 탐험세트를 받으면 갈 수 있어요.';
    return '';
  }

  function openMan() {
    const rs = ctx.rs();
    const got = hasExplorerKit(rs) && rs.underground?.hasKit === true;
    let received = false;
    const shell = facilityShell(rs, {
      name: 'underground_man',
      title: '지하 아저씨의 집',
      subtitle: '영원시티',
      npc: 'underground',
      line: got ? '오, 자네로군! 오늘도 지하통로로 내려가 보겠나?' : `${regionShortKo(db)}의 땅 밑에는 드넓은 지하통로가 있단다. 이 탐험세트를 줄 테니 마음껏 파 보거라!`,
      onClose: () => {
        ctx.closeModal();
        // The road / town buttons gain 지하통로.
        if (received) ctx.renderCurrentView({ instant: true });
      },
    });
    shell.panel.classList.add('pk-ug-kit');
    const down = () => el('button', {
      type: 'button', className: 'pk-btn pk-btn-primary', dataset: { pkUg: 'down' }, text: '지하통로로 내려간다',
      onClick: () => {
        if (received) ctx.renderCurrentView({ instant: true });
        openUnderground();
      },
    });
    if (got) shell.content.replaceChildren(down());
    else {
      shell.content.replaceChildren(pic('explorer-kit', 72), el('button', {
        type: 'button', className: 'pk-btn pk-btn-primary', dataset: { pkUg: 'kit' }, text: presentLabel(ctx, '탐험세트를 받는다'),
        onClick: async () => {
          if (!await takePresent(ctx, { notice: shell.notice, run: (r) => ({ ok: claimExplorerKit(r) }) })) return;
          received = true;
          shell.say('가방에서 탐험세트를 쓰면 어디서든 지하통로로 내려갈 수 있단다. 벽을 파면 보물이 나올 게야!');
          shell.notice(ctx.gotItemLine('탐험세트'));
          shell.content.replaceChildren(pic('explorer-kit', 72), down());
        },
      }));
    }
    ctx.openModal(shell.backdrop);
  }

  function openUnderground() {
    const rs0 = ctx.rs();
    let tab = 'dig';
    let timer = 0;
    const save = () => {
      clearTimeout(timer);
      timer = 0;
      return ctx.persist();
    };
    /** Hits come fast: they share one save, and going on hitting never puts it off. */
    const saveSoon = () => { timer ||= setTimeout(save, SAVE_DELAY); };
    const flush = () => { if (timer) save(); };

    const tabBar = el('div', { className: 'pk-tabs', role: 'tablist' });
    const pane = el('div', { className: 'pk-ug-pane' });
    const { backdrop, panel } = facModal({
      name: 'underground',
      title: '지하통로',
      size: 'pk-modal-md',
      onClose: () => {
        flush();
        ctx.closeModal();
      },
      bodyChildren: [tabBar, pane],
    });
    panel.classList.add('pk-ug-modal');
    const notice = createNotice(panel);

    const rankUpText = (rank) => (rank ? `깃발이 ${withJosa(rank.nameKo, '으로', '로')} 올랐어요! 비밀기지에 트로피가 도착했어요.` : '');

    /* ---------------------------------------------------------------- 벽 파기 */

    function paintDig() {
      const wall = currentWall(db, ctx.rs());
      const cells = [];
      let cursor = Math.floor(WALL_CELLS / 2);
      const grid = el('div', {
        className: 'pk-ug-wall', tabindex: '0', role: 'application',
        'aria-label': '벽. 방향키로 칸을 고르고 Enter로 파요.', dataset: { pkUg: 'wall' },
      });
      const paintCell = (c) => {
        const node = cells[c];
        const depth = wall.depth[c];
        node.dataset.d = String(depth);
        setPic(node, 'tiles', depth % SLOT, Math.floor(depth / SLOT));
        const piece = exposedPiece(wall, c);
        node.classList.toggle('is-found', Boolean(piece?.found));
        if (!piece || node.firstChild) return;
        const art = setPic(el('span', { className: 'pk-ug-pic' }), piece.id, piece.sx, piece.sy);
        if (piece.rot) art.style.transform = `rotate(${piece.rot * 90}deg)`;
        node.appendChild(art);
      };
      for (let c = 0; c < WALL_CELLS; c += 1) {
        cells.push(el('div', { className: 'pk-ug-cell pk-ug-pic', dataset: { c } }));
        paintCell(c);
      }
      grid.append(...cells);
      cells[cursor].classList.add('is-cursor');

      const frame = el('div', { className: 'pk-ug-frame' }, [grid]);
      const slots = el('div', { className: 'pk-ug-slots' });
      const countText = el('span', { 'aria-live': 'polite' });
      const gaugeText = el('span');
      const fill = el('i');
      const bar = el('div', { className: 'pk-ug-bar', 'aria-hidden': 'true' }, [fill]);

      function paintStatus() {
        const got = wall.items.filter((p) => p.found);
        countText.textContent = `묻힌 보물 ${wall.items.length}개 중 ${got.length}개 발굴`;
        slots.replaceChildren(...wall.items.map((_, i) => el('span', { className: 'pk-ug-slot', dataset: { pkUgSlot: i } },
          got[i] ? thingPic(db, got[i].id, 24) : '?')));
        gaugeText.textContent = `벽 균열 ${wall.crack} / ${CRACK_MAX}${wall.crack ? '' : costTag(ctx.priceOf('field'))}`;
        fill.style.transform = `scaleX(${wall.crack / CRACK_MAX})`;
        bar.classList.toggle('is-danger', wall.crack >= CRACK_MAX * 0.75);
      }

      function newWall() {
        const res = nextWall(db, ctx.rs(), { dev: devOn() });
        if (!res.ok) {
          notice(res.reason, true);
          return;
        }
        save();
        paintDig();
      }

      function showResult(delay = 0) {
        const won = wall.state === 'cleared';
        const got = wall.items.filter((p) => p.found).map((p) => treasureInfo(db, p));
        const lost = wall.items.length - got.length;
        const layer = el('div', { className: 'pk-ug-result', dataset: { pkUg: 'result' } }, [
          el('div', { className: 'pk-ug-result-card' }, [
            el('strong', { text: won ? '보물을 모두 파냈어요!' : '벽이 무너졌어요!' }),
            got.length ? el('div', { className: 'pk-ug-loot' }, got.map((t) => el('span', {}, [
              thingPic(db, t.id, 26), t.color ? `${t.nameKo} ${t.size}` : t.nameKo,
            ]))) : null,
            lost ? el('span', { className: 'pk-muted', text: `보물 ${lost}개는 흙 속에 묻혀 버렸어요.` }) : null,
            el('button', {
              type: 'button', className: 'pk-btn pk-btn-primary', dataset: { pkUg: 'next' }, text: won ? '다음 벽을 판다' : '새 벽을 찾는다', onClick: newWall,
            }),
          ]),
        ]);
        frame.appendChild(layer);
        if (delay && !still()) layer.animate?.([{ opacity: 0 }, { opacity: 1 }], { duration: 180, delay, fill: 'backwards', easing: 'ease-out' });
      }

      /** The first blow pays for the whole wall. */
      async function hit(c) {
        const first = !wall.crack;
        if (first && ctx.priceOf('field')) {
          const paid = await ctx.payFor({ cost: ctx.priceOf('field'), reasonKo: '포켓몬 지하통로 채굴', whatKo: '이 벽을 파려면' });
          if (!paid) return;
          if (!paid.ok) {
            notice(paid.msg, true);
            return;
          }
          ctx.updateHeader();
        }
        const res = hitWall(db, ctx.rs(), c, toolId, { dev: devOn() });
        if (!res.ok) return;
        res.changed.forEach(paintCell);
        paintStatus();
        if (!still()) {
          const push = toolId === 'hammer' ? 3 : 1.5;
          grid.animate?.([{ transform: `translateY(${push}px)` }, { transform: 'none' }], { duration: 90, easing: 'ease-out' });
          if (res.clang) cells[c].animate?.([{ filter: 'brightness(2)' }, { filter: 'none' }], { duration: 160 });
        }
        if (res.found.length) {
          for (const c2 of res.found.flatMap((t) => t.cells)) {
            paintCell(c2);
            if (!still()) cells[c2].animate?.([{ filter: 'brightness(1.9)' }, { filter: 'none' }], { duration: 380, easing: 'ease-out' });
          }
          const line = res.found.map((t) => ctx.gotItemLine(t.color ? `${t.nameKo}(크기 ${t.size})` : t.nameKo)).join(' ');
          notice([line, rankUpText(res.rankUp)].filter(Boolean).join(' '));
          ctx.updateHeader();
        }
        if (res.state === 'digging') {
          if (first || res.found.length) save(); // the point is spent: the wall it bought is kept at once
          else saveSoon();
          return;
        }
        save();
        if (res.state === 'collapsed' && !still()) {
          grid.animate?.([0, -5, 5, -4, 4, 0].map((x) => ({ transform: `translateX(${x}px)` })), { duration: 320 });
        }
        showResult(res.state === 'collapsed' ? 260 : 420);
      }

      const cellAt = (ev) => Number(ev.target.closest?.('.pk-ug-cell')?.dataset.c ?? -1);
      grid.addEventListener('pointerdown', (ev) => {
        if (ev.button !== 0 || ev.isPrimary === false) return;
        const c = cellAt(ev);
        if (c >= 0) hit(c);
      });
      grid.addEventListener('keydown', (ev) => {
        const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -WALL_COLS, ArrowDown: WALL_COLS }[ev.key];
        if (step) {
          const x = (cursor % WALL_COLS) + (Math.abs(step) === 1 ? step : 0);
          const to = cursor + step;
          if (to >= 0 && to < WALL_CELLS && x >= 0 && x < WALL_COLS) {
            cells[cursor].classList.remove('is-cursor');
            cursor = to;
            cells[cursor].classList.add('is-cursor');
          }
        } else if (ev.key === 'Enter' || ev.key === ' ') hit(cursor);
        else return;
        ev.preventDefault();
        ev.stopPropagation();
      });

      const tools = Object.entries(DIG_TOOLS).map(([id, t]) => el('button', {
        type: 'button', className: 'pk-ug-tool', dataset: { pkUgTool: id }, 'aria-pressed': 'false',
        onClick: () => {
          toolId = id;
          paintTools();
        },
      }, [pic(id, 34), el('span', {}, [
        el('strong', { text: t.nameKo }), el('small', { text: `${id === 'pickaxe' ? '좁게' : '넓게'} · 균열 +${t.crack}` }),
      ])]));
      const paintTools = () => tools.forEach((b) => {
        const on = b.dataset.pkUgTool === toolId;
        b.classList.toggle('is-active', on);
        b.setAttribute('aria-pressed', String(on));
      });
      paintTools();
      paintStatus();
      if (wall.state !== 'digging') showResult();

      pane.replaceChildren(el('div', { className: 'pk-ug-dig' }, [
        el('div', { className: 'pk-ug-top' }, [countText, slots]),
        frame,
        el('div', { className: 'pk-ug-gauge' }, [gaugeText, bar]),
        el('div', { className: 'pk-ug-tools' }, tools),
        devOn() ? el('button', { type: 'button', className: 'pk-btn', dataset: { pkUg: 'dev-new' }, text: 'DEV · 새 벽을 찾는다', onClick: newWall }) : null,
      ].filter(Boolean)));
    }

    /* ---------------------------------------------------------------- 교역상 */

    let pouch = null; // colour whose spheres are laid out
    let picked = [];
    let deal = null; // { index, picks }
    let giving = ''; // treasure laid on the counter

    const sizesOf = (color) => ctx.rs().underground.spheres[color];
    const toggled = (list, i) => (list.includes(i) ? list.filter((v) => v !== i) : [...list, i]);
    const sumOf = (color, picks) => picks.reduce((n, i) => n + sizesOf(color)[i], 0);
    const chips = (color, chosen, onToggle) => el('div', { className: 'pk-ug-chips' }, sizesOf(color).map((size, i) => el('button', {
      type: 'button', className: 'pk-ug-chip', 'aria-pressed': String(chosen.includes(i)), 'aria-label': `${SPHERE_NAMES[color]} 크기 ${size}`,
      dataset: { pkUgSphere: i }, text: size, onClick: () => onToggle(i),
    })));

    function pouchBox() {
      if (!pouch) return null;
      const list = sizesOf(pouch);
      if (!list.length) return el('div', { className: 'pk-ug-box' }, [`${withJosa(SPHERE_NAMES[pouch], '이', '가')} 아직 없어요. 벽을 파면 나와요.`]);
      const done = (res, text) => {
        if (!res.ok) {
          notice(res.reason, true);
          return;
        }
        picked = Number.isInteger(res.index) ? [res.index] : [];
        deal = null;
        save();
        notice(text);
        paintTrade();
      };
      const color = pouch;
      const parts = [chips(color, picked, (i) => {
        picked = toggled(picked, i);
        paintTrade();
      })];
      if (picked.length === 1 && list[picked[0]] > 1) {
        const size = list[picked[0]];
        const text = el('span', { style: { minWidth: '62px', fontWeight: '600' } });
        const range = el('input', { type: 'range', min: '1', max: String(size - 1), value: String(Math.floor(size / 2)), 'aria-label': '나눌 크기' });
        const sync = () => { text.textContent = `${range.value} + ${size - Number(range.value)}`; };
        range.addEventListener('input', sync);
        sync();
        parts.push(el('div', { className: 'pk-ug-split' }, [text, range, el('button', {
          type: 'button', className: 'pk-btn', style: { minHeight: '40px' }, dataset: { pkUg: 'split' }, text: '나눈다',
          onClick: () => done(splitSphere(ctx.rs(), color, picked[0], Number(range.value)), '구슬을 나눴어요.'),
        })]));
      } else {
        const sum = sumOf(color, picked);
        parts.push(el('div', { className: 'pk-ug-act' }, [
          el('span', { className: 'pk-fx-note', text: picked.length > 1 ? `고른 구슬의 합 ${sum}` : '하나를 고르면 나누고, 여러 개를 고르면 합쳐요.' }),
          picked.length > 1 ? el('button', {
            type: 'button', className: 'pk-btn', dataset: { pkUg: 'merge' }, text: '합친다',
            onClick: () => done(mergeSpheres(ctx.rs(), color, picked), `크기 ${sum} 구슬이 됐어요.`),
          }) : null,
        ]));
      }
      return el('div', { className: 'pk-ug-box', dataset: { pkUg: 'pouch' } }, parts);
    }

    function dealBox(offer, index) {
      const name = SPHERE_NAMES[offer.color];
      const sum = sumOf(offer.color, deal.picks);
      const short = offer.need - sum;
      const all = sphereTotal(ctx.rs(), offer.color);
      const line = all < offer.need ? `${withJosa(name, '이', '가')} ${offer.need - all}만큼 모자라요.`
        : short > 0 ? `${short}만큼 더 골라 주세요.`
          : short < 0 ? `고른 합 ${sum} · 남는 ${withJosa(-short, '은', '는')} 돌려받지 못해요.`
            : `고른 합 ${sum} · 딱 맞아요.`;
      return el('div', { className: 'pk-ug-box' }, [
        sizesOf(offer.color).length ? chips(offer.color, deal.picks, (i) => {
          deal.picks = toggled(deal.picks, i);
          paintTrade();
        }) : null,
        el('div', { className: 'pk-ug-act' }, [
          el('span', { dataset: { pkUg: 'deal-line' }, text: line }),
          el('button', {
            type: 'button', className: 'pk-btn pk-btn-primary', disabled: short > 0, dataset: { pkUg: 'trade' }, text: '바꾼다',
            onClick: tapOnce(() => {
              const res = tradeOffer(db, ctx.rs(), index, deal.picks);
              if (!res.ok) {
                notice(res.reason, true);
                return;
              }
              deal = null;
              picked = [];
              save();
              ctx.updateHeader();
              notice([ctx.gotItemLine(res.nameKo), rankUpText(res.rankUp)].filter(Boolean).join(' '));
              paintTrade();
            }),
          }),
        ]),
      ]);
    }

    /** The other way round: a treasure from the bag for one sphere. */
    function sellBox() {
      const goods = sellableTreasures(db, ctx.rs());
      if (!goods.length) return [el('div', { className: 'pk-fx-note', text: '벽에서 캔 보물을 가져오면 구슬로도 바꿔 줘요.' })];
      return [
        el('div', { className: 'pk-fx-note', text: '보물을 구슬로 바꿔 줘요. 값은 날마다 조금씩 달라져요.' }),
        el('div', { className: 'pk-ug-offers' }, goods.map((t) => {
          const open = giving === t.slug;
          return el('div', { className: 'pk-ug-offer', dataset: { pkUgSell: t.slug } }, [
            el('button', {
              type: 'button', className: 'pk-ug-offer-row', 'aria-expanded': String(open),
              onClick: () => {
                giving = open ? '' : t.slug;
                paintTrade();
              },
            }, [
              thingPic(db, t.slug, 34),
              el('strong', {}, [t.nameKo, el('small', { text: `가진 수 ${t.qty}` })]),
              el('span', { className: 'pk-ug-price' }, [spherePic(t.color, 20), `${SPHERE_NAMES[t.color].slice(0, 2)} ${t.size}`]),
            ]),
            open ? el('div', { className: 'pk-ug-box' }, [el('div', { className: 'pk-ug-act' }, [
              el('span', { text: `하나를 주면 크기 ${t.size} ${withJosa(SPHERE_NAMES[t.color], '을', '를')} 받아요.` }),
              el('button', {
                type: 'button', className: 'pk-btn pk-btn-primary', dataset: { pkUg: 'sell' }, text: '건넨다',
                onClick: tapOnce(() => {
                  const res = sellTreasure(db, ctx.rs(), t.slug);
                  if (!res.ok) {
                    notice(res.reason, true);
                    return;
                  }
                  if (t.qty < 2) giving = '';
                  deal = null;
                  picked = [];
                  save();
                  ctx.updateHeader();
                  notice(`${withJosa(t.nameKo, '을', '를')} 건네고 크기 ${t.size} ${withJosa(SPHERE_NAMES[t.color], '을', '를')} 받았어요.`);
                  paintTrade();
                }),
              }),
            ])]) : null,
          ]);
        })),
      ];
    }

    function paintTrade() {
      const { offers, fresh } = visitTrader(db, ctx.rs());
      if (fresh) save();
      if (fresh && deal) {
        // The day turned while the counter was open: the row that was picked holds another thing now.
        deal = null;
        notice('새 물건이 들어왔어요.');
      }
      pane.replaceChildren(
        el('div', { className: 'pk-ug-pouch' }, SPHERE_COLORS.map((color) => el('button', {
          type: 'button', className: `pk-ug-color ${pouch === color ? 'is-active' : ''}`, 'aria-expanded': String(pouch === color),
          'aria-label': `${SPHERE_NAMES[color]} 합 ${sphereTotal(ctx.rs(), color)}`, dataset: { pkUgColor: color },
          onClick: () => {
            pouch = pouch === color ? null : color;
            picked = [];
            paintTrade();
          },
        }, [spherePic(color, 26), SPHERE_NAMES[color].slice(0, 2), el('small', { text: `합 ${sphereTotal(ctx.rs(), color)}` })]))),
        ...[pouchBox()].filter(Boolean),
        el('div', { className: 'pk-fx-note', text: '적힌 크기만큼 구슬을 내면 물건과 바꿔 줘요. 날이 바뀌거나 벽을 하나 끝내면 새 물건이 들어와요.' }),
        el('div', { className: 'pk-ug-offers' }, offers.map((offer, index) => {
          const open = deal?.index === index;
          return el('div', { className: 'pk-ug-offer', dataset: { pkUgOffer: index } }, [
            el('button', {
              type: 'button', className: 'pk-ug-offer-row', disabled: offer.sold, 'aria-expanded': String(open),
              onClick: () => {
                deal = open ? null : { index, picks: suggestPayment(sizesOf(offer.color), offer.need) || [] };
                paintTrade();
              },
            }, [
              offer.kind === 'decor' ? decorPic(offer.id, 34) : thingPic(db, offer.id, 34),
              el('strong', {}, [offerName(db, offer), offer.kind === 'decor' ? el('small', { text: '비밀기지 장식' }) : null]),
              offer.sold ? el('span', { className: 'pk-ug-price', text: '교환 완료' })
                : el('span', { className: 'pk-ug-price' }, [spherePic(offer.color, 20), `${SPHERE_NAMES[offer.color].slice(0, 2)} ${offer.need}`]),
            ]),
            open && !offer.sold ? dealBox(offer, index) : null,
          ]);
        })),
        ...sellBox(),
      );
    }

    /* ---------------------------------------------------------------- 비밀기지 */

    let held = null; // { id } from the storage, or { cell } on the floor

    function paintBase() {
      const rs = ctx.rs();
      const u = rs.underground;
      if (!u.base.opened) {
        pane.replaceChildren(el('div', { className: 'pk-ug-empty' }, [
          pic('boulder', 72),
          el('strong', { text: '나만의 비밀기지를 만들어 보세요' }),
          el('span', { className: 'pk-fx-note', text: '드릴로 벽을 뚫고 바위를 치우면 장식을 놓을 수 있어요.' }),
          el('button', {
            type: 'button', className: 'pk-btn pk-btn-primary', dataset: { pkUg: 'base-open' }, text: '기지를 만든다',
            onClick: () => {
              if (!openBase(ctx.rs())) return;
              save();
              notice('비밀기지가 생겼어요! 테이블과 의자, 트로피도 들여왔어요.');
              paintBase();
            },
          }),
        ]));
        return;
      }
      const { rank, next, points, left } = rankInfo(rs);
      const info = baseInfo(rs);
      const act = (res, text = '') => {
        if (!res.ok) {
          notice(res.reason, true);
          return;
        }
        held = null;
        save();
        if (text) notice(text);
        paintBase();
      };
      const onSpot = (cell) => {
        const now = ctx.rs();
        const v = now.underground.base.grid[cell];
        if (isBoulder(v)) act(clearBoulder(now, cell, { dev: devOn() }), '바위를 치웠어요!');
        else if (held?.id && !v) act(placeDecor(now, held.id, cell));
        else if (Number.isInteger(held?.cell) && held.cell !== cell) act(moveDecor(now, held.cell, cell));
        else {
          held = v && held?.cell !== cell ? { cell } : null;
          paintBase();
        }
      };
      const store = Object.keys(DECOR).filter((id) => u.base.inventory[id]);
      const standing = Number.isInteger(held?.cell) ? DECOR[u.base.grid[held.cell]] : null;
      const boulderText = !info.boulders ? '' : info.canClear || devOn() ? `바위를 누르면 치워요 (지금 ${devOn() ? info.boulders : info.canClear}개)` : '벽을 하나 더 파면 바위를 치울 수 있어요';
      const hint = standing ? `${withJosa(standing.nameKo, '을', '를')} 옮길 자리를 눌러 주세요.`
        : held?.id ? `${withJosa(DECOR[held.id].nameKo, '을', '를')} 놓을 빈자리를 눌러 주세요.`
          : [`장식 ${info.placed} / ${info.slots}`, boulderText].filter(Boolean).join(' · ');
      const span = next ? next.need - rank.need : 1;

      pane.replaceChildren(
        el('div', { className: 'pk-ug-rank', dataset: { pkUg: 'rank' } }, [
          pic(rank.trophy, 40),
          el('div', {}, [
            el('strong', { text: `${rank.nameKo} 깃발` }),
            el('div', { className: 'pk-ug-bar', 'aria-hidden': 'true', style: { flex: 'none' } }, [
              el('i', { style: { transform: `scaleX(${next ? (points - rank.need) / span : 1})` } }),
            ]),
            el('small', { text: next ? `발굴·교환을 ${left}번 더 하면 ${next.nameKo} · 보물이 더 잘 나오고 장식을 ${next.slots}개까지 놓아요`
              : `발굴·교환 ${points}번 · 가장 높은 깃발이에요` }),
          ]),
        ]),
        el('div', { className: 'pk-ug-room' }, Array.from({ length: BASE_CELLS }, (_, cell) => {
          const v = u.base.grid[cell];
          const label = isBoulder(v) ? '바위' : v ? DECOR[v].nameKo : '빈자리';
          return el('button', {
            type: 'button', className: 'pk-ug-spot', 'aria-label': `${Math.floor(cell / BASE_COLS) + 1}줄 ${(cell % BASE_COLS) + 1}칸 ${label}`,
            'aria-pressed': String(held?.cell === cell), dataset: { pkUgSpot: cell }, onClick: () => onSpot(cell),
          }, isBoulder(v) ? pic('boulder') : v ? decorPic(v) : null);
        })),
        el('div', { className: 'pk-ug-hint' }, [
          el('span', { text: hint }),
          standing ? el('button', {
            type: 'button', className: 'pk-btn', dataset: { pkUg: 'take' }, text: '거둔다', onClick: () => act(takeDecor(ctx.rs(), held.cell)),
          }) : null,
        ]),
        store.length ? el('div', { className: 'pk-ug-store' }, store.map((id) => el('button', {
          type: 'button', className: 'pk-ug-item', 'aria-pressed': String(held?.id === id), dataset: { pkUgDecor: id },
          onClick: () => {
            held = held?.id === id ? null : { id };
            paintBase();
          },
        }, [decorPic(id, 36), u.base.inventory[id] > 1 ? `${DECOR[id].nameKo} ×${u.base.inventory[id]}` : DECOR[id].nameKo])))
          : el('div', { className: 'pk-empty', text: '보관 중인 장식이 없어요. 교역상에게서 구할 수 있어요.' }),
      );
    }

    /* ---------------------------------------------------------------- tabs */

    const TABS = [['dig', '벽 파기', paintDig], ['trade', '교역상', paintTrade], ['base', '비밀기지', paintBase]];
    function show(id) {
      flush();
      tab = id;
      held = null;
      deal = null;
      pouch = null;
      picked = [];
      tabBar.replaceChildren(...TABS.map(([key, text]) => el('button', {
        type: 'button', className: `pk-tab ${key === tab ? 'is-active' : ''}`, role: 'tab', 'aria-selected': String(key === tab),
        dataset: { pkUgTab: key }, text, onClick: () => { if (key !== tab) show(key); },
      })));
      TABS.find(([key]) => key === id)[2]();
    }

    const firstWall = !rs0.underground?.activeWall;
    show('dig');
    // The wall is decided now: a reload must find this very one.
    if (firstWall) save();
    ctx.openModal(backdrop);
  }

  return {
    kind: 'underground',
    facilities: ['underground_man', 'underground'],
    quick(rs) {
      return hasExplorerKit(rs) ? [{ id: 'underground', label: '지하통로', sub: '탐험세트' }] : [];
    },
    open(id) {
      if (ctx.isBusy()) return;
      ensureStyle();
      if (id === 'underground_man') {
        openMan();
        return;
      }
      const reason = closedReason(ctx.rs());
      if (reason) ctx.toast(reason);
      else openUnderground();
    },
  };
}
