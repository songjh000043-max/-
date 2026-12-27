// Region hub: the "continue" menu of Platinum. Windows are ui/hub/standard_*.png; styles in pt_hub_style.mjs.
import { canEnterRegion, regionShortKo } from '../engine/region.mjs';
import { withJosa } from '../engine/story.mjs';
import { createPtModal, ptButton } from './pt_kit.mjs';
import {
  el, getBadgeCount, getDexSets, getParty, getPlayerName, iconLock, regionNameKo,
} from './menu_kit.mjs';

const stat = (label, value) => el('span', { className: 'pk-hubx-stat' }, [`${label} `, el('strong', { text: value })]);

/** The pressed button says that the region is on its way, until `load` is over. A second press only asks `load` again. */
async function whileLoading(button, load) {
  if (button.getAttribute('aria-busy') === 'true') {
    await load();
    return;
  }
  const label = button.textContent;
  button.setAttribute('aria-busy', 'true');
  button.textContent = '불러오는 중…';
  try {
    await load();
  } finally {
    button.removeAttribute('aria-busy');
    button.textContent = label;
  }
}

export function renderRegionHub(regions, saveState, {
  onSelectRegion,
  onClose,
  allowClose = true,
  currentRegionId = null,
  onResetRegion,
  onResetAll,
} = {}) {
  const list = Array.isArray(regions) ? regions : (regions?.regions || []);
  // A save keeps developer mode only for an admin (`mount`), who may also enter a region still being built.
  const dev = saveState?.devMode === true;
  const grid = el('div', { className: 'pk-region-grid' });

  for (const r of list) {
    const rState = saveState?.regions?.[r.id] || (saveState?.regionId === r.id ? saveState : null);
    const playable = canEnterRegion(r, dev);
    const started = Boolean(rState && (getParty(rState).length > 0 || rState.started || rState.currentStageId));
    const cleared = Boolean(rState?.championCleared);

    grid.appendChild(el('div', {
      className: `pk-region-card ${playable ? 'is-active' : 'is-locked'}`,
    }, [
      el('div', { className: 'pk-hubx-title' }, [
        playable ? null : iconLock(14),
        el('strong', { text: r.nameKo || r.id }),
        el('span', { text: cleared ? '클리어' : `${r.gen}세대` }),
      ]),
      el('div', { className: 'pk-hubx-sub', text: r.subtitle || '' }),
      playable ? el('div', { className: 'pk-region-stats' }, [
        started ? stat('주인공', getPlayerName(rState)) : null,
        stat('배지', `${getBadgeCount(rState)}/${r.totalBadges}`),
        stat('도감', `${getDexSets(rState).caught.size}종`),
      ]) : null,
      ptButton(playable ? (started ? '모험 계속하기' : `${regionShortKo({ region: r })} 모험 시작`) : '준비 중', {
        tone: playable ? 'main' : '',
        cls: 'pk-hubx-go',
        disabled: !playable,
        onClick: playable ? (ev) => whileLoading(ev.currentTarget, () => onSelectRegion?.(r.id)) : undefined,
      }),
    ]));
  }

  const note = el('div', {
    className: 'pk-hubx-note',
    text: '지방의 챔피언을 이기면 그 지방은 클리어예요. 새 지방에서는 처음부터 키우고, 그 지방도 클리어하면 전국 PC에 맡긴 포켓몬을 꺼내 쓸 수 있어요.',
  });

  const { backdrop } = createPtModal({
    name: 'region-hub',
    title: '지방 선택',
    size: 'pk-modal-md',
    allowClose,
    onClose,
    bodyChildren: [grid, note],
    footChildren: [buildResetZone(list, saveState, { currentRegionId, onResetRegion, onResetAll })],
  });
  return backdrop;
}

/** Hub footer: reset this region / reset everything, each behind a two-step confirmation. */
function buildResetZone(list, saveState, { currentRegionId, onResetRegion, onResetAll } = {}) {
  const zone = el('div', { className: 'pk-reset-zone' });
  const regionId = currentRegionId && saveState?.regions?.[currentRegionId] ? currentRegionId : null;
  const regionName = regionId
    ? ((list.find((r) => r.id === regionId) || {}).nameKo || regionNameKo(regionId))
    : '';
  let busy = false;

  const btn = (text, kind, onClick, props = {}) => ptButton(text, { ...props, dataset: { pkReset: kind }, onClick });

  function show(step, target) {
    if (step === 0) {
      zone.replaceChildren(
        el('span', { className: 'pk-reset-text', text: '초기화는 게임 진행만 지워요. 카드 학습 기록과 학습 포인트는 그대로예요.' }),
        el('div', { className: 'pk-reset-actions' }, [
          btn('현재 지방 초기화', 'region', () => show(1, 'region'), { disabled: !regionId || typeof onResetRegion !== 'function' }),
          btn('전체 초기화', 'all', () => show(1, 'all'), { disabled: typeof onResetAll !== 'function' }),
        ]),
      );
      return;
    }
    const what = target === 'region'
      ? `${regionName}의 포켓몬·배지·도구·스토리 진행`
      : '모든 지방의 진행과 전국 PC의 포켓몬';
    if (step === 1) {
      zone.replaceChildren(
        el('span', { className: 'pk-reset-text', text: `${withJosa(what, '을', '를')} 처음 상태로 되돌릴까요?` }),
        el('div', { className: 'pk-reset-actions' }, [
          btn('그만두다', 'cancel', () => show(0)),
          btn('계속', 'next', () => show(2, target)),
        ]),
      );
      return;
    }
    // Step 2 swaps the button order, so a double click on "계속" lands on "그만두다", never on the reset.
    zone.replaceChildren(
      el('span', { className: 'pk-reset-text pk-reset-warn', text: `정말 초기화할까요? ${target === 'region' ? regionName : '전체'} 초기화는 되돌릴 수 없어요.` }),
      el('div', { className: 'pk-reset-actions' }, [
        btn('초기화하기', 'confirm', () => {
          if (busy) return;
          busy = true;
          if (target === 'region') onResetRegion?.(regionId);
          else onResetAll?.();
        }, { tone: 'warn' }),
        btn('그만두다', 'cancel', () => show(0)),
      ]),
    );
  }

  show(0);
  return zone;
}
