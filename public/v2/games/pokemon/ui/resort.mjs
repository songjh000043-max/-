/**
 * Resort Area screens: the villa, the Ribbon Syndicate and the pond. Rules live in `engine/resort.mjs`.
 * The three scenes are small canvases of whole pixels, scaled up by CSS.
 */
import {
  FURNITURE, GUEST_STEPS, RESORT_PLACE, RIBBON_SHOP, RIBBONS, SPA_FRIENDSHIP, buyFurniture, buyRibbon, castLine, claimVilla,
  countSpaBattles, isLegendKarp, landFish, rerollGuests, resortLock, ribbonsOf, spaState, syndicateEntry, thankGuest,
  todaysGuests, toggleFurniture, useSpa,
} from '../engine/resort.mjs';
import { withJosa } from '../engine/josa.mjs';
import { keepScroll } from './battle_controls.mjs';
import { createModal, createNotice, el, facilityPartyPicker, formatMoney, makeImg, monName, monSprite } from './menus.mjs';

const ART = new URL('../assets/ui/resort/', import.meta.url).href;
const STYLE_ID = 'pk-resort-style';
const G = '.game-host[data-game="pokemon"]';

/** The villa room, then its furniture `[atlas x, y, w, h, room x, y]` from back to front. */
const ROOM = { w: 352, h: 240 };
const PIECES = {
  rug: [352, 144, 124, 62, 4, 112],
  carpet: [44, 240, 108, 60, 152, 104],
  bookshelf: [152, 240, 42, 60, 8, 24],
  shelf: [376, 206, 50, 28, 58, 8],
  tv: [328, 240, 56, 48, 56, 42],
  clock: [352, 206, 24, 28, 122, 14],
  audio: [124, 302, 42, 44, 118, 46],
  vase: [262, 302, 18, 38, 177, 50],
  cabinet: [0, 240, 44, 62, 214, 24],
  plant: [384, 240, 30, 46, 262, 46],
  bed: [352, 0, 48, 76, 299, 34],
  bigsofa: [234, 240, 94, 52, 10, 94],
  archlamp: [400, 0, 42, 74, 107, 90],
  table: [56, 302, 68, 44, 172, 106],
  piano: [352, 76, 86, 68, 262, 111],
  sofa: [200, 302, 62, 42, 8, 190],
  teaset: [166, 302, 34, 42, 80, 190],
  guestset: [414, 240, 76, 46, 228, 190],
  statue: [194, 240, 40, 60, 309, 179],
  chandelier: [0, 302, 56, 46, 158, 0],
};
/** Walkers in the last row of the atlas, 32 × 32 each. */
const PEOPLE_Y = 348;
const PEOPLE = ['cynthia', 'roark', 'gardenia', 'maylene', 'wake', 'fantina', 'byron', 'candice', 'volkner', 'rowan', 'barry', 'girl', 'boy'];
const GUEST_SPOTS = [[124, 172], [160, 166], [196, 172]];
const HOME_SPOT = [160, 203];

const POND = { w: 320, h: 176 };
const ANGLER = [144, 124];
const FLOAT = [214, 104];
const SPA = { w: 240, h: 128 };

