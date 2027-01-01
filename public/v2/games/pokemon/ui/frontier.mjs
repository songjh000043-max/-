/** Battle Frontier screens: one hub modal (runs, records, BP exchange, move tutor). Rules live in engine/frontier.mjs. */
import { backInView, isOpen, tapOnce } from './menu_kit.mjs';
import * as F from '../engine/frontier.mjs';
import { withJosa } from '../engine/josa.mjs';
import { loadFrontier, regionOf } from '../engine/region.mjs';
import { standsAt } from '../engine/town_services.mjs';
import { keepScroll } from './battle_controls.mjs';
import { createNotice, el, facilityPartyPicker, getItem, getMove, getSpecies, getTypeKo, hpBar, makeImg, monName, monSprite, printMedal, renderMoveLearnModal, shinyStar } from './menus.mjs';
import { discIcon } from './pt_bag.mjs';
import { facModal, ptCoin, shopItemRow, shopPane } from './pt_fac.mjs';
import { playLearn } from './pt_learn.mjs';
import { ptType } from './pt_kit.mjs';
import { STATUS_LABELS } from './assets.mjs';


/** The counters a town can list beside the Frontier itself. */
const COUNTERS = {
  bp_exchange: { tab: 'shop', label: 'BP 교환소', sub: '도구·기술머신' },
  move_tutor: { tab: 'tutor', label: '기술가르침', sub: 'BP로 배우기' },
};
const TABS = [['run', '도전'], ['records', '기록'], ['shop', 'BP 교환소'], ['tutor', '기술가르침']];
const bpKo = (n) => `${Number(n || 0).toLocaleString('ko-KR')} BP`;
const R = '.game-host[data-game="pokemon"]';

const CSS = `
${R} .pk-fr .pk-btn, ${R} .pk-fr .pk-tab { min-height: 40px; }
${R} .pk-fr .pk-btn { white-space: normal; word-break: keep-all; }
${R} .pk-fr-body { display: flex; flex-direction: column; gap: 10px; min-width: 0; }
${R} .pk-fr-body p { margin: 0; line-height: 1.5; word-break: keep-all; }
${R} .pk-fr-head { display: flex; flex-wrap: wrap-reverse; align-items: flex-start; justify-content: space-between; gap: 6px 8px; min-width: 0; }
${R} .pk-fr-head > .pk-tabs { min-width: 0; max-width: 100%; }
${R} .pk-fr-bp { flex: none; min-width: 72px; min-height: 44px; margin-left: auto; }
${R} .pk-fr-body > :is(p, .pk-fr-small, .pk-fr-title, .pk-fr-bar, .pk-fr-step), ${R} .pk-fr-body > .pk-fr-bar .pk-fr-small, ${R} .pk-fr-acts > p { color: #fff; text-shadow: 1px 1px 0 #292929; }
${R} .pk-fr-body > .pk-fr-step .pk-btn { text-shadow: none; }
${R} .pk-fr-list { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(250px, 100%), 1fr)); gap: 8px; }
${R} .pk-fr-card {
  display: grid; grid-template-columns: 56px minmax(0, 1fr); align-items: center; gap: 10px; min-height: 64px; padding: 8px 12px 8px 8px;
  border: 2px solid #314a62; border-radius: 0; background: var(--surface); color: var(--ink); font: inherit; text-align: left; min-width: 0;
}
${R} button.pk-fr-card { cursor: pointer; }
${R} button.pk-fr-card:hover:not(:disabled) { background: var(--sub); }
${R} button.pk-fr-card:disabled, ${R} .pk-fr-type:disabled { opacity: 1; background: #e4ecf0; color: #5f6b73; cursor: default; }
${R} :is(button.pk-fr-card, .pk-fr-type):disabled :is(small, .pk-fr-small) { color: inherit; }
${R} button.pk-fr-card:disabled > img { opacity: .5; }
${R} .pk-fr-card.is-on { border-color: #f05800; box-shadow: inset 0 0 0 2px #f05800; }
${R} .pk-fr-card img { image-rendering: pixelated; }
${R} .pk-fr-text { display: flex; flex-direction: column; gap: 3px; min-width: 0; }
${R} .pk-fr-text > strong { font-size: 14px; overflow-wrap: anywhere; }
${R} .pk-fr-line { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 6px; min-width: 0; }
${R} .pk-fr-mon-types { display: inline-flex; flex: none; gap: 4px; }
${R} .pk-fr-small { font-size: 12px; color: var(--muted); line-height: 1.45; word-break: keep-all; }
${R} .pk-fr-no {
  display: inline-grid; place-items: center; width: 20px; height: 20px; border-radius: 50%; background: var(--ink); color: var(--surface);
  font-size: 12px; font-weight: 700; flex: none;
}
${R} .pk-fr-bar { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; }
${R} .pk-fr-dots { display: flex; gap: 4px; }
${R} .pk-fr-dots i { width: 14px; height: 8px; border: 2px solid #292929; background: #6a7362; }
${R} .pk-fr-dots i.is-on { background: #62ff62; }
${R} .pk-fr-partners { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 6px; }
${R} .pk-fr-partner {
  display: flex; flex-direction: column; align-items: center; gap: 2px; min-width: 0; padding: 4px 2px 6px;
  border: 2px solid #314a62; border-radius: 0; background: var(--surface); color: var(--ink); font: inherit; font-size: 13px; font-weight: 700; cursor: pointer;
}
${R} .pk-fr-partner img { image-rendering: pixelated; }
${R} .pk-fr-partner:hover { background: var(--sub); }
${R} .pk-fr-partner.is-on { border-color: #f05800; box-shadow: inset 0 0 0 2px #f05800; }
${R} .pk-fr-services { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(240px, 100%), 1fr)); gap: 6px; }
${R} .pk-fr-foe { display: flex; align-items: center; gap: 12px; }
${R} .pk-fr-foe .pk-fr-text { flex: 1 1 auto; }
${R} .pk-fr-foe-team { display: flex; flex: none; }
${R} .pk-fr-acts { display: flex; flex-wrap: wrap; gap: 8px; }
${R} .pk-fr .pk-modal-body { padding-bottom: 14px; }
${R} .pk-fr-acts > .pk-btn { flex: 1 1 84px; }
${R} .pk-fr-acts > p { flex: 1 0 100%; }
${R} .pk-fr-acts > .pk-btn-primary { flex: 2 1 150px; min-height: 46px; }
${R} .pk-fr-acts.is-even > .pk-btn { flex: 1 1 0; min-width: 0; min-height: 46px; padding-inline: 8px; }
${R} .pk-fr-title { font-size: 13px; font-weight: 700; }
${R} .pk-fr-board { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 6px; max-width: 420px; width: 100%; margin: 0 auto; }
${R} .pk-fr-cell {
  display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 1px; min-height: 58px; padding: 4px 2px;
  border: 2px solid #314a62; border-radius: 0; background: var(--surface); text-align: center; min-width: 0;
}
${R} .pk-fr-cell small { font-size: 12px; color: var(--muted); }
${R} .pk-fr-cell strong { font-size: 13px; line-height: 1.2; word-break: keep-all; }
${R} .pk-fr-cell.is-foe { background: var(--sub); }
${R} .pk-fr-cell.is-on { background: var(--ink); border-color: var(--ink); color: var(--surface); }
${R} .pk-fr-cell.is-on small { color: inherit; opacity: .8; }
${R} .pk-fr-types { display: grid; grid-template-columns: repeat(auto-fill, minmax(82px, 1fr)); gap: 6px; }
${R} .pk-fr-type {
  display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 3px; min-height: 52px; padding: 4px;
  border: 2px solid #314a62; border-radius: 0; background: var(--surface); color: var(--ink); font: inherit; cursor: pointer;
}
${R} .pk-fr-type.is-on { border-color: #f05800; box-shadow: inset 0 0 0 2px #f05800; }
${R} .pk-fr-type small { font-size: 12px; color: var(--muted); }
${R} .pk-fr-step { display: flex; align-items: center; justify-content: center; gap: 12px; }
${R} .pk-fr-step strong { min-width: 118px; text-align: center; font-variant-numeric: tabular-nums; }
${R} .pk-fr-step .pk-btn { width: 44px; font-size: 18px; }
${R} .pk-fr-rows { display: flex; flex-direction: column; gap: 6px; }
${R} .pk-fr-row {
  display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: center; gap: 10px; min-height: 48px; padding: 6px 8px 6px 12px;
  border: 2px solid #314a62; border-radius: 0; background: var(--surface); min-width: 0;
}
${R} .pk-fr-row.has-icon { grid-template-columns: 34px minmax(0, 1fr) auto; }
${R} .pk-fr-row > .pk-btn { min-width: 72px; }
${R} .pk-fr-chips { display: flex; flex-wrap: wrap; align-self: flex-start; max-width: 100%; border: 2px solid #c56a41; background: #f6ac52; }
${R} .pk-fr-medal { display: inline-flex; align-items: center; gap: 5px; font-size: 12px; font-weight: 650; white-space: nowrap; }
${R} .pk-fr-medal i { width: 14px; height: 14px; border-radius: 50%; border: 2px solid #314a62; background: var(--sub); flex: none; }
${R} .pk-fr-medal.is-silver i { background: #b9bec6; border-color: #969ca6; box-shadow: inset 0 0 0 2px #d9dde3; }
${R} .pk-fr-medal.is-gold i { background: #d3a83c; border-color: #a9822a; box-shadow: inset 0 0 0 2px #ecca72; }
${R} .pk-fr-medal.is-none { color: var(--muted); font-weight: 500; }
${R} .pk-fr-prints { display: grid; grid-template-columns: repeat(auto-fill, minmax(118px, 1fr)); gap: 6px; }
${R} .pk-fr-prints > div { display: flex; flex-direction: column; gap: 3px; padding: 8px 10px; border: 2px solid #314a62; border-radius: 0; background: var(--sub); }
${R} .pk-fr-big { display: flex; flex-direction: column; align-items: center; gap: 6px; padding: 18px 12px; text-align: center; border-radius: 0; background: var(--sub); }
${R} .pk-fr-big > strong { font-size: 19px; }
${R} .pk-fr-card.is-main { grid-column: 1 / -1; grid-template-columns: 72px minmax(0, 1fr); gap: 12px; padding: 12px 14px 12px 10px; background: var(--sub); }
${R} .pk-fr-card.is-main .pk-fr-text { gap: 6px; }
${R} .pk-fr-card.is-main .pk-fr-line > strong { font-size: 16px; }
${R} .pk-fr-card.is-main .pk-fr-line > .pk-pill { background: var(--surface); }
${R} .pk-fr-stats { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 6px 10px; }
${R} .pk-fr-stats > span { display: flex; flex-direction: column; gap: 1px; min-width: 0; }
${R} .pk-fr-stats strong { font-size: 14px; font-variant-numeric: tabular-nums; min-height: 20px; }
${R} .pk-fr-stats.is-board { grid-template-columns: repeat(3, minmax(0, 1fr)); }
${R} .pk-fr-hall { display: flex; flex-direction: column; gap: 10px; padding: 12px; border: 2px solid #314a62; border-radius: 0; background: var(--sub); }
${R} .pk-fr-used { display: inline-flex; align-items: center; gap: 4px; }
${R} .pk-fr-by { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 6px; text-align: center; }
${R} .pk-fr-by > span { display: flex; flex-direction: column; align-items: center; min-width: 0; }
${R} .pk-fr-by img { image-rendering: pixelated; }
/* Long lists scroll under the main buttons. */
${R} .pk-fr-acts.is-stuck { position: sticky; bottom: -14px; z-index: 5; margin: 0 -8px -14px; padding: 8px 8px 14px; background: #414152; }
@container pk-modal (max-width: 420px) {
  ${R} .pk-fr .pk-tab { min-width: 0; padding-inline: 8px; }
  ${R} .pk-fr-card.is-main { grid-template-columns: 56px minmax(0, 1fr); }
  ${R} .pk-fr-card.is-main .pk-fr-stats { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
`;

