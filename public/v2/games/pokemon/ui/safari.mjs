/**
 * Safari Game: entrance and binoculars, the six-area screen, and the safari battle commands. A zone of areas (`hasSafariAreas`) has
 * its own entrance, layout, blocks and screen (`areaScreens`); the game itself and its battles are the same. Areas that always lie in the
 * same places (`rules.fixed`) have a map with the ways between them and one row of commands (`fixedControls`).
 */
import {
  canLayOut, canPlaceBlocks, clearBlocks, countBlocks, createSafariBattle, enterSafari, enterSafariAreas, fixedAreas, hasSafariAreas,
  leaveSafari, loadSafariAreas, lured, moveSafariZone, ownedBlocks, prepareSafariAreas, pressBlockCell, refreshSafariQuest, rerollSafariRares,
  SAFARI_BALLS, SAFARI_FEE, SAFARI_QUEST, SAFARI_SCOPE_FEE, SAFARI_STEPS, SAFARI_ZONES, safariAreaAt, safariAreas, safariMultiplier, safariOver,
  safariPlace, safariRunning, safariScores, safariSpots, safariTask, safariUnlimited, safariWayTo, searchSafari, setSafariArea, stepSafariBattle, syncSafariDay,
  tickSafariQuest, useSafariScope,
} from '../engine/safari.mjs';
import { configOf, playerArt } from '../engine/region.mjs';
import { travelToVisitedStage } from '../engine/story.mjs';
import { withJosa } from '../engine/josa.mjs';
import { createFishing, fishLabel, shoreScene } from './fishing.mjs';
import { assetUrl, createLockSvg } from './assets.mjs';
import { createNotice, el, facilityShell, formatMoney, getSpecies, makeImg } from './menus.mjs';
import { facilityTownKo, getPlayerGender } from './menu_kit.mjs';
import { facAsk, facModal, facTell, ptTabs } from './pt_fac.mjs';
import { ptButton } from './pt_kit.mjs';

const MARSH_STAGE = 'side_great_marsh';
const TOWN_STAGE = 'ch07_pastoria_gym';
const SCENE = { bg: 'bg/plain_day.png', enemyGround: 'grounds/mud_enemy_day.png', playerGround: 'grounds/mud_player_day.png' };
const ZONES = SAFARI_ZONES.map((_, i) => i + 1);

function ensureStyles() {
  if (document.getElementById('pk-safari-style')) return;
  const root = '.game-host[data-game="pokemon"]';
  const style = document.createElement('style');
  style.id = 'pk-safari-style';
  style.textContent = `
${root} .pk-sfr-stat { display: flex; align-items: center; gap: 6px 14px; min-width: 0; font-size: 13px; color: #e4e8f0; }
${root} .pk-sfr-stat > span { display: inline-flex; align-items: center; gap: 5px; white-space: nowrap; }
${root} .pk-sfr-stat strong { color: #fff; font-variant-numeric: tabular-nums; }
${root} .pk-sfr-ball { width: 16px; height: 16px; background: url("${assetUrl('ui/ball_throws/safari_ball.png')}") 0 0 / 32px auto no-repeat; image-rendering: pixelated; }
${root} .pk-sfr-caught { margin-left: auto; }
${root} .pk-sfr-zones { display: grid; grid-template-columns: repeat(6, minmax(0, 1fr)); gap: 6px; }
${root} .pk-controls-slot .pk-sfr-zone { display: grid; place-content: center; justify-items: center; min-height: 42px; padding: 4px 2px; font-size: 13px; line-height: 1.2; }
${root} .pk-sfr-zone img { width: 32px; height: 24px; object-fit: contain; image-rendering: pixelated; }
${root} .pk-sfr-zone.is-active, ${root} .pk-sfr-zone.is-active:hover:not(:disabled) { background: #fff0c8; border-color: #f05800; color: #283038; }
${root} .pk-sfr-spots { display: grid; grid-template-columns: repeat(auto-fit, minmax(135px, 1fr)); gap: 6px; }
${root} .pk-controls-slot .pk-sfr-spots .pk-btn { min-width: 0; min-height: 42px; padding: 4px 6px; font-size: 13px; }
${root} .pk-controls-slot .pk-sfr-dev .pk-btn-dev { min-height: 40px; }
${root} .pk-controls-slot .pk-sfr-pad .pk-cmd-btn, ${root} .pk-controls-slot .pk-sfr .pk-cmd-btn { min-width: 0; min-height: 44px; }
${root} .pk-controls-slot .pk-sfr-pad .pk-cmd-btn { flex-direction: column; align-items: center; justify-content: center; gap: 1px; }
${root} .pk-sfr-scope { display: grid; gap: 10px; }
${root} .pk-sfr-scope-head { display: flex; align-items: center; gap: 10px; min-width: 0; }
${root} .pk-sfr-scope-head > div { flex: 1 1 auto; min-width: 0; display: grid; gap: 2px; }
${root} .pk-sfr-scope-head strong { font-size: 15px; }
${root} .pk-sfr-scope-head span { font-size: 13px; line-height: 1.45; color: var(--muted); word-break: keep-all; }
${root} .pk-modal .pk-sfr-scope-head .pk-btn { flex: none; min-height: 40px; }
${root} .pk-sfr-rares { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; }
${root} .pk-sfr-rare { display: grid; justify-items: center; align-content: center; gap: 2px; min-height: 116px; padding: 8px 4px; border: 2px solid #acbdc5; background: #fff; text-align: center; }
${root} .pk-sfr-rare small { font-size: 12px; color: var(--muted); }
${root} .pk-sfr-rare strong { font-size: 13px; }
${root} .pk-sfr-rare img { width: 64px; height: 64px; object-fit: contain; image-rendering: pixelated; }
${root} .pk-sfr-rare .pk-sfr-unknown { display: grid; place-items: center; width: 64px; height: 64px; font-size: 24px; color: var(--muted); }
${root} .pk-sfr-rare.is-new { animation: pk-sfr-in 220ms ease-out backwards; }
@keyframes pk-sfr-in { from { opacity: 0; } to { opacity: 1; } }
@media (prefers-reduced-motion: reduce) { ${root} .pk-sfr-rare.is-new { animation: none; } }
${root} .pk-modal .pk-sfr-actions { display: grid; gap: 8px; }
${root} .pk-sfr-list { display: flex; flex-wrap: wrap; gap: 6px; }
${root} .pk-sfr-list > span { display: inline-flex; align-items: center; gap: 4px; padding: 2px 8px 2px 4px; border: 2px solid #314a62; background: #fff; color: #283038; font-size: 13px; font-weight: 700; }
${root} .pk-sfr-list img { width: 32px; height: 28px; object-fit: contain; image-rendering: pixelated; }
`;
  document.head.appendChild(style);
}

