// The one-screen Pokémon detail shared by the party modal and the PC, with its stat table and move list.

import { EV_STAT_MAX, EV_TOTAL_MAX, IV_MAX, giveHeldItem, takeHeldItem, toggleMonMarking } from '../engine/state.mjs';
import { settleOrbForm } from '../engine/gifts.mjs';
import { itemUseCost } from '../engine/points.mjs';
import { formOf, formsFor, statsIn } from '../engine/mega.mjs';
import { ownOf, regionOf } from '../engine/region.mjs';
import { UNOWN, detailLooks, lookKo } from '../engine/looks.mjs';
import { NICKNAME_MAX, checkNickname, getLearnablePastMoves, remindMove, renameMon, withJosa } from '../engine/story.mjs';
import { isHiddenAbility, statNature } from '../engine/pokemon.mjs';
import { RIBBONS, ribbonsOf } from '../engine/resort.mjs';
import {
  MARK_KO,
  STAT_FULL_KO,
  STAT_META,
  assetUrl,
  calcExpProgress,
  clampInt,
  createNotice,
  eggHatchLine,
  el,
  fluidSprite,
  formatNature,
  getAbility,
  getItem,
  getMove,
  getNatureObj,
  getSpecies,
  heldItemOf,
  holdableBagItems,
  iconBagPlaceholder,
  isEggMon,
  itemImg,
  lvText,
  makeImg,
  monKey,
  monName,
  monSprite,
  natureArrow,
  natureMark,
  regionNameKo,
  statValue,
  typeIcon,
} from './menu_kit.mjs';
import { getPokemonSprite, withLook } from './assets.mjs';
import { playLearn } from './pt_learn.mjs';
import { askHeldSwap, monStatus, ptButton, ptCategory, ptExpBar, ptGauge, ptGender, ptHpBar, ptPokerus, ptShiny, ptStatus, ptType } from './pt_kit.mjs';

const MARKS_ART = `url("${assetUrl('ui/pc/marks.png')}")`;

/** One part of the page: its title, then its content. `part` names it for styles and scrolling. */
function section(part, title, extra, children) {
  return el('section', { className: `pk-mdv-card is-${part}`, dataset: { pkPart: part } }, [
    el('div', { className: 'pk-mdv-bar' }, [
      el('h3', { text: title }),
      extra,
    ]),
    children,
  ]);
}

/**
 * The stat card: totals in the title bar, the HP bar, then one row per stat with
 * 종족값 (base) · 실수치 (with the nature arrow) · 개체값 IV 0..31 (31 = gold) · 노력치 EV 0..252 (252 = orange).
 * A stat trained with a Bottle Cap counts as 31: 특훈 stands in place of its full bar, the number it was born with in the tip.
 * `form` is the Mega form shown instead, `was` what the Pokémon has without it: the difference stands beside the name.
 */
function statCard(db, mon, form = null, was = null) {
  const nature = getNatureObj(db, statNature(mon));
  const base = (form || getSpecies(db, monKey(mon)))?.baseStats || {};
  const now = was ? { stats: { ...statsIn(db, mon, form), hp: statValue(mon, 'hp') } } : mon;
  const sum = { bst: 0, iv: 0, ev: 0 };
  const rows = STAT_META.map(([key]) => {
    const b = Math.max(0, Math.floor(Number(base[key]) || 0));
    const born = clampInt(mon?.ivs?.[key], IV_MAX);
    const trained = Boolean(mon?.hyper?.includes(key));
    const iv = trained ? IV_MAX : born;
    const ev = clampInt(mon?.evs?.[key], EV_STAT_MAX);
    sum.bst += b;
    sum.iv += iv;
    sum.ev += ev;
    const mark = natureMark(nature, key);
    const more = was ? b - (Number(was.baseStats?.[key]) || 0) : 0;
    return el('div', { className: 'pk-ivev-row', dataset: { pkStat: key } }, [
      el('span', { className: `pk-ivev-label ${mark ? `is-${mark}` : ''}` }, [STAT_FULL_KO[key],
        more ? el('small', { className: 'pk-ivev-more', dataset: { pkMore: key }, text: `${more > 0 ? '+' : '−'}${Math.abs(more)}` }) : null, natureArrow(mark)]),
      el('span', { className: 'pk-ivev-n', dataset: { pkBase: key }, text: String(b) }),
      el('strong', { className: 'pk-ivev-n', dataset: { pkStatVal: key }, text: String(statValue(now, key)) }),
      el('span', { className: 'pk-ivev-cell' }, [
        el('span', { className: `pk-ivev-n pk-iv-num ${iv === IV_MAX ? 'is-max' : ''}`, dataset: { pkIv: key }, title: trained ? `대단한 특훈을 했어요 (태어날 때 ${born})` : iv === IV_MAX ? '최고 (31)' : null , text: String(iv) }),
        trained ? el('span', { className: 'pk-iv-hyper', dataset: { pkHyper: key }, text: '특훈' }) : ptGauge((iv / IV_MAX) * 100, 'iv'),
      ]),
      el('span', { className: 'pk-ivev-cell' }, [
        el('span', { className: `pk-ivev-n pk-ev-num ${ev === EV_STAT_MAX ? 'is-max' : ''}`, dataset: { pkEv: key }, title: ev === EV_STAT_MAX ? '최고 (252)' : null, text: String(ev) }),
        ptGauge((ev / EV_STAT_MAX) * 100, 'ev'),
      ]),
    ]);
  });
  const total = (id, label, value, max) => el('span', { dataset: { pkTotal: id } }, [`${label} `, el('strong', { text: String(value) }), max ? ` / ${max}` : null]);
  return section('stats', '능력', el('div', { className: 'pk-mdv-totals' }, [
    total('bst', '종족값 합 (BST)', sum.bst),
    total('iv', '개체값 합', sum.iv, IV_MAX * 6),
    total('ev', '노력치 합', sum.ev, EV_TOTAL_MAX),
  ]), [
    el('div', { className: 'pk-mdv-hp' }, [ptHpBar(mon)]),
    el('div', { className: 'pk-ivev', dataset: { pkIvev: '1' } }, [
      el('div', { className: 'pk-ivev-row is-head' }, ['능력치', '종족값', '실수치', '개체값 (IV)', '노력치 (EV)'].map((text) => el('span', { text }))),
      ...rows,
    ]),
  ]);
}