function ensureStyles() {
  if (document.getElementById('pk-frontier-style')) return;
  const style = document.createElement('style');
  style.id = 'pk-frontier-style';
  style.textContent = CSS;
  document.head.appendChild(style);
}

const btn = (text, onClick, { primary = false, cls = '', disabled = false, data, label } = {}) => el('button', {
  type: 'button', className: `pk-btn ${primary ? 'pk-btn-primary' : ''} ${cls}`.trim(), disabled, dataset: data, 'aria-label': label, onClick,
}, text);
const small = (text) => el('span', { className: 'pk-fr-small', text });
/** Why the main button is off, right above it. */
const why = (text) => (text ? el('p', { className: 'pk-fr-small', dataset: { frReason: '1' }, 'aria-live': 'polite', text }) : null);
const title = (text) => el('div', { className: 'pk-fr-title', text });

const chips = (label, list, on, key, onPick) => el('div', { className: 'pk-fr-chips', role: 'group', 'aria-label': label }, list.map(([id, text]) => el('button', {
  type: 'button', className: `pk-fac-chip ${on === id ? 'is-on' : ''}`, 'aria-pressed': String(on === id), dataset: { [key]: id }, text, onClick: () => onPick(id),
})));

/**
 * Move tutor screen shared by the Frontier plaza (BP) and the Survival Area (BP / spheres / Heart Scales).
 * `coin` as F.PAY_BP; `labelKo(offer)` = the price on the button, `shortKo(offer, left)` = how much of the coin is missing.
 * `onTaught(res)` gets every answer of the engine,
 * `reopen()` puts the tutor window back after the "forget a move" window.
 */
