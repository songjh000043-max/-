/** The Poké Radar on screen: the grass around the player, its four shaking patches, and the chain that is on (engine/radar.mjs). */
import { getStage, isRoadStage, isStageCleared } from '../engine/story.mjs';
import { isNight } from '../engine/clock.mjs';
import { withJosa } from '../engine/josa.mjs';
import {
  RADAR_CHARGE_MS, RADAR_SIZE, dropRadarElsewhere, enterPatch, hasRadar, radarSpot, radarSpots, settleRadar, shakePatches, startRadar,
} from '../engine/radar.mjs';
import { wildBattleOpts } from '../engine/wild.mjs';
import { assetUrl, el, getPlayerGender, menuFastAnim } from './menu_kit.mjs';
import { createPtModal, ptButton, ptSay } from './pt_kit.mjs';
import { renderArrivalChoices } from './pt_windows.mjs';

const STYLE_ID = 'pk-radar-style';
const R = '.game-host[data-game="pokemon"]';
const TILE = 16;
const MID = (RADAR_SIZE - 1) / 2;
const REST_MS = 1100;
/** Platinum's own frames of a soft, a hard and a shining patch: `[picture on the sheet, ms]`. */
const SHAKES = {
  soft: [1, 0, 2, 0, 1, 0, 2, 0, 1, 0, 2].map((f) => [f, 133]),
  hard: [0, 1, 2, 0, 1, 2, 0, 1, 2].map((f) => [3 + f, 100]),
  shiny: [0, 1, 2, 1, 2, 1, 0, 1, 2, 1, 2, 1, 0].map((f, i) => [7 + f, i === 6 ? 200 : 100]),
};
/** The grass of the area, as columns of ui/radar/grass.png. */
const grassLook = (stage, spot) => {
  if (/snow/.test(`${spot.bg} ${spot.enemyGround}`)) return 1;
  if (/forest/.test(spot.bg || '')) return 2;
  return /^bz_|^pg_stark/.test(stage.id) ? 3 : 0;
};

function shakeCss() {
  return Object.entries(SHAKES).map(([name, frames]) => {
    const total = frames.reduce((sum, [, ms]) => sum + ms, 0) + REST_MS;
    let at = 0;
    const steps = frames.map(([f, ms]) => {
      const line = `${((at / total) * 100).toFixed(3)}% { background-position-x: calc(var(--s) * ${-f * TILE}px); }`;
      at += ms;
      return line;
    });
    const still = name === 'shiny' ? 7 : name === 'hard' ? 3 : 0;
    return `@keyframes pk-radar-${name} { ${steps.join(' ')} ${((at / total) * 100).toFixed(3)}%, 100% { background-position-x: calc(var(--s) * ${-still * TILE}px); } }
${R} .pk-radar-patch.is-${name} { background-position-x: calc(var(--s) * ${-still * TILE}px); animation: pk-radar-${name} ${total}ms step-end infinite; }`;
  }).join('\n');
}

const CSS = `
${R} .pk-radar { display: grid; grid-template-columns: minmax(0, 1fr); justify-items: center; gap: 10px; }
${R} .pk-radar-field { --s: 2; position: relative; overflow: hidden; width: calc(var(--s) * ${RADAR_SIZE * TILE}px); height: calc(var(--s) * ${RADAR_SIZE * TILE}px); border: 2px solid #292929; box-sizing: content-box; image-rendering: pixelated; }
${R} .pk-radar-grass { position: absolute; inset: 0; background: url("${assetUrl('ui/radar/grass.png')}") calc(var(--s) * var(--look) * ${-TILE}px) 0 / calc(var(--s) * ${TILE * 4}px) auto; }
${R} .pk-radar-row { position: absolute; left: 0; display: flex; }
${R} .pk-radar-tile, ${R} .pk-radar-patch, ${R} .pk-radar-feet { width: calc(var(--s) * ${TILE}px); height: calc(var(--s) * ${TILE}px); background: url("${assetUrl('ui/radar/grass.png')}") calc(var(--s) * var(--look) * ${-TILE}px) 0 / calc(var(--s) * ${TILE * 4}px) auto; image-rendering: pixelated; }
${R} .pk-radar-field.is-night::after { content: ""; position: absolute; inset: 0; z-index: 4; background: #5868b0; mix-blend-mode: multiply; pointer-events: none; }
${R} .pk-radar-patch { position: absolute; left: calc(var(--s) * var(--x) * ${TILE}px); top: calc(var(--s) * var(--y) * ${TILE}px); z-index: 2; padding: 0; border: 0; border-radius: 0; background-color: transparent; background-image: url("${assetUrl('ui/radar/patches.png')}"); background-size: calc(var(--s) * ${TILE * 11}px) auto; background-position-y: 0; box-shadow: none; cursor: pointer; }
${R} .pk-radar-patch::before { content: ""; position: absolute; inset: -6px; }
${R} .pk-radar-patch:hover, ${R} .pk-radar-patch:focus-visible { outline: 2px solid #f8f8f8; outline-offset: 0; }
${R} .pk-radar-hero { position: absolute; left: calc(var(--s) * (var(--x) * ${TILE}px - 8px)); top: calc(var(--s) * (var(--y) * ${TILE}px - 14px)); z-index: 3; width: calc(var(--s) * 32px); height: calc(var(--s) * 32px); background: url("${assetUrl('ui/radar/walk_male.png')}") calc(var(--s) * var(--f) * -32px) 0 / calc(var(--s) * 512px) auto; pointer-events: none; image-rendering: pixelated; }
${R} .pk-radar-hero.is-female { background-image: url("${assetUrl('ui/radar/walk_female.png')}"); }
${R} .pk-radar-feet { position: absolute; left: calc(var(--s) * 8px); top: calc(var(--s) * 14px); clip-path: inset(62% 0 0 0); }
${R} .pk-radar.is-off .pk-radar-patch { pointer-events: none; }
${R} .pk-radar .pk-ptp-say { width: 100%; box-sizing: border-box; min-height: 68px; font-size: 15px; line-height: 1.45; word-break: keep-all; }
${R} .pk-radar-foot { display: grid; gap: 4px; width: 100%; }
${R} .pk-radar-again { position: relative; overflow: hidden; width: 100%; }
${R} .pk-radar-again i { position: absolute; left: 0; bottom: 0; width: 100%; height: 4px; background: #f8d030; transform: scaleX(0); transform-origin: 0 50%; }
${R} .pk-radar-again.is-charging i { animation: pk-radar-charge ${RADAR_CHARGE_MS}ms linear forwards; }
@keyframes pk-radar-charge { to { transform: scaleX(1); } }
${shakeCss()}
@media (prefers-reduced-motion: reduce) { ${R} .pk-radar-patch { animation-duration: 6s; } }
`;