// Move row → its Pokémon (move drags only ever land on rows of the same Pokémon).
const moveRowMon = new WeakMap();

const moveEffect = (info) => info?.descKo || '';
const moveNumbers = (info) => `위력 ${info?.power || '-'} · 명중 ${info?.accuracy && info.accuracy !== true ? info.accuracy : '-'}`;

/**
 * The 4 move rows. With `canDrag` every row is a drag source + drop target (`data-pk-drop-area="move"`):
 * a mouse drags the whole row, touch starts on the `⋮⋮` handle so the list still scrolls.
 * `variant: 'detail'` is the move card of the summary, `'pc'` the short bar of the PC preview.
 */
export function moveList(db, mon, { canDrag = false, variant = 'pc' } = {}) {
  const raw = Array.isArray(mon?.moves) ? mon.moves : [];
  const drag = canDrag && raw.length > 1;
  const list = el('div', { className: `pk-mvlist is-${variant}`, role: 'list', 'aria-label': '기술' });
  raw.forEach((entry, idx) => {
    const slug = typeof entry === 'string' ? entry : entry?.slug;
    if (!slug) return;
    const info = getMove(db, slug);
    const maxPp = Number(entry?.maxPp ?? info?.pp ?? 0);
    const pp = Number(entry?.pp ?? maxPp);
    const name = el('span', { className: 'pk-mvrow-name', text: info?.nameKo || slug });
    const grip = drag ? el('span', { className: 'pk-mvrow-grip', title: '끌어서 순서 바꾸기', 'aria-hidden': 'true', dataset: { pkGrip: '1' }, text: '⋮⋮' }) : null;
    const effect = moveEffect(info);
    const row = el('div', {
      className: `pk-mvrow ${drag ? 'is-drag' : ''}`,
      role: 'listitem',
      title: info?.descKo || null,
      dataset: { pkDropArea: 'move', pkMove: idx, pkMoveSlug: slug, pkDrag: drag ? '1' : null },
    }, variant === 'detail' ? [
      el('span', { className: 'pk-mvrow-kind' }, [info?.type ? ptType(db, info.type) : null, ptCategory(info?.category)]),
      el('span', { className: 'pk-mvrow-main' }, [
        el('span', { className: 'pk-mvrow-top' }, [name, el('span', { className: 'pk-mvrow-meta', text: moveNumbers(info) })]),
        effect ? el('span', { className: 'pk-mvrow-desc', text: effect }) : null,
      ]),
      el('span', { className: 'pk-mvrow-pp' }, [el('small', { text: 'PP' }), `${pp}/${maxPp}`]),
      grip,
    ] : [
      grip,
      typeIcon(db, info?.type),
      el('span', { className: 'pk-mvrow-main' }, [name]),
      el('span', { className: 'pk-mvrow-pp' }, [`${pp}/${maxPp}`]),
    ]);
    moveRowMon.set(row, mon);
    list.appendChild(row);
  });
  if (!list.childElementCount) list.appendChild(el('div', { className: 'pk-mvrow is-empty', text: '배운 기술이 없어요.' }));
  return list;
}

