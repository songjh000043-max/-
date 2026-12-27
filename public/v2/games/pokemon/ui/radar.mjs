/** The Poké Radar on screen: the grass around the player, its four shaking patches, and the chain that is on (engine/radar.mjs). */
import { getStage, isRoadStage, isStageCleared } from '../engine/story.mjs';
import { isNight } from '../engine/clock.mjs';
import { withJosa } from '../engine/josa.mjs';
import { costTag } from '../engine/points.mjs';
import {
  RADAR_CHARGE_MS, RADAR_SIZE, dropRadarElsewhere, enterPatch, hasRadar, radarSpot, radarSpots, settleRadar, shakePatches, startRadar,
} from '../engine/radar.mjs';
import { wildBattleOpts } from '../engine/wild.mjs';
import { assetUrl, el, getPlayerGender, makeImg, menuFastAnim, backInView, isOpen } from './menu_kit.mjs';
import { createPtModal, ptButton, ptSay } from './pt_kit.mjs';
import { renderArrivalChoices } from './pt_windows.mjs';
import { REST_FIRST_KO } from './wild.mjs';

const STYLE_ID = 'pk-radar-style';
const R = '.game-host[data-game="pokemon"]';
const TILE = 16;
const MID = (RADAR_SIZE - 1) / 2;
const REACH = 32; // how far from its middle a press still means a patch: up to the corners of its 44 pixels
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
@container pk-modal (max-width: 480px) { ${R} .pk-modal:has(.pk-radar) .pk-modal-title-wrap { flex-direction: column; align-items: flex-start; gap: 1px; } }
${R} .pk-radar { --s: 2; display: grid; grid-template-columns: minmax(0, 1fr); justify-items: center; gap: 10px; }
${R} .pk-radar-field { position: relative; overflow: hidden; width: calc(var(--s) * ${RADAR_SIZE * TILE}px); height: calc(var(--s) * ${RADAR_SIZE * TILE}px); border: 2px solid #292929; box-sizing: content-box; image-rendering: pixelated; }
${R} .pk-radar-grass { position: absolute; inset: 0; background: url("${assetUrl('ui/radar/grass.png')}") calc(var(--s) * var(--look) * ${-TILE}px) 0 / calc(var(--s) * ${TILE * 4}px) auto; }
${R} .pk-radar-row { position: absolute; left: 0; display: flex; }
${R} .pk-radar-tile, ${R} .pk-radar-patch, ${R} .pk-radar-feet { width: calc(var(--s) * ${TILE}px); height: calc(var(--s) * ${TILE}px); background: url("${assetUrl('ui/radar/grass.png')}") calc(var(--s) * var(--look) * ${-TILE}px) 0 / calc(var(--s) * ${TILE * 4}px) auto; image-rendering: pixelated; }
${R} .pk-radar-field.is-night::after { content: ""; position: absolute; inset: 0; z-index: 4; background: #5868b0; mix-blend-mode: multiply; pointer-events: none; }
${R} .pk-radar-patch { position: absolute; left: calc(var(--s) * var(--x) * ${TILE}px); top: calc(var(--s) * var(--y) * ${TILE}px); z-index: 2; min-height: 0; padding: 0; border: 0; border-radius: 0; background-color: transparent; background-image: url("${assetUrl('ui/radar/patches.png')}"); background-size: calc(var(--s) * ${TILE * 11}px) auto; background-position-y: 0; box-shadow: none; cursor: pointer; }
${R} .pk-radar-patch::before { content: ""; position: absolute; inset: -6px; }
${R} .pk-radar-patch:hover, ${R} .pk-radar-patch:focus-visible { outline: 2px solid #f8f8f8; outline-offset: 0; }
@media (max-height: 600px) { ${R} .pk-radar-patch::before { inset: -8px; } }
${R} .pk-radar-hero { position: absolute; left: calc(var(--s) * (var(--x) * ${TILE}px - 8px)); top: calc(var(--s) * (var(--y) * ${TILE}px - 14px)); z-index: 3; width: calc(var(--s) * 32px); height: calc(var(--s) * 32px); background: url("${assetUrl('ui/radar/walk_male.png')}") calc(var(--s) * var(--f) * -32px) 0 / calc(var(--s) * 512px) auto; pointer-events: none; image-rendering: pixelated; }
${R} .pk-radar-hero.is-female { background-image: url("${assetUrl('ui/radar/walk_female.png')}"); }
${R} .pk-radar-feet { position: absolute; left: calc(var(--s) * 8px); top: calc(var(--s) * 14px); clip-path: inset(62% 0 0 0); }
${R} .pk-radar.is-off .pk-radar-patch { pointer-events: none; }
${R} .pk-radar .pk-ptp-say { width: 100%; box-sizing: border-box; min-height: 68px; font-size: 15px; line-height: 1.45; word-break: keep-all; }
${R} .pk-radar-chain { display: flex; align-items: center; gap: 6px; box-sizing: border-box; width: calc(var(--s) * ${RADAR_SIZE * TILE}px + 4px); height: 34px; padding: 0 10px; border: 2px solid #292929; background: #414152; color: #fff; font-size: 14px; font-weight: 700; white-space: nowrap; }
${R} .pk-radar-chain img { flex: none; width: 32px; height: 32px; margin: -6px 0 0 -4px; object-fit: contain; image-rendering: pixelated; }
${R} .pk-radar-chain span { flex: 1 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; }
${R} .pk-radar-chain b { flex: none; color: #f8d030; font-size: 16px; }
${R} .pk-radar-chain.is-lost { background: #a03848; }
${R} .pk-radar-chain.is-lost img { filter: grayscale(1); }
${R} .pk-radar-chain.is-lost b { color: #fff; }
${R} .pk-stage > .pk-radar-tag.is-lost { background: #a03848; }
${R} .pk-stage:has(> .pk-radar-tag) > .pk-weather-pill:not(.pk-radar-tag) { top: 38px; }
@media (max-height: 680px) { ${R} .pk-radar { gap: 6px; } }
@media (max-height: 600px) { ${R} .pk-radar { --s: 1.5; } }
${R} .pk-radar-again { position: relative; overflow: hidden; width: 100%; }
${R} .pk-radar-again i { position: absolute; left: 0; bottom: 0; width: 100%; height: 4px; background: #f8d030; transform: scaleX(0); transform-origin: 0 50%; }
${shakeCss()}
@media (prefers-reduced-motion: reduce) { ${R} .pk-radar-patch { animation-duration: 6s; } }
`;

/** The one of `nodes` whose middle is nearest to a press, null when none is within `reach` pixels. */
export function nearestTo(nodes, { clientX, clientY }, reach) {
  let near = null;
  let best = reach;
  for (const node of nodes) {
    const r = node.getBoundingClientRect();
    const far = Math.hypot(r.left + r.width / 2 - clientX, r.top + r.height / 2 - clientY);
    if (far <= best) [near, best] = [node, far];
  }
  return near;
}

/** Fills the bar of a battery that is full in `left` of `total` ms. An animation of its own goes on while the game is off the page, where one of the style would start anew. */
export function fillBar(bar, total, left) {
  const run = bar.animate?.([{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }], { duration: total, fill: 'forwards' }) || null;
  if (run) run.currentTime = total - left;
  return run;
}

export function createRadarFeature(ctx) {
  const { db } = ctx;
  let chargedAt = 0;
  let lost = null; // the chain the last battle ended, for the radar window
  let lostAway = null; // the same after a loss: told at the Pokémon Center
  let timer = null;
  let filling = null; // the animation of the bar

  const nameKo = (key) => db.pokedex.species[key]?.nameKo || '포켓몬';

  /** Where no radar window can show it: another place, or the Pokémon Center after a loss. */
  const tellLost = ({ key, count }) => { if (count > 1) ctx.toast(`${nameKo(key)} 연쇄가 ${count}마리에서 끊어졌어요.`); };

  function placeHere(rs) {
    if (!hasRadar(rs) || rs.currentFlyId) return null;
    const stage = getStage(db, rs.stageId);
    return stage && (isRoadStage(stage) || isStageCleared(db, rs, stage.id)) && radarSpots(db, stage, rs).length ? stage : null;
  }

  const ensureStyle = () => { if (!document.getElementById(STYLE_ID)) document.head.append(el('style', { id: STYLE_ID, text: CSS })); };

  function lineKo(r) {
    if (r.whyKo) return `${r.whyKo} 연쇄가 끊어졌다. 풀숲도 조용해졌다……`;
    if (!r.count) return '풀숲 네 곳이 흔들렸다! 눌러서 들어가 보자. 세게 흔들리는 곳에는 드문 포켓몬도 있다.';
    if (r.patches.some((p) => p.shiny)) return '풀숲 하나가 반짝이고 있다! 저기에는 틀림없이 특별한 포켓몬이 있다!';
    return `같은 포켓몬을 또 만나면 연쇄가 늘어난다! ${r.hard ? '세게' : '살짝'} 흔들리는 먼 풀숲일수록 만나기 쉽다.`;
  }

  /** What the chain is now, or where it ended (`whyKo`). */
  function chainBar(r) {
    const name = nameKo(r.key);
    return el('div', { className: `pk-radar-chain ${r.whyKo ? 'is-lost' : ''}`.trim(), dataset: { pkChain: r.whyKo ? 'lost' : String(r.count) } }, [
      r.count ? makeImg(db.pokedex.species[r.key]?.sprites?.box, '') : null,
      el('span', { text: r.whyKo ? `${name} 연쇄 끊어짐` : r.count ? `${name} 연쇄 중` : '연쇄' }),
      el('b', { text: `${r.count}마리` }),
    ]);
  }

  const isAwake = (rs, stage, spot) => rs.radar?.stageId === stage.id && rs.radar.spot === spot.id && rs.radar.patches?.length > 0;

  /** Turning the radar on costs points; shaking the grass anew while it is on does not. True when it is on. */
  async function pay() {
    const res = await ctx.payFor({ cost: ctx.priceOf('field'), reasonKo: '포켓몬 포켓트레', whatKo: '포켓트레를 쓰려면' });
    if (res && !res.ok) ctx.toast(res.msg);
    if (res?.ok) ctx.updateHeader();
    return res?.ok === true;
  }

  /** Opens the window at `spot`; grass that still shakes there costs nothing. */
  async function turnOn(stage, spot) {
    if (isAwake(ctx.rs(), stage, spot) || await pay()) show(stage, spot);
  }

  /** `ended`: the chain that was just lost, `{ key, count, whyKo }`. The grass is still until the next search. */
  function show(stage, spot, ended = null) {
    const rs = ctx.rs();
    ensureStyle();
    if (!ended && startRadar(rs, stage, spot)) {
      chargedAt = Date.now() + RADAR_CHARGE_MS;
      ctx.persist();
    }
    const look = String(grassLook(stage, spot));
    const say = ptSay('');
    const hero = el('div', { className: `pk-radar-hero ${getPlayerGender(rs) === 'female' ? 'is-female' : ''}`.trim(), 'aria-hidden': 'true' }, [el('div', { className: 'pk-radar-feet' })]);
    const field = el('div', { className: `pk-radar-field ${isNight() ? 'is-night' : ''}`.trim(), role: 'group', 'aria-label': `${spot.nameKo} 풀숲` });
    field.style.setProperty('--look', look);
    // Patches side by side reach over each other: a press goes to the nearest one. Keys (`detail` 0) press the button they are on.
    field.addEventListener('click', (ev) => {
      if (!(ev.detail > 0) || box.classList.contains('is-off')) return;
      const near = nearestTo(field.querySelectorAll('.pk-radar-patch'), ev, REACH);
      if (near?.contains(ev.target)) return;
      ev.preventDefault();
      ev.stopPropagation();
      near?.click();
    }, true);
    const at = (node, x, y) => { node.style.setProperty('--x', x); node.style.setProperty('--y', y); };
    const tiles = Array.from({ length: RADAR_SIZE }, (_, y) => {
      const row = el('div', { className: 'pk-radar-row', 'aria-hidden': 'true' }, Array.from({ length: RADAR_SIZE }, () => el('i', { className: 'pk-radar-tile' })));
      row.style.top = `calc(var(--s) * ${y * TILE}px)`;
      return row;
    });
    const again = ptButton('', { tone: 'main', cls: 'pk-radar-again', dataset: { pkRadar: 'again' }, onClick: search }, [el('span', { text: '' }), el('i', { 'aria-hidden': 'true' })]);
    const chain = el('div');
    const box = el('div', { className: 'pk-radar' }, [chain, field, say]);

    function paint() {
      const r = rs.radar || { ...ended, patches: [] };
      box.classList.remove('is-off');
      chain.replaceChildren(chainBar(r));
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
      filling?.cancel();
      filling = left > 0 ? fillBar(again.lastChild, RADAR_CHARGE_MS, left) : null;
      again.firstChild.textContent = left > 0 ? '배터리 충전 중' : '다시 찾기';
      if (left > 0) timer = setTimeout(() => { if (isOpen(again)) charge(); }, left + 20);
    }

    function search() {
      if (box.classList.contains('is-off')) return; // on the way to a patch
      if (chargedAt > Date.now()) return;
      chargedAt = Date.now() + RADAR_CHARGE_MS;
      if (!startRadar(rs, stage, spot)) shakePatches(rs);
      ctx.persist();
      paint();
      charge();
    }

    async function enter(ring) {
      if (box.classList.contains('is-off') || ctx.isBusy()) return;
      if (!(rs.party || []).some((m) => m && !m.isEgg && m.hp > 0)) {
        ctx.toast(REST_FIRST_KO);
        return;
      }
      box.classList.add('is-off');
      again.disabled = true;
      await walk(rs.radar.patches[ring]);
      if (!(await backInView(box))) return; // closed on the way
      clearTimeout(timer);
      const found = enterPatch(db, stage, rs, ring);
      ctx.closeModal();
      if (!found) return;
      const met = `앗! 야생 ${withJosa(found.mon.nickname, '이', '가')}`;
      ctx.startBattle({ ...wildBattleOpts(found), special: { kind: 'radar', broke: found.broke, chain: found.count } }, {
        introText: found.broke ? `${met} 나타났다! ${nameKo(rs.radar.key)} 연쇄는 ${found.broke}마리에서 끊어졌다……`
          : found.count > 1 ? `${met} 또 나타났다! 연쇄 ${found.count}마리째!` : '',
      });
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
      turnOn(stage, spot);
      return;
    }
    const spots = radarSpots(db, stage, rs);
    ctx.openModal(renderArrivalChoices(spots.map((s) => ({ stageId: s.id, titleKo: s.nameKo, noteKo: s.todayKo })), {
      title: '어디에서 쓸까요?',
      onClose: ctx.closeModal,
      onPick: (id) => {
        ctx.closeModal();
        turnOn(stage, spots.find((s) => s.id === id));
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
      return [{ id: 'radar', label: n ? `포켓트레 · 연쇄 ${n}!` : `포켓트레${rs.radar?.patches?.length ? '' : costTag(ctx.priceOf('field'))}`, sub: '흔들리는 풀숲 찾기' }];
    },
    /** Every redraw: a chain left behind is over, and a radar battle carries the length of its chain. */
    onView(rs) {
      const left = dropRadarElsewhere(rs);
      if (left) {
        tellLost(left);
        ctx.persist();
      }
      if (lostAway && !rs.activeBattle) {
        tellLost(lostAway);
        lostAway = null;
      }
      const layer = ctx.stageUI.stageEl.querySelector(':scope > .pk-radar-tag');
      const { kind, broke, chain } = (!rs.activeBattle?.outcome && rs.activeBattle?.special) || {};
      if (kind !== 'radar' || !(chain > 0)) {
        layer?.remove();
        return;
      }
      ensureStyle();
      const tag = layer || el('div', { className: 'pk-weather-pill pk-radar-tag' });
      tag.classList.toggle('is-lost', broke > 0);
      tag.textContent = broke > 0 ? '연쇄 끊어짐' : `연쇄 ${chain}`;
      if (!layer) ctx.stageUI.stageEl.appendChild(tag);
    },
    afterBattle(outcome, battle) {
      const rs = ctx.rs();
      const r = rs.radar;
      if (settleRadar(rs, outcome, battle.special.broke) || !r?.count) return;
      if (outcome === 'lose') lostAway = r;
      else lost = { ...r, whyKo: battle.special.broke ? '다른 포켓몬이 나와서' : '포켓몬을 놓쳐서' };
    },
    resumeView() {
      const ended = lost;
      lost = null;
      ctx.renderCurrentView();
      const rs = ctx.rs();
      const stage = placeHere(rs);
      const spot = ended && stage?.id === ended.stageId && radarSpots(db, stage, rs).find((s) => s.id === ended.spot);
      if (spot) show(stage, spot, ended);
      else if (rs.radar) open();
      return true;
    },
  };
}
