/**
 * What is done out in the field without a facility: running into a tree (engine/headbutt.mjs) and the sounds of other regions on the
 * radio of the Pokégear (`tuneRadio`). Both follow the data of the place (`encounters.pool[].spot`, `encounters.radio`), so a region
 * without them never shows a button.
 */
import { knowsHeadbutt, NOTHING_KO, shakeTree, treesOf } from '../engine/headbutt.mjs';
import { withJosa } from '../engine/josa.mjs';
import { regionById } from '../engine/region.mjs';
import { hasNationalDex } from '../engine/state.mjs';
import { getStage, getStageProgressSummary, isRoadStage, isStageCleared } from '../engine/story.mjs';
import { radioSounds, tuneRadio, wildBattleOpts } from '../engine/wild.mjs';
import { el, getSpecies } from './menus.mjs';
import { facModal } from './pt_fac.mjs';
import { ptButton, ptMenu, ptSay } from './pt_kit.mjs';
import { REST_FIRST_KO } from './wild.mjs';

const TREES = 'headbutt_trees';
const RADIO = 'gear_radio';
const OFF = 'off';
const STYLE_ID = 'pk-field-tools-style';
const G = '.game-host[data-game="pokemon"]';

/** A round tree of 16 × 16 dots; the letters are colours of `INK`. */
const INK = Object.freeze({ k: '#203828', g: '#58b048', l: '#88d868', d: '#2f7838', b: '#8a5a30', n: '#503018' });
const TREE = Object.freeze([
  '.....kkkkkk.....', '...kkgllggdkk...', '..kgllllgggddk..', '.kglllgggggdddk.', '.kgllgggdggdddk.', 'kgllggggggddgddk', 'kglggdggggggdddk', 'kgggggggdggddddk',
  'kdggdgggggddgddk', '.kdggggdggddddk.', '.kkdddgdddddkkk.', '...kkkddddkkk...', '.....kbbnnk.....', '.....kbbnnk.....', '....kbbbnnnk....', '....kkkkkkkk....',
]);
/** One picture for every tree: drawn once, as an SVG of whole dots. */
const TREE_ART = `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" shape-rendering="crispEdges">${
  TREE.flatMap((row, y) => [...row].map((c, x) => (INK[c] ? `<path fill="${INK[c]}" d="M${x} ${y}h1v1h-1z"/>` : ''))).join('')}</svg>`)}")`;

const CSS = `
${G} .pk-fld-trees { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 6px; }
${G} .pk-fld-tree { display: grid; justify-items: center; align-content: center; gap: 4px; min-width: 0; min-height: 104px; margin: 0; padding: 6px 4px; border: 2px solid #314a62; border-radius: 0; background: #fff; box-shadow: inset 0 0 0 2px #acbdc5; color: #283038; font: inherit; font-size: 14px; font-weight: 700; line-height: 1.25; text-align: center; word-break: keep-all; cursor: pointer; touch-action: manipulation; }
${G} .pk-fld-tree > i { width: 64px; height: 64px; background: ${TREE_ART} 0 0 / 100% 100% no-repeat; image-rendering: pixelated; }
${G} .pk-fld-tree small { color: #506070; font-size: 12px; font-weight: 600; }
${G} .pk-fld-tree.is-dull > i { filter: grayscale(1); opacity: .5; }
${G} .pk-fld-tree:disabled { opacity: 1; background: #e4ecf0; color: #506070; cursor: default; }
${G} .pk-fld-tree:focus-visible { outline: 3px solid #f05800; outline-offset: -3px; }
${G} .pk-fld-tree.is-shaken > i { animation: pk-fld-shake 320ms steps(6); }
@keyframes pk-fld-shake { 20%, 60% { transform: translateX(-4px); } 40%, 80% { transform: translateX(4px); } }
${G} .pk-fx .pk-fld-menu > .pk-ptp-menu { position: static; width: 100%; max-width: none; }
${G} .pk-fx .pk-fld-menu .pk-ptp-cmd.has-parts { min-height: 44px; white-space: normal; }
${G} .pk-fx .pk-fld-menu .pk-ptp-cmd > span { flex: none; }
${G} .pk-fx .pk-fld-menu .pk-ptp-cmd > small { min-width: 0; text-align: right; word-break: keep-all; }
@media (prefers-reduced-motion: reduce) { ${G} .pk-fld-tree.is-shaken > i { animation: none; } }
`;

