/** The alarms of the villains' hideout: the plates in the floor and the camera statue, stepped on or switched off (engine/rocket_trap.mjs). */
import { cameraGuards, springTrap, TRAP_KIND, trapsHere } from '../engine/rocket_trap.mjs';
import { getStage, getStageProgressSummary, trainerScene } from '../engine/story.mjs';
import { trainerLabel } from '../engine/battle.mjs';
import { el } from './menus.mjs';
import { ptButton, ptSay } from './pt_kit.mjs';
import { facModal } from './pt_fac.mjs';
import { REST_FIRST_KO } from './wild.mjs';

const CAMERA_OFF = 'camera';
const ID = 'rocket_trap';

function ensureStyle() {
  if (document.getElementById('pk-trap-style')) return;
  const R = '.game-host[data-game="pokemon"]';
  const style = document.createElement('style');
  style.id = 'pk-trap-style';
  style.textContent = `
${R} .pk-stage > .pk-trap-open { position: absolute; z-index: 6; top: 44px; right: 8px; min-height: 40px; padding: 4px 12px; border: 2px solid #292929; border-radius: 0; background: #d6e6ef; box-shadow: inset 2px 2px 0 #fff, inset -2px -2px 0 #94adbd; color: #283038; font: inherit; font-size: 13px; font-weight: 700; cursor: pointer; }
${R} .pk-stage > .pk-trap-open:focus-visible { outline: 3px solid #f0a030; outline-offset: 2px; }
${R} .pk-stage.is-battle > .pk-trap-open { display: none; }
${R} .pk-trap-rows { display: grid; gap: 6px; }
${R} .pk-trap-row { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 8px; padding: 6px 8px; border: 2px solid #acbdc5; background: #fff; color: #283038; font-size: 13px; }
${R} .pk-trap-row > span { flex: 1 1 140px; min-width: 0; display: grid; }
${R} .pk-trap-row small { color: #5b6670; font-size: 12px; line-height: 1.35; word-break: keep-all; }
${R} .pk-trap-row.is-done { opacity: .72; }
`;
  document.head.appendChild(style);
}