export function createSafariFeature(ctx) {
  ensureStyles();
  const { db } = ctx;
  const areas = hasSafariAreas(db);
  /** Where the gate is and where a finished game leaves the player (`config.safari`). Only the marsh has stages of its own here. */
  const { gateStageId = areas ? null : MARSH_STAGE, homeStageId = areas ? null : TOWN_STAGE } = configOf(db).safari || {};
  const atGate = (rs) => Boolean(gateStageId) && !rs.currentFlyId && rs.stageId === gateStageId;
  const homeKo = () => withJosa(facilityTownKo(db, 'safari') || '마을', '으로', '로');
  const fishing = createFishing(ctx);
  let ended = null; // result of a game that a battle just finished, shown once the town is drawn
  const nameOf = (key) => getSpecies(db, key)?.nameKo || '포켓몬';
  const sprite = (key, kind) => makeImg(getSpecies(db, key)?.sprites?.[kind], nameOf(key));
  const ballsText = (rs) => (safariUnlimited(rs) ? '무제한' : `${rs.safari.balls}개`);
  /** The part of the zone the player stands in. */
  const hereKo = (rs) => (areas ? safariAreaAt(db, rs)?.longKo || safariPlace(db) : `${safariPlace(db)} ${rs.safari.zone}구역`);
  const stepsText = (rs) => (safariUnlimited(rs) ? '무제한' : `${rs.safari.steps}`);

  /* ---------------- entrance and binoculars ---------------- */

  function scopeSection(shell, repaint, fresh = []) {
    const rs = ctx.rs();
    syncSafariDay(rs);
    const { scopeZones, dailyRareByZone } = rs.safari;
    const fee = ctx.devOn() ? 0 : SAFARI_SCOPE_FEE;
    const poor = !ctx.devOn() && (rs.money || 0) < fee;
    const all = scopeZones.length === ZONES.length;
    return el('div', { className: 'pk-card-sub pk-sfr-scope' }, [
      el('div', { className: 'pk-sfr-scope-head' }, [
        el('div', {}, [
          el('strong', { text: '2층 망원경' }),
          el('span', { text: all ? '오늘의 희귀종을 모두 찾았어요.' : '오늘의 희귀종을 세 구역씩 볼 수 있어요.' }),
        ]),
        all ? null : el('button', {
          type: 'button',
          className: 'pk-btn',
          disabled: poor,
          dataset: { pkSafari: 'scope' },
          text: poor ? '돈이 모자라요' : fee ? `${formatMoney(fee)}에 본다` : '본다',
          'aria-label': `망원경 보기${fee ? ` ${formatMoney(fee)}` : ''}`,
          onClick: () => {
            const res = useSafariScope(rs);
            if (!res.ok) {
              shell.notice(res.reason, true);
              return;
            }
            ctx.persist();
            ctx.updateHeader();
            shell.syncMoney();
            shell.say(`${res.shown.map((r) => `${r.zone}구역`).join(', ')}에서 오늘의 희귀종이 보여요!`);
            repaint(res.shown.map((r) => r.zone));
          },
        }),
      ]),
      scopeZones.length ? el('div', { className: 'pk-sfr-rares' }, ZONES.map((zone) => {
        const known = scopeZones.includes(zone);
        const key = dailyRareByZone[zone - 1];
        return el('div', {
          className: `pk-sfr-rare ${fresh.includes(zone) && !window.__pkFastAnim ? 'is-new' : ''}`,
          dataset: { pkSafariRare: known ? key : '' },
        }, [
          el('small', { text: `${zone}구역` }),
          known ? sprite(key, 'front') : el('span', { className: 'pk-sfr-unknown', 'aria-hidden': 'true', text: '?' }),
          el('strong', { className: known ? '' : 'pk-muted', text: known ? nameOf(key) : '아직 몰라요' }),
        ]);
      })) : null,
      ctx.devOn() ? el('button', {
        type: 'button',
        className: 'pk-btn',
        dataset: { pkSafari: 'reroll' },
        text: '오늘 희귀종 새로고침',
        onClick: () => {
          rerollSafariRares(rs);
          rs.safari.scopeZones = [...ZONES];
          ctx.persist();
          repaint(ZONES);
        },
      }) : null,
    ]);
  }

  /** Same modal in two places: at the entrance (with the ticket button) and inside the marsh (binoculars only). */
  function openDesk() {
    if (ctx.isBusy()) return;
    const rs = ctx.rs();
    const inside = safariRunning(rs);
    const shell = facilityShell(rs, {
      name: 'safari',
      title: inside ? '2층 망원경' : safariPlace(db),
      subtitle: inside ? safariPlace(db) : '사파리 게임',
      who: ['trainers/pokemoncenterlady.png', `${safariPlace(db)} 안내원`],
      line: inside ? '망원경으로 오늘의 희귀종을 찾아보세요!' : '어서 오세요! 사파리 게임에 도전하시겠어요?',
      onClose: () => {
        ctx.closeModal();
        if (inside && !ctx.isBusy()) ctx.renderCurrentView({ instant: true });
      },
    });
    const paint = (fresh) => {
      const free = ctx.devOn();
      const poor = !free && (rs.money || 0) < SAFARI_FEE;
      shell.content.replaceChildren(...[
        inside ? null : el('p', { className: 'pk-fx-note pk-sfr-rule', text: `사파리볼 ${SAFARI_BALLS}개로 ${SAFARI_STEPS}걸음 동안 포켓몬을 잡아요. 내 포켓몬은 싸우지 않고, 남은 볼은 나올 때 반납해요.` }),
        scopeSection(shell, paint, fresh),
        inside ? null : el('div', { className: 'pk-sfr-actions' }, [
          free ? unlimitedButton(() => paint()) : null,
          ptButton(poor ? `입장료 ${formatMoney(SAFARI_FEE)} · 돈이 모자라요` : free ? '그냥 들어간다' : `${withJosa(formatMoney(SAFARI_FEE), '을', '를')} 내고 들어간다`, {
            tone: 'main',
            cls: 'pk-fx-wide',
            disabled: poor,
            dataset: { pkSafari: 'enter' },
            onClick: enter,
          }),
        ]),
      ].filter(Boolean));
    };
    paint();
    ctx.openModal(shell.backdrop);
  }

  function unlimitedButton(after) {
    const rs = ctx.rs();
    const on = safariUnlimited(rs);
    return el('button', {
      type: 'button',
      className: `pk-btn pk-btn-dev ${on ? 'is-on' : ''}`,
      'aria-pressed': String(on),
      dataset: { pkSafari: 'unlimited' },
      text: `${fixedAreas(db) ? '볼·조사' : areas ? '볼' : '볼·걸음'} 무제한 ${on ? '켜짐' : '꺼짐'}`,
      onClick: () => {
        if (ctx.isBusy()) return;
        rs.safari.unlimited = !on;
        ctx.persist();
        after();
      },
    });
  }

  function enter() {
    if (ctx.isBusy()) return;
    const res = areas ? enterSafariAreas(db, ctx.rs()) : enterSafari(ctx.rs());
    if (!res.ok) {
      ctx.toast(res.reason);
      return;
    }
    ctx.persist();
    ctx.closeModal();
    ctx.renderCurrentView();
  }

  /* ---------------- end of the game ---------------- */

  function caughtList(keys) {
    if (!keys.length) return el('p', { className: 'pk-fx-note', text: '이번에는 잡은 포켓몬이 없어요.' });
    const counts = new Map();
    for (const key of keys) counts.set(key, (counts.get(key) || 0) + 1);
    return el('div', { className: 'pk-sfr-list' }, [...counts].map(([key, n]) => el('span', {}, [
      sprite(key, 'box'), `${nameOf(key)}${n > 1 ? ` ×${n}` : ''}`,
    ])));
  }

  /** State only: closes the game and walks back to Pastoria City (the town itself is already on screen there). */
  function finish(reason) {
    const rs = ctx.rs();
    const out = leaveSafari(rs);
    if (homeStageId && atGate(rs)) travelToVisitedStage(db, ctx.world(), rs, homeStageId, true);
    return { ...out, reason };
  }

  const stepsOverKo = () => (fixedAreas(db) ? `풀숲과 물가를 ${safariAreas(db).rules.steps}번 모두 살폈어요.` : `${SAFARI_STEPS}걸음을 모두 걸었어요.`);

  function showResult(res) {
    const { backdrop } = facTell({
      name: 'safari-end',
      title: '사파리 게임',
      say: `${res.reason === 'balls' ? '사파리볼을 모두 썼어요.' : stepsOverKo()} ${homeKo()} 돌아왔어요.${res.ballsLeft ? ` 남은 사파리볼 ${res.ballsLeft}개는 반납했어요.` : ''}`,
      extra: [caughtList(res.caughtKeys)],
      okData: { pkSafari: 'ok' },
      onClose: ctx.closeModal,
    });
    ctx.openModal(backdrop);
  }

  function askLeave() {
    if (ctx.isBusy()) return;
    const rs = ctx.rs();
    const { backdrop, close } = facAsk({
      name: 'safari-leave',
      title: '사파리 게임',
      say: `사파리 게임을 그만두고 ${homeKo()} 돌아갈까요? 남은 사파리볼은 반납하고, 입장료는 돌려받지 못해요.`,
      extra: [caughtList(rs.safari.caughtKeys)],
      rows: [
        ['그만두다', {
          dataset: { pkSafari: 'leave-yes' },
          onClick: () => {
            if (ctx.isBusy()) return;
            finish('leave');
            ctx.persist();
            ctx.closeModal();
            ctx.renderCurrentView();
          },
        }],
        ['계속한다', { dataset: { pkSafari: 'leave-no' }, onClick: () => close() }],
      ],
      onClose: ctx.closeModal,
    });
    ctx.openModal(backdrop);
  }

  /* ---------------- in the marsh ---------------- */

  function goZone(zone) {
    if (ctx.isBusy()) return;
    const rs = ctx.rs();
    const res = moveSafariZone(rs, zone, db);
    if (!res.ok) {
      if (res.reason) ctx.toast(res.reason);
      return;
    }
    const over = safariOver(rs);
    const result = over ? finish(over) : null;
    ctx.persist();
    ctx.renderCurrentView();
    if (result) showResult(result);
  }

  function search(spot = '') {
    if (ctx.isBusy()) return;
    const rs = ctx.rs();
    const res = searchSafari(db, rs, { spot });
    if (!res.ok) {
      ctx.toast(res.reason);
      return;
    }
    const battle = createSafariBattle(db, rs, res.mon, spot);
    ctx.startBattle({ kind: 'wild', wildMon: res.mon }, { prebuilt: battle });
    ctx.persist(); // the encounter is settled: reloading the page meets the same Pokémon
  }

  /** A cast takes no step; what bites counts as the one step of a search. */
  function fish() {
    if (ctx.isBusy()) return;
    const rs = ctx.rs();
    fishing.open({
      placeKo: hereKo(rs),
      rods: safariSpots(rs).filter((s) => s.item),
      scene: shoreScene('bg/plain_day.png'),
      land: search,
    });
  }

  function zoneText(rs) {
    const { zone, scopeZones, dailyRareByZone, steps, balls } = rs.safari;
    // Said here and not in a notice: that one would lie over the first Pokémon met.
    const given = steps === SAFARI_STEPS && balls === SAFARI_BALLS ? `사파리볼 ${SAFARI_BALLS}개를 받았어요!` : '';
    if (scopeZones.includes(zone)) return `${given} 망원경으로 본 ${withJosa(nameOf(dailyRareByZone[zone - 1]), '이', '가')} 이 구역 어딘가에 있어요!`.trim();
    return `${given || '발이 푹푹 빠지는 늪이에요.'} 어떤 포켓몬이 숨어 있을까요?`;
  }

  const cmd = (id, label, sub, onClick, cls = '', disabled = false) => el('button', {
    type: 'button', className: `pk-btn pk-cmd-btn ${cls}`, disabled, dataset: { pkSafari: id }, onClick,
  }, [el('strong', { text: label }), sub ? el('small', { text: sub }) : null]);

  /** Surfing and fishing, as far as the player can; null = neither. */
  function waterButtons(rs, over, labelKo) {
    const all = safariSpots(rs);
    const rods = all.filter((s) => s.item);
    const spots = [
      ...all.filter((s) => !s.item).map((s) => [s.id, s.nameKo, () => search(s.id)]),
      ...(rods.length ? [['fish', fishLabel(ctx, rods), fish]] : []),
    ];
    return spots.length ? el('div', { className: 'pk-sfr-spots', role: 'group', 'aria-label': labelKo }, spots.map(([id, label, onClick]) => el('button', {
      type: 'button', className: 'pk-btn', disabled: over, dataset: { pkSafariSpot: id }, onClick,
    }, [label]))) : null;
  }

  function controlsNode(rs) {
    const s = rs.safari;
    const over = Boolean(safariOver(rs));
    return el('div', { className: 'pk-ctrl-panel pk-sfr' }, [
      el('div', { className: 'pk-sfr-stat' }, [
        el('span', { dataset: { pkSafariBalls: s.balls } }, [el('i', { className: 'pk-sfr-ball', 'aria-hidden': 'true' }), '사파리볼 ', el('strong', { text: ballsText(rs) })]),
        el('span', { dataset: { pkSafariSteps: s.steps } }, ['남은 걸음 ', el('strong', { text: stepsText(rs) })]),
        s.caughtKeys.length ? el('span', { className: 'pk-sfr-caught' }, ['잡은 포켓몬 ', el('strong', { text: `${s.caughtKeys.length}` })]) : null,
      ]),
      el('div', { className: 'pk-sfr-zones', role: 'group', 'aria-label': '구역 이동 (한 걸음)' }, ZONES.map((zone) => {
        const rare = s.scopeZones.includes(zone) ? s.dailyRareByZone[zone - 1] : '';
        return el('button', {
          type: 'button',
          className: `pk-btn pk-sfr-zone ${zone === s.zone ? 'is-active' : ''}`,
          disabled: over,
          'aria-pressed': String(zone === s.zone),
          'aria-label': `${zone}구역${rare ? ` · 오늘의 희귀종 ${nameOf(rare)}` : ''}`,
          dataset: { pkSafariZone: zone },
          onClick: () => goZone(zone),
        }, [rare ? sprite(rare, 'box') : null, el('span', { text: `${zone}구역` })]);
      })),
      cmd('search', '야생 찾기', '', () => search(), 'pk-cmd-fight pk-btn-wide', over),
      waterButtons(rs, over, '물에서 찾기 (한 걸음)'),
      el('div', { className: 'pk-ctrl-grid-2' }, [
        cmd('desk', '2층 망원경', '오늘의 희귀종', openDesk),
        cmd('leave', '퇴장', homeKo(), askLeave),
      ]),
      ctx.devOn() ? el('div', { className: 'pk-dev-row pk-sfr-dev' }, [unlimitedButton(() => ctx.renderCurrentView({ instant: true }))]) : null,
    ]);
  }

  const marsh = {
    kind: 'safari',
    facilities: ['safari'],
    open: openDesk,
    quick: (rs) => (atGate(rs)
      ? [{ id: 'safari', label: '사파리 게임', sub: `입장료 ${formatMoney(SAFARI_FEE)}` }] : []),
    ownsView: safariRunning,
    locationKo: (rs) => (safariRunning(rs) ? `${safariPlace(db)} ${rs.safari.zone}구역` : ''),
    guideKo: (rs) => {
      if (!safariRunning(rs)) return '';
      return rs.activeBattle ? `사파리볼을 던져 포켓몬을 잡으세요 · 남은 볼 ${ballsText(rs)}` : `풀숲을 다니며 포켓몬을 찾으세요 · 남은 걸음 ${stepsText(rs)}`;
    },
    renderView({ instant = false } = {}) {
      const rs = ctx.rs();
      if (syncSafariDay(rs)) ctx.persist();
      ctx.stageUI.setRoadTrainers([], { visible: false });
      ctx.stageUI.setBackdrop(SCENE);
      ctx.stageUI.showSpeaker({ sprite: playerArt(db, getPlayerGender(rs)), nameKo: `${safariPlace(db)} ${rs.safari.zone}구역`, text: zoneText(rs), instant });
      ctx.renderControls('custom', { node: controlsNode(rs) });
      return true;
    },
    step: (battle, action) => stepSafariBattle(db, ctx.rs(), battle, action),
    battleControls(battle, { busy, act }) {
      const rs = ctx.rs();
      const cost = ctx.devOn() ? '' : ' · 1 P';
      const cmd = (type, label, sub, cls = '') => el('button', {
        type: 'button', className: `pk-btn pk-cmd-btn ${cls}`, disabled: busy, dataset: { pkSafariAct: type }, onClick: () => act({ type }),
      }, [el('strong', { text: label }), sub ? el('small', { text: sub }) : null]);
      return el('div', { className: 'pk-ctrl-grid-2 pk-cmd-pad pk-sfr-pad' }, [
        cmd('ball', '사파리볼', `남은 볼 ${ballsText(rs)}${cost}`, 'pk-cmd-fight'),
        cmd('mud', `${battle.safari?.stoneKo || '진흙'} 던지기`, '잡기 쉬움 · 도망도 쉬움'),
        cmd('bait', '먹이 주기', '잡기 어려움 · 덜 도망감'),
        cmd('run', '도망가기', ''),
      ]);
    },
    afterBattle() {
      const over = safariOver(ctx.rs());
      ended = over ? finish(over) : null;
    },
    resumeView() {
      if (!ended) return false;
      const res = ended;
      ended = null;
      ctx.renderCurrentView();
      showResult(res);
      return true;
    },
    blocksSpeed: (rs) => (safariRunning(rs) ? '사파리 게임 중이에요' : ''),
  };
  return areas ? { ...marsh, ...areaScreens({ ctx, enter, search, fish, goZone, askLeave, cmd, stepsText, atGate, unlimitedButton, ballsText, homeKo, hereKo, nameOf }) } : marsh;
}


