// The one-screen Pokémon detail shared by the party modal and the PC, with its stat table and move list.

import { EV_STAT_MAX, EV_TOTAL_MAX, IV_MAX, giveHeldItem, takeHeldItem, toggleMonMarking } from '../engine/state.mjs';
import { getLearnablePastMoves, remindMove, withJosa } from '../engine/story.mjs';
import { statNature } from '../engine/pokemon.mjs';
import { RIBBONS, ribbonsOf } from '../engine/resort.mjs';
import {
  STAT_META,
  CATEGORY_KO,
  assetUrl,
  el,
  iconBagPlaceholder,
  itemImg,
  getSpecies,
  getMove,
  getItem,
  getAbility,
  getTypeKo,
  statusPill,
  genderBadge,
  monKey,
  monName,
  monHp,
  hpFillClass,
  shinyStar,
  isEggMon,
  eggHatchLine,
  lvText,
  monSprite,
  getNatureObj,
  formatNature,
  calcExpProgress,
  regionNameKo,
  attachDrag,
  createNotice,
  MARK_GLYPHS,
  MARK_KO,
  heldItemOf,
  holdableBagItems,
  STAT_FULL_KO,
  statIcon,
  natureMark,
  natureArrow,
  clampInt,
  statValue,
  typeIcon,
  typeBadge,
  fluidSprite,
} from './menu_kit.mjs';

/** Champions-style stat card: icon + name | nature arrow + stat | orange EV bar | EV. */
export function evCard(db, mon) {
  const nature = getNatureObj(db, statNature(mon));
  const evs = mon?.evs || {};
  let total = 0;
  const rows = STAT_META.map(([key]) => {
    const ev = clampInt(evs[key], EV_STAT_MAX);
    total += ev;
    return el('div', { className: 'pk-evrow', dataset: { pkStat: key } }, [
      el('span', { className: 'pk-evrow-label' }, [statIcon(key), el('span', { text: STAT_FULL_KO[key] })]),
      el('span', { className: 'pk-evrow-val' }, [natureArrow(natureMark(nature, key)), el('strong', { text: String(statValue(mon, key)) })]),
      el('span', { className: 'pk-evbar', role: 'img', 'aria-label': `노력치 ${ev} / ${EV_STAT_MAX}` }, [
        el('span', { className: 'pk-evbar-fill', style: { width: `${(ev / EV_STAT_MAX) * 100}%` } }),
      ]),
      el('span', { className: 'pk-evrow-ev', dataset: { pkEv: key }, text: String(ev) }),
    ]);
  });
  return el('div', { className: 'pk-evcard' }, [
    ...rows,
    el('div', { className: 'pk-evcard-total', text: `노력치 합계 ${total} / ${EV_TOTAL_MAX}` }),
  ]);
}

/**
 * Full stat table for the detail view, four columns per stat:
 * 종족값 (base) · 실수치 (+ nature arrow) · 개체값 IV 0..31 (mint bar, 31 = gold V) · 노력치 EV 0..252 (orange bar).
 */
