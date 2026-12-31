/** Berry fields of the town or road on screen (engine/berries.mjs): every soil in one window, to pick, plant, water and fertilise. */
import {
  berryPail, canHarvest, canMulch, canPlant, canWater, countSoils, fieldsAt, harvest, minutesToFruit, MULCHES, plant, plantable, ripeFields, ripenSoils,
  soilState, spreadMulch, STAGE, visitFields, water,
} from '../engine/berries.mjs';
import { withJosa } from '../engine/josa.mjs';
import { playerArt } from '../engine/region.mjs';
import { getStage, getTownForStage } from '../engine/story.mjs';
import { assetUrl } from './assets.mjs';
import { el, facilityShell, getItem, itemImg } from './menus.mjs';
import { getPlayerGender, getPlayerName, isOpen } from './menu_kit.mjs';
import { openPtMenu, ptButton } from './pt_kit.mjs';

const ID = 'berries';
const SEARCHER = 'berry_searcher'; // the person who gives the Berry Searcher
const TICK_MS = 10000;
const SAVE_DELAY_MS = 300;
const FIRST_BERRY_ID = 126; // trees.png follows the item ids, four berries a row
const SOIL_FRAME = { dust: 0, dry: 1, moist: 2 };
const SOIL_KO = { dust: '바싹 마름', dry: '마름', moist: '촉촉함' };

function ensureStyle() {
  if (document.getElementById('pk-berries-style')) return;
  const R = '.game-host[data-game="pokemon"]';
  const art = (name) => `url("${assetUrl(`ui/berries/${name}.png`)}")`;
  const style = document.createElement('style');
  style.id = 'pk-berries-style';
  style.textContent = `
${R} .pk-bry { --k: 2; display: grid; gap: 8px; min-width: 0; }
${R} .pk-bry-fields { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 6px 4px; min-width: 0; }
${R} .pk-bry-field { grid-column: span 4; display: grid; gap: 3px; min-width: 0; }
${R} .pk-bry-field.is-half { grid-column: span 2; }
${R} .pk-bry-field > .pk-fx-note { font-size: 13px; }
${R} .pk-bry-row { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 4px; min-width: 0; }
${R} .pk-bry-field.is-half > .pk-bry-row { grid-template-columns: repeat(2, minmax(0, 1fr)); }
${R} .pk-bry-soil { position: relative; display: grid; justify-items: center; align-content: start; min-width: 0; margin: 0; padding: 2px 2px 4px; border: 2px solid #314a62; border-radius: 0; background: linear-gradient(#8bcd6a, #8bcd6a) top / 100% calc(var(--k) * 34px + 2px) no-repeat #fff; color: #283038; font: inherit; line-height: 1.25; cursor: pointer; touch-action: manipulation; }
${R} .pk-bry-soil:is(:hover, :focus-visible) { border-color: #f05800; }
${R} .pk-bry-soil:focus-visible { outline: 2px solid #f05800; outline-offset: 0; }
${R} .pk-bry-art { position: relative; width: calc(var(--k) * 16px); height: calc(var(--k) * 34px); margin-bottom: 3px; }
${R} .pk-bry-art > i { position: absolute; left: 0; bottom: 0; width: calc(var(--k) * 16px); height: calc(var(--k) * 16px); background: ${art('soil')} calc(var(--f) * var(--k) * -16px) 0 / calc(var(--k) * 48px) auto no-repeat; image-rendering: pixelated; }
${R} .pk-bry-art > i.is-tree { bottom: calc(var(--k) * 4px); height: calc(var(--k) * 32px); background: ${art('trees')} calc(var(--x) * var(--k) * -16px) calc(var(--y) * var(--k) * -32px) / calc(var(--k) * 384px) auto no-repeat; animation: pk-bry-sway 1.2s steps(1, end) infinite; }
@keyframes pk-bry-sway { 50% { background-position-x: calc((var(--x) + 1) * var(--k) * -16px); } }
${R} .pk-bry-soil strong { max-width: 100%; font-size: 13px; white-space: nowrap; }
${R} .pk-bry-soil small { max-width: 100%; font-size: 12px; color: #506070; white-space: nowrap; font-variant-numeric: tabular-nums; }
${R} .pk-bry-soil.is-ripe small { color: #a83010; font-weight: 700; }
${R} .pk-bry-tag { position: absolute; top: 0; right: 0; padding: 0 3px; background: #fff; color: #8a3a10; font-size: 11px; font-weight: 700; line-height: 1.4; }
${R} .pk-bry-acts { display: flex; flex-wrap: wrap; gap: 6px; }
${R} .pk-bry-acts > .pk-pt-btn { flex: 1 1 auto; padding-inline: 8px; }
${R} .pk-bry-pick { display: grid; grid-template-columns: repeat(auto-fill, minmax(128px, 1fr)); gap: 4px; min-width: 0; }
${R} .pk-bry-pick > button { display: grid; grid-template-columns: 32px minmax(0, 1fr); align-items: center; column-gap: 6px; min-height: 48px; margin: 0; padding: 4px 6px; border: 2px solid #314a62; border-radius: 0; background: #fff; color: #283038; font: inherit; line-height: 1.3; text-align: left; cursor: pointer; }
${R} .pk-bry-pick > button:is(:hover, :focus-visible) { border-color: #f05800; }
${R} .pk-bry-pick .pk-item-icon { grid-row: span 2; }
${R} .pk-bry-pick strong { font-size: 13px; white-space: nowrap; }
${R} .pk-bry-pick small { font-size: 12px; color: #506070; }
${R} .pk-bry-board { display: grid; grid-template-columns: repeat(auto-fill, minmax(118px, 1fr)); gap: 3px 16px; padding: 6px 8px; }
${R} .pk-bry-board > strong, ${R} .pk-bry-board > .is-none { grid-column: 1 / -1; }
${R} .pk-bry-board > span { display: flex; justify-content: space-between; gap: 6px; font-size: 13px; line-height: 1.4; }
@container pk-modal (min-width: 480px) { ${R} .pk-bry:not(.is-tall) { --k: 3; } }
/* Three fields in a short, narrow window (320×640) still stand there without scrolling */
@container pk-modal (max-width: 350px) {
  ${R} .pk-bry-more { display: none; }
  ${R} .pk-bry-acts { gap: 4px; }
  ${R} .pk-bry-acts > .pk-pt-btn { min-width: 0; padding-inline: 3px; }
  @media (max-height: 700px) {
    ${R} .pk-fac-content:has(.pk-bry.is-tall) { gap: 4px; }
    ${R} .pk-modal-body:has(.pk-bry.is-tall) .pk-fx-npc { display: none; }
    ${R} .pk-modal-body:has(.pk-bry.is-tall) .pk-fx-top > .pk-ptp-say { grid-column: 1 / 3; min-height: 48px; font-size: 14px; }
    ${R} .pk-bry.is-tall, ${R} .pk-bry.is-tall > .pk-bry-fields { row-gap: 4px; }
    ${R} .pk-bry.is-tall .pk-bry-field { gap: 1px; }
    ${R} .pk-bry.is-tall .pk-bry-soil { padding-bottom: 1px; }
  }
}
@media (prefers-reduced-motion: reduce) { ${R} .pk-bry-art > i.is-tree { animation: none; } }
`;
  document.head.append(style);
}

