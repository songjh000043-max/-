// The Platinum Pokédex: crimson shell, olive index screen, green entry screen (styles: pt_dex_style.mjs).

import { DAYTIME_KO, NIGHT_KO } from '../engine/clock.mjs';
import { evolutionNote } from '../engine/pokemon.mjs';
import { UNOWN, dexLooks, lookHow, seenLooks } from '../engine/looks.mjs';
import { configOf, dexGoalOf, dexOrderOf, regionOf } from '../engine/region.mjs';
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
  getSpecies,
  getSpeciesMap,
  getTypeKo,
  iconLock,
  makeImg,
  monKey,
  monSprite,
  scrollChildIntoView,
} from './menu_kit.mjs';
import { getPokemonSprite, withLook } from './assets.mjs';
import { createItemDex } from './pt_item_dex.mjs';
import { createPtModal, ptButton, ptShiny, ptType } from './pt_kit.mjs';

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
  if (rule.timeOfDay) parts.push(rule.timeOfDay === 'day' ? `낮(${DAYTIME_KO})` : `밤(${NIGHT_KO})`);
  parts.push(evolutionNote(rule));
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
  if (sp.hiddenAbility) parts.push(`숨겨진 특성은 ${getAbility(db, sp.hiddenAbility)?.nameKo || sp.hiddenAbility}.`);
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

/** Every species in National Dex order. Its forms stand in its own entry (`모습`). */
function getNationalOrder(db) {
  return Object.entries(getSpeciesMap(db)).filter(([key, sp]) => key === String(sp?.dexId)).map(([key]) => key).sort((a, b) => a - b);
}

// Session-only: the Pokédex opens on the side and the list that were open last.
const dexMemory = { kind: 'mon', mode: 'region' };

const FILTERS = [
  ['all', '전체'],
  ['seen', '발견'],
  ['caught', '포획'],
  ['missing', '못 잡음'], // met, but not caught yet
  ['unseen', '미발견'],
];

/** The species' own name; the data name of a Pokémon with several looks also tells the first look (`West Shellos`). */
const englishName = (sp) => String(sp.nameEn || '-').replace(/^(Plant|Overcast|West|Altered|Normal) | A$/, '');

/** Gold title bar of the entry screen with a blue-framed window under it. */
const card = (cls, title, right, children) => el('section', { className: `pk-dexx-card ${cls}`.trim(), 'aria-label': title }, [
  el('div', { className: 'pk-dexx-bar' }, [el('h3', { text: title }), right ? el('span', { text: right }) : null]),
  el('div', { className: 'pk-dexx-pane' }, [el('div', { className: 'pk-dexx-pane-in' }, children)]),
]);

const fact = (label, children) => el('div', { className: 'pk-dexx-fact' }, [el('span', { text: label }), el('div', {}, children)]);

/** Corner cursor of the list: one L-shaped image, mirrored for each corner. */
const rowCursor = () => el('span', { className: 'pk-dexx-cursor', 'aria-hidden': 'true' }, [0, 1, 2, 3].map(() => el('i', { style: { backgroundImage: `url("${assetUrl('ui/pokedex/cursor.png')}")` } })));

/** What was met and caught in `states` together. */
function dexRecord(db, states) {
  const sets = states.map((rs) => getDexSets(rs));
  return {
    seen: new Set(sets.flatMap((s) => [...s.seen])),
    caught: new Set(sets.flatMap((s) => [...s.caught])),
    shinyKeys: new Set(states.flatMap((rs) => [...getShinyKeys(rs)])),
    looksMet: (key) => states.flatMap((rs) => seenLooks(db, rs, key)),
  };
}

