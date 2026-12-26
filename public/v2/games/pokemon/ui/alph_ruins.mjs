/** The ruins: the four tablets, what wakes below them, the hidden rooms, the laboratory with its notebook, and the rocks outside (engine/alph_ruins.mjs). */
import {
  ALL_LETTERS, ALPH_KIND, alphOf, boardOf, CELLS, FIRST_LETTERS, isHome, labNews, marksAwake, meetUnown, movePiece, noteLetters, openLetters,
  openSecret, resetBoard, roomLock, roomOf, secretItems, secretReady, skipPuzzle, smashRock, solveRoom, takeNews, takeSecretItem, turnPiece,
} from '../engine/alph_ruins.mjs';
import { itemNameKo } from '../engine/item_sources.mjs';
import { withJosa } from '../engine/josa.mjs';
import { costTag, payPoints } from '../engine/points.mjs';
import { hasHM } from '../engine/region.mjs';
import { FOSSIL_SPECIES, getStage, restoreFossil } from '../engine/story.mjs';
import { gateOpen } from '../engine/town_services.mjs';
import { wildIntroKo } from '../engine/wild.mjs';
import { alphCss } from './alph_ruins_style.mjs';
import { assetUrl } from './assets.mjs';
import { el, getItem, getSpecies, itemImg, makeImg, monName, monSprite } from './menus.mjs';
import { attachDrag } from './menu_kit.mjs';
import { facAsk, facGot, facModal } from './pt_fac.mjs';
import { ptButton, ptSay } from './pt_kit.mjs';
import { facilityData } from './town_services.mjs';

const RUINS = 'alph_ruins';
const LAB = 'alph_lab';
const ROCKS = 'alph_rocks';
const UNDO_MAX = 60;

function ensureStyle(cfg) {
  if (document.getElementById('pk-alph-style')) return;
  const style = document.createElement('style');
  style.id = 'pk-alph-style';
  style.textContent = alphCss({ frame: assetUrl(cfg.frame), buttons: assetUrl(cfg.buttons) });
  document.head.appendChild(style);
}