function ivEvTable(db, mon) {
  const nature = getNatureObj(db, statNature(mon));
  const base = getSpecies(db, monKey(mon))?.baseStats || {};
  const ivs = mon?.ivs || {};
  const evs = mon?.evs || {};
  let bst = 0;
  let ivTotal = 0;
  let evTotal = 0;
  const bar = (cls, pct) => el('span', { className: `pk-ivev-bar ${cls}` }, [el('span', { style: { width: `${Math.max(0, Math.min(100, pct))}%` } })]);
  const rows = STAT_META.map(([key]) => {
    const b = Math.max(0, Math.floor(Number(base[key]) || 0));
    const iv = clampInt(ivs[key], IV_MAX);
    const ev = clampInt(evs[key], EV_STAT_MAX);
    bst += b;
    ivTotal += iv;
    evTotal += ev;
    return el('div', { className: 'pk-ivev-row', dataset: { pkStat: key } }, [
      el('span', { className: 'pk-ivev-label' }, [statIcon(key), el('span', { text: STAT_FULL_KO[key] })]),
      el('span', { className: `pk-ivev-base ${b >= 100 ? 'is-high' : b < 50 ? 'is-low' : ''}`, dataset: { pkBase: key }, text: String(b) }),
      el('span', { className: 'pk-ivev-val' }, [natureArrow(natureMark(nature, key)), el('strong', { dataset: { pkStatVal: key }, text: String(statValue(mon, key)) })]),
      el('span', { className: 'pk-ivev-cell' }, [
        el('span', { className: `pk-ivev-num pk-iv-num ${iv === IV_MAX ? 'is-max' : ''}`, dataset: { pkIv: key }, title: iv === IV_MAX ? '최고 (31)' : null, text: String(iv) }),
        iv === IV_MAX ? el('span', { className: 'pk-iv-v', 'aria-hidden': 'true', text: 'V' }) : null,
        bar('is-iv', (iv / IV_MAX) * 100),
      ]),
      el('span', { className: 'pk-ivev-cell' }, [
        el('span', { className: 'pk-ivev-num pk-ev-num', dataset: { pkEv: key }, text: String(ev) }),
        bar('is-ev', (ev / EV_STAT_MAX) * 100),
      ]),
    ]);
  });
  const head = (main, sub) => el('span', { className: 'pk-ivev-h' }, [main, sub ? el('small', { text: sub }) : null]);
  return el('div', { className: 'pk-ivev', dataset: { pkIvev: '1' } }, [
    el('div', { className: 'pk-ivev-row is-head' }, [
      head('능력치'),
      head('종족값'),
      head('실수치'),
      head('개체값 (IV)', '0~31'),
      head('노력치 (EV)', '0~252'),
    ]),
    ...rows,
    el('div', { className: 'pk-ivev-total' }, [
      el('span', { dataset: { pkTotal: 'bst' } }, ['종족값 합계 (BST) ', el('strong', { text: String(bst) })]),
      el('span', { dataset: { pkTotal: 'iv' } }, ['개체값 합계 ', el('strong', { text: String(ivTotal) }), ` / ${IV_MAX * 6}`]),
      el('span', { dataset: { pkTotal: 'ev' } }, ['노력치 합계 ', el('strong', { text: String(evTotal) }), ` / ${EV_TOTAL_MAX}`]),
    ]),
  ]);
}

// Move row → its Pokémon (move drags only ever land on rows of the same Pokémon).
const moveRowMon = new WeakMap();

/**
 * The 4 move rows. With `canDrag` every row is a drag source + drop target (`data-pk-drop-area="move"`):
 * a mouse drags the whole row, touch starts on the `⋮⋮` handle so the list still scrolls.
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
    const row = el('div', {
      className: `pk-mvrow ${drag ? 'is-drag' : ''}`,
      role: 'listitem',
      title: info?.descKo || null,
      dataset: { pkDropArea: 'move', pkMove: idx, pkMoveSlug: slug, pkDrag: drag ? '1' : null },
    }, [
      drag ? el('span', { className: 'pk-mvrow-grip', title: '끌어서 순서 바꾸기', 'aria-hidden': 'true', dataset: { pkGrip: '1' }, text: '⋮⋮' }) : null,
      typeIcon(db, info?.type),
      el('span', { className: 'pk-mvrow-main' }, [
        el('span', { className: 'pk-mvrow-name', text: info?.nameKo || slug }),
        variant === 'detail'
          ? el('span', { className: 'pk-mvrow-meta', text: `${getTypeKo(db, info?.type)} · ${CATEGORY_KO[info?.category] || '-'} · 위력 ${info?.power ?? '-'} · 명중 ${info?.accuracy ?? '-'}` })
          : null,
      ]),
      el('span', { className: 'pk-mvrow-pp' }, [variant === 'detail' ? el('small', { text: 'PP' }) : null, `${pp}/${maxPp}`]),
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
    ghost: [el('span', { className: 'pk-drag-move' }, [typeIcon(db, info?.type), el('span', { text: info?.nameKo || node.dataset.pkMoveSlug })])],
  };
}

export function acceptsMoveDrop(data, area) {
  return area.dataset.pkDropArea === 'move' && moveRowMon.get(area) === data.mon && Number(area.dataset.pkMove) !== data.idx;
}

/** Ability as a two-tone pill: [특성 | 맹화]. */
export function abilityPill(ability) {
  return el('div', { className: 'pk-abil', title: ability?.descKo || '' }, [
    el('span', { className: 'pk-abil-k', text: '특성' }),
    el('span', { className: 'pk-abil-v', text: ability?.nameKo || '-' }),
  ]);
}