/* ------------------------------------------------------------------ */
/* A zone of areas                                                     */
/* ------------------------------------------------------------------ */

const OWNER = ['trainers/ruin_maniac.png', '바오바'];
/** What the owner says at the entrance, by `safari.quest`. */
const OWNER_LINES = Object.freeze([
  '사파리에서 꼬마돌을 1마리 잡아서 나한테 보여주면 합격이야! 꼬마돌은 사파리에 들어가서 바로 풀숲에 있으니까 조금만 찾으면 발견할 수 있을 거야!',
  '뭐 그렇게 서두르지 마. 다음 시험 준비가 되면 바로 포켓기어로 연락할 테니까 조금만 더 기다려 줘!',
  '에리어커스텀을 써서 사파리에리어를 바꿔주면 돼! 모래두지가 있는 장소는... 단도직입적으로 사막!',
  '합격이야! 새로운 놀이를 생각하면 제일 먼저 너한테 연락할게, 포켓기어로!',
  '놓아 둔 블록에 따라 놀랍게도! 나오는 포켓몬이 바뀌거든. 많이 두어서 여러 가지 시험해 보렴!',
]);
/** …and on the phone: a task is done, or the next step is ready. */
const CALLS = Object.freeze({
  [SAFARI_QUEST.firstCall]: '바오바에게서 전화가 왔다! 「오오! 대단해! 꼬마돌을 잡았구나! 우선 제 1시험 합격!」',
  [SAFARI_QUEST.second]: '바오바에게서 전화가 왔다! 「오래 기다리게 했구나! 다음 시험을 생각했단다! 자세한 것은 사파리에서 설명하겠다!」',
  [SAFARI_QUEST.secondCall]: '바오바에게서 전화가 왔다! 「오오! 대단해! 모래두지를 잡았구나! 역시 내가 기대한 대로구나! 합격이야!」',
  [SAFARI_QUEST.done]: '바오바에게서 전화가 왔다! 「오래 기다리게 했구나! 새로운 놀이를 생각했단다! 그 이름도 단도직입적으로 블록배치다!」',
});
const NEED_KO = Object.freeze({ badges: '배지', dex: '도감에서 잡은 종', species: '사파리에서 잡은 종', games: '마친 사파리 게임' });
const NO_DATA_KO = '사파리존 자료를 불러오지 못했어요. 인터넷 연결을 확인하고 다시 눌러 주세요.';