export function tutorPanel(ctx, data, { selected, coin = F.PAY_BP, labelKo = (o) => `${o.bp} BP`, shortKo = (o, left) => `${left} BP`, intro, onPick, onTaught, reopen }) {
  const { db } = ctx;
  const rs = ctx.rs();
  const mon = rs.party[selected];
  const picker = facilityPartyPicker(db, rs, {
    selected,
    check: (m) => {
      const n = F.tutorMoves(db, data, m).length;
      return { ok: n > 0, label: m.isEgg ? '알' : n ? `기술 ${n}개` : '배울 게 없어요' };
    },
    onPick,
  });
  if (!mon) return [el('p', { className: 'pk-fr-small', text: intro }), picker];
  // The learn scene tells what happened: no notice on top of it.
  const teach = (offer, slot) => F.teachTutor(db, data, rs, selected, offer.slug, slot, coin);
  return [picker, title(`${withJosa(monName(db, mon), '이', '가')} 배울 수 있는 기술`),
    el('div', { className: 'pk-fr-rows' }, F.tutorMoves(db, data, mon).map((offer) => {
      const info = getMove(db, offer.slug);
      const left = coin.price(offer) - coin.have(rs, offer);
      return el('div', { className: 'pk-fr-row' }, [
        el('span', { className: 'pk-fr-text' }, [
          el('span', { className: 'pk-fr-line' }, [el('strong', { text: offer.nameKo }), ptType(db, info.type)]),
          small(`위력 ${info.power ?? '-'} · 명중 ${info.accuracy ?? '-'} · PP ${info.pp}`),
          left > 0 ? el('span', { className: 'pk-fr-small', dataset: { frShort: left }, text: `${shortKo(offer, left)} 모자라요` }) : null,
        ]),
        btn(labelKo(offer), tapOnce(() => {
          if (mon.moves.length < 4) {
            const host = picker.closest('.pk-modal');
            const res = teach(offer, null);
            onTaught(res);
            return res.ok ? playLearn(host, db, mon, { learned: offer.slug }) : null;
          }
          return ctx.openModal(renderMoveLearnModal(db, mon, offer.slug, {
            onReplace: (slot) => {
              const res = teach(offer, slot);
              reopen();
              onTaught(res);
            },
            onSkip: reopen,
          }));
        }), { disabled: left > 0, data: { frTeach: offer.slug }, label: `${offer.nameKo} ${withJosa(labelKo(offer), '으로', '로')} 배우기` }),
      ]);
    }))];
}