/** Pokéball glyph for the inspector header. */
export function ballIcon() {
  return el('span', {
    className: 'pk-ball-mark pk-px',
    'aria-hidden': 'true',
    style: { backgroundImage: `url("${assetUrl('ui/party/member_ball.png')}")` },
  });
}

/** Ribbon badges in the detail view (none = no line). */
function ribbonFact(rs, mon) {
  const list = ribbonsOf(rs, mon);
  if (!list.length) return null;
  return el('div', { className: 'pk-mdv-fact is-wide', style: { alignItems: 'center' }, dataset: { pkDetail: 'ribbons' } }, [
    el('span', { text: '리본' }),
    el('div', { className: 'pk-ribbons' }, list.map((r) => el('span', { className: 'pk-pill', title: r.descKo, dataset: { pkRibbonBadge: r.id } }, [
      el('i', { className: 'pk-ribbon', 'aria-hidden': 'true', style: { backgroundPosition: `${-21 * RIBBONS.indexOf(r)}px 0` } }), r.nameKo,
    ]))),
  ]);
}

/**
 * 통합 포켓몬 상세 — the one detail view opened by the party modal's `상세보기` and the PC's `상세 보기`.
 * Identity, HP / EXP, nature, ability + description, 6 markings, held item give / take,
 * the 4-column stat table (종족값 · 실수치 · IV · EV) and the draggable move list.
 * Edits go straight to `regionState` through `loc` (party / box); `onEdited(msg)` saves and repaints,
 * `onRefuse(reason)` reports a refusal. Bank Pokémon and `canEdit: false` are read only.
 * An egg shows only its art and a hatch hint.
 */
