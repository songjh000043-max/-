/** Developer mode: the whole story of the region as a list of scenes, each told on the stage again (engine/story_review.mjs). Nothing of the save moves. */
import { reviewAxes, reviewPicks, reviewState, storyReview } from '../engine/story_review.mjs';
import { el } from './menus.mjs';
import { scrollChildIntoView } from './menu_kit.mjs';
import { facModal } from './pt_fac.mjs';
import { ptButton } from './pt_kit.mjs';

function ensureStyle() {
  if (document.getElementById('pk-review-style')) return;
  const R = '.game-host[data-game="pokemon"]';
  const style = document.createElement('style');
  style.id = 'pk-review-style';
  style.textContent = `
${R} .pk-rv-picks { display: flex; flex-wrap: wrap; gap: 6px 10px; margin-bottom: 8px; }
${R} .pk-rv-picks label { display: grid; flex: 1 1 130px; gap: 2px; min-width: 0; font-size: 12px; font-weight: 700; }
${R} .pk-rv-picks label.is-wide { flex-basis: 100%; }
${R} .pk-rv-picks select { width: 100%; min-width: 0; min-height: 40px; font-size: 16px; }
${R} .pk-rv-places { display: grid; gap: 6px; }
${R} .pk-rv-place { display: grid; gap: 6px; padding: 8px; border: 2px solid #acbdc5; background: #fff; color: #283038; }
${R} .pk-rv-place.is-now { border-color: #d08020; background: #fff6df; }
${R} .pk-rv-head { display: flex; align-items: center; gap: 8px; }
${R} .pk-rv-head strong { flex: 1; min-width: 0; font-size: 14px; line-height: 1.35; word-break: keep-all; }
${R} .pk-rv-place > small { color: #5b6670; font-size: 12px; line-height: 1.35; word-break: keep-all; }
${R} .pk-rv-events { display: flex; flex-wrap: wrap; gap: 6px; }
${R} .pk-rv-events .pk-pt-btn { min-height: 40px; max-width: 100%; padding: 4px 10px; font-size: 13px; text-align: left; white-space: normal; word-break: keep-all; }
${R} .pk-rv-bar { margin: 0; font-size: 13px; line-height: 1.4; word-break: keep-all; }
${R} .pk-rv-bar b { display: block; }
${R} .pk-rv-bar span { color: #ffe08a; }
${R} .pk-rv-keys { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 6px; }
${R} .pk-rv-keys.is-three { grid-template-columns: repeat(3, minmax(0, 1fr)); }
${R} .pk-rv-keys .pk-pt-btn { min-height: 44px; padding-inline: 4px; }
`;
  document.head.appendChild(style);
}

