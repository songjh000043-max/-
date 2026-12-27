/** The Poffin House of Hearthome (cooking a Berry in the pot) and the Poffin Case (feeding); rules in engine/poffin.mjs. */
import {
  bake, beautyStep, berriesOf, canEat, caseRows, CASE_MAX, cookBlock, createPot, dropPoffin, FEEBAS, feed, FLAVORS,
  FULL_TIME, hasCase, isFull, poffinCount, poffinLevel, poffinNameKo, POT_FPS, preference, samePoffin, STEP_FRAMES, STEP_TURNS, stirPot, tooFast, tooSlow,
} from '../engine/poffin.mjs';
import { withJosa } from '../engine/josa.mjs';
import { playerArt } from '../engine/region.mjs';
import { el, facilityPartyPicker, facilityShell, itemImg, monName } from './menus.mjs';
import { deptStoreKo, getPlayerGender, getPlayerName, isAway, isOpen, nextFrame } from './menu_kit.mjs';
import { CASE_FROM_KO, choicePane, ensurePoffinStyle, poffinIcon, tastesKo } from './poffin_kit.mjs';
import { ptButton } from './pt_kit.mjs';

const HOUSE = 'poffin_house';
const CASE = 'poffin_case';
const KEY_TURN = 2 / POT_FPS; // held arrow key: turns a frame; it lets go by itself while the pot is about to spill
const FLASH_MS = 500;
const CLERK = ['trainers/pokefan_female.png', '포핀하우스 점원'];

const EATEN_KO = {
  like: '정말 맛있게 먹었다! 아주 마음에 든 모양이다!',
  dislike: '조금 싫은 얼굴로 먹었다. 좋아하는 맛이 아닌 것 같다.',
  plain: '포핀을 맛있게 먹었다!',
};
const LABEL_KO = { like: '좋아하는 맛', dislike: '싫어하는 맛', plain: '먹일 수 있어요' };
/** What Feebas looks like, by `beautyStep`. */
const PRETTY_KO = ['아직은 수수한 모습이다.', '비늘에 조금씩 윤이 난다!', '지느러미가 반짝반짝 빛난다!', '눈부시게 예쁘다! 한 단계 더 자라면 무슨 일이 생길 것 같다!'];