const CSS = `
${G} .pk-rs .pk-btn, ${G} .pk-rs .pk-tab { min-height: 40px; }
${G} .pk-rs .pk-close-btn { width: 40px; height: 40px; }
${G} .pk-rs-money { flex: none; margin-left: auto; font-variant-numeric: tabular-nums; }
${G} .pk-rs-body { display: flex; flex-direction: column; gap: 12px; min-width: 0; flex: none; }
${G} .pk-rs-body p { margin: 0; font-size: 13px; line-height: 1.5; word-break: keep-all; }
${G} .pk-rs-scene { display: block; width: 100%; height: auto; border-radius: 12px; image-rendering: pixelated; background: var(--sub); }
${G} .pk-rs-title { display: flex; align-items: center; justify-content: space-between; gap: 8px; min-height: 20px; margin: 0; font-size: 13px; font-weight: 700; }
${G} .pk-rs-title span { font-size: 12px; font-weight: 500; color: var(--muted); font-variant-numeric: tabular-nums; }
${G} .pk-rs-small { font-size: 12px; color: var(--muted); line-height: 1.45; word-break: keep-all; }
${G} .pk-rs-stack { display: flex; flex-direction: column; gap: 8px; min-width: 0; }

${G} .pk-rs-villa { display: flex; flex-direction: column; gap: 12px; min-width: 0; flex: none; }
${G} .pk-rs-left { display: contents; }
/* The room stays in sight while the list scrolls under it (the offset undoes the padding of the modal body). */
${G} .pk-rs-room { position: sticky; top: -14px; z-index: 2; margin: -14px -16px 0; padding: 14px 16px 6px; background: var(--surface); }
${G} .pk-rs-room > canvas { width: min(100%, calc(44dvh * ${ROOM.w / ROOM.h})); margin: 0 auto; }
${G} .pk-rs-row {
  display: grid; grid-template-columns: 52px minmax(0, 1fr) auto; align-items: center; gap: 10px; min-height: 60px; padding: 6px 8px;
  border: 1px solid var(--line); border-radius: 12px; background: var(--surface); min-width: 0;
}
${G} .pk-rs-row > canvas, ${G} .pk-rs-row > img, ${G} .pk-rs-row > .pk-ribbon { justify-self: center; image-rendering: pixelated; }
${G} .pk-rs-row > .pk-btn { min-width: 92px; padding-inline: 8px; font-variant-numeric: tabular-nums; }
${G} .pk-rs-text { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
${G} .pk-rs-text > strong { font-size: 13.5px; word-break: keep-all; }
${G} .pk-rs-list { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(270px, 100%), 1fr)); gap: 6px; }
${G} .pk-rs-guest { grid-template-columns: 56px minmax(0, 1fr); background: var(--sub); color: var(--ink); font: inherit; text-align: left; cursor: pointer; width: 100%; }
${G} .pk-rs-guest > .pk-rs-text > span:last-child { font-size: 13px; line-height: 1.45; word-break: keep-all; min-height: 2.9em; }
${G} .pk-rs-guest strong small { font-size: 11px; font-weight: 500; color: var(--muted); margin-left: 5px; }
${G} .pk-rs-lock { display: flex; flex-direction: column; gap: 8px; }
${G} .pk-rs-lock ul { margin: 0; padding-left: 18px; font-size: 13px; line-height: 1.7; word-break: keep-all; }
${G} .pk-rs-party .pk-target-card { min-height: 54px; }
${G} .pk-rs-party .pk-target-card:disabled .pk-xs { color: var(--muted) !important; }
${G} .pk-rs-pond { width: min(100%, calc(52dvh * ${POND.w / POND.h})); margin: 0 auto; }
${G} .pk-rs-spa { width: min(100%, calc(40dvh * ${SPA.w / SPA.h})); margin: 0 auto; }
${G} .pk-rs-line { min-height: 3em; display: flex; align-items: center; justify-content: center; text-align: center; font-weight: 600; text-wrap: balance; }
${G} .pk-rs-acts { display: flex; flex-wrap: wrap; justify-content: center; gap: 8px; }
${G} .pk-rs-acts > .pk-btn { flex: 1 1 150px; max-width: 280px; min-height: 46px; }
@container pk-modal (max-width: 600px) {
  ${G} .pk-rs.pk-modal .pk-fac-npc { flex-wrap: nowrap; }
  ${G} .pk-rs.pk-modal .pk-fac-npc-text { flex: 1 1 0; }
  ${G} .pk-rs.pk-modal .pk-rs-party .pk-target-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 6px; }
  ${G} .pk-rs-party .pk-target-card { padding: 6px 8px; }
  ${G} .pk-rs-party .pk-row-between > .pk-muted { display: none; }
}
@container pk-modal (max-width: 400px) {
  ${G} .pk-rs .pk-modal-sub { display: none; }
}
@container pk-modal (min-width: 760px) {
  ${G} .pk-rs-villa { display: grid; grid-template-columns: minmax(0, 1.28fr) minmax(0, 1fr); gap: 16px; align-items: start; }
  ${G} .pk-rs-left { display: flex; flex-direction: column; gap: 6px; min-width: 0; align-self: stretch; }
  ${G} .pk-rs-room { margin: -14px 0 0; padding: 14px 0 6px; }
  ${G} .pk-rs-room > canvas { width: 100%; }
}
`;

function ensureStyle() {
  if (!document.getElementById(STYLE_ID)) document.head.appendChild(el('style', { id: STYLE_ID, text: CSS }));
}

const still = () => Boolean(globalThis.__pkFastAnim || globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches);
const sheets = new Map();
/** A picture of this folder, loaded once (a failed load is tried again next time). */
function sheet(name) {
  if (!sheets.has(name)) {
    const img = new Image();
    img.src = `${ART}${name}.png`;
    sheets.set(name, img.decode().then(() => img).catch((err) => { sheets.delete(name); throw err; }));
  }
  return sheets.get(name);
}