export function renderPokemonDetail(db, regionState, mon, {
  loc = null,
  whereKo = '',
  canEdit = true,
  devMode = false,
  giving = false,
  onToggleGiving,
  reminding = null,
  onReminding,
  onEdited,
  onRefuse,
} = {}) {
  const rs = regionState;
  if (isEggMon(mon)) {
    const max = Math.max(1, Number(mon.eggStepsMax) || Number(mon.eggStepsLeft) || 1);
    const left = Math.max(0, Number(mon.eggStepsLeft) || 0);
    const pct = Math.round(((max - left) / max) * 100);
    return el('div', { className: 'pk-mdv is-egg', dataset: { pkMonDetail: '1', pkEgg: '1' } }, [
      el('div', { className: 'pk-mdv-egg' }, [
        el('div', { className: 'pk-mdv-sprite is-egg' }, [fluidSprite(monSprite(db, mon, 'front', 96), 'pk-mdv-big')]),
        el('strong', { className: 'pk-mdv-name', text: '알' }),
        whereKo ? el('span', { className: 'pk-xs pk-muted', text: whereKo }) : null,
        el('p', { className: 'pk-mdv-egg-line', dataset: { pkEggLine: '1' }, text: eggHatchLine(mon) }),
        el('div', { className: 'pk-mdv-egg-bar', role: 'img', 'aria-label': `부화 진행 ${pct}%` }, [
          el('span', { style: { width: `${pct}%` } }),
        ]),
        el('span', { className: 'pk-xs pk-muted', text: '배틀하거나 도로를 이동하면 조금씩 부화에 가까워져요.' }),
      ]),
    ]);
  }

  const sp = getSpecies(db, monKey(mon));
  const abilitySlug = mon.ability || sp?.abilities?.[0] || null;
  const ability = getAbility(db, abilitySlug);
  const editable = canEdit && Boolean(loc) && loc.area !== 'bank';
  const refuse = (reason) => onRefuse?.(reason || '지금은 할 수 없어요.');
  const big = fluidSprite(monSprite(db, mon, 'front', 96), 'pk-mdv-big');
  if (big instanceof HTMLImageElement) big.decoding = 'sync';

  const exp = calcExpProgress(db, mon);
  const { cur, max, pct } = monHp(mon);
  const happy = Math.max(0, Math.min(255, Number(mon.happiness ?? sp?.baseHappiness ?? 70)));

  const marks = el('div', { className: 'pk-mdv-marks', role: 'group', 'aria-label': '마킹' }, MARK_GLYPHS.map((g, i) => el('button', {
    type: 'button',
    className: `pk-mdv-mark ${mon.markings?.[i] === true ? 'is-on' : ''}`,
    disabled: !editable,
    'aria-pressed': String(mon.markings?.[i] === true),
    'aria-label': `${MARK_KO[i]} 마킹`,
    dataset: { pkDetailMark: i },
    text: g,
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
  })));

  const held = heldItemOf(db, mon);
  const bagItems = editable && giving ? holdableBagItems(db, rs) : [];
  const heldBox = el('div', { className: 'pk-mdv-held', dataset: { pkDetailHeld: held?.slug || '' } }, [
    el('div', { className: 'pk-mdv-held-row' }, [
      held ? itemImg(held, 26) : iconBagPlaceholder(20),
      el('div', { className: 'pk-mdv-held-text' }, [
        el('strong', { text: held ? held.nameKo : '지닌 도구 없음' }),
        el('span', { className: 'pk-xs pk-muted', text: held?.effectKo || '가방의 지닌 도구·열매를 지니게 할 수 있어요.' }),
      ]),
      editable && held ? el('button', {
        type: 'button',
        className: 'pk-btn pk-btn-sm',
        dataset: { pkDetail: 'take-item' },
        text: '빼기',
        onClick: () => {
          const res = takeHeldItem(rs, loc, { devMode });
          if (!res.ok) {
            refuse(res.reason);
            return;
          }
          onEdited?.(`${withJosa(getItem(db, res.itemId)?.nameKo || res.itemId, '을', '를')} 가방에 넣었어요.`);
        },
      }) : null,
      editable ? el('button', {
        type: 'button',
        className: `pk-btn pk-btn-sm ${giving ? '' : 'pk-btn-primary'}`,
        'aria-expanded': String(Boolean(giving)),
        dataset: { pkDetail: 'give-item' },
        text: giving ? '닫기' : (held ? '바꾸기' : '주기'),
        onClick: () => onToggleGiving?.(),
      }) : null,
    ]),
    editable && giving ? el('div', { className: 'pk-mdv-bag' }, bagItems.length
      ? bagItems.map(({ slug, cnt, item }) => el('button', {
        type: 'button',
        className: 'pk-mdv-bagrow',
        title: item.effectKo || '',
        dataset: { pkDetailGive: slug },
        onClick: () => {
          const res = giveHeldItem(rs, loc, slug, { devMode });
          if (!res.ok) {
            refuse(res.reason);
            return;
          }
          onToggleGiving?.(false);
          onEdited?.(`${monName(db, mon)}에게 ${withJosa(item.nameKo, '을', '를')} 지니게 했어요.`);
        },
      }, [itemImg(item, 20), el('span', { text: item.nameKo }), el('span', { className: 'pk-muted', text: `×${cnt}` })]))
      : [el('div', { className: 'pk-xs pk-muted', style: { padding: '6px' }, text: '가방에 지니게 할 도구가 없어요.' })]) : null,
  ]);

  // 기술 떠올리기: any level-up move up to now, free, right where the moves are.
  const pastMoves = editable ? getLearnablePastMoves(db, mon) : [];
  const swapping = reminding?.slug ? pastMoves.find((m) => m.slug === reminding.slug) : null;
  const remind = (slug, replaceIdx) => {
    const res = remindMove(db, rs, loc, slug, replaceIdx, { payWith: 'free' });
    if (!res.ok) {
      refuse(res.reason);
      return;
    }
    onReminding?.({});
    onEdited?.(res.msg);
  };
  const moveChoice = (slug, note, data, onClick) => {
    const info = getMove(db, slug);
    return el('button', { type: 'button', className: 'pk-fac-move', title: info?.descKo || '', dataset: data, onClick }, [
      typeIcon(db, info?.type),
      el('span', { className: 'pk-fac-move-name', text: info?.nameKo || slug }),
      el('span', { className: 'pk-xs pk-muted', text: note(info) }),
    ]);
  };
  const remindBox = editable ? el('div', { className: 'pk-mdv-remind' }, [
    el('button', {
      type: 'button',
      className: 'pk-btn pk-btn-sm',
      disabled: !pastMoves.length && !reminding,
      'aria-expanded': String(Boolean(reminding)),
      dataset: { pkDetail: 'remind' },
      text: reminding ? '닫기' : pastMoves.length ? '기술 떠올리기' : '떠올릴 기술 없음',
      onClick: () => onReminding?.(reminding ? null : {}),
    }),
    swapping ? el('div', { className: 'pk-row-between pk-xs' }, [
      el('strong', { text: `${swapping.nameKo} 대신 잊을 기술` }),
      el('button', { type: 'button', className: 'pk-btn pk-btn-sm', text: '다시 고르기', onClick: () => onReminding?.({}) }),
    ]) : null,
    swapping ? el('div', { className: 'pk-fac-moves' }, mon.moves.map((mv, i) => moveChoice(mv.slug, () => '잊고 배우기', { pkForget: i },
      () => remind(swapping.slug, i)))) : null,
    reminding && !swapping ? el('div', { className: 'pk-fac-moves' }, pastMoves.length
      ? pastMoves.map((m) => moveChoice(m.slug, (info) => `${m.level ? `Lv.${m.level}` : '진화 기술'} · ${CATEGORY_KO[info?.category] || '-'} · 위력 ${info?.power ?? '-'}`, { pkRemind: m.slug },
        () => ((mon.moves || []).length < 4 ? remind(m.slug, null) : onReminding?.({ slug: m.slug }))))
      : [el('span', { className: 'pk-xs pk-muted', text: '떠올릴 수 있는 기술을 모두 알고 있어요.' })]) : null,
  ]) : null;

  const canDrag = editable && (mon.moves || []).length > 1;
  return el('div', { className: 'pk-mdv', dataset: { pkMonDetail: '1' } }, [
    el('div', { className: 'pk-mdv-top' }, [
      el('div', { className: 'pk-mdv-sprite' }, [big]),
      el('div', { className: 'pk-mdv-id' }, [
        el('span', { className: 'pk-xs pk-muted', text: [sp?.dexId ? `전국 No.${String(sp.dexId).padStart(3, '0')}` : '', whereKo].filter(Boolean).join(' · ') }),
        el('div', { className: 'pk-row', style: { gap: '5px', flexWrap: 'nowrap', minWidth: '0' } }, [
          el('strong', { className: 'pk-mdv-name' }, [monName(db, mon), shinyStar(mon)]),
          genderBadge(mon.gender),
          el('span', { className: 'pk-pill', text: lvText(mon) }),
          statusPill(mon.status),
        ]),
        el('div', { className: 'pk-row', style: { gap: '4px' } }, (sp?.types || []).map((t) => typeBadge(db, t))),
        el('div', { className: 'pk-mdv-meters' }, [
          el('div', { className: 'pk-mdv-meter' }, [
            el('span', { className: 'pk-mdv-meter-k', text: 'HP' }),
            el('div', { className: 'pk-hp-track' }, [el('div', { className: `pk-hp-fill ${hpFillClass(pct)}`, style: { width: `${pct}%` } })]),
            el('span', { className: 'pk-mdv-meter-v', text: `${cur}/${max}` }),
          ]),
          el('div', { className: 'pk-mdv-meter', dataset: { pkDetail: 'exp' } }, [
            el('span', { className: 'pk-mdv-meter-k', text: 'EXP' }),
            el('div', { className: 'pk-bar-track' }, [el('div', { className: 'pk-bar-fill pk-exp-fill', style: { width: `${exp.pct}%` } })]),
            el('span', { className: 'pk-mdv-meter-v', text: exp.isMax ? 'MAX' : `다음 Lv.까지 ${Math.max(0, exp.need - exp.cur).toLocaleString('ko-KR')}` }),
          ]),
        ]),
      ]),
    ]),
    el('div', { className: 'pk-mdv-facts' }, [
      el('div', { className: 'pk-mdv-fact' }, [el('span', { text: '성격' }), el('strong', { text: formatNature(db, statNature(mon)) }),
        mon.mint ? el('small', { className: 'pk-muted', text: `민트 효과 · 원래 성격 ${getNatureObj(db, mon.nature)?.name_ko || '-'}` }) : null]),
      el('div', { className: 'pk-mdv-fact' }, [el('span', { text: '친밀도' }), el('strong', { text: `${happy} / 255` })]),
      el('div', { className: 'pk-mdv-fact is-wide', dataset: { pkDetail: 'ability' } }, [
        el('span', { text: '특성' }),
        el('strong', { text: ability?.nameKo || abilitySlug || '-' }),
        el('small', { className: 'pk-muted', text: ability?.descKo || '' }),
      ]),
      el('div', { className: 'pk-mdv-fact is-wide' }, [
        el('span', { text: '마킹' }),
        marks,
      ]),
      ribbonFact(rs, mon),
      el('div', { className: 'pk-mdv-fact is-wide' }, [
        el('span', { text: '만난 곳' }),
        el('strong', { text: `${mon.metLocation || regionNameKo(mon.originRegion || rs?.regionId || 'sinnoh')}${mon.metLevel ? ` (Lv.${mon.metLevel})` : ''}` }),
      ]),
    ]),
    heldBox,
    ivEvTable(db, mon),
    el('div', { className: 'pk-row-between pk-xs' }, [
      el('strong', { text: '기술' }),
      canDrag ? el('span', { className: 'pk-muted', text: '⋮⋮ 끌어서 순서 바꾸기 · 배틀 기술 순서도 함께 바뀌어요' }) : null,
    ]),
    moveList(db, mon, { canDrag, variant: 'detail' }),
    remindBox,
  ]);
}

