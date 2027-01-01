// The party screen: the field modal with its command menu, and the battle switch picker.

import { planQuickHeal, withJosa } from '../engine/story.mjs';
import {
  attachDrag,
  createNotice,
  eggHatchLine,
  el,
  fluidSprite,
  getParty,
  getItem,
  getSpecies,
  heldItemOf,
  isEggMon,
  lvText,
  makeImg,
  menuFastAnim,
  monHp,
  monKey,
  monName,
  monSprite,
  shakeNode,
} from './menu_kit.mjs';
import { dragonIn, formsOf } from '../engine/form_change.mjs';
import { formOf, hasKeystone, megaFormFor } from '../engine/mega.mjs';
import { battleItemBlock, battleItemMoves } from '../engine/battle.mjs';
import { createPtModal, ptButton, monStatus, openPtMenu, ptBall, ptGender, ptHead, ptHoldMark, ptMenu, ptRound, ptSay, ptShiny, ptStatus } from './pt_kit.mjs';
import { beginMoveDrag, acceptsMoveDrop, createDetailLayer, renderPokemonDetail } from './pt_detail.mjs';

const PARTY_SIZE = 6;

/** Name shown for a party slot; an egg never tells its species. */
const slotName = (db, mon) => (isEggMon(mon) ? '알' : monName(db, mon));

// Cards are rebuilt after each change: decode synchronously so the cached sprites never blink.
function partyIcon(db, mon) {
  // The menu icon has one colouring in the original too: the star tells a shiny one.
  const form = formOf(db, mon); // only the battle's own copy of a Pokémon ever wears one
  const node = form ? makeImg(form.sprites.front, '', { size: 32, pixel: true }) : monSprite(db, isEggMon(mon) ? mon : { ...mon, shiny: false }, 'box', 32);
  if (node instanceof HTMLImageElement) {
    node.decoding = 'sync';
    node.alt = '';
  }
  return fluidSprite(node, 'pk-ptc-icon');
}

/** The HP frame of the original with its two-tone gauge, and `cur / max` below it. */
function hpGauge(mon) {
  const { cur, max, pct } = monHp(mon);
  const tone = pct > 50 ? 'high' : pct > 20 ? 'mid' : 'low';
  return [
    el('span', { className: 'pk-ptc-hp', role: 'img', 'aria-label': `HP ${cur} / ${max}`, dataset: { pkHpTone: tone } }, [
      el('i', { style: { width: `${cur > 0 ? Math.max(2, pct) : 0}%` } }),
    ]),
    el('span', { className: 'pk-pt-hp-n', text: `${cur} / ${max}` }),
  ];
}

/** Long names shrink to stay in the name window of the slot (about six letters wide). */
const nameLen = (name) => [...name].reduce((n, ch) => n + (ch.charCodeAt(0) < 128 ? 0.55 : 1), 0);
const nameFit = (name) => Math.max(0.62, Math.min(1, 6 / nameLen(name)));

/**
 * `로토무(프로스트로토무)`: the form stays in one piece, so a line only breaks before its bracket. A nickname is left as it is.
 * `--form-len` / `--form-n` (its width in letters, its letters) let a narrow slot draw the letters closer together.
 */
function nameParts(db, mon, name) {
  const base = getSpecies(db, monKey(mon))?.nameKo;
  const form = base && name.startsWith(`${base}(`) && name.endsWith(')') ? name.slice(base.length) : '';
  if (!form) return [name];
  const node = el('span', { className: 'pk-ptc-form', text: form });
  node.style.setProperty('--form-len', String(nameLen(form)));
  node.style.setProperty('--form-n', String([...form].length));
  return [base, node];
}

/**
 * One slot of the 2-column party board, laid out on the 128 × 48 grid of the original: round-sided for the lead,
 * cut corner for the others, striped when empty. `tag` / `props` make it a button or a drag card; `open` opens the
 * ball and bounces the icon; `out` marks the Pokémon in battle (its plate is the bright one).
 */
