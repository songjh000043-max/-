/** The Pokéathlon Dome: the desk, the course told in words, the exchange, the drinks, the museum and the data cards (engine/pokeathlon.mjs). */
import * as A from '../engine/pokeathlon.mjs';
import { effectKo, giveBlender } from '../engine/apricorn.mjs';
import { withJosa } from '../engine/josa.mjs';
import { payPoints } from '../engine/points.mjs';
import { keepScroll } from './battle_controls.mjs';
import { createNotice, el, getItem, makeImg, monName, monSprite } from './menus.mjs';
import { facAsk, facCounter, facModal, facPartyPicker, ptCoin, ptTabs, shopItemRow, shopPane } from './pt_fac.mjs';
import { ptButton, ptSay } from './pt_kit.mjs';
import { POKEATHLON_CSS } from './pokeathlon_style.mjs';

const DOME = 'POKEATHLON_DOME'; // `world.stageToMapId`
const TABS = [['join', '참가'], ['shop', '슬론숍'], ['juice', '규드링크'], ['rooms', '뮤지엄'], ['cards', '데이터카드']];
const TAB_OF = { pokeathlon: 'join', athlete_shop: 'shop', juice_stand: 'juice', record_rooms: 'rooms' };
const PAGE = 30;
const num = (n) => Number(n).toLocaleString('ko-KR');
const apKo = (n) => `${num(n)}포인트`;
const say = (nameKo, text) => ptSay(`${nameKo}: ${text}`);

function ensureStyle() {
  if (!document.getElementById('pk-pokeathlon-style')) document.head.append(el('style', { id: 'pk-pokeathlon-style', text: POKEATHLON_CSS }));
}

const win = (cls, children, props = {}) => el('div', { ...props, className: `pk-ath-win pk-pt-win ${cls}`.trim() }, children);
const note = (text, props = {}) => el('p', { ...props, className: 'pk-ath-note', text });
const meter = (pct) => el('span', { className: 'pk-ath-meter', 'aria-hidden': 'true' }, [el('i', { style: { width: `${Math.max(0, Math.min(100, pct))}%` } })]);

