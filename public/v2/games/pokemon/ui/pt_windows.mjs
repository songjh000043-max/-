// The story and system windows: starter, town map, new move, evolution, Hall of Fame, spray, save choice, guide, DEV.
// All stand on the slate floor with white boxes under blue head lines (pt_windows_style.mjs, parts from pt_kit.mjs).
import { clockHour, dayPart, hourNow } from '../engine/clock.mjs';
import { withJosa } from '../engine/josa.mjs';
import { syncRivalName } from '../engine/story.mjs';
import { playerArt, professorKo, regionIdOf, regionOf, regionRule, textOf } from '../engine/region.mjs';
import { createPkSwitch } from './stage.mjs';
import { createTownMapView } from './town_map.mjs';
import {
  STAT_META, el, getItem, getMove, getParty, getPlayerGender, getPlayerName, getRules, getSpecies, getSpeciesMap,
  isHmUnlocked, itemImg, lvText, makeImg, monName, monSprite, normalizeMoves, regionNameKo, toSet, trainerImg,
  backInView,
} from './menu_kit.mjs';
import { playLearn } from './pt_learn.mjs';
import { createPtModal, openPtMenu, ptButton, ptCategory, ptGauge, ptMenu, ptRound, ptShiny, ptType } from './pt_kit.mjs';

const winModal = ({ cls = '', ...options }) => createPtModal({ ...options, cls: `pk-win ${cls}` });

/** White box with a blue head line. `note` stands on the right of the line. */
const winBox = (title, children, { note = '', cls = '', dataset } = {}) => el('section', { className: `pk-win-box ${cls}`.trim(), dataset }, [
  title ? el('div', { className: 'pk-win-bar' }, [el('h3', { text: title }), note ? el('span', { text: note }) : null]) : null,
  el('div', { className: 'pk-win-in' }, children),
]);

/** Someone (or something) with a line to say, in the double-bordered window. */
const winSay = (pic, children) => el('div', { className: 'pk-win-say pk-pt-win' }, [pic, el('div', {}, children)]);

const winRow = (label, value) => el('div', { className: 'pk-win-row' }, [el('span', { text: label }), el('strong', { text: value })]);

// ---------------------------------------------------------------------------
// Starter
// ---------------------------------------------------------------------------

const STARTER_FLAVOR = {
  387: '단단한 등딱지로 든든하게 버텨요.',
  390: '몸이 가볍고, 진화하면 격투 기술도 잘 써요.',
  393: '물속이 특기예요. 끝까지 진화하면 강철 타입이 돼요.',
};

export function renderStarterPicker(db, { onPick, onClose } = {}) {
  const keys = (regionOf(db).starterIds || []).filter((key) => getSpecies(db, key));
  let selected = keys[0];
  const about = el('div');

  const plates = new Map(keys.map((key) => {
    const sp = getSpecies(db, key);
    return [key, el('button', {
      type: 'button',
      className: 'pk-win-plate pk-win-starter',
      dataset: { pkStarter: key },
      onClick: () => { selected = key; paint(); },
    }, [
      makeImg(sp.sprites?.front || `pokemon/front/${key}.png`, '', { size: 80, pixel: true }),
      el('strong', { text: sp.nameKo }),
      el('span', { className: 'pk-win-types' }, (sp.types || []).map((t) => ptType(db, t))),
    ])];
  }));

  function paint() {
    for (const [key, node] of plates) {
      node.classList.toggle('pk-pt-cursor', key === selected);
      node.classList.toggle('is-on', key === selected);
      node.setAttribute('aria-pressed', String(key === selected));
    }
    const sp = getSpecies(db, selected);
    about.replaceChildren(winBox(sp.nameKo, [
      el('p', { text: STARTER_FLAVOR[selected] || sp.flavorKo || '' }),
      el('div', { className: 'pk-win-stats' }, STAT_META.map(([id, label]) => {
        const value = Number(sp.baseStats?.[id] || 0);
        return el('div', {}, [el('span', { text: label }), ptGauge(value), el('strong', { text: String(value) })]);
      })),
    ]));
  }
  paint();

  return winModal({
    name: 'starter-picker',
    title: textOf(db, 'starterTitleKo'),
    size: 'pk-modal-md',
    allowClose: Boolean(onClose),
    onClose,
    bodyChildren: [
      winSay(trainerImg(regionOf(db).professor?.sprite, professorKo(db), 80), [el('strong', { text: '마음이 끌리는 포켓몬을 고르거라!' })]),
      el('div', { className: 'pk-win-starters', role: 'group', 'aria-label': '파트너 포켓몬' }, [...plates.values()]),
      about,
    ],
    footChildren: [ptButton('이 파트너와 모험 시작', { tone: 'main', onClick: () => onPick?.({ starterKey: selected }) })],
  }).backdrop;
}