/** `allRegions` (region states by id) + `regions` (`regions.json`): the National side counts every region together. */
export function renderPokedex(db, regionState, { devMode = false, allRegions = null, regions = null, onClose } = {}) {
  const own = dexRecord(db, [regionState]);
  const everywhere = allRegions ? dexRecord(db, Object.values(allRegions)) : own;
  const national = hasNationalDex(regionState, devMode) || Boolean(allRegions && Object.values(allRegions).some((r) => hasNationalDex(r, false)));
  // One line each of the regions that can be played: its records and the species of its own Pokédex.
  const lands = (allRegions && regions ? regions.filter((r) => r.playable) : []).map((r) => ({
    name: r.nameKo,
    ...getDexSets(allRegions[r.id]),
    native: new Set((db.pokedex?.dexes?.[r.id] || []).map(String)),
  }));
  const order = { region: dexOrderOf(db), national: national ? getNationalOrder(db) : [] };
  const firstNo = configOf(db).dexStart ?? 1; // the number of the first entry
  const regionNo = new Map(order.region.map((key, i) => [key, i + firstNo]));
  const goal = dexGoalOf(db);
  const dexLabel = (m) => (m === 'national' ? '전국도감' : regionOf(db).dexNameKo);
  let mode = national && dexMemory.mode === 'national' ? 'national' : 'region';
  let shinyView = false;
  let lookView = null; // id of the look picked in `모습`; null = the first one met
  let filter = 'all';
  let query = '';
  const activeSets = (m) => (m === 'national' ? everywhere : own);
  const firstKey = () => order[mode].find((k) => activeSets(mode).seen.has(k)) || order[mode][0] || null;
  let selectedKey = firstKey();
  const rowByKey = new Map();
  const told = new Set(); // not met yet, but looked at in this window: the row and the entry both say the name

  const inRegion = (key) => mode === 'region' && regionNo.has(key);
  const numberOf = (key) => String((inRegion(key) ? regionNo.get(key) : getSpecies(db, key)?.dexId) ?? '').padStart(3, '0');
  const countLine = () => {
    const keys = order[mode];
    const { seen, caught } = activeSets(mode);
    // Some of them are given out from elsewhere: the full Pokédex does without, so the head counts only the others.
    const asked = configOf(db).dexStart === undefined || mode === 'national' ? keys : goal;
    return `발견 ${asked.filter((k) => seen.has(k)).length} / ${asked.length} · 포획 ${keys.filter((k) => caught.has(k)).length} / ${keys.length}`;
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
      revealRow();
      // The only one found opens by itself.
      if (query && rowByKey.size === 1 && !rowByKey.has(selectedKey)) selectKey([...rowByKey.keys()][0]);
    },
  });
  const listEl = el('div', { className: 'pk-dexx-list pk-pt-scroll' });
  // Species window of the index screen: the picked Pokémon (wide screens only).
  const peekEl = el('div', { className: 'pk-dexx-peek', 'aria-hidden': 'true' });
  const cursorEl = rowCursor();
  const detailEl = el('div', { className: 'pk-dexx-detail pk-pt-scroll' });

  const kindEl = el('div', { className: 'pk-pt-seg pk-dexx-kind', role: 'group', 'aria-label': '도감' });
  const leds = el('span', { className: 'pk-dexx-leds', 'aria-hidden': 'true' }, [el('i'), el('i'), el('i')]);
  const toolsEl = el('div', { className: 'pk-pt-tools' });
  const monView = el('div', { className: 'pk-dexx' }, [el('div', { className: 'pk-dexx-frame' }, [peekEl, listEl]), detailEl]);
  let itemDex = null;

  const { backdrop, head, body } = createPtModal({
    name: 'pokedex',
    title: dexLabel(mode),
    subtitle: countLine(),
    size: 'pk-modal-lg',
    cls: 'pk-dexx-win',
    onClose,
    bodyChildren: [toolsEl, monView],
  });

  const seg = (label, on, props) => el('button', { type: 'button', className: on ? 'is-active' : '', 'aria-pressed': String(on), text: label, ...props });

  function renderTools() {
    modeEl.replaceChildren(...(national
      ? ['region', 'national'].map((m) => seg(dexLabel(m), mode === m, { dataset: { pkDexMode: m }, onClick: () => setMode(m) }))
      : [el('span', { className: 'pk-dexx-lockhint', dataset: { pkDexLock: '1' } }, [iconLock(12), el('span', { text: '전국도감은 챔피언이 된 뒤 연구소에서 받아요' })])]));
    filterEl.replaceChildren(...FILTERS.map(([id, label]) => seg(label, filter === id, {
      onClick: () => {
        filter = id;
        renderTools();
        renderList();
        revealRow();
      },
    })));
    renderHead();
  }

  function renderHead() {
    const items = Boolean(itemDex) && dexMemory.kind === 'item'; // closed on that side last time: `showKind` makes it, after the first drawing
    head.querySelector('.pk-modal-title').textContent = items ? '도구 도감' : dexLabel(mode);
    head.querySelector('.pk-modal-sub').textContent = items ? `모두 ${itemDex.count}종` : countLine();
  }

  /** 포켓몬 | 도구: each side keeps its own list, search and place while the window is open. */
  function showKind(kind) {
    dexMemory.kind = kind;
    const items = kind === 'item';
    if (items) itemDex ??= createItemDex(db, regionState, { card, fact, cursor: rowCursor() });
    kindEl.replaceChildren(...[['mon', '포켓몬'], ['item', '도구']].map(([id, label]) => seg(label, id === kind, {
      dataset: { pkDexKind: id },
      onClick: () => { if (id !== dexMemory.kind) showKind(id); },
    })));
    toolsEl.replaceChildren(leds, kindEl, ...(items ? itemDex.tools : [modeEl, searchInput, filterEl]));
    body.replaceChildren(toolsEl, items ? itemDex.view : monView);
    renderHead();
    if (items) itemDex.reveal();
    else revealRow();
  }

  /** The list always shows the row whose entry is open. */
  const revealRow = () => {
    const row = rowByKey.get(selectedKey);
    if (row?.isConnected) scrollChildIntoView(listEl, row);
  };

  function setMode(next) {
    if (mode === next) return;
    mode = next;
    dexMemory.mode = next;
    if (!order[mode].includes(selectedKey)) selectedKey = firstKey();
    if (selectedKey) told.add(selectedKey);
    shinyView = false;
    lookView = null;
    renderTools();
    renderList();
    renderDetail();
    revealRow();
  }

  function selectKey(key, { reveal = false } = {}) {
    const paintRow = (on) => {
      rowByKey.get(selectedKey)?.classList.toggle('is-selected', on);
      rowByKey.get(selectedKey)?.setAttribute('aria-pressed', String(on));
    };
    paintRow(false);
    selectedKey = key;
    shinyView = false;
    lookView = null;
    told.add(key);
    const name = rowByKey.get(key)?.querySelector('.pk-dexx-row-name');
    if (name) name.replaceWith(rowName(key));
    paintRow(true);
    rowByKey.get(key)?.append(cursorEl);
    if (reveal && rowByKey.get(key)) scrollChildIntoView(listEl, rowByKey.get(key));
    renderDetail();
    detailEl.scrollTop = 0;
  }

  function matches(key) {
    const sp = getSpecies(db, key);
    if (!sp) return false;
    const { seen, caught } = activeSets(mode);
    if (filter === 'seen' && !seen.has(key)) return false;
    if (filter === 'caught' && !caught.has(key)) return false;
    if (filter === 'missing' && (!seen.has(key) || caught.has(key))) return false;
    if (filter === 'unseen' && seen.has(key)) return false;
    if (!query) return true;
    const byName = `${sp.nameKo || ''} ${sp.nameEn || ''}`.toLowerCase().includes(query);
    return byName || numberOf(key).includes(query);
  }

  /** `???` until the Pokémon was met, looked up by name or looked at. */
  function rowName(key) {
    const { nameKo } = getSpecies(db, key);
    const named = activeSets(mode).seen.has(key) || told.has(key) || Boolean(query);
    return el('span', { className: `pk-dexx-row-name ${named && nameKo.length > 7 ? 'is-long' : ''}`.trim(), text: named ? nameKo : '???' });
  }

  function renderList() {
    rowByKey.clear();
    const keys = order[mode].filter(matches);
    if (!keys.length) {
      listEl.replaceChildren(el('div', { className: 'pk-dexx-none', text: filter === 'missing' && !query ? '만난 포켓몬은 모두 잡았어요!' : '조건에 맞는 포켓몬이 없어요.' }));
      return;
    }
    listEl.replaceChildren(...keys.map((key) => {
      const sp = getSpecies(db, key);
      const isSeen = activeSets(mode).seen.has(key);
      const isCaught = activeSets(mode).caught.has(key);
      const on = selectedKey === key;
      const row = el('button', {
        type: 'button',
        className: `pk-dexx-row ${isCaught ? 'is-caught' : isSeen ? 'is-seen' : 'is-unseen'} ${on ? 'is-selected' : ''}`,
        'aria-pressed': String(on),
        dataset: { pkDexKey: key },
        onClick: () => selectKey(key),
      }, [
        el('span', { className: 'pk-dexx-no', text: numberOf(key) }),
        rowName(key),
        isSeen ? makeImg(sp.sprites?.box || `pokemon/box/${key}.png`, '', { size: 32, pixel: true, cls: 'pk-dexx-icon', lazy: true }) : null,
        isCaught ? el('span', { className: 'pk-ball-mark pk-px', title: '잡은 포켓몬', role: 'img', 'aria-label': '잡은 포켓몬' }) : null,
        on ? cursorEl : null,
      ]);
      rowByKey.set(key, row);
      return row;
    }));
  }

  /** National side: where it was caught (or only met) and which regions' Pokédex has it. One in none counts for the first. */
  function regionLines(key) {
    if (mode !== 'national' || !lands.length) return [];
    const line = (attr, label, list) => (list.length ? el('li', { text: `${label} · ${list.map((r) => r.name).join(', ')}`, dataset: { [attr]: list.map((r) => r.name).join(',') } }) : null);
    const caughtIn = lands.filter((r) => r.caught.has(key));
    const homes = lands.filter((r) => r.native.has(key));
    return [
      line('pkDexCaughtRegions', '잡은 지방', caughtIn) ?? line('pkDexSeenRegions', '만난 지방', lands.filter((r) => r.seen.has(key))),
      line('pkDexNativeRegions', '나오는 지방', homes.length ? homes : [lands[0]]),
    ].filter(Boolean);
  }

  const lookImg = (l, shiny, size) => makeImg(getPokemonSprite(withLook(db, l.species, l.look), 'front', shiny), l.ko, { size, pixel: true });

  function renderDetail() {
    const key = selectedKey;
    const entrySp = getSpecies(db, key);
    if (!entrySp) {
      peekEl.replaceChildren();
      detailEl.replaceChildren(el('div', { className: 'pk-dexx-none' }));
      return;
    }
    const { seen, caught, shinyKeys, looksMet } = activeSets(mode);
    const isCaught = caught.has(key);
    const known = isCaught || seen.has(key);
    const looks = known ? dexLooks(db, key) : [];
    const met = new Set(devMode ? looks.map((l) => l.id) : looks.length ? looksMet(key) : []);
    const at = looks.find((l) => l.id === lookView) || looks.find((l) => met.has(l.id)) || looks[0] || null;
    // A form with numbers of its own brings its types, size and stats; a weather form only its picture and types.
    const sp = at ? { ...entrySp, ...at.species } : entrySp;
    const canShiny = known && (devMode || shinyKeys.has(String(key)));
    const shinyOn = canShiny && shinyView;
    const bs = sp.baseStats || {};

    // Not met yet: only the shadow of the Pokémon.
    const picture = (cls) => {
      const img = fluidSprite(at ? lookImg(at, shinyOn, 160) : monSprite(db, { key, shiny: shinyOn }, 'front', 160), cls);
      img.classList.toggle('is-shadow', !known);
      return img;
    };
    peekEl.replaceChildren(picture('pk-dexx-peek-mon'));

    const portrait = el('div', { className: `pk-dexx-portrait ${known ? '' : 'is-unseen'}`.trim(), dataset: { pkDexShiny: shinyOn ? '1' : null } }, [
      shinyOn ? el('span', { className: 'pk-dexx-shinymark' }, [ptShiny({ shiny: true })]) : null,
      picture('pk-dexx-big'),
    ]);
    const entry = el('section', { className: 'pk-dexx-entry', 'aria-label': '도감 항목' }, [
      el('div', { className: 'pk-dexx-ribbon' }, [
        el('span', { className: `pk-dexx-emblem ${isCaught ? 'is-caught' : ''}`.trim(), 'aria-hidden': 'true' }),
        el('h3', {}, [
          el('span', { className: 'pk-dexx-num', text: `${inRegion(key) ? '' : '전국 '}No.${numberOf(key)}` }),
          el('span', { className: 'pk-dexx-name', text: entrySp.nameKo }),
        ]),
        el('span', { className: 'pk-dexx-genus' }, isCaught ? [dexClassKo(sp).replace(/포켓몬$/, ''), el('wbr'), '포켓몬'] : ['???']),
        el('span', { className: 'pk-dexx-state', text: isCaught ? '포획' : known ? '발견' : '미발견' }),
      ]),
      el('div', { className: 'pk-dexx-top' }, [
        portrait,
        el('div', { className: 'pk-dexx-side' }, [
          el('div', { className: 'pk-dexx-facts' }, [
            fact('타입', [el('span', { className: 'pk-dexx-types' }, known ? (sp.types || []).map((t) => ptType(db, t)) : [el('strong', { text: '???' })])]),
            fact('키', [el('strong', { text: isCaught ? `${sp.heightM ?? '-'}\u00a0m` : '???\u00a0m' })]),
            fact('몸무게', [el('strong', { text: isCaught ? `${sp.weightKg ?? '-'}\u00a0kg` : '???\u00a0kg' })]),
            fact('영어 이름', [el('strong', { className: known && englishName(entrySp).split(/[ -]/).some((w) => w.length > 7) ? 'is-long' : '', text: known ? englishName(entrySp) : '???' })]),
          ]),
          canShiny ? ptButton(shinyOn ? '원래 색 보기' : '이로치 보기', {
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
      el('div', { className: 'pk-dexx-pane is-desc' }, [
        el('p', {
          className: 'pk-dexx-desc pk-dexx-pane-in',
          text: isCaught
            ? (sp.flavorKo || dexSummaryKo(db, sp))
            : known ? '포획하면 분류와 종족값, 진화도 기록돼요.' : '만나면 모습과 타입이 기록돼요.',
        }),
      ]),
    ]);

    // Unown's letters say it all; every other look shows its picture.
    const letters = key === UNOWN;
    const looksCard = looks.length ? card('is-looks', '모습', `${met.size} / ${looks.length}`, [
      el('div', { className: `pk-dexx-looks ${letters ? 'is-letters' : ''}`.trim() }, looks.map((l) => {
        const on = l === at;
        return ptButton(letters ? (met.has(l.id) ? l.ko : '·') : '', {
          tone: on ? 'main' : '',
          cls: 'pk-dexx-look',
          disabled: !met.has(l.id),
          'aria-pressed': String(on),
          'aria-label': met.has(l.id) ? l.ko : '아직 못 본 모습',
          dataset: { pkDexLook: l.id || 'plain' },
          onClick: () => {
            lookView = l.id;
            renderDetail();
          },
        }, letters ? null : [met.has(l.id) ? lookImg(l, shinyOn, 40) : null, el('span', { text: met.has(l.id) ? l.ko : '???' })]);
      })),
      lookHow(db, key) ? el('p', { className: 'pk-dexx-how', text: lookHow(db, key) }) : null,
    ]) : null;

    const total = STAT_META.reduce((sum, [k]) => sum + Number(bs[k] || 0), 0);
    const stats = card('is-stats', '종족값', isCaught ? `합계 ${total}` : '포획하면 보여요', [
      el('div', { className: 'pk-dexx-stats' }, STAT_META.map(([k, label]) => {
        const val = Number(bs[k] || 0);
        return el('div', { className: 'pk-dexx-stat' }, [
          el('span', { text: label }),
          el('strong', { text: isCaught ? String(val) : '?' }),
          el('span', { className: 'pk-dexx-gauge' }, [el('i', { style: { width: isCaught ? `${Math.min(100, Math.round((val / 160) * 100))}%` : '0%' } })]),
        ]);
      })),
    ]);

    const places = habitatLines(db, regionState, getSpecies(db, at?.id) ? at.id : key);
    const habitat = card('pk-dexx-habitat', '만날 수 있는 곳', '', [
      el('ul', {}, [...regionLines(key), ...places.map((text) => el('li', { text }))]),
    ]);

    const held = Object.entries(sp.heldItems || {});
    const same = held.length === 2 && held[0][1] === held[1][1];
    const holds = isCaught && held.length ? card('pk-dexx-habitat is-holds', '야생에서 지닌 도구', '', [
      el('ul', {}, (same ? [['always', held[0][1]]] : held).map(([often, slug]) => el('li', { dataset: { pkDexHold: slug } }, [
        `${getItem(db, slug)?.nameKo || slug} · ${{ always: '늘 지니고 있어요', common: '자주 지니고 있어요', rare: '가끔 지니고 있어요' }[often]}`,
      ]))),
    ]) : null;

    const routes = new Map();
    for (const rule of (isCaught ? sp.evolutions || [] : [])) {
      if (!getSpecies(db, rule.toKey) || rule.trigger === 'trade') continue;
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

    detailEl.replaceChildren(...[entry, looksCard, habitat, holds, stats, evolution].filter(Boolean));
  }

  if (selectedKey) told.add(selectedKey);
  renderTools();
  renderList();
  renderDetail();
  showKind(dexMemory.kind);
  requestAnimationFrame(revealRow); // the window is on the page by then
  return backdrop;
}
