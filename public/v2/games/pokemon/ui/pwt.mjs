/** World tournament: the counter with its contests, the choice of three, the bracket and the exchange of a mix contest. Rules live in engine/pwt.mjs. */
import * as W from '../engine/pwt.mjs';
import { withJosa } from '../engine/josa.mjs';
import { el, getTypeKo, isEggMon, makeImg, monName, monSprite } from './menus.mjs';
import { tapOnce } from './menu_kit.mjs';
import { facCounter, facGot, facModal, facPartyPicker, ptCoin } from './pt_fac.mjs';
import { ptButton, ptType } from './pt_kit.mjs';
import { facilityPage, pageActs, pageNote } from './town_services.mjs';

const TITLE = '포켓몬월드토너먼트';
const TOWN = 'pwt';
const HOST = ['trainers/unova/clerk_f.png', '접수원'];
const SCENE = { bg: 'bg/indoors_1_day.png', enemyGround: 'grounds/indoors_enemy_all.png', playerGround: 'grounds/indoors_player_all.png' };

const R = '.game-host[data-game="pokemon"]';
const CSS = `
${R} .pk-pwt-list { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(230px, 100%), 1fr)); gap: 6px; }
${R} .pk-pwt-contest { display: flex; flex-direction: column; align-items: flex-start; gap: 2px; min-width: 0; min-height: 52px; padding: 6px 10px; border: 2px solid #314a62; border-radius: 0; background: #fff; color: #283038; font: inherit; text-align: left; word-break: keep-all; cursor: pointer; }
${R} .pk-pwt-contest > strong { font-size: 14px; }
${R} .pk-pwt-contest > small { font-size: 12px; color: #506070; }
${R} .pk-pwt-contest:hover:not(:disabled) { background: #eef4f7; }
${R} .pk-pwt-contest:disabled { opacity: 1; background: #dfe5e8; cursor: default; }
${R} .pk-pwt-contest:focus-visible, ${R} .pk-pwt-type:focus-visible { outline: 3px solid #f0a030; outline-offset: 1px; }
${R} .pk-pwt-types { display: flex; flex-wrap: wrap; gap: 6px; }
${R} .pk-pwt-type { min-width: 64px; min-height: 40px; padding: 4px 8px; border: 2px solid #314a62; border-radius: 0; background: #fff; cursor: pointer; }
${R} .pk-pwt-foe { display: flex; align-items: center; gap: 10px; min-width: 0; color: #283038; }
${R} .pk-pwt-foe img { flex: none; image-rendering: pixelated; }
${R} .pk-pwt-foe > span { min-width: 0; font-size: 15px; font-weight: 700; line-height: 1.35; word-break: keep-all; }
${R} .pk-pwt-foe small { display: block; color: #506070; font-size: 12px; font-weight: 500; }
${R} .pk-pwt-board { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 0 8px; margin: 0; padding: 8px; list-style: none; color: #283038; }
${R} .pk-pwt-board > li { min-width: 0; }
${R} .pk-pwt-board ol { display: flex; flex-direction: column; justify-content: space-around; gap: 3px; height: 100%; margin: 0; padding: 0; list-style: none; }
${R} .pk-pwt-seat { overflow: hidden; padding: 2px 6px; border: 1px solid #acbdc5; background: #fff; font-size: 12px; font-weight: 600; line-height: 1.5; text-overflow: ellipsis; white-space: nowrap; }
${R} .pk-pwt-seat.is-me { border: 2px solid #f05800; background: #fff0c8; }
${R} .pk-pwt-seat.is-out { color: #6b7780; background: #e4ecf0; text-decoration: line-through; }
${R} .pk-pwt-seat.is-open { border-style: dashed; color: #6b7780; }
${R} .pk-pwt-path { display: none; margin: 0; padding: 8px 10px; color: #283038; list-style: none; font-size: 13px; font-weight: 600; line-height: 1.6; }
${R} .pk-pwt-path > .is-now { color: #b03c00; }
@container pk-modal (max-width: 480px) {
  ${R} .pk-pwt-board { display: none; }
  ${R} .pk-pwt-path { display: block; }
}
`;
function ensureStyles() {
  if (document.getElementById('pk-pwt-style')) return;
  document.head.appendChild(el('style', { id: 'pk-pwt-style', text: CSS }));
}

