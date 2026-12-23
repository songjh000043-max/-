// Region hub: the "continue" menu of Platinum. Windows are ui/hub/standard_*.png; styles in pt_hub_style.mjs.
import { withJosa } from '../engine/story.mjs';
import {
  createModal, el, getBadgeCount, getDexSets, getParty, getPlayerName, iconLock, regionNameKo,
} from './menu_kit.mjs';

const stat = (label, value) => el('span', { className: 'pk-hubx-stat' }, [`${label} `, el('strong', { text: value })]);

export function renderRegionHub(regions, saveState, {
  onSelectRegion,
  onClose,
  allowClose = true,
  currentRegionId = null,
  onResetRegion,
  onResetAll,
} = {}) {
  const list = Array.isArray(regions) ? regions : (regions?.regions || []);
  const grid = el('div', { className: 'pk-region-grid' });

  for (const r of list) {
    const rState = saveState?.regions?.[r.id] || (saveState?.regionId === r.id ? saveState : null);
    const playable = Boolean(r.playable);
    const started = Boolean(rState && (getParty(rState).length > 0 || rState.started || rState.currentStageId));
    const cleared = Boolean(rState?.championCleared);

    grid.appendChild(el('div', {
      className: `pk-region-card ${playable ? 'is-active' : 'is-locked'}`,
    }, [
      el('div', { className: 'pk-hubx-title' }, [
        playable ? null : iconLock(14),
        el('strong', { text: r.nameKo || r.id }),
        el('span', { text: cleared ? '챔피언 클리어!' : `${r.gen}세대` }),
      ]),
      el('div', { className: 'pk-hubx-sub', text: r.subtitle || '' }),
      playable ? el('div', { className: 'pk-region-stats' }, [
        started ? stat('주인공', getPlayerName(rState)) : null,
        stat('배지', `${getBadgeCount(rState)}/${r.totalBadges || 8}`),
        stat('도감', `${getDexSets(rState).caught.size}/210`),
      ]) : null,
      el('button', {
        type: 'button',
        className: 'pk-btn pk-hubx-go',
        disabled: !playable,
        text: playable ? (started ? '모험 계속하기' : '신오 모험 시작') : '준비 중',
        onClick: playable ? () => onSelectRegion?.(r.id) : undefined,
      }),
    ]));
  }

  const note = el('div', {
    className: 'pk-hubx-note',
    text: '지방을 클리어한 뒤 다른 지방으로 떠나면 처음부터 다시 키우며, 해당 지방 챔피언을 꺾으면 이전 지방 포켓몬을 꺼내 쓸 수 있어요.',
  });

  const { backdrop } = createModal({
    name: 'region-hub',
    title: '지방 선택',
    subtitle: '포켓몬 모험 허브',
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

  const btn = (text, kind, onClick, cls = '') => el('button', {
    type: 'button',
    className: `pk-btn pk-btn-sm ${cls}`.trim(),
    dataset: { pkReset: kind },
    text,
    onClick,
  });

  function show(step, target) {
    if (step === 0) {
      zone.replaceChildren(
        el('span', { className: 'pk-xs pk-muted pk-reset-text', text: '초기화는 게임 진행만 지워요. 카드 학습 기록과 학습 포인트는 그대로예요.' }),
        el('div', { className: 'pk-reset-actions' }, [
          el('button', {
            type: 'button',
            className: 'pk-btn pk-btn-sm',
            dataset: { pkReset: 'region' },
            disabled: !regionId || typeof onResetRegion !== 'function',
            text: '현재 지방 초기화',
            onClick: () => show(1, 'region'),
          }),
          el('button', {
            type: 'button',
            className: 'pk-btn pk-btn-sm',
            dataset: { pkReset: 'all' },
            disabled: typeof onResetAll !== 'function',
            text: '전체 초기화',
            onClick: () => show(1, 'all'),
          }),
        ]),
      );
      return;
    }
    const what = target === 'region'
      ? `${regionName}의 포켓몬·배지·도구·스토리 진행`
      : '모든 지방의 진행과 전국 PC의 포켓몬';
    if (step === 1) {
      zone.replaceChildren(
        el('span', { className: 'pk-xs pk-reset-text', text: `${withJosa(what, '을', '를')} 처음 상태로 되돌릴까요?` }),
        el('div', { className: 'pk-reset-actions' }, [
          btn('취소', 'cancel', () => show(0)),
          btn('계속', 'next', () => show(2, target)),
        ]),
      );
      return;
    }
    // Step 2 swaps the button order, so a double click on "계속" lands on "취소", never on the reset.
    zone.replaceChildren(
      el('span', { className: 'pk-xs pk-reset-text pk-reset-warn', text: `정말 초기화할까요? ${target === 'region' ? regionName : '전체'} 초기화는 되돌릴 수 없어요.` }),
      el('div', { className: 'pk-reset-actions' }, [
        btn('초기화하기', 'confirm', () => {
          if (busy) return;
          busy = true;
          if (target === 'region') onResetRegion?.(regionId);
          else onResetAll?.();
        }, 'pk-btn-danger'),
        btn('취소', 'cancel', () => show(0)),
      ]),
    );
  }

  show(0);
  return zone;
}