// ---------------------------------------------------------------------------
// Town map / Fly
// ---------------------------------------------------------------------------

/** The town map for the stage (`createTownMapView`), from the save of its region. */
export function renderTownMap(db, regionState, { onFly, onLead, onWords, leads = [], swarm = null, currentMapId = null, playerGender = null, devMode = false, seasons = null } = {}) {
  const flyHm = (getRules(db).hms || []).find((h) => h.id === 'fly');
  const moveCost = devMode ? 0 : getRules(db).pointCosts?.fly ?? 0;
  const flyUnlocked = devMode || (flyHm ? isHmUnlocked(regionState, flyHm) : Boolean(regionState?.flyUnlocked));
  const visited = toSet(regionState?.visitedFlyIds || regionState?.visitedLocations || regionState?.visitedTowns || regionState?.unlockedFly);
  let currentId = String(regionState?.currentLocation || regionState?.currentFlyId || regionState?.flyId || '');
  if (!currentId && !devMode) {
    // Standing in a town hub counts as "here"; routes, gyms and dungeons stay flyable-to-town.
    const stageId = regionState?.currentStageId || regionState?.stageId;
    const stage = (db?.story?.stages || []).find((s) => s.id === stageId);
    if (stage?.type === 'town') currentId = String(stage.flyId || stage.unlockFly || '');
  }
  if (currentId) visited.add(currentId);

  const mapId = currentMapId
    || regionState?.currentFlyId
    || db?.world?.stageToMapId?.[regionState?.currentStageId || regionState?.stageId]
    || null;
  return createTownMapView({
    db,
    visited,
    currentId,
    currentMapId: mapId,
    playerGender: playerGender || getPlayerGender(regionState),
    flyUnlocked,
    flyCost: moveCost,
    devMode,
    onFly,
    leads,
    swarm,
    seasons,
    currentStageId: regionState?.currentFlyId ? '' : regionState?.stageId,
    onLead,
    onWords,
    pageOpen: (gate) => regionRule(db, regionState, gate),
    onInfo: () => syncRivalName(db, regionState),
  });
}

// ---------------------------------------------------------------------------
// New move
// ---------------------------------------------------------------------------

const moveFacts = (db, info, pp) => [
  el('span', { className: 'pk-win-move-top' }, [
    el('strong', { text: info?.nameKo || '???' }),
    info?.type ? ptType(db, info.type) : null,
    ptCategory(info?.category),
  ]),
  el('span', { className: 'pk-win-move-num' }, [
    ['위력', info?.power ?? '-'], ['명중', info?.accuracy ?? '-'], ['PP', pp],
  ].map(([label, value]) => el('span', {}, [`${label} `, el('b', { text: String(value) })]))),
  el('span', { className: 'pk-win-move-desc', text: info?.descKo || '' }),
];