/** The 24 blocks, 8 × 8 dots each; the letters are colours of `DOTS`. */
const DOTS = Object.freeze({ k: '#303848', g: '#58b048', d: '#2f7838', r: '#e04838', w: '#f8f8f8', p: '#c8d0dc', b: '#8a5a30', o: '#c89058', s: '#98a0ac', t: '#667080', a: '#3890d8', c: '#a8e0f8', y: '#f8d048' });
const PICTURES = Object.freeze({
  shrubbery: '..gg.g../.gdgggg./ggggdggg/.gdgggd./..gddg../.bbbbbb./.boooob./..bbbb..',
  'red-flower': '..rr..../.ryyr.../.ryyr.r./..rr.ryr/..d...r./.gd.g.d./..dgg.dg/.gddggd.',
  'white-flower': '..ww..../.wyyw.../.wyyw.w./..ww.wyw/..d...w./.gd.g.d./..dgg.dg/.gddggd.',
  tree: '..gggg../.gdgggg./ggggdggg/gdgggggd/.dggggd./..dbbd../...bb.../..bbbb..',
  stump: '......../......../..oooo../.obbbbo./.boooob./.bbbbbb./.bobbob./bb.bb.bb',
  branches: '......../....b.../.b.b..b./..bb.bb./bbbobbb./..bbobbb/.bobbb.b/bb..bbb.',
  'small-rock': '......../......../......../...ss.../..spss../.sssst../.sstttt./..tttt..',
  'big-rock': '...sss../..spsst./.spsssst/.ssssstt/ssstsstt/ssttsttt/sstttttt/.tttttt.',
  'mossy-rock': '..ggg.../.gdggsg./.ggssgg./ggssssgd/sgsstsst/ssttsttt/sgtttttt/.tttttt.',
  puddle: '......../......../..aaaa../.acaaaa./acccaaaa/aacaaaca/.aaaaaa./...aaa..',
  fountain: '...cc.../.c.aa.c./c.caac.c/...cc.../.ssssss./saccaacs/.saaaas./..ssss..',
  'water-hole': '..tt..../..tttt../..tt.c../..tt.a../..tt.a../.ssssss./.saacas./.ssssss.',
  bench: '......../......../oooooooo/bbbbbbbb/......../oooooooo/bbbbbbbb/.b....b.',
  'short-fence-1': '......../......../.w....w./wwwwwwww/pppppppp/.w....w./.p....p./........',
  'short-fence-2': '...ww.../...ww.../...pp.../...ww.../...ww.../...pp.../...ww.../........',
  'long-fence-1': '......../w..w..w./wwwwwwww/w..w..w./wwwwwwww/pppppppp/w..w..w./p..p..p.',
  'long-fence-2': '..w.w.../..www.../..w.w.../..www.../..w.w.../..www.../..w.w.../..p.p...',
  signboard: 'bbbbbbbb/boooooob/bokkkoob/boooooob/bokkkkob/bbbbbbbb/...bb.../...bb...',
  'own-statue': '..pp..../..ppp.../..ps.../.ppsp.../.pps.p../..ps..../.tttt.../tttttt..',
  'own-flag': 'krrrrr../krwwrrr./krwwrrrr/krrrrrr./krrrr.../k......./k......./kk......',
  'outside-lamp': '..yyy.../.ywwwy../..yyy.../...k..../...k..../...k..../...k..../..kkk...',
  'guidepost-right': '......../.oooooo./.ookkooo/.kkkkkoo/.ookkoo./...bb.../...bb.../...bb...',
  'guidepost-left': '......../.oooooo./oookkoo./ookkkkk./.ookkoo./...bb.../...bb.../...bb...',
  'trash-can': '...kk.../.kkkkkk./..ssst../..spst../..spst../..spst../..ssst../..kkkk..',
});

