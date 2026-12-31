/**
 * Up in the sky with the flute (`soaring` of the region's facilities file): the map of the region with the Mirage spots alight on it, eight of each
 * kind. One tap chooses a spot, the next one goes there. The flight up is paid once and coming down is part of it; the way back leads to the town
 * the player left (`ferries.lines` of the world, `ride: 'sky'`).
 */
import { ownOf, regionOf } from '../engine/region.mjs';
import { flyHubStage, getStage, getStageGates, travelThroughGate } from '../engine/story.mjs';
import { costTag } from '../engine/points.mjs';
import { assetUrl } from './assets.mjs';
import { createNotice, el, getSpecies, isOpen, makeImg, scrollChildIntoView, tapOnce } from './menu_kit.mjs';
import { facModal, facTell, ptTabs } from './pt_fac.mjs';
import { ptButton, ptSay } from './pt_kit.mjs';
import { cropTownMap, getTownMap, loadTownMap } from './town_map.mjs';
import { facilityData } from './town_services.mjs';

const ID = 'soaring';
const NEAR = 20; // a press this far (in pixels of the map picture) from a light still means it
const ICONS = 5;

function ensureStyle() {
  if (document.getElementById('pk-sky-style')) return;
  const R = '.game-host[data-game="pokemon"]';
  document.head.append(el('style', { id: 'pk-sky-style', text: `
${R} .pk-sky { display: grid; grid-template-columns: minmax(0, 1fr); gap: 8px; min-width: 0; }
${R} .pk-sky-map { position: relative; overflow: hidden; border: 2px solid #314a62; background: #6890f0; cursor: pointer; }
${R} .pk-sky-map > div { position: absolute; }
${R} .pk-sky-map img { position: absolute; inset: 0; width: 100%; height: 100%; image-rendering: pixelated; }
${R} .pk-sky-map i { position: absolute; width: 12px; height: 12px; margin: -6px 0 0 -6px; box-sizing: border-box; border: 2px solid #283038; border-radius: 50%; background: #fff6a0; }
${R} .pk-sky-map i.is-on { width: 20px; height: 20px; margin: -10px 0 0 -10px; border-color: #fff; background: #f05800; box-shadow: 0 0 0 2px #283038; }
${R} .pk-sky-list { display: grid; align-content: start; max-height: max(168px, calc(88dvh - 470px)); overflow-y: auto; overscroll-behavior: contain; color: #283038; }
${R} .pk-sky-row { display: grid; grid-template-columns: minmax(0, 1fr) auto auto; align-items: center; gap: 6px; min-width: 0; min-height: 48px; padding: 2px 10px; border: 0; border-bottom: 2px solid #dee6ea; border-radius: 0; background: #fff; color: inherit; font: inherit; text-align: left; cursor: pointer; touch-action: manipulation; }
${R} .pk-sky-row:last-child { border-bottom: 0; }
${R} .pk-sky-row:focus-visible { outline: 3px solid #f0a030; outline-offset: -3px; }
${R} .pk-sky-row[aria-pressed="true"] { background: #fff0c8; box-shadow: inset 0 0 0 3px #f05800; }
${R} .pk-sky-row > span { display: flex; min-width: 0; }
${R} .pk-sky-row > span > img { margin-left: -6px; image-rendering: pixelated; }
${R} .pk-sky-row strong { font-size: 15px; word-break: keep-all; }
${R} .pk-sky-row small { min-width: 58px; color: #4a5862; font-size: 12px; text-align: right; }
${R} .pk-sky-acts { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 8px; }
${R} .pk-sky-acts > .pk-pt-btn { min-height: 44px; }
${R} .pk-sky-ride { display: grid; justify-items: center; padding: 10px; background: linear-gradient(#5aa8f0, #d8f0ff); }
@container pk-modal (min-width: 560px) {
  ${R} .pk-sky { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); align-items: start; }
  ${R} .pk-sky > :is(.pk-ptp-say, .pk-sky-acts) { grid-column: 1 / -1; }
  ${R} .pk-sky > .pk-sky-map { grid-row: 2 / span 2; }
  ${R} .pk-sky-list { max-height: max(200px, calc(88dvh - 300px)); }
}
` }));
}

