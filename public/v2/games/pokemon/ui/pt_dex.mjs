// The Pokédex in Platinum colours: steel frame, ruled list, the entry on white cards (styles: pt_dex_style.mjs).

import { hasNationalDex } from '../engine/state.mjs';
import { withJosa } from '../engine/story.mjs';
import { habitatLines } from './habitats.mjs';
import {
  STAT_META,
  assetUrl,
  el,
  fluidSprite,
  getAbility,
  getDexSets,
  getItem,
  getMove,
  getParty,
  getSinnohOrder,
  getSpecies,
  getSpeciesMap,
  getTypeKo,
  iconLock,
  makeImg,
  monKey,
  monSprite,
  scrollChildIntoView,
} from './menu_kit.mjs';
import { createPtModal, ptBall, ptButton, ptType } from './pt_kit.mjs';

const GROWTH_KO = {
  slow: '느림',
  medium: '보통',
  fast: '빠름',
  'medium-slow': '조금 느림',
  'slow-then-very-fast': '불규칙',
  'fast-then-very-slow': '변동',
};

/** Official category (e.g. 어린잎포켓몬); falls back to the rarity class. */
function dexClassKo(sp) {
  if (sp?.genusKo) return sp.genusKo;
  if (sp?.isMythical) return '환상의 포켓몬';
  if (sp?.isLegendary) return '전설의 포켓몬';
  return '일반 포켓몬';
}

function evolutionHint(db, rule) {
  const parts = [];
  if (rule.gender) parts.push(rule.gender === 'female' ? '암컷' : '수컷');
  if (rule.timeOfDay) parts.push(rule.timeOfDay === 'day' ? '낮(04~20시)' : '밤(20~04시)');
  if (rule.happiness) parts.push('친밀도 ' + rule.happiness + ' 이상');
  if (rule.knownMove) parts.push(getMove(db, rule.knownMove).nameKo + ' 습득');
  if (rule.heldItem) parts.push(getItem(db, rule.heldItem).nameKo + ' 지니기');
  if (rule.partyKey) parts.push(getSpecies(db, rule.partyKey).nameKo + ' 동행');
  if (rule.stageId) parts.push(db.story?.stages.find(s => s.id === rule.stageId)?.locationKo);
  if (rule.trigger === 'use-item') parts.push(getItem(db, rule.item).nameKo + ' 사용');
  else parts.push(rule.minLevel ? 'Lv.' + rule.minLevel + ' 이상' : '레벨업');
  return parts.filter(Boolean).join(' · ');
}

/** Fallback entry for species without an official text, composed only from recorded data (types, abilities, evolution, capture rate). */
function dexSummaryKo(db, sp) {
  const types = (sp.types || []).map((t) => getTypeKo(db, t)).join('·');
  const abilities = (sp.abilities || []).map((slug) => getAbility(db, slug)?.nameKo || slug).join(' / ');
  const parts = [`${types} 타입 포켓몬.`];
  if (abilities) parts.push(`특성은 ${abilities}.`);
  const evos = (sp.evolutions || []).map((ev) => {
    const to = getSpecies(db, ev.toKey)?.nameKo;
    if (!to) return null;
    if (ev.item) return `${withJosa(getItem(db, ev.item)?.nameKo || ev.item, '으로', '로')} ${to}`;
    if (ev.minLevel) return `Lv.${ev.minLevel}에 ${to}`;
    if (ev.happiness) return `친밀도가 높으면 ${to}`;
    return `특수한 조건으로 ${to}`;
  }).filter(Boolean);
  parts.push(evos.length ? `${withJosa(evos.join(', '), '으로', '로')} 진화한다.` : '더 진화하지 않는다.');
  parts.push(`포획률 ${sp.captureRate ?? '-'} · 성장 ${GROWTH_KO[sp.growthRate] || sp.growthRate || '-'}.`);
  return parts.join(' ');
}

/** Species met or owned as shiny (`rs.shinySeen` is recorded when a shiny shows up in battle). */
function getShinyKeys(regionState) {
  const owned = [
    ...getParty(regionState),
    ...(regionState?.boxes || []).flat(),
    ...(regionState?.activeBattle?.enemySide?.team || []),
  ].filter((m) => m?.shiny === true).map(monKey);
  return new Set([...(regionState?.shinySeen || []).map(String), ...owned]);
}