/** The picture of a block; `size` in pixels is a multiple of eight. */
function blockPicture(id, size) {
  const node = el('i', { className: 'pk-sfa-block', 'aria-hidden': 'true', style: { width: `${size}px`, height: `${size}px` } });
  const dot = size / 8;
  const dots = (PICTURES[id] || '').split('/').flatMap((row, y) => [...row].map((ch, x) => (DOTS[ch] ? `linear-gradient(${DOTS[ch]} 0 0) ${x * dot}px ${y * dot}px / ${dot}px ${dot}px no-repeat` : '')));
  node.style.background = dots.filter(Boolean).join(', ');
  return node;
}

function ensureAreaStyles() {
  if (document.getElementById('pk-safari-area-style')) return;
  const root = '.game-host[data-game="pokemon"]';
  const frame = 'border: 2px solid #314a62; border-radius: 0; background: #fff; box-shadow: inset 0 0 0 2px #acbdc5;';
  const style = document.createElement('style');
  style.id = 'pk-safari-area-style';
  style.textContent = `
${root} .pk-sfa-map { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 6px; }
${root} .pk-controls-slot .pk-sfa-map .pk-btn { min-width: 0; min-height: 42px; padding: 4px 2px; font-size: 13px; }
${root} .pk-sfa-map .pk-btn.is-active, ${root} .pk-sfa-map .pk-btn.is-active:hover:not(:disabled) { background: #fff0c8; border-color: #f05800; color: #283038; }
${root} .pk-sfa-area { ${frame} position: relative; display: grid; justify-items: center; align-content: center; gap: 2px; min-width: 0; min-height: 52px; margin: 0; padding: 4px; color: #283038; font: inherit; font-size: 14px; font-weight: 700; line-height: 1.2; text-align: center; word-break: keep-all; }
${root} button.pk-sfa-area { cursor: pointer; touch-action: manipulation; }
${root} .pk-sfa-area > img { width: 100%; max-width: 88px; height: 20px; object-fit: contain; image-rendering: pixelated; }
${root} .pk-sfa-area.is-picked { box-shadow: inset 0 0 0 3px #e83820; }
${root} .pk-sfa-area em { position: absolute; top: 2px; right: 2px; padding: 0 4px; background: #286c84; color: #fff; font-size: 12px; font-style: normal; }
${root} .pk-fx button.pk-sfa-area:focus-visible { outline: 3px solid #f05800; outline-offset: -3px; }
${root} .pk-sfa-pick { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 6px; }
${root} .pk-sfa-acts { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
${root} .pk-fx .pk-sfa-acts > .pk-pt-btn { min-width: 0; min-height: 44px; }
${root} .pk-sfa-mult { ${frame} display: grid; gap: 2px; padding: 8px 10px; color: #283038; font-size: 13px; line-height: 1.45; word-break: keep-all; font-variant-numeric: tabular-nums; }
${root} .pk-sfa-mult strong { font-size: 14px; }
${root} .pk-sfa-tally { ${frame} display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); padding: 6px 4px; color: #283038; text-align: center; font-variant-numeric: tabular-nums; }
${root} .pk-sfa-tally span { display: grid; gap: 1px; min-width: 0; font-size: 12px; line-height: 1.25; }
${root} .pk-sfa-tally strong { font-size: 15px; }
${root} .pk-sfa-board { align-self: center; display: grid; grid-template-columns: repeat(6, minmax(0, 1fr)); width: min(100%, 312px); border: 2px solid #283038; background: #8cc860; }
${root} .pk-sfa-board.is-rocky { background: #b8a888; }
${root} .pk-sfa-board.is-mud { background: #a89868; }
${root} .pk-sfa-board.is-sand { background: #e0cc90; }
${root} .pk-sfa-cell { display: grid; place-items: center; min-width: 0; height: 44px; margin: 0; padding: 0; border: 0; border-radius: 0; background: none; box-shadow: inset 0 0 0 1px rgb(40 48 56 / 22%); cursor: pointer; touch-action: manipulation; }
${root} .pk-sfa-cell:focus-visible { outline: 3px solid #f05800; outline-offset: -3px; }
${root} .pk-sfa-block { display: block; flex: none; }
${root} .pk-sfa-blocks { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 6px; }
${root} .pk-sfa-kind { ${frame} display: flex; align-items: center; gap: 6px; min-width: 0; min-height: 44px; margin: 0; padding: 4px 6px; color: #283038; font: inherit; font-size: 13px; font-weight: 700; line-height: 1.2; text-align: left; word-break: keep-all; cursor: pointer; touch-action: manipulation; }
${root} .pk-sfa-kind[aria-pressed="true"] { box-shadow: inset 0 0 0 3px #e83820; }
${root} .pk-sfa-kind:focus-visible { outline: 3px solid #f05800; outline-offset: -3px; }
${root} .pk-sfa-tabs .pk-pt-tab { min-width: 0; padding: 0 8px; }
${root} .pk-sfa-map.is-fixed { grid-template-rows: repeat(2, minmax(48px, auto)); }
${root} .pk-controls-slot .pk-sfa-map.is-fixed .pk-btn { min-height: 48px; }
${root} .pk-sfa-count { align-self: center; display: grid; gap: 2px; min-width: 0; color: #e4e8f0; font-size: 12px; line-height: 1.3; }
${root} .pk-sfa-count > span { display: flex; align-items: center; gap: 4px; white-space: nowrap; }
${root} .pk-sfa-count strong { color: #fff; font-variant-numeric: tabular-nums; }
${root} .pk-sfa-count.is-caught { justify-items: end; }
${root} .pk-controls-slot .pk-sfa-place { flex: none; min-width: 0; min-height: 40px; margin: 0 0 0 auto; padding: 2px 10px; font-size: 13px; white-space: nowrap; }
${root} .pk-sfa-cmds { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 6px; }
${root} .pk-controls-slot .pk-sfa-cmds .pk-btn { display: flex; align-items: center; justify-content: center; gap: 3px; min-width: 0; min-height: 44px; padding: 2px; font-size: 14px; white-space: nowrap; }
${root} .pk-sfa-cmds .pk-btn[aria-disabled="true"] { background: #a8b4bc; color: #303c44; }
${root} .pk-sfa-cmds .pk-btn > svg { flex: none; width: 12px; height: 12px; }
/* 320px: the lock beside 파도타기 takes the room of a letter */
@container pk-ctrl (max-width: 340px) {
  ${root} .pk-sfa-cmds { gap: 4px; }
  ${root} .pk-controls-slot .pk-sfa-cmds .pk-btn { font-size: 13px; }
}
@container pk-modal (max-width: 420px) {
  ${root} .pk-sfa-pick { grid-template-columns: repeat(3, minmax(0, 1fr)); }
  ${root} .pk-sfa-blocks { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
`;
  document.head.appendChild(style);
}