export function partyCard(db, mon, { idx = 0, tag = 'div', cls = '', open = false, out = false, grip = false, keystone = false, props = {} } = {}) {
  const shape = idx === 0 ? 'is-lead' : '';
  const plate = el('span', { className: 'pk-ptc-plate', 'aria-hidden': 'true' });
  if (!mon) return el('div', { className: `pk-ptc is-empty ${cls}`, 'aria-label': '빈 칸' }, [plate]);
  const egg = isEggMon(mon);
  const { cur, max } = monHp(mon);
  const fainted = !egg && monStatus(mon) === 'fnt';
  const held = egg ? null : heldItemOf(db, mon);
  const mega = keystone && !egg && Boolean(megaFormFor(db, mon));
  const status = egg ? null : ptStatus(monStatus(mon));
  const name = slotName(db, mon);
  const label = el('strong', {}, egg ? [name] : nameParts(db, mon, name));
  // Kyurem with a dragon in it: which one, under its name (outside <strong> so the name text stays pure).
  const within = egg ? null : getSpecies(db, dragonIn(mon.key));
  const fused = within ? el('small', { className: 'pk-ptc-fused', text: `${withJosa(within.nameKo, '과', '와')} 합체함` }) : null;
  label.style.setProperty('--fit', String(nameFit(name)));
  label.style.setProperty('--len', String(nameLen(name)));
  return el(tag, {
    'aria-label': [name, fused?.textContent, egg ? null : `${lvText(mon)}, HP ${cur} / ${max}`, status?.textContent, out ? '배틀 중' : null, mega ? '메가진화할 수 있어요' : null].filter(Boolean).join(', '),
    ...props,
    className: `pk-ptc ${shape} ${fainted ? 'is-fainted' : ''} ${egg ? 'is-egg' : ''} ${open ? 'is-open' : ''} ${out ? 'is-out' : ''} ${within ? 'is-fused' : ''} ${cls}`,
  }, [
    plate,
    el('span', {
      className: 'pk-ptc-mon',
      title: grip ? '끌어서 순서 바꾸기' : null,
      dataset: { pkGrip: grip ? '1' : null },
    }, [ptBall(open), partyIcon(db, mon), held ? ptHoldMark(held, { mega }) : null]),
    el('span', { className: 'pk-ptc-name' }, [
      label,
      egg ? null : ptGender(mon),
      egg ? null : ptShiny(mon),
    ]),
    fused,
    // As in the original, a status badge takes the place of the level.
    status || (egg ? el('span', { className: 'pk-ptc-egg' }, eggHatchLine(mon).split(/(?<=[!?.] )/).map((text) => el('span', { text }))) : el('span', { className: 'pk-ptc-lv', text: lvText(mon) })),
    ...(egg ? [] : hpGauge(mon)),
  ]);
}