export function createSoaringFeature(ctx) {
  const { db } = ctx;
  const cfg = () => (ownOf(db).mirage ? facilityData(ctx)?.soaring || null : null);
  let tab = null; // the kind looked at last, until the game is closed
  let opening = false;
  const kindOf = (rs) => cfg()?.kinds.find((k) => k.stage === rs.stageId) || null;
  const inSky = (rs) => !rs.currentFlyId && rs.stageId === cfg()?.sky;
  /** The way up is open from where the player stands: a town, or a spot come down at. */
  function canRise(rs) {
    if (inSky(rs)) return true;
    if (!ctx.townHere(rs) && (rs.currentFlyId || !kindOf(rs))) return false;
    const from = flyHubStage(db, ctx.world(), rs)?.id || rs.stageId;
    return getStageGates(db, ctx.world(), rs, from, ctx.devOn()).some((g) => g.to === cfg().sky && g.unlocked);
  }
  /** Up there already: nothing more to pay. */
  const costNow = (rs) => (inSky(rs) ? 0 : ctx.priceOf('fly'));

  const spotsOf = (kind) => kind.at.map((at, i) => {
    const id = `s${i + 1}`;
    const stage = getStage(db, kind.stage);
    const items = ctx.world().routeItems?.[kind.stage]?.field || [];
    return {
      id, at, kind,
      nameKo: `${stage.locationKo} ${i + 1}`,
      keys: [...new Set(stage.encounters.pool.filter((e) => e.spot === id).map((e) => String(e.key)))],
      left: (rs) => items.filter((e) => e.spot === id && !rs.collectedItems?.includes(e.id)).length,
    };
  });

  const land = () => {
    ctx.closeModal();
    if (!ctx.isBusy()) ctx.renderCurrentView();
  };

  /** Up, and down at `spot` (none: only up). Runs on a copy of the save first, so the ways are asked for the state they are taken in. */
  function fly(rs, spot) {
    const { sky } = cfg();
    const go = (to) => travelThroughGate(db, ctx.world(), rs, to, ctx.devOn());
    if (!inSky(rs)) {
      const up = go(sky);
      if (!up.ok) return up;
    }
    ownOf(db).mirage.land(rs, null);
    if (!spot) return { ok: true };
    const down = go(spot.kind.stage);
    if (down.ok) ownOf(db).mirage.land(rs, { kind: spot.kind.id, spot: spot.id });
    return down;
  }

  /** Who comes to the flute, in two lines, over the place the player is at already. */
  function showRide(rs) {
    const { titleKo, riders } = cfg();
    const { key, lines } = riders[rs.variant] || Object.values(riders)[0];
    const [first, ...rest] = lines;
    const { backdrop } = facTell({
      name: 'soaring-ride', title: titleKo, say: first, onClose: land, okData: { pkSky: 'land' },
      extra: [el('div', { className: 'pk-sky-ride' }, [makeImg(getSpecies(db, key).sprites?.front, '', { size: 160, pixel: true })]), ...rest.map((text) => ptSay(text))],
    });
    ctx.openModal(backdrop);
  }

  async function open() {
    if (opening || ctx.isBusy() || !cfg()) return;
    let info = getTownMap(db);
    if (!info) {
      opening = true;
      try {
        info = await loadTownMap(db);
      } catch {
        ctx.toast('지도를 불러오지 못했어요. 잠시 뒤에 다시 눌러 주세요.');
        return;
      } finally {
        opening = false;
      }
      if (ctx.isBusy() || regionOf(null) !== regionOf(db)) return;
    }
    if (canRise(ctx.rs())) openMap(info);
  }

  function openMap({ image }) {
    ensureStyle();
    const { titleKo, kinds } = cfg();
    const rs = ctx.rs();
    const cost = costNow(rs);
    let picked = null;
    let going = false;
    const say = ptSay('어디에 내릴까? 지도의 불빛이나 목록에서 골라 보자.', { dataset: { pkSkySay: '1' }, 'aria-live': 'polite' });
    const canvas = el('div', {}, [el('img', { src: assetUrl(image.src), alt: '', draggable: 'false' })]);
    const map = el('div', { className: 'pk-sky-map', 'aria-hidden': 'true', onClick: (ev) => {
      const box = canvas.getBoundingClientRect();
      const [x, y] = [((ev.clientX - box.left) / box.width) * image.width, ((ev.clientY - box.top) / box.height) * image.height];
      const near = spots.map((s) => [Math.hypot(s.at[0] - x, s.at[1] - y), s]).sort((a, b) => a[0] - b[0])[0];
      if (near[0] > NEAR) return;
      if (picked !== near[1]) choose(near[1]);
      scrollChildIntoView(list, list.children[spots.indexOf(near[1])]);
    } }, [canvas]);
    cropTownMap(map, canvas, image);
    const list = el('div', { className: 'pk-sky-list pk-pt-win', role: 'group', 'aria-label': '내릴 곳' });
    const footer = el('div', { className: 'pk-sky-acts' });
    const tabs = ptTabs('환상의 장소', kinds.map((k) => [k.id, getStage(db, k.stage).locationKo]), (tab ||= kinds[0].id), (id) => { tab = id; picked = null; spots = spotsHere(); list.scrollTop = 0; paint(); }, { data: 'pkSkyKind' });
    const spotsHere = () => spotsOf(kinds.find((k) => k.id === tab));
    let spots = spotsHere();
    const { backdrop, panel } = facModal({
      name: 'soaring', title: titleKo, subtitle: cost ? `한 번 날아오르는 데 ${cost} P` : '', size: 'pk-modal-lg', onClose: ctx.closeModal, bodyChildren: [el('div', { className: 'pk-sky' }, [say, map, tabs.node, list, footer])],
    });
    const notice = createNotice(panel);

    async function depart(spot) {
      if (going) return;
      going = true;
      const rose = inSky(rs);
      const res = await ctx.payFor({ cost, reasonKo: '포켓몬 창공', whatKo: '하늘로 날아오르려면', run: (r) => fly(r, spot) });
      going = false;
      if (!res) return;
      if (!res.ok) {
        if (isOpen(panel)) notice(res.reason || '지금은 날아갈 수 없어요.', true);
        return;
      }
      await ctx.persist(); // kept before it is told
      if (rose) land();
      else showRide(rs);
    }
    /** The first tap chooses, the second one goes. */
    function choose(spot) {
      if (picked === spot) {
        depart(spot);
        return;
      }
      picked = spot;
      say.firstChild.textContent = `${spot.nameKo}: ${spot.keys.map((key) => getSpecies(db, key).nameKo).join(', ')}. 한 번 더 누르면 내려가요.`;
      paint();
    }
    function paint() {
      const at = panel.contains(document.activeElement) && document.activeElement.dataset.pkSky;
      const top = list.scrollTop;
      canvas.querySelectorAll('i').forEach((node) => node.remove());
      canvas.append(...spots.map((s) => el('i', { className: s === picked ? 'is-on' : '', style: { left: `${(s.at[0] / image.width) * 100}%`, top: `${(s.at[1] / image.height) * 100}%` } })));
      list.replaceChildren(...spots.map((s) => {
        const left = s.left(rs);
        return el('button', {
          type: 'button', className: 'pk-sky-row', 'aria-pressed': String(s === picked), dataset: { pkSky: s.id }, onClick: tapOnce(() => choose(s)),
          'aria-label': `${s.nameKo}, ${s.keys.map((key) => getSpecies(db, key).nameKo).join(', ')}, ${left ? `남은 도구 ${left}개` : '도구를 다 주웠어요'}`,
        }, [
          el('strong', { text: s.nameKo }),
          el('span', {}, s.keys.slice(0, ICONS).map((key) => makeImg(getSpecies(db, key).sprites?.box, '', { size: 32, pixel: true }))),
          el('small', { text: left ? `도구 ${left}개` : '다 주움' }),
        ]);
      }));
      list.scrollTop = top;
      footer.replaceChildren(...[
        inSky(rs) ? null : ptButton(`하늘에서 찾기${costTag(cost)}`, { dataset: { pkSky: 'up' }, onClick: tapOnce(() => depart(null)) }),
        ptButton(picked ? `${picked.nameKo}에 내린다${costTag(cost)}` : '내릴 곳을 골라 주세요', { tone: 'main', disabled: !picked, dataset: { pkSky: 'go' }, onClick: tapOnce(() => depart(picked)) }),
      ].filter(Boolean));
      if (at) panel.querySelector(`[data-pk-sky="${at}"]:not(:disabled)`)?.focus({ preventScroll: true });
    }
    paint();
    ctx.openModal(backdrop);
  }

  return {
    kind: 'soaring',
    facilities: [ID],
    opens: (id) => id === ID && Boolean(cfg()),
    open,
    quick(rs) {
      if (!cfg() || !canRise(rs)) return [];
      return [{ id: ID, label: cfg().titleKo, sub: inSky(rs) ? '내릴 곳 고르기' : '하늘로 날아오르기' }];
    },
    /** Whoever walked down through the gate of the sky stands at the first spot; elsewhere the spot is forgotten. */
    onView(rs) {
      const own = ownOf(db).mirage;
      if (!own || !cfg()) return;
      const kind = kindOf(rs);
      const at = own.at(rs);
      if (kind ? at?.kind !== kind.id : at) own.land(rs, kind ? { kind: kind.id, spot: 's1' } : null);
    },
    blocksSpeed: () => (document.querySelector('[data-pk-modal^="soaring"]') ? '하늘에서 내려오면 이어서 나아가요' : ''),
  };
}
