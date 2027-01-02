// Trainer card: front art, badge case and the record side of the card. Styles in pt_card_style.mjs.
import { evaluatePokedex } from '../engine/story.mjs';
import { coinsOf, hasCoinCase } from '../engine/game_corner.mjs';
import { frontierPlaces, placeKo, PRINT_KO } from '../engine/frontier.mjs';
import { TRAINER_IDS } from '../engine/battleground.mjs';
import { COURSES } from '../engine/trainer_tower.mjs';
import { trainerNo } from '../engine/people.mjs';
import { assetOf, configOf, hasFeature, playerArt, regionOf, regionRule, regionShortKo, textOf } from '../engine/region.mjs';
import { resortSummary } from '../engine/resort.mjs';
import { withJosa } from '../engine/josa.mjs';
import {
  createModal, el, formatMoney, getBadgeCount, getDexSets, getMoney, getPlayerGender, getPlayerName, getPointsSpent,
  getRules, getTotalTurns, getWonBattles, hasBadge, makeImg, monName, monSprite, scrollChildIntoView,
} from './menu_kit.mjs';

/** Rules every region shares that a star of the card can ask for (`rule` of `config.cardStars`). */
const STAR_RULES = {
  championCleared: (db, rs) => Boolean(rs?.championCleared),
  dexComplete: (db, rs) => {
    const dex = evaluatePokedex(db, rs);
    return dex.caught >= dex.total;
  },
  goldPrint: (db, rs) => Object.values(rs?.frontier?.prints || {}).includes('gold'),
  battleground: (db, rs) => (rs?.battleground?.defeatedIds?.length || 0) >= TRAINER_IDS.length,
  villa: (db, rs) => {
    const resort = resortSummary(rs);
    return Boolean(resort?.villa && resort.placed >= resort.total);
  },
};
/** A name that is not in the table above is a rule of the region itself (`rules` of its module). */
const starDone = (db, rs, rule) => Boolean(Object.hasOwn(STAR_RULES, rule) ? STAR_RULES[rule](db, rs) : regionRule(db, rs, rule));

/** One star each, as many as the card art has: [done, what to do, a word of help if it has one]. */
const cardStars = (db, rs) => (configOf(db).cardStars || []).map(({ rule, labelKo, noteKo }) => [starDone(db, rs, rule), labelKo, noteKo]);

/** Middle and width of each badge on the 256×192 case; without a case of its own a region has them in rows of four. */
const badgeSlots = (db, count) => configOf(db).badgeCase?.slots
  || Array.from({ length: count }, (_, i) => ({ x: 44 + (i % 4) * 56, y: 60 + Math.floor(i / 4) * 56, w: 44 }));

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
function frontierPrints(db, regionState) {
  if (!hasFeature(db, 'frontier')) return null;
  const f = regionState?.frontier;
  if (!f?.prints || !(regionState.championCleared || Object.values(f.best || {}).some(Boolean))) return null;
  return group(`${placeKo(db.frontier)} 기념프린트`, frontierPlaces(db.frontier).map(({ id, nameKo }) => {
    const print = f.prints[id] || 'none';
    return row(nameKo, printMedal(print), { pkPrint: `${id}:${print}` });
  }), { pkPrints: '1' });
}

/** Other Battle Zone records, one line each (medal = text of a gold medal). */
function battleZoneSummary(db, regionState) {
  const rows = [];
  const add = (id, label, value, medal) => rows.push(row(label, el('span', { className: 'pk-tcx-val' }, [
    medal ? el('span', { className: 'pk-fr-medal is-gold' }, [el('i', { 'aria-hidden': 'true' }), medal]) : null,
    el('strong', { text: value }),
  ]), { pkZone: `${id}:${value}` }));
  const stamps = regionState?.battleground?.defeatedIds?.length || 0;
  if (hasFeature(db, 'battleground') && (regionState?.championCleared || stamps)) {
    add('battleground', '승부처 도장', `${stamps}/${TRAINER_IDS.length}`, stamps === TRAINER_IDS.length ? '올클리어 트로피' : '');
  }
  const resort = hasFeature(db, 'resort') ? resortSummary(regionState) : null;
  if (resort?.villa) add('villa', '별장 가구', `${resort.placed}/${resort.total}`);
  if (resort) add('ribbons', '포켓몬 리본', `${resort.ribbons}개`);
  return rows.length ? group('배틀존', rows, { pkZoneSummary: '1' }) : null;
}