/** `attachDrag` begin() part for move rows: undefined when `node` is not a move row. */
export function beginMoveDrag(db, node) {
  if (node.dataset.pkDropArea !== 'move') return undefined;
  const mon = moveRowMon.get(node);
  if (!mon) return null;
  const info = getMove(db, node.dataset.pkMoveSlug);
  return {
    data: { kind: 'move', mon, idx: Number(node.dataset.pkMove) },
    ghost: [el('span', { className: 'pk-drag-move' }, [ptType(db, info?.type || 'normal'), el('span', { text: info?.nameKo || node.dataset.pkMoveSlug })])],
  };
}

export function acceptsMoveDrop(data, area) {
  return area.dataset.pkDropArea === 'move' && moveRowMon.get(area) === data.mon && Number(area.dataset.pkMove) !== data.idx;
}

/** The common title bar of the layer: name, gender, level, shiny star, status · close. */
function detailHead(db, mon, onClose) {
  const egg = isEggMon(mon);
  return el('div', { className: 'pk-modal-head pk-mdv-head' }, [
    el('div', { className: 'pk-modal-title-wrap' }, [
      el('h2', { className: 'pk-modal-title', text: egg ? '알' : monName(db, mon) }),
      egg ? null : ptGender(mon),
      egg ? null : el('span', { className: 'pk-modal-sub pk-mdv-lv', text: lvText(mon) }),
      egg ? null : ptShiny(mon),
      egg ? null : ptStatus(monStatus(mon)),
      egg ? null : ptPokerus(mon),
    ]),
    el('button', {
      type: 'button',
      className: 'pk-close-btn',
      'aria-label': '닫기',
      dataset: { pkPc: 'detail-close', pkDetail: 'close' },
      text: '×',
      onClick: onClose,
    }),
  ]);
}

/** Name plate of the left side, in the blue of a party slot; `button` stands at the end of the name. */
const plate = (name, facts, ...buttons) => el('div', { className: ['pk-mdv-plate', buttons.some((b) => b?.matches('.pk-mdv-forms')) && 'has-forms', buttons.some((b) => b?.matches('.is-looks')) && 'has-looks'].filter(Boolean).join(' ') }, [
  el('div', {}, [el('strong', { text: name }), ...buttons]),
  el('div', {}, facts),
]);

/** 별명: a new one, or the species' own name again. `cost` = study points of a change; the same name costs nothing. */
function nameBox(db, mon, { draft = null, cost = 0, onDraft, onRename, onClose }) {
  const own = getSpecies(db, monKey(mon))?.nameKo || mon.nickname;
  const price = cost > 0 ? ` · ${cost} P` : '';
  const input = el('input', {
    type: 'text',
    className: 'pk-input',
    maxlength: NICKNAME_MAX,
    autocomplete: 'off',
    'aria-label': '새 별명',
    placeholder: `새 별명 (${NICKNAME_MAX}자까지)`,
    dataset: { pkName: 'input' },
    onInput: () => onDraft?.(input.value),
    onKeydown: (ev) => {
      // Enter also ends the composing of a Korean letter: that one is not an answer yet.
      if (ev.isComposing || ev.keyCode === 229 || (ev.key !== 'Enter' && ev.key !== 'Escape')) return;
      ev.preventDefault();
      ev.stopPropagation();
      if (ev.key === 'Enter') onRename?.(input.value);
      else onClose?.();
    },
  });
  input.value = draft ?? monName(db, mon);
  return section('name', '별명', null, el('div', { className: 'pk-mdv-name' }, [
    input,
    ptButton(`바꾼다${price}`, { tone: 'main', dataset: { pkName: 'save' }, onClick: () => onRename?.(input.value) }),
    ptButton(`원래 이름으로${price}`, { disabled: mon.nickname === own, dataset: { pkName: 'reset' }, onClick: () => onRename?.(own) }),
  ]));
}

/** Portrait window with the front sprite: of `form` when there is one, a mere shadow while `unmet`. */
function portrait(db, mon, form = null, unmet = false) {
  const big = fluidSprite(form
    ? makeImg(getPokemonSprite(form, 'front', mon.shiny === true && !unmet), unmet ? '' : form.nameKo, { size: 96, pixel: true })
    : monSprite(db, mon, 'front', 96), 'pk-mdv-big');
  if (big instanceof HTMLImageElement) big.decoding = 'sync';
  return el('div', { className: `pk-mdv-stage ${unmet ? 'is-unmet' : ''}`.trim() }, [big, unmet ? el('p', { className: 'pk-mdv-unmet', text: '아직 본 적 없는 모습이에요' }) : null]);
}