/**
 * Mounts the shared detail as a full-height layer on the modal backdrop (party modal / PC alike), so a short
 * modal never squeezes it. The opener keeps a handle: `open(mon)`, `close()`, `paint()` (after any outside
 * change), `card()` (scroller for drags), `notice(text, bad)` (message shown above the layer).
 */
export function createDetailLayer(db, regionState, root, { locate, whereOf, devMode = false, onChange, onClosed } = {}) {
  let mon = null;
  let layer = null;
  let layerNotice = null;
  let giving = false;
  let reminding = null; // null = closed, {} = list open, { slug } = picking the move to forget

  function close() {
    const was = Boolean(layer);
    mon = null;
    giving = false;
    reminding = null;
    const active = document.activeElement;
    if (layer && active && layer.contains(active)) active.blur?.();
    layer?.remove();
    layer = null;
    layerNotice = null;
    if (was) onClosed?.();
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
        className: 'pk-pcx-confirm pk-pcx-layer pk-pkd-layer',
        role: 'dialog',
        'aria-modal': 'true',
        'aria-label': '포켓몬 상세',
        dataset: { pkPcLayer: 'detail', pkDetailLayer: '1' },
        onClick: (e) => {
          if (e.target === layer) close();
        },
      });
      layerNotice = createNotice(layer);
      root.appendChild(layer);
    }
    const next = el('div', { className: 'pk-pcx-layer-card' }, [
      el('div', { className: 'pk-row-between' }, [
        el('strong', { text: '상세 보기' }),
        el('button', {
          type: 'button',
          className: 'pk-btn pk-btn-sm',
          dataset: { pkPc: 'detail-close', pkDetail: 'close' },
          text: '닫기',
          onClick: close,
        }),
      ]),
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
        onEdited: (msg, { repaint = true } = {}) => {
          onChange?.();
          if (msg) layerNotice?.(msg);
          if (repaint) paint();
        },
        onRefuse: (reason) => layerNotice?.(reason, true),
      }),
    ]);
    if (oldCard) oldCard.replaceWith(next);
    else layer.prepend(next);
    next.scrollTop = keep;
  }

  return {
    open(next, { remind = false } = {}) {
      mon = next;
      giving = false;
      reminding = remind ? {} : null;
      paint();
      if (remind) layer?.querySelector('.pk-mdv-remind')?.scrollIntoView({ block: 'start' });
    },
    close,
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
