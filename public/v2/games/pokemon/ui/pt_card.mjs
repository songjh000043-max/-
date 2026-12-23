// Trainer card: front art, badge case and the record side of the card. Styles in pt_card_style.mjs.
import { evaluatePokedex } from '../engine/story.mjs';
import { FACILITIES, FACILITY_IDS, PRINT_KO } from '../engine/frontier.mjs';
import { TRAINER_IDS } from '../engine/battleground.mjs';
import { resortSummary } from '../engine/resort.mjs';
import { withJosa } from '../engine/josa.mjs';
import {
  createModal, el, formatMoney, getBadgeCount, getDexSets, getMoney, getPlayerGender, getPlayerName, getPointsSpent,
  getRules, getTotalTurns, getWonBattles, hasBadge, makeImg, monName, monSprite, regionNameKo,
} from './menu_kit.mjs';

// assets/ui/badge_case.png (256x192) 각 음각 홈의 실측 중심 좌표
const BADGE_SLOTS = [
  { x: 44, y: 60, w: 42 },
  { x: 100, y: 60, w: 44 },
  { x: 156, y: 60, w: 44 },
  { x: 212, y: 60, w: 42 },
  { x: 44, y: 116, w: 44 },
  { x: 100, y: 116, w: 42 },
  { x: 156, y: 116, w: 42 },
  { x: 212, y: 116, w: 42 },
];

/** One star each, as many as the card art has: [done, what to do]. */
function cardStars(db, rs) {
  const dex = evaluatePokedex(db, rs);
  const resort = resortSummary(rs);
  return [
    [Boolean(rs?.championCleared), '전당 등록'],
    [dex.caught >= dex.total, '신오도감 완성'],
    [Object.values(rs?.frontier?.prints || {}).includes('gold'), '배틀프런티어 금프린트'],
    [(rs?.battleground?.defeatedIds?.length || 0) >= TRAINER_IDS.length, '승부처 도장 다 모으기'],
    [Boolean(resort?.villa && resort.placed >= resort.total), '별장 가구 다 놓기'],
  ];
}

/** The save has no trainer ID, so a fixed five-digit one comes from the name and gender. */
function trainerNo(name, gender) {
  let h = 7;
  for (const ch of `${name}|${gender}`) h = (h * 31 + ch.codePointAt(0)) % 65536;
  return String(h).padStart(5, '0');
}

/** Silver / gold commemorative print (`none` = not yet); styled by ui/frontier.mjs. */
export function printMedal(print) {
  const text = PRINT_KO[print] ? `${PRINT_KO[print]}프린트` : '아직 없음';
  return el('span', { className: `pk-fr-medal is-${print}` }, [el('i', { 'aria-hidden': 'true' }), text]);
}

const num = (n) => Number(n || 0).toLocaleString('ko-KR');

const row = (label, value, dataset) => el('div', { className: 'pk-tcx-row', dataset }, [
  el('span', { text: label }),
  value?.nodeType ? value : el('strong', { text: value }),
]);

const group = (title, rows, dataset) => el('div', { className: 'pk-tcx-group', dataset }, [
  title ? el('strong', { className: 'pk-tcx-head', text: title }) : null,
  ...rows,
]);

/** Battle Frontier commemorative prints (hidden until the Frontier has been open to this player). */
function frontierPrints(regionState) {
  const f = regionState?.frontier;
  if (!f?.prints || !(regionState.championCleared || Object.values(f.best || {}).some(Boolean))) return null;
  return group('배틀프런티어 기념프린트', FACILITY_IDS.map((id) => {
    const print = f.prints[id] || 'none';
    return row(FACILITIES[id].nameKo, printMedal(print), { pkPrint: `${id}:${print}` });
  }), { pkPrints: '1' });
}

/** Other Battle Zone records, one line each (medal = text of a gold medal). */
function battleZoneSummary(regionState) {
  const rows = [];
  const add = (id, label, value, medal) => rows.push(row(label, el('span', { className: 'pk-tcx-val' }, [
    medal ? el('span', { className: 'pk-fr-medal is-gold' }, [el('i', { 'aria-hidden': 'true' }), medal]) : null,
    el('strong', { text: value }),
  ]), { pkZone: `${id}:${value}` }));
  const stamps = regionState?.battleground?.defeatedIds?.length || 0;
  if (regionState?.championCleared || stamps) {
    add('battleground', '승부처 도장', `${stamps}/${TRAINER_IDS.length}`, stamps === TRAINER_IDS.length ? '올클리어 트로피' : '');
  }
  const resort = resortSummary(regionState);
  if (resort?.villa) add('villa', '별장 가구', `${resort.placed}/${resort.total}`);
  if (resort) add('ribbons', '포켓몬 리본', `${resort.ribbons}개`);
  return rows.length ? group('배틀존', rows, { pkZoneSummary: '1' }) : null;
}