/** Every form the page can show: `[key, form]`. A Mega form is an addition, of the looks of a species one is always its `own`. */
const formsOn = (db, rs, mon) => [
  ...formsFor(db, mon).map(([key, form]) => [key, { ...form, met: Boolean(ownOf(db).formsMet?.(rs).includes(key)) }]),
  ...detailLooks(db, rs, mon).map(({ id, look, species, ...more }) => [id, { ...withLook(db, species, look), ...more }]),
];

/** The switches of the forms at the end of the name: `메가`, `원시`, `메가 X` and `메가 Y`, or the looks by their names. */
function formSwitches(forms, shown, onForm) {
  if (!forms.length) return null;
  return el('span', { className: `pk-mdv-forms ${forms[0][1].labelKo ? 'is-looks' : ''}`.trim(), role: 'group', 'aria-label': '다른 모습 미리 보기' }, forms.map(([key, form]) => ptButton(
    form.labelKo || `${form.orb ? '원시' : '메가'}${forms.length > 1 ? ` ${key.slice(-1).toUpperCase()}` : ''}`,
    { 'aria-pressed': String(key === shown || (shown === null && form.own === true)), dataset: { pkForm: key }, onClick: () => onForm(key === shown || form.own ? null : key, key) },
  )));
}

function eggDetail(db, mon, whereKo) {
  const max = Math.max(1, Number(mon.eggStepsMax) || Number(mon.eggStepsLeft) || 1);
  const left = Math.max(0, Math.min(max, Number(mon.eggStepsLeft) || 0));
  const pct = Math.round(((max - left) / max) * 100);
  return el('div', { className: 'pk-mdv is-egg pk-pt-slate', dataset: { pkMonDetail: '1', pkEgg: '1' } }, [
    el('div', { className: 'pk-mdv-col' }, [
      plate('알', [el('span', { text: whereKo || '부화를 기다리는 중' })]),
      el('div', { className: 'pk-mdv-look' }, [portrait(db, mon)]),
    ]),
    section('egg', '알의 상태', null, el('div', { className: 'pk-mdv-eggbox' }, [
      el('p', { className: 'pk-mdv-egg-line', dataset: { pkEggLine: '1' }, text: eggHatchLine(mon) }),
      el('div', { className: 'pk-mdv-steps' }, [
        el('span', { text: '부화까지 남은 걸음' }),
        el('strong', { dataset: { pkEggSteps: left }, text: left.toLocaleString('ko-KR') }),
        el('span', { className: 'pk-mdv-egg-bar', role: 'img', 'aria-label': `부화 진행 ${pct}%` }, [ptGauge(pct, 'egg')]),
      ]),
      el('p', { text: '배틀을 하거나 도로를 걸으면 조금씩 부화에 가까워져요.' }),
    ])),
  ]);
}

/**
 * 포켓몬 상세 — everything on one page, no tabs. Left: portrait, number, types, markings, held item, EXP, nature,
 * friendship, ribbons. Right: stats (종족값 · 실수치 · IV · EV), ability, draggable moves with the move reminder.
 * Edits go straight to `regionState` through `loc` (party / box); `onEdited(msg)` saves and repaints,
 * `onLearned({ forgot, learned })` plays the scene of a recalled move, `onRefuse(reason)` reports a refusal, `onAsk(question)` shows the swap question of `askHeldSwap`. Bank Pokémon and `canEdit: false` are read only.
 * `naming` = the 별명 box is open (`{ draft }`), `renameCost` its price, `onNaming(next)` opens and closes it, `onRename(name)` asks for a change.
 * `form` = the key of the Mega form or the look shown instead of the Pokémon itself (null: itself), `onForm(key, pressed)` changes it (none: no switch). Nothing of it is ever written down.
 * An egg shows only its art and how far it is from hatching.
 */
