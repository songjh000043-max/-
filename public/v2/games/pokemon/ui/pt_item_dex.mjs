// The item side of the Pokédex: every item, TM and HM by pocket, with what it does and where it is found
// (engine/item_sources.mjs). Drawn with the parts of pt_dex.mjs (styles: pt_dex_style.mjs).

import { allDexItems, itemSources } from '../engine/item_sources.mjs';
import { machineCount } from '../engine/machines.mjs';
import { veilHidden } from '../engine/story.mjs';
import { CATEGORY_KO, categoryKo, el, fluidSprite, formatMoney, isHmUnlocked, getRules, itemImg, itemMatches, scrollChildIntoView } from './menu_kit.mjs';
import { POCKETS, discIcon } from './pt_bag.mjs';
import { ptType } from './pt_kit.mjs';

// Session-only: the pocket and the item that were open last.
const memory = { pocket: 'all', slug: null };

const pocketKo = (id) => POCKETS.find(([pocket]) => pocket === id)?.[1] || '도구';

/**
 * `{ tools, view, count }`: the search box and pocket choice for the lid, the list + entry, and the number of items.
 * `card`, `fact` and `cursor` are the parts of the Pokémon entry.
 */
export function createItemDex(db, regionState, { card, fact, cursor }) {
  const items = allDexItems(db);
  const rowBySlug = new Map();
  let query = '';
  if (!items.some((it) => it.slug === memory.slug)) memory.slug = items[0]?.slug;

  const picture = (item) => (item.pocket === 'tms' || item.pocket === 'hms' ? discIcon(item.move?.type || 'normal') : itemImg(item, 32, { lazy: true }));
  const owned = (item) => {
    if (item.pocket === 'tms') return machineCount(regionState, item.move.slug);
    return Number(regionState?.bag?.[item.slug] || 0);
  };

  const listEl = el('div', { className: 'pk-dexx-list pk-pt-scroll', dataset: { pkItemList: '1' } });
  const detailEl = el('div', { className: 'pk-dexx-detail pk-pt-scroll' });
  const view = el('div', { className: 'pk-dexx is-items' }, [el('div', { className: 'pk-dexx-frame' }, [listEl]), detailEl]);
  const search = el('input', {
    type: 'search',
    className: 'pk-input',
    placeholder: '도구 이름',
    'aria-label': '도구 검색',
    onInput: () => {
      query = search.value;
      renderList();
      // The only one found opens by itself.
      if (query.trim() && rowBySlug.size === 1 && !rowBySlug.has(memory.slug)) select([...rowBySlug.keys()][0]);
    },
  });
  const pocket = el('select', {
    className: 'pk-input pk-dexx-pocket',
    'aria-label': '주머니',
    onChange: () => {
      memory.pocket = pocket.value;
      listEl.scrollTop = 0;
      renderList();
    },
  }, POCKETS.map(([id, label]) => el('option', { value: id, text: id === 'all' ? '모든 주머니' : label })));
  pocket.value = memory.pocket;

  function select(slug) {
    const paint = (on) => {
      const row = rowBySlug.get(memory.slug);
      row?.classList.toggle('is-selected', on);
      row?.setAttribute('aria-pressed', String(on));
      if (on) row?.append(cursor);
    };
    paint(false);
    memory.slug = slug;
    paint(true);
    renderDetail();
    detailEl.scrollTop = 0;
  }

  function renderList() {
    rowBySlug.clear();
    const shown = items.filter((it) => (memory.pocket === 'all' || it.pocket === memory.pocket) && itemMatches(it, query));
    listEl.replaceChildren(...(shown.length ? shown.map((item) => {
      const on = item.slug === memory.slug;
      const row = el('button', {
        type: 'button',
        className: `pk-dexx-row is-item ${on ? 'is-selected' : ''}`.trim(),
        'aria-pressed': String(on),
        dataset: { pkDexItem: item.slug },
        onClick: () => select(item.slug),
      }, [
        el('span', { className: 'pk-dexx-itemicon' }, [picture(item)]),
        el('span', { className: `pk-dexx-row-name ${item.nameKo.length > 9 ? 'is-long' : ''}`.trim(), text: item.nameKo }),
        on ? cursor : null,
      ]);
      rowBySlug.set(item.slug, row);
      return row;
    }) : [el('div', { className: 'pk-dexx-none', text: '조건에 맞는 도구가 없어요.' })]));
  }

  function renderDetail() {
    const item = items.find((it) => it.slug === memory.slug);
    if (!item) return;
    const { move } = item;
    const sources = veilHidden(db, regionState, itemSources(db, item.slug));
    const strong = (text) => [el('strong', { text })];
    const price = (n) => (n > 0 ? formatMoney(n) : '-');
    const facts = item.pocket === 'tms' ? [
      fact('타입', [ptType(db, move.type)]),
      fact('분류', strong(CATEGORY_KO[move.category] || '-')),
      fact('위력 · 명중', strong(`${move.power || '-'} · ${move.accuracy ?? '-'}`)),
      fact('가방', strong(owned(item) ? '가지고 있어요' : '아직 없어요')),
    ] : item.pocket === 'hms' ? [
      fact('분류', strong('비전기술')),
      fact('상태', strong(isHmUnlocked(regionState, getRules(db).hms.find((hm) => `hm-${hm.id}` === item.slug)) ? '쓸 수 있어요' : '아직 쓸 수 없어요')),
    ] : [
      fact('분류', strong(categoryKo(item) || pocketKo(item.pocket))),
      fact('사는 값', strong(sources.some((line) => line.endsWith('원')) ? price(item.buyPrice) : '-')),
      fact('파는 값', strong(item.pocket === 'key' ? '-' : price(item.sellPrice))),
      fact('가방', strong(`${owned(item)}개`)),
    ];
    detailEl.replaceChildren(
      el('section', { className: 'pk-dexx-entry', 'aria-label': '도구 항목' }, [
        el('div', { className: 'pk-dexx-ribbon' }, [
          el('h3', {}, [el('span', { className: 'pk-dexx-name', text: item.nameKo })]),
          el('span', { className: 'pk-dexx-state', text: pocketKo(item.pocket) }),
        ]),
        el('div', { className: 'pk-dexx-top' }, [
          el('div', { className: 'pk-dexx-portrait' }, [
            move || item.pocket === 'hms' ? el('span', { className: 'pk-dexx-disc' }, [picture(item)]) : fluidSprite(itemImg(item, 128), 'pk-dexx-itempic'),
          ]),
          el('div', { className: 'pk-dexx-side' }, [el('div', { className: 'pk-dexx-facts' }, facts)]),
        ]),
        el('div', { className: 'pk-dexx-pane is-desc' }, [
          el('p', { className: 'pk-dexx-desc pk-dexx-pane-in', text: item.effectKo || move?.descKo || '' }),
        ]),
      ]),
      card('pk-dexx-habitat', '구하는 곳', sources.length ? `${sources.length}곳` : '', [
        el('ul', { dataset: { pkItemSources: item.slug } }, (sources.length ? sources : ['미발견']).map((text) => el('li', { text }))),
      ]),
    );
  }

  renderList();
  renderDetail();
  return {
    tools: [search, pocket],
    view,
    count: items.length,
    /** After the view is on screen: brings the item that was open last into the list's window. */
    reveal: () => scrollChildIntoView(listEl, rowBySlug.get(memory.slug)),
  };
}
