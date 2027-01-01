/** The tower of each side: the counter with its ten areas, the rooms of a floor and the people in them. Rules live in engine/infinity_tower.mjs. */
import * as T from '../engine/infinity_tower.mjs';
import { itemNameKo } from '../engine/item_sources.mjs';
import { withJosa } from '../engine/josa.mjs';
import { el, formatMoney, getItem, itemImg, makeImg } from './menus.mjs';
import { tapOnce } from './menu_kit.mjs';
import { facCounter, facGot, ptTabs } from './pt_fac.mjs';
import { ptButton } from './pt_kit.mjs';
import { facilityData, facilityPage, pageActs, pageNote } from './town_services.mjs';

const SCENE = { bg: 'bg/indoors_2_night.png', enemyGround: 'grounds/indoors_enemy_all.png', playerGround: 'grounds/indoors_player_all.png' };
const ICON = ['▲', '▶', '▼', '◀'];
const KEYS = { ArrowUp: 0, ArrowRight: 1, ArrowDown: 2, ArrowLeft: 3 };

const R = '.game-host[data-game="pokemon"]';
const CSS = `
${R} .pk-tower-wide { display: grid; grid-template-columns: minmax(0, 1fr); gap: 8px; }
${R} .pk-tower-side { display: flex; flex-direction: column; gap: 8px; min-width: 0; }
${R} .pk-tower-map { display: grid; grid-template-columns: repeat(var(--size), 44px); justify-content: center; gap: 0; margin: 0; padding: 10px; border: 2px solid #314a62; background: #1d2838; }
${R} .pk-tower-room { display: grid; position: relative; place-items: center; box-sizing: border-box; width: 44px; height: 44px; padding: 0; border: 3px solid #0c121c; border-radius: 0; background: #34445a; color: #dfe8f2; font: inherit; font-size: 13px; font-weight: 800; }
${R} .pk-tower-room.is-seen { background: #d8e2ea; color: #283038; }
${R} .pk-tower-room.is-goal { background: #f4d878; }
${R} .pk-tower-room.is-here { box-shadow: inset 0 0 0 3px #e04828; }
${R} .pk-tower-room.is-n { border-top-color: #d8e2ea; }
${R} .pk-tower-room.is-e { border-right-color: #d8e2ea; }
${R} .pk-tower-room.is-s { border-bottom-color: #d8e2ea; }
${R} .pk-tower-room.is-w { border-left-color: #d8e2ea; }
${R} button.pk-tower-room { cursor: pointer; }
${R} button.pk-tower-room:focus-visible { z-index: 1; outline: 3px solid #f0a030; outline-offset: -1px; }
${R} .pk-tower-who { display: flex; align-items: center; gap: 10px; min-width: 0; color: #283038; }
${R} .pk-tower-who img { flex: none; image-rendering: pixelated; }
${R} .pk-tower-who > span { flex: 1; min-width: 0; font-size: 14px; font-weight: 700; line-height: 1.35; word-break: keep-all; }
${R} .pk-tower-who small { display: block; color: #506070; font-size: 12px; font-weight: 500; }
@container pk-modal (min-width: 560px) { ${R} .pk-tower-wide { grid-template-columns: auto minmax(0, 1fr); align-items: start; } }
`;
function ensureStyles() {
  if (document.getElementById('pk-tower-style')) return;
  document.head.appendChild(el('style', { id: 'pk-tower-style', text: CSS }));
}
const btn = (text, onClick, { tone = '', data, ...props } = {}) => ptButton(text, { tone, dataset: data, onClick, ...props });

