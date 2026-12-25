/** Great Marsh Safari Game: entrance and binoculars, the six-area screen, and the safari battle commands. */
import {
  createSafariBattle, enterSafari, leaveSafari, moveSafariZone, rerollSafariRares, SAFARI_BALLS, SAFARI_FEE,
  SAFARI_SCOPE_FEE, SAFARI_STEPS, SAFARI_ZONES, safariOver, safariPlace, safariRunning, safariSpots, safariUnlimited,
  searchSafari, stepSafariBattle, syncSafariDay, useSafariScope,
} from '../engine/safari.mjs';
import { travelToVisitedStage } from '../engine/story.mjs';
import { withJosa } from '../engine/josa.mjs';
import { createFishing, shoreScene } from './fishing.mjs';
import { assetUrl } from './assets.mjs';
import { el, facilityShell, formatMoney, getSpecies, makeImg } from './menus.mjs';
import { facilityTownKo, getPlayerGender } from './menu_kit.mjs';
import { facAsk, facTell } from './pt_fac.mjs';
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
${root} .pk-sfr-zone.is-active, ${root} .pk-sfr-zone.is-active:hover:not(:disabled) { background: var(--ink); border-color: var(--ink); color: var(--surface); }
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
  const homeKo = () => withJosa(facilityTownKo(db, 'safari') || '마을', '으로', '로');
  const fishing = createFishing(ctx);
  let ended = null; // result of a game that a battle just finished, shown once the town is drawn
  const nameOf = (key) => getSpecies(db, key)?.nameKo || '포켓몬';
  const sprite = (key, kind) => makeImg(getSpecies(db, key)?.sprites?.[kind], nameOf(key));
  const ballsText = (rs) => (safariUnlimited(rs) ? '무제한' : `${rs.safari.balls}개`);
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
      text: on ? '볼·걸음 무제한 켜짐' : '볼·걸음 무제한 꺼짐',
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
    const res = enterSafari(ctx.rs());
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
    if (!rs.currentFlyId && rs.stageId === MARSH_STAGE) travelToVisitedStage(db, ctx.world(), rs, TOWN_STAGE, true);
    return { ...out, reason };
  }

  function showResult(res) {
    const { backdrop } = facTell({
      name: 'safari-end',
      title: '사파리 게임',
      say: `${res.reason === 'balls' ? '사파리볼을 모두 썼어요.' : `${SAFARI_STEPS}걸음을 모두 걸었어요.`} ${homeKo()} 돌아왔어요.${res.ballsLeft ? ` 남은 사파리볼 ${res.ballsLeft}개는 반납했어요.` : ''}`,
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
    const res = moveSafariZone(rs, zone);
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

  /** Casting is free; what bites counts as the one step of a search. */
  function fish() {
    if (ctx.isBusy()) return;
    const rs = ctx.rs();
    fishing.open({
      placeKo: `${safariPlace(db)} ${rs.safari.zone}구역`,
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

  function controlsNode(rs) {
    const s = rs.safari;
    const over = Boolean(safariOver(rs));
    const all = safariSpots(rs);
    const spots = [
      ...all.filter((s) => !s.item).map((s) => [s.id, s.nameKo, () => search(s.id)]),
      ...(all.some((s) => s.item) ? [['fish', '낚시', fish]] : []),
    ];
    const cmd = (id, label, sub, onClick, cls = '', disabled = false) => el('button', {
      type: 'button', className: `pk-btn pk-cmd-btn ${cls}`, disabled, dataset: { pkSafari: id }, onClick,
    }, [el('strong', { text: label }), el('small', { text: sub })]);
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
      cmd('search', '야생 찾기', '한 걸음 나아가요', () => search(), 'pk-cmd-fight pk-btn-wide', over),
      spots.length ? el('div', { className: 'pk-sfr-spots', role: 'group', 'aria-label': '물에서 찾기 (한 걸음)' }, spots.map(([id, label, onClick]) => el('button', {
        type: 'button', className: 'pk-btn', disabled: over, dataset: { pkSafariSpot: id }, onClick,
      }, [label]))) : null,
      el('div', { className: 'pk-ctrl-grid-2' }, [
        cmd('desk', '2층 망원경', '오늘의 희귀종', openDesk),
        cmd('leave', '퇴장', homeKo(), askLeave),
      ]),
      ctx.devOn() ? el('div', { className: 'pk-dev-row pk-sfr-dev' }, [unlimitedButton(() => ctx.renderCurrentView({ instant: true }))]) : null,
    ]);
  }

  return {
    kind: 'safari',
    facilities: ['safari'],
    open: openDesk,
    quick: (rs) => (!rs.currentFlyId && rs.stageId === MARSH_STAGE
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
      ctx.stageUI.showSpeaker({ sprite: `trainers/player_${getPlayerGender(rs) === 'female' ? 'female' : 'male'}_front.png`, nameKo: `${safariPlace(db)} ${rs.safari.zone}구역`, text: zoneText(rs), instant });
      ctx.renderControls('custom', { node: controlsNode(rs) });
      return true;
    },
    step: (battle, action) => stepSafariBattle(db, ctx.rs(), battle, action),
    battleControls(battle, { busy, act }) {
      const rs = ctx.rs();
      const cost = ctx.devOn() ? '' : ' · 1 P';
      const cmd = (type, label, sub, cls = '') => el('button', {
        type: 'button', className: `pk-btn pk-cmd-btn ${cls}`, disabled: busy, dataset: { pkSafariAct: type }, onClick: () => act({ type }),
      }, [el('strong', { text: label }), el('small', { text: sub })]);
      return el('div', { className: 'pk-ctrl-grid-2 pk-cmd-pad pk-sfr-pad' }, [
        cmd('ball', '사파리볼', `남은 볼 ${ballsText(rs)}${cost}`, 'pk-cmd-fight'),
        cmd('mud', '진흙 던지기', '잡기 쉬움 · 도망도 쉬움'),
        cmd('bait', '먹이 주기', '잡기 어려움 · 덜 도망감'),
        cmd('run', '도망가기', '구역으로 돌아가기'),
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
}