export function createFrontierFeature(ctx) {
  ensureStyles();
  const { db } = ctx;
  let data = null;
  let loading = null;
  let starting = false;
  let modal = null;
  let notice = null;
  let painted = '';
  let spin = 0;
  // Choices on screen only; everything that matters is saved in rs.frontier.
  let ui = {};
  // Who went in last, by uid, for each streak of its own: the next entry starts with them.
  const lastTeams = {};
  const teamKey = (facility, duo) => F.streakKey(facility, undefined, duo);
  const lastPicks = (facility, duo = false) => (lastTeams[teamKey(facility, duo)] || [])
    .map((uid) => ctx.rs().party.findIndex((m) => m.uid === uid && !m.isEgg)).filter((i) => i >= 0);
  const freshUi = (tab = 'run') => ({ tab, facility: null, picks: [], level: 50, partner: null, group: 'heal', service: null, item: null, type: null, rank: 0, mine: null, theirs: null, giveUp: false, mon: -1 });

  const frontier = () => ctx.rs().frontier;
  // What the file of the region changes: the name of the place, its facilities, the words around the points.
  const own = () => data || db.frontier || null;
  const placeKo = () => F.placeKo(own());
  const shopKo = () => own()?.shopKo || 'BP 교환소';
  const atDoor = (rs) => standsAt(rs, ctx.townHere(rs), own()?.where);
  const counters = (rs) => (ctx.townHere(rs)?.facilities?.includes('bp_exchange') || atDoor(rs) ? Object.entries(COUNTERS).filter(([, c]) => c.tab !== 'tutor' || !own()?.noTutor) : []);
  const hasTower = () => F.frontierPlaces(own()).some((d) => d.id === 'tower');
  const still = () => Boolean(window.__pkFastAnim || window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches);
  const open = () => isOpen(modal?.backdrop);
  const save = () => ctx.persist();

  function loadData() {
    if (!loading) {
      loading = loadFrontier(regionOf(db).id).then((json) => { data = json; }).catch((err) => { loading = null; throw err; });
    }
    return loading;
  }

  async function openHub(tab = 'run', keep = {}) {
    if (starting) return;
    ui = { ...freshUi(tab), ...keep };
    painted = '';
    const content = el('div', { className: 'pk-fr-body' });
    modal = facModal({ name: 'frontier', title: placeKo(), size: 'pk-modal-md', onClose: ctx.closeModal, bodyChildren: [content] });
    modal.panel.classList.add('pk-fr');
    modal.content = content;
    modal.bp = ptCoin('', { className: 'pk-fr-bp' }).node;
    notice = createNotice(modal.panel);
    const mine = modal;
    if (!data) content.replaceChildren(el('div', { className: 'pk-empty', text: '불러오는 중이에요…' }));
    else paint();
    ctx.openModal(modal.backdrop);
    if (data) return;
    try {
      await loadData();
    } catch {
      if (mine !== modal || !open()) return;
      content.replaceChildren(el('div', { className: 'pk-empty', text: `${withJosa(placeKo(), '을', '를')} 불러오지 못했어요.` }),
        el('div', { className: 'pk-fr-acts' }, [btn('다시 불러온다', () => openHub(tab, keep), { primary: true })]));
      return;
    }
    if (mine === modal && open()) paint();
  }

  /** Redraws the inside of the modal only. A new view starts at the top, the same view keeps its scroll. */
  function paint() {
    clearTimeout(spin);
    const rs = ctx.rs();
    const run = frontier().run;
    if (run && F.prepareNext(db, data, rs)) save();
    const view = [ui.tab, run?.phase, run?.streak, run ? '' : ui.facility].join('|');
    const { content, body } = modal;
    const focused = document.activeElement;
    if (focused && content.contains(focused)) focused.blur();
    keepScroll(content, () => content.replaceChildren(...[...head(), ...tabView()].filter(Boolean)));
    if (painted !== view) {
      body.scrollTop = 0;
      if (painted && !still()) content.lastElementChild?.parentNode.animate?.([{ opacity: 0.35 }, { opacity: 1 }], { duration: 130, easing: 'ease-out' });
    }
    painted = view;
  }

  const set = (next) => { ui = { ...ui, giveUp: false, ...next }; paint(); };

  /** Runs an engine action: refusals become a notice, successes are saved and redrawn. */
  function act(res, next = {}) {
    if (!res?.ok) {
      notice(res?.reason || '지금은 할 수 없어요.', true);
      return false;
    }
    save();
    ctx.updateHeader();
    if (res.msg) notice(res.msg);
    set(next);
    return true;
  }

  function head() {
    modal.bp.textContent = bpKo(frontier().bp);
    modal.bp.dataset.frBp = frontier().bp;
    return [el('div', { className: 'pk-fr-head' }, [el('div', { className: 'pk-tabs', role: 'tablist' }, TABS.filter(([id]) => id !== 'tutor' || !own()?.noTutor).map(([id, label]) => el('button', {
      type: 'button', className: `pk-tab ${ui.tab === id ? 'is-active' : ''}`, role: 'tab', 'aria-selected': String(ui.tab === id),
      dataset: { frTab: id }, text: id === 'shop' ? shopKo() : label, onClick: () => { ui = freshUi(id); paint(); },
    }))), modal.bp])];
  }

  function tabView() {
    const lock = F.lockReason(ctx.rs(), ctx.devOn(), own());
    if (lock && ui.tab !== 'records') {
      return [el('div', { className: 'pk-note', dataset: { frLock: '1' }, text: `${lock}.` }), ui.tab === 'run' ? facilityList(true) : null];
    }
    if (ui.tab === 'records') return recordsView();
    if (ui.tab === 'shop') return shopView();
    if (ui.tab === 'tutor') return tutorView();
    const run = frontier().run;
    if (run) return runView(run);
    return ui.facility ? entryView(F.facilityOf(ui.facility)) : [facilityList(false)];
  }

  /* ---------------- lists ---------------- */

  function facilityList(locked) {
    const f = frontier();
    return el('div', { className: 'pk-fr-list' }, F.frontierPlaces(own()).map((def) => {
      const { id } = def;
      if (id === 'tower') return towerCard(def, locked);
      const now = Math.max(f.streaks[id] || 0, f.streaks[`${id}50`] || 0, f.streaks[`${id}100`] || 0);
      const shut = locked ? '' : F.facilityLock(ctx.rs(), id, ctx.devOn());
      return el('button', {
        type: 'button', className: 'pk-fr-card', disabled: locked || Boolean(shut), dataset: { frFacility: id },
        onClick: () => set({ facility: id, picks: lastPicks(id), partner: null }),
      }, [
        makeImg(def.brain.sprite, '', { size: 56 }),
        el('span', { className: 'pk-fr-text' }, [
          el('strong', { text: def.nameKo }),
          small(shut ? `${shut}.` : def.ruleKo),
          now ? el('span', { className: 'pk-fr-line' }, [el('span', { className: 'pk-pill', text: `${now}연승 중` })]) : null,
        ]),
      ]);
    }));
  }

  const stat = (label, value, dataset) => el('span', { dataset }, [small(label), value instanceof Node ? value : el('strong', { text: value })]);

  /** The Battle Tower leads the plaza: rank, streaks, print and BP at a glance. */
  function towerCard(def, locked) {
    const f = frontier();
    const withPartner = f.streaks.towerPartner;
    return el('button', {
      type: 'button', className: 'pk-fr-card is-main', disabled: locked, dataset: { frFacility: 'tower' },
      onClick: () => set({ facility: 'tower', picks: lastPicks('tower'), partner: null }),
    }, [
      makeImg(def.brain.sprite, '', { size: 72 }),
      el('span', { className: 'pk-fr-text' }, [
        el('span', { className: 'pk-fr-line' }, [
          el('strong', { text: def.nameKo }),
          el('span', { className: 'pk-pill', dataset: { frTowerRank: F.towerRank(f).rank }, text: `랭크 ${F.towerRank(f).rank}` }),
          withPartner ? el('span', { className: 'pk-pill', text: `파트너 ${withPartner}연승 중` }) : null,
        ]),
        small('혼자서도, 파트너와 둘이서도 끝없이 이어지는 승부'),
        el('span', { className: 'pk-fr-stats' }, [
          stat('현재 연승', `${f.streaks.tower}연승`), stat('최고 기록', `${f.best.tower}연승`),
          stat('기념프린트', printMedal(f.prints.tower)), stat('가진 BP', bpKo(f.bp)),
        ]),
      ]),
    ]);
  }

  /** Hall of fame of the Battle Tower: rank, what the next one needs, singles and partner records. */
  function towerBoard() {
    const f = frontier();
    const t = f.towerStats;
    const { rank, wins, next } = F.towerRank(f);
    const top = F.mostUsed(f);
    const left = next ? [next.winsLeft ? `승리 ${next.winsLeft}번` : '', next.bestLeft ? `${next.best}연승 달성` : ''].filter(Boolean).join(', ') : '';
    return el('div', { className: 'pk-fr-hall', dataset: { frHall: rank } }, [
      el('div', { className: 'pk-fr-bar' }, [el('strong', { text: '배틀타워 명예의전당' }), el('span', { className: 'pk-pill', text: `랭크 ${rank}` })]),
      el('p', { className: 'pk-fr-small', dataset: { frNextRank: '1' }, text: next ? `랭크 ${next.rank}까지 남은 것 · ${left}` : '가장 높은 랭크예요!' }),
      el('div', { className: 'pk-fr-stats is-board' }, [
        stat('싱글 최고', `${t.singleBest}연승`), stat('파트너 최고', `${t.partnerBest}연승`), stat('누적 승리', `${wins}승`),
        stat('종수 격파', `${t.brainWins}회`),
        stat('최다 사용', top ? el('strong', { className: 'pk-fr-used', text: `${getSpecies(db, top.key)?.nameKo || top.key} ${top.count}회` }) : '아직 없음', { frUsed: top?.key || '' }),
      ]),
      small('파트너별 승리'),
      el('div', { className: 'pk-fr-by' }, Object.entries(F.partnersOf(data)).map(([id, p]) => el('span', { dataset: { frBy: `${id}:${t.partnerBy[id] || 0}` } }, [
        makeImg(p.sprite, '', { size: 44 }), small(p.nameKo), el('strong', { className: 'pk-fr-small', text: `${t.partnerBy[id] || 0}승` }),
      ]))),
    ]);
  }

  function recordsView() {
    const f = frontier();
    return [
      hasTower() ? towerBoard() : null,
      el('div', { className: 'pk-fr-rows' }, F.frontierPlaces(own()).map((def) => {
        const { id } = def;
        return el('div', { className: 'pk-fr-row', dataset: { frRecord: id } }, [
          el('span', { className: 'pk-fr-text' }, [
            el('strong', { text: def.nameKo }),
            small(`최고 ${F.bestOf(f, id)}연승 · ${def.brain.titleKo} ${def.brain.nameKo}`),
          ]),
          printMedal(F.printOf(f, id)),
        ]);
      })),
      el('p', { className: 'pk-fr-small', text: own()?.recordKo || '프런티어 브레인은 21번째와 49번째 배틀에서 기다려요. 배틀스테이지는 50번째와 170번째예요.' }),
    ];
  }

  function shopView() {
    const rs = ctx.rs();
    const pane = shopPane({
      label: 'BP로 바꿀 물건',
      price: bpKo,
      single: true,
      verb: '바꾼다',
      short: 'BP가 모자라요',
      onTrade: (entry, qty, total, done) => {
        const res = F.buyWithBp(db, rs, entry.key, data);
        done(false);
        if (!res.ok) {
          notice(res.reason || '지금은 바꿀 수 없어요.', true);
          return;
        }
        save();
        ctx.updateHeader();
        modal.bp.textContent = bpKo(frontier().bp);
        modal.bp.dataset.frBp = frontier().bp;
        notice(`${withJosa(res.nameKo, '을', '를')} 받았어요!`);
        pane.sync();
      },
    });
    pane.set(F.bpShop(data).map(([slug, price]) => {
      const move = slug.startsWith('tm-') ? db.moves[slug.slice(3)] : null;
      const row = shopItemRow(rs, move ? { slug, nameKo: move.nameKo } : getItem(db, slug), {
        unit: price, max: () => (frontier().bp >= price ? 1 : 0), data: { frItemRow: slug }, btnData: { frBuy: slug },
        ...(move ? { text: `기술머신 · ${getTypeKo(db, move.type)} · 위력 ${move.power || '-'} · 명중 ${move.accuracy ?? '-'} · PP ${move.pp ?? '-'}` } : {}),
      });
      return move ? { ...row, icon: () => discIcon(move.type), once: true, full: () => row.count() > 0, max: () => (row.count() < 1 && frontier().bp >= price ? 1 : 0) } : row;
    }));
    return [pane.node];
  }

  function tutorView() {
    const back = { mon: ui.mon };
    return tutorPanel(ctx, data, {
      selected: ui.mon, intro: 'BP를 내면 포켓몬에게 특별한 기술을 가르쳐 줘요. 배울 포켓몬을 골라 주세요.',
      onPick: (i) => set({ mon: i }), onTaught: (res) => act(res, back), reopen: () => openHub('tutor', back),
    });
  }

  /* ---------------- entry ---------------- */

  function monCard(mon, { order = 0, on = false, disabled = false, note = '', moves = true, hp = false, item = true, onClick, dataset } = {}) {
    const types = getSpecies(db, mon.key)?.types || [];
    const held = mon.heldItem ? getItem(db, mon.heldItem)?.nameKo : '';
    return el(onClick ? 'button' : 'div', {
      ...(onClick ? { type: 'button', onClick, disabled, 'aria-pressed': String(on) } : {}), className: `pk-fr-card ${on ? 'is-on' : ''}`, dataset,
    }, [
      monSprite(db, mon, 'front', 56),
      el('span', { className: 'pk-fr-text' }, [
        el('span', { className: 'pk-fr-line' }, [
          order ? el('span', { className: 'pk-fr-no', text: order }) : null,
          el('strong', {}, [monName(db, mon), shinyStar(mon)]),
          el('span', { className: 'pk-fr-small', text: `Lv.${mon.level}` }),
          types.length ? el('span', { className: 'pk-fr-mon-types' }, types.map((t) => ptType(db, t))) : null,
          mon.status ? el('span', { className: 'pk-pill pk-pill-bad', text: STATUS_LABELS[mon.status] || mon.status }) : null,
        ]),
        hp ? hpBar(mon) : null,
        moves ? small(mon.moves.map((m) => getMove(db, m.slug || m)?.nameKo || m.slug).join(' · ')) : null,
        item ? small(held ? `지닌 물건 ${held}` : '지닌 물건 없음') : null,
        note ? small(note) : null,
      ]),
    ]);
  }

  /** Numbered multi-choice (entry team, rentals): a tap adds or removes. */
  const toggle = (i, max) => {
    if (ui.picks.includes(i)) return set({ picks: ui.picks.filter((x) => x !== i) });
    return set({ picks: max === 1 ? [i] : ui.picks.length >= max ? ui.picks : [...ui.picks, i] });
  };

  /** Own party for an entry: the slots of the party screen, numbered in the order they were pressed. */
  function entryPicker(rs, pick) {
    const node = facilityPartyPicker(db, rs, {
      label: '참가할 포켓몬',
      check: (mon, i) => (mon.isEgg ? { ok: false, label: '알은 못 나가요' }
        : F.facilityOf(ui.facility)?.noLegends && F.isLegend(db, mon) ? { ok: false, label: '전설은 못 나가요' }
        : { ok: true, label: ui.picks.includes(i) ? (pick > 1 ? `${ui.picks.indexOf(i) + 1}번째` : '나간다') : '' }),
      onPick: (i) => toggle(i, pick),
    });
    node.querySelectorAll('[data-pk-fac-pick]').forEach((card) => {
      const i = Number(card.dataset.pkFacPick);
      const on = ui.picks.includes(i);
      card.dataset.frPick = i;
      card.classList.toggle('is-on', on);
      card.classList.toggle('is-picked', on);
      card.setAttribute('aria-pressed', String(on));
    });
    return node;
  }

  const partnerSay = (rs, p) => `${p.nameKo} 「${(rs.completedStages?.includes(p.metStage) ? p.againKo : p.helloKo).replaceAll('{player}', rs.playerName)}」`;

  function entryView(def) {
    const rs = ctx.rs();
    const f = frontier();
    const factory = def.id === 'factory';
    // `ui.partner`: null = singles, '' = Partner Tower with nobody chosen yet.
    const duo = def.id === 'tower' && ui.partner != null;
    const pick = duo ? F.PARTNER_PICK : def.pick;
    const streak = f.streaks[F.streakKey(def.id, ui.level, duo)] || 0;
    const few = !factory && !ctx.devOn() && rs.party.filter((m) => !m.isEgg).length < pick;
    const res = factory ? { ok: true } : few ? { ok: false, reason: `파티에 포켓몬이 ${pick}마리 있어야 도전할 수 있어요.` } : duo && !ui.partner ? { ok: false, reason: '함께할 파트너를 골라 주세요.' }
      : F.checkEntry(db, rs, def.id, ui.picks, ctx.devOn(), duo ? ui.partner : null);
    const info = [
      `${def.round}연승마다 BP를 받아요.`,
      duo ? '내 포켓몬 2마리와 파트너의 2마리가 한 팀이에요. 파트너의 포켓몬에게도 직접 지시해요.' : '',
      factory ? '렌탈 포켓몬 6마리 중 3마리를 골라 싸워요. 이길 때마다 상대 포켓몬과 바꿀 수 있어요.'
        : `Lv.50이 넘는 포켓몬은 배틀 동안 Lv.50이 돼요. ${def.id === 'castle' ? '배틀이 끝나도 회복되지 않아요.' : '배틀이 끝나면 모두 회복돼요.'}`,
    ].filter(Boolean);
    return [
      el('div', { className: 'pk-fr-bar' }, [
        el('strong', { text: def.nameKo, style: { fontSize: '16px' } }),
        btn('뒤로', () => set({ facility: null }), { data: { frBack: '1' } }),
      ]),
      def.id === 'tower' ? chips('도전 방식', [['single', '싱글'], ['partner', '파트너']], duo ? 'partner' : 'single', 'frMode',
        (id) => set({ partner: id === 'partner' ? '' : null, picks: lastPicks('tower', id === 'partner') })) : null,
      el('p', { className: 'pk-fr-small', text: info.join(' ') }),
      duo ? title('함께할 파트너') : null,
      duo ? el('div', { className: 'pk-fr-partners', role: 'group', 'aria-label': '함께할 파트너' }, Object.entries(F.partnersOf(data)).map(([id, p]) => el('button', {
        type: 'button', className: `pk-fr-partner ${ui.partner === id ? 'is-on' : ''}`, 'aria-pressed': String(ui.partner === id), dataset: { frPartner: id },
        onClick: () => set({ partner: id }),
      }, [makeImg(p.sprite, '', { size: 48 }), p.nameKo]))) : null,
      // Someone who once walked with the player greets them as a friend; the others say who they are.
      duo && ui.partner ? el('div', { className: 'pk-note pk-fr-text' }, [
        el('span', { dataset: { frPartnerSay: ui.partner }, text: partnerSay(rs, F.partnersOf(data)[ui.partner]) }),
        small(`${F.partnersOf(data)[ui.partner].styleKo} · ${data.partners[ui.partner].slice(0, 2).map((m) => getSpecies(db, m.key).nameKo).join(', ')}`),
      ]) : null,
      factory ? chips('레벨', [[50, 'Lv.50'], [100, 'Lv.100']], ui.level, 'frLevel', (level) => set({ level }))
        : title(pick === 1 ? '함께할 포켓몬 1마리' : `나갈 순서대로 ${duo ? '내 포켓몬 ' : ''}${pick}마리`),
      factory ? null : entryPicker(rs, pick),
      el('div', { className: 'pk-fr-acts is-stuck' }, [
        why(res.ok ? '' : res.reason),
        btn(streak ? `${streak}연승에서 이어서 도전한다` : '도전한다', () => {
          const team = ui.picks.map((i) => rs.party[i]?.uid);
          if (act(F.startRun(db, data, rs, { facility: def.id, picks: ui.picks, level: ui.level, partner: duo ? ui.partner : null, devMode: ctx.devOn() }), { picks: [] })) {
            lastTeams[teamKey(def.id, duo)] = team;
          }
        }, { primary: true, disabled: !res.ok, data: { frStart: '1' } }),
      ]),
    ];
  }

  /* ---------------- run ---------------- */

  function runView(run) {
    const def = F.facilityOf(run.facility);
    const bar = el('div', { className: 'pk-fr-bar', dataset: { frPhase: run.phase } }, [
      el('strong', { text: `${def.nameKo}${run.facility === 'factory' ? ` Lv.${run.level}` : ''}${run.partner ? ` · 파트너 ${F.partnersOf(data)[run.partner]?.nameKo || ''}` : ''} · ${run.streak}연승` }),
      run.phase === 'over' ? null : el('span', { className: 'pk-fr-dots', role: 'img', 'aria-label': `이번 라운드 ${run.wins}/${def.round}` },
        Array.from({ length: def.round }, (_, i) => el('i', { className: i < run.wins ? 'is-on' : '' }))),
    ]);
    const body = { rent: rentView, type: typeView, roulette: rouletteView, ready: readyView, battle: readyView, swap: swapView, round: roundView, over: overView }[run.phase](run, def);
    return [bar, ...body];
  }

  /** Closing the window keeps the run; giving up needs a second tap. */
  function footer(run, main, reason = '') {
    const jump = ctx.devOn() && run.phase !== 'swap' ? btn('DEV 브레인 직전 연승으로', () => act(F.jumpBeforeBrain(ctx.rs())), { data: { frJump: '1' } }) : null;
    const keep = el('p', { className: 'pk-fr-small', text: '창을 닫아도 지금 상태 그대로 저장돼요. 다음에 이어서 할 수 있어요.' });
    // The second tap has to land on the other button, so a double tap never ends a run.
    if (ui.giveUp) {
      return [keep, el('div', { className: 'pk-fr-acts is-stuck is-even' }, [
        el('p', { className: 'pk-fr-small', role: 'status', text: run.encore ? '이 한 판을 그만둘까요? 연승과 받은 BP는 그대로예요.' : `정말 기권할까요? ${run.streak ? `${run.streak}연승이` : '이번 도전이'} 여기서 끝나요.` }),
        btn('기권한다', () => {
          F.forfeitRun(ctx.rs());
          save();
          return set({});
        }, { cls: 'pk-btn-danger', data: { frGiveup: '1' } }),
        btn('계속한다', () => set({}), { data: { frStay: '1' } }),
      ])];
    }
    return [keep, el('div', { className: 'pk-fr-acts is-stuck' }, [
      why(reason), main, btn('기권한다', () => set({ giveUp: true }), { data: { frGiveup: '1' } }), jump,
    ])];
  }

  function rentView(run) {
    const mons = ui.picks.map((i) => run.rentals[i]);
    const dup = F.duplicateReason(db, mons);
    return [
      el('div', { className: 'pk-note', dataset: { frHint: '1' }, text: `첫 상대 힌트 · ${run.next.hint}` }),
      title('나갈 순서대로 3마리를 빌려 주세요'),
      el('div', { className: 'pk-fr-list' }, run.rentals.map((mon, i) => monCard(mon, {
        order: ui.picks.indexOf(i) + 1, on: ui.picks.includes(i), dataset: { frRental: i }, onClick: () => toggle(i, 3),
      }))),
      ...footer(run, btn(`이 팀으로 시작한다 (${ui.picks.length}/3)`, () => act(F.rentTeam(db, ctx.rs(), ui.picks), { picks: [] }),
        { primary: true, disabled: ui.picks.length !== 3 || Boolean(dup), data: { frRent: '1' } }), dup),
    ];
  }

  function typeView(run) {
    const rs = ctx.rs();
    const sel = ui.type ? F.hallType(rs, ui.type) : null;
    const rank = sel?.open.includes(ui.rank) ? ui.rank : sel?.next || 0;
    const at = sel ? sel.open.indexOf(rank) : -1;
    const foeLevel = F.hallLevel(run.team[0].level, rank);
    return [
      monCard(run.team[0], { moves: false }),
      title('도전할 타입'),
      el('div', { className: 'pk-fr-types' }, F.HALL_TYPES.map((t) => {
        const info = F.hallType(rs, t);
        return el('button', {
          type: 'button', className: `pk-fr-type ${ui.type === t ? 'is-on' : ''}`, disabled: !info.open.length, 'aria-pressed': String(ui.type === t),
          dataset: { frType: t }, onClick: () => set({ type: t, rank: 0 }),
        }, [
          ptType(db, t),
          el('small', { text: info.cleared >= 10 ? '완료' : `랭크 ${info.cleared + 1}` }),
        ]);
      })),
      sel ? el('div', { className: 'pk-fr-step' }, [
        btn('−', () => set({ rank: sel.open[at - 1] }), { disabled: at <= 0, label: '낮은 랭크' }),
        el('strong', { text: `랭크 ${rank} · Lv.${foeLevel}` }),
        btn('+', () => set({ rank: sel.open[at + 1] }), { disabled: at >= sel.open.length - 1, label: '높은 랭크' }),
      ]) : null,
      sel && sel.open.length > 1 ? el('p', { className: 'pk-fr-small', style: { textAlign: 'center' }, text: '이미 이긴 랭크는 건너뛰거나 다시 도전할 수 있어요. 한 연승에서 같은 랭크는 한 번만 세요.' }) : null,
      ...footer(run, btn(sel ? `${getTypeKo(db, ui.type)} 타입에 도전한다` : '타입을 골라 주세요', () => {
        if (act(F.chooseHall(db, data, rs, ui.type, rank))) fight();
      }, { primary: true, disabled: !sel, data: { frGo: '1' } })),
    ];
  }

  function foeCard(run, { team = false } = {}) {
    const { trainer, brain, n, extra } = run.next;
    return el('div', { className: 'pk-card-sub pk-fr-foe', dataset: { frFoe: brain ? 'brain' : extra ? 'extra' : 'trainer' } }, [
      makeImg(trainer.sprite, '', { size: 64 }),
      el('span', { className: 'pk-fr-text' }, [
        small(extra ? '바로 이어지는 한 판 · 져도 연승은 그대로예요' : brain ? `${n}번째 배틀 · ${F.brainKo(own())}` : `${n}번째 배틀`),
        el('strong', { text: `${trainer.titleKo} ${trainer.nameKo}` }),
        run.facility === 'factory' ? small(run.next.hint) : null,
        run.next.type ? small(`${getTypeKo(db, run.next.type)} 타입 · 랭크 ${run.next.rank} · Lv.${run.next.team[0].level}`) : null,
      ]),
      team ? el('span', { className: 'pk-fr-foe-team' }, run.next.team.map((m) => monSprite(db, m, 'box', 36))) : null,
    ]);
  }

  function rouletteView(run) {
    const { cells, hit } = run.roulette;
    const nodes = cells.map((id) => {
      const ev = F.ROULETTE[id];
      return el('div', { className: `pk-fr-cell ${ev.who === 'foe' ? 'is-foe' : ''}`, title: ev.nameKo, dataset: { frCell: id } }, [
        el('small', { text: { ally: '우리', foe: '상대', field: '모두' }[ev.who] }), el('strong', { text: ev.icon }),
      ]);
    });
    let at = 0;
    const move = (to) => { nodes[at].classList.remove('is-on'); at = to; nodes[at].classList.add('is-on'); };
    const turn = async () => {
      if (!open() || !(await backInView(nodes[at])) || stopped) return; // it stands still while the game is away
      move((at + 1) % 16);
      spin = setTimeout(turn, 95);
    };
    nodes[0].classList.add('is-on');
    let stopped = false;
    if (!still()) spin = setTimeout(turn, 95);
    const stop = () => {
      if (stopped) return;
      stopped = true;
      clearTimeout(spin);
      const res = F.stopRoulette(ctx.rs());
      save();
      if (!res.ok || still()) {
        set({});
        return;
      }
      stopBtn.disabled = true;
      // At least five more squares, slower and slower, then exactly on the decided one.
      const left = 5 + (((hit - at - 5) % 16) + 16) % 16;
      const step = (i) => {
        if (!open()) return;
        if (i > left) { spin = setTimeout(() => set({}), 420); return; }
        move((at + 1) % 16);
        spin = setTimeout(() => step(i + 1), 60 + 170 * (i / left) ** 2);
      };
      step(1);
    };
    const stopBtn = btn('멈춘다', stop, { primary: true, data: { frStop: '1' } });
    return [foeCard(run, { team: true }), el('div', { className: 'pk-fr-board', 'aria-label': '룰렛' }, nodes), ...footer(run, stopBtn)];
  }

  function readyView(run) {
    const castle = run.facility === 'castle';
    const id = run.facility === 'arcade' ? run.roulette.cells[run.roulette.hit] : null;
    const event = id ? F.ROULETTE[id] : null;
    const loans = event?.loan ? ` ${run.team.map((m, i) => `${monName(db, m)} ${getItem(db, run.roulette.loans[i])?.nameKo}`).join(', ')}` : '';
    const pass = event?.pass;
    return [
      foeCard(run, { team: run.facility === 'arcade' }),
      event ? el('div', { className: 'pk-note', dataset: { frEvent: id } }, [el('strong', { text: `${event.nameKo} ` }), event.descKo + loans]) : null,
      castle ? castlePanel(run) : null,
      castle && run.next.seen ? title('상대 포켓몬') : null,
      castle && run.next.seen ? el('div', { className: 'pk-fr-list', dataset: { frSeen: '1' } }, run.next.team.map((m) => monCard(m, {
        note: `특성 ${db.abilities[m.ability]?.nameKo || m.ability || '-'}`,
      }))) : null,
      title(run.team.length > 1 ? '우리 팀 · 누르면 맨 앞으로 나와요' : '우리 팀'),
      el('div', { className: 'pk-fr-list' }, run.team.map((m, i) => monCard(m, {
        order: run.team.length > 1 ? i + 1 : 0, hp: castle, moves: !castle, dataset: { frMine: i },
        onClick: run.team.length > 1 ? () => { if (i && F.leadWith(ctx.rs(), i)) { save(); set({}); } } : null,
      }))),
      ...footer(run, btn(pass ? '다음 배틀로 간다' : '배틀을 시작한다', () => {
        if (pass) act(F.passBattle(ctx.rs()));
        else fight();
      }, { primary: true, data: { frGo: '1' } })),
    ];
  }

  /** Too few CP: the price on the button says it already. `reason` = the words, or `{ code, reason }`. */
  const shortOfCp = (reason) => reason?.code === 'NO_CP' || /CP가 모자라/.test(reason?.reason ?? reason ?? '');

  function castlePanel(run) {
    const rs = ctx.rs();
    const { cp, ranks } = frontier().castle;
    const cost = F.CASTLE_RANK_COST[ranks[ui.group]];
    const list = Object.entries(F.CASTLE_SERVICES).filter(([, s]) => s.group === ui.group);
    const use = (id, opts) => act(F.castleService(db, rs, id, opts), { service: null, item: null });
    const rows = list.map(([id, s]) => {
      const reason = F.castleBlock(db, rs, id);
      const reasonKo = reason?.reason ?? reason;
      const locked = ranks[s.group] < s.rank;
      return el('div', { className: 'pk-fr-row' }, [
        el('span', { className: 'pk-fr-text' }, [el('strong', { text: s.nameKo }), small(reasonKo && !shortOfCp(reason) ? reasonKo : s.descKo)]),
        btn(`${s.cp} CP`, tapOnce(() => (s.mon ? set({ service: ui.service === id ? null : id, item: null }) : use(id))),
          { disabled: Boolean(reasonKo), cls: ui.service === id ? 'is-active' : '', data: { frService: id }, label: `${s.nameKo} ${s.cp} CP${locked ? ' 잠김' : ''}` }),
      ]);
    });
    const s = F.CASTLE_SERVICES[ui.service];
    return el('div', { className: 'pk-fr-body', dataset: { frCastle: '1' } }, [
      el('div', { className: 'pk-fr-bar' }, [
        el('div', { className: 'pk-fr-chips', role: 'group', 'aria-label': '캐슬 서비스' }, Object.entries(F.CASTLE_GROUPS).map(([g, ko]) => el('button', {
          type: 'button', className: `pk-fac-chip ${ui.group === g ? 'is-on' : ''}`, 'aria-pressed': String(ui.group === g), dataset: { frGroup: g },
          text: ko, onClick: () => set({ group: g, service: null, item: null }),
        }))),
        el('strong', { dataset: { frCp: cp }, text: `${cp} CP${run.lastCp ? ` (+${run.lastCp})` : ''}` }),
      ]),
      el('div', { className: 'pk-fr-rows' }, [
        el('div', { className: 'pk-fr-services' }, rows),
        s && s.group === ui.group ? el('div', { className: 'pk-card-sub pk-fr-body' }, [
          s.items ? title('빌릴 도구') : null,
          s.items ? el('div', { className: 'pk-fr-chips' }, s.items.map((slug) => el('button', {
            type: 'button', className: `pk-fac-chip ${ui.item === slug ? 'is-on' : ''}`, 'aria-pressed': String(ui.item === slug), dataset: { frItem: slug },
            text: getItem(db, slug)?.nameKo || slug, onClick: () => set({ item: slug }),
          }))) : null,
          title(s.items && !ui.item ? '도구를 고르면 포켓몬에게 줄 수 있어요' : `${s.nameKo} · 받을 포켓몬`),
          s.items && !ui.item ? null : el('div', { className: 'pk-fr-chips' }, run.team.map((m, i) => {
            const why = F.castleBlock(db, rs, ui.service, { monIdx: i, item: ui.item });
            return btn(why ? `${monName(db, m)} · ${why}` : monName(db, m), tapOnce(() => use(ui.service, { monIdx: i, item: ui.item })), { disabled: Boolean(why), data: { frTarget: i } });
          })),
        ]) : null,
        el('div', { className: 'pk-fr-row' }, [
          el('span', { className: 'pk-fr-text' }, [
            el('strong', { text: `${F.CASTLE_GROUPS[ui.group]} 랭크 ${ranks[ui.group]}` }),
            small(cost ? '랭크를 올리면 더 좋은 서비스가 열려요.' : '가장 높은 랭크예요.'),
          ]),
          cost ? btn(`올린다 ${cost} CP`, tapOnce(() => act(F.castleRankUp(rs, ui.group))), { disabled: cp < cost, data: { frRank: ui.group }, label: `랭크 올리기 ${cost} CP` }) : null,
        ]),
      ]),
    ]);
  }

  function swapView(run) {
    const reason = ui.mine != null && ui.theirs != null ? F.swapReason(db, run, ui.mine, ui.theirs) : '';
    const ready = ui.mine != null && ui.theirs != null && !reason;
    const done = { mine: null, theirs: null };
    return [
      el('p', { text: '이겼어요! 상대 포켓몬 한 마리와 내 포켓몬을 바꿀 수 있어요.' }),
      title('상대에게서 받을 포켓몬'),
      el('div', { className: 'pk-fr-list' }, run.next.team.map((m, i) => monCard(m, { on: ui.theirs === i, dataset: { frTheirs: i }, onClick: () => set({ theirs: ui.theirs === i ? null : i }) }))),
      title('대신 내줄 내 포켓몬'),
      el('div', { className: 'pk-fr-list' }, run.team.map((m, i) => monCard(m, { on: ui.mine === i, dataset: { frGive: i }, onClick: () => set({ mine: ui.mine === i ? null : i }) }))),
      el('div', { className: 'pk-fr-acts is-stuck' }, [
        why(reason),
        btn('교환한다', tapOnce(() => act(F.swapRental(db, ctx.rs(), ui.mine, ui.theirs), done)), { primary: true, disabled: !ready, data: { frSwap: '1' } }),
        btn('지금 팀으로 간다', () => act(F.swapRental(db, ctx.rs()), done), { data: { frKeep: '1' } }),
      ]),
    ];
  }

  function rewardLines(run) {
    const r = run.reward || {};
    const { brain } = F.facilityOf(run.facility);
    return [
      r.brainBp ? el('span', { text: `${brain.titleKo} ${withJosa(brain.nameKo, '을', '를')} 이겼어요! +${r.brainBp} BP` }) : null,
      r.print ? printMedal(r.print) : null,
      r.bp ? el('span', { text: `라운드 완주 +${r.bp} BP` }) : null,
      run.encoreWon ? el('span', { text: `이어서 ${run.encoreWon}도 이겼어요!` }) : null,
    ];
  }

  function roundView(run, def) {
    return [
      el('div', { className: 'pk-fr-big', dataset: { frReward: run.reward?.bp || 0 } }, [el('strong', { text: `${run.streak}연승!` }), ...rewardLines(run)]),
      el('div', { className: 'pk-fr-acts' }, [
        btn('다음 라운드로 간다', () => { F.nextRound(ctx.rs()); save(); set({ picks: [] }); }, { primary: true, data: { frNext: '1' } }),
        btn('마친다', () => { F.leaveRun(ctx.rs()); save(); set({ facility: null }); }, { data: { frLeave: '1' } }),
      ]),
      el('p', { className: 'pk-fr-small', text: `마쳐도 연승은 그대로예요. 다음에 ${def.nameKo}에서 이어서 도전할 수 있어요.` }),
    ];
  }

  function overView(run, def) {
    return [
      el('div', { className: 'pk-fr-big' }, [el('strong', { text: run.streak ? `${run.streak}연승에서 끝났어요` : '이번 도전은 여기까지예요' }), small(`최고 기록 ${run.partner ? frontier().towerStats.partnerBest : F.bestOf(frontier(), run.facility)}연승`)]),
      el('div', { className: 'pk-fr-acts is-even' }, [
        btn('다시 도전한다', () => { F.leaveRun(ctx.rs()); save(); set({ facility: def.id, picks: lastPicks(def.id, Boolean(run.partner)), level: run.level, partner: run.partner || null }); }, { primary: true, data: { frRetry: '1' } }),
        btn('다른 시설을 본다', () => { F.leaveRun(ctx.rs()); save(); set({ facility: null }); }, { data: { frLeave: '1' } }),
      ]),
    ];
  }

  /* ---------------- battle ---------------- */

  async function fight() {
    const rs = ctx.rs();
    const run = frontier().run;
    if (starting || ctx.isBusy() || !run?.next) return;
    starting = true;
    const { trainer, brain, extra } = run.next;
    try {
      ctx.closeModal();
      if (brain || extra) {
        const slot = ctx.stageUI.controlsSlot;
        slot.classList.add('pk-ctrl-wait');
        let go;
        try {
          go = await ctx.stageUI.playVsBanner(trainer);
        } finally {
          slot.classList.remove('pk-ctrl-wait');
        }
        if (!go || ctx.isBusy() || ctx.rs() !== rs || frontier().run !== run) return;
      }
      const battle = F.beginBattle(db, rs, { devMode: ctx.devOn() });
      if (!battle) return;
      rs.activeBattle = battle;
      await ctx.startBattle({ kind: battle.kind, enemyTrainer: trainer }, { prebuilt: battle, word: trainer.intro });
    } finally {
      starting = false;
    }
  }

  function backToHub() {
    ctx.renderCurrentView({ instant: true });
    openHub();
    return true;
  }

  function onForfeit() {
    if (ctx.isBusy()) return;
    const rs = ctx.rs();
    const { backdrop } = facModal({
      name: 'frontier-forfeit', title: '기권할까요?', size: 'pk-modal-sm', onClose: ctx.closeModal,
      bodyChildren: [
        el('div', { className: 'pk-fr-body' }, [
          el('p', { text: `${frontier().run?.encore ? '지금 그만둬도 연승은 그대로예요.' : `지금 그만두면 ${frontier().run?.streak || 0}연승이 여기서 끝나요.`} 쉬었다 하려면 그냥 나가도 배틀이 저장돼요.` }),
          el('div', { className: 'pk-fr-acts is-even' }, [
            btn('계속 싸운다', ctx.closeModal, { primary: true }),
            btn('기권한다', () => {
              if (ctx.isBusy() || !rs.activeBattle) return;
              F.forfeitRun(rs);
              rs.activeBattle = null;
              ctx.closeModal();
              save();
              backToHub();
            }, { cls: 'pk-btn-danger', data: { frForfeit: '1' } }),
          ]),
        ]),
      ],
    });
    backdrop.firstElementChild.classList.add('pk-fr');
    ctx.openModal(backdrop);
  }

  return {
    kind: F.FRONTIER_KIND,
    facilities: ['frontier'],
    ownsLoss: true,
    // A town may name the two counters of its own Frontier; elsewhere `move_tutor` is somebody else's house.
    opens: (id) => Boolean(COUNTERS[id]) && counters(ctx.rs()).some(([key]) => key === id),
    quick: (rs) => [
      // A place with a name of its own brings its button along, to its doors (`where`) or to its counters; the others are named by their town.
      ...(own()?.placeKo && (own().where ? atDoor(rs) && !F.lockReason(rs, ctx.devOn(), own()) : counters(rs).length)
        ? [{ id: 'frontier', label: placeKo(), sub: '연승에 도전하기', feature: true }] : []),
      ...counters(rs).map(([id, c]) => ({ id, label: c.tab === 'shop' ? shopKo() : c.label, sub: c.sub })),
    ],
    open: (id) => { openHub(COUNTERS[id]?.tab); },
    battleState: F.arenaOf,
    afterBattle: (outcome) => { F.finishBattle(db, ctx.rs(), outcome); },
    resumeView: backToHub,
    blocksSpeed: () => (starting ? `${placeKo()}에서 승부를 준비하고 있어요` : ''),
    onForfeit,
  };
}
