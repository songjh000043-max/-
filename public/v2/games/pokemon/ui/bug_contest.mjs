/** The bug-catching contest of the park: the desk at the gate, the grass, the three commands of its battles, and the judging (engine/bug_contest.mjs). */
import {
  afterContestBattle, chooseCaught, claimPendingPrize, CONTEST_BALLS, CONTEST_KIND, contestLead, contestOf, contestOver, contestRunning, joinBlock,
  joinContest, leaveContest, nextTable, searchContest, settleContest, stepContest,
} from '../engine/bug_contest.mjs';
import { estimateMoveDamage, moveBlockReason } from '../engine/battle.mjs';
import { itemNameKo } from '../engine/item_sources.mjs';
import { withJosa } from '../engine/josa.mjs';
import { payPoints } from '../engine/points.mjs';
import { fillLine, gateOpen } from '../engine/town_services.mjs';
import { el, facilityShell, getItem, getSpecies, itemImg, makeImg, monName, monSprite } from './menus.mjs';
import { getPlayerGender, getPlayerName, lvText } from './menu_kit.mjs';
import { facAsk, facGot } from './pt_fac.mjs';
import { ptButton, ptCategory, ptType } from './pt_kit.mjs';
import { facilityData } from './town_services.mjs';
import { assetUrl } from './assets.mjs';

const ID = 'bug_contest';

function ensureStyle() {
  if (document.getElementById('pk-contest-style')) return;
  const R = '.game-host[data-game="pokemon"]';
  const style = document.createElement('style');
  style.id = 'pk-contest-style';
  style.textContent = `
${R} .pk-bug-stat { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 14px; font-size: 13px; color: #e4e8f0; }
${R} .pk-bug-stat > span { display: inline-flex; align-items: center; gap: 5px; }
${R} .pk-bug-stat strong { color: #fff; font-variant-numeric: tabular-nums; }
${R} .pk-bug-ball { width: 16px; height: 16px; background: url("${assetUrl('ui/ball_throws/sport_ball.png')}") 0 0 / 32px auto no-repeat; image-rendering: pixelated; }
${R} .pk-bug-stat img { width: 32px; height: 28px; object-fit: contain; image-rendering: pixelated; }
${R} .pk-controls-slot .pk-bug .pk-cmd-btn, ${R} .pk-controls-slot .pk-bug-pad .pk-cmd-btn { min-width: 0; min-height: 44px; }
${R} .pk-controls-slot .pk-bug-pad .pk-cmd-btn { flex-direction: column; align-items: center; justify-content: center; gap: 1px; }
${R} .pk-bug-two { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
${R} .pk-bug-card { display: grid; justify-items: center; gap: 2px; padding: 8px 6px; border: 2px solid #314a62; background: #fff; color: #283038; text-align: center; font-size: 13px; }
${R} .pk-bug-card img { width: 64px; height: 64px; object-fit: contain; image-rendering: pixelated; }
${R} .pk-bug-rows { display: grid; gap: 4px; margin: 0; padding: 0; list-style: none; }
${R} .pk-bug-rows > li { display: grid; grid-template-columns: 26px 36px minmax(0, 1fr) auto; align-items: center; gap: 6px; min-height: 40px; padding: 3px 10px 3px 6px; border: 2px solid #acbdc5; background: #fff; color: #283038; font-size: 13px; }
${R} .pk-bug-rows > li.is-me { border-color: #d08020; background: #fff6df; }
${R} .pk-bug-rows b { text-align: center; }
${R} .pk-bug-rows img, ${R} .pk-bug-rows i { width: 36px; height: 30px; object-fit: contain; image-rendering: pixelated; }
${R} .pk-bug-rows small { display: block; color: #5b6670; line-height: 1.35; word-break: keep-all; }
${R} .pk-bug-rows strong { font-variant-numeric: tabular-nums; }
${R} .pk-bug-kinds { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 6px; }
${R} .pk-bug-kinds > span { display: grid; justify-items: center; padding: 4px 2px; border: 2px solid #acbdc5; background: #fff; color: #283038; font-size: 12px; text-align: center; word-break: keep-all; }
${R} .pk-bug-kinds img { width: 40px; height: 32px; object-fit: contain; image-rendering: pixelated; }
@media (max-width: 420px) { ${R} .pk-bug-kinds { grid-template-columns: repeat(3, minmax(0, 1fr)); } }
`;
  document.head.appendChild(style);
}