/** Which move goes for the new one. Every way out without one (the button, ×, Escape) asks once more, as the games do. */
export function renderMoveLearnModal(db, mon, newMoveSlug, { onReplace, onSkip } = {}) {
  const newMove = getMove(db, newMoveSlug);
  const name = monName(db, mon);
  const known = normalizeMoves(db, mon);
  // The choice stands from the tap on: closing the window during the scene skips only the scene.
  let picked = false;
  const pick = async (idx) => {
    if (picked) return;
    picked = true;
    ask?.close();
    await playLearn(backdrop.querySelector('.pk-modal'), db, mon, { forgot: known[idx].slug, learned: newMoveSlug });
    onReplace?.(idx);
  };
  let ask = null;
  const skipBtn = ptRound('배우지 않기', { onClick: () => askSkip() });
  function askSkip() {
    ask?.close();
    ask = openPtMenu({
      host: panel,
      anchor: skipBtn,
      above: true,
      label: '배우지 않기',
      say: `정말 ${withJosa(newMove?.nameKo || newMoveSlug, '을', '를')} 배우지 않을까요?`,
      rows: [['배우지 않는다', { dataset: { pkLearnSkip: 'yes' }, onClick: () => onSkip?.() }], ['다시 고른다', { dataset: { pkLearnSkip: 'no' } }]],
      onClose: () => { ask = null; },
    });
    return true;
  }
  const { backdrop, panel } = winModal({
    name: 'move-learn',
    title: '기술 배우기',
    subtitle: `${name} · Lv.${mon?.level || 1}`,
    size: 'pk-modal-md',
    allowClose: true,
    beforeClose: () => !picked && askSkip(),
    onClose: () => backdrop.querySelector('.pk-learn')?.remove(),
    bodyChildren: [
      winSay(monSprite(db, mon, 'box', 64), [
        el('p', { text: `${withJosa(name, '은', '는')} 새로 ${withJosa(newMove?.nameKo || newMoveSlug, '을', '를')} 배우고 싶어 해요.` }),
        el('p', { text: '대신 잊을 기술을 골라 주세요.' }),
      ]),
      winBox('새로 배울 기술', [el('div', { className: 'pk-move-card is-new pk-win-move' }, moveFacts(db, newMove, newMove?.pp ?? '-'))]),
      el('div', { className: 'pk-win-grid', role: 'group', 'aria-label': '잊을 기술' }, known.map((m, idx) => el('button', {
        type: 'button',
        className: 'pk-win-plate pk-move-card is-pick pk-win-move',
        'aria-label': `${withJosa(m.info?.nameKo || m.slug, '을', '를')} 잊고 배우기`,
        onClick: () => pick(idx),
      }, moveFacts(db, m.info || { nameKo: m.slug }, `${m.pp}/${m.maxPp}`)))),
    ],
    footChildren: [skipBtn],
  });
  backdrop.pkEscape = () => Boolean(ask?.close());
  return backdrop;
}

// ---------------------------------------------------------------------------
// Evolution
// ---------------------------------------------------------------------------

function evoFastAnim() {
  const win = globalThis.window;
  if (!win) return true;
  if (win.__pkFastAnim) return true;
  try {
    return Boolean(win.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches);
  } catch {
    return false;
  }
}

// Each entry is how long one silhouette stays up before swapping to the other: the swaps accelerate.
// An odd number of swaps ends on the evolved form.
const EVO_PULSE_MS = [460, 400, 340, 290, 240, 200, 165, 135, 110, 95, 85, 80, 80];

/** Several evolutions are ready at once (Eevee): the player picks one or cancels. */
export function renderEvolutionChoice(db, mon, candidates, onChoose, onCancel) {
  return winModal({
    name: 'evolution-choice',
    title: '진화',
    subtitle: monName(db, mon),
    size: 'pk-modal-sm',
    allowClose: true,
    onClose: onCancel,
    bodyChildren: [
      winSay(monSprite(db, mon, 'box', 64), [el('p', { text: '어떤 모습으로 진화할까요?' })]),
      el('div', { className: 'pk-win-list' }, candidates.map(({ toKey, nameKo }) => el('button', {
        type: 'button',
        className: 'pk-win-plate pk-target-card pk-win-line',
        'aria-label': nameKo,
        onClick: () => onChoose(toKey),
      }, [
        monSprite(db, { ...mon, key: toKey }, 'box', 32),
        el('strong', { text: nameKo }),
        el('span', { className: 'pk-win-types' }, getSpecies(db, toKey).types.map((t) => ptType(db, t))),
      ]))),
    ],
    footChildren: [ptRound('진화 취소', { onClick: onCancel })],
  }).backdrop;
}

/**
 * DS (Gen 4) style evolution scene: sky-blue radial light stage, white glowing silhouettes that
 * swap faster and faster, a white flash, then the evolved Pokémon.
 * `onConfirm` applies the evolution (after the scene); `onCancel` stops it while it is still playing.
 * `applied`: it is already done and saved (an item, a speed run) and `mon` is how it looked before, so nothing here
 * can stop it: no cancel, no ×. `autoMs`: closes by itself that long after the end (nobody may be there to tap).
 */