const btn = (text, onClick, { tone = '', data, ...props } = {}) => ptButton(text, { tone, dataset: data, onClick, ...props });

export function createPwtFeature(ctx) {
  ensureStyles();
  const { db } = ctx;
  let data = null;
  let page = null;
  let starting = false;
  // On screen only: `contest` being signed up for, its `type`, the `picks` in the order they fight, the exchange `mine` / `theirs`, `leave` asked.
  let ui = {};
  const corner = () => W.pwtOf(db, ctx.rs());
  const openTo = (rs) => ctx.devOn() || rs.completedStages?.includes('un05_pwt_first');
  const personKo = (who) => (who === W.ME ? ctx.rs().playerName || '나' : data.people[who].nameKo.replace('{rival}', ctx.rs().rivalName || '라이벌'));

  function openWindow(keep = {}) {
    if (starting) return;
    ui = { picks: [], ...keep };
    page = facilityPage(ctx, { name: 'pwt', title: TITLE, view, load: data ? null : async () => { data = await W.loadPwt(db); } });
    page.panel.classList.add('pk-pwt');
    page.open();
  }
  const set = (next) => { ui = { ...ui, leave: false, ...next }; page.paint(); };
  const host = (line, coins = []) => facCounter({ sprite: HOST[0], name: HOST[1], line, coins }).node;

  function view() {
    const { run } = corner();
    if (run?.phase === 'done' && W.finishPwt(db, data, ctx.rs())) {
      ctx.persist(); // kept before it is told
      ctx.updateHeader();
    }
    const now = corner().run;
    if (now) return [`run:${now.phase}:${now.round}`, ({ won: wonView, lost: lostView, mix: mixView }[now.phase] || readyView)(now)];
    return ui.contest ? [`enter:${ui.contest}:${ui.type || ''}`, enterView(W.contestOf(data, ui.contest))] : ['lobby', lobbyView()];
  }

  /* ---------------- counter ---------------- */

  function lobbyView() {
    const rs = ctx.rs();
    const { wins } = corner();
    return [
      host('어서 오세요! 어느 대회에 참가하시겠어요?', [ptCoin(`${Number(rs.frontier?.bp || 0).toLocaleString('ko-KR')} BP`)]),
      el('div', { className: 'pk-pwt-list' }, W.contestsOf(data).map((c) => {
        const lock = W.contestLock(db, data, rs, c, ctx.devOn());
        const won = wins[c.id] || 0;
        return el('button', { type: 'button', className: 'pk-pwt-contest', disabled: Boolean(lock), dataset: { pwtContest: c.id }, onClick: () => set({ contest: c.id, type: null, picks: [] }) }, [
          el('strong', { text: c.nameKo }),
          el('small', { text: lock || [`Lv.${c.level}`, c.bp ? `${c.bp} BP` : '', won ? `우승 ${won}번` : ''].filter(Boolean).join(' · ') }),
        ]);
      })),
      pageNote('여덟 명이 겨루고, 세 번 이기면 우승이에요. 포켓몬은 세 마리가 나가요.'),
    ];
  }

  function enterView(contest) {
    const rs = ctx.rs();
    const back = btn('뒤로', () => set(contest.type && ui.type ? { type: null, picks: [] } : { contest: null, picks: [] }), { data: { pwtBack: '1' } });
    if (contest.type && !ui.type) {
      return [
        host('어느 타입으로 나가시겠어요?'),
        el('div', { className: 'pk-pwt-types', role: 'group', 'aria-label': '타입' }, data.types.map((type) => el('button', {
          type: 'button', className: 'pk-pwt-type', 'aria-label': getTypeKo(db, type), dataset: { pwtType: type }, onClick: () => set({ type, picks: [] }),
        }, [ptType(db, type)]))),
        pageActs(back),
      ];
    }
    if (contest.rental && corner().offer?.id !== contest.id) {
      W.offerRentals(db, data, rs, contest.id, TITLE);
      ctx.persist(); // the same six are there when the window is opened again
    }
    const mons = contest.rental ? corner().offer.mons : rs.party;
    const full = ui.picks.length === W.PICK;
    const fit = full ? W.checkTeam(db, contest, ui.picks.map((i) => mons[i]), ui.type) : { ok: false };
    return [
      host(contest.rental ? '빌릴 포켓몬 세 마리를 골라 주세요.' : '나갈 포켓몬 세 마리를 순서대로 골라 주세요.'),
      pageNote(`${contest.nameKo}${ui.type ? ` · ${getTypeKo(db, ui.type)} 타입` : ''} · 모두 레벨을 ${contest.level}에 맞춰 싸워요.${contest.mix ? ' 배틀 전에 상대와 한 마리를 바꿔요.' : ''}${contest.strict ? ' 전설의 포켓몬은 나갈 수 없어요.' : ''}`),
      facPartyPicker(db, { party: mons }, {
        label: contest.rental ? '빌릴 수 있는 포켓몬' : '지닌 포켓몬',
        check: (mon, i) => {
          const at = ui.picks.indexOf(i);
          if (isEggMon(mon)) return { ok: false, label: '알' };
          return at >= 0 ? { ok: true, label: `${at + 1}번째` } : { ok: !full, label: full ? '대기' : '고르기' };
        },
        onPick: (i) => set({ picks: ui.picks.includes(i) ? ui.picks.filter((x) => x !== i) : [...ui.picks, i] }),
      }),
      full && !fit.ok ? pageNote(fit.reason, { pwtWhy: '1' }) : null,
      pageActs(back, btn(full ? '참가한다' : `${ui.picks.length}/${W.PICK}마리`, tapOnce(() => enter(contest)), { tone: 'main', disabled: !fit.ok, data: { pwtEnter: '1' } })),
    ];
  }

  function enter(contest) {
    const res = W.startContest(db, data, ctx.rs(), { id: contest.id, picks: ui.picks, type: ui.type, placeKo: TITLE, devMode: ctx.devOn() });
    if (!res.ok) {
      page.notice(res.reason, true);
      return;
    }
    ctx.persist();
    set({ contest: null, type: null, picks: [], mine: null, theirs: null });
  }

  /* ---------------- bracket ---------------- */

  /** All eight where there is room, only the player's own three battles on a phone. */
  function bracket(run) {
    const seat = (who, out) => el('li', { className: `pk-pwt-seat ${who === undefined ? 'is-open' : who === W.ME ? 'is-me' : ''} ${out ? 'is-out' : ''}`, text: who === undefined ? '?' : personKo(who) });
    const columns = Array.from({ length: 4 }, (_, r) => {
      const on = r ? run.winners[r - 1] || [] : run.seats;
      const through = run.winners[r];
      return Array.from({ length: 8 >> r }, (__, i) => seat(on[i], through && on[i] !== undefined && !through.includes(on[i])));
    });
    const path = W.ROUNDS.map((ko, r) => {
      const on = r <= run.round ? W.standing(run, r) : null;
      const foe = on && on[on.indexOf(W.ME) ^ 1];
      return el('li', { className: r === run.round ? 'is-now' : '', text: `${ko} · ${foe === null || foe === undefined ? '아직 몰라요' : personKo(foe)}${r < run.round ? ' (이겼어요)' : ''}` });
    });
    return [
      el('ol', { className: 'pk-fx-paper pk-pwt-board', 'aria-label': '대진표', dataset: { pwtBoard: String(run.round) } }, columns.map((list, r) => el('li', { 'aria-label': W.ROUNDS[r] || '우승' }, [el('ol', {}, list)]))),
      el('ol', { className: 'pk-fx-paper pk-pwt-path', 'aria-label': '나의 대진' }, path),
    ];
  }

  const foeCard = (run) => el('div', { className: 'pk-fx-paper pk-pwt-foe', dataset: { pwtFoe: run.foe.who } }, [
    makeImg(run.foe.trainer.sprite, '', { size: 64 }),
    el('span', {}, [`${run.foe.trainer.titleKo} ${run.foe.trainer.nameKo}`, el('small', { text: `${W.ROUNDS[run.round]} 상대 · 포켓몬 ${run.foe.team.length}마리` })]),
  ]);

  /** The second tap has to land on the other button, so a double tap never ends a contest. */
  const quitActs = (...others) => (ui.leave ? [
    pageNote('지금 나가면 이 대회는 여기서 끝나요. 값은 들지 않아요.'),
    pageActs(btn('계속한다', () => set({}), { data: { pwtStay: '1' } }), btn('정말 그만둔다', quit, { tone: 'warn', data: { pwtQuitYes: '1' } })),
  ] : [pageActs(...others, btn('그만둔다', () => set({ leave: true }), { data: { pwtQuit: '1' } }))]);

  function readyView(run) {
    const contest = W.contestOf(data, run.id);
    const [mine] = W.teamsNow(run);
    return [
      host(run.round ? `훌륭한 승부였어요! 다음은 ${W.ROUNDS[run.round]}이에요.` : `${withJosa(contest.nameKo, '이', '가')} 곧 시작돼요!`),
      foeCard(run),
      ...bracket(run),
      facPartyPicker(db, { party: mine }, {
        label: '나가는 포켓몬',
        check: (_, i) => ({ ok: i > 0 && !run.swap, label: i ? run.swap ? `${i + 1}번째` : '먼저 내보내기' : '맨 앞' }),
        onPick: (i) => {
          if (!W.leadPwt(db, ctx.rs(), i)) return;
          ctx.persist();
          page.paint();
        },
      }),
      ...quitActs(btn('승부한다', fight, { tone: 'main', data: { pwtFight: '1' } })),
    ];
  }

  function mixView(run) {
    const choose = (key, label, team) => facPartyPicker(db, { party: team }, {
      label, selected: ui[key] ?? -1, check: (_, i) => ({ ok: true, label: ui[key] === i ? '바꿀 포켓몬' : '고르기' }), onPick: (i) => set({ [key]: i }),
    });
    const ready = ui.mine != null && ui.theirs != null;
    return [
      host('내 포켓몬 한 마리와 상대의 한 마리를 바꿔 주세요. 배틀이 끝나면 돌아와요.'),
      foeCard(run),
      pageNote('내 포켓몬'), choose('mine', '내 포켓몬', run.team),
      pageNote(`${run.foe.trainer.nameKo}의 포켓몬`), choose('theirs', '상대의 포켓몬', run.foe.team),
      ...quitActs(btn('바꾼다', tapOnce(() => {
        const [a, b] = [run.team[ui.mine], run.foe.team[ui.theirs]];
        const res = W.mixTeams(db, ctx.rs(), ui.mine, ui.theirs);
        if (!res.ok) {
          page.notice(res.reason, true);
          return;
        }
        ctx.persist();
        set({ mine: null, theirs: null });
        page.notice(`${withJosa(monName(db, a), '과', '와')} ${withJosa(monName(db, b), '을', '를')} 바꿨어요.`);
      }), { tone: 'main', disabled: !ready, data: { pwtMix: '1' } })),
    ];
  }

  function wonView(run) {
    const contest = W.contestOf(data, run.id);
    const wins = corner().wins[run.id] || 1;
    return [
      host('우승을 축하합니다! 정말 멋진 승부였어요!'),
      facGot(run.team.map((m) => monSprite(db, m, 'box', 40)), `${ctx.rs().playerName || '나'} · ${contest.nameKo} 우승!${contest.bp ? ` ${contest.bp} BP를 받았다!` : ''}${wins > 1 ? ` (${wins}번째)` : ''}`, { dataset: { pwtWon: run.id } }),
      ...bracket(run),
      pageActs(btn('접수처로 돌아간다', quit, { tone: 'main', data: { pwtDone: '1' } })),
    ];
  }
  function lostView(run) {
    return [
      host('아쉽네요! 또 도전해 주세요!'),
      pageNote(`${W.contestOf(data, run.id).nameKo} · ${W.ROUNDS[run.round]}에서 졌어요.`, { pwtLost: run.id }),
      pageActs(btn('접수처로 돌아간다', quit, { tone: 'main', data: { pwtDone: '1' } })),
    ];
  }

  function quit() {
    W.leavePwt(db, ctx.rs());
    ctx.persist();
    set({ contest: null, picks: [], mine: null, theirs: null });
  }

  async function fight() {
    const rs = ctx.rs();
    if (starting || ctx.isBusy() || rs.activeBattle) return;
    const battle = W.beginPwt(db, rs, SCENE, { devMode: ctx.devOn() });
    if (!battle) return;
    starting = true;
    try {
      ctx.closeModal();
      rs.activeBattle = battle;
      await ctx.startBattle({ kind: battle.kind, enemyTrainer: battle.enemyTrainer }, { prebuilt: battle, word: battle.enemyTrainer.intro });
    } finally {
      starting = false;
    }
  }

  function back() {
    ctx.renderCurrentView({ instant: true });
    openWindow();
    return true;
  }

  return {
    kind: W.CUP_KIND,
    facilities: [W.CUP_KIND],
    ownsLoss: true,
    quick(rs) {
      if (ctx.townHere(rs)?.id !== TOWN || !openTo(rs)) return [];
      const run = rs[db.region.id]?.pwt?.run;
      return [{ id: W.CUP_KIND, label: TITLE, sub: run ? '하던 대회 이어서' : '세 판을 이기면 우승' }];
    },
    opens: (id) => id === W.CUP_KIND,
    open: () => openWindow(),
    battleState: (rs) => W.pwtState(db, rs),
    guideKo(rs) {
      const at = rs.activeBattle?.special;
      return at?.kind === W.CUP_KIND ? `${TITLE} ${W.ROUNDS[at.round]}이에요` : '';
    },
    afterBattle: (outcome) => W.endPwtBattle(db, ctx.rs(), outcome),
    resumeView: back,
    blocksSpeed: (rs) => (starting || rs[db.region.id]?.pwt?.run ? '나가고 있는 대회는 직접 마쳐 주세요' : ''),
    onForfeit() {
      if (ctx.isBusy()) return;
      const rs = ctx.rs();
      const { backdrop } = facModal({
        name: 'pwt-forfeit', title: '기권할까요?', size: 'pk-modal-sm', onClose: ctx.closeModal,
        bodyChildren: [el('div', { className: 'pk-svc-page' }, [
          pageNote('지금 그만두면 이 대회는 여기서 끝나요. 쉬었다 하려면 그냥 나가도 배틀이 저장돼요.'),
          pageActs(btn('계속 싸운다', ctx.closeModal, { tone: 'main' }), btn('기권한다', () => {
            if (ctx.isBusy() || !rs.activeBattle) return;
            W.endPwtBattle(db, rs, 'lose');
            rs.activeBattle = null;
            ctx.closeModal();
            ctx.persist();
            back();
          }, { tone: 'warn', data: { pwtForfeit: '1' } })),
        ])],
      });
      ctx.openModal(backdrop);
    },
  };
}