export function createRadarFeature(ctx) {
  const { db } = ctx;
  let chargedAt = 0;
  let lost = null;
  let timer = null;

  const nameKo = (key) => db.pokedex.species[key]?.nameKo || '포켓몬';

  function placeHere(rs) {
    if (!hasRadar(rs) || rs.currentFlyId) return null;
    const stage = getStage(db, rs.stageId);
    return stage && (isRoadStage(stage) || isStageCleared(db, rs, stage.id)) && radarSpots(db, stage, rs).length ? stage : null;
  }

  function lineKo(r) {
    const shiny = r.patches.some((p) => p.shiny);
    if (!r.count) return '풀숲 네 곳이 흔들렸다! 세게 흔들리는 풀숲에는 보기 드문 포켓몬이 숨어 있기도 하다.';
    return `${withJosa(nameKo(r.key), '을', '를')} ${r.count}마리 이어서 만났다! ${shiny ? '풀숲 하나가 반짝이고 있다!'
      : `${r.hard ? '세게' : '살짝'} 흔들리는 먼 풀숲일수록 다시 만나기 쉽다.`}`;
  }

  function show(stage, spot) {
    const rs = ctx.rs();
    if (!document.getElementById(STYLE_ID)) document.head.append(el('style', { id: STYLE_ID, text: CSS }));
    if (startRadar(rs, stage, spot)) {
      chargedAt = Date.now() + RADAR_CHARGE_MS;
      ctx.persist();
    }
    const look = String(grassLook(stage, spot));
    const say = ptSay('');
    const hero = el('div', { className: `pk-radar-hero ${getPlayerGender(rs) === 'female' ? 'is-female' : ''}`.trim(), 'aria-hidden': 'true' }, [el('div', { className: 'pk-radar-feet' })]);
    const field = el('div', { className: `pk-radar-field ${isNight() ? 'is-night' : ''}`.trim(), role: 'group', 'aria-label': `${spot.nameKo} 풀숲` });
    field.style.setProperty('--look', look);
    const at = (node, x, y) => { node.style.setProperty('--x', x); node.style.setProperty('--y', y); };
    const tiles = Array.from({ length: RADAR_SIZE }, (_, y) => {
      const row = el('div', { className: 'pk-radar-row', 'aria-hidden': 'true' }, Array.from({ length: RADAR_SIZE }, () => el('i', { className: 'pk-radar-tile' })));
      row.style.top = `calc(var(--s) * ${y * TILE}px)`;
      return row;
    });
    const again = ptButton('', { tone: 'main', cls: 'pk-radar-again', dataset: { pkRadar: 'again' }, onClick: search }, [el('span', { text: '' }), el('i', { 'aria-hidden': 'true' })]);
    const box = el('div', { className: 'pk-radar' }, [field, say]);

    function paint() {
      const r = rs.radar;
      box.classList.remove('is-off');
      say.firstChild.textContent = lineKo(r);
      hero.style.setProperty('--f', 4);
      at(hero, MID, MID);
      field.replaceChildren(...tiles, ...r.patches.map((p, ring) => {
        const how = p.shiny ? 'shiny' : p.hard ? 'hard' : 'soft';
        const node = el('button', {
          type: 'button',
          className: `pk-radar-patch is-${how}`,
          'aria-label': `${{ shiny: '반짝이는', hard: '세게 흔들리는', soft: '살짝 흔들리는' }[how]} 풀숲, ${RADAR_SIZE - MID - 1 - ring}칸 거리`,
          dataset: { pkPatch: String(ring), pkShake: how },
          onClick: () => enter(ring),
        });
        at(node, p.x, p.y);
        return node;
      }), hero);
    }

    function charge() {
      clearTimeout(timer);
      const left = Math.max(0, chargedAt - Date.now());
      again.disabled = left > 0;
      again.classList.toggle('is-charging', left > 0);
      again.firstChild.textContent = left > 0 ? '배터리 충전 중' : '다시 찾기';
      if (left > 0) {
        again.lastChild.style.animationDelay = `${left - RADAR_CHARGE_MS}ms`;
        timer = setTimeout(() => { if (again.isConnected) charge(); }, left + 20);
      }
    }

    function search() {
      if (chargedAt > Date.now()) return;
      chargedAt = Date.now() + RADAR_CHARGE_MS;
      shakePatches(rs);
      ctx.persist();
      paint();
      charge();
    }

    async function enter(ring) {
      if (box.classList.contains('is-off') || ctx.isBusy()) return;
      if (!(rs.party || []).some((m) => m && !m.isEgg && m.hp > 0)) {
        ctx.toast('싸울 수 있는 포켓몬이 없어요.');
        return;
      }
      box.classList.add('is-off');
      again.disabled = true;
      await walk(rs.radar.patches[ring]);
      if (!box.isConnected) return; // closed on the way
      clearTimeout(timer);
      const found = enterPatch(db, stage, rs, ring);
      ctx.closeModal();
      if (!found) return;
      ctx.startBattle({ ...wildBattleOpts(found), special: { kind: 'radar', broke: found.broke } });
    }

    /** Tile by tile, along the longer way first. */
    async function walk({ x, y }) {
      if (menuFastAnim()) return;
      const pos = { x: MID, y: MID };
      let foot = 0;
      const axes = Math.abs(x - MID) >= Math.abs(y - MID) ? ['x', 'y'] : ['y', 'x'];
      for (const axis of axes) {
        const goal = axis === 'x' ? x : y;
        while (pos[axis] !== goal) {
          const dir = Math.sign(goal - pos[axis]);
          const face = axis === 'y' ? (dir < 0 ? 0 : 4) : dir < 0 ? 8 : 12;
          foot = (foot + 1) % 4;
          hero.style.setProperty('--f', face + foot);
          pos[axis] += dir;
          at(hero, pos.x, pos.y);
          // eslint-disable-next-line no-await-in-loop
          await new Promise((done) => { setTimeout(done, 95); });
        }
      }
    }

    const { backdrop } = createPtModal({
      name: 'radar',
      title: '포켓트레',
      subtitle: spot.nameKo,
      size: 'pk-modal-sm',
      cls: 'pk-win',
      onClose: ctx.closeModal,
      bodyChildren: [box],
      footChildren: [again],
    });
    paint();
    charge();
    ctx.openModal(backdrop);
  }

  function open() {
    if (ctx.isBusy()) return;
    const rs = ctx.rs();
    dropRadarElsewhere(rs);
    const stage = placeHere(rs);
    if (!stage) {
      ctx.toast('여기에는 포켓트레를 쓸 풀숲이 없어요.');
      return;
    }
    const spot = radarSpot(db, stage, rs);
    if (spot) {
      show(stage, spot);
      return;
    }
    const spots = radarSpots(db, stage, rs);
    ctx.openModal(renderArrivalChoices(spots.map((s) => ({ stageId: s.id, titleKo: s.nameKo, noteKo: s.todayKo })), {
      title: '어디에서 쓸까요?',
      onClose: ctx.closeModal,
      onPick: (id) => {
        ctx.closeModal();
        show(stage, spots.find((s) => s.id === id));
      },
    }));
  }

  return {
    kind: 'radar',
    facilities: ['radar'],
    open,
    quick(rs) {
      const stage = placeHere(rs);
      if (!stage) return [];
      const n = rs.radar?.stageId === stage.id ? rs.radar.count : 0;
      return [{ id: 'radar', label: n > 1 ? `포켓트레 · ${n}마리째` : '포켓트레', sub: '흔들리는 풀숲 찾기' }];
    },
    onView: dropRadarElsewhere,
    afterBattle(outcome, battle) {
      const rs = ctx.rs();
      const { key, count } = rs.radar || {};
      const goesOn = settleRadar(rs, outcome, battle.special.broke);
      lost = !goesOn && count > 1 && outcome !== 'lose' ? `${nameKo(key)} ${count}마리에서 연쇄가 끊어졌어요.` : null;
    },
    resumeView() {
      ctx.renderCurrentView();
      if (ctx.rs().radar) open();
      else if (lost) ctx.toast(lost);
      lost = null;
      return true;
    },
  };
}