export function renderEvolutionModal(db, mon, toKey, { onConfirm, onCancel, applied = false, autoMs = 0 } = {}) {
  const toName = getSpecies(db, toKey)?.nameKo || String(toKey);
  const displayName = monName(db, mon);

  const fromImg = monSprite(db, mon, 'front', 192);
  fromImg.classList.add('pk-evo-mon', 'pk-evo-from');
  const toImg = monSprite(db, { ...mon, key: toKey }, 'front', 192);
  toImg.classList.add('pk-evo-mon', 'pk-evo-to');

  const stars = [[12, 22], [27, 70], [40, 14], [63, 80], [76, 24], [88, 62], [52, 90], [8, 52]].map(([x, y], idx) =>
    el('span', {
      className: 'pk-evo-star',
      style: { left: `${x}%`, top: `${y}%`, animationDelay: `${(idx * 0.37).toFixed(2)}s` },
    }));
  const stageEl = el('div', { className: 'pk-evo-stage', dataset: { phase: 'intro', show: 'from' } }, [
    el('div', { className: 'pk-evo-rays' }),
    ...stars,
    fromImg,
    toImg,
    el('div', { className: 'pk-evo-flash' }),
  ]);
  const msgEl = el('p', { role: 'status', text: `어라……? ${displayName}의 상태가……!` });

  let done = false;
  let settled = false;
  const timers = new Set();
  const stop = () => {
    for (const id of timers) clearTimeout(id);
    timers.clear();
  };
  const later = (ms, fn) => {
    const id = setTimeout(async () => {
      timers.delete(id);
      if (settled || !(await backInView(backdrop)) || settled) return;
      fn();
    }, ms);
    timers.add(id);
  };
  const cancel = () => {
    if (settled) return;
    settled = true;
    stop();
    onCancel?.();
  };
  const confirm = () => {
    if (settled) return;
    settled = true;
    stop();
    onConfirm?.();
  };

  const actionBtn = ptRound(applied ? '확인' : '진화 취소', { dataset: { pkEvo: applied ? 'wait' : 'cancel' }, onClick: () => (done ? confirm() : cancel()) });
  // Its place is kept, so the scene does not jump when the button comes.
  if (applied) actionBtn.style.visibility = 'hidden';

  function finish() {
    done = true;
    stageEl.dataset.phase = 'done';
    stageEl.dataset.show = 'to';
    msgEl.textContent = `축하합니다! ${withJosa(displayName, '은', '는')} ${withJosa(toName, '으로', '로')} 진화했다!`;
    actionBtn.className = 'pk-pt-btn is-main'; // going on is the teal plate in every window, going back the round button
    actionBtn.textContent = '확인';
    actionBtn.dataset.pkEvo = 'confirm';
    actionBtn.style.visibility = '';
    if (autoMs) later(autoMs, confirm);
  }

  function pulse(idx) {
    if (idx >= EVO_PULSE_MS.length) {
      stageEl.dataset.phase = 'flash';
      later(380, finish);
      return;
    }
    const ms = EVO_PULSE_MS[idx];
    stageEl.style.setProperty('--pk-evo-step', `${ms}ms`);
    stageEl.dataset.show = stageEl.dataset.show === 'to' ? 'from' : 'to';
    later(ms, () => pulse(idx + 1));
  }

  if (evoFastAnim()) {
    // Reduced motion / fast animation: no pulsing — a short still moment (cancel stays possible), then the result.
    stageEl.dataset.phase = 'still';
    later(600, finish);
  } else {
    // One after the other: coming back to the game must not let the second step overtake the first.
    later(750, () => {
      stageEl.dataset.phase = 'glow';
      later(450, () => {
        stageEl.dataset.phase = 'morph';
        pulse(0);
      });
    });
  }

  const { backdrop } = winModal({
    name: 'evolution',
    title: '진화',
    subtitle: displayName,
    size: 'pk-modal-sm',
    allowClose: !applied,
    // Once the scene has finished the Pokémon has visibly evolved: closing then confirms it.
    onClose: () => (done ? confirm() : cancel()),
    bodyChildren: [stageEl, winSay(null, [msgEl])],
    footChildren: [actionBtn],
  });
  return backdrop;
}

// ---------------------------------------------------------------------------
// Hall of Fame
// ---------------------------------------------------------------------------