export function createInfinityTowerFeature(ctx) {
  ensureStyles();
  const { db } = ctx;
  let page = null;
  let starting = false;
  // On screen only: the `area` looked at, the `line` last said, `leave` asked.
  let ui = {};
  const runOf = (rs) => rs[db.region.id]?.tower?.run || null;
  const placeOf = (side) => T.towerData(db).sides[side];
  const saved = () => {
    ctx.persist(); // kept before it is told
    ctx.updateHeader();
  };

  function openWindow(keep = {}) {
    if (starting || !facilityData(ctx)) return;
    const side = runOf(ctx.rs())?.side || T.sideHere(db, ctx.rs());
    if (!side) return;
    ui = { side, ...keep };
    page = facilityPage(ctx, { name: 'infinity-tower', title: placeOf(side).nameKo, view });
    page.panel.dataset.pkTower = side;
    page.panel.addEventListener('keydown', (ev) => {
      if (ev.altKey || ev.ctrlKey || ev.metaKey || !(ev.key in KEYS) || ev.target.closest('[role="tab"]') || runOf(ctx.rs())?.phase !== 'room') return;
      ev.preventDefault();
      ev.stopPropagation();
      if (!ev.repeat) go(KEYS[ev.key]);
    });
    page.open();
  }
  const set = (next = {}) => { ui = { ...ui, leave: false, line: '', ...next }; page.paint(); };
  const host = (line) => { const [sprite, name] = placeOf(ui.side).who; return facCounter({ sprite, name, line }).node; };
  const refuse = (res) => page.notice(res.reason, true);

  function view() {
    const rs = ctx.rs();
    const done = T.finishTower(db, rs);
    if (done) {
      saved();
      if (done.result === 'room') ui.line = `${done.gate ? '문지기가 있는 방의 문이 열렸어요! ' : ''}${done.hintKo}`;
    }
    const run = runOf(rs);
    if (!run) return ['lobby', lobbyView()];
    if (run.phase === 'won' || run.phase === 'lost') return [run.phase, endView(run)];
    return [`room:${run.floor}`, roomView(T.towerView(db, rs))];
  }

  /* ---------------- counter ---------------- */

  function lobbyView() {
    const rs = ctx.rs();
    const lock = T.towerLock(db, rs, ui.side, ctx.devOn());
    const rows = T.areaRows(db, rs, ui.side, ctx.devOn());
    ui.area ??= (rows.find((row) => row.open && !row.cleared) || rows.at(-1)).area;
    const row = rows[ui.area - 1];
    return [
      host(placeOf(ui.side).say.hello.join(' ')),
      ptTabs('에리어', rows.map((r) => [String(r.area), String(r.area), { 'aria-label': `에리어 ${r.area}${r.cleared ? ', 이겼어요' : r.open ? '' : ', 잠김'}` }]), String(ui.area), (id) => set({ area: Number(id) }), { data: 'towerArea' }).node,
      el('div', { className: 'pk-fx-paper pk-tower-who', dataset: { towerCard: String(row.area) } }, [
        row.open ? makeImg(row.boss.sprite, '', { size: 64 }) : null,
        el('span', {}, [`에리어 ${row.area}${row.cleared ? ' · 이겼어요' : ''}`, el('small', { text: `Lv.${row.low}~${row.high} · ${row.floors}층 · 한 층에 방 ${row.size * row.size}개` }),
          el('small', { text: row.open ? `보스 ${row.boss.titleKo} ${row.boss.nameKo}` : '앞 에리어의 보스를 먼저 이겨야 해요' })]),
      ].filter(Boolean)),
      pageNote('지닌 포켓몬으로 싸우고, 경험치와 다친 몸은 그대로 남아요. 들어갈 때 한 번 모두 쉬어요.'),
      pageActs(btn(lock || '들어간다', tapOnce(() => {
        const res = T.startTower(db, ctx.rs(), ui.side, ui.area, { devMode: ctx.devOn() });
        if (!res.ok) {
          refuse(res);
          return;
        }
        saved();
        set({ line: placeOf(ui.side).say.ready.join(' ') });
      }), { tone: 'main', disabled: Boolean(lock) || !row.open, data: { towerEnter: '1' } }), btn('그만두다', ctx.closeModal, { data: { towerBye: '1' } })),
    ];
  }

  /* ---------------- a floor ---------------- */

  function map(now) {
    return el('div', { className: 'pk-tower-map', role: 'group', 'aria-label': `${now.floor + 1}층의 방`, style: `--size:${now.size}`, dataset: { towerMap: String(now.floor) } }, now.rooms.map((room) => {
      const exit = now.exits.find((e) => e.room === room.room);
      const mark = room.here ? '●' : !room.seen ? '?' : room.goal ? '문' : room.left ? String(room.left) : '';
      const where = `${Math.floor(room.room / now.size) + 1}행 ${(room.room % now.size) + 1}열`;
      const says = [where, room.here ? '지금 여기' : room.seen ? '가 본 방' : '모르는 방', room.goal ? '문지기가 있는 방' : '', room.stairs ? '계단' : '', room.left ? `남은 상대 ${room.left}명` : ''].filter(Boolean).join(', ');
      const className = ['pk-tower-room', room.seen && 'is-seen', room.here && 'is-here', room.goal && 'is-goal', ...[...'nesw'].map((d, i) => (room.links & (1 << i)) && `is-${d}`)].filter(Boolean).join(' ');
      return exit ? el('button', { type: 'button', className, 'aria-label': `${says}, ${T.wayKo(exit.way)}`, dataset: { towerRoom: String(room.room) }, text: mark, onClick: () => go(exit.way) })
        : el('span', { className, role: 'img', 'aria-label': says, text: mark });
    }));
  }
  const person = (sprite, name, note, action) => el('div', { className: 'pk-fx-paper pk-tower-who' }, [makeImg(sprite, '', { size: 48 }), el('span', {}, [name, el('small', { text: note })]), action].filter(Boolean));

  function roomView(now) {
    const { door, helper } = now;
    const line = ui.line || (now.stare ? `${now.stare.classKo} ${withJosa(now.stare.nameKo, '과', '와')} 눈이 마주쳤다!` : door ? (door.open ? '문이 열려 있다. 안에서 누군가 기다리고 있다.' : '문이 굳게 닫혀 있다. 어딘가의 게이트 트레이너를 이겨야 한다.') : '');
    return [
      line ? el('p', { className: 'pk-fx-paper', role: 'status', text: line, dataset: { towerSay: '1' } }) : null,
      pageNote(`에리어 ${now.area} · ${now.floor + 1}/${now.floors}층 · 상금 ${formatMoney(now.earned)}`),
      el('div', { className: 'pk-tower-wide' }, [map(now), el('div', { className: 'pk-tower-side' }, [
        ...now.people.map((p) => person(p.sprite, `${p.classKo} ${p.nameKo}`, p.beaten ? '승부를 마쳤어요' : p.eyes ? '이쪽을 보고 있어요' : '아직 눈치채지 못했어요',
          p.beaten ? null : btn('승부한다', () => fight(p.id), { tone: p.eyes ? 'main' : '', data: { towerFight: p.id } }))),
        helper ? person(helper.sprite, `${helper.classKo} ${helper.nameKo}`, helper.used ? '벌써 한 번 쉬었어요' : helper.lineKo, helper.used ? null : btn('쉰다', tapOnce(() => {
          const res = T.askHelper(db, ctx.rs());
          if (!res.ok) {
            refuse(res);
            return;
          }
          saved();
          set({ line: res.textKo });
        }), { data: { towerRest: '1' } })) : null,
        door ? person(door.boss.sprite, `${door.boss.titleKo} ${door.boss.nameKo}`, door.open ? door.whyKo || '문이 열려 있어요' : '문이 닫혀 있어요', btn('도전한다', () => fight('boss'), { tone: 'main', disabled: !door.open || Boolean(door.whyKo), data: { towerFight: 'boss' } })) : null,
        el('div', { className: 'pk-svc-acts', role: 'group', 'aria-label': '움직이기' }, [
          ...now.exits.map((e) => btn(`${ICON[e.way]} ${T.wayKo(e.way)}`, () => go(e.way), { 'aria-label': `${T.wayKo(e.way)} 방으로`, data: { towerGo: String(e.way) } })),
          ...now.stairs.map((s) => btn(`${s.to + 1}층으로`, tapOnce(() => move(T.goFloor(db, ctx.rs(), s.to))), { data: { towerStairs: String(s.to) } })),
        ]),
      ].filter(Boolean))]),
      ...(ui.leave ? [
        pageNote(placeOf(now.side).say.quit.join(' ')),
        pageActs(btn('계속한다', () => set({}), { data: { towerStay: '1' } }), btn('정말 나간다', quit, { tone: 'warn', data: { towerQuitYes: '1' } })),
      ] : [pageNote('도구를 쓰려면 창을 닫고 가방을 여세요. 하던 곳에서 이어져요.'), pageActs(btn('나간다', () => set({ leave: true }), { data: { towerQuit: '1' } }))]),
    ];
  }

  function move(res) {
    if (!res.ok) {
      refuse(res);
      return;
    }
    ctx.persist();
    set();
  }
  const go = (way) => { if (!starting && page.isOpen()) move(T.goRoom(db, ctx.rs(), way)); };

  function endView(run) {
    const won = run.phase === 'won';
    const names = (run.prize || []).map(({ slug, qty }) => `${itemNameKo(db, slug)}${qty > 1 ? ` ${qty}개` : ''}`);
    return [
      host(placeOf(run.side).say[won ? 'clear' : 'lost'].join(' ')),
      names.length ? facGot(run.prize.map(({ slug }) => itemImg(getItem(db, slug), 32)), `${withJosa(names.join(', '), '을', '를')} 받았다!`, { dataset: { towerPrize: String(run.area) } }) : null,
      pageNote(won ? `에리어 ${run.area} · 받은 상금 ${formatMoney(run.earned)}` : `에리어 ${run.area}에서 졌어요.${run.back ? ` 상금 ${withJosa(formatMoney(run.back), '을', '를')} 돌려줬어요.` : ''} 포켓몬은 모두 쉬었어요.`, { towerEnd: run.phase }),
      pageActs(btn('접수처로 돌아간다', quit, { tone: 'main', data: { towerDone: '1' } })),
    ];
  }

  function quit() {
    T.leaveTower(db, ctx.rs());
    saved();
    set({ area: undefined });
  }

  async function fight(id) {
    const rs = ctx.rs();
    if (starting || ctx.isBusy() || rs.activeBattle) return;
    const res = T.beginTower(db, rs, id, SCENE, { devMode: ctx.devOn() });
    if (!res.ok) {
      refuse(res);
      return;
    }
    const { battle } = res;
    starting = true;
    try {
      ctx.closeModal();
      rs.activeBattle = battle;
      await ctx.startBattle({ kind: battle.kind, enemyTrainer: battle.enemyTrainer }, { prebuilt: battle, word: battle.enemyTrainer.intro });
    } finally {
      starting = false;
    }
  }

  return {
    kind: T.TOWER_KIND,
    facilities: [T.TOWER_KIND],
    ownsLoss: true,
    quick(rs) {
      const side = facilityData(ctx) && T.sideHere(db, rs);
      if (!side) return [];
      const best = rs[db.region.id]?.tower?.[side] || 0;
      return [{ id: T.TOWER_KIND, label: placeOf(side).enterKo, sub: runOf(rs) ? '하던 도전 이어서' : T.towerLock(db, rs, side, ctx.devOn()) || (best ? `에리어 ${best}까지 이겼어요` : '열 에리어의 트레이너') }];
    },
    opens: (id) => id === T.TOWER_KIND,
    open: () => openWindow(),
    guideKo(rs) {
      const at = rs.activeBattle?.special;
      return at?.kind === T.TOWER_KIND ? `${at.placeKo} 에리어 ${at.area}이에요` : '';
    },
    afterBattle: (outcome, battle) => T.endTowerBattle(db, ctx.rs(), battle, outcome),
    resumeView() {
      ctx.renderCurrentView({ instant: true });
      openWindow();
      return true;
    },
    /** Whoever walks away from the tower has left it. */
    onView(rs) {
      const run = runOf(rs);
      if (!run || starting || rs.activeBattle || !T.towerData(db) || T.sideHere(db, rs) === run.side) return;
      const back = T.leaveTower(db, rs);
      saved();
      ctx.toast(`${placeOf(run.side).nameKo}에서 나왔어요.${back ? ` 상금 ${withJosa(formatMoney(back), '을', '를')} 돌려줬어요.` : ''}`);
    },
    blocksSpeed: (rs) => (starting || runOf(rs) ? '하던 도전은 직접 마쳐 주세요' : ''),
  };
}