export function createStoryReviewFeature(ctx) {
  ensureStyle();
  const { db } = ctx;
  let picks = null;
  let chapters = [];
  let scenes = []; // every event in order: { chapter, place, event }
  let at = null; // { scene, line } while a scene is on the stage
  let last = ''; // the event looked at last, for the list

  function read() {
    picks ||= reviewPicks(db, ctx.rs());
    chapters = storyReview(db, ctx.rs(), picks);
    scenes = chapters.flatMap((chapter) => chapter.places.flatMap((place) => place.events.map((event) => ({ chapter, place, event }))));
  }

  /** Reads the story by another choice and stays at the same scene, or at the next one that is told there. */
  function pick(path, value) {
    const order = scenes.map(({ event }) => event.id);
    const here = at ? order.indexOf(last) : -1;
    picks = { ...picks, [path]: value };
    read();
    if (!at) return;
    const next = order.slice(here).find((id) => scenes.some(({ event }) => event.id === id));
    const scene = Math.max(0, scenes.findIndex(({ event }) => event.id === next));
    at = { scene, line: Math.min(at.line, scenes[scene].event.lines.length - 1) };
    last = scenes[scene].event.id;
  }

  const pickers = (onChange) => reviewAxes(db).map(({ path, labelKo, options }) => el('label', {}, [
    labelKo,
    el('select', {
      className: 'pk-input', dataset: { pkReviewPick: path },
      onChange: (ev) => { pick(path, ev.target.value); onChange(); },
    }, options.map(({ value, textKo }) => el('option', { value, text: textKo, selected: picks[path] === value }))),
  ]));

  function play(eventId) {
    const scene = scenes.findIndex(({ event }) => event.id === eventId);
    if (scene < 0) return;
    at = { scene, line: 0 };
    last = eventId;
    ctx.closeModal();
    ctx.renderCurrentView({ instant: true });
  }

  function stop() {
    at = null;
    ctx.stageUI.cancelPendingOverlays();
    ctx.renderCurrentView({ instant: true });
  }

  function open() {
    if (!ctx.devOn()) return;
    if (ctx.isBusy() || ctx.rs().activeBattle || (!at && ctx.screenTaken())) {
      ctx.toast('지금 하던 일을 마친 뒤에 볼 수 있어요.');
      return;
    }
    read();
    const rs = ctx.rs();
    const homeOf = () => chapters.find((c) => c.places.some((p) => p.events.some((e) => e.id === last)))
      || chapters.find((c) => c.places.some((p) => p.stageId === rs.stageId)) || chapters[0];
    let shown = homeOf().id;
    const box = el('div');

    function paint() {
      const chapter = chapters.find((c) => c.id === shown) || chapters[0];
      const nowAt = chapter.places.find((p) => p.events.some((e) => e.id === last)) || chapter.places.find((p) => p.stageId === rs.stageId);
      box.replaceChildren(
        el('div', { className: 'pk-rv-picks' }, [
          el('label', { className: 'is-wide' }, ['장', el('select', {
            className: 'pk-input', dataset: { pkReviewPick: 'chapter' }, onChange: (ev) => { shown = ev.target.value; paint(); },
          }, chapters.map((c) => el('option', { value: c.id, text: c.titleKo, selected: c.id === chapter.id })))]),
          ...pickers(paint),
        ]),
        el('div', { className: 'pk-rv-places' }, chapter.places.map((place) => el('section', {
          className: `pk-rv-place ${place === nowAt ? 'is-now' : ''}`, dataset: { pkReviewPlace: place.id },
        }, [
          el('div', { className: 'pk-rv-head' }, [
            el('strong', { text: place.nameKo }),
            place.stageId ? ptButton('직접 하기', { dataset: { pkReviewGo: place.stageId }, onClick: () => { at = null; ctx.devJump(place.stageId); } }) : null,
          ]),
          place.noteKo ? el('small', { text: place.noteKo }) : null,
          el('div', { className: 'pk-rv-events' }, place.events.map((event) => ptButton(`${event.titleKo} ${event.lines.length}`, {
            tone: event.id === last ? 'main' : 'quiet', dataset: { pkReview: event.id }, onClick: () => play(event.id),
          }))),
        ]))),
      );
    }

    paint();
    const { backdrop, body } = facModal({
      name: 'story-review',
      title: '스토리 다시 보기',
      subtitle: `${db.region.nameKo} · 장면 ${scenes.length}개`,
      size: 'pk-modal-md',
      onClose: () => {
        ctx.closeModal();
        ctx.renderCurrentView({ instant: true });
      },
      bodyChildren: [box],
    });
    ctx.openModal(backdrop);
    scrollChildIntoView(body, box.querySelector('.is-now'));
  }

  /** `by` lines on or back, over the end of a scene into the next one. False at either end of the story. */
  function step(by) {
    const line = at.line + by;
    if (scenes[at.scene].event.lines[line]) {
      at.line = line;
      ctx.renderCurrentView();
      return true;
    }
    return leap(by, by < 0);
  }

  function leap(by, toEnd = false) {
    const next = scenes[at.scene + by];
    if (!next) {
      ctx.toast(by > 0 ? '마지막 장면이에요.' : '첫 장면이에요.');
      return false;
    }
    at = { scene: at.scene + by, line: toEnd ? next.event.lines.length - 1 : 0 };
    last = next.event.id;
    ctx.renderCurrentView();
    return true;
  }

  function controls({ chapter, place, event }, line) {
    const btn = (text, id, onClick, props) => ptButton(text, { dataset: { pkReviewKey: id }, onClick, ...props });
    return el('div', { className: 'pk-ctrl-panel pk-rv' }, [
      el('p', { className: 'pk-rv-bar' }, [
        el('b', { text: `${chapter.titleKo.split(' · ')[0]} · ${place.nameKo} · ${event.titleKo}` }),
        line.tagKo ? el('span', { text: line.tagKo }) : null,
      ]),
      el('div', { className: 'pk-rv-keys' }, [
        btn('이전 대사', 'back', () => step(-1)),
        btn('다음 대사', 'next', () => step(1), { tone: 'main' }),
        btn('이전 장면', 'prev-scene', () => leap(-1)),
        btn('다음 장면', 'next-scene', () => leap(1)),
      ]),
      el('div', { className: 'pk-rv-keys' }, [btn('장면 목록', 'list', open), btn('그만 보기', 'stop', stop, { tone: 'warn' })]),
    ]);
  }

  return {
    kind: 'storyReview',
    open,
    ownsView() {
      if (at && !ctx.devOn()) at = null;
      return Boolean(at);
    },
    locationKo: () => scenes[at.scene].place.nameKo,
    guideKo: () => `스토리 다시 보기 · 장면 ${at.scene + 1}/${scenes.length}`,
    renderView({ instant }) {
      const now = scenes[at.scene];
      const line = now.event.lines[at.line];
      const state = reviewState(db, ctx.rs(), picks);
      ctx.stageUI.setRoadTrainers([], { visible: false });
      ctx.stageUI.showSpeaker({
        ...ctx.speakerProps(line, null, state),
        instant,
        progressText: `${at.line + 1} / ${now.event.lines.length}`,
        advanceHint: true,
        sceneKey: `review|${now.event.id}|${at.line}`,
        sceneCut: line.sceneCut ? ctx.speakerProps({ text: line.sceneCut }, null, state).text : '',
      });
      ctx.renderControls('custom', { node: controls(now, line) });
      return true;
    },
    /** Any key or a tap on the line goes on; the left arrow goes back. */
    onAdvance(ev) {
      step(ev?.key === 'ArrowLeft' ? -1 : 1);
      return true;
    },
  };
}