function ensureStyle() {
  if (document.getElementById(STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = CSS;
  document.head.append(style);
}

/** `○○ 사운드`, after the region the sound comes from. */
export const soundKo = (id) => `${(regionById(id)?.nameKo || id).replace(/지방$/, '')} 사운드`;

/**
 * The trees of a place: a press runs into one. `onShake(n)` → `{ textKo, found }` (`shakeTree`); with something found the caller closes
 * the window and starts the battle. `costKo` = the price of a tree that may still answer. Returns the backdrop.
 */
export function renderTreePicker(trees, { placeKo = '', costKo = '', onShake, onClose }) {
  ensureStyle();
  const modal = facModal({ name: 'headbutt', title: '박치기 나무', subtitle: placeKo, size: 'pk-modal-sm', onClose });
  const say = ptSay('어느 나무를 흔들까?', { dataset: { pkTreeSay: '1' } });
  const list = el('div', { className: 'pk-fld-trees', role: 'group', 'aria-label': '흔들 나무' });
  const paint = (rows, shaken = -1) => list.replaceChildren(...rows.map((tree) => el('button', {
    type: 'button',
    className: `pk-fld-tree ${tree.dull ? 'is-dull' : ''} ${tree.n === shaken ? 'is-shaken' : ''}`.trim(),
    disabled: !tree.open,
    dataset: { pkHeadbutt: tree.n },
    onClick: async () => {
      const res = await onShake(tree.n);
      if (!res || res.found) return;
      say.firstChild.textContent = `${res.textKo || NOTHING_KO}${/[.!?]$/.test(res.textKo) ? '' : '…'}`;
      paint(res.trees || rows, tree.n);
      list.querySelector(`[data-pk-headbutt="${tree.n}"]`)?.focus({ preventScroll: true });
    },
  }, [
    el('i', { 'aria-hidden': 'true' }),
    el('span', { text: tree.kind === 'secret' ? '특별한 나무' : `${tree.n + 1}번째 나무` }),
    tree.lockKo || tree.dull || costKo ? el('small', { text: tree.lockKo || (tree.dull ? '조용해요' : costKo) }) : null,
  ])));
  paint(trees);
  modal.body.append(say, list);
  return modal.backdrop;
}

/** The radio: which sound is on, and off. `sounds` = `[{ id, nameKo, noteKo }]`, `now` = the id that is on or null; `onTune(id | null)` → the sentence to say. */
export function renderRadioTuner(sounds, now, { onTune, onClose }) {
  ensureStyle();
  const modal = facModal({ name: 'radio', title: '라디오', subtitle: '포켓기어', size: 'pk-modal-sm', onClose });
  const say = ptSay(now ? `${withJosa(soundKo(now), '이', '가')} 흐르고 있다.` : '어느 방송을 들을까?', { dataset: { pkRadioSay: '1' } });
  const box = el('div', { className: 'pk-fld-menu' });
  let on = now;
  const paint = () => box.replaceChildren(ptMenu('라디오 방송', [...sounds, { id: OFF, nameKo: '끄기' }].map((s) => {
    const current = s.id === (on || OFF);
    return [s.nameKo, {
      'aria-pressed': String(current),
      dataset: { pkRadio: s.id },
      onClick: () => {
        const next = s.id === OFF ? null : s.id;
        say.firstChild.textContent = onTune(next);
        on = next;
        paint();
        box.querySelector(`[data-pk-radio="${s.id}"]`)?.focus({ preventScroll: true });
      },
    }, { tail: current ? (on ? '듣는 중' : '꺼짐') : s.noteKo || ' ' }];
  })));
  paint();
  modal.body.append(say, box, el('div', { className: 'pk-fx-acts' }, [ptButton('확인', { tone: 'main', cls: 'pk-fx-ok', dataset: { pkRadioOk: '1' }, onClick: () => modal.close() })]));
  return modal.backdrop;
}

export function createFieldToolsFeature(ctx) {
  const { db } = ctx;

  /** The place on screen in the shape of one with wild Pokémon, and the stage its battles belong to (none in a town). */
  function placeHere(rs) {
    const town = ctx.townHere(rs);
    if (town?.encounters) return { place: { ...town, locationKo: town.nameKo }, stageId: null };
    const stage = rs.currentFlyId ? null : getStage(db, rs.stageId);
    if (!stage?.encounters || !(isRoadStage(stage) || isStageCleared(db, rs, stage.id))) return null;
    // Whoever waits on this road can wait a little longer; only a rival at its very beginning cannot.
    const { phase } = getStageProgressSummary(db, rs);
    return ['wild', 'trainer', 'wildBoss', 'complete'].includes(phase) || (phase === 'boss' && !stage.rivalFirst) ? { place: stage, stageId: stage.id } : null;
  }

  const soundsHere = (rs, place) => (hasNationalDex(rs, ctx.devOn()) ? Object.keys(place?.encounters?.radio || {}) : []);

  function openTrees() {
    const rs = ctx.rs();
    const at = placeHere(rs);
    const trees = at && knowsHeadbutt(rs) ? treesOf(rs, at.place) : [];
    if (!trees.length) return;
    ctx.openModal(renderTreePicker(trees, {
      placeKo: at.place.locationKo || at.place.nameKo,
      costKo: ctx.priceOf('field') ? `${ctx.priceOf('field')} P` : '',
      onClose: () => { ctx.closeModal(); ctx.renderCurrentView({ instant: true }); },
      onShake: async (n) => {
        const now = ctx.rs();
        if (ctx.isBusy()) return { textKo: '지금은 할 수 없어요.' };
        if (ctx.devOn() && now.devNoWild) return { textKo: '야생 포켓몬 차단을 켜 두어서 나타나지 않아요.' };
        if (!(now.party || []).some((m) => m && !m.isEgg && m.hp > 0)) return { textKo: REST_FIRST_KO };
        // A tree known to stay still is shaken for nothing, and for free.
        const dull = treesOf(now, at.place).some((t) => t.n === n && t.dull);
        const res = await ctx.payFor({ cost: dull ? 0 : ctx.priceOf('field'), reasonKo: '포켓몬 박치기', whatKo: '나무를 흔들려면', run: (r) => shakeTree(db, at.place, r, n) });
        if (!res) return null;
        if (res.unpaid) return { textKo: res.msg };
        ctx.updateHeader();
        if (res.found) {
          ctx.closeModal();
          ctx.startBattle({ ...wildBattleOpts(res.found, at.stageId), ...(at.stageId ? {} : { special: { kind: 'wild' } }) }, {
            introText: `나무에서 야생 ${withJosa(res.found.mon.nickname, '이', '가')} 떨어졌다!`,
          });
        } else if (res.ok) ctx.persist(); // which tree is still stays known
        return { ...res, trees: treesOf(now, at.place) };
      },
    }));
  }

  /** The species a sound brings to this place, for the line beside it; rows with a rate below zero make room for them. */
  function guestsKo(place, sound) {
    const rows = Object.values(place?.encounters?.radio?.[sound] || {}).flat().filter((r) => [r.rate].flat().some((n) => n > 0) && db.pokedex.species[r.key]);
    return [...new Set(rows.map((r) => getSpecies(db, r.key).nameKo))].join(' · ');
  }

  function openRadio() {
    const rs = ctx.rs();
    const place = placeHere(rs)?.place;
    if (!hasNationalDex(rs, ctx.devOn())) {
      ctx.toast('전국도감을 받으면 다른 지방의 사운드를 들을 수 있어요.');
      return;
    }
    ctx.openModal(renderRadioTuner(radioSounds(db).map((id) => ({ id, nameKo: soundKo(id), noteKo: guestsKo(place, id) })), rs.radio || null, {
      onClose: () => { ctx.closeModal(); ctx.renderCurrentView({ instant: true }); },
      onTune: (id) => {
        if (!tuneRadio(db, ctx.rs(), id)) return '지금은 들을 수 없는 방송이에요.';
        ctx.persist();
        return id ? `${withJosa(soundKo(id), '이', '가')} 흐른다! 음악에 이끌려 여러 가지 포켓몬이 나올지도 모른다!` : '라디오를 껐다.';
      },
    }));
  }

  return {
    kind: 'fieldTools',
    facilities: [TREES, RADIO],
    open: (id) => { if (!ctx.isBusy()) (id === RADIO ? openRadio : openTrees)(); },
    quick(rs) {
      const at = placeHere(rs);
      if (!at) return [];
      const trees = knowsHeadbutt(rs) ? treesOf(rs, at.place).filter((t) => t.open && !t.dull).length : 0;
      const sounds = soundsHere(rs, at.place);
      return [
        ...(trees ? [{ id: TREES, label: '박치기 나무', sub: '나무를 흔들어요' }] : []),
        ...(sounds.length ? [{ id: RADIO, label: rs.radio && sounds.includes(rs.radio) ? `라디오 · ${soundKo(rs.radio)}` : '라디오', sub: '다른 지방의 사운드' }] : []),
      ];
    },
  };
}