export function renderParty(db, regionState, { onReorder, onReorderMoves, onChange, onQuickHeal, onForm, payRename, payItem, devMode = false, onClose } = {}) {
  const party = getParty(regionState);
  const canDrag = party.length > 1 && typeof onReorder === 'function';
  let picked = null; // the Pokémon whose command menu is open
  let healing = false; // the quick heal of the whole party has told what it takes and waits for the answer
  let swapping = false; // `picked` waits for the slot to trade places with

  const board = el('div', { className: 'pk-ptx-grid', role: 'group', 'aria-label': '지닌 포켓몬' });
  const desk = el('div', { className: 'pk-ptp-desk' });

  const { backdrop, panel: modalPanel, body: modalBody, close } = createPtModal({
    name: 'party',
    title: '포켓몬',
    subtitle: `${party.length} / ${PARTY_SIZE}`,
    size: 'pk-modal-lg',
    cls: 'pk-ptp',
    onClose,
    bodyChildren: [el('div', { className: 'pk-ptx' }, [board])],
    footChildren: [desk],
  });
  modalBody.classList.add('pk-pt-scroll');
  const panelNotice = createNotice(modalPanel);
  const notice = (text, bad = false) => (detail.isOpen ? detail.notice(text, bad) : panelNotice(text, bad));

  function choose(mon, { swap = false } = {}) {
    // The button pressed goes away with its menu: on to what opened it, or to what comes next.
    const next = !desk.contains(document.activeElement) ? ''
      : healing ? '[data-pk-party-heal]' : mon && !swap ? '.pk-ptp-cmd:not(:disabled)' : `[data-pk-idx="${party.indexOf(picked)}"]`;
    picked = mon;
    swapping = Boolean(mon) && swap;
    healing = false;
    paint();
    if (next) (desk.querySelector(next) || board.querySelector(next))?.focus({ preventScroll: true });
  }

  /** The traded slots come back in from their own side of the screen, as in the original. */
  function slideIn(...slots) {
    if (menuFastAnim()) return;
    for (const idx of slots) {
      board.children[idx]?.animate?.(
        [{ transform: `translateX(${idx % 2 ? 104 : -104}%)` }, { transform: 'none' }],
        { duration: 220, easing: 'steps(11, end)' },
      );
    }
  }

  /** Trades two slots and saves; false when refused. */
  function trade(from, to) {
    const res = onReorder(from, to);
    if (!res?.ok) {
      notice(res?.reason || '순서를 바꿀 수 없어요.', true);
      return false;
    }
    if (to === 0 || from === 0) notice(`${withJosa(slotName(db, party[0]), '이', '가')} 선두가 되었어요!`);
    choose(null);
    return true;
  }

  function pressCard(idx) {
    const mon = party[idx];
    if (swapping && mon !== picked) {
      const from = party.indexOf(picked);
      if (trade(from, idx)) slideIn(from, idx);
    }
    else choose(mon === picked ? null : mon);
  }

  function paintBoard() {
    const focused = board.contains(document.activeElement) ? document.activeElement.dataset.pkIdx : null;
    board.replaceChildren(...Array.from({ length: PARTY_SIZE }, (_, idx) => {
      const mon = party[idx];
      const on = Boolean(mon) && mon === picked;
      return partyCard(db, mon, {
        idx,
        open: on,
        grip: canDrag,
        keystone: hasKeystone(regionState),
        cls: `pk-party-card pk-ptx-card ${on ? (swapping ? 'is-swap' : 'is-picked') : ''}`,
        props: mon ? {
          role: 'button',
          tabindex: '0',
          'aria-pressed': String(on),
          dataset: { pkDropArea: 'party', pkIdx: idx, pkDrag: canDrag ? '1' : null, pkEgg: isEggMon(mon) ? '1' : null },
          onClick: () => pressCard(idx),
          onKeydown: (ev) => {
            if (ev.key !== 'Enter' && ev.key !== ' ') return;
            ev.preventDefault();
            pressCard(idx);
            if (picked && !swapping) desk.querySelector('.pk-ptp-cmd:not(:disabled)')?.focus({ preventScroll: true });
          },
        } : {},
      });
    }));
    if (focused != null) board.querySelector(`[data-pk-idx="${focused}"]`)?.focus({ preventScroll: true });
  }

  function commands(idx) {
    const mon = party[idx];
    return ptMenu(`${slotName(db, mon)} 메뉴`, [
      ['능력치를 본다', { dataset: { pkPartyDetail: idx }, onClick: () => detail.open(mon) }],
      ['순서를 바꾼다', { dataset: { pkPartyCmd: 'swap' }, disabled: !canDrag, onClick: () => choose(mon, { swap: true }) }],
      ['지닌 물건', { dataset: { pkPartyCmd: 'item' }, disabled: isEggMon(mon), onClick: () => detail.open(mon, { giving: true }) }],
      formTool(mon) ? ['모습 바꾸기', { dataset: { pkPartyCmd: 'form' }, onClick: () => onForm(formTool(mon), mon) }] : null,
      ['그만두다', { dataset: { pkPartyCmd: 'cancel' }, onClick: () => choose(null) }],
    ], { cls: formTool(mon) ? 'is-five' : '' });
  }

  /** The tool of the bag that turns `mon` into another form ('' = it has one form only, or the tool is not here). */
  function formTool(mon) {
    const slug = typeof onForm === 'function' ? formsOf(db, mon)[1]?.item : '';
    return slug && (devMode || regionState.bag?.[slug] > 0) ? slug : '';
  }

  // --- quick heal (9세대의 자동 회복) ------------------------------------------

  const all = () => party.map((_, i) => i);
  /** Two kinds by name; of more the number, so that seven kinds still fit the message window of a phone. */
  const usesKo = (uses, max = 2) => uses.slice(0, uses.length > max ? max : undefined).map(({ slug, qty }) => `${getItem(db, slug)?.nameKo || slug} ${qty}개`).join(', ')
    + (uses.length > max ? ` 등 모두 ${uses.reduce((n, u) => n + u.qty, 0)}개` : '');
  const inBattle = () => Boolean(regionState.activeBattle && !regionState.activeBattle.outcome);

  function heal(idxs) {
    const res = onQuickHeal(idxs);
    healing = false;
    if (!res.ok) notice(res.msg, true);
    else {
      const who = idxs.length === 1 ? slotName(db, party[idxs[0]]) : '파티';
      notice(`${withJosa(usesKo(res.uses), '으로', '로')} ${withJosa(who, '을', '를')} 회복했어요.${res.short ? ' 상처약이 모자라 다 채우지는 못했어요.' : ''}`);
    }
    paint();
    board.querySelector(`[data-pk-idx="${picked ? party.indexOf(picked) : 0}"]`)?.focus({ preventScroll: true });
  }

  /** Over the message window, always in the same place: one Pokémon at once, the whole party after telling what it takes. */
  function healButton() {
    if (typeof onQuickHeal !== 'function' || inBattle()) return null;
    const idxs = picked ? [party.indexOf(picked)] : all();
    const plan = planQuickHeal(db, regionState, idxs);
    if (!plan.hurt) return null;
    return ptButton(!plan.steps.length ? '쓸 상처약이 없어요' : picked ? '상처약으로 회복' : '파티 모두 회복', {
      tone: 'mint',
      cls: 'pk-ptx-heal',
      disabled: !plan.steps.length,
      title: plan.steps.length ? `${usesKo(plan.uses, 9)} 사용` : null,
      dataset: { pkPartyHeal: picked ? 'one' : 'all' },
      onClick: () => {
        if (picked) heal(idxs);
        else {
          healing = true;
          paintDesk();
          desk.querySelector('.pk-ptp-cmd')?.focus({ preventScroll: true });
        }
      },
    });
  }

  const deskSay = (text) => el('div', { className: 'pk-ptx-ask' }, [swapping || healing ? null : healButton(), ptSay(text)]);

  function healAsk() {
    const plan = planQuickHeal(db, regionState, all());
    const left = party.some((m) => m && !isEggMon(m) && monStatus(m));
    return `${withJosa(usesKo(plan.uses), '을', '를')} 쓸까요?${plan.short ? ' 다 채우기에는 모자라요.' : ''}${left ? ' 기절과 상태 이상은 그대로예요.' : ''}`;
  }

  function paintDesk() {
    desk.classList.toggle('is-heal', healing);
    if (healing) {
      desk.replaceChildren(deskSay(healAsk()), ptMenu('파티 모두 회복', [
        ['회복한다', { dataset: { pkPartyCmd: 'heal' }, onClick: () => heal(all()) }],
        ['그만두다', { dataset: { pkPartyCmd: 'heal-cancel' }, onClick: () => choose(null) }],
      ]));
    } else if (!picked) {
      desk.replaceChildren(
        deskSay(party.length ? '포켓몬을 선택해 주세요.' : '파티에 포켓몬이 없어요.'),
        ptRound('돌아가기', { onClick: close }),
      );
    } else if (swapping) {
      desk.replaceChildren(
        deskSay('누구와 자리를 바꿀까요?'),
        ptRound('돌아가기', { dataset: { pkPartyCmd: 'swap-cancel' }, onClick: () => choose(picked) }),
      );
    } else {
      desk.replaceChildren(deskSay(`${withJosa(slotName(db, picked), '을', '를')} 어떻게 할까요?`), commands(party.indexOf(picked)));
    }
  }

  function paint() {
    if (picked && !party.includes(picked)) {
      picked = null;
      swapping = false;
    }
    paintBoard();
    paintDesk();
  }

  const detail = createDetailLayer(db, regionState, backdrop, {
    devMode,
    payRename,
    payItem,
    locate: (mon) => {
      const idx = party.indexOf(mon);
      return idx >= 0 ? { area: 'party', idx } : null;
    },
    whereOf: (loc) => `파티 ${loc.idx + 1}번`,
    onChange: () => {
      onChange?.();
      paint();
    },
    onClosed: () => choose(null),
  });
  paint();

  const dnd = attachDrag(backdrop, {
    scroller: () => detail.card() || modalBody,
    begin(node) {
      const moveDrag = beginMoveDrag(db, node);
      if (moveDrag !== undefined) return moveDrag;
      const mon = party[Number(node.dataset.pkIdx)];
      return mon ? { data: { kind: 'mon', mon }, ghost: [fluidSprite(partyIcon(db, mon), 'pk-drag-sprite')] } : null;
    },
    accepts: (data, area) => (data.kind === 'move' ? acceptsMoveDrop(data, area) : area.dataset.pkDropArea === 'party'),
    drop(data, area, node) {
      const { mon } = data;
      const from = party.indexOf(mon);
      if (data.kind === 'move') {
        if (from < 0 || !acceptsMoveDrop(data, area)) return false;
        const res = onReorderMoves?.(from, data.idx, Number(area.dataset.pkMove));
        if (!res?.ok) {
          notice(res?.reason || '기술 순서를 바꿀 수 없어요.', true);
          shakeNode(node);
          return false;
        }
        notice(`${monName(db, mon)}의 기술 순서를 바꿨어요.`);
        detail.paint();
        return true;
      }
      if (area.dataset.pkDropArea !== 'party') return false;
      const to = Number(area.dataset.pkIdx);
      return from >= 0 && from !== to && trade(from, to);
    },
  });
  backdrop.pkEscape = () => {
    if (dnd.cancel()) return true;
    if (detail.isOpen) {
      detail.escape();
      return true;
    }
    if (!picked && !healing) return false;
    choose(swapping ? picked : null);
    return true;
  };
  return backdrop;
}