export function renderPokemonDetail(db, regionState, mon, {
  loc = null,
  whereKo = '',
  canEdit = true,
  devMode = false,
  giving = false,
  onToggleGiving,
  reminding = null,
  onLearned,
  onReminding,
  naming = null,
  renameCost = 0,
  onNaming,
  onRename,
  form: formKey = null,
  onForm,
  onEdited,
  onRefuse,
  onAsk,
  payItem = async (slug, run) => run(regionState),
} = {}) {
  const rs = regionState;
  if (isEggMon(mon)) return eggDetail(db, mon, whereKo);

  const sp = getSpecies(db, monKey(mon));
  // The form it wears in the battle going on, or the one looked at here. One nobody has met yet stays a shadow, without its numbers.
  const forms = onForm ? formsOn(db, rs, mon) : [];
  const named = Boolean(forms[0]?.[1].labelKo);
  const [, asked = null] = forms.find(([key]) => key === formKey) || [];
  const unmet = Boolean(asked) && !asked.met;
  const seen = asked && !unmet ? asked : null;
  const form = seen || formOf(db, mon);
  const abilitySlug = seen?.ability || mon.ability || sp?.abilities?.[0] || null;
  const ability = getAbility(db, abilitySlug);
  const editable = canEdit && Boolean(loc) && loc.area !== 'bank';
  const refuse = (reason) => onRefuse?.(reason || '지금은 할 수 없어요.');
  const exp = calcExpProgress(db, mon);
  const happy = Math.max(0, Math.min(255, Number(mon.happiness ?? sp?.baseHappiness ?? 70)));
  const ribbons = ribbonsOf(rs, mon);

  const marks = el('div', { className: 'pk-mdv-marks', role: 'group', 'aria-label': '마킹' }, MARK_KO.map((ko, i) => el('button', {
    type: 'button',
    className: `pk-mdv-mark ${mon.markings?.[i] === true ? 'is-on' : ''}`,
    disabled: !editable,
    'aria-pressed': String(mon.markings?.[i] === true),
    'aria-label': `${ko} 마킹`,
    title: `${ko} 마킹`,
    dataset: { pkDetailMark: i },
    onClick: (e) => {
      const res = toggleMonMarking(rs, loc, i);
      if (!res?.ok) {
        refuse(res?.reason);
        return;
      }
      e.currentTarget.classList.toggle('is-on', res.markings[i]);
      e.currentTarget.setAttribute('aria-pressed', String(res.markings[i]));
      onEdited?.('', { repaint: false });
    },
  }, [el('i', { 'aria-hidden': 'true', style: { maskImage: MARKS_ART, webkitMaskImage: MARKS_ART, maskPosition: `${-24 * i}px 0`, webkitMaskPosition: `${-24 * i}px 0` } })])));

  const held = heldItemOf(db, mon);
  /** Hands over an item of the bag; the one already held goes back to the bag after a question. */
  const give = (slug, item, anchor) => {
    const run = () => {
      const res = giveHeldItem(rs, loc, slug, { devMode, item });
      if (!res.ok) {
        refuse(res.reason);
        return;
      }
      onToggleGiving?.(false);
      const turned = settleOrbForm(db, rs, mon);
      onEdited?.(`${monName(db, mon)}에게 ${withJosa(item.nameKo, '을', '를')} 건네줬어요.${held ? ` ${withJosa(held.nameKo, '은', '는')} 가방에 넣었어요.` : ''}${turned && ` ${turned}`}`);
    };
    if (held && held.slug !== slug) onAsk?.({ anchor, who: monName(db, mon), held: held.nameKo, item: item.nameKo, onYes: run });
    else run();
  };
  const bagItems = editable && giving ? holdableBagItems(db, rs) : [];
  const heldBox = section('held', '지닌 물건', null, el('div', { className: 'pk-mdv-held', dataset: { pkDetailHeld: held?.slug || '' } }, [
    el('div', { className: 'pk-mdv-held-row' }, [
      el('span', { className: 'pk-mdv-held-icon' }, [held ? itemImg(held, 24) : iconBagPlaceholder(20)]),
      el('div', { className: 'pk-mdv-held-text' }, [
        el('strong', { text: held ? held.nameKo : '없음' }),
        el('span', { text: seen?.move ? `${withJosa(getMove(db, seen.move)?.nameKo || seen.move, '을', '를')} 익히면 메가진화해요` : held ? held.effectKo || '' : editable ? '가방에 있는 도구를 건네줄 수 있어요.' : '' }),
      ]),
    ]),
    editable ? el('div', { className: 'pk-mdv-held-btns' }, [
      held ? ptButton('빼기', {
        dataset: { pkDetail: 'take-item' },
        onClick: () => {
          const res = takeHeldItem(rs, loc, { devMode });
          if (!res.ok) {
            refuse(res.reason);
            return;
          }
          const turned = settleOrbForm(db, rs, mon);
          onEdited?.(`${withJosa(getItem(db, res.itemId)?.nameKo || res.itemId, '을', '를')} 가방에 넣었어요.${turned && ` ${turned}`}`);
        },
      }) : null,
      ptButton(giving ? '접기' : (held ? '바꾸기' : '건네주기'), {
        'aria-expanded': String(Boolean(giving)),
        dataset: { pkDetail: 'give-item' },
        onClick: () => onToggleGiving?.(),
      }),
    ]) : null,
    editable && giving ? el('div', { className: 'pk-mdv-bag pk-pt-scroll' }, bagItems.length
      ? bagItems.map(({ slug, cnt, item }) => el('button', {
        type: 'button',
        className: 'pk-mdv-bagrow',
        title: item.effectKo || '',
        dataset: { pkDetailGive: slug },
        onClick: (ev) => give(slug, item, ev.currentTarget),
      }, [itemImg(item, 24, { lazy: true }), el('span', { text: item.nameKo }), el('span', { text: `×${cnt}` })]))
      : [el('p', { text: '가방에 건네줄 도구가 없어요.' })]) : null,
  ]));

  // 기술 떠올리기: any level-up move up to now for one Heart Scale, right where the moves are.
  const scales = Number(rs.bag?.['heart-scale'] || 0);
  const pastMoves = editable ? getLearnablePastMoves(db, mon) : [];
  const swapping = reminding?.slug ? pastMoves.find((m) => m.slug === reminding.slug) : null;
  const remindCost = devMode ? 0 : itemUseCost(db, 'heart-scale');
  const remind = async (slug, replaceIdx) => {
    const res = await payItem('heart-scale', (r) => remindMove(db, r, loc, slug, replaceIdx));
    if (!res) return;
    if (!res.ok) {
      refuse(res.reason);
      return;
    }
    onLearned?.({ forgot: res.replaced, learned: res.learned });
  };
  const moveChoice = (slug, note, data, onClick, disabled = false) => {
    const info = getMove(db, slug);
    return el('button', { type: 'button', className: 'pk-mdv-pick', title: info?.descKo || '', disabled, dataset: data, onClick }, [
      el('span', { className: 'pk-mvrow-kind' }, [info?.type ? ptType(db, info.type) : null, ptCategory(info?.category)]),
      el('strong', { text: info?.nameKo || slug }),
      el('span', { text: note(info) }),
    ]);
  };
  const remindBox = editable ? el('div', { className: 'pk-mdv-remind' }, [
    ptButton(reminding ? '접기' : pastMoves.length ? '기술 떠올리기' : '떠올릴 기술이 없어요', {
      disabled: !pastMoves.length && !reminding,
      'aria-expanded': String(Boolean(reminding)),
      dataset: { pkDetail: 'remind' },
      onClick: () => onReminding?.(reminding ? null : {}),
    }),
    reminding && !swapping && pastMoves.length ? el('p', { className: 'pk-mdv-scales', dataset: { pkScales: scales } }, [
      itemImg(getItem(db, 'heart-scale'), 24),
      scales ? `하트비늘 한 개${remindCost ? `와 ${remindCost} P` : ''}로 기술 하나를 떠올려요. 지금 ${scales}개 있어요.` : '하트비늘이 있어야 떠올릴 수 있어요. 얻는 곳은 도구 도감에 나와요.',
    ]) : null,
    swapping ? el('div', { className: 'pk-mdv-forget' }, [
      el('strong', { text: `${withJosa(swapping.nameKo, '을', '를')} 배우려면 무엇을 잊을까요?` }),
      ptButton('다시 고르기', { onClick: () => onReminding?.({}) }),
    ]) : null,
    swapping ? el('div', { className: 'pk-mdv-picks' }, mon.moves.map((mv, i) => moveChoice(mv.slug, () => '이 기술을 잊는다', { pkForget: i },
      () => remind(swapping.slug, i)))) : null,
    reminding && !swapping ? el('div', { className: 'pk-mdv-picks' }, pastMoves.length
      ? pastMoves.map((m) => moveChoice(m.slug, (info) => `${m.level ? `Lv.${m.level}` : '진화 기술'} · 위력 ${info?.power || '-'}`, { pkRemind: m.slug },
        () => ((mon.moves || []).length < 4 ? remind(m.slug, null) : onReminding?.({ slug: m.slug })), !scales))
      : [el('p', { text: '떠올릴 수 있는 기술을 모두 알고 있어요.' })]) : null,
  ]) : null;

  const look = asked?.labelKo ? asked.labelKo : { [UNOWN]: `글자 ${lookKo(db, mon)}` }[monKey(mon)] || lookKo(db, mon);
  const canDrag = editable && (mon.moves || []).length > 1;
  const fact = (label, value, props = {}) => el('div', { className: 'pk-mdv-fact', ...props }, [el('span', { text: label }), el('div', {}, value)]);
  return el('div', { className: 'pk-mdv pk-pt-slate', dataset: { pkMonDetail: '1' } }, [
    el('div', { className: 'pk-mdv-col' }, [
      // Of two forms the pressed switch tells which: there is no room for a longer name beside both.
      plate((forms.length < 2 && form?.nameKo) || sp?.nameKo || monName(db, mon), [
        el('strong', { text: lvText(mon) }),
        ptGender(mon),
        whereKo ? el('span', { text: whereKo }) : null,
      ], formSwitches(forms, formKey, onForm), editable && onNaming ? ptButton(naming ? '접기' : named ? '별명' : '별명 바꾸기', {
        'aria-label': named && !naming ? '별명 바꾸기' : null,
        'aria-expanded': String(Boolean(naming)),
        dataset: { pkDetail: 'rename' },
        onClick: () => onNaming(naming ? null : {}),
      }) : null),
      editable && naming ? nameBox(db, mon, { draft: naming.draft, cost: renameCost, onDraft: (draft) => { naming.draft = draft; }, onRename, onClose: () => onNaming(null) }) : null,
      el('div', { className: 'pk-mdv-look' }, [portrait(db, mon, asked || form, unmet), marks]),
      section('info', '정보', null, [
        fact('도감번호', [el('strong', { text: sp?.dexId ? `No.${String(sp.dexId).padStart(3, '0')}` : 'No.---' }), look ? el('small', { dataset: { pkDetail: 'look' }, text: look }) : null]),
        fact('타입', [el('span', { className: 'pk-mdv-types' }, (form?.types || sp?.types || []).map((t) => ptType(db, t)))]),
        el('div', { className: 'pk-mdv-exp', dataset: { pkDetail: 'exp' } }, [
          fact('다음 레벨까지', [el('strong', { text: exp.isMax ? '최고 레벨이에요' : Math.max(0, exp.need - exp.cur).toLocaleString('ko-KR') })]),
          ptExpBar(exp.pct),
        ]),
      ]),
      section('memo', '트레이너 메모', null, [
        fact('성격', [
          el('strong', { text: formatNature(db, statNature(mon)) }),
          mon.mint ? el('small', { text: `민트 효과 · 원래 성격 ${getNatureObj(db, mon.nature)?.name_ko || '-'}` }) : null,
        ]),
        fact('친밀도', [el('strong', { text: `${happy} / 255` })]),
        fact('만난 곳', [el('strong', { text: `${mon.metLocation || regionNameKo(mon.originRegion || rs?.regionId || regionOf(db).id)}${mon.metLevel ? ` (Lv.${mon.metLevel})` : ''}` }), mon.ot ? el('small', { dataset: { pkDetail: 'ot' }, text: `어버이 ${mon.ot.name}` }) : null]),
        ribbons.length ? fact('리본', [el('div', { className: 'pk-ribbons' }, ribbons.map((r) => el('span', { className: 'pk-mdv-ribbon', title: `${r.nameKo} · ${r.descKo}`, 'aria-label': r.nameKo, dataset: { pkRibbonBadge: r.id } }, [
          el('i', { className: 'pk-ribbon', 'aria-hidden': 'true', style: { backgroundPosition: `${-32 * RIBBONS.indexOf(r)}px 0` } }), ribbons.length > 3 ? null : r.nameKo,
        ])))], { dataset: { pkDetail: 'ribbons' } }) : null,
      ]),
      heldBox,
    ]),
    el('div', { className: 'pk-mdv-col' }, [
      statCard(db, mon, form, seen ? sp : null),
      el('div', { className: 'pk-mdv-card is-ability', dataset: { pkDetail: 'ability', pkPart: 'ability' } }, [
        el('div', { className: 'pk-mdv-abil' }, [el('span', { text: !form && isHiddenAbility(db, mon) ? '숨겨진 특성' : '특성' }), el('strong', { text: ability?.nameKo || abilitySlug || '-' })]),
        ability?.descKo ? el('p', { text: ability.descKo }) : null,
      ]),
      section('moves', '배운 기술', canDrag ? el('span', { className: 'pk-mdv-hint', text: '끌어서 순서 바꾸기' }) : null, [
        moveList(db, mon, { canDrag, variant: 'detail' }),
        remindBox,
      ]),
    ]),
  ]);
}

