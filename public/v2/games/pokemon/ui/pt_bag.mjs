// The bag modal and its TM pocket (the department store shows the same TM list).

import { TM_PRICE, machineBlock, machineCatalog, machineCount } from '../engine/machines.mjs';
import {
  CATEGORY_KO,
  el,
  scrollChildIntoView,
  iconBagPlaceholder,
  itemImg,
  getItem,
  getRules,
  getTypeKo,
  typePill,
  monName,
  monHp,
  hpFillClass,
  shinyStar,
  lvText,
  monSprite,
  isHmUnlocked,
  getMoney,
  formatMoney,
  getParty,
  isEvolutionItem,
  isTargetedItem,
  isUsableItem,
  getTargetHint,
  createModal,
} from './menu_kit.mjs';

// ---------------------------------------------------------------------------
// 4. Bag (7 pockets + HM no-slot tab)
// ---------------------------------------------------------------------------

const BAG_TABS = [
  ['all', '전체'],
  ['medicine', '회복'],
  ['balls', '볼'],
  ['battle', '배틀·스프레이'],
  ['held', '지닌 도구·진화'],
  ['berries', '열매'],
  ['key', '중요한 도구'],
  ['tms', '기술머신'],
  ['hms', '비전스킬(HM)'],
];

/** Shared search for the department store, bag and admin's unlimited practice moves. */
export function buildTmPocket(db, regionState, { devMode = false, onTeachMove, tmState = {}, onPeek, onBuy }) {
  const catalog = devMode ? null : machineCatalog(db);
  const allMoves = Object.values(db.moves)
    .filter(m => devMode || (catalog.has(m.slug) && (onBuy || machineCount(regionState, m.slug) > 0)))
    .sort((a, b) => String(a.nameKo || a.slug).localeCompare(String(b.nameKo || b.slug), 'ko'));
  const types = [...new Set(allMoves.map((m) => m.type).filter(Boolean))];
  // `tmState` lives in the caller so search/filters survive the modal being rebuilt after teaching.
  let query = String(tmState.query || '').trim().toLowerCase();
  let typeFilter = tmState.type || '';
  let catFilter = tmState.cat || '';
  let pickingMove = null;

  if (!allMoves.length) {
    return el('div', { className: 'pk-empty', text: '보유한 기술머신이 없어요. 장막 백화점 3층에서 구매할 수 있어요.' });
  }
  const countEl = el('span', { className: 'pk-xs pk-muted' });
  const compatible = el('input', { type: 'checkbox', checked: tmState.compatible, onChange: e => {
    tmState.compatible = e.target.checked;
    pickingMove = null;
    renderList();
  } });
  const listEl = el('div', { className: 'pk-item-list pk-tm-list', dataset: { pkTmList: '1' } });

  const searchInput = el('input', {
    type: 'search',
    className: 'pk-input',
    placeholder: '기술 이름 검색 (한글·영문)',
    'aria-label': '기술머신 검색',
    dataset: { pkTmSearch: '1' },
    onInput: (e) => {
      tmState.query = String(e.target.value || '');
      query = tmState.query.trim().toLowerCase();
      pickingMove = null;
      renderList();
    },
  });
  const typeSelect = el('select', {
    className: 'pk-input pk-dev-select',
    'aria-label': '타입 필터',
    onChange: (e) => {
      typeFilter = e.target.value;
      tmState.type = typeFilter;
      pickingMove = null;
      renderList();
    },
  }, [
    el('option', { value: '', text: '모든 타입' }),
    ...types.map((t) => el('option', { value: t, text: getTypeKo(db, t) })),
  ]);
  const catSelect = el('select', {
    className: 'pk-input pk-dev-select',
    'aria-label': '분류 필터',
    onChange: (e) => {
      catFilter = e.target.value;
      tmState.cat = catFilter;
      pickingMove = null;
      renderList();
    },
  }, [
    el('option', { value: '', text: '모든 분류' }),
    ...Object.entries(CATEGORY_KO).map(([k, v]) => el('option', { value: k, text: v })),
  ]);

  function matches(m) {
    if (typeFilter && m.type !== typeFilter) return false;
    if (catFilter && m.category !== catFilter) return false;
    if (!query) return true;
    return String(m.nameKo || '').toLowerCase().includes(query)
      || String(m.nameEn || '').toLowerCase().includes(query)
      || String(m.slug).includes(query);
  }

  function renderList() {
    const party = getParty(regionState);
    const shown = allMoves.filter(m => matches(m) && (!compatible.checked ||
      party.some(mon => !machineBlock(db, regionState, mon, m.slug, devMode))));
    countEl.textContent = `${shown.length} / ${allMoves.length}종`;
    listEl.replaceChildren();
    if (!shown.length) {
      listEl.appendChild(el('div', { className: 'pk-empty', text: '조건에 맞는 기술이 없어요.' }));
      return;
    }
    for (const m of shown) {
      const isOpen = pickingMove === m.slug;
      const wrap = el('div', { className: 'pk-stack', style: { gap: '6px' } });
      wrap.appendChild(el('div', {
        className: 'pk-item-row pk-bagx-row',
        dataset: { pkTm: m.slug },
        onMouseEnter: () => onPeek?.(m),
        onClick: () => onPeek?.(m),
      }, [
        m.type ? typePill(db, m.type) : null,
        el('div', { className: 'pk-item-info' }, [
          el('div', { className: 'pk-row', style: { gap: '6px' } }, [
            el('strong', { text: m.nameKo || m.slug }),
            el('span', { className: 'pk-pill', text: devMode ? '×999' : `×${machineCount(regionState, m.slug)}` }),
          ]),
          el('span', {
            className: 'pk-xs pk-muted',
            text: `${CATEGORY_KO[m.category] || '-'} · 위력 ${m.power || '-'} · 명중 ${m.accuracy ?? '-'} · PP ${m.pp ?? '-'}`,
          }),
        ]),
        el('div', { className: 'pk-item-actions' }, [
          el('button', {
            type: 'button',
            className: `pk-btn pk-btn-sm ${isOpen ? '' : 'pk-btn-primary'}`,
            text: isOpen ? '취소' : onBuy ? '구매 보기' : '가르치기',
            onClick: () => {
              pickingMove = isOpen ? null : m.slug;
              renderList();
              const current = listEl.querySelector('[data-pk-tm="' + m.slug + '"]');
              if (!isOpen) scrollChildIntoView(listEl.closest('.pk-bagx-list, .pk-modal-body'), current?.parentElement);
            },
          }),
        ]),
      ]));
      if (isOpen) {
        if (onBuy) {
          const learners = party.filter(mon => !machineBlock(db, regionState, mon, m.slug)).map(mon => monName(db, mon));
          wrap.appendChild(el('div', { className: 'pk-card-sub pk-stack pk-tm-buy' }, [
            el('span', { className: 'pk-xs pk-muted', text: m.descKo }),
            el('span', { className: 'pk-small', text: learners.length ? '배울 수 있는 포켓몬 · ' + learners.join(', ') : '지금 파티에서 새로 배울 포켓몬이 없어요.' }),
            el('button', { type: 'button', className: 'pk-btn pk-btn-primary', dataset: { pkBuyTm: m.slug },
              text: getMoney(regionState) < TM_PRICE ? `${formatMoney(TM_PRICE)} · 돈 부족` : `1개 구매 · ${formatMoney(TM_PRICE)}`, disabled: getMoney(regionState) < TM_PRICE,
              onClick: () => {
                if (onBuy(m)) pickingMove = null;
                renderList();
              },
            }),
          ]));
          listEl.appendChild(wrap);
          continue;
        }
        const grid = el('div', { className: 'pk-target-grid', style: { paddingLeft: '8px' } });
        if (!party.length) {
          grid.appendChild(el('div', { className: 'pk-empty', text: '파티에 포켓몬이 없어요.' }));
        }
        party.forEach((mon, idx) => {
          const blocked = machineBlock(db, regionState, mon, m.slug, devMode);
          grid.appendChild(el('button', {
            type: 'button',
            className: 'pk-target-card',
            disabled: Boolean(blocked),
            onClick: () => onTeachMove?.(m.slug, idx),
          }, [
            monSprite(db, mon, 'box', 36),
            el('div', { className: 'pk-stack', style: { gap: '2px', flex: '1', minWidth: '0' } }, [
              el('div', { className: 'pk-row-between', style: { gap: '4px' } }, [
                el('strong', { style: { fontSize: '12px' } }, [monName(db, mon), shinyStar(mon)]),
                el('span', { className: 'pk-xs pk-muted', text: lvText(mon) }),
              ]),
              el('span', {
                className: 'pk-xs',
                style: { color: blocked ? 'var(--muted)' : 'var(--good)' },
                text: blocked || ((mon.moves || []).length < 4 ? '바로 배우기' : '기술 교체'),
              }),
            ]),
          ]));
        });
        wrap.appendChild(grid);
      }
      listEl.appendChild(wrap);
    }
  }

  searchInput.value = tmState.query || '';
  typeSelect.value = typeFilter;
  catSelect.value = catFilter;
  renderList();
  return el('div', { className: 'pk-stack', style: { gap: '8px' } }, [
    el('div', { className: 'pk-dev-filter' }, [searchInput, typeSelect, catSelect]),
    el('div', { className: 'pk-row-between' }, [
      el('label', { className: 'pk-dev-check pk-xs' }, [compatible, '파티가 배울 수 있는 기술만']),
      countEl,
    ]),
    listEl,
  ]);
}