/** Every region that can be played on one sheet; only read from the region states. */
function allRegionRecords(db, allRegions, regions) {
  if (!allRegions || !regions) return null;
  const playable = regions.filter((r) => r.playable);
  const isBase = (key) => key === String(db.pokedex?.species?.[key]?.dexId);
  const nationalTotal = Object.keys(db.pokedex?.species || {}).filter(isBase).length;
  const allCaught = new Set(playable.flatMap((r) => [...getDexSets(allRegions[r.id]).caught]).filter(isBase));
  const champCount = playable.filter((r) => allRegions[r.id]?.championCleared).length;
  return group('전 지방 기록', [
    row('전국도감 포획', `${allCaught.size} / ${nationalTotal}종`, { pkAllCaught: '1' }),
    row('챔피언 달성', `${champCount} / ${playable.length}지방`, { pkAllChamp: '1' }),
    ...playable.map((r) => {
      const rs = allRegions[r.id];
      const value = rs?.started ? `배지 ${getBadgeCount(rs)}/${r.totalBadges} · ${rs.championCleared ? '챔피언' : '도전자'} · 도감 ${getDexSets(rs).caught.size}종` : '아직 시작 전';
      return row(r.nameKo, value, { pkRegionRecord: r.id });
    }),
  ], { pkAllRegions: '1' });
}

/** Fewest turns up the Trainer Tower, one line for each course finished so far. */
function towerRecords(db, regionState) {
  if (!hasFeature(db, 'trainerTower')) return null;
  const best = regionState?.trainerTower?.best;
  const rows = Object.values(COURSES).filter(({ id }) => best?.[id] > 0).map(({ id, nameKo }) => row(nameKo, `${num(best[id])}턴`, { pkTower: `${id}:${best[id]}` }));
  return rows.length ? group('트레이너타워 최고 기록', rows, { pkTowerRecords: '1' }) : null;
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
        el('div', { className: 'pk-tcx-hof-party' }, party.filter((mon) => mon?.key || mon?.speciesKey).map((mon) => el('div', null, [
          monSprite(db, mon, 'box', 32),
          el('span', { text: `${monName(db, mon)} Lv.${mon.level || 1}` }),
        ]))),
      ]);
    }) : el('div', { className: 'pk-tcx-none', text: '아직 전당 등록 기록이 없어요.' })),
  ]);
}

function buildBadgeCase(db, regionState) {
  const caption = el('div', { className: 'pk-tcx-caption' });
  const badges = getRules(db).badges || [];
  const slots = badgeSlots(db, badges.length);
  const art = configOf(db).badgeCase?.image;
  const box = el('div', { className: `pk-badge-case${art ? '' : ' is-bare'}` }, [
    art ? makeImg(art, `${regionShortKo(db)} 배지 케이스`, { cls: 'pk-tcx-art', pixel: true }) : null,
  ]);
  badges.slice(0, slots.length).forEach((badge, i) => {
    const slot = slots[i];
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
        scrollChildIntoView(caption.closest('.pk-modal-body'), caption);
      },
    }, [makeImg(badge.icon || `ui/badge_${badge.index}.png`, badge.nameKo, { pixel: true })]));
  });
  return [box, caption];
}

export function renderTrainerCard(db, regionState, { allRegions = null, regions = null, onClose } = {}) {
  const badgeCount = getBadgeCount(regionState);
  const stars = cardStars(db, regionState);
  const starCount = stars.filter(([done]) => done).length;
  const next = stars.find(([done]) => !done);
  const gender = getPlayerGender(regionState);
  const name = getPlayerName(regionState);

  const hero = assetOf(db, `card_${gender}`) ?? playerArt(db, gender, 'card');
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
    makeImg(hero, name, { cls: `pk-tcx-hero is-${gender} ${hero.startsWith('trainers/') ? 'is-battle' : ''}`.trim(), pixel: true }),
  ]);

  const back = el('div', { className: 'pk-tcx-back' }, [
    group('', [
      row('모험하는 지방', regionOf(db).nameKo),
      row('칭호', regionState?.championCleared ? textOf(db, 'championKo') : '도전자'),
      row('모은 배지', `${badgeCount}/${regionOf(db).totalBadges}`),
      row('카드의 별', `${starCount}/${stars.length}`),
      next ? row('다음 별', next[1]) : null,
      next?.[2] ? el('p', { className: 'pk-tcx-note', text: next[2] }) : null,
      hasCoinCase(regionState) ? row('게임코너 코인', `${num(coinsOf(regionState))}개`, { pkCoins: '1' }) : null,
    ]),
    frontierPrints(db, regionState),
    battleZoneSummary(db, regionState),
    towerRecords(db, regionState),
    hallOfFame(db, regionState),
    allRegionRecords(db, allRegions, regions),
  ]);

  const { backdrop } = createModal({
    name: 'trainer-card',
    title: '트레이너 카드',
    subtitle: `배지 ${badgeCount}/${regionOf(db).totalBadges}`,
    size: 'pk-modal-md',
    onClose,
    bodyChildren: [el('div', { className: `pk-tcx is-star${starCount}` }, [front, ...buildBadgeCase(db, regionState), back])],
  });
  return backdrop;
}