export function createPokeathlonFeature(ctx) {
  ensureStyle();
  const { db } = ctx;
  let data = db.pokeathlon || null; // read with the region
  let loading = null;
  let modal = null;
  let notice = null;
  let busy = false;
  let look = null; // the last scores drawn, so a bar grows from where it stood
  // Choices on screen only; all that matters is in rs.pokeathlon.
  let ui = {};
  const fresh = (tab = 'join') => ({ tab, course: 'speed', cup: false, team: [], picking: null, page: 0, lead: 0, last: null, drink: null });

  const athlon = () => A.athlonOf(ctx.rs());

  function loadData() {
    loading ??= fetch(new URL('../data/johto_pokeathlon.json', import.meta.url).href).then((res) => {
      if (!res.ok) throw new Error(String(res.status));
      return res.json();
    }).then((json) => {
      data = json;
      // The rule of the trainer card (`athlonRecords`) reads the events here.
      db.pokeathlon = json;
    }).catch((err) => { loading = null; throw err; });
    return loading;
  }

  async function openDome(tab = 'join') {
    if (ctx.isBusy()) return;
    ui = fresh(tab);
    look = null;
    const content = el('div', { className: 'pk-ath-body' });
    modal = facModal({ cls: 'pk-ath', name: 'pokeathlon', title: '포켓슬론돔', onClose: ctx.closeModal, bodyChildren: [content] });
    modal.content = content;
    notice = createNotice(modal.panel);
    const mine = modal;
    const here = () => mine === modal && mine.backdrop.isConnected;
    if (!data) content.replaceChildren(el('div', { className: 'pk-empty', text: '불러오는 중이에요…' }));
    else start();
    ctx.openModal(modal.backdrop);
    if (data) return;
    try {
      await loadData();
    } catch {
      if (here()) content.replaceChildren(el('div', { className: 'pk-empty', text: '포켓슬론돔을 불러오지 못했어요.' }), ptButton('다시 불러온다', { tone: 'main', onClick: () => openDome(tab) }));
      return;
    }
    if (here()) start();
  }

  function start() {
    const a = athlon();
    const got = A.claimGifts(data, ctx.rs());
    if (A.syncShop(ctx.rs()) || got.length) ctx.persist();
    if (a.run?.phase === 'step') ui.lead = bestLead(a.run);
    paint();
    if (got.length) notice(`돔의 응원단에게서 ${withJosa(getItem(db, got[0].slug).nameKo, '을', '를')} ${got.length}개 받았어요!`);
  }

  function paint() {
    const { content } = modal;
    const { run } = athlon();
    const focused = document.activeElement;
    // The same button gets the focus back, so the course can be played with the keyboard alone.
    const mark = focused && content.contains(focused) ? ['pkTactic', 'pkAthlonMon', 'pkCourse', 'pkAthlon'].map((k) => (focused.dataset[k] == null ? null : [k, focused.dataset[k]])).find(Boolean) : null;
    const nodes = run ? { step: stepView, round: roundView, over: overView }[run.phase](run) : lobby();
    keepScroll(content, () => content.replaceChildren(...nodes.filter(Boolean)));
    if (!mark) return;
    const same = [...content.querySelectorAll('button:not(:disabled)')].find((b) => b.dataset[mark[0]] === mark[1]) || (run ? content.querySelector('.is-main:not(:disabled)') : null);
    same?.focus({ preventScroll: true });
  }
  const set = (next) => { ui = { ...ui, ...next }; paint(); };
  function top(next) {
    set(next);
    modal.body.scrollTop = 0;
  }

  /** Saves a success, says why nothing happened otherwise. */
  function act(res, msg = '') {
    if (!res.ok) {
      notice(res.reason, true);
      return false;
    }
    ctx.persist();
    ctx.updateHeader();
    if (msg) notice(msg);
    return true;
  }

  /* ------------------------------------------------------------------ between two courses */

  function lobby() {
    if (!athlon().suit) return suitView();
    const tabs = ptTabs('포켓슬론돔', TABS, ui.tab, (tab) => top({ tab, picking: null, drink: null }), { data: 'pkAthlon' });
    return [tabs.node, ...{ join: joinView, shop: shopView, juice: juiceView, rooms: roomsView, cards: cardsView }[ui.tab]()];
  }

  /** The first time at the desk: Whitney brings the clothes. */
  function suitView() {
    const { suit } = data;
    const counter = facCounter({ sprite: suit.sprite, name: suit.nameKo, line: `${suit.nameKo}: ${suit.lines[0]}` });
    return [counter.node, ptSay(suit.lines[1]), el('div', { className: 'pk-ath-acts' }, [ptButton('운동복을 받는다', {
      tone: 'main', dataset: { pkAthlon: 'suit' }, onClick: () => {
        athlon().suit = true;
        ctx.persist();
        paint();
      },
    })])];
  }

  const coinRow = (title) => el('div', { className: 'pk-ath-bar' }, [el('strong', { text: title }), ptCoin(apKo(athlon().ap), { dataset: { pkAp: athlon().ap } }).node]);

  function joinView() {
    const rs = ctx.rs();
    const a = athlon();
    if (ui.picking != null) return pickView();
    const course = A.courseOf(data, ui.course);
    const cupOpen = A.museum(data, rs).find((r) => r.id === 'friendship').open;
    const all = A.entrants(rs);
    const team = ui.team.map((uid) => all.find((m) => m.uid === uid) || null);
    const ready = team.filter(Boolean).length === 3;
    const left = [
      coinRow(ui.cup ? data.cupKo : '참가할 코스'),
      el('div', { className: 'pk-ath-courses', role: 'group', 'aria-label': '코스' }, data.courses.map((c) => ptButton('', {
        cls: 'pk-ath-course', 'aria-pressed': String(ui.course === c.id), dataset: { pkCourse: c.id }, onClick: () => set({ course: c.id }),
      }, [el('span', { text: c.nameKo }), el('small', { text: a.wins[c.id] ? `우승 ${a.wins[c.id]}번 · 최고 ${a.best[c.id]}` : '우승 기록 없음' })]))),
      win('', [el('strong', { text: course.events.map((id) => A.eventOf(data, id).nameKo).join(' → ') }), el('p', { text: ui.cup ? data.cupDescKo : course.descKo })]),
      cupOpen ? ptButton(ui.cup ? '1인용 코스로 돌아간다' : `${data.cupKo}에 참가한다`, { dataset: { pkAthlon: 'cup' }, onClick: () => set({ cup: !ui.cup }) }) : null,
    ];
    const right = [
      el('div', { className: 'pk-ath-team', role: 'group', 'aria-label': '참가할 포켓몬' }, [0, 1, 2].map((i) => {
        const mon = team[i];
        return ptButton('', {
          cls: 'pk-ath-slot', dataset: { pkAthlonMon: i }, 'aria-label': mon ? `${i + 1}번째 ${monName(db, mon)} 바꾸기` : `${i + 1}번째 포켓몬 고르기`, onClick: () => top({ picking: i, page: 0 }),
        }, mon ? [monSprite(db, mon, 'box', 40), el('strong', { text: monName(db, mon) }), el('small', { text: `적합도 ${Math.round(A.courseFit(db, data, ui.course, mon))}` })]
          : [el('strong', { text: `${i + 1}번째` }), el('small', { text: '고르기' })]);
      })),
      ready ? starTable(team, course) : note('파티와 이 지방의 박스에서 세 마리를 골라요. 쓰러진 포켓몬도 참가할 수 있고, HP는 줄지 않아요.'),
      el('div', { className: 'pk-ath-acts' }, [
        ptButton('추천 팀', { dataset: { pkAthlon: 'suggest' }, disabled: all.length < 3, onClick: () => set({ team: A.suggestTeam(db, data, rs, ui.course) }) }),
        ptButton('참가한다', {
          tone: 'main', disabled: !ready, dataset: { pkAthlon: 'enter' }, onClick: () => {
            const res = A.startCourse(db, data, rs, { course: ui.course, team: ui.team, cup: ui.cup });
            if (!act(res)) return;
            look = null;
            top({ lead: bestLead(res.run), last: null });
          },
        }),
      ]),
      note(`지시 한 번에 학습 포인트 ${A.TURN_COST} P, 코스 하나에 ${A.STEPS * 3} P예요. 고르는 동안 시간은 흐르지 않아요.`),
    ];
    return [el('div', { className: 'pk-ath-cols' }, [el('div', {}, left), el('div', {}, right)])];
  }

  /** Stars of the team as numbers (`now/most`), the two that count most in the course marked. */
  function starTable(team, course) {
    const weight = [0, 1, 2, 3, 4].map((i) => course.events.reduce((n, id) => n + A.eventOf(data, id).weights[i], 0));
    const key = [...weight].sort((x, y) => y - x)[1];
    return win('', [
      el('div', { className: 'pk-ath-stars' }, [
        el('span', { text: '★' }), ...data.abilityKo.map((ko, i) => el('span', { className: weight[i] >= key ? 'is-key' : '', text: ko })),
        ...team.flatMap((mon) => {
          const most = A.starRange(db, data, mon.key);
          return [el('b', { text: monName(db, mon) }), ...A.starsOf(db, data, mon).map((n, i) => el('span', { className: weight[i] >= key ? 'is-key' : '', text: `${n}/${most[i][1]}`, 'aria-label': `${data.abilityKo[i]} 별 ${n}, 최대 ${most[i][1]}` }))];
        }),
      ]),
    ]);
  }

  function pickView() {
    const rs = ctx.rs();
    const all = A.entrants(rs);
    const pages = Math.max(1, Math.ceil(all.length / PAGE));
    const page = Math.min(ui.page, pages - 1);
    const party = new Set((rs.party || []).map((m) => m.uid));
    const choose = (uid) => {
      const team = [0, 1, 2].map((i) => (ui.team[i] === uid ? ui.team[ui.picking] : ui.team[i]) || null);
      team[ui.picking] = uid;
      top({ team, picking: null });
    };
    return [
      el('div', { className: 'pk-ath-bar' }, [el('strong', { text: `${ui.picking + 1}번째 포켓몬` }), ptButton('뒤로', { dataset: { pkAthlon: 'back' }, onClick: () => top({ picking: null }) })]),
      el('div', { className: 'pk-ath-pick', role: 'group', 'aria-label': '포켓몬 고르기' }, all.slice(page * PAGE, page * PAGE + PAGE).map((mon) => ptButton('', {
        cls: 'pk-ath-cand', 'aria-pressed': String(ui.team.includes(mon.uid)), dataset: { pkAthlonPick: mon.uid }, onClick: () => choose(mon.uid),
      }, [monSprite(db, mon, 'box', 36), el('span', {}, [el('strong', { text: monName(db, mon) }), el('small', { text: `${party.has(mon.uid) ? '파티' : '박스'} · 적합도 ${Math.round(A.courseFit(db, data, ui.course, mon))}` })])]))),
      pages > 1 ? el('div', { className: 'pk-ath-pager' }, [
        ptButton('이전', { disabled: page === 0, onClick: () => top({ page: page - 1 }) }), el('span', { text: `${page + 1} / ${pages}` }),
        ptButton('다음', { disabled: page >= pages - 1, onClick: () => top({ page: page + 1 }) }),
      ]) : null,
    ];
  }

  /* ------------------------------------------------------------------ the course */

  const teamsOf = (run) => [{ nameKo: '우리 팀', me: true }, ...run.rivals.map((r) => ({ nameKo: `${data.teams.find((t) => t.id === r.id)?.nameKo || ''}팀` }))];

  /** Four lines, number and bar. Rounds that are over count for everyone, the round going on only for the player. */
  function board(run) {
    const done = run.scores.length;
    const total = (list) => list.slice(0, done).reduce((x, y) => x + y, 0);
    const scores = [total(run.scores) + (run.phase === 'step' ? A.roundScore(run) : 0), ...run.rivals.map((r) => total(r.scores))];
    const before = look || scores.map(() => 0);
    look = scores;
    const bars = [];
    const node = win('pk-ath-board', teamsOf(run).map((t, i) => {
      const bar = meter(before[i] / 3);
      bars.push([bar.firstChild, scores[i] / 3]);
      return el('div', { className: `pk-ath-row ${t.me ? 'is-me' : ''}`, dataset: { pkAthlonScore: i } }, [el('strong', { text: t.nameKo }), bar, el('b', { text: `${scores[i]}점` })]);
    }), { role: 'group', 'aria-label': '점수판' });
    requestAnimationFrame(() => bars.forEach(([i, pct]) => { i.style.width = `${pct}%`; }));
    return node;
  }

  const bestLead = (run) => [0, 1, 2].map((i) => [i, A.preview(db, data, run, i, 'normal')]).filter(([, p]) => !p.why).sort((x, y) => y[1].expect - x[1].expect)[0]?.[0] ?? 0;

  function stepView(run) {
    const event = A.eventNow(data, run);
    const course = A.courseOf(data, run.course);
    const lead = A.preview(db, data, run, ui.lead, 'normal').why ? bestLead(run) : ui.lead;
    const { last } = ui;
    const line = last ? `${withJosa(last.nameKo, '이', '가')} ${A.TACTICS[last.tactic].nameKo} 작전에 ${last.hit ? '성공했다' : '실패했다'}! ${last.pts}점을 얻었다!`
      : `${data.hostKo}: ${event.boardKo}`;
    const bonus = event.good.map((t) => db.rules.typesKo[t]).join('·');
    return [
      el('div', { className: 'pk-ath-bar', dataset: { pkAthlonPhase: 'step' } }, [
        el('strong', { text: `${run.cup ? `${data.cupKo} ` : ''}${course.nameKo} ${run.round + 1}라운드 · ${event.nameKo}` }), ptButton('기권', { cls: 'pk-ath-end', dataset: { pkAthlon: 'quit' }, onClick: askQuit }),
      ]),
      el('div', { className: 'pk-ath-cols' }, [
        el('div', {}, [board(run), win('pk-ath-now', [
          el('strong', { text: `${A.STEP_KO[run.step]} 지시 · ${bonus} 타입이 유리해요` }), el('p', { text: line, 'aria-live': 'polite', dataset: { pkAthlonLine: '1' } }),
        ])]),
        el('div', {}, [
          el('div', { className: 'pk-ath-team', role: 'group', 'aria-label': '앞에 설 포켓몬' }, run.team.map((m, i) => {
            const p = A.preview(db, data, run, i, 'normal');
            return ptButton('', {
              cls: 'pk-ath-mon', 'aria-pressed': String(i === lead), disabled: Boolean(p.why), dataset: { pkAthlonMon: i }, onClick: () => set({ lead: i }),
              'aria-label': `${m.nameKo}, 힘 ${Math.round(p.p)}, 컨디션 ${A.CONDITIONS[run.cond[i]].nameKo}, 체력 ${run.energy[i]}`,
            }, [monSprite(db, m, 'box', 36), el('strong', { text: m.nameKo }), el('small', { text: `힘 ${Math.round(p.p)} · ${A.CONDITIONS[run.cond[i]].nameKo}` }), el('small', { text: `체력 ${run.energy[i]}` }), meter(run.energy[i])]);
          })),
          el('div', { className: 'pk-ath-tactics', role: 'group', 'aria-label': '작전' }, A.TACTIC_IDS.map((id) => {
            const p = A.preview(db, data, run, lead, id);
            return ptButton('', { cls: 'pk-ath-tactic', tone: 'main', disabled: Boolean(p.why), dataset: { pkTactic: id }, onClick: () => order(lead, id) }, [
              el('strong', { text: A.TACTICS[id].nameKo }), el('small', { text: `성공 ${p.chance}%` }), el('small', { text: `예상 ${Math.round(p.expect)} · 체력 −${p.cost}` }),
            ]);
          })),
        ]),
      ]),
    ];
  }

  async function order(mon, tactic) {
    if (busy) return;
    busy = true;
    try {
      const rs = ctx.rs();
      const { run } = athlon();
      const paid = await payPoints(rs, ctx.api, A.TURN_COST, { reasonKo: '포켓슬론 지시', whatKo: '지시하려면', devMode: ctx.devOn() });
      if (!paid.ok) {
        notice(paid.msg, true);
        return;
      }
      const res = A.playTurn(db, data, rs, { mon, tactic });
      ctx.persist();
      ctx.updateHeader();
      if (!modal?.backdrop.isConnected || athlon().run !== run) return;
      if (!res.ok) notice(res.reason, true);
      else set({ last: { nameKo: run.team[mon].nameKo, tactic, hit: res.hit, pts: res.pts }, lead: run.phase === 'step' && A.preview(db, data, run, mon, 'normal').why ? bestLead(run) : mon });
    } finally {
      busy = false;
    }
  }

  function askQuit() {
    ctx.openModal(facAsk({
      name: 'pokeathlon-quit', title: '기권할까요?', say: '기권하면 이 코스의 점수와 포인트를 받지 못해요.', onClose: () => openDome(),
      rows: [['기권한다', { dataset: { pkAthlonQuit: 'yes' }, onClick: () => { A.leaveCourse(ctx.rs()); ctx.persist(); openDome(); } }], ['계속한다', { dataset: { pkAthlonQuit: 'no' }, onClick: () => openDome() }]],
    }).backdrop);
  }

  function roundView(run) {
    const event = A.eventNow(data, run);
    const names = teamsOf(run);
    const scores = [run.scores[run.round], ...run.rivals.map((r) => r.scores[run.round])];
    return [
      el('div', { className: 'pk-ath-bar', dataset: { pkAthlonPhase: 'round' } }, [el('strong', { text: `${event.nameKo} 결과` })]),
      board(run),
      win('', [
        el('strong', { text: `우리 팀 기록 ${A.recordKo(event, run.record?.value ?? A.recordOf(event, scores[0]))}${run.record?.fresh ? ' · 최고 기록!' : ''}` }),
        el('p', { text: `이번 라운드 · ${names.map((t, i) => `${t.nameKo} ${scores[i]}점`).join(', ')}` }),
      ]),
      say(data.hostKo, event.tipKo),
      el('div', { className: 'pk-ath-acts' }, [ptButton(run.round < 2 ? '다음 경기로 간다' : '폐회식으로 간다', {
        tone: 'main', dataset: { pkAthlon: 'next' }, onClick: () => {
          A.nextRound(ctx.rs());
          ctx.persist();
          top({ last: null, lead: athlon().run.phase === 'step' ? bestLead(athlon().run) : 0 });
        },
      })]),
    ];
  }

  function overView(run) {
    const { teams, place, prize, ap, newBest } = run.result;
    const names = teamsOf(run);
    const course = A.courseOf(data, run.course);
    const line = (label, pick) => el('tr', {}, [el('th', { scope: 'row', text: label }), ...teams.map((t, i) => el('td', { className: i ? '' : 'is-me', text: pick(t) || '-' }))]);
    return [
      el('div', { className: 'pk-ath-bar', dataset: { pkAthlonPhase: 'over' } }, [el('strong', { text: `${course.nameKo} · ${place}위${newBest ? ' · 최고 점수!' : ''}` }), ptCoin(`+${apKo(ap)}`, { dataset: { pkApGain: ap } }).node]),
      win('', [el('table', { className: 'pk-ath-table' }, [
        el('thead', {}, [el('tr', {}, [el('th', { text: '' }), ...names.map((t, i) => el('th', { scope: 'col', className: i ? '' : 'is-me', text: t.nameKo }))])]),
        el('tbody', {}, [
          ...course.events.map((id, i) => line(A.eventOf(data, id).nameKo, (t) => t.scores[i])),
          line('챌린지 보너스', (t) => t.bonus.challenge), line('노미스 보너스', (t) => t.bonus.clean),
          line(`노력상(${{ dash: '대시', jump: '점프', tackle: '몸통박치기' }[run.effort]})`, (t) => t.bonus.effort), line('포인트왕', (t) => t.bonus.king), line('총점', (t) => t.total),
        ]),
      ])]),
      place === 1 ? el('p', { className: 'pk-ath-note', text: `우승했어요! 세 마리가 ${withJosa(course.medalKo, '을', '를')} 받고, 우승 상금 ${apKo(prize)}도 받았어요.` })
        : note('총점만큼 슬론포인트를 받았어요. 우승하면 메달과 상금도 받을 수 있어요.'),
      el('div', { className: 'pk-ath-acts' }, [
        ptButton('접수대로 돌아간다', { tone: 'main', dataset: { pkAthlon: 'done' }, onClick: () => {
          const { course: id, cup, team } = run;
          A.leaveCourse(ctx.rs());
          ctx.persist();
          top({ ...fresh(), course: id, cup, team: team.map((m) => m.uid) });
        } }),
      ]),
    ];
  }

  /* ------------------------------------------------------------------ counters */

  function shopView() {
    const rs = ctx.rs();
    const purse = ptCoin(apKo(athlon().ap), { dataset: { pkAp: athlon().ap } });
    const counter = facCounter({ sprite: 'trainers/reporter.png', name: '점원', line: '어서 오세요! 슬론숍에 잘 오셨습니다!', coins: [purse] });
    const row = (r, sec) => {
      const left = () => A.shopRows(data, rs).find((x) => x.slug === r.slug)?.left ?? Infinity;
      const apricorn = r.slug.endsWith('-apricorn');
      return {
        ...shopItemRow(rs, getItem(db, r.slug), {
          unit: r.ap, sec, data: { pkApItem: r.slug }, btnData: { pkApBuy: r.slug },
          max: () => (!r.lockKo && left() > 0 && athlon().ap >= r.ap && A.heldCount(rs, r.slug) < (apricorn ? A.APRICORN_MAX : 999) ? 1 : 0),
          tip: r.lockKo ? `${r.lockKo}.` : r.daily ? `하루에 ${r.daily}개까지 바꿀 수 있어요.` : '',
        }),
        count: () => A.heldCount(rs, r.slug),
        ...(r.daily ? { meta: () => (r.lockKo ? '아직 진열되지 않았어요' : `오늘 남은 수 ${left()}개`) } : {}),
      };
    };
    const pane = shopPane({
      label: '슬론숍 물건', price: apKo, single: true, verb: '바꾼다', short: '지금은 바꿀 수 없어요',
      onTrade: (entry, _qty, _total, done) => {
        const res = A.buyWithAp(data, rs, entry.key);
        done(res.ok);
        if (!act(res, res.ok ? `${withJosa(entry.name, '을', '를')} 받았어요!` : '')) return;
        purse.set(apKo(athlon().ap));
        purse.node.dataset.pkAp = athlon().ap;
        pane.sync();
      },
    });
    const goods = A.shopRows(data, rs);
    const first = (list, sec) => list.map((r, i) => row(r, i ? '' : sec));
    pane.set([...first(goods.filter((r) => !r.extra), '오늘의 진열'), ...first(goods.filter((r) => r.extra), '늘 파는 물건'), ...first(data.vending, '자동판매기')]);
    return [counter.node, pane.node];
  }

  function juiceView() {
    const rs = ctx.rs();
    const purse = ptCoin(`${num(rs.money || 0)}원`, { dataset: { pkAthlonMoney: rs.money || 0 } });
    const drink = data.juices.find((j) => j.id === ui.drink);
    const given = giveBlender(rs); // the first visit to the counter
    if (given) ctx.persist();
    return [
      facCounter({ line: drink ? `${withJosa(drink.nameKo, '을', '를')} 누구에게 먹일까요?` : given ? '규셰이커를 줄게! 규토리케이스에 넣었어. 규토리를 넣고 배틀하면 규드링크가 만들어져!'
        : '규드링크는 포켓몬의 퍼포먼스를 높이는 음료! 새로 마시면 전에 마신 효과는 사라져요.', coins: [purse] }).node,
      el('div', { className: 'pk-ath-cards' }, data.juices.map((j) => win('pk-ath-card', [
        el('span', {}, [el('strong', { text: `${j.makerKo}의 ${j.nameKo}` }), el('p', { text: effectKo(j.stars) })]),
        ptButton(`${j.price}원`, { 'aria-pressed': String(ui.drink === j.id), disabled: !(rs.money >= j.price), dataset: { pkJuice: j.id }, 'aria-label': `${j.nameKo} ${j.price}원`, onClick: () => set({ drink: ui.drink === j.id ? null : j.id }) }),
      ]))),
      drink ? facPartyPicker(db, rs, {
        check: (mon) => ({ ok: !mon.isEgg, label: mon.isEgg ? '알' : effectKo(mon.aprijuice) || '먹인다' }),
        onPick: (i) => {
          const mon = rs.party[i];
          if (act(A.buyJuice(data, rs, drink.id, mon), `${withJosa(monName(db, mon), '이', '가')} ${withJosa(drink.nameKo, '을', '를')} 마셨어요!`)) set({ drink: null });
        },
      }) : el('div', { className: 'pk-fx-acts' }, [ptButton('규셰이커를 연다', { dataset: { pkAthlonShaker: '1' }, onClick: () => ctx.openFacility('aprijuice') })]),
    ];
  }

  const cardPic = () => makeImg('items/data-card-01.png', '', { size: 32, pixel: true });

  function roomsView() {
    return [
      note(`협력의 방은 코스 총점의 ${data.rooms[0].scale}배를 기록으로 적어요. 트로피는 방마다 열 개예요.`),
      el('div', { className: 'pk-ath-rooms' }, A.museum(data, ctx.rs()).map((r) => win(`pk-ath-room ${r.open ? '' : 'is-shut'}`, [
        el('strong', {}, [el('span', { text: r.nameKo }), el('span', { text: r.open ? `${r.trophies.filter((t) => t.done).length} / ${r.trophies.length}` : '잠김' })]),
        el('p', { text: r.open ? r.introKo : r.lockKo }),
        r.open ? el('ul', { className: 'pk-ath-cups' }, r.trophies.map((t) => el('li', { className: t.done ? 'is-on' : '', dataset: { pkTrophy: t.done ? '1' : '0' } }, [
          el('b', { text: t.done ? '획득' : '아직' }), el('span', { text: t.labelKo }), el('span', { text: t.haveKo }),
        ]))) : null,
      ], { dataset: { pkRoom: `${r.id}:${r.open ? 1 : 0}` } }))),
    ];
  }

  function cardsView() {
    const rs = ctx.rs();
    const a = athlon();
    const stock = A.cardStock(data, rs);
    const no = (c) => `${String(c.no).padStart(2, '0')} ${c.nameKo}`;
    return [
      coinRow('데이터카드'),
      stock.length ? el('div', { className: 'pk-ath-cards' }, stock.map((c) => win('pk-ath-card', [el('span', { className: 'pk-ath-cardname' }, [cardPic(), no(c)]), ptButton(apKo(c.ap), {
        disabled: a.ap < c.ap, dataset: { pkCardBuy: c.no }, 'aria-label': `${no(c)} ${apKo(c.ap)}`, onClick: () => { if (act(A.buyCard(data, rs, c.no), '데이터카드를 받았어요!')) paint(); },
      })]))) : note('데이터카드를 모두 모았어요!'),
      a.cards.length ? el('div', { className: 'pk-ath-cards' }, a.cards.map((n) => data.cards.find((c) => c.no === n)).filter(Boolean).map((c) => win('pk-ath-card', [el('span', { className: 'pk-ath-cardname' }, [cardPic(), no(c)]), el('strong', { text: A.cardValue(rs, c) })], { dataset: { pkCard: c.no } })))
        : note('카드를 사면 여기에서 그 기록을 볼 수 있어요.'),
    ];
  }

  return {
    kind: A.POKEATHLON_KIND,
    facilities: Object.keys(TAB_OF),
    quick(rs) {
      if (rs.currentFlyId || ctx.world()?.stageToMapId?.[rs.stageId] !== DOME) return [];
      return [{ id: 'pokeathlon', label: '포켓슬론', sub: athlon().run ? '이어서 하기' : '참가 · 슬론숍 · 뮤지엄' }];
    },
    open: (id) => { openDome(TAB_OF[id]); },
    /** The trainer card asks for the ten records: their goals are read once somebody has any. */
    onView(rs) {
      if (!data && !loading && rs.pokeathlon?.records) loadData().catch(() => {});
    },
  };
}