// bag_sprite_<gender>.png is a 64x512 sheet: 8 frames, one per open pocket.

// Session-only: the pocket that was open last.
let bagLastTab = 'all';

export function renderBag(db, regionState, { onUseItem, onClose, devMode = false, onTeachMove, initialTab, tmState, recentOpen = false } = {}) {
  const tabs = BAG_TABS;
  const hasTab = (want) => tabs.some(([id]) => id === want);
  let activeTab = hasTab(initialTab) ? initialTab : hasTab(bagLastTab) ? bagLastTab : 'all';
  bagLastTab = activeTab;
  let pickingSlug = null;
  let tmPocket = null;
  let peekKey = null;

  const tabsEl = el('div', { className: 'pk-tabs pk-bagx-tabs' });
  const contentEl = el('div', { className: 'pk-bagx-list' });
  const detailEl = el('div', { className: 'pk-bagx-detail' });
  const recentEl = el('div', { className: 'pk-bagx-recent', hidden: true });

  /** Party cards to use a targeted item on. */
  function targetCards(item, slug, opts) {
    const party = getParty(regionState);
    const grid = el('div', { className: 'pk-target-grid' });
    if (!party.length) grid.appendChild(el('div', { className: 'pk-empty', text: '파티에 포켓몬이 없어요.' }));
    party.forEach((mon, idx) => {
      const hint = getTargetHint(db, mon, item, regionState);
      const { cur, max, pct } = monHp(mon);
      grid.appendChild(el('button', {
        type: 'button',
        className: 'pk-target-card',
        disabled: !hint.ok,
        onClick: () => onUseItem?.(slug, idx, mon, opts),
      }, [
        monSprite(db, mon, 'box', 36),
        el('div', { className: 'pk-stack', style: { gap: '2px', flex: '1', minWidth: '0' } }, [
          el('div', { className: 'pk-row-between', style: { gap: '4px' } }, [
            el('strong', { style: { fontSize: '12px' } }, [monName(db, mon), shinyStar(mon)]),
            el('span', { className: 'pk-xs pk-muted', text: lvText(mon) }),
          ]),
          el('div', { className: 'pk-hp-track', style: { height: '5px' } }, [
            el('div', { className: `pk-hp-fill ${hpFillClass(pct)}`, style: { width: `${pct}%` } }),
          ]),
          el('div', { className: 'pk-row-between pk-xs' }, [
            el('span', { className: 'pk-muted', text: `${cur}/${max}` }),
            el('span', { style: { color: hint.ok ? 'var(--good)' : 'var(--muted)' }, text: hint.label }),
          ]),
        ]),
      ]));
    });
    return grid;
  }

  /** The last used item, one tap away above the tabs; it stays open while the same item is used again. */
  function renderRecent(open) {
    const slug = regionState?.recentItem;
    const item = slug ? getItem(db, slug) : null;
    const count = Number(regionState?.bag?.[slug] || 0);
    recentEl.hidden = !item || count <= 0 || !isUsableItem(db, item) || typeof onUseItem !== 'function';
    if (recentEl.hidden) return;
    const targeted = isTargetedItem(db, item);
    recentEl.replaceChildren(
      itemImg(item, 30),
      el('div', { className: 'pk-item-info' }, [
        el('span', { className: 'pk-xs pk-muted', text: '최근에 쓴 도구' }),
        el('strong', { className: 'pk-bagx-name', text: `${item.nameKo} ×${count}` }),
      ]),
      el('button', {
        type: 'button',
        className: `pk-btn pk-btn-sm ${open ? '' : 'pk-btn-primary'}`,
        dataset: { pkBagRecent: slug },
        text: open ? '취소' : '바로 쓰기',
        onClick: () => (targeted ? renderRecent(!open) : onUseItem(slug, null, null, { recent: true })),
      }),
      ...(open && targeted ? [targetCards(item, slug, { recent: true })] : []),
    );
  }

  function showDetail(d) {
    detailEl.replaceChildren();
    if (!d) {
      detailEl.appendChild(el('span', { className: 'pk-bagx-detail-text pk-muted', text: '도구를 고르면 여기에 설명이 표시돼요.' }));
      return;
    }
    detailEl.appendChild(el('div', { className: 'pk-bagx-detail-icon' }, [d.icon || iconBagPlaceholder(22)]));
    detailEl.appendChild(el('div', { className: 'pk-bagx-detail-body' }, [
      el('div', { className: 'pk-row', style: { gap: '6px' } }, [
        el('strong', { text: d.title }),
        ...(d.pills || []).map((p) => el('span', { className: 'pk-pill', text: p })),
      ]),
      el('span', { className: 'pk-bagx-detail-text', text: d.text || '설명이 없는 도구예요.' }),
    ]));
  }

  function markPeek() {
    for (const row of contentEl.querySelectorAll('[data-pk-bag-peek]')) {
      row.classList.toggle('is-peek', row.dataset.pkBagPeek === peekKey);
    }
  }

  function itemDetail(item, count) {
    const pills = [`×${count}`];
    if (item.category) pills.push(item.category);
    if (Number(item.sellPrice) > 0) pills.push(`팔 때 ${formatMoney(item.sellPrice)}`);
    return { icon: itemImg(item, 40), title: item.nameKo || item.slug, pills, text: item.effectKo || '' };
  }

  function matchesTab(item) {
    if (activeTab === 'all') return true;
    if (activeTab === 'held') return item.pocket === 'held' || isEvolutionItem(db, item.slug);
    return item.pocket === activeTab;
  }

  function renderTabs() {
    tabsEl.replaceChildren();
    for (const [id, label] of tabs) {
      tabsEl.appendChild(el('button', {
        type: 'button',
        className: `pk-tab ${activeTab === id ? 'is-active' : ''}`,
        dataset: { pkBagTab: id },
        text: label,
        onClick: () => {
          if (activeTab === id) return;
          activeTab = id;
          bagLastTab = id;
          pickingSlug = null;
          peekKey = null;
          renderTabs();
          renderContent();
        },
      }));
    }
  }

  function renderContent() {
    contentEl.replaceChildren();
    if (activeTab === 'tms') {
      // Built once so the search box keeps focus and its text while the list filters.
      if (!tmPocket) {
        tmPocket = buildTmPocket(db, regionState, { devMode, onTeachMove, tmState, onPeek: (m) => {
          showDetail({
            icon: m.type ? typePill(db, m.type) : null,
            title: m.nameKo || m.slug,
            pills: [CATEGORY_KO[m.category] || '-', `위력 ${m.power || '-'}`, `명중 ${m.accuracy ?? '-'}`, `PP ${m.pp ?? '-'}`],
            text: m.descKo || '',
          });
        } });
      }
      contentEl.appendChild(tmPocket);
      showDetail({ title: '기술머신', pills: [devMode ? 'DEV · ×999' : '1회용'], text: devMode ? '모든 기술을 횟수 제한 없이 가르칠 수 있어요.' : '기술을 배우면 1개를 사용해요. 장막 백화점 3층에서 구매할 수 있어요.' });
      return;
    }
    if (activeTab === 'hms') {
      const hms = getRules(db).hms || [];
      const list = el('div', { className: 'pk-item-list' });
      const hmDetail = (hm) => ({
        title: `${hm.code} ${hm.nameKo}`,
        pills: [isHmUnlocked(regionState, hm) ? '해금됨' : `배지 ${hm.unlockBadge} 필요`],
        text: hm.fieldEffectKo || '',
      });
      for (const hm of hms) {
        const unlocked = isHmUnlocked(regionState, hm);
        const key = `hm:${hm.id}`;
        const peek = () => {
          peekKey = key;
          markPeek();
          showDetail(hmDetail(hm));
        };
        list.appendChild(el('div', {
          className: 'pk-item-row pk-bagx-row',
          dataset: { pkBagPeek: key },
          onMouseEnter: peek,
          onClick: peek,
        }, [
          el('div', {
            className: 'pk-pill',
            style: { minWidth: '52px', justifyContent: 'center' },
            text: hm.code,
          }),
          el('div', { className: 'pk-item-info' }, [
            el('strong', { text: hm.nameKo, style: { fontSize: '14px' } }),
            el('span', { className: 'pk-xs pk-muted', text: hm.fieldEffectKo }),
          ]),
          el('span', {
            className: `pk-pill ${unlocked ? 'pk-pill-good' : ''}`,
            text: unlocked ? '해금됨' : `배지 ${hm.unlockBadge} 필요`,
          }),
        ]));
      }
      contentEl.appendChild(list);
      showDetail({
        title: '비전스킬',
        pills: [],
        text: '기술 슬롯을 차지하지 않고, 배지·스토리 진행에 따라 필드 비전스킬이 자동으로 해금돼요.',
      });
      markPeek();
      return;
    }

    const bag = regionState?.bag || {};
    const entries = Object.entries(bag)
      .filter(([, count]) => Number(count) > 0)
      .map(([slug, count]) => ({ slug, count: Number(count), item: getItem(db, slug) }))
      .filter((e) => e.item && matchesTab(e.item));

    if (!entries.length) {
      contentEl.appendChild(el('div', { className: 'pk-empty', text: '이 주머니에 보관 중인 도구가 없어요.' }));
      showDetail(null);
      return;
    }

    const list = el('div', { className: 'pk-item-list' });
    if (!entries.some((e) => `item:${e.slug}` === peekKey)) peekKey = `item:${entries[0].slug}`;

    for (const { slug, count, item } of entries) {
      const usable = isUsableItem(db, item);
      const targeted = isTargetedItem(db, item);
      const isOpen = pickingSlug === slug;
      const key = `item:${slug}`;
      const peek = () => {
        if (peekKey !== key) {
          peekKey = key;
          markPeek();
        }
        showDetail(itemDetail(item, count));
      };
      if (peekKey === key) showDetail(itemDetail(item, count));

      const wrap = el('div', { className: 'pk-stack', style: { gap: '6px' } });
      wrap.appendChild(el('div', {
        className: 'pk-item-row pk-bagx-row',
        dataset: { pkBagPeek: key },
        onMouseEnter: peek,
        onClick: peek,
      }, [
        itemImg(item, 30),
        el('div', { className: 'pk-item-info' }, [
          el('strong', { className: 'pk-bagx-name', text: item.nameKo || slug }),
          el('span', { className: 'pk-xs pk-muted pk-bagx-cat', text: item.category || '' }),
        ]),
        el('span', { className: 'pk-bagx-count', text: `×${count}` }),
        el('div', { className: 'pk-item-actions' }, [
          usable && typeof onUseItem === 'function'
            ? el('button', {
                type: 'button',
                className: `pk-btn pk-btn-sm ${isOpen ? '' : 'pk-btn-primary'}`,
                text: isOpen ? '취소' : '사용',
                onClick: () => {
                  if (targeted) {
                    pickingSlug = isOpen ? null : slug;
                    peekKey = key;
                    renderContent();
                  } else {
                    onUseItem(slug, null, null);
                  }
                },
              })
            : el('span', {
                className: 'pk-pill',
                text: item.pocket === 'balls' ? '배틀용' : item.pocket === 'held' ? '지닌 도구' : item.pocket === 'key' ? '중요한 도구' : '보관',
              }),
        ]),
      ]));

      if (isOpen && targeted) {
        const targetGrid = targetCards(item, slug);
        targetGrid.style.paddingLeft = '8px';
        wrap.appendChild(targetGrid);
      }
      list.appendChild(wrap);
    }
    contentEl.appendChild(list);
    markPeek();
  }

  renderTabs();
  renderContent();
  renderRecent(recentOpen);

  const { backdrop } = createModal({
    name: 'bag',
    title: '가방',
    subtitle: devMode ? 'DEV · 모든 도구 ×999 무한' : '',
    size: 'pk-modal-lg',
    onClose,
    bodyChildren: [
      el('div', { className: 'pk-bagx' }, [
        recentEl,
        tabsEl,
        el('div', { className: 'pk-bagx-main' }, [contentEl]),
      ]),
      detailEl,
    ],
  });
  return backdrop;
}