/** The members of the feature that differ in a zone of areas. */
function areaScreens({ ctx, enter, search, fish, goZone, askLeave, cmd, stepsText, atGate, unlimitedButton, ballsText, homeKo, hereKo, nameOf }) {
  ensureAreaStyles();
  const { db } = ctx;
  const read = () => loadSafariAreas(db);
  const area = (id) => safariAreas(db).areas.find((a) => a.id === id);
  /** Where the tile of an area lies on the map (`at` = column, row); an area without a place of its own takes the next one. */
  const placeOf = (id) => {
    const { at } = area(id);
    return at ? { gridArea: `${at[1]} / ${at[0]}` } : {};
  };
  let drawnWithout = false; // the screen was drawn before the data was there

  read().then(() => {
    if (drawnWithout && !ctx.isBusy() && safariRunning(ctx.rs())) ctx.renderCurrentView({ instant: true });
  }).catch(() => {});

  /** A tile of the map or of the choice of areas. */
  const tile = (a, props, tag = '') => el(props.onClick ? 'button' : 'div', { ...(props.onClick && { type: 'button' }), ...props, className: `pk-sfa-area ${props.className || ''}`.trim() }, [
    makeImg(`grounds/${a.ground}_enemy_day.png`, '', { pixel: true }),
    el('span', { text: a.nameKo }),
    tag ? el('em', { text: tag }) : null,
  ]);

  function multNode(rs) {
    const { mult, next } = safariMultiplier(db, rs);
    return el('div', { className: 'pk-sfa-mult', dataset: { pkSafariMult: mult } }, [
      el('strong', { text: `블록 배수 ×${mult}` }),
      el('span', { text: next ? `하나만 채우면 ×${next.mult} · ${next.needs.map((n) => `${NEED_KO[n.id]} ${n.have}/${n.need}`).join(' · ')}` : '가장 높은 배수예요.' }),
    ]);
  }

  /** Closes a window opened from the entrance or, during a game, from the area. */
  function back() {
    if (safariRunning(ctx.rs())) {
      ctx.closeModal();
      ctx.renderCurrentView({ instant: true });
    } else openDesk();
  }

  async function openDesk() {
    if (ctx.isBusy()) return;
    if (!safariAreas(db)) {
      const ok = await read().then(() => true, () => false);
      if (!ok) ctx.toast(NO_DATA_KO);
      if (!ok || ctx.isBusy()) return;
    }
    const rs = ctx.rs();
    if (prepareSafariAreas(db, rs) || refreshSafariQuest(rs)) ctx.persist(); // the layout is settled before anyone sees it
    const { quest, layout } = rs.safari;
    const { rules } = safariAreas(db);
    const fixed = fixedAreas(db);
    const shell = facilityShell(rs, {
      name: 'safari', title: safariPlace(db), subtitle: '사파리 게임', who: fixed ? rules.who : OWNER, line: fixed ? rules.lineKo : OWNER_LINES[quest], onClose: ctx.closeModal,
    });
    const paint = () => {
      const free = ctx.devOn();
      const poor = !free && (rs.money || 0) < rules.fee;
      shell.content.replaceChildren(...[
        el('p', { className: 'pk-fx-note pk-sfr-rule', text: `사파리볼 ${rules.balls}개${fixed ? `로, 풀숲과 물가를 ${rules.steps}번 살피는 동안` : '를 다 쓸 때까지'} 포켓몬을 잡아요. 내 포켓몬은 싸우지 않고, 남은 볼은 나올 때 반납해요.` }),
        el('div', { className: `pk-sfa-map ${fixed ? 'is-fixed' : ''}`.trim(), role: 'group', 'aria-label': '지금의 에리어' }, layout.map((id, i) => tile(area(id), { style: placeOf(id), dataset: { pkSafariCell: i, pkSafariZone: id } }, i === rules.startCell ? '입구' : ''))),
        canPlaceBlocks(rs) ? multNode(rs) : null,
        fixed ? null : el('div', { className: 'pk-sfa-acts' }, [
          ptButton(canLayOut(rs) ? '에리어 바꾸기' : '에리어 바꾸기 · 첫 시험에 합격하면', { disabled: !canLayOut(rs), dataset: { pkSafari: 'layout' }, onClick: openLayout }),
          ptButton(canPlaceBlocks(rs) ? '블록 놓기' : '블록 놓기 · 전당 등록 뒤에', { disabled: !canPlaceBlocks(rs), dataset: { pkSafari: 'blocks' }, onClick: () => openBlocks() }),
        ]),
        el('div', { className: 'pk-sfr-actions' }, [
          free ? unlimitedButton(paint) : null,
          ptButton(poor ? `입장료 ${formatMoney(rules.fee)} · 돈이 모자라요` : free ? '그냥 들어간다' : `${withJosa(formatMoney(rules.fee), '을', '를')} 내고 들어간다`, {
            tone: 'main', cls: 'pk-fx-wide', disabled: poor, dataset: { pkSafari: 'enter' }, onClick: enter,
          }),
        ]),
      ].filter(Boolean));
    };
    paint();
    ctx.openModal(shell.backdrop);
  }

  /** 에리어커스텀: first a place, then the area to lie there. */
  function openLayout() {
    const rs = ctx.rs();
    const { rules, areas: all } = safariAreas(db);
    let cell = rules.startCell;
    const modal = facModal({ name: 'safari-layout', title: '에리어커스텀', subtitle: '여섯 자리에 서로 다른 에리어', size: 'pk-modal-md', onClose: back });
    const notice = createNotice(modal.panel);
    const paint = () => {
      const { layout } = rs.safari;
      const at = area(layout[cell]);
      modal.body.replaceChildren(
        el('h3', { className: 'pk-fx-title', text: '바꿀 자리' }),
        el('div', { className: 'pk-sfa-map', role: 'group', 'aria-label': '바꿀 자리' }, layout.map((id, i) => tile(area(id), {
          className: i === cell ? 'is-picked' : '', 'aria-pressed': String(i === cell), dataset: { pkSafariCell: i }, onClick: () => { cell = i; paint(); refocus(`[data-pk-safari-cell="${i}"]`); },
        }, i === rules.startCell ? '입구' : ''))),
        el('h3', { className: 'pk-fx-title', text: `${withJosa(at.longKo, '을', '를')} 어느 것이랑 바꿀까?` }),
        el('div', { className: 'pk-sfa-pick', role: 'group', 'aria-label': '놓을 에리어' }, all.map((a) => tile(a, {
          className: a === at ? 'is-picked' : '', 'aria-pressed': String(a === at), dataset: { pkSafariZone: a.id }, onClick: () => put(a),
        }, layout.includes(a.id) ? '놓임' : ''))),
        el('div', { className: 'pk-fx-acts' }, [ptButton('이대로 한다', { tone: 'main', cls: 'pk-fx-wide', dataset: { pkSafari: 'done' }, onClick: () => modal.close() })]),
      );
    };
    const refocus = (query) => modal.panel.querySelector(query)?.focus({ preventScroll: true });
    function put(a) {
      const res = setSafariArea(db, rs, cell, a.id);
      if (!res.ok) {
        notice(res.reason, true);
        return;
      }
      ctx.persist();
      paint();
      refocus(`[data-pk-safari-zone="${a.id}"]`);
      notice(res.swapped ? '두 에리어의 자리를 서로 바꿨어요.' : `${withJosa(a.longKo, '을', '를')} 놓았어요.`);
    }
    paint();
    ctx.openModal(modal.backdrop);
  }

  /** 블록배치: a block, then a square of the area; a square with a block on it is cleared. */
  function openBlocks() {
    const rs = ctx.rs();
    const { kinds, rules, blocks } = safariAreas(db);
    const owned = ownedBlocks(db, rs);
    let here = (safariAreaAt(db, rs) || area(rs.safari.layout[rules.startCell])).id; // nowhere yet at the entrance
    let chosen = owned[0]?.id;
    let sure = false; // `모두 치우기` asks once
    const modal = facModal({ name: 'safari-blocks', title: '블록배치', subtitle: `에리어마다 ${rules.blockMax}개까지`, size: 'pk-modal-md', onClose: back });
    const notice = createNotice(modal.panel);
    const tabs = ptTabs('에리어', rs.safari.layout.map((id) => [id, area(id).nameKo]), here, (id) => { here = id; sure = false; paint(); }, { data: 'pkSafariZone', cls: 'pk-sfa-tabs' });
    const main = el('div', { className: 'pk-fac-content' });
    const nameOfBlock = (id) => blocks.find((b) => b.id === id)?.nameKo || '';
    modal.body.append(tabs.node, main);
    function press(i) {
      const res = pressBlockCell(db, rs, here, i, chosen);
      if (!res.ok) {
        notice(res.reason, true);
        return;
      }
      sure = false;
      ctx.persist();
      paint();
      main.querySelector(`[data-pk-block-cell="${i}"]`)?.focus({ preventScroll: true });
    }
    function paint() {
      const cells = rs.safari.blocks[here]?.cells || [];
      const n = countBlocks(db, rs, here);
      const points = safariScores(db, rs, here);
      const guests = lured(db, rs, here);
      main.replaceChildren(...[
        el('div', { className: 'pk-sfa-tally' }, kinds.map((k) => el('span', { dataset: { pkBlockKind: k.id } }, [k.nameKo, el('strong', { text: `${n[k.id]}개` }), k.id === 'O' ? '' : `${points[k.id]}점`]))),
        el('div', { className: `pk-sfa-board is-${area(here).ground}`, role: 'group', 'aria-label': `${area(here).longKo}의 땅` }, Array.from({ length: rules.blockMax }, (_, i) => el('button', {
          type: 'button', className: 'pk-sfa-cell', dataset: { pkBlockCell: i }, 'aria-label': `${i + 1}번째 칸, ${cells[i] ? `${nameOfBlock(cells[i])} 치우기` : '비어 있음'}`, onClick: () => press(i),
        }, [cells[i] ? blockPicture(cells[i], 40) : null]))),
        el('p', { className: 'pk-fx-note', role: 'status', dataset: { pkSafariLured: guests.length }, text: guests.length ? `블록에 이끌려 ${guests.length}종이 찾아와요 · ${guests.slice(0, 4).map(nameOf).join(', ')}${guests.length > 4 ? ' …' : ''}` : '블록을 놓으면 새로운 포켓몬이 찾아올지도 몰라요.' }),
        el('div', { className: 'pk-sfa-blocks', role: 'group', 'aria-label': '놓을 블록' }, owned.map((b) => el('button', {
          type: 'button', className: 'pk-sfa-kind', title: b.textKo, 'aria-pressed': String(b.id === chosen), dataset: { pkBlock: b.id }, onClick: () => { chosen = b.id; sure = false; paint(); main.querySelector(`[data-pk-block="${b.id}"]`)?.focus({ preventScroll: true }); },
        }, [blockPicture(b.id, 24), el('span', { text: b.nameKo })]))),
        owned.length < blocks.length ? el('p', { className: 'pk-fx-note', text: `사파리 게임을 마칠 때마다 ${rules.blocksPerPack}종씩 더 받아요 (${owned.length}/${blocks.length})` }) : null,
        multNode(rs),
        el('div', { className: 'pk-sfa-acts' }, [
          ptButton(sure ? '정말 모두 치운다' : '모두 치우기', { tone: sure ? 'warn' : '', disabled: !cells.some(Boolean), dataset: { pkSafari: 'clear' }, onClick: () => {
            if (sure) {
              clearBlocks(rs, here);
              ctx.persist();
            }
            sure = !sure;
            paint();
            main.querySelector('[data-pk-safari="clear"]')?.focus({ preventScroll: true });
          } }),
          ptButton('다 놓았다', { tone: 'main', dataset: { pkSafari: 'done' }, onClick: () => modal.close() }),
        ]),
      ].filter(Boolean));
    }
    paint();
    ctx.openModal(modal.backdrop);
  }

  function sayHere(rs) {
    const { rules } = safariAreas(db);
    const { longKo, id } = safariAreaAt(db, rs);
    const fresh = rs.safari.balls === rules.balls && !rs.safari.caughtKeys.length && (!rules.fixed || rs.safari.steps === rules.steps);
    const given = fresh ? `사파리볼 ${rules.balls}개를 받았어요!` : '';
    const guests = lured(db, rs, id);
    return `${given} ${withJosa(longKo, '이에요', '예요')}. ${guests.length ? '블록에 이끌려 온 포켓몬도 있는 것 같아요!' : '어떤 포켓몬이 숨어 있을까요?'}`.trim();
  }

  function taskKo(rs) {
    const task = safariTask(rs);
    return task ? `바오바의 시험 · ${task.areaId ? `${area(task.areaId)?.longKo}에서 ` : ''}${withJosa(nameOf(task.key), '을', '를')} 잡으세요` : '';
  }

  /** The commands of an area in one row. */
  function commandRow(rs, over) {
    const spots = safariSpots(rs);
    const rods = spots.filter((x) => x.item);
    const go = (id, label, onClick, lockKo = '') => el('button', {
      type: 'button', className: `pk-btn ${id === 'search' ? 'pk-cmd-fight' : ''}`.trim(), disabled: over && id !== 'leave',
      'aria-disabled': lockKo ? 'true' : null, 'aria-label': lockKo ? `${label} · ${lockKo}` : null, title: lockKo || null,
      dataset: id === 'surf' || id === 'fish' ? { pkSafariSpot: id } : { pkSafari: id },
      onClick: lockKo ? () => ctx.toast(lockKo) : onClick,
    }, [lockKo ? createLockSvg() : null, el('span', { text: label })]);
    return el('div', { className: 'pk-sfa-cmds', role: 'group', 'aria-label': '사파리 게임' }, [
      go('search', '풀숲', () => search()),
      go('surf', '파도타기', () => search('surf'), spots.some((x) => x.id === 'surf') ? '' : '파도타기를 배우면 할 수 있어요'),
      go('fish', fishLabel(ctx, rods), fish, rods.length ? '' : '낚싯대가 있으면 할 수 있어요'),
      go('leave', '퇴장', askLeave),
    ]);
  }

  /** The map with the ways from here, what is left in its corners, and one row of commands: four rows of a phone at most. */
  function fixedControls(rs) {
    const s = rs.safari;
    const over = Boolean(safariOver(rs));
    return el('div', { className: 'pk-ctrl-panel pk-sfr' }, [
      el('div', { className: 'pk-sfa-map is-fixed', role: 'group', 'aria-label': '에리어 이동' }, [
        el('div', { className: 'pk-sfa-count', style: { gridArea: '1 / 1' } }, [
          el('span', { dataset: { pkSafariBalls: s.balls } }, [el('i', { className: 'pk-sfr-ball', 'aria-hidden': 'true' }), '볼 ', el('strong', { text: ballsText(rs) })]),
          el('span', { dataset: { pkSafariSteps: s.steps } }, ['조사 ', el('strong', { text: safariUnlimited(rs) ? '무제한' : `${stepsText(rs)}번` })]),
        ]),
        ...s.layout.map((id, i) => {
          const here = i + 1 === s.zone;
          const way = here || safariWayTo(db, rs, i + 1);
          return el('button', {
            type: 'button', className: `pk-btn ${here ? 'is-active' : ''}`.trim(), disabled: over || !way, 'aria-pressed': String(here), style: placeOf(id),
            title: way ? null : '여기에서는 바로 갈 수 없어요', dataset: { pkSafariCell: i, pkSafariZone: id }, onClick: () => goZone(i + 1),
          }, [area(id).nameKo]);
        }),
        s.caughtKeys.length ? el('div', { className: 'pk-sfa-count is-caught', style: { gridArea: '1 / 3' } }, [el('span', {}, ['잡음 ', el('strong', { text: `${s.caughtKeys.length}마리` })])]) : null,
      ]),
      commandRow(rs, over),
      ctx.devOn() ? el('div', { className: 'pk-dev-row pk-sfr-dev' }, [unlimitedButton(() => ctx.renderCurrentView({ instant: true }))]) : null,
    ]);
  }

  function controls(rs) {
    if (fixedAreas(db)) return fixedControls(rs);
    const s = rs.safari;
    const over = Boolean(safariOver(rs));
    const blocks = canPlaceBlocks(rs);
    return el('div', { className: 'pk-ctrl-panel pk-sfr' }, [
      el('div', { className: 'pk-sfr-stat' }, [
        el('span', { dataset: { pkSafariBalls: s.balls } }, [el('i', { className: 'pk-sfr-ball', 'aria-hidden': 'true' }), '사파리볼 ', el('strong', { text: ballsText(rs) })]),
        s.caughtKeys.length ? el('span', { className: blocks ? '' : 'pk-sfr-caught' }, [blocks ? '잡음 ' : '잡은 포켓몬 ', el('strong', { text: `${s.caughtKeys.length}${blocks ? '마리' : ''}` })]) : null,
        blocks ? el('button', { type: 'button', className: 'pk-btn pk-sfa-place', dataset: { pkSafari: 'blocks' }, onClick: () => { if (!ctx.isBusy()) openBlocks(); } }, ['블록 놓기']) : null,
      ]),
      el('div', { className: 'pk-sfa-map', role: 'group', 'aria-label': '에리어 이동' }, s.layout.map((id, i) => el('button', {
        type: 'button', className: `pk-btn ${i + 1 === s.zone ? 'is-active' : ''}`, disabled: over, 'aria-pressed': String(i + 1 === s.zone), dataset: { pkSafariCell: i, pkSafariZone: id }, onClick: () => goZone(i + 1),
      }, [area(id).nameKo]))),
      commandRow(rs, over),
      ctx.devOn() ? el('div', { className: 'pk-dev-row pk-sfr-dev' }, [unlimitedButton(() => ctx.renderCurrentView({ instant: true }))]) : null,
    ]);
  }

  return {
    open: openDesk,
    quick: (rs) => (atGate(rs) ? [{ id: 'safari', label: '사파리 게임', sub: `입장료 ${formatMoney(safariAreas(db)?.rules.fee ?? SAFARI_FEE)}` }] : []),
    locationKo: (rs) => (safariRunning(rs) ? hereKo(rs) : ''),
    guideKo: (rs) => {
      if (!safariRunning(rs)) return '';
      if (rs.activeBattle) return `사파리볼을 던져 포켓몬을 잡으세요 · 남은 볼 ${ballsText(rs)}`;
      return (safariAreas(db) && taskKo(rs)) || `에리어를 다니며 포켓몬을 찾으세요 · 남은 볼 ${ballsText(rs)}${fixedAreas(db) ? ` · 남은 조사 ${stepsText(rs)}` : ''}`;
    },
    renderView({ instant = false } = {}) {
      const rs = ctx.rs();
      const here = safariAreaAt(db, rs);
      drawnWithout = !here;
      ctx.stageUI.setRoadTrainers([], { visible: false });
      ctx.stageUI.setBackdrop({ bg: 'bg/plain_day.png', enemyGround: `grounds/${here?.ground || 'grass'}_enemy_day.png`, playerGround: `grounds/${here?.ground || 'grass'}_player_day.png` });
      ctx.stageUI.showSpeaker({ sprite: playerArt(db, getPlayerGender(rs)), nameKo: hereKo(rs), text: here ? sayHere(rs) : '사파리존을 준비하고 있어요…', instant });
      ctx.renderControls('custom', { node: here ? controls(rs) : el('div', { className: 'pk-ctrl-panel pk-sfr' }, [el('div', { className: 'pk-ctrl-grid-2' }, [
        cmd('retry', '다시 불러오기', '', () => read().then(() => { if (!ctx.isBusy()) ctx.renderCurrentView({ instant: true }); }, () => ctx.toast(NO_DATA_KO))),
        cmd('leave', '퇴장', homeKo(), askLeave),
      ])]) });
      return true;
    },
    tick(rs, turns) {
      if (tickSafariQuest(rs, turns).changed && !ctx.isBusy()) ctx.persist();
    },
    /** The call comes once the battle or the scene is over. */
    onView(rs) {
      if (!Array.isArray(rs.safari?.layout) || ctx.isBusy() || rs.activeBattle) return;
      refreshSafariQuest(rs);
      const { quest, told } = rs.safari;
      if (!CALLS[quest] || told >= quest) return;
      rs.safari.told = quest;
      ctx.announce(CALLS[quest]);
      ctx.persist();
    },
  };
}