/** Every bundled species (232, forms included) in National Dex order; the base form comes before its other forms. */
function getNationalOrder(db) {
  return Object.entries(getSpeciesMap(db))
    .map(([key, sp]) => ({ key, dexId: Number(sp?.dexId) || 9999, base: key === String(sp?.dexId) ? 0 : 1 }))
    .sort((a, b) => a.dexId - b.dexId || a.base - b.base || a.key.localeCompare(b.key))
    .map((e) => e.key);
}

// Session-only: the Pokédex opens on the list that was open last.
const dexMemory = { mode: 'sinnoh' };

const FILTERS = [
  ['all', '전체'],
  ['seen', '발견'],
  ['caught', '포획'],
  ['unseen', '미발견'],
];
const dexLabel = (mode) => (mode === 'national' ? '전국 도감' : '신오 도감');

/** White card with a coloured title bar, the same one as on the detail page. */
const card = (cls, title, right, children) => el('section', { className: `pk-mdv-card ${cls}`.trim(), 'aria-label': title }, [
  el('div', { className: 'pk-mdv-bar' }, [el('h3', { text: title }), right ? el('span', { className: 'pk-mdv-hint', text: right }) : null]),
  ...children,
]);

export function renderPokedex(db, regionState, { devMode = false, onClose } = {}) {
  const { seen, caught } = getDexSets(regionState);
  const shinyKeys = getShinyKeys(regionState);
  const national = hasNationalDex(regionState, devMode);
  const order = { sinnoh: getSinnohOrder(db), national: national ? getNationalOrder(db) : [] };
  let mode = national && dexMemory.mode === 'national' ? 'national' : 'sinnoh';
  let shinyView = false;
  let filter = 'all';
  let query = '';
  const firstKey = () => order[mode].find((k) => seen.has(k)) || order[mode][0] || null;
  let selectedKey = firstKey();
  const rowByKey = new Map();

  const numberOf = (sp) => String(mode === 'sinnoh' && sp.sinnohNo ? sp.sinnohNo : sp.dexId || '').padStart(3, '0');
  const countLine = () => {
    const keys = order[mode];
    return `발견 ${keys.filter((k) => seen.has(k)).length} / ${keys.length} · 포획 ${keys.filter((k) => caught.has(k)).length} / ${keys.length}`;
  };

  const modeEl = el('div', { className: 'pk-pt-seg', role: 'group', 'aria-label': '도감 종류' });
  const filterEl = el('div', { className: 'pk-pt-seg', role: 'group', 'aria-label': '보기' });
  const searchInput = el('input', {
    type: 'search',
    className: 'pk-input',
    placeholder: '이름 또는 번호',
    'aria-label': '도감 검색',
    onInput: (e) => {
      query = e.target.value.trim().toLowerCase();
      renderList();
    },
  });
  const listEl = el('div', { className: 'pk-dexx-list pk-pt-scroll' });
  const detailEl = el('div', { className: 'pk-dexx-detail pk-pt-scroll' });

  const { backdrop, head } = createPtModal({
    name: 'pokedex',
    title: dexLabel(mode),
    subtitle: countLine(),
    size: 'pk-modal-lg',
    cls: 'pk-dexx-win',
    onClose,
    bodyChildren: [
      el('div', { className: 'pk-pt-tools' }, [modeEl, searchInput, filterEl]),
      el('div', { className: 'pk-dexx' }, [el('div', { className: 'pk-dexx-frame' }, [listEl]), detailEl]),
    ],
  });

  const seg = (label, on, props) => el('button', { type: 'button', className: on ? 'is-active' : '', 'aria-pressed': String(on), text: label, ...props });

  function renderTools() {
    modeEl.replaceChildren(...(national
      ? ['sinnoh', 'national'].map((m) => seg(dexLabel(m), mode === m, { dataset: { pkDexMode: m }, onClick: () => setMode(m) }))
      : [el('span', { className: 'pk-dexx-lockhint', dataset: { pkDexLock: '1' } }, [iconLock(12), el('span', { text: '전국 도감은 전당에 오르면 열려요' })])]));
    filterEl.replaceChildren(...FILTERS.map(([id, label]) => seg(label, filter === id, {
      onClick: () => {
        filter = id;
        renderTools();
        renderList();
      },
    })));
    head.querySelector('.pk-modal-title').textContent = dexLabel(mode);
    head.querySelector('.pk-modal-sub').textContent = countLine();
  }

  function setMode(next) {
    if (mode === next) return;
    mode = next;
    dexMemory.mode = next;
    if (!order[mode].includes(selectedKey)) selectedKey = firstKey();
    shinyView = false;
    renderTools();
    renderList();
    renderDetail();
    scrollChildIntoView(listEl, rowByKey.get(selectedKey));
  }

  function selectKey(key, { reveal = false } = {}) {
    const paintRow = (on) => {
      rowByKey.get(selectedKey)?.classList.toggle('is-selected', on);
      rowByKey.get(selectedKey)?.setAttribute('aria-pressed', String(on));
    };
    paintRow(false);
    selectedKey = key;
    shinyView = false;
    paintRow(true);
    if (reveal && rowByKey.get(key)) scrollChildIntoView(listEl, rowByKey.get(key));
    renderDetail();
    detailEl.scrollTop = 0;
  }

  function matches(key) {
    const sp = getSpecies(db, key);
    if (!sp) return false;
    if (filter === 'seen' && !seen.has(key)) return false;
    if (filter === 'caught' && !caught.has(key)) return false;
    if (filter === 'unseen' && seen.has(key)) return false;
    if (!query) return true;
    const byName = seen.has(key) && `${sp.nameKo || ''} ${sp.nameEn || ''}`.toLowerCase().includes(query);
    return byName || numberOf(sp).includes(query);
  }

  function renderList() {
    rowByKey.clear();
    const keys = order[mode].filter(matches);
    if (!keys.length) {
      listEl.replaceChildren(el('div', { className: 'pk-dexx-none', text: '조건에 맞는 포켓몬이 없어요.' }));
      return;
    }
    listEl.replaceChildren(...keys.map((key) => {
      const sp = getSpecies(db, key);
      const isSeen = seen.has(key);
      const isCaught = caught.has(key);
      const on = selectedKey === key;
      const row = el('button', {
        type: 'button',
        className: `pk-dexx-row ${isCaught ? 'is-caught' : isSeen ? 'is-seen' : 'is-unseen'} ${on ? 'is-selected' : ''}`,
        'aria-pressed': String(on),
        dataset: { pkDexKey: key },
        onClick: () => selectKey(key),
      }, [
        el('span', { className: 'pk-dexx-no', text: numberOf(sp) }),
        isSeen
          ? makeImg(sp.sprites?.box || `pokemon/box/${key}.png`, sp.nameKo, { size: 32, pixel: true })
          : makeImg('ui/pokedex/unseen_icon.png', '', { size: 22, pixel: true, cls: 'pk-dexx-unseen' }),
        el('span', { className: 'pk-dexx-row-name', text: isSeen ? sp.nameKo : '???' }),
        isCaught ? el('span', { className: 'pk-ball-mark pk-px', title: '포획함', role: 'img', 'aria-label': '포획함', style: { backgroundImage: `url("${assetUrl('ui/party/member_ball.png')}")` } }) : null,
      ]);
      rowByKey.set(key, row);
      return row;
    }));
  }

  function renderDetail() {
    const key = selectedKey;
    const sp = getSpecies(db, key);
    if (!sp) {
      detailEl.replaceChildren(el('div', { className: 'pk-dexx-none', text: '도감 항목을 선택하세요.' }));
      return;
    }
    const isCaught = caught.has(key);
    const known = isCaught || seen.has(key);
    const canShiny = known && (devMode || shinyKeys.has(String(key)));
    const shinyOn = canShiny && shinyView;
    const bs = sp.baseStats || {};

    const portrait = el('div', { className: 'pk-dexx-portrait' }, [
      el('div', { className: `pk-mdv-stage ${known ? '' : 'is-unseen'}`.trim(), dataset: { pkDexShiny: shinyOn ? '1' : null } }, [
        shinyOn ? el('span', { className: 'pk-shiny-star pk-dexx-shinymark', 'aria-hidden': 'true', text: '★' }) : null,
        known
          ? fluidSprite(monSprite(db, { key, shiny: shinyOn }, 'front', 96), 'pk-dexx-big')
          : fluidSprite(makeImg('ui/pokedex/unseen_icon.png', '미발견', { size: 64, pixel: true }), 'pk-dexx-unseen'),
      ]),
    ]);
    const fact = (label, children) => el('div', { className: 'pk-mdv-fact' }, [el('span', { text: label }), el('div', {}, children)]);
    const entry = el('section', { className: 'pk-mdv-card pk-dexx-entry', 'aria-label': '도감 항목' }, [
      el('div', { className: 'pk-mdv-bar' }, [
        el('h3', {}, [
          el('span', { className: 'pk-dexx-num', text: `${mode === 'sinnoh' && sp.sinnohNo ? '' : '전국 '}No.${numberOf(sp)}` }),
          el('span', { className: 'pk-dexx-name', text: known ? `${sp.nameKo}${sp.formKo ? ` (${sp.formKo})` : ''}` : '???' }),
        ]),
        el('span', { className: 'pk-dexx-state' }, [isCaught ? ptBall() : null, el('span', { text: isCaught ? '포획' : known ? '발견' : '미발견' })]),
      ]),
      el('div', { className: 'pk-dexx-top' }, [
        portrait,
        el('div', { className: 'pk-dexx-facts' }, [
          fact('분류', [el('strong', { text: isCaught ? dexClassKo(sp) : '???' })]),
          fact('타입', [el('span', { className: 'pk-dexx-types' }, known ? (sp.types || []).map((t) => ptType(db, t)) : [el('strong', { text: '???' })])]),
          fact('키', [el('strong', { text: isCaught ? `${sp.heightM ?? '-'} m` : '??? m' })]),
          fact('몸무게', [el('strong', { text: isCaught ? `${sp.weightKg ?? '-'} kg` : '??? kg' })]),
          fact('영어 이름', [el('strong', { text: known ? sp.nameEn || '-' : '???' })]),
          canShiny ? ptButton(shinyOn ? '★ 이로치 보는 중' : '★ 이로치 보기', {
            tone: shinyOn ? 'main' : '',
            cls: 'pk-dexx-shinybtn',
            'aria-pressed': String(shinyOn),
            dataset: { pkDex: 'shiny' },
            onClick: () => {
              shinyView = !shinyView;
              renderDetail();
            },
          }) : null,
        ]),
      ]),
      el('p', {
        className: 'pk-dexx-desc',
        text: isCaught
          ? (sp.flavorKo || dexSummaryKo(db, sp))
          : known ? '포획하면 분류·종족값·진화 정보가 도감에 기록돼요.' : '만나면 모습과 타입이 도감에 기록돼요.',
      }),
    ]);

    const total = STAT_META.reduce((sum, [k]) => sum + Number(bs[k] || 0), 0);
    const stats = card('is-stats', '종족값', isCaught ? `합계 ${total}` : '포획하면 공개', [
      el('div', { className: 'pk-dexx-stats' }, STAT_META.map(([k, label]) => {
        const val = Number(bs[k] || 0);
        return el('div', { className: 'pk-dexx-stat' }, [
          el('span', { text: label }),
          el('strong', { text: isCaught ? String(val) : '?' }),
          el('span', { className: 'pk-ivev-bar is-iv' }, [el('i', { style: { width: isCaught ? `${Math.min(100, Math.round((val / 160) * 100))}%` : '0%' } })]),
        ]);
      })),
    ]);

    const places = known ? habitatLines(db, regionState, key) : ['발견하면 출현 정보를 볼 수 있어요.'];
    const habitat = card('pk-dexx-habitat', '출현 지역 · 획득 방법', '', [
      el('ul', {}, places.map((text) => el('li', { text }))),
    ]);

    const routes = new Map();
    for (const rule of (isCaught ? sp.evolutions || [] : [])) {
      if (!getSpecies(db, rule.toKey) || rule.trigger === 'trade' || rule.minBeauty) continue;
      if (!routes.has(rule.toKey)) routes.set(rule.toKey, []);
      routes.get(rule.toKey).push(evolutionHint(db, rule));
    }
    const evolution = routes.size ? card('is-moves', '진화', '', [
      el('div', { className: 'pk-dexx-evos' }, [...routes].map(([to, hints]) => ptButton('', {
        cls: 'pk-dexx-evo',
        dataset: { pkDexEvo: to },
        onClick: () => selectKey(to, { reveal: true }),
      }, [
        el('strong', { text: `→ ${getSpecies(db, to).nameKo}` }),
        el('span', { text: hints.join(' 또는 ') }),
      ]))),
    ]) : null;

    detailEl.replaceChildren(...[entry, habitat, stats, evolution].filter(Boolean));
  }

  renderTools();
  renderList();
  renderDetail();
  return backdrop;
}