/** Hall of Fame entries on the white signature pad of the card's back. */
function hallOfFame(db, regionState) {
  const rawHof = regionState?.hallOfFame || regionState?.hofHistory || regionState?.hof || [];
  const list = Array.isArray(rawHof) ? rawHof : [];
  return el('div', { className: 'pk-tcx-sign' }, [
    el('strong', { className: 'pk-tcx-head', text: '전당 등록 기록' }),
    el('div', { className: 'pk-tcx-pad' }, list.length ? list.slice().reverse().map((entry, idx) => {
      const party = Array.isArray(entry) ? entry : (entry?.party || []);
      const rawDate = entry?.clearedAt || entry?.date || '';
      const date = typeof rawDate === 'number'
        ? new Date(rawDate).toLocaleDateString('ko-KR')
        : rawDate ? String(rawDate).slice(0, 10) : '';
      return el('div', { className: 'pk-tcx-hof' }, [
        el('div', { className: 'pk-tcx-hof-head' }, [
          el('strong', { text: `${list.length - idx}회차 챔피언` }),
          el('span', { text: date }),
        ]),
        el('div', { className: 'pk-tcx-hof-party' }, party.map((mon) => el('div', null, [
          monSprite(db, mon, 'box', 32),
          el('span', { text: `${monName(db, mon)} Lv.${mon.level || 1}` }),
        ]))),
      ]);
    }) : el('div', { className: 'pk-tcx-none', text: '아직 전당 등록 기록이 없어요.' })),
  ]);
}

function buildBadgeCase(db, regionState) {
  const caption = el('div', { className: 'pk-tcx-caption', text: '배지를 누르면 관장을 볼 수 있어요.' });
  const box = el('div', { className: 'pk-badge-case' }, [
    makeImg('ui/badge_case.png', '신오 배지 케이스', { cls: 'pk-tcx-art', pixel: true }),
  ]);
  (getRules(db).badges || []).slice(0, BADGE_SLOTS.length).forEach((badge, i) => {
    const slot = BADGE_SLOTS[i];
    const earned = hasBadge(regionState, badge);
    box.appendChild(el('button', {
      type: 'button',
      className: `pk-badge-slot-btn ${earned ? 'is-earned' : 'is-missing'}`,
      style: { left: `${(slot.x / 256) * 100}%`, top: `${(slot.y / 192) * 100}%`, width: `${(slot.w / 256) * 100}%`, height: `${(slot.w / 192) * 100}%` },
      'aria-label': badge.nameKo,
      onClick: () => {
        caption.textContent = earned
          ? `${badge.nameKo} · ${badge.cityKo} 관장 ${badge.leaderNameKo}`
          : `아직 없는 배지 · ${badge.cityKo} 관장 ${withJosa(badge.leaderNameKo, '을', '를')} 이기면 받아요`;
      },
    }, [makeImg(badge.icon || `ui/badge_${badge.index}.png`, badge.nameKo, { pixel: true })]));
  });
  return [box, caption];
}

export function renderTrainerCard(db, regionState, { onClose } = {}) {
  const badgeCount = getBadgeCount(regionState);
  const stars = cardStars(db, regionState);
  const starCount = stars.filter(([done]) => done).length;
  const next = stars.find(([done]) => !done);
  const gender = getPlayerGender(regionState);
  const name = getPlayerName(regionState);

  const front = el('div', { className: 'pk-tcard' }, [
    makeImg(`ui/trainer_card/front_${starCount}.png`, `트레이너 카드, 별 ${starCount}개`, { cls: 'pk-tcx-art', pixel: true }),
    ...[
      ['ID No.', trainerNo(name, gender)],
      ['이름', name],
      ['용돈', formatMoney(getMoney(regionState))],
      ['포켓몬 도감', `${getDexSets(regionState).caught.size}종`],
      ['이긴 배틀', `${num(getWonBattles(regionState))}회`],
      ['배틀한 턴', `${num(getTotalTurns(regionState))}턴`],
      ['쓴 학습 포인트', `${num(getPointsSpent(regionState))} P`],
    ].map(([label, value], i) => el('div', { className: `pk-tcx-line${i === 1 && value.length > 8 ? ' is-long' : ''}`, dataset: { pkLine: String(i) } }, [
      el('span', { text: label }), el('strong', { text: value }),
    ])),
    makeImg(`ui/trainer_card/${gender === 'female' ? 'dawn' : 'lucas'}.png`, name, { cls: `pk-tcx-hero is-${gender}`, pixel: true }),
  ]);

  const back = el('div', { className: 'pk-tcx-back' }, [
    group('', [
      row('모험하는 지방', regionNameKo(regionState?.regionId || 'sinnoh')),
      row('칭호', regionState?.championCleared ? '신오 챔피언' : '도전자'),
      row('모은 배지', `${badgeCount}/8`),
      row('카드의 별', `${starCount}/${stars.length}`),
      next ? row('다음 별', next[1]) : null,
    ]),
    frontierPrints(regionState),
    battleZoneSummary(regionState),
    hallOfFame(db, regionState),
  ]);

  const { backdrop } = createModal({
    name: 'trainer-card',
    title: '트레이너 카드',
    subtitle: `배지 ${badgeCount}/8`,
    size: 'pk-modal-md',
    onClose,
    bodyChildren: [el('div', { className: `pk-tcx is-star${starCount}` }, [front, ...buildBadgeCase(db, regionState), back])],
  });
  return backdrop;
}