export function renderHallOfFameModal(db, regionState, { onContinue, onOpenRegions } = {}) {
  const rawHof = regionState?.hallOfFame || regionState?.hofHistory || regionState?.hof || [];
  const latest = Array.isArray(rawHof) && rawHof.length ? rawHof[rawHof.length - 1] : null;
  const party = Array.isArray(latest) ? latest : (Array.isArray(latest?.party) && latest.party.length ? latest.party : getParty(regionState));
  const name = getPlayerName(regionState);

  return winModal({
    name: 'hall-of-fame',
    title: '전당 등록',
    size: 'pk-modal-md',
    allowClose: Boolean(onContinue),
    onClose: onContinue,
    bodyChildren: [
      winSay(trainerImg(playerArt(db, getPlayerGender(regionState)), name, 80), [
        el('strong', { className: 'pk-win-clear', text: `${textOf(db, 'clearKo')}!` }),
        el('p', { text: `축하해요, ${name} 챔피언! 함께 싸운 포켓몬들과 나란히 전당에 이름을 남겼어요.` }),
      ]),
      winBox(`${regionOf(db).nameKo}의 챔피언`, [el('div', { className: 'pk-win-hof' }, party.map((mon) => el('div', {}, [
        monSprite(db, mon, 'front', 80),
        el('strong', {}, [monName(db, mon), ptShiny(mon)]),
        mon?.isEgg ? null : el('span', { text: lvText(mon) }),
      ])))]),
      el('p', { className: 'pk-win-note', text: '전국 PC를 쓸 수 있게 되었다!' }),
    ],
    footChildren: [
      typeof onOpenRegions === 'function' ? ptButton('지방 선택', { onClick: () => onOpenRegions() }) : null,
      ptButton('모험 계속하기', { tone: 'main', onClick: () => onContinue?.() }),
    ],
  }).backdrop;
}

// ---------------------------------------------------------------------------
// Spray, save choice, destinations
// ---------------------------------------------------------------------------

/** Spray choice when two or more kinds are in the bag: `repels` = getOwnedRepels(). `sayKo`: the last one ran out; `onNo`: none of them. */
export function renderSprayPickerModal(db, repels, { sayKo = '', onPick, onNo = null, onClose } = {}) {
  return winModal({
    name: 'spray-picker',
    title: '스프레이',
    size: 'pk-modal-sm',
    onClose,
    bodyChildren: [
      sayKo ? winSay(null, sayKo.split('\n').map((text) => el('p', { dataset: { pkSprayMsg: '1' }, text }))) : null,
      el('div', { className: 'pk-win-list' }, (Array.isArray(repels) ? repels : []).map((r) => el('button', {
        type: 'button',
        className: 'pk-win-plate pk-win-line',
        dataset: { pkSpray: r.slug },
        onClick: () => onPick?.(r.slug),
      }, [
        itemImg(getItem(db, r.slug), 32),
        el('strong', { className: 'pk-spray-name', text: `${r.nameKo} · ${r.trainers}명` }),
        el('span', { className: 'pk-spray-qty', text: `×${r.qty}` }),
      ]))),
      el('p', { className: 'pk-win-note', text: '적힌 수만큼 트레이너를 만날 때까지 야생 포켓몬이 나오지 않아요.' }),
    ],
    footChildren: onNo ? [ptButton('쓰지 않는다', { dataset: { pkSprayAnswer: 'no' }, onClick: () => onNo() })] : [],
  }).backdrop;
}

/** Spray ran out after a road trainer, more of the same kind in the bag: 예 / 아니오. */
export function renderSprayExpireModal(db, expired, { onYes, onNo } = {}) {
  const item = getItem(db, expired?.slug);
  return winModal({
    name: 'spray-expire',
    title: '스프레이',
    size: 'pk-modal-sm',
    onClose: () => onNo?.(),
    bodyChildren: [
      winSay(itemImg(item, 32), [
        el('p', { dataset: { pkSprayMsg: '1' }, text: expired?.messageKo || '스프레이의 효과가 떨어졌다! 또 쓰시겠습니까?' }),
        el('small', { dataset: { pkSprayLeft: '1' }, text: `${expired?.nameKo || item?.nameKo || '스프레이'} ×${expired?.remainingInBag ?? 0} 남음` }),
      ]),
      ptMenu('스프레이를 또 쓸까요?', [
        ['예', { dataset: { pkSprayAnswer: 'yes' }, onClick: () => onYes?.() }],
        ['아니오', { dataset: { pkSprayAnswer: 'no' }, onClick: () => onNo?.() }],
      ]),
    ],
  }).backdrop;
}

/**
 * Two adventures, one goes on. There is no way around the choice, and the other one is not kept: it is asked twice. What is told covers every
 * region, or a champion who has just begun the next one would look like a beginner. `on` = the kind of device it was played on.
 * `onRetry`: the other adventure could not be read, so there is nothing to choose from yet.
 */