export function createAlphRuinsFeature(ctx) {
  const { db } = ctx;
  const all = () => facilityData(ctx);
  const cfgNow = () => all()?.alphRuins || null;
  const open = (key) => gateOpen(all(), ctx.rs(), key);
  const saved = () => {
    ctx.persist();
    ctx.updateHeader();
  };
  const leave = () => {
    ctx.closeModal();
    if (!ctx.isBusy()) ctx.renderCurrentView({ instant: true });
  };
  let busy = false;

  /** The one window of the ruins. Returns `{ body, say(text), backdrop }`. */
  function windowOf({ title, line, back, wide = false, nodes = [] }) {
    const cfg = cfgNow();
    ensureStyle(cfg);
    const say = ptSay(line, { dataset: { pkAlphSay: '1' } });
    const { backdrop } = facModal({
      cls: 'pk-alph', name: 'alph', title, subtitle: cfg.placeKo, size: wide ? 'pk-modal-md' : 'pk-modal-sm', onClose: back || leave,
      bodyChildren: [el('div', { className: 'pk-alph-stack' }, [say, ...nodes.filter(Boolean)])],
    });
    return { backdrop, say: (text) => { say.firstChild.textContent = text; } };
  }
  /** Lines one after another, then `then()`. */
  function tell(title, lines, then, extra = []) {
    let at = 0;
    const button = ptButton('다음', { tone: 'main', dataset: { pkAlph: 'next' }, onClick: () => {
      at += 1;
      if (at >= lines.length) then();
      else win.say(lines[at]);
    } });
    const win = windowOf({ title, line: lines[0], back: then, nodes: [...extra, el('div', { className: 'pk-fx-acts' }, [button])] });
    ctx.openModal(win.backdrop);
  }

  /* ---------------- chambers ---------------- */

  function openHub() {
    const cfg = cfgNow();
    const rs = ctx.rs();
    const s = alphOf(rs);
    const marks = marksAwake(cfg, rs);
    const win = windowOf({
      title: '알프의 유적',
      line: s.solved.length ? '석실마다 옛날 포켓몬의 석판이 있다. 석판을 맞춘 방의 지하에서 안농의 기척이 느껴진다...' : cfg.lines.guide.slice(0, 2).join(' '),
      nodes: [
        el('div', { className: 'pk-alph-rooms' }, cfg.rooms.map((room) => {
          const lock = roomLock(db, rs, room);
          const done = s.solved.includes(room.id);
          const sp = getSpecies(db, room.key);
          return el('button', {
            type: 'button', className: 'pk-alph-room', disabled: Boolean(lock), dataset: { pkChamber: room.id, pkChamberState: lock ? 'locked' : done ? 'solved' : 'open' }, onClick: () => openRoom(room.id),
          }, [
            makeImg(sp.sprites?.box || `pokemon/box/${room.key}.png`, '', { pixel: true }),
            el('strong', { text: `${room.nameKo} 석실` }),
            el('small', { text: lock || (done ? `안농 ${room.letters.length}글자${s.rooms.includes(room.id) ? ' · 숨은 방 열림' : ''}` : '석판이 흩어져 있어요') }),
          ]);
        })),
        marks ? ptButton('입구 방에서 안농을 찾는다', { tone: 'main', cls: 'pk-fx-wide', dataset: { pkAlph: 'entrance' }, onClick: () => meet(true) }) : null,
        s.pages ? ptButton(`안농노트 · ${s.letters.length}/${ALL_LETTERS}종`, { cls: 'pk-fx-wide', dataset: { pkAlph: 'note' }, onClick: () => openNote(1, openHub) }) : null,
      ],
    });
    ctx.openModal(win.backdrop);
  }

  function meet(entrance = false) {
    if (ctx.isBusy()) return;
    const rs = ctx.rs();
    if (!(rs.party || []).some((m) => m && !m.isEgg && m.hp > 0)) {
      ctx.toast('싸울 수 있는 포켓몬이 없어요.');
      return;
    }
    const opts = meetUnown(db, cfgNow(), rs, { entrance });
    if (!opts) return;
    ctx.closeModal();
    ctx.startBattle(opts, { introText: wildIntroKo({ mon: opts.wildMon }) || `앗! 야생 ${withJosa(opts.wildMon.nickname, '이', '가')} 나타났다!` });
  }

  const openRoom = (id) => (alphOf(ctx.rs()).solved.includes(id) ? openBelow(id) : openPuzzle(id));

  /* ---------------- the tablet ---------------- */

  function openPuzzle(id) {
    const cfg = cfgNow();
    const rs = ctx.rs();
    const room = roomOf(cfg, id);
    const strip = assetUrl(room.image);
    let board = boardOf(rs, id);
    let picked = null; // the piece in hand
    let past = [];
    const boardEl = el('div', { className: 'pk-alph-board', role: 'group', 'aria-label': `${room.nameKo} 석판` });
    const tools = el('div', { className: 'pk-alph-tools' });
    const face = (n, cls = '') => el('i', { className: cls, 'aria-hidden': 'true', style: { backgroundImage: `url("${strip}")`, backgroundPosition: `0 ${(n / 15) * 100}%`, transform: `rotate(${board.turns[n] * 90}deg)` } });
    const pieceKo = (n) => `${room.nameKo} 석판 ${n + 1}번 조각${board.turns[n] ? `, 오른쪽으로 ${board.turns[n] * 90}도` : ''}${board.fixed.includes(n) ? ', 제자리' : ''}`;
    const free = ctx.devOn() ? 0 : cfg.skipCost;

    const paint = (focus = null) => {
      boardEl.replaceChildren(...Array.from({ length: CELLS }, (_, cell) => {
        const n = board.cells[cell];
        const fixed = n != null && board.fixed.includes(n);
        return el('div', { className: `pk-alph-cell ${isHome(cell) ? 'is-home' : ''} ${n == null && picked != null ? 'can-drop' : ''}`, dataset: { pkTileCell: cell, pkDropArea: cell } }, [
          n == null
            ? el('button', { type: 'button', tabIndex: picked == null ? -1 : 0, 'aria-label': `빈칸 ${Math.floor(cell / 6) + 1}줄 ${(cell % 6) + 1}칸`, onClick: () => put(cell) })
            : el('button', {
              type: 'button', className: `pk-alph-tile ${fixed ? 'is-fixed' : ''}`, 'aria-label': pieceKo(n), 'aria-pressed': String(picked === n), 'aria-disabled': fixed ? 'true' : null,
              dataset: { pkTile: n, pkTurn: board.turns[n], ...(fixed ? {} : { pkDrag: n }) }, onClick: () => press(n),
            }, [face(n)]),
        ]);
      }));
      tools.replaceChildren(
        tool('turn', '돌리기', picked == null, () => press(picked)),
        tool('undo', '되돌리기', !past.length, undo),
        tool('reset', '처음부터', !board.moves, () => { board = resetBoard(rs, id); picked = null; past = []; saved(); paint(); }),
      );
      if (focus != null) boardEl.querySelector(`[data-pk-tile="${focus}"]`)?.focus({ preventScroll: true });
    };
    const tool = (name, label, disabled, onClick) => el('button', { type: 'button', className: 'pk-alph-tool', disabled, dataset: { pkAlph: name }, text: label, onClick });
    const keep = () => { past = [...past, structuredClone(board)].slice(-UNDO_MAX); };
    const changed = (n) => {
      if (solveRoom(rs, id)) {
        saved();
        fall(room);
        return;
      }
      ctx.persist();
      paint(n);
    };
    function press(n) {
      if (n == null || board.fixed.includes(n)) return;
      if (picked !== n) {
        picked = n;
        paint(n);
        return;
      }
      keep();
      turnPiece(board, n);
      changed(n);
    }
    function move(n, cell) {
      keep();
      if (movePiece(board, board.cells.indexOf(n), cell)) {
        picked = n;
        changed(n);
        return true;
      }
      past.pop();
      return false;
    }
    function put(cell) {
      if (picked != null) move(picked, cell);
    }
    function undo() {
      const last = past.pop();
      if (!last) return;
      Object.assign(board, last);
      ctx.persist();
      paint(picked);
    }

    const win = windowOf({
      title: `${room.nameKo} 석실`,
      line: `조각을 고른 뒤 빈칸을 누르면 옮기고, 한 번 더 누르면 돌아가요. 가운데에 ${withJosa(room.nameKo, '이', '가')} 나타나게 맞춰 보세요.`,
      back: openHub,
      wide: true,
      nodes: [
        el('div', { className: 'pk-alph-wall' }, [boardEl]),
        tools,
        ptButton(`연구원에게 부탁한다 · ${free} P`, { cls: 'pk-fx-wide', dataset: { pkAlph: 'skip' }, onClick: () => askSkip(room, free) }),
      ],
    });
    attachDrag(win.backdrop, {
      begin: (node) => {
        const n = Number(node.dataset.pkDrag);
        return { data: n, ghost: [face(n, 'pk-alph-ghost')] };
      },
      accepts: (n, area) => board.cells[Number(area.dataset.pkDropArea)] == null,
      drop: (n, area) => move(n, Number(area.dataset.pkDropArea)),
    });
    paint();
    ctx.persist(); // the pieces lie as they were dealt, also after a reload
    ctx.openModal(win.backdrop);
  }

  function askSkip(room, cost) {
    const { backdrop } = facAsk({
      name: 'alph',
      title: `${room.nameKo} 석실`,
      say: `학습 포인트 ${cost} P를 내면 연구원이 이 석판을 바로 맞춰 줘요. 부탁할까요?`,
      rows: [
        ['부탁한다', { dataset: { pkAlph: 'skip-yes' }, onClick: async () => {
          if (busy) return;
          busy = true;
          try {
            const rs = ctx.rs();
            if (alphOf(rs).solved.includes(room.id)) return;
            const paid = await payPoints(rs, ctx.api, cost, { reasonKo: '알프의 유적 석판', whatKo: '연구원에게 부탁하려면', devMode: ctx.devOn() });
            if (!paid.ok) {
              ctx.toast(paid.msg);
              openPuzzle(room.id);
              return;
            }
            skipPuzzle(rs, room.id);
            await ctx.persist();
            ctx.updateHeader();
            fall(room);
          } finally {
            busy = false;
          }
        } }],
        ['직접 맞춘다', { dataset: { pkAlph: 'skip-no' }, onClick: () => openPuzzle(room.id) }],
      ],
      onClose: () => openPuzzle(room.id),
    });
    ctx.openModal(backdrop);
  }

  function fall(room) {
    const cfg = cfgNow();
    const s = alphOf(ctx.rs());
    const sp = getSpecies(db, room.key);
    tell(`${room.nameKo} 석실`, [...cfg.lines.fall, ...(s.solved.length === 1 ? ['연구소에 이 일을 알려 주면 좋을 것 같다.'] : [])], () => openBelow(room.id), [
      facGot([makeImg(sp.sprites?.front || `pokemon/front/${room.key}.png`, '', { size: 80, pixel: true })], `${room.nameKo} 석판을 맞췄다!`),
    ]);
  }

  /* ---------------- below the tablet ---------------- */

  function openBelow(id, line = '') {
    const cfg = cfgNow();
    const rs = ctx.rs();
    const room = roomOf(cfg, id);
    const s = alphOf(rs);
    const secret = s.rooms.includes(id);
    const ready = secretReady(rs, room, open);
    const win = windowOf({
      title: `${room.nameKo} 석실 지하`,
      line: line || cfg.lines.statue[0],
      back: openHub,
      nodes: [
        ptButton('안농을 찾는다', { tone: 'main', cls: 'pk-fx-wide', dataset: { pkAlph: 'meet' }, onClick: () => meet() }),
        el('p', { className: 'pk-fx-note', text: `지금 깨어 있는 글자 ${openLetters(cfg, rs).length}종 · 잡은 글자 ${s.letters.length}종` }),
        secret ? el('div', { className: 'pk-alph-list', 'aria-label': '숨은 방의 도구' }, secretItems(rs, room).map(({ slug, taken }) => el('div', { className: taken ? 'is-gone' : '', dataset: { pkAlphItem: slug } }, [
          itemImg(getItem(db, slug), 30), el('span', { text: itemNameKo(db, slug) }),
          taken ? el('small', { text: '주웠어요' }) : ptButton('줍는다', { dataset: { pkAlph: 'take', pkAlphTake: slug }, onClick: () => {
            const res = takeSecretItem(rs, room, slug);
            if (res.ok) saved();
            openBelow(id, res.ok ? `${withJosa(itemNameKo(db, slug), '을', '를')} 주웠다!` : res.reason);
          } }),
        ]))) : el('div', { className: 'pk-alph-list' }, [el('div', {}, [
          el('span', { text: room.secret.hintKo }),
          ptButton(ready ? room.secret.buttonKo : '벽을 살핀다', { tone: ready ? 'main' : '', dataset: { pkAlph: 'wall' }, onClick: () => {
            const res = openSecret(rs, room, open);
            if (res.ok) saved();
            openBelow(id, res.ok ? '벽이 소리를 내며 움직였다! 숨은 방이 나타났다!' : res.reason);
          } }),
        ])]),
      ],
    });
    ctx.openModal(win.backdrop);
  }

  /* ---------------- laboratory ---------------- */

  function openLab(line = '', got = null) {
    const cfg = cfgNow();
    const rs = ctx.rs();
    if (noteLetters(cfg, rs).length) saved();
    const s = alphOf(rs);
    const news = labNews(cfg, rs);
    const fossils = Object.keys(FOSSIL_SPECIES).filter((slug) => rs.bag?.[slug] > 0);
    const next = cfg.pages.find((p) => p.page === s.pages + 1);
    const wants = next?.need.rooms ? `숨은 방 ${s.rooms.length}/${next.need.rooms}곳` : next ? `안농 ${s.letters.length}/${next.need.letters}종` : '';
    const win = windowOf({
      title: '알프의 유적 연구소',
      line: line || (news ? '아! 마침 잘 오셨어요! 드릴 말씀이 있어요!' : s.pages >= 9 ? cfg.lines.thanks.join(' ') : s.pages ? cfg.lines.idle.join(' ') : cfg.lines.lab.join(' ')),
      nodes: [
        got,
        news ? ptButton('연구원의 이야기를 듣는다', { tone: 'main', cls: 'pk-fx-wide', dataset: { pkAlph: 'news' }, onClick: hearNews }) : null,
        s.pages ? ptButton(`안농노트를 본다 · ${s.letters.length}/${ALL_LETTERS}종`, { cls: 'pk-fx-wide', dataset: { pkAlph: 'note' }, onClick: () => openNote(1, () => openLab()) }) : null,
        s.pages && !news && wants ? el('p', { className: 'pk-fx-note', text: `다음 기록까지 ${wants}` }) : null,
        el('p', { className: 'pk-fx-note', text: fossils.length ? cfg.lines.fossil[0] : '유적 바깥의 바위를 깨면 화석이 나오기도 해요. 가져오면 옛날 포켓몬으로 되살려 드려요.' }),
        fossils.length ? el('div', { className: 'pk-alph-list' }, fossils.map((slug) => el('div', { dataset: { pkFossil: slug } }, [
          itemImg(getItem(db, slug), 30),
          el('span', { text: `${itemNameKo(db, slug)} ×${rs.bag[slug]} · ${getSpecies(db, FOSSIL_SPECIES[slug]).nameKo}${costTag(ctx.priceOf('field'))}` }),
          ptButton('되살린다', { tone: 'main', dataset: { pkFossilRestore: slug }, onClick: () => revive(slug) }),
        ]))) : null,
      ],
    });
    ctx.openModal(win.backdrop);
  }

  async function revive(slug) {
    const { placeKo } = cfgNow();
    const res = await ctx.payFor({
      cost: ctx.priceOf('field'), reasonKo: '포켓몬 화석 복원', whatKo: '화석을 되살리려면',
      run: (r) => restoreFossil(db, r, slug, (key, level, opts) => ctx.makeMon(key, level, { ...opts, metLocation: `${placeKo} 연구소` })),
    });
    if (!res) return;
    if (res.ok) saved();
    openLab(res.ok ? `${res.msg}${res.destination === 'box' ? ' 지닌 포켓몬이 가득 차서 PC로 보냈어요.' : ''}` : res.reason,
      res.ok ? facGot([monSprite(db, res.mon, 'front', 80)], `${monName(db, res.mon)} Lv.${res.mon.level}`, { dataset: { pkFossilDone: res.mon.key } }) : null);
  }

  function hearNews() {
    const cfg = cfgNow();
    const rs = ctx.rs();
    const res = takeNews(cfg, rs);
    if (!res.ok) {
      openLab(res.reason);
      return;
    }
    saved();
    const { reward } = res;
    const lines = res.kind === 'note' ? cfg.lines.note : [...(res.page.say.length ? res.page.say : ['작은 방의 석판에 적혀 있던 문자를 노트에 옮겨 적었어요!', '다시 한 번 유적을 조사할 필요가 있을 것 같아요. 입구 방에서 뭔가의 기미가 느껴진다고 해요!']), '안농노트에 기록했다!'];
    tell('알프의 유적 연구소', lines, () => openLab(cfg.lines.again[0], reward ? facGot([itemImg(getItem(db, reward.slug), 40)], `${withJosa(itemNameKo(db, reward.slug), '을', '를')} ${reward.qty > 1 ? `${reward.qty}개 ` : ''}받았다!`) : null));
  }

  /* ---------------- notebook ---------------- */

  const unown = (look, size) => monSprite(db, { key: cfgNow().unownKey, look: look || undefined, nickname: '안농' }, 'front', size);
  /** Three lines of Roman letters are written in Unown. */
  const spelled = (text) => el('div', { className: 'pk-alph-word', role: 'img', 'aria-label': text }, text.split(/\s+/).map((word) => el('span', {}, [...word].map((c) => unown(c === 'A' ? '' : c.toLowerCase(), 32)))));

  function openNote(page, back) {
    const cfg = cfgNow();
    const rs = ctx.rs();
    const s = alphOf(rs);
    const last = Math.max(3, s.pages);
    const letters = cfg.letters.slice((page - 1) * 10, page * 10);
    const body = page <= 3
      ? [el('h3', { text: page === 1 ? `안농의 수 · 현재 ${s.letters.length}종류` : '안농노트' }), el('ul', { className: 'pk-alph-letters' }, letters.filter((l) => cfg.letters.indexOf(l) < FIRST_LETTERS || s.pages >= 7 || s.letters.includes(l.look)).map((l) => {
        const has = s.letters.includes(l.look);
        return el('li', { className: has ? '' : 'is-unknown', dataset: { pkUnown: l.look, pkUnownHas: has ? '1' : '0' }, 'aria-label': has ? `${l.ko}, ${l.word}` : `${l.ko}, 아직 못 잡음` }, [has ? unown(l.look, 40) : el('b', { text: '?' }), el('span', { text: has ? l.word : l.ko })]);
      }))]
      : cfg.pages.find((p) => p.page === page).texts.map((t) => (/^[A-Z\s]+$/.test(t) ? spelled(t) : el('p', { text: t })));
    const go = (to) => ptButton(to > page ? '다음 쪽' : '앞 쪽', { disabled: to < 1 || to > last, dataset: { pkAlph: to > page ? 'page-next' : 'page-back' }, onClick: () => openNote(to, back) });
    const win = windowOf({
      title: '안농노트',
      line: page === 9 && s.letters.length >= ALL_LETTERS ? '28종 모두! 안농노트가 완성되었다!' : `${page}/${last}쪽`,
      back,
      nodes: [el('div', { className: 'pk-alph-page', dataset: { pkUnownPage: page } }, body), el('div', { className: 'pk-alph-turn' }, [go(page - 1), go(page + 1)])],
    });
    ctx.openModal(win.backdrop);
  }

  /* ---------------- rocks ---------------- */

  async function smash() {
    if (ctx.isBusy() || busy) return;
    const cfg = cfgNow();
    const rs = ctx.rs();
    if (!(rs.party || []).some((m) => m && !m.isEgg && m.hp > 0)) {
      ctx.toast('싸울 수 있는 포켓몬이 없어요.');
      return;
    }
    busy = true;
    try {
      const paid = await payPoints(rs, ctx.api, cfg.smashCost, { reasonKo: '바위깨기', whatKo: '바위를 깨려면', devMode: ctx.devOn() });
      if (!paid.ok) {
        ctx.toast(paid.msg);
        return;
      }
      const res = smashRock(db, cfg, rs, getStage(db, rs.stageId));
      if (res.opts) {
        ctx.startBattle(res.opts, { introText: `바위 틈에서 야생 ${withJosa(res.mon.nickname, '이', '가')} 튀어나왔다!` });
        return;
      }
      await ctx.persist();
      ctx.updateHeader();
      ctx.announce(res.item ? `부서진 바위 속에서 ${withJosa(itemNameKo(db, res.item), '을', '를')} 찾았다! 유적 연구소에 가져가 보자.` : '바위를 부쉈다! 하지만 아무것도 나오지 않았다.');
    } finally {
      busy = false;
    }
  }

  return {
    kind: ALPH_KIND,
    facilities: [RUINS, LAB, ROCKS],
    open(id) {
      if (ctx.isBusy() || !cfgNow()) return;
      if (id === LAB) openLab();
      else if (id === ROCKS) smash();
      else openHub();
    },
    quick(rs) {
      const cfg = cfgNow();
      if (!cfg || rs.currentFlyId || rs.stageId !== cfg.stageId) return [];
      const news = labNews(cfg, rs);
      return [
        { id: RUINS, label: '유적의 석실', sub: '석판 맞추기 · 안농' },
        { id: LAB, label: `유적 연구소${news ? ' · 새 소식' : ''}`, sub: '안농노트 · 화석' },
        ...(hasHM(rs, cfg.smash.hm, db) ? [{ id: ROCKS, label: '바위를 깬다', sub: ctx.devOn() ? '화석 찾기' : `화석 찾기 · ${cfg.smashCost} P` }] : []),
      ];
    },
    /** Whatever happened below: a letter that was caught is in the notebook at once. */
    afterBattle(outcome) {
      const cfg = cfgNow();
      if (outcome === 'caught' && cfg) noteLetters(cfg, ctx.rs());
    },
  };
}