/**
 * The party board inside the battle controls: the same six slots, short enough for the page to stay on one screen.
 * Switching: a slot opens the 교체한다 / 능력치를 본다 / 그만두다 window beside it; a forced switch has no way back.
 * With `item` (its data + `battle`): a tap uses the item on that Pokémon, after a window with its moves when the item
 * refills only one of them. `extra` = a control in the head line. Every line — refusals too — goes to `onSay` (the dialogue box above; '' = the question again).
 */
export function renderPartyPicker(db, party, { battle, item = null, activeIdx = -1, forced = false, busy = false, keystone = false, extra = null, onPick, onDetail, onBack, onSay } = {}) {
  let menu = null;
  const say = (text = '') => onSay?.(text);
  const board = el('div', { className: 'pk-ptx-grid', role: 'group', 'aria-label': item ? '도구를 쓸 포켓몬' : '교체할 포켓몬' });

  function whyNot(idx) {
    const mon = party[idx];
    const name = slotName(db, mon);
    if (item) return battleItemBlock(db, battle, item.slug, idx);
    if (isEggMon(mon)) return '알은 싸울 수 없어요!';
    if (monStatus(mon) === 'fnt') return `${withJosa(name, '은', '는')} 싸울 힘이 남아 있지 않아요!`;
    if (idx === activeIdx) return `${withJosa(name, '은', '는')} 이미 나와 있어요!`;
    return '';
  }

  function mark(idx) {
    [...board.children].forEach((node, i) => {
      node.classList.toggle('is-picked', i === idx);
      node.classList.toggle('is-open', i === idx);
      node.querySelector('.pk-pt-ball')?.classList.toggle('is-open', i === idx);
      if (node.matches('button')) node.setAttribute('aria-expanded', String(i === idx));
    });
  }

  function openMenu(idx, rows) {
    mark(idx);
    menu = openPtMenu({
      host: panel,
      anchor: board.children[idx],
      label: `${slotName(db, party[idx])} 메뉴`,
      rows,
      onClose: () => {
        menu = null;
        mark(-1);
      },
    });
  }

  const cancel = ['그만두다', { dataset: { pkBattleCmd: 'cancel' }, onClick: () => say() }];

  function press(idx) {
    const mon = party[idx];
    const why = whyNot(idx);
    if (item) {
      if (why) {
        say(why);
        return;
      }
      const low = battleItemMoves(item, mon);
      if (!low.length) {
        onPick?.(idx);
        return;
      }
      say(`${slotName(db, mon)}의 어느 기술에 쓸까요?`);
      openMenu(idx, [...low.map((m) => [`${db.moves[mon.moves[m].slug]?.nameKo || '기술'} ${mon.moves[m].pp}/${mon.moves[m].maxPp}`,
        { dataset: { pkBattleMove: m }, onClick: () => onPick?.(idx, m) }]), cancel]);
      return;
    }
    say(`${withJosa(slotName(db, mon), '을', '를')} 어떻게 할까요?`);
    openMenu(idx, [
      ['교체한다', { disabled: busy, dataset: { pkBattleCmd: 'switch' }, onClick: () => (why ? say(why) : onPick?.(idx)) }],
      ['능력치를 본다', { dataset: { pkBattleCmd: 'detail' }, onClick: () => { say(); onDetail?.(mon); } }],
      cancel,
    ]);
  }

  board.append(...Array.from({ length: PARTY_SIZE }, (_, idx) => {
    const mon = party[idx];
    if (!mon) return partyCard(db, null, { idx });
    return partyCard(db, mon, {
      idx,
      tag: 'button',
      out: idx === activeIdx,
      keystone,
      cls: 'pk-party-btn',
      props: { type: 'button', disabled: busy, 'aria-haspopup': item ? null : 'true', dataset: { pkIdx: idx }, onClick: () => press(idx) },
    });
  }));

  const panel = el('div', {
    className: 'pk-subctrl pk-pt pk-ptb',
    dataset: { pkBattleParty: item ? 'item' : forced ? 'forced' : 'free' },
    onKeydown: (ev) => {
      if (ev.key !== 'Escape' || !menu) return;
      ev.preventDefault();
      ev.stopPropagation();
      menu.close();
      say();
    },
  }, [
    ptHead(item ? item.nameKo : '포켓몬', { extra, onBack: forced ? null : onBack }),
    el('div', { className: 'pk-ptx' }, [board]),
  ]);
  return panel;
}

/** `능력치를 본다` during a battle: the shared detail, read only. */
export function renderBattleDetail(db, regionState, mon, { onClose } = {}) {
  const { backdrop, body } = createPtModal({ name: 'mon-detail', title: slotName(db, mon), subtitle: isEggMon(mon) ? '' : lvText(mon), size: 'pk-modal-lg', onClose });
  body.classList.add('pk-pt-scroll');
  body.append(renderPokemonDetail(db, regionState, mon, { canEdit: false }));
  return backdrop;
}