function canvas({ w, h }, cls, label) {
  const node = el('canvas', { className: cls, width: w, height: h, role: 'img', 'aria-label': label });
  const g = node.getContext('2d');
  g.imageSmoothingEnabled = false;
  return { node, g };
}

const button = (label, onClick, { primary = false, disabled = false, data, aria } = {}) => el('button', {
  type: 'button', className: `pk-btn ${primary ? 'pk-btn-primary' : ''}`.trim(), disabled, dataset: data, 'aria-label': aria, onClick, text: label,
});
const title = (text, side) => el('h3', { className: 'pk-rs-title' }, [text, side ? el('span', { text: side }) : null]);

/** Runs `frame(t)` with t = 0 → 1; one last `frame(1)` always comes, unless the canvas has left the page. */
function animate(node, ms, frame) {
  return new Promise((resolve) => {
    if (still() || ms <= 0) {
      frame(1);
      resolve(true);
      return;
    }
    let from = null;
    const step = (now) => {
      from ??= now;
      if (!node.isConnected) {
        resolve(false);
        return;
      }
      const t = Math.min(1, Math.max(0, (now - from) / ms));
      frame(t);
      if (t < 1) requestAnimationFrame(step);
      else resolve(true);
    };
    requestAnimationFrame(step);
  });
}