export function createBugContestFeature(ctx) {
  ensureStyle();
  const { db } = ctx;
  const cfgNow = () => facilityData(ctx)?.bugContest || null;
  const nameOf = (key) => getSpecies(db, key)?.nameKo || '포켓몬';
  const iconOf = (key) => makeImg(getSpecies(db, key)?.sprites?.box || `pokemon/box/${key}.png`, '', { pixel: true });
  const fill = (text, values) => fillLine(text, values, withJosa);
  const quietly = () => ctx.renderCurrentView({ instant: true });
  let paying = false;
  let moves = false; // the move list of the battle pad is open

  /* ---------------- the desk ---------------- */

  const atDesk = (cfg, rs) => !rs.currentFlyId && cfg.receptions.includes(rs.stageId) && gateOpen(facilityData(ctx), rs, cfg.gate);

  function openDesk() {
    if (ctx.isBusy()) return;
    const cfg = cfgNow();
    const rs = ctx.rs();
    if (!cfg || contestRunning(rs)) return;
    const player = getPlayerName(rs);
    const got = claimPendingPrize(rs);
    if (got) {
      ctx.persist();
      ctx.updateHeader();
    }
    const table = nextTable(rs);
    const lead = contestLead(rs);
    const why = joinBlock(rs);
    const { lines } = cfg;
    const shell = facilityShell(rs, {
      name: 'bug-contest',
      title: '곤충채집 대회',
      subtitle: `${cfg.placeKo} 게이트`,
      who: cfg.who,
      line: got ? fill(lines.pending.join(' '), { player }) : lines.open[contestOf(rs).day].join(' '),
      money: false,
      onClose: () => {
        ctx.closeModal();
        if (!ctx.isBusy() && !contestRunning(rs)) quietly();
      },
    });
    const others = (rs.party || []).length > 1;
    shell.content.replaceChildren(...[
      got ? facGot([itemImg(getItem(db, got), 40)], `${withJosa(itemNameKo(db, got), '을', '를')} 받았다!`) : null,
      el('p', { className: 'pk-fx-note', text: '이번 대회에서 만날 수 있는 포켓몬' }),
      el('div', { className: 'pk-bug-kinds' }, cfg.tables[table].map((r) => el('span', { dataset: { pkContestKind: r.key } }, [iconOf(r.key), nameOf(r.key), el('small', { text: `Lv.${r.minLv}~${r.maxLv}` })]))),
      el('p', { className: 'pk-fx-note', text: why || `${others ? fill(lines.lead.join(' '), { lead: monName(db, lead) }) : `${withJosa(monName(db, lead), '이', '가')} 참가합니다.`} 콤페볼 ${cfg.balls}개를 받고, 풀숲을 한 번 조사할 때마다 ${cfg.searchCost} P를 써요. 가방은 쓸 수 없어요.` }),
      el('div', { className: 'pk-fx-acts' }, [
        ptButton('참가한다', { tone: 'main', disabled: Boolean(why), dataset: { pkContest: 'join' }, onClick: join }),
      ]),
    ].filter(Boolean));
    ctx.openModal(shell.backdrop);
  }

  async function join() {
    if (ctx.isBusy()) return;
    const cfg = cfgNow();
    const rs = ctx.rs();
    const res = joinContest(db, cfg, rs);
    if (!res.ok) {
      ctx.toast(res.reason);
      return;
    }
    await ctx.persist();
    ctx.closeModal();
    ctx.renderCurrentView();
    ctx.announce(fill(cfg.lines.balls[1], { player: getPlayerName(rs) }));
  }

  /* ---------------- in the grass ---------------- */

  async function search() {
    if (ctx.isBusy() || paying) return;
    const cfg = cfgNow();
    const rs = ctx.rs();
    if (!cfg) return;
    paying = true;
    try {
      const paid = await payPoints(rs, ctx.api, cfg.searchCost, { reasonKo: '곤충채집 대회', whatKo: '풀숲을 조사하려면', devMode: ctx.devOn() });
      if (!paid.ok) {
        ctx.toast(paid.msg);
        return;
      }
      const res = searchContest(db, cfg, rs);
      if (!res.ok) {
        ctx.toast(res.reason);
        return;
      }
      moves = false;
      ctx.startBattle({ kind: 'wild', wildMon: res.mon }, { prebuilt: res.battle });
      ctx.persist(); // the meeting is settled: reloading the page meets the same Pokémon
      ctx.updateHeader();
    } finally {
      paying = false;
    }
  }

  async function finish() {
    const rs = ctx.rs();
    if (!settleContest(db, cfgNow(), rs).ok) return;
    await ctx.persist();
    ctx.updateHeader();
    ctx.renderCurrentView();
  }

  function askQuit() {
    if (ctx.isBusy()) return;
    const { run } = contestOf(ctx.rs());
    const { backdrop, close } = facAsk({
      name: 'bug-contest',
      title: '곤충채집 대회',
      say: `콤페볼이 ${run.balls}개 남았어요. ${run.caught ? `${withJosa(monName(db, run.caught), '으로', '로')} 심사를 받을까요?` : '아직 잡은 포켓몬이 없어요. 이대로 끝낼까요?'}`,
      rows: [
        ['대회를 끝낸다', { dataset: { pkContest: 'quit-yes' }, onClick: () => { ctx.closeModal(); finish(); } }],
        ['계속한다', { dataset: { pkContest: 'quit-no' }, onClick: () => close() }],
      ],
      onClose: ctx.closeModal,
    });
    ctx.openModal(backdrop);
  }

  async function choose(swap) {
    if (ctx.isBusy()) return;
    const rs = ctx.rs();
    const res = chooseCaught(rs, swap);
    if (!res.ok) return;
    if (contestOver(rs)) {
      await finish();
      return;
    }
    await ctx.persist();
    quietly();
  }

  const cmd = (id, label, sub, onClick, cls = '', disabled = false) => el('button', {
    type: 'button', className: `pk-btn pk-cmd-btn ${cls}`.trim(), disabled, dataset: { pkContest: id }, onClick,
  }, [el('strong', { text: label }), sub ? el('small', { text: sub }) : null]);

  function statRow(run) {
    return el('div', { className: 'pk-bug-stat' }, [
      el('span', { dataset: { pkContestBalls: run.balls } }, [el('i', { className: 'pk-bug-ball', 'aria-hidden': 'true' }), '콤페볼 ', el('strong', { text: `${run.balls}개` })]),
      el('span', {}, ['잡은 포켓몬 ', ...(run.caught ? [iconOf(run.caught.key), el('strong', { text: `${monName(db, run.caught)} ${lvText(run.caught)}` })] : [el('strong', { text: '없음' })])]),
    ]);
  }

  const card = (mon, label) => el('div', { className: 'pk-bug-card' }, [
    el('small', { text: label }), monSprite(db, mon, 'front', 64), el('strong', { text: `${monName(db, mon)} ${lvText(mon)}` }), el('small', { text: `HP ${mon.hp}/${mon.maxHp}` }),
  ]);

  function walkNode(cfg, run) {
    if (run.fresh) {
      return el('div', { className: 'pk-ctrl-panel pk-bug' }, [
        statRow(run),
        el('div', { className: 'pk-bug-two' }, [card(run.caught, '먼저 잡은 포켓몬'), card(run.fresh, '새로 잡은 포켓몬')]),
        el('div', { className: 'pk-ctrl-grid-2' }, [
          cmd('swap', '바꾼다', '새로 잡은 포켓몬으로', () => choose(true), 'pk-cmd-fight'),
          cmd('keep', '그대로 둔다', '먼저 잡은 포켓몬으로', () => choose(false)),
        ]),
      ]);
    }
    return el('div', { className: 'pk-ctrl-panel pk-bug' }, [
      statRow(run),
      cmd('search', '풀숲을 조사한다', ctx.devOn() ? '벌레포켓몬 찾기 · 0 P' : `벌레포켓몬 찾기 · ${cfg?.searchCost ?? 1} P`, search, 'pk-cmd-fight pk-btn-wide', !cfg),
      cmd('quit', '대회를 끝낸다', '심사받기', askQuit),
    ]);
  }

  function walkText(cfg, rs, run) {
    if (run.fresh) return [null, '먼저 잡은 포켓몬과 바꿀까?'];
    const used = CONTEST_BALLS - run.balls;
    const other = used > 0 && used % 3 === 0 && cfg?.opponents.find((o) => o.id === run.npcs[(used / 3 - 1) % 5].id);
    if (other) return [other, other.lines[0]];
    return [null, cfg && !used && !run.caught ? cfg.lines.rule.join(' ') : '바스락바스락... 풀숲 어딘가에 벌레포켓몬이 있을 것 같다!'];
  }

  /* ---------------- the judging ---------------- */

  /** What the staff say, one box after another. */
  function ceremony(cfg, rs, run) {
    const { rows, place, prize, held, stored, healed, name } = run.result;
    const { lines } = cfg;
    const player = getPlayerName(rs);
    const at = (i, key) => {
      const row = rows[i];
      const o = row.me ? null : cfg.opponents.find((x) => x.id === row.id);
      const text = lines[key].map((t) => fill(t, { mon: nameOf(row.species), title: o?.titleKo || '', name: o?.nameKo || player }).replace(/\s+/g, ' ').trim());
      return [...text, fill(lines.score, { score: row.score })];
    };
    const announced = [2, 1, 0].flatMap((i) => (rows[i].species ? at(i, ['first', 'second', 'third'][i]) : []));
    return [
      ...(run.balls <= 0 ? lines.outOfBalls : lines.wait),
      ...lines.judge,
      ...announced,
      fill(lines.prize[Math.min(place, 4) - 1], { name: player, item: itemNameKo(db, prize) }),
      ...(held ? lines.held.map((t) => fill(t, { name: player })) : []),
      ...(run.partyBak.length > 1 ? lines.returned : []),
      ...(stored === 'pc' ? [`지닌 포켓몬이 가득하므로 ${withJosa(name, '은', '는')} 박스로 전송되었다!`] : []),
      ...(healed ? ['지친 포켓몬들을 모두 회복시켜 드렸습니다!'] : []),
      ...lines.end,
    ];
  }

  function rankTable(cfg, rs, run) {
    const { rows, place } = run.result;
    return el('ol', { className: 'pk-bug-rows', 'aria-label': '대회 순위' }, rows.map((row, i) => {
      const o = row.me ? null : cfg.opponents.find((x) => x.id === row.id);
      return el('li', { className: row.me ? 'is-me' : '', dataset: { pkContestRank: i + 1 } }, [
        el('b', { text: `${i + 1}` }),
        row.species ? iconOf(row.species) : el('i', { 'aria-hidden': 'true' }),
        el('span', {}, [el('span', { text: `${o ? `${o.titleKo} ${o.nameKo}` : getPlayerName(rs)} · ${row.species ? nameOf(row.species) : '잡지 못함'}` }), o ? el('small', { text: o.lines[place === 1 ? 2 : 1] }) : null]),
        el('strong', { text: `${row.score}점` }),
      ]);
    }));
  }

  async function next() {
    if (ctx.isBusy()) return;
    const cfg = cfgNow();
    const rs = ctx.rs();
    const { run } = contestOf(rs);
    if (!cfg || !run?.result) return;
    const said = ceremony(cfg, rs, run);
    if (run.phase === 'judge') {
      run.line += 1;
      if (run.line >= said.length - 1) run.phase = 'prize';
      // Drawn before it is saved: a quick second tap meets the next line's button, never this one again.
      ctx.renderCurrentView();
      await ctx.persist();
      return;
    }
    const { prize, held } = run.result;
    leaveContest(rs);
    await ctx.persist();
    ctx.renderCurrentView();
    if (!held) ctx.announce(ctx.gotItemLine ? `${withJosa(itemNameKo(db, prize), '을', '를')} 받았다!` : '');
  }

  function renderView({ instant = false } = {}) {
    const cfg = cfgNow();
    const rs = ctx.rs();
    const { run } = contestOf(rs);
    ctx.stageUI.setRoadTrainers([], { visible: false });
    if (cfg) ctx.stageUI.setBackdrop(cfg.scene);
    const [sprite, nameKo] = cfg?.who || ['', ''];
    if (run.result) {
      const said = cfg ? ceremony(cfg, rs, run) : ['...'];
      ctx.stageUI.showSpeaker({ sprite, nameKo, text: said[Math.min(run.line, said.length - 1)], instant });
      ctx.renderControls('custom', { node: el('div', { className: 'pk-ctrl-panel pk-bug' }, [
        run.phase === 'prize' && cfg ? rankTable(cfg, rs, run) : null,
        cmd('next', run.phase === 'prize' ? '자연공원으로 돌아간다' : '다음 ▶', '', next, 'pk-cmd-fight pk-btn-wide', !cfg),
      ]) });
      return true;
    }
    if (contestOver(rs) && cfg) {
      // Left without a ball or a fighter (a game closed at that very moment): straight to the judges.
      settleContest(db, cfg, rs);
      ctx.persist();
      return renderView({ instant });
    }
    const [who, text] = walkText(cfg, rs, run);
    ctx.stageUI.showSpeaker({
      sprite: who?.sprite || `trainers/johto/player_${getPlayerGender(rs) === 'female' ? 'female' : 'male'}_front.png`,
      nameKo: who ? `${who.titleKo} ${who.nameKo}` : cfg?.placeKo || '', text, instant,
    });
    ctx.renderControls('custom', { node: walkNode(cfg, run) });
    return true;
  }

  /* ---------------- battle pad ---------------- */

  function movePad(battle, { busy, act }) {
    const mon = battle.playerSide.team[battle.playerSide.activeIdx];
    const list = mon.moves.map((m, index) => {
      const move = db.moves[m.slug];
      const why = ctx.devOn() ? '' : moveBlockReason(db, battle, 'player', m.slug);
      const { eff = 1 } = move.category === 'status' ? {} : estimateMoveDamage(db, battle, 'player', { ...move, ...m }) || {};
      const note = move.category === 'status' || eff === 1 ? '' : eff === 0 ? ' · 효과 없음' : eff > 1 ? ' · 효과 굉장' : ' · 효과 별로';
      return el('button', {
        type: 'button', className: 'pk-move-btn', disabled: busy || !(m.pp > 0) || Boolean(why), title: why || '', onClick: () => { moves = false; act({ type: 'move', moveIdx: index }); },
      }, [
        el('div', { className: 'pk-move-top' }, [el('span', { className: 'pk-move-name', text: move.nameKo }), ptType(db, move.type)]),
        el('div', { className: 'pk-move-bottom' }, [ptCategory(move.category), el('span', { className: 'pk-move-meta', text: why ? '지금은 못 써요' : `PP ${m.pp}${note || `/${m.maxPp}`}` })]),
      ]);
    });
    const stuck = mon.moves.every((m) => !(m.pp > 0) || moveBlockReason(db, battle, 'player', m.slug));
    return el('div', { className: 'pk-subctrl pk-pt' }, [
      stuck ? ptButton('발버둥 · 쓸 수 있는 기술이 없어요', { tone: 'warn', disabled: busy, onClick: () => { moves = false; act({ type: 'move', moveIdx: 0 }); } }) : el('div', { className: 'pk-ctrl-grid-2 pk-moves-grid' }, list),
      ptButton('돌아간다', { disabled: busy, dataset: { pkContest: 'back' }, onClick: () => { moves = false; ctx.renderControls('battle'); } }),
    ]);
  }

  return {
    kind: CONTEST_KIND,
    facilities: [ID],
    ownsLoss: true,
    open: openDesk,
    quick(rs) {
      const cfg = cfgNow();
      return cfg && atDesk(cfg, rs) ? [{ id: ID, label: `곤충채집 대회${contestOf(rs).pendingPrize ? ' · 맡아 둔 상품' : ''}`, sub: '벌레포켓몬 잡기 대회' }] : [];
    },
    ownsView: contestRunning,
    locationKo: (rs) => (contestRunning(rs) ? `${cfgNow()?.placeKo || ''} 곤충채집 대회` : ''),
    guideKo(rs) {
      if (!contestRunning(rs)) return '';
      const { run } = contestOf(rs);
      return run.result ? '심사 결과를 들으세요' : `강해 보이는 벌레포켓몬을 잡으세요 · 남은 콤페볼 ${run.balls}개`;
    },
    renderView,
    step: (battle, action) => stepContest(db, cfgNow() || { ball: 'sport-ball' }, ctx.rs(), battle, action),
    battleControls(battle, pad) {
      const { busy, act } = pad;
      if (moves && !busy) return movePad(battle, pad);
      const { run } = contestOf(ctx.rs());
      const cost = ctx.devOn() ? '0 P' : '1 P';
      return el('div', { className: 'pk-ctrl-grid-2 pk-cmd-pad pk-bug-pad' }, [
        cmd('fight', '싸우기', `기술 선택 · ${cost}`, () => { moves = true; ctx.renderControls('battle'); }, 'pk-cmd-fight', busy),
        el('button', {
          type: 'button', className: 'pk-btn pk-cmd-btn pk-cmd-bag', disabled: busy || !(run?.balls > 0), dataset: { pkContest: 'ball', pkContestBalls: run?.balls ?? 0 }, onClick: () => act({ type: 'ball' }),
        }, [el('strong', { text: '콤페볼' }), el('small', { text: `남은 볼 ${run?.balls ?? 0}개 · ${cost}` })]),
        cmd('run', '도망', '풀숲으로 돌아가기', () => act({ type: 'run' }), 'pk-cmd-run', busy),
      ]);
    },
    afterBattle() {
      moves = false;
      const rs = ctx.rs();
      const cfg = cfgNow();
      if (afterContestBattle(rs) && cfg) settleContest(db, cfg, rs);
    },
    blocksSpeed: (rs) => (contestRunning(rs) ? '곤충채집 대회 중이에요.' : ''),
  };
}