export function createPoffinFeature(ctx) {
  const { db } = ctx;
  const saved = () => { ctx.persist(); ctx.updateHeader(); };
  const quickly = () => Boolean(globalThis.__pkFastAnim);
  const levelKo = (p) => `Lv.${poffinLevel(p)}`;

  function shellOf(rs, options) {
    ensurePoffinStyle();
    const shell = facilityShell(rs, { money: false, ...options });
    const body = el('div', { className: 'pk-pof' });
    shell.content.append(body);
    ctx.openModal(shell.backdrop);
    return { ...shell, show: (...nodes) => body.replaceChildren(...nodes.filter(Boolean)) };
  }

  /* ------------------------------------------------------------------ the house */

  function openHouse() {
    const rs = ctx.rs();
    let stop = null; // ends the pot on the fire
    const shell = shellOf(rs, { name: HOUSE, title: '포핀하우스', subtitle: '연고시티', who: CLERK, onClose: () => { stop?.(); ctx.closeModal(); } });
    const leave = () => shell.panel.querySelector('.pk-close-btn').click();
    const quit = () => ptButton('그만두다', { tone: 'quiet', dataset: { pkPof: 'leave' }, onClick: leave });

    function choose(slug = '', line = '') {
      const block = cookBlock(db, rs);
      if (block) {
        shell.say({
          case: '포핀을 구우려면 포핀케이스가 있어야 해요. 이 도시의 포켓몬 애호가 클럽에 가 보세요!',
          full: `포핀케이스가 ${CASE_MAX}개로 꽉 찼어요. 포켓몬에게 먹이고 다시 와 주세요!`,
          berry: '구울 나무열매가 없네요. 열매를 가지고 다시 와 주세요!',
        }[block]);
        shell.show(el('div', { className: 'pk-pof-acts' }, [block === 'case' ? null : ptButton('포핀케이스를 연다', { dataset: { pkPof: 'case' }, onClick: () => { leave(); openCase(); } }), quit()].filter(Boolean)));
        return;
      }
      shell.say(line || '어서 오세요! 나무열매 하나로 포핀 하나를 구울 수 있어요. 어떤 열매를 넣을까요?');
      const berries = berriesOf(db, rs);
      const pane = choicePane('나무열매', berries.map((item) => {
        const f = FLAVORS.map((k) => item.numbers.flavors[k]);
        return {
          icon: (size) => itemImg(item, size),
          name: item.nameKo,
          side: '',
          count: rs.bag[item.slug],
          meta: `매끄러움 ${item.numbers.smoothness}`,
          text: tastesKo(f),
          data: { pkPofBerry: item.slug },
          acts: () => [
            ptButton('맡긴다', { dataset: { pkPof: 'clerk' }, onClick: () => serve(item.slug, { time: FULL_TIME }, true) }),
            ptButton('직접 굽는다', { tone: 'main', dataset: { pkPof: 'cook' }, onClick: () => (quickly() ? serve(item.slug, { time: FULL_TIME }) : cook(item)) }),
          ],
        };
      }), { at: Math.max(0, berries.findIndex((i) => i.slug === slug)) });
      shell.show(pane.node, el('p', { className: 'pk-fx-note', text: `포핀케이스 ${poffinCount(rs)} / ${CASE_MAX} · 맡기면 점원이 대신 구워 줘요. 직접 빨리 구우면 레벨이 더 높아요.` }));
      pane.focus({ preventScroll: true });
    }

    function serve(slug, run, byClerk = false) {
      stop?.();
      const res = bake(db, rs, slug, run);
      if (!res.ok) { choose(); return; }
      saved();
      const { poffin } = res;
      const sec = run.time / 2 / POT_FPS;
      shell.say(`${byClerk ? '제가 정성껏 구웠어요! ' : ''}${withJosa(poffinNameKo(poffin), '이', '가')} 완성됐어요! 포핀케이스에 담아 둘게요.`);
      const more = Number(rs.bag[slug]) > 0;
      shell.show(
        el('div', { className: 'pk-pof-done pk-pt-win', role: 'status', dataset: { pkPof: 'done', pkType: poffin.type } }, [
          poffinIcon(poffin, 96),
          el('strong', { text: `${poffinNameKo(poffin)} ${levelKo(poffin)}` }),
          el('small', { text: `${tastesKo(poffin.f)} · 매끄러움 ${poffin.smooth}` }),
          byClerk || !('burned' in run) ? null : el('small', { text: `걸린 시간 ${sec.toFixed(1)}초 · 탄 횟수 ${run.burned} · 넘친 횟수 ${run.spilled}` }),
        ].filter(Boolean)),
        el('div', { className: 'pk-pof-acts' }, [
          ptButton('포핀케이스를 연다', { dataset: { pkPof: 'case' }, onClick: () => { leave(); openCase(poffin); } }),
          ptButton('더 굽는다', { tone: 'main', dataset: { pkPof: 'again' }, onClick: () => choose(slug, more ? '하나 더 구워 볼까요? 열매를 골라 주세요!' : '이번에는 어떤 열매를 넣을까요?') }),
        ]),
      );
      shell.panel.querySelector('[data-pk-pof="again"]').focus({ preventScroll: true });
    }

    /** The pot: the mouse or a finger goes round it, or ← → turn it. */
    function cook(item) {
      const pot = createPot();
      const dough = el('i', { className: 'pk-pot-dough' });
      const scene = el('div', { className: 'pk-pot', tabindex: '0', role: 'application', 'aria-label': '냄비. 왼쪽 방향키는 시계 반대 방향, 오른쪽 방향키는 시계 방향으로 저어요.', dataset: { pkPof: 'pot', pkDir: pot.dir } }, [
        el('i', { className: 'pk-pot-fire' }), dough, el('i', { className: 'pk-pot-ring' }), el('i', { className: 'pk-pot-arrow' }),
      ]);
      const steps = [0, 1, 2].map(() => el('i'));
      let held = null; // the last angle of the hand
      let turn = 0; // turned since the last frame
      let last = 0;
      let left = 0;
      let raf = 0;
      let hush = 0; // a message stays this many frames
      const keys = new Set();

      const angleAt = (ev) => {
        const box = scene.getBoundingClientRect();
        const x = ev.clientX - box.left - box.width / 2;
        const y = ev.clientY - box.top - box.height / 2;
        return Math.hypot(x, y) < box.height / 12 ? null : Math.atan2(y, x) / (2 * Math.PI);
      };
      const release = () => { held = null; scene.classList.remove('is-held'); };
      scene.addEventListener('pointerdown', (ev) => {
        held = { at: angleAt(ev) };
        scene.setPointerCapture?.(ev.pointerId);
        scene.classList.add('is-held');
        scene.focus({ preventScroll: true });
        ev.preventDefault();
      });
      scene.addEventListener('pointermove', (ev) => {
        if (!held) return;
        const at = angleAt(ev);
        if (at != null && held.at != null) turn += ((at - held.at + 1.5) % 1) - 0.5;
        held.at = at;
      });
      for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) scene.addEventListener(type, release);
      const onKey = (ev) => {
        if (ev.key !== 'ArrowLeft' && ev.key !== 'ArrowRight') return;
        ev.preventDefault();
        ev.stopPropagation();
        if (ev.type === 'keydown') keys.add(ev.key);
        else keys.delete(ev.key);
      };
      scene.addEventListener('keydown', onKey);
      scene.addEventListener('keyup', onKey);
      scene.addEventListener('blur', () => keys.clear());

      const flash = (cls) => {
        scene.classList.add(cls);
        setTimeout(() => scene.classList.remove(cls), FLASH_MS);
      };
      const tell = (text, frames = POT_FPS) => { shell.say(text); hush = frames; };
      const wrongWay = () => (pot.dir ? pot.speed > 0 : pot.speed < 0);

      function hear(event) {
        if (event === 'burn') { tell('앗, 바닥이 탔어요! 더 빨리 저어 주세요!'); flash('is-burn'); }
        if (event === 'spill') { tell('앗, 넘쳤어요! 조금 천천히 저어 주세요!'); flash('is-spill'); }
        if (event === 'warn') tell('이러다 타겠어요! 더 빨리 저어 주세요!');
        if (event === 'step') tell(pot.step === 1 ? '반죽이 걸쭉해졌어요! 계속 저어 주세요!' : '거의 다 됐어요! 이제는 힘껏 저어도 안 넘쳐요!', POT_FPS * 1.5);
        if (event || hush-- > 0) return;
        if (wrongWay()) tell('화살표가 가리키는 쪽으로 저어 주세요!', 15);
        else if (tooFast(pot)) tell('너무 빨라요! 넘칠 것 같아요!', 15);
        else if (tooSlow(pot)) tell('화살표를 따라 냄비를 빙글빙글 저어 주세요!', 15);
        else tell('좋아요, 그대로 저어 주세요!', 15);
      }

      function paint() {
        dough.style.transform = `rotate(${(pot.angle / 65536) * 360}deg)`;
        const step = Math.min(2, pot.step);
        dough.style.setProperty('--step', step);
        scene.dataset.pkDir = pot.dir;
        scene.dataset.pkStep = step;
        steps.forEach((node, i) => node.style.setProperty('--p', i < pot.step ? 100 : i > pot.step ? 0 : Math.round(Math.max(pot.frame / STEP_FRAMES, pot.turns / STEP_TURNS) * 100)));
      }

      function loop(now) {
        if (!isOpen(scene)) return;
        if (isAway(scene)) { // the game is away: the pot waits
          nextFrame(scene, (at) => { last = 0; if (stop) loop(at); });
          return;
        }
        raf = requestAnimationFrame(loop);
        const shown = scene.getClientRects().length > 0;
        left += last && shown ? Math.min(100, now - last) : 0;
        last = now;
        for (; left >= 1000 / POT_FPS; left -= 1000 / POT_FPS) {
          const pressed = Number(keys.has('ArrowRight')) - Number(keys.has('ArrowLeft'));
          const byKey = tooFast(pot) && pot.speed * pressed > 0 ? 0 : pressed * KEY_TURN;
          const event = stirPot(pot, Math.max(-0.2, Math.min(0.2, turn + byKey)));
          turn = 0;
          if (event === 'done') {
            serve(item.slug, { time: pot.time, burned: pot.burned, spilled: pot.spilled });
            return;
          }
          hear(event);
        }
        paint();
      }

      stop = () => { cancelAnimationFrame(raf); stop = null; };
      shell.say(`${withJosa(item.nameKo, '을', '를')} 넣었어요! 화살표를 따라 냄비를 빙글빙글 저어 주세요!`);
      hush = POT_FPS * 1.5;
      shell.show(scene, el('div', { className: 'pk-pot-steps', 'aria-hidden': 'true' }, steps),
        el('div', { className: 'pk-pof-acts' }, [ptButton('점원에게 맡긴다', { tone: 'quiet', dataset: { pkPof: 'clerk' }, onClick: () => serve(item.slug, { time: FULL_TIME }, true) })]));
      paint();
      scene.focus({ preventScroll: true });
      raf = requestAnimationFrame(loop);
    }
    choose();
  }

  /* ------------------------------------------------------------------ the case */

  function openCase(start = null) {
    const rs = ctx.rs();
    if (!hasCase(rs)) { ctx.toast(CASE_FROM_KO); return; }
    // The battle writes its own copy of the party back when it ends.
    if (rs.activeBattle && !rs.activeBattle.outcome) { ctx.toast('포핀은 배틀이 끝난 뒤에 먹일 수 있어요.'); return; }
    const shell = shellOf(rs, {
      name: CASE, title: '포핀케이스', who: [playerArt(db, getPlayerGender(rs)), getPlayerName(rs)], onClose: ctx.closeModal,
    });
    const back = (poffin) => ptButton('돌아가기', { tone: 'quiet', dataset: { pkPof: 'back' }, onClick: () => list(poffin) });

    function list(poffin = null, line = '') {
      const rows = caseRows(rs);
      const count = poffinCount(rs);
      if (!count) {
        shell.say(line || '포핀케이스가 비어 있다. 연고시티 포핀하우스에서 구워 보자!');
        shell.show(el('p', { className: 'pk-fx-note', text: `${deptStoreKo(db)} 지하 1층에서도 포핀을 팔아요.` }));
        return;
      }
      shell.say(line || '어떤 포핀을 꺼낼까?');
      const pane = choicePane('포핀', rows.map((row) => ({
        icon: (size) => poffinIcon(row.poffin, size),
        name: poffinNameKo(row.poffin),
        side: levelKo(row.poffin),
        count: row.count,
        title: `${poffinNameKo(row.poffin)} ${levelKo(row.poffin)}`,
        meta: `매끄러움 ${row.poffin.smooth}`,
        text: tastesKo(row.poffin.f),
        data: { pkPofRow: row.poffin.type },
        acts: () => [
          ptButton('버린다', { tone: 'quiet', dataset: { pkPof: 'trash' }, onClick: () => trash(row) }),
          ptButton('먹인다', { tone: 'main', dataset: { pkPof: 'feed' }, onClick: () => party(row.poffin) }),
        ],
      })), { at: poffin ? Math.max(0, rows.findIndex((r) => samePoffin(r.poffin, poffin))) : 0 });
      shell.show(pane.node, el('p', { className: 'pk-fx-note', text: `포핀 ${count} / ${CASE_MAX}` }));
      pane.focus({ preventScroll: true });
    }

    function trash({ poffin, count }) {
      const name = poffinNameKo(poffin);
      shell.say(`${withJosa(name, '을', '를')} 버릴까? 버린 포핀은 되찾을 수 없다.`);
      const drop = (n) => () => {
        for (let i = 0; i < n; i += 1) dropPoffin(rs, poffin);
        saved();
        list(null, `${name} ${withJosa(`${n}개`, '을', '를')} 버렸다.`);
      };
      shell.show(el('div', { className: 'pk-pof-acts' }, [
        back(poffin), ptButton('1개 버린다', { dataset: { pkPof: 'trash-one' }, onClick: drop(1) }),
        count > 1 ? ptButton(`${count}개 모두 버린다`, { tone: 'warn', dataset: { pkPof: 'trash-all' }, onClick: drop(count) }) : null,
      ].filter(Boolean)));
      shell.panel.querySelector('[data-pk-pof="back"]').focus({ preventScroll: true });
    }

    function party(poffin, line = '') {
      const count = caseRows(rs).find((r) => samePoffin(r.poffin, poffin))?.count || 0;
      if (!count) { list(null, line); return; }
      shell.say(line || `${withJosa(poffinNameKo(poffin), '을', '를')} 누구에게 먹일까?`);
      shell.show(
        facilityPartyPicker(db, rs, {
          check: (mon) => { const c = canEat(mon); return c.ok ? { ok: true, label: LABEL_KO[preference(db, mon, poffin)] } : c; },
          onPick: (idx) => {
            const res = feed(db, rs, idx, poffin);
            if (!res.ok) return;
            saved();
            const name = monName(db, res.mon);
            const pretty = String(res.mon.key) === FEEBAS && res.prettier ? ` ${PRETTY_KO[beautyStep(res.mon)]}` : '';
            const after = isFull(res.mon) ? ' 이제 배가 불러서 더는 못 먹겠다고 한다.' : res.closer && !pretty ? ' 조금 더 친해졌다!' : '';
            party(poffin, `${withJosa(name, '은', '는')} ${EATEN_KO[res.preference]}${pretty}${after}`);
            shell.panel.querySelector(`[data-pk-fac-pick="${idx}"]:not(:disabled)`)?.focus({ preventScroll: true });
          },
        }),
        el('div', { className: 'pk-pof-acts' }, [el('span', { className: 'pk-fx-note', text: `${poffinNameKo(poffin)} ${levelKo(poffin)} · 남은 수 ${count}` }), back(poffin)]),
      );
    }
    list(start);
  }

  return {
    kind: 'poffin',
    facilities: [HOUSE, CASE],
    open(id) {
      if (ctx.isBusy()) return;
      if (id === CASE) openCase();
      else openHouse();
    },
  };
}