export function renderSaveChoiceModal(db, options, { sayKo = '', onPick, onRetry = null } = {}) {
  const when = (at) => (at ? new Date(at).toLocaleString('ko-KR', { month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : '');
  const begun = (save) => Object.values(save.regions || {}).filter((rs) => rs?.started);
  const badges = (save) => begun(save).reduce((n, rs) => n + (rs.badges?.length || 0), 0);
  const placeOf = (save) => {
    const rs = save.regions?.[regionIdOf(save)] || {};
    const stage = (db.story?.stages || []).find((s) => s.id === rs.stageId);
    return stage?.locationKo || stage?.nameKo || '';
  };
  const newest = options.length > 1 && Math.max(...options.map((o) => o.at || 0));
  const say = el('p', { text: sayKo });
  const small = el('small', { text: '고른 모험만 남아요. 고르지 않은 모험은 사라져요.' });
  const area = el('div', { className: 'pk-win-grid' });
  const card = (option) => {
    const { id, titleKo, save, at, on } = option;
    const top = Math.max(0, ...begun(save).flatMap((rs) => getParty(rs)).map((m) => Number(m.level) || 0));
    return winBox(titleKo, [
      winRow('지방', regionNameKo(regionIdOf(save))),
      placeOf(save) ? winRow('장소', placeOf(save)) : null,
      winRow('배지', `모두 ${badges(save)}개`),
      winRow('가장 높은 레벨', `Lv.${top}`),
      when(at) ? winRow('마지막 모험', when(at)) : null,
      on ? winRow('하던 곳', on) : null,
      ptButton('이 모험으로 계속', { tone: 'main', dataset: { pkSavePick: id }, onClick: () => (options.length > 1 ? sure(option) : onPick?.(id)) }),
    ], { dataset: { pkSave: id }, note: newest && at === newest && options.some((o) => (o.at || 0) < newest) ? '더 최근' : '' });
  };
  const choose = () => {
    say.textContent = sayKo;
    small.hidden = Boolean(onRetry);
    area.className = 'pk-win-grid';
    area.replaceChildren(...(onRetry ? [ptButton('다시 시도', { tone: 'main', dataset: { pkSaveRetry: '1' }, onClick: onRetry })] : options.map(card)));
  };
  /** Asked once more. A hasty second press of the button before does nothing here. */
  const sure = (option) => {
    const since = performance.now();
    const gone = options.filter((o) => o !== option);
    const facts = gone.map((o) => [placeOf(o.save) || regionNameKo(regionIdOf(o.save)), `배지 ${badges(o.save)}개`].join(' · '));
    say.textContent = `${withJosa(gone.map((o) => o.titleKo).join(', '), '은', '는')} 사라져요(${facts.join(' / ')}). 되돌릴 수 없어요.`;
    small.hidden = true;
    area.className = 'pk-win-sure';
    const back = ptButton('다시 고르기', { dataset: { pkSaveBack: '1' }, onClick: choose });
    area.replaceChildren(ptButton(`${withJosa(option.titleKo, '으로', '로')} 계속`, { tone: 'warn', dataset: { pkSaveSure: option.id }, onClick: () => { if (performance.now() - since > 350) onPick?.(option.id); } }), back);
    back.focus({ preventScroll: true });
  };
  choose();
  return winModal({
    name: 'save-choice', title: '이어 할 모험', size: 'pk-modal-md', allowClose: false, bodyChildren: [winSay(null, [say, small]), area],
  }).backdrop;
}

export function renderArrivalChoices(leads, { onPick, onClose, title = '어디로 갈까요?', subtitle = '', stayLabel = '', onStay = onClose }) {
  return winModal({
    name: 'arrival',
    title,
    subtitle,
    size: 'pk-modal-sm',
    onClose,
    bodyChildren: [ptMenu(title, [
      ...leads.map((lead) => [lead.titleKo, { dataset: { pkDestination: lead.stageId }, disabled: Boolean(lead.lockKo), onClick: () => onPick(lead.stageId) },
        { tail: lead.lockKo || lead.noteKo }]),
      stayLabel ? [stayLabel, { dataset: { pkDestination: 'stay' }, onClick: onStay }] : null,
    ])],
  }).backdrop;
}

// ---------------------------------------------------------------------------
// Story guide
// ---------------------------------------------------------------------------

export function renderJourneyLog(db, rs, goal, { onClose }) {
  const byId = new Map(db.story.stages.map((s) => [s.id, s]));
  const entries = [...new Set(rs.completedStages)].reverse().map((id) => byId.get(id)).filter(Boolean);
  return winModal({
    name: 'journey',
    title: '스토리 가이드',
    size: 'pk-modal-md',
    onClose,
    bodyChildren: [
      winBox('다음 목표', [el('strong', { className: 'pk-win-goal', text: goal || '모든 이야기를 마쳤다!' })]),
      winBox('지나온 이야기', [entries.length
        ? el('ol', { className: 'pk-win-log' }, entries.map((s) => el('li', {}, [
          el('strong', { text: s.nameKo }),
          s.side || s.postgame ? el('span', { text: s.side ? '곁길' : '클리어 후' }) : null,
          s.descKo ? el('p', { text: s.descKo }) : null,
        ])))
        : el('p', { text: '아직 기록이 없어요.' })], { note: entries.length ? `${entries.length}개` : '' }),
    ],
  }).backdrop;
}

// ---------------------------------------------------------------------------
// Developer window (admin accounts only — the caller gates rendering)
// ---------------------------------------------------------------------------

export function renderDevPanel(db, regionState, {
  devMode = false,
  canSkipBattle = false,
  canGoBack = false,
  backLabel = '',
  onBack,
  onToggleDev,
  onJump,
  onReview,
  onToggleWild,
  onSetHour,
  onSkipBattle,
  onOpenTMs,
  onCreateMon,
  onClose,
} = {}) {
  const body = [winBox('개발자 모드', [
    createPkSwitch({
      label: '개발자 모드',
      checked: devMode,
      dataAttr: 'dev-modal',
      title: '개발자 모드 켜기·끄기',
      onChange: (next) => onToggleDev?.(next),
    }),
    el('p', {
      text: devMode
        ? '끄면 켜기 전 모험으로 그대로 돌아가요.'
        : '켜도 지금 모험은 따로 보관되어 그대로 남아요.',
    }),
    devMode ? el('p', { text: 'Lv.100 이로치 아르세우스 · 0 P · 원킬 · 무적 · PP 무한 · 도구 ×999 · 전 지역 공중날기' }) : null,
    devMode ? el('div', { className: 'pk-win-dev-line' }, [
      ptButton('직전으로 되돌리기', {
        dataset: { pkDev: 'back' },
        disabled: !canGoBack || typeof onBack !== 'function',
        onClick: () => onBack?.(),
      }),
      el('p', {
        text: canGoBack
          ? (backLabel ? `${backLabel} 전으로 돌아가요.` : '바로 전 모습으로 돌아가요.')
          : '되돌릴 기록이 아직 없어요.',
      }),
    ]) : null,
  ])];

  if (devMode) {
    // --- Every scene of the story, to read through
    body.push(winBox('스토리 다시 보기', [el('div', { className: 'pk-win-dev-line is-field' }, [
      el('p', { text: '모든 이야기·배틀 대사를 처음부터 차례로 봐요. 지금 모험은 그대로예요.' }),
      ptButton('열기', { tone: 'main', dataset: { pkDev: 'review' }, onClick: () => onReview?.() }),
    ])]));

    // --- Story jump
    const stages = db?.story?.stages || [];
    const stageSelect = el('select', {
      className: 'pk-input pk-dev-select',
      'aria-label': '이동할 이야기',
      dataset: { pkDev: 'stage-select' },
    }, stages.map((st, i) => el('option', {
      value: st.id,
      selected: st.id === regionState?.stageId,
      text: `${String(i + 1).padStart(2, '0')} · ${st.nameKo || st.id}`,
    })));
    if (stages.some((st) => st.id === regionState?.stageId)) stageSelect.value = regionState.stageId;
    body.push(winBox('이야기 이동', [el('div', { className: 'pk-win-dev-line is-field' }, [
      stageSelect,
      ptButton('이동', { tone: 'main', dataset: { pkDev: 'jump' }, onClick: () => onJump?.(stageSelect.value) }),
    ])], { note: `${stages.length}개` }));

    // --- Time of day
    body.push(winBox('시간', [el('div', { className: 'pk-win-dev-line is-four' }, [[null, '실제 시각'], [8, '아침'], [12, '낮'], [21, '밤']]
      .map(([hour, label]) => ptButton(label, {
        tone: clockHour() === hour ? 'main' : '',
        dataset: { pkDevHour: hour ?? 'real' },
        'aria-pressed': String(clockHour() === hour),
        onClick: () => onSetHour?.(hour),
      })))], { note: `지금 ${hourNow()}시 · ${dayPart().nameKo}` }));

    // --- Battle tools
    const wildSwitch = createPkSwitch({
      label: '야생 포켓몬 차단',
      checked: regionState?.devNoWild === true,
      dataAttr: 'dev-spray',
      title: '켜 두면 야생 포켓몬이 나오지 않아요. 스프레이는 줄지 않아요.',
      onChange: async () => {
        wildSwitch.setChecked((await onToggleWild?.()) === true);
      },
    });
    body.push(winBox('배틀', [
      wildSwitch,
      el('div', { className: 'pk-win-dev-line is-two' }, [
        ptButton('배틀 건너뛰기', {
          dataset: { pkDev: 'skip-battle' },
          disabled: !canSkipBattle,
          title: canSkipBattle ? '지금 배틀을 바로 이겨요' : '지금은 건너뛸 배틀이 없어요',
          onClick: () => onSkipBattle?.(),
        }),
        ptButton('기술머신 모두', { dataset: { pkDev: 'open-tms' }, onClick: () => onOpenTMs?.() }),
      ]),
    ]));

    // --- Pokémon generator
    const speciesList = Object.values(getSpeciesMap(db))
      .filter((sp) => sp && sp.key != null)
      .sort((a, b) => (a.dexId || 0) - (b.dexId || 0) || String(a.key).localeCompare(String(b.key)));
    const speciesSelect = el('select', {
      className: 'pk-input pk-dev-select',
      'aria-label': '포켓몬 선택',
      dataset: { pkDev: 'species-select' },
    });
    function fillSpecies(q) {
      const query = String(q || '').trim().toLowerCase();
      const num = query.replace(/^(no\.?|#)/, '');
      const hits = speciesList.filter((sp) => {
        if (!query) return true;
        return String(sp.nameKo || '').toLowerCase().includes(query)
          || String(sp.nameEn || '').toLowerCase().includes(query)
          || String(sp.slug || '').toLowerCase().includes(query)
          || (/^\d+$/.test(num) && Number(sp.dexId) === Number(num));
      });
      speciesSelect.replaceChildren(...hits.map((sp) => el('option', {
        value: String(sp.key),
        text: `No.${String(sp.dexId ?? sp.key).padStart(3, '0')} ${sp.nameKo}${sp.formKo ? ` (${sp.formKo})` : ''} · ${sp.nameEn || sp.slug || ''}`,
      })));
      if (!hits.length) speciesSelect.appendChild(el('option', { value: '', text: '맞는 포켓몬이 없어요' }));
    }
    fillSpecies('');
    const searchInput = el('input', {
      type: 'search',
      className: 'pk-input',
      placeholder: '이름·영문·도감 번호',
      'aria-label': '포켓몬 검색',
      dataset: { pkDev: 'species-search' },
      onInput: (e) => fillSpecies(e.target.value),
    });
    const levelInput = el('input', {
      type: 'number',
      className: 'pk-input',
      min: '1',
      max: '100',
      value: '50',
      'aria-label': '레벨',
      dataset: { pkDev: 'level' },
    });
    const shinyInput = el('input', { type: 'checkbox', dataset: { pkDev: 'shiny' } });
    const submit = (dest) => {
      const key = speciesSelect.value;
      if (!key) return;
      const lv = Math.max(1, Math.min(100, Math.floor(Number(levelInput.value) || 50)));
      levelInput.value = String(lv);
      onCreateMon?.({ key, level: lv, shiny: shinyInput.checked, dest });
    };
    body.push(winBox('포켓몬 만들기', [
      el('div', { className: 'pk-win-dev-line is-two' }, [searchInput, speciesSelect]),
      el('div', { className: 'pk-win-dev-line is-gen' }, [
        el('label', {}, ['Lv.', levelInput]),
        el('label', {}, [shinyInput, '이로치']),
        ptButton('파티에 추가', { tone: 'main', dataset: { pkDev: 'add-party' }, onClick: () => submit('party') }),
        ptButton('PC 박스에 추가', { dataset: { pkDev: 'add-pc' }, onClick: () => submit('pc') }),
      ]),
    ]));
  }

  return winModal({
    name: 'dev',
    title: '개발자 도구',
    size: 'pk-modal-md',
    onClose,
    bodyChildren: body,
  }).backdrop;
}