/**
 * Mounts the shared detail as a full-height layer on the modal backdrop (party modal / PC alike), so a short
 * modal never squeezes it. The opener keeps a handle: `open(mon)`, `close()`, `paint()` (after any outside
 * change), `card()` (scroller for drags), `notice(text, bad)` (message shown above the layer).
 * `payItem(slug, run)` uses an item for the move reminder and takes its points.
 * `payRename()` takes the points of a new nickname (`{ ok, msg }`, see `payPoints`); without it names stay as they are.
 */
export function createDetailLayer(db, regionState, root, { locate, whereOf, devMode = false, payRename = null, payItem, onChange, onClosed } = {}) {
  let mon = null;
  let layer = null;
  let layerNotice = null;
  let giving = false;
  let ask = null; // the open swap question
  let reminding = null; // null = closed, {} = list open, { slug } = picking the move to forget
  let form = null; // the Mega form or the look shown instead
  let naming = null; // null = closed, { draft } = the 별명 box with what was typed so far
  let paying = false;

  function close() {
    const was = Boolean(layer);
    ask?.close();
    ask = null;
    mon = null;
    giving = false;
    reminding = null;
    naming = null;
    form = null;
    const active = document.activeElement;
    if (layer && active && layer.contains(active)) active.blur?.();
    layer?.remove();
    layer = null;
    layerNotice = null;
    if (was) onClosed?.();
  }

  const say = (text, bad = false) => layerNotice?.(text, bad);

  /** Checked first, then paid, then changed: the same name or a refusal costs nothing. */
  async function rename(name) {
    if (paying || !mon) return;
    const who = mon;
    const res = checkNickname(regionState, locate(who), name);
    if (!res.ok || res.same) {
      say(res.ok ? '지금 별명과 같아요.' : res.reason, true);
      return;
    }
    paying = true;
    const paid = await payRename();
    paying = false;
    if (!paid.ok) {
      say(paid.msg, true);
      return;
    }
    const done = renameMon(regionState, locate(who), res.nickname);
    if (mon === who) naming = null;
    onChange?.();
    if (mon === who) paint();
    say(done.msg || done.reason, !done.ok);
  }

  function setNaming(next) {
    naming = next;
    paint();
    const input = naming && layer?.querySelector('[data-pk-name="input"]');
    input?.focus({ preventScroll: true });
    input?.select();
  }

  function paint() {
    if (!mon) return;
    const loc = locate(mon);
    if (!loc) {
      close();
      return;
    }
    const oldCard = layer?.querySelector('.pk-pcx-layer-card');
    const keep = oldCard?.scrollTop || 0;
    if (!layer) {
      layer = el('div', {
        className: 'pk-pcx-layer pk-pkd-layer',
        role: 'dialog',
        'aria-modal': 'true',
        'aria-label': '포켓몬 상세',
        dataset: { pkPcLayer: 'detail', pkDetailLayer: '1' },
      });
      layerNotice = createNotice(layer);
      root.appendChild(layer);
    }
    ask?.close();
    const next = el('div', { className: 'pk-pcx-layer-card pk-pt pk-pt-scroll' }, [
      detailHead(db, mon, close),
      renderPokemonDetail(db, regionState, mon, {
        loc,
        whereKo: whereOf?.(loc) || '',
        canEdit: loc.area !== 'bank',
        devMode,
        giving,
        onToggleGiving: (want) => {
          giving = typeof want === 'boolean' ? want : !giving;
          paint();
        },
        reminding,
        onReminding: (next) => {
          reminding = next;
          paint();
        },
        onLearned: (moves) => {
          reminding = {};
          onChange?.();
          const veil = el('div', { className: 'pk-mdv-veil', onClick: () => veil.firstElementChild?.click() });
          layer.append(veil);
          playLearn(veil, db, mon, moves).then(() => {
            veil.remove();
            paint();
          });
        },
        payItem,
        naming,
        renameCost: devMode ? 0 : db.rules?.pointCosts?.rename ?? 0,
        onNaming: payRename ? setNaming : null,
        onRename: rename,
        form,
        onForm: (next, pressed) => {
          form = next;
          paint();
          layer?.querySelector(`[data-pk-form="${pressed}"]`)?.focus({ preventScroll: true });
        },
        onEdited: (msg, { repaint = true } = {}) => {
          onChange?.();
          if (msg) layerNotice?.(msg);
          if (repaint) paint();
        },
        onRefuse: (reason) => layerNotice?.(reason, true),
        onAsk: (question) => {
          ask = askHeldSwap({ ...question, host: layer });
        },
      }),
    ]);
    if (oldCard) oldCard.replaceWith(next);
    else layer.prepend(next);
    next.scrollTop = keep;
  }

  /** Scrolls the card (never the page) until `selector` sits right under the title bar. */
  function showPart(selector) {
    const card = layer?.querySelector('.pk-pcx-layer-card');
    const part = card?.querySelector(selector);
    if (!part) return;
    const head = card.querySelector('.pk-mdv-head').getBoundingClientRect();
    card.scrollTop += part.getBoundingClientRect().top - head.bottom - 8;
  }

  return {
    /** `remind` opens the move reminder list, `giving` the list of items to hold, `rename` the 별명 box. */
    open(next, { remind = false, giving: give = false, rename: name = false } = {}) {
      mon = next;
      giving = give;
      reminding = remind ? {} : null;
      naming = null;
      form = null;
      paint();
      if (name) setNaming({});
      else if (remind) showPart('.pk-mdv-remind');
      else if (give) showPart('[data-pk-part="held"]');
    },
    close,
    /** Esc: only the swap question when it is open, else the whole layer. */
    escape() {
      if (!ask?.close()) close();
    },
    paint,
    card: () => layer?.querySelector('.pk-pcx-layer-card') || null,
    notice: (text, bad = false) => layerNotice?.(text, bad),
    get isOpen() {
      return Boolean(layer);
    },
    get mon() {
      return mon;
    },
  };
}