/** `3시간`, `25분`; rounded up, so a tree is never early. */
export const waitKo = (min) => (min < 60 ? `${min}분` : `${Math.ceil(min / 60)}시간`);

/** Berry Searcher: where ripe berries hang, or null before it was given (engine/people.mjs keeps who gave what). */
export function ripeBoard(db, rs) {
  if (!rs.people?.done?.includes(SEARCHER)) return null;
  ensureStyle();
  const rows = ripeFields(db, rs);
  return el('div', { className: 'pk-bry-board pk-pt-win', dataset: { pkBerries: 'board' } }, [
    el('strong', { text: '익은 열매가 달린 나무' }),
    ...(rows.length ? rows.map((r) => el('span', {}, [el('span', { text: r.placeKo }), el('b', { text: `${r.ripe}그루` })])) : [el('span', { className: 'is-none', text: '다녀온 밭에는 아직 익은 열매가 없어요.' })]),
  ]);
}

export function createBerriesFeature(ctx) {
  const { db } = ctx;
  let saveTimer = 0;

  /** Id of the place on screen: the town, else the road stood on. */
  function placeHere(rs) {
    const town = rs.currentFlyId ? ctx.world().towns.find((t) => t.mapId === rs.currentFlyId) : getTownForStage(ctx.world(), rs.stageId);
    if (town) return { id: town.id, nameKo: town.nameKo, town: true };
    const stage = getStage(db, rs.stageId);
    return stage ? { id: stage.id, nameKo: stage.locationKo || stage.nameKo, town: false } : null;
  }

  const nameOf = (slug) => getItem(db, slug)?.nameKo || slug;
  const shortOf = (slug) => nameOf(slug).replace(/열매$/, '');
  const fieldsHere = (rs) => { const here = placeHere(rs); return here ? fieldsAt(db, rs, here.id) : []; };

  /** One line about the fields: what is ripe, else when the next fruit comes. */
  function shortKo(c) {
    if (c.ripe) return `딸 수 있음 ${c.ripe}`;
    if (c.next != null) return `${waitKo(c.next)} 뒤`;
    return `빈 흙 ${c.empty}`;
  }

  function treeStyle(soil) {
    if (soil.stage === STAGE.SPROUTED) return { '--x': 0, '--y': 16 };
    const n = getItem(db, soil.berry).id - FIRST_BERRY_ID;
    return { '--x': (n % 4) * 6 + (soil.stage - STAGE.GROWING) * 2, '--y': Math.floor(n / 4) };
  }

  function art(soil) {
    const ground = el('i', { 'aria-hidden': 'true' });
    ground.style.setProperty('--f', SOIL_FRAME[soil.stage === STAGE.EMPTY ? 'dust' : soilState(soil)]);
    const tree = soil.stage > STAGE.PLANTED ? el('i', { className: 'is-tree', 'aria-hidden': 'true' }) : null;
    if (tree) for (const [k, v] of Object.entries(treeStyle(soil))) tree.style.setProperty(k, v);
    return el('span', { className: 'pk-bry-art' }, [ground, tree].filter(Boolean));
  }

  /** What the player sees in one soil. */
  function sightKo(soil) {
    const name = soil.berry && nameOf(soil.berry);
    const next = soil.berry && !canHarvest(soil) ? ` ${waitKo(minutesToFruit(db, soil))} 뒤에 열매가 열린다.` : '';
    if (soil.stage === STAGE.PLANTED) return `${withJosa(name, '을', '를')} 심은 흙이다.${next}`;
    if (soil.stage === STAGE.SPROUTED) return `${name}의 싹이 돋았다!${next}`;
    if (soil.stage === STAGE.GROWING) return `${name}의 나무가 쑥쑥 자라고 있다.${next}`;
    if (soil.stage === STAGE.BLOOMING) return `${name}의 나무에 꽃이 피었다!${next}`;
    return soil.mulch ? `${withJosa(nameOf(MULCHES[soil.mulch]), '을', '를')} 뿌려 둔 흙이다.` : '푹신푹신하고 부드러운 흙이다.';
  }

  /** Many kinds at once: the first and the sum, so the line never pushes the fields out of the window. */
  const listKo = (got) => (got.length > 4 ? `${nameOf(got[0].slug)} 등 열매 ${got.length}종 ${got.reduce((n, g) => n + g.qty, 0)}개` : null) || got.map(({ slug, qty }) => `${nameOf(slug)} ${qty}개`).join(', ');

  function open() {
    if (ctx.isBusy()) return;
    const rs = ctx.rs();
    const here = placeHere(rs);
    if (!here || !fieldsHere(rs).length) return;
    ensureStyle();
    if (visitFields(db, rs, here.id)) ctx.persist();
    let menu = null;
    let picking = false;
    let shown = '';
    const shell = facilityShell(rs, {
      name: ID,
      title: '열매 밭',
      subtitle: here.nameKo,
      who: [playerArt(db, getPlayerGender(rs)), getPlayerName(rs)],
      money: false,
      onClose: () => {
        clearInterval(timer);
        menu?.close();
        ctx.closeModal();
        ctx.renderCurrentView({ instant: true });
      },
    });
    const body = el('div', { className: 'pk-bry' });
    shell.content.append(body);
    const bag = (slug) => Number(rs.bag?.[slug]) || 0;
    const berries = () => Object.values(db.items).filter((i) => plantable(i) && bag(i.slug) > 0).sort((a, b) => a.id - b.id);
    const mulches = () => MULCHES.filter((slug) => slug && bag(slug) > 0);

    function done(text) {
      ctx.persist();
      paint(text);
    }

    function pick(nos) {
      const { got, full } = harvest(db, rs, nos);
      const lost = full ? '가방에 더 넣을 수 없는 열매는 그대로 두었다.' : '';
      done(got.length ? `${withJosa(listKo(got), '을', '를')} 땄다! ${lost || (got.length > 2 ? '' : '흙은 다시 부드러워졌다.')}`.trim() : lost);
    }
    const pour = (nos) => { if (water(db, rs, nos)) done('물을 듬뿍 주었다. 흙이 촉촉해졌다!'); };

    /** Choosing the berry for the soils `nos`: takes the place of the fields. */
    function openBerries(nos) {
      picking = true;
      shell.say(nos.length > 1 ? `빈 흙이 ${nos.length}곳 있다. 어떤 열매를 심을까?` : '어떤 열매를 심을까?');
      body.replaceChildren(
        el('div', { className: 'pk-bry-pick', role: 'group', 'aria-label': '심을 열매' }, berries().map((it) => el('button', {
          type: 'button',
          dataset: { pkPlant: it.slug },
          onClick: () => {
            const n = plant(db, rs, nos, it.slug);
            const left = nos.length - n;
            done(`${withJosa(`${nameOf(it.slug)}${n > 1 ? ` ${n}개` : ''}`, '을', '를')} 심었다!${left ? ` 빈 흙이 ${left}곳 남았다.` : ''}`);
          },
        }, [itemImg(it, 32), el('strong', { text: `${it.nameKo} ×${bag(it.slug)}` }), el('small', { text: `${it.numbers.growth_time_hours * 4}시간 걸려요` })]))),
        el('div', { className: 'pk-bry-acts' }, [ptButton('그만두다', { tone: 'quiet', dataset: { pkBerries: 'back' }, onClick: () => paint() })]),
      );
      body.querySelector('button').focus({ preventScroll: true });
    }

    function openMenu(anchor, label, rows, { say = '', above = false } = {}) {
      menu?.close();
      menu = openPtMenu({ host: shell.panel, anchor, label, rows: [...rows, ['그만두다', { dataset: { pkBerries: 'cancel' } }]], say, above, onClose: () => { menu = null; } });
    }

    const mulchRows = (nos) => mulches().map((slug) => [`${nameOf(slug)} ×${bag(slug)}`, {
      dataset: { pkMulch: slug },
      onClick: () => {
        const n = spreadMulch(db, rs, nos, slug);
        if (n) done(`${withJosa(nameOf(slug), '을', '를')} ${n > 1 ? `흙 ${n}곳에 ` : ''}뿌렸다! 이제 열매를 심어 보자.`);
      },
    }]);

    function touch(soil, anchor) {
      if (canHarvest(soil)) { pick([soil.no]); return; }
      const rows = [
        canWater(soil) && bag(berryPail(db)) && ['물을 준다', { dataset: { pkBerries: 'water-one' }, onClick: () => pour([soil.no]) }],
        canPlant(soil) && berries().length && ['열매를 심는다', { dataset: { pkBerries: 'plant-one' }, onClick: () => openBerries([soil.no]) }],
        canMulch(soil) && mulches().length && ['비료를 뿌린다', { dataset: { pkBerries: 'mulch-one' }, onClick: () => openMenu(anchor, '비료 고르기', mulchRows([soil.no])) }],
      ].filter(Boolean);
      shell.say(sightKo(soil));
      if (rows.length) openMenu(anchor, '흙에 할 일', rows);
    }

    function soilButton(soil) {
      const ripe = canHarvest(soil);
      const name = soil.berry ? shortOf(soil.berry) : '빈 흙';
      const sub = ripe ? `열매 ${soil.count}개` : soil.berry ? `${waitKo(minutesToFruit(db, soil))} 뒤` : soil.mulch ? shortOf(MULCHES[soil.mulch]).replace(/비료$/, '') : '심을 수 있음';
      const damp = soil.berry && !ripe ? soilState(soil) : '';
      return el('button', {
        type: 'button',
        className: `pk-bry-soil ${ripe ? 'is-ripe' : ''}`.trim(),
        dataset: { pkSoil: soil.no, pkStage: soil.stage, pkMoist: damp || null },
        'aria-label': `${soil.berry ? nameOf(soil.berry) : name}, ${sub}${damp ? `, 흙 ${SOIL_KO[damp]}` : ''}`,
        onClick: (ev) => touch(soil, ev.currentTarget),
      }, [art(soil), el('strong', { text: name }), el('small', { text: sub }), damp && damp !== 'moist' ? el('span', { className: 'pk-bry-tag', text: '마름' }) : null].filter(Boolean));
    }

    const signature = (fields) => JSON.stringify(fields.map((f) => f.soils.map((s) => [s.berry, s.stage, s.mulch, soilState(s), waitKo(minutesToFruit(db, s) ?? 0)])));

    function lineKo(c) {
      if (c.ripe) return '열매가 탐스럽게 열려 있다! 따 볼까?';
      if (c.thirsty) return bag(berryPail(db)) ? '흙이 말라 있다. 물을 주면 열매가 더 많이 열릴 것 같다.' : '흙이 말라 있다. 물을 줄 도구가 있으면 좋을 텐데…';
      if (c.next != null) return `열매가 자라고 있다. 가장 빠른 열매는 ${waitKo(c.next)} 뒤에 열린다.`;
      return berries().length ? '푹신푹신하고 부드러운 흙이다. 열매를 심어 볼까?' : '푹신푹신하고 부드러운 흙이다. 심을 열매가 있으면 좋겠다.';
    }

    function paint(text = '') {
      menu?.close();
      picking = false;
      const fields = fieldsHere(rs);
      const soils = fields.flatMap((f) => f.soils);
      const c = countSoils(db, fields);
      const nos = (ok) => soils.filter(ok).map((s) => s.no);
      // `모두 ^심는다`: what stands before the ^ goes where the window is narrow.
      const act = (id, label, count, onClick, tone = '') => (count ? ptButton('', { tone, dataset: { pkBerries: id }, onClick }, el('span', {}, label.split('^').map((t, i, all) => (i < all.length - 1 ? el('span', { className: 'pk-bry-more', text: t }) : t)))) : null);
      shown = signature(fields);
      shell.say(text || lineKo(c));
      body.classList.toggle('is-tall', fields.reduce((n, f) => n + f.size, 0) > 8);
      const focus = body.contains(document.activeElement);
      const board = ripeBoard(db, rs);
      // The name of a patch stands once: not when it is the place in the title, not again over the patch beside it.
      const only = fields.every((f) => !f.lockKo && f.placeKo === here.nameKo);
      const again = (f, i) => i > 0 && !f.lockKo && !fields[i - 1].lockKo && fields[i - 1].placeKo === f.placeKo;
      const label = (f, i) => (only || (again(f, i) && f.size >= 3) ? null : el('p', { className: 'pk-fx-note', text: again(f, i) ? '\u00a0' : f.lockKo ? `${f.placeKo} · ${f.lockKo}` : f.placeKo }));
      body.replaceChildren(
        el('div', { className: 'pk-bry-fields' }, fields.map((f, i) => el('div', { className: `pk-bry-field ${f.size < 3 ? 'is-half' : ''}`.trim(), dataset: { pkField: f.id } }, [
          label(f, i),
          f.soils.length ? el('div', { className: 'pk-bry-row' }, f.soils.map(soilButton)) : null,
        ].filter(Boolean)))),
        el('div', { className: 'pk-bry-acts' }, [
          act('pick', '모두 딴다', c.ripe, () => pick(nos(canHarvest)), 'main'),
          act('water', '모두 ^물을 준다', bag(berryPail(db)) && nos(canWater).length, () => pour(nos(canWater))),
          act('plant', '모두 ^심는다', c.empty && berries().length, () => openBerries(nos(canPlant))),
          act('mulch', '비료를 뿌린다', nos(canMulch).length && mulches().length, (ev) => openMenu(ev.currentTarget, '비료 고르기', mulchRows(nos(canMulch)), { above: true })),
          act('board', '나무열매^서처', board, () => body.replaceChildren(board, el('div', { className: 'pk-bry-acts' }, [ptButton('밭을 본다', { dataset: { pkBerries: 'back' }, onClick: () => paint() })]))),
          act('ripen', '바로 키운다', ctx.devOn() && c.next != null, () => { ripenSoils(db, rs, nos((s) => !canHarvest(s))); done(); }, 'quiet'),
        ].filter(Boolean)),
      );
      if (focus) body.querySelector('button')?.focus({ preventScroll: true });
    }
    paint();
    const timer = setInterval(() => {
      if (!isOpen(shell.backdrop)) { clearInterval(timer); return; }
      if (!menu && !picking && body.querySelector('.pk-bry-fields') && signature(fieldsHere(rs)) !== shown) paint();
    }, TICK_MS);
    ctx.openModal(shell.backdrop);
  }

  return {
    kind: ID,
    facilities: [ID],
    open,
    onView(rs) {
      const here = placeHere(rs);
      if (!here || !(rs.party || []).length || !visitFields(db, rs, here.id)) return;
      clearTimeout(saveTimer);
      saveTimer = setTimeout(() => { if (!ctx.isBusy()) ctx.persist(); }, SAVE_DELAY_MS);
    },
    quick(rs) {
      const here = placeHere(rs);
      const fields = here && (rs.party || []).length ? fieldsAt(db, rs, here.id) : [];
      if (!fields.some((f) => f.soils.length)) return []; // nothing in reach yet
      const c = countSoils(db, fields);
      const sub = shortKo(c);
      return [{ id: ID, label: here.town || !c.ripe ? '열매 밭' : `열매 밭 · ${sub}`, sub }];
    },
  };
}