export function createResortFeature(ctx) {
  const { db } = ctx;
  const dev = () => ctx.devOn() === true;
  const isGirl = () => ['f', 'female'].includes(String(ctx.rs().playerGender || '').toLowerCase());
  const save = () => {
    ctx.updateHeader();
    return ctx.persist();
  };

  function shell(name, heading, size, { money = true } = {}) {
    ensureStyle();
    const { backdrop, panel, body } = createModal({ name, title: heading, subtitle: RESORT_PLACE, size, onClose: ctx.closeModal });
    panel.classList.add('pk-rs');
    const purse = money ? el('span', { className: 'pk-pill pk-rs-money' }) : null;
    if (purse) panel.querySelector('.pk-close-btn').before(purse);
    const sync = () => { if (purse) purse.textContent = formatMoney(ctx.rs().money || 0); };
    sync();
    return { backdrop, panel, body, sync, notice: createNotice(panel) };
  }

  const poor = (price) => !dev() && Number(ctx.rs().money || 0) < price;

  /** Only the inside is redrawn, so the scroll and the scene stay. */
  function fill(box, nodes) {
    const active = document.activeElement;
    if (active && box.contains(active)) active.blur();
    keepScroll(box, () => box.replaceChildren(...nodes.filter(Boolean)));
  }

  function lockedModal(name, heading, reason) {
    const { backdrop, body } = shell(name, heading, 'pk-modal-sm', { money: false });
    body.append(el('div', { className: 'pk-note', dataset: { pkResort: 'lock' }, text: reason }));
    ctx.openModal(backdrop);
  }

  /* ---------------------------------------------------------------- 별장 */

  function openVilla() {
    const rs = ctx.rs();
    const lock = resortLock(rs, dev());
    if (lock) {
      lockedModal('villa', '별장', lock);
      return;
    }
    const welcome = claimVilla(rs);
    if (welcome) save();
    const ui = shell('villa', '별장', 'pk-modal-lg');
    const room = canvas(ROOM, 'pk-rs-scene', '별장 방');
    const guestsBox = el('div', { className: 'pk-rs-stack', dataset: { pkResort: 'guests' } });
    const shopBox = el('div', { className: 'pk-rs-stack' });
    ui.body.append(el('div', { className: 'pk-rs-villa' }, [
      el('div', { className: 'pk-rs-left' }, [el('div', { className: 'pk-rs-room' }, [room.node]), guestsBox]),
      shopBox,
    ]));

    let art = null;
    let guests = [];
    const said = new Map(); // guest id → line on screen

    /** `fade` = a piece on its way in (or out) with its opacity. */
    function drawRoom(fade = null) {
      const g = room.g;
      if (!art) return;
      g.drawImage(art, 0, 0, ROOM.w, ROOM.h, 0, 0, ROOM.w, ROOM.h);
      const placed = rs.resort.furniturePlaced;
      const person = (id, [x, y]) => {
        g.fillStyle = 'rgba(42, 20, 8, 0.24)';
        g.fillRect(x + 8, y + 28, 16, 3);
        g.drawImage(art, PEOPLE.indexOf(id) * 32, PEOPLE_Y, 32, 32, x, y, 32, 32);
      };
      const walkers = () => {
        guests.forEach((guest, i) => person(guest.id === 'partner' ? (isGirl() ? 'boy' : 'girl') : guest.id, GUEST_SPOTS[i]));
        person(isGirl() ? 'girl' : 'boy', HOME_SPOT);
      };
      for (const [id, [sx, sy, w, h, x, y]] of Object.entries(PIECES)) {
        if (id === 'chandelier') walkers(); // it hangs in front of everybody
        const moving = fade?.id === id;
        if (!placed.includes(id) && !moving) continue;
        g.globalAlpha = moving ? fade.alpha : 1;
        g.drawImage(art, sx, sy, w, h, x, y, w, h);
        g.globalAlpha = 1;
      }
    }

    function change(id, placed) {
      paint();
      // A newer change takes over the picture.
      const mine = {};
      room.move = mine;
      animate(room.node, 170, (t) => {
        if (room.move === mine) drawRoom(t < 1 ? { id, alpha: placed ? t : 1 - t } : null);
      });
    }

    function guestRow(guest) {
      const at = said.get(guest.id) ?? 0;
      return el('button', {
        type: 'button', className: 'pk-rs-row pk-rs-guest', dataset: { pkResortGuest: guest.id }, 'aria-label': `${withJosa(guest.nameKo, '과', '와')} 이야기하기`,
        onClick: () => {
          const res = guest.thanked ? null : thankGuest(db, rs, guest.id);
          // The first talk brings the gift, the next ones the other lines.
          said.set(guest.id, (at + 1) % guest.lines.length);
          if (res?.ok) {
            save();
            ui.sync();
            ui.notice(res.msg);
          } else if (res) ui.notice(res.reason, true);
          paint();
        },
      }, [
        makeImg(guest.sprite, '', { size: 56 }),
        el('span', { className: 'pk-rs-text' }, [
          el('strong', {}, [guest.nameKo, el('small', { text: guest.roleKo })]),
          el('span', { text: guest.lines[at % guest.lines.length] }),
        ]),
      ]);
    }

    function pieceIcon(id) {
      const [sx, sy, w, h] = PIECES[id];
      const size = 48;
      const k = Math.min(1, size / Math.max(w, h));
      // Backed by the full-size drawing; CSS brings a big piece down to the slot.
      const node = el('canvas', { width: w, height: h, 'aria-hidden': 'true', style: { width: `${Math.round(w * k)}px`, height: `${Math.round(h * k)}px` } });
      if (art) node.getContext('2d').drawImage(art, sx, sy, w, h, 0, 0, w, h);
      return node;
    }

    function pieceRow(item) {
      const owned = rs.resort.furnitureOwned.includes(item.id);
      const placed = rs.resort.furniturePlaced.includes(item.id);
      const short = poor(item.price);
      return el('div', { className: 'pk-rs-row', dataset: { pkFurniture: item.id, pkState: placed ? 'placed' : owned ? 'stored' : 'shop' } }, [
        pieceIcon(item.id),
        el('span', { className: 'pk-rs-text' }, [
          el('strong', { text: item.nameKo }),
          el('span', { className: 'pk-rs-small', text: placed ? '방에 놓여 있어요' : owned ? '보관 중' : formatMoney(item.price) }),
        ]),
        owned
          ? button(placed ? '빼기' : '놓기', () => {
            const res = toggleFurniture(rs, item.id);
            if (!res.ok) return;
            save();
            change(item.id, res.placed);
          }, { data: { pkFurnitureToggle: item.id }, aria: `${item.nameKo} ${placed ? '빼기' : '놓기'}` })
          : button(short ? '돈 부족' : '사기', () => {
            const res = buyFurniture(rs, item.id, { dev: dev() });
            if (!res.ok) {
              ui.notice(res.reason, true);
              return;
            }
            save();
            ui.sync();
            ui.notice(`${withJosa(item.nameKo, '을', '를')} 방에 놓았어요!`);
            change(item.id, true);
          }, { primary: !short, disabled: short, data: { pkFurnitureBuy: item.id }, aria: `${item.nameKo} ${formatMoney(item.price)}에 사기` }),
      ]);
    }

    function paint() {
      const day = rs.resort.guestDay;
      guests = todaysGuests(rs);
      if (day !== rs.resort.guestDay) said.clear();
      const placed = rs.resort.furniturePlaced.length;
      const next = GUEST_STEPS.find((n) => n > placed);
      fill(guestsBox, [
        title('오늘의 손님', next && guests.length ? `가구 ${next}개부터 ${guests.length + 1}명` : ''),
        ...(guests.length ? guests.map(guestRow)
          : [el('div', { className: 'pk-note', dataset: { pkResort: 'no-guest' }, text: '방이 비어 있어요. 가구를 하나라도 놓으면 손님이 찾아와요.' })]),
        dev() && guests.length ? button('오늘 손님 새로고침', () => {
          rerollGuests(rs);
          said.clear();
          save();
          paint();
          drawRoom();
        }, { data: { pkResort: 'reroll' } }) : null,
      ]);
      fill(shopBox, [
        title('가구', `${placed}개 놓음 · ${rs.resort.furnitureOwned.length}/${FURNITURE.length}`),
        el('div', { className: 'pk-rs-list' }, FURNITURE.map(pieceRow)),
      ]);
      room.node.setAttribute('aria-label', `별장 방. ${placed ? `놓인 가구: ${FURNITURE.filter((f) => rs.resort.furniturePlaced.includes(f.id)).map((f) => f.nameKo).join(', ')}` : '가구가 없어요'}`);
    }

    paint();
    ctx.openModal(ui.backdrop);
    if (todaysGuests(rs).length || welcome) ctx.persist();
    if (welcome) ui.notice('별장을 선물로 받았어요! 마음에 드는 가구로 꾸며 보세요.');
    sheet('villa').then((img) => {
      art = img;
      paint(); // the list icons come from the same picture
      drawRoom();
      room.node.dataset.ready = '1';
    }).catch(() => ui.notice('방 그림을 불러오지 못했어요.', true));
  }

  /* ---------------------------------------------------------------- 리본신디케이트 */

  function ribbonPic(id, k = 1) {
    const at = RIBBONS.findIndex((r) => r.id === id);
    return el('span', { className: 'pk-ribbon', 'aria-hidden': 'true', style: { backgroundPosition: `${-28 * at * k}px 0`, width: `${28 * k}px`, height: `${32 * k}px`, backgroundSize: `${28 * RIBBONS.length * k}px ${32 * k}px` } });
  }

  function closedSyndicate(entry) {
    const { backdrop, body } = shell('ribbon-syndicate', '리본신디케이트', 'pk-modal-sm', { money: false });
    const champion = ctx.rs().championCleared === true;
    body.append(el('div', { className: 'pk-rs-lock', dataset: { pkResort: 'lock' } }, [
      npcCard('trainers/lady.png', '안내원', champion ? '이곳은 리본을 단 포켓몬과 함께하는 분만 모시고 있어요.' : '이곳은 챔피언만 모시는 특별한 곳이에요.'),
      el('div', { className: 'pk-note', text: champion ? `지금 파티의 리본과 기념프린트: ${entry.count}개 · 1개부터 들어갈 수 있어요.` : entry.reason }),
      champion ? el('ul', {}, [
        el('li', { text: '챔피언 리본: 함께 전당에 등록한 포켓몬' }),
        el('li', { text: '노력 리본: 노력치 합계 510을 채운 포켓몬' }),
        el('li', { text: '기념프린트: 배틀프런티어 브레인에게 승리' }),
      ]) : null,
    ]));
    ctx.openModal(backdrop);
  }

  function npcCard(sprite, name, line) {
    const lineEl = el('strong', { className: 'pk-fac-line', text: line });
    const card = el('div', { className: 'pk-card-sub pk-fac-npc' }, [
      makeImg(sprite, '', { size: 56, cls: 'pk-fac-npc-img' }),
      el('div', { className: 'pk-fac-npc-text' }, [el('span', { className: 'pk-xs pk-muted', text: name }), lineEl]),
    ]);
    card.say = (t) => { lineEl.textContent = t; };
    return card;
  }

  function openSyndicate() {
    const rs = ctx.rs();
    const entry = syndicateEntry(rs, dev());
    if (!entry.ok) {
      closedSyndicate(entry);
      return;
    }
    const ui = shell('ribbon-syndicate', '리본신디케이트', 'pk-modal-md');
    const pane = el('div', { className: 'pk-rs-body' });
    ui.body.append(pane);
    let floor = 'shop';
    let pick = (rs.party || []).findIndex((m) => m && !m.isEgg);
    let bathing = false;
    const shopNpc = npcCard('trainers/lady.png', '리본 숍 점원', '어서 오세요. 소중한 포켓몬에게 어울리는 리본을 골라 드릴게요.');
    const spaNpc = npcCard('trainers/pokemoncenterlady.png', '스파 매니저', '따뜻한 물에서 푹 쉬고 가세요. 누가 먼저 들어올까요?');
    const bath = canvas(SPA, 'pk-rs-scene pk-rs-spa', '스파 욕조');
    bath.node.dataset.pkResort = 'bath';
    let bather = null;

    const tabs = () => el('div', { className: 'pk-tabs', role: 'tablist' }, [['shop', '1층 리본 숍'], ['spa', '2층 스파']].map(([id, label]) => el('button', {
      type: 'button', className: `pk-tab ${floor === id ? 'is-active' : ''}`, role: 'tab', 'aria-selected': String(floor === id), dataset: { pkFloor: id }, text: label,
      onClick: () => {
        if (bathing || floor === id) return;
        floor = id;
        paint();
        ui.body.scrollTop = 0;
      },
    })));

    function shopView() {
      const mon = rs.party[pick];
      return [
        shopNpc,
        el('div', { className: 'pk-rs-party' }, [facilityPartyPicker(db, rs, {
          selected: pick,
          check: (m) => (m.isEgg ? { ok: false, label: '알' } : { ok: true, label: `리본 ${ribbonsOf(rs, m).length}개` }),
          onPick: (i) => {
            pick = i;
            paint();
          },
        })]),
        el('div', { className: 'pk-rs-stack' }, RIBBON_SHOP.map((r) => {
          const has = Boolean(mon?.ribbons?.includes(r.id));
          const short = poor(r.price);
          return el('div', { className: 'pk-rs-row', dataset: { pkRibbon: r.id } }, [
            ribbonPic(r.id),
            el('span', { className: 'pk-rs-text' }, [el('strong', { text: r.nameKo }), el('span', { className: 'pk-rs-small', text: `${formatMoney(r.price)} · ${r.descKo}` })]),
            button(has ? '달았어요' : short ? '돈 부족' : '사기', () => {
              const res = buyRibbon(rs, pick, r.id, { dev: dev() });
              if (!res.ok) {
                ui.notice(res.reason, true);
                return;
              }
              save();
              ui.sync();
              shopNpc.say('어머, 정말 잘 어울려요! 눈을 뗄 수가 없네요.');
              ui.notice(`${monName(db, res.mon)}에게 ${withJosa(r.nameKo, '을', '를')} 달아 주었어요!`);
              paint();
            }, { primary: !has && !short, disabled: !mon || has || short, data: { pkRibbonBuy: r.id }, aria: `${r.nameKo} ${formatMoney(r.price)}에 사기` }),
          ]);
        })),
      ];
    }

    async function drawBath() {
      const g = bath.g;
      let art;
      try {
        art = await sheet('spa');
      } catch {
        ui.notice('스파 그림을 불러오지 못했어요.', true);
        return null;
      }
      return (t = 1) => {
        g.clearRect(0, 0, SPA.w, SPA.h);
        g.drawImage(art, 0, 0, SPA.w, SPA.h, 0, 0, SPA.w, SPA.h);
        if (bather) {
          const bob = t < 1 ? Math.round(Math.sin(t * Math.PI * 6)) : 0;
          const drop = Math.round((1 - Math.min(1, t * 5)) * -14);
          g.drawImage(bather.img, bather.x, bather.y + bob + drop);
          g.drawImage(art, 0, SPA.h, SPA.w, SPA.h, 0, 0, SPA.w, SPA.h);
        }
        if (t >= 1) return;
        for (let i = 0; i < 7; i += 1) {
          const p = (t * 1.6 + i / 7) % 1;
          g.globalAlpha = Math.sin(p * Math.PI) * 0.5 * Math.min(1, (1 - t) * 4);
          g.fillStyle = '#ffffff';
          const x = Math.round(64 + i * 18 + Math.sin(p * 5 + i) * 4);
          const y = Math.round(88 - p * 62);
          const r = 4 + Math.round(p * 4);
          g.fillRect(x - r, y - 1, r * 2, 3);
          g.fillRect(x - r + 2, y - 3, r * 2 - 4, 7);
        }
        g.globalAlpha = 1;
      };
    }

    /** The battle sprite with its feet under water. */
    async function putInBath(mon) {
      const img = monSprite(db, mon, 'front', 80);
      await img.decode();
      const probe = document.createElement('canvas');
      probe.width = img.naturalWidth;
      probe.height = img.naturalHeight;
      const g = probe.getContext('2d', { willReadFrequently: true });
      g.drawImage(img, 0, 0);
      const px = g.getImageData(0, 0, probe.width, probe.height).data;
      let bottom = probe.height;
      while (bottom > 1 && !px.subarray((bottom - 1) * probe.width * 4, bottom * probe.width * 4).some((v, i) => i % 4 === 3 && v > 40)) bottom -= 1;
      bather = { img: probe, x: Math.round((SPA.w - probe.width) / 2), y: 110 - bottom };
    }

    async function bathe(i) {
      if (bathing) return;
      const mon = rs.party[i];
      const res = useSpa(rs, i, { dev: dev() });
      if (!res.ok) {
        ui.notice(res.reason, true);
        return;
      }
      bathing = true;
      save();
      paint();
      spaNpc.say(`${withJosa(monName(db, mon), '이', '가')} 눈을 감고 느긋하게 쉬고 있어요…`);
      try {
        await putInBath(mon);
        const draw = await drawBath();
        if (draw) await animate(bath.node, 1700, draw);
      } catch {
        // The picture is only decoration: the friendship is already saved.
      }
      bathing = false;
      if (!ui.backdrop.isConnected) return;
      spaNpc.say(`${withJosa(monName(db, mon), '이', '가')} 보송보송해졌어요! 기분이 아주 좋아 보이네요.`);
      ui.notice(`${monName(db, mon)}의 친밀도가 ${res.gained} 올랐어요!`);
      paint();
    }

    function spaView() {
      const spa = spaState(rs, { dev: dev() });
      return [
        spaNpc,
        bath.node,
        el('p', { className: 'pk-rs-small', dataset: { pkResort: 'spa-state' }, text: spa.ready
          ? `한 마리의 친밀도가 ${SPA_FRIENDSHIP} 올라요. 하루에 한 번 쓸 수 있어요.`
          : `다음 스파는 내일, 또는 배틀 ${spa.left}번을 더 치르면 열려요.` }),
        el('div', { className: 'pk-rs-party' }, [facilityPartyPicker(db, rs, {
          check: (m) => (m.isEgg ? { ok: false, label: '알' }
            : { ok: spa.ready && !bathing && Number(m.happiness ?? 70) < 255, label: `친밀도 ${Math.min(255, Number(m.happiness ?? 70))}` }),
          onPick: bathe,
        })]),
      ];
    }

    function paint() {
      fill(pane, [tabs(), ...(floor === 'shop' ? shopView() : spaView())]);
      if (floor === 'spa' && !bathing) drawBath().then((draw) => { if (!bathing) draw?.(1); });
    }

    paint();
    ctx.openModal(ui.backdrop);
  }

  /* ---------------------------------------------------------------- 연못 */

  let lastLine = '';

  function openPond() {
    const rs = ctx.rs();
    const lock = resortLock(rs, dev());
    if (lock) {
      lockedModal('resort-pond', '연못 낚시', lock);
      return;
    }
    const ui = shell('resort-pond', '연못 낚시', 'pk-modal-md', { money: false });
    const pond = canvas(POND, 'pk-rs-scene pk-rs-pond', '리조트에리어 연못');
    const line = el('p', { className: 'pk-rs-line', 'aria-live': 'polite', dataset: { pkResort: 'pond-line' } });
    const acts = el('div', { className: 'pk-rs-acts' });
    ui.body.append(el('div', { className: 'pk-rs-body' }, [pond.node, line, acts]));
    let art = null;
    let casting = false;
    line.textContent = lastLine || (rs.resort.hooked ? '낚싯줄 끝에 무언가 걸려 있어요!'
      : `${Number(rs.bag?.['super-rod']) > 0 ? '대단한낚싯대를 던져 볼까요?' : '대단한낚싯대를 빌려드려요.'} Lv.100 잉어킹을 봤다는 소문도 있어요.`);
    lastLine = '';

    /** `frame` 0–3 = rod out … rod up; `float` = where the float is (null = line in hand). */
    function draw(frame = 3, float = null, bite = false) {
      if (!art) return;
      const g = pond.g;
      const [x, y] = ANGLER;
      g.drawImage(art, 0, 0, POND.w, POND.h, 0, 0, POND.w, POND.h);
      if (float) {
        const [fx, fy] = float;
        g.fillStyle = 'rgba(255, 255, 255, 0.75)';
        const x0 = x + 30;
        const y0 = y + 14;
        for (let i = 0; i <= 24; i += 1) {
          const t = i / 24;
          g.fillRect(Math.round(x0 + (fx - x0) * t), Math.round(y0 + (fy - y0) * t + Math.sin(t * Math.PI) * (bite ? 0 : 5)), 1, 1);
        }
        g.fillStyle = 'rgba(212, 242, 252, 0.9)';
        g.fillRect(fx - 5, fy + 4, 11, 1);
        g.fillStyle = '#26202e';
        g.fillRect(fx - 2, fy - 3, 5, 7);
        g.fillStyle = '#e8504c';
        g.fillRect(fx - 1, fy - 2, 3, 3);
        g.fillStyle = '#ffffff';
        g.fillRect(fx - 1, fy + 1, 3, 2);
      }
      g.drawImage(art, frame * 32, POND.h + (isGirl() ? 32 : 0), 32, 32, x, y, 32, 32);
      if (!bite) return;
      g.fillStyle = '#26202e';
      g.fillRect(x + 10, y - 17, 12, 16);
      g.fillStyle = '#ffffff';
      g.fillRect(x + 11, y - 16, 10, 14);
      g.fillStyle = '#e8504c';
      g.fillRect(x + 15, y - 14, 2, 6);
      g.fillRect(x + 15, y - 6, 2, 2);
    }

    const canFight = () => (rs.party || []).some((m) => m && !m.isEgg && m.hp > 0);

    async function cast(legend = false) {
      if (casting || ctx.isBusy()) return;
      if (!canFight()) {
        ui.notice('싸울 수 있는 포켓몬이 없어요.', true);
        return;
      }
      casting = true;
      const waiting = Boolean(rs.resort.hooked) && !legend;
      const mon = castLine(db, rs, { legend });
      await ctx.persist(); // decided and saved before anything is shown
      paint();
      line.textContent = waiting ? '낚싯대를 힘껏 당겨요!' : '찌를 바라보며 기다려요…';
      if (!waiting) {
        await animate(pond.node, 360, (t) => draw(t < 0.35 ? 3 : t < 0.65 ? 1 : 0, t < 0.45 ? null
          : [Math.round(180 + (FLOAT[0] - 180) * (t - 0.45) / 0.55), Math.round(FLOAT[1] - Math.sin((t - 0.45) / 0.55 * Math.PI) * 26)]));
        await animate(pond.node, 1100, (t) => draw(0, [FLOAT[0], FLOAT[1] + (Math.sin(t * Math.PI * 5) > 0 ? 1 : 0)]));
      }
      if (ui.backdrop.isConnected) line.textContent = isLegendKarp(mon) ? '낚싯대가 부러질 듯이 휘었어요!' : '물었다!';
      await animate(pond.node, 620, (t) => draw(t < 0.7 ? 1 : 3, [FLOAT[0], FLOAT[1] + (Math.floor(t * 12) % 2 ? 4 : 2)], true));
      casting = false;
      // Closed meanwhile: it stays on the hook.
      if (!ui.backdrop.isConnected || ctx.isBusy()) return;
      fight(mon);
    }

    function fight(mon) {
      ctx.closeModal();
      ctx.startBattle({
        kind: 'wild',
        wildMon: mon,
        catchable: true,
        special: { kind: 'resort' },
        stageId: null,
        bg: 'bg/water_day.png',
        enemyGround: 'grounds/water_enemy_day.png',
        playerGround: 'grounds/water_player_day.png',
      }, { introText: isLegendKarp(mon)
        ? '물기둥이 치솟았다! 전설로만 듣던 Lv.100 잉어킹이 나타났다!'
        : `낚아 올린 야생 ${withJosa(mon.nickname, '이', '가')} 나타났다!` });
      if (rs.activeBattle?.special?.kind === 'resort') landFish(rs);
      ctx.persist();
    }

    function paint() {
      acts.replaceChildren(...[
        button(casting ? '낚는 중…' : rs.resort.hooked ? '낚아 올리기' : '낚싯대 던지기', () => cast(), { primary: true, disabled: casting, data: { pkResort: 'cast' } }),
        dev() ? button('Lv.100 잉어킹 테스트', () => cast(true), { disabled: casting, data: { pkResort: 'cast-100' } }) : null,
      ].filter(Boolean));
    }

    paint();
    ctx.openModal(ui.backdrop);
    sheet('pond').then((img) => {
      art = img;
      if (!casting) draw(3);
      pond.node.dataset.ready = '1';
    }).catch(() => ui.notice('연못 그림을 불러오지 못했어요.', true));
  }

  return {
    kind: 'resort',
    facilities: ['villa', 'ribbon_syndicate', 'resort_pond'],
    open(id) {
      if (id === 'villa') openVilla();
      else if (id === 'ribbon_syndicate') openSyndicate();
      else openPond();
    },
    battleEnd: countSpaBattles,
    afterBattle(outcome, battle) {
      const name = battle.enemySide.team[0]?.nickname || '포켓몬';
      lastLine = outcome === 'caught' ? `${withJosa(name, '을', '를')} 잡았어요! 한 번 더 던져 볼까요?`
        : outcome === 'win' ? `${withJosa(name, '이', '가')} 연못으로 돌아갔어요. 한 번 더 던져 볼까요?`
          : outcome === 'ran' ? '연못이 다시 잔잔해졌어요. 한 번 더 던져 볼까요?' : '';
    },
    resumeView() {
      ctx.renderCurrentView();
      openPond();
      return true;
    },
  };
}