export function createRocketTrapFeature(ctx) {
  ensureStyle();
  const { db } = ctx;
  const sprung = (rs) => rs.stageProgress?.traps || [];
  /** The alarms answer while the player walks between the grunts, not in the middle of a talk. */
  const here = (rs) => !rs.currentFlyId && !rs.activeBattle && ['trainer', 'boss', 'wildBoss', 'wild'].includes(getStageProgressSummary(db, rs).phase) && trapsHere(db, rs).length > 0;

  async function disarm(id) {
    const rs = ctx.rs();
    if (ctx.isBusy() || sprung(rs).includes(id)) return;
    rs.stageProgress.traps = [...sprung(rs), id];
    await ctx.persist();
    open();
  }

  async function step(id) {
    if (ctx.isBusy()) return;
    const rs = ctx.rs();
    const res = springTrap(db, rs, id);
    if (!res.ok) {
      ctx.toast(res.reason);
      return;
    }
    await ctx.persist(); // the plate rings once, also when the page is closed now
    ctx.closeModal();
    ctx.startBattle(res.opts, { introText: `경보가 울렸다! 함정 바닥에서 ${res.opts.wildMon.nickname}의 기척이 튀어나왔다!` });
  }

  /** The grunts who answer the camera are the next of the hideout: whoever is beaten now is not met again. */
  const guardNow = (rs) => cameraGuards(db, rs).find((g) => g.trainerIdx === (rs.stageProgress?.trainerIdx || 0)) || null;

  function pass() {
    const rs = ctx.rs();
    const guard = guardNow(rs);
    if (ctx.isBusy() || !guard) return;
    if (!(rs.party || []).some((m) => m && !m.isEgg && m.hp > 0)) {
      ctx.toast(REST_FIRST_KO);
      return;
    }
    const stage = getStage(db, rs.stageId);
    const { trainer, trainerIdx } = guard;
    ctx.closeModal();
    ctx.startBattle({ kind: 'trainer', enemyTrainer: trainer, ...trainerScene(stage, trainer), stageId: stage.id, trainerIdx }, { introText: `감시 카메라에 들켰다! ${trainerLabel(trainer)}에게 발각되었다!` });
  }

  function cameraRow(rs) {
    const guards = cameraGuards(db, rs);
    if (!guards.length) return null;
    const off = sprung(rs).includes(CAMERA_OFF);
    const near = guardNow(rs);
    const note = off ? '비밀스위치를 눌러 껐어요.' : near ? `눈이 빛난다. 지나가면 조무래기 ${guards.length}명이 차례로 달려와요.` : '눈이 빛난다. 조무래기들은 아직 먼 곳에 있어요.';
    return el('div', { className: `pk-trap-row ${off ? 'is-done' : ''}`, dataset: { pkTrap: CAMERA_OFF, pkTrapState: off ? 'off' : 'on' } }, [
      el('span', {}, [el('strong', { text: 'B1F 페르시온 상 · 감시 카메라' }), el('small', { text: note })]),
      off ? null : ptButton('앞을 지나간다', { tone: 'warn', disabled: !near, dataset: { pkTrapStep: CAMERA_OFF }, onClick: pass }),
      off ? null : ptButton('끈다', { dataset: { pkTrapOff: CAMERA_OFF }, onClick: () => disarm(CAMERA_OFF) }),
    ]);
  }

  function open() {
    if (ctx.isBusy()) return;
    const rs = ctx.rs();
    const plates = trapsHere(db, rs);
    if (!plates.length) return;
    const left = plates.filter((t) => !t.done).length;
    const { backdrop } = facModal({
      name: 'rocket-trap',
      title: '아지트의 함정',
      subtitle: getStage(db, rs.stageId).locationKo,
      size: 'pk-modal-sm',
      onClose: () => {
        ctx.closeModal();
        if (!ctx.isBusy()) ctx.renderCurrentView({ instant: true });
      },
      bodyChildren: [
        ptSay(left ? '바닥의 색이 조금 다른 곳이 있다. 밟으면 경보가 울려 포켓몬이 튀어나온다!' : '이제 울리는 바닥이 없다.'),
        el('div', { className: 'pk-trap-rows' }, [
          ...plates.map((t, i) => el('div', { className: `pk-trap-row ${t.done ? 'is-done' : ''}`, dataset: { pkTrap: t.id, pkTrapState: t.done ? 'off' : 'on' } }, [
            el('span', {}, [el('strong', { text: `${t.floorKo} 함정 바닥 ${i + 1}` }), el('small', { text: t.done ? '다시 울리지 않아요.' : '아직 살아 있어요.' })]),
            t.done ? null : ptButton('밟는다', { tone: 'warn', dataset: { pkTrapStep: t.id }, onClick: () => step(t.id) }),
            t.done ? null : ptButton('해제한다', { dataset: { pkTrapOff: t.id }, onClick: () => disarm(t.id) }),
          ])),
          cameraRow(rs),
        ]),
      ],
    });
    ctx.openModal(backdrop);
  }

  return {
    kind: TRAP_KIND,
    facilities: [ID],
    open,
    leave() {
      ctx.stageUI.stageEl.querySelector(':scope > .pk-trap-open')?.remove();
    },
    /** The hideout is told as a story: its panel has no room for facilities, so the button stands on the picture. */
    onView(rs) {
      const { stageEl } = ctx.stageUI;
      const old = stageEl.querySelector(':scope > .pk-trap-open');
      if (!here(rs)) {
        old?.remove();
        return;
      }
      if (old) return;
      stageEl.append(el('button', {
        type: 'button', className: 'pk-trap-open', dataset: { pkFacility: ID }, text: '함정 살피기',
        onClick: (ev) => { ev.stopPropagation(); open(); },
      }));
    },
    /** A trap is no step of the story. */
    afterBattle() {
      const { stageProgress } = ctx.rs();
      if (stageProgress) delete stageProgress.lastBattle;
    },
  };
}
