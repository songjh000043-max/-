/**
 * Survival Area: the Battleground café and the advanced move tutor; the dojo of the Gym Leaders; the two other shard tutors and Grandma Wilma's
 * house (facility contract: `features` in main.mjs). Rules live in engine/battleground.mjs. Also those who are met a few at a time and the owner
 * of the lost phone, where the facilities file of the region has them (engine/rotation.mjs).
 */
import { isOpen, tapOnce } from './menu_kit.mjs';
import * as B from '../engine/battleground.mjs';
import * as T from '../engine/rotation.mjs';
import { costTag } from '../engine/points.mjs';
import { formatStoryText } from '../engine/story.mjs';
import { SPHERE_COLORS, SPHERE_NAMES, sphereTotal } from '../engine/underground.mjs';
import { keepScroll } from './battle_controls.mjs';
import { tutorPanel } from './frontier.mjs';
import { withJosa } from '../engine/josa.mjs';
import { readJson } from '../engine/region.mjs';
import { getTownForStage } from '../engine/story.mjs';
import { createNotice, el, facilityPartyPicker, facilityShell, formatMoney, getTypeKo, makeImg, monName, renderMoveLearnModal } from './menus.mjs';
import { facModal } from './pt_fac.mjs';
import { playLearn } from './pt_learn.mjs';


const R = '.game-host[data-game="pokemon"]';
const CSS = `
${R} .pk-bgw .pk-btn, ${R} .pk-bgw .pk-tab, ${R} .pk-bgw .pk-fac-chip { min-height: 40px; }
${R} .pk-bgw .pk-btn { white-space: normal; word-break: keep-all; }
${R} .pk-bg-body > :is(p, .pk-bg-small, .pk-bg-have, .pk-fr-title) { color: #fff; text-shadow: 1px 1px 0 #292929; }
${R} .pk-bg-body { display: flex; flex-direction: column; gap: 10px; min-width: 0; }
${R} .pk-bg-body p { margin: 0; line-height: 1.5; word-break: keep-all; }
${R} .pk-bg-body img { image-rendering: pixelated; }
${R} .pk-bg-small { font-size: 12px; color: var(--muted); line-height: 1.45; word-break: keep-all; }
${R} .pk-bg-have { display: flex; flex-wrap: wrap; gap: 2px 10px; }
${R} .pk-bg-have > span { white-space: nowrap; }
${R} .pk-bg-list { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(290px, 100%), 1fr)); gap: 8px; }
${R} .pk-bg-guest {
  display: grid; grid-template-columns: 64px minmax(0, 1fr); gap: 4px 12px; align-items: center; padding: 10px 12px 12px 8px;
  border: 2px solid #314a62; border-radius: 0; background: var(--surface); min-width: 0;
}
${R} .pk-bg-guest.is-done { background: var(--sub); }
${R} .pk-bg-guest.is-done > img { opacity: .55; }
${R} .pk-bg-text { display: flex; flex-direction: column; gap: 3px; min-width: 0; }
${R} .pk-bg-text strong { font-size: 14px; }
${R} .pk-bg-line { min-height: 36px; font-size: 13px; line-height: 1.4; word-break: keep-all; }
${R} .pk-bg-guest > .pk-btn { grid-column: 1 / -1; margin-left: 4px; }
${R} .pk-bg-talk { display: flex; align-items: center; gap: 12px; }
${R} .pk-bg-call { display: flex; flex-direction: column; gap: 4px; }
${R} .pk-bg-call p { font-size: 14px; }
${R} .pk-bg-board { display: grid; grid-template-columns: repeat(auto-fill, minmax(84px, 1fr)); gap: 8px; }
${R} .pk-bg-stamp {
  position: relative; display: flex; flex-direction: column; align-items: center; gap: 2px; padding: 8px 4px; border: 2px solid #314a62;
  border-radius: 0; background: var(--sub); text-align: center; min-width: 0;
}
${R} .pk-bg-stamp strong { font-size: 13px; }
${R} .pk-bg-stamp:not(.is-on) img { filter: grayscale(1); opacity: .35; }
${R} .pk-bg-stamp:not(.is-on) strong { color: var(--muted); font-weight: 500; }
${R} .pk-bg-stamp.is-on { background: var(--surface); }
${R} .pk-bg-stamp small { font-size: 12px; color: var(--muted); }
${R} .pk-bg-count { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; }
${R} .pk-bg-chips { display: flex; flex-wrap: wrap; align-self: flex-start; max-width: 100%; border: 2px solid #c56a41; background: #f6ac52; }
@container pk-modal (max-width: 420px) {
  ${R} .pk-bg-line { min-height: 0; }
}
`;

function ensureStyles() {
  if (document.getElementById('pk-battleground-style')) return;
  document.head.appendChild(el('style', { id: 'pk-battleground-style', text: CSS }));
}

/** "… 모자라요" under a move the player cannot pay for yet, in the coin of that move. */
const SHORT_KO = {
  bp: (o, left) => `${left} BP`,
  sphere: (o, left) => `${SPHERE_NAMES[o.sphere[0]]} ${left}`,
  scale: (o, left) => `하트비늘 ${left}개`,
  shard: (o, left) => `조각 ${left}개`,
};

const small = (text, dataset) => el('span', { className: 'pk-bg-small', text, dataset });
const btn = (text, onClick, { primary = false, disabled = false, data, label } = {}) => el('button', {
  type: 'button', className: `pk-btn ${primary ? 'pk-btn-primary' : ''}`.trim(), disabled, dataset: data, 'aria-label': label, onClick,
}, text);

/** Ids of the windows `facilities.rotations` and `facilities.lost` open. */
const ROTATION = 'rotation:';
const rotationId = (id) => (String(id).startsWith(ROTATION) ? id.slice(ROTATION.length) : '');
const LOST = 'lost_item';

export function createBattlegroundFeature(ctx) {
  ensureStyles();
  const { db } = ctx;
  let data = null;
  let loading = null;
  let modal = null;
  let notice = null;
  // Choices on screen only; everything that matters is saved in rs.battleground.
  let ui = {};
  const state = () => ctx.rs().battleground;

  function loadData() {
    if (!loading) {
      loading = readJson(new URL('../data/battleground.json', import.meta.url).href).then((json) => { data = json; }).catch((err) => { loading = null; throw err; });
    }
    return loading;
  }

  /** The name on the window: `[title, subtitle]`. */
  const TITLES = { battleground: ['승부처', '톱 트레이너 카페'], dojo: ['격투도장', '체육관 관장과 재대결'] };

  /** `id` = facility id; the window opens at once and fills in when its data is there (the dojo reads the region's own). */
  async function openWindow(id, keep = {}) {
    const ready = () => data || id === 'dojo' || id === LOST || Boolean(rotationId(id));
    const house = B.SHARD_HOUSES[id];
    const rotation = T.rotationOf(db, rotationId(id));
    const title = rotation ? [rotation.titleKo, rotation.enterKo] : id === LOST ? [T.lostOf(db).titleKo, T.lostOf(db).placeKo] : TITLES[id];
    ui = { id, tab: 'today', mon: -1, coin: house ? 'shard' : 'bp', talk: null, ...keep };
    const content = el('div', { className: 'pk-bg-body' });
    modal = facModal({
      name: rotationId(id) || id, title: title?.[0] || '기술가르침 집', subtitle: title?.[1] || (house ? `${house.placeKo} · 조각과 교환` : '고급 기술'),
      size: 'pk-modal-md', onClose: ctx.closeModal, bodyChildren: [content],
    });
    modal.panel.classList.add('pk-bgw', 'pk-fr');
    modal.content = content;
    notice = createNotice(modal.panel);
    const mine = modal;
    if (ready()) paint();
    else content.replaceChildren(el('div', { className: 'pk-empty', text: '불러오는 중이에요…' }));
    ctx.openModal(modal.backdrop);
    if (ready()) return;
    try {
      await loadData();
    } catch {
      if (mine !== modal || !isOpen(mine.backdrop)) return;
      content.replaceChildren(el('div', { className: 'pk-empty', text: '정보를 불러오지 못했어요.' }),
        btn('다시 불러온다', () => openWindow(id, keep), { primary: true }));
      return;
    }
    if (mine === modal && isOpen(mine.backdrop)) paint();
  }

  function paint() {
    const { content } = modal;
    const focused = document.activeElement;
    if (focused && content.contains(focused)) focused.blur();
    const nodes = { battleground: cafeView, dojo: dojoView, [LOST]: lostView }[ui.id]?.() || (rotationId(ui.id) ? rotationView(rotationId(ui.id)) : tutorView());
    keepScroll(content, () => content.replaceChildren(...nodes.filter(Boolean)));
  }
  const set = (next) => { ui = { ...ui, ...next }; paint(); };

  /* ---------------- café ---------------- */

  function cafeView() {
    const rs = ctx.rs();
    const lock = B.lockReason(rs, ctx.devOn());
    if (lock) return [el('div', { className: 'pk-note', dataset: { bgLock: '1' }, text: `${lock}.` })];
    if (B.syncDay(rs)) ctx.persist();
    const stamps = state().defeatedIds.length;
    return [
      el('div', { className: 'pk-tabs', role: 'tablist' }, [['today', '오늘 손님'], ['stamps', `도장판 ${stamps}/${B.TRAINER_IDS.length}`]].map(([id, label]) => el('button', {
        type: 'button', className: `pk-tab ${ui.tab === id ? 'is-active' : ''}`, role: 'tab', 'aria-selected': String(ui.tab === id),
        dataset: { bgTab: id }, text: label, onClick: () => { modal.body.scrollTop = 0; set({ tab: id }); },
      }))),
      ...(ui.tab === 'today' ? todayView(rs) : stampsView()),
    ];
  }

  function todayView(rs) {
    const dev = ctx.devOn();
    const { lineupIds, clearedTodayIds, defeatedIds } = state();
    const talker = ui.talk && B.trainerOf(ui.talk.id);
    const tired = !B.canFight(rs);
    return [
      talker ? el('div', { className: 'pk-card-sub pk-bg-talk', dataset: { bgTalk: ui.talk.won ? 'win' : 'lose' } }, [
        makeImg(talker.sprite, '', { size: 56 }),
        el('span', { className: 'pk-bg-text' }, [small(talker.nameKo), el('strong', { text: ui.talk.won ? talker.win : talker.lose }), ui.talk.note ? small(ui.talk.note) : null]),
      ]) : el('p', { className: 'pk-bg-small', text: '이름난 트레이너들이 쉬어 가는 카페예요. 손님은 날마다 바뀌고, 한 사람과 하루 한 번 이길 수 있어요.' }),
      tired ? el('div', { className: 'pk-note', dataset: { bgTired: '1' }, text: '싸울 수 있는 포켓몬이 없어요. 포켓몬센터에서 쉬고 오세요.' }) : null,
      el('div', { className: 'pk-bg-list' }, lineupIds.map((id) => {
        const t = B.trainerOf(id);
        const done = clearedTodayIds.includes(id);
        const levels = data.teams[id].map((s) => s.level);
        return el('div', { className: `pk-bg-guest ${done ? 'is-done' : ''}`, dataset: { bgGuest: id } }, [
          makeImg(t.sprite, '', { size: 64 }),
          el('span', { className: 'pk-bg-text' }, [
            small(t.titleKo),
            el('strong', { text: `${t.nameKo}${defeatedIds.includes(id) ? ' · 도장 받음' : ''}` }),
            el('span', { className: 'pk-bg-line', text: done ? t.win : t.hello }),
            small(`${t.themeKo} · Lv.${Math.min(...levels)}~${Math.max(...levels)} ${levels.length}마리 · 상금\u00a0${formatMoney(B.prizeOf(data, id))}`),
          ]),
          btn(done ? '오늘은 이겼어요' : '승부한다', () => fight(id), {
            primary: !done, disabled: Boolean(B.challengeBlock(rs, id, { devMode: dev })), data: { bgFight: id }, label: `${t.nameKo} ${done ? '오늘은 이겼어요' : '승부한다'}`,
          }),
        ]);
      })),
      dev ? btn('오늘 손님을 바꾼다', () => {
        B.rerollGuests(rs);
        ctx.persist();
        set({ talk: null });
      }, { data: { bgReroll: '1' } }) : null,
    ];
  }

  function stampsView() {
    const { defeatedIds, wins } = state();
    const all = B.allDefeated(ctx.rs());
    return [
      el('div', { className: 'pk-card-sub pk-bg-count', dataset: { bgTrophy: all ? '1' : '0' } }, [
        el('span', { className: 'pk-bg-text' }, [
          el('strong', { text: all ? '열세 명을 모두 이겼어요!' : `${B.TRAINER_IDS.length - defeatedIds.length}명 더 이기면 트로피를 받아요` }),
          small(`승부처에서 ${wins}번 이겼어요.`),
        ]),
        all ? el('span', { className: 'pk-fr-medal is-gold' }, [el('i', { 'aria-hidden': 'true' }), '올클리어 트로피']) : null,
      ]),
      el('div', { className: 'pk-bg-board' }, B.TRAINERS.map((t) => {
        const on = defeatedIds.includes(t.id);
        return el('div', { className: `pk-bg-stamp ${on ? 'is-on' : ''}`, dataset: { bgStamp: `${t.id}:${on ? 1 : 0}` } }, [
          makeImg(t.sprite, '', { size: 56 }), el('strong', { text: t.nameKo }), el('small', { text: on ? '이겼어요' : '아직이에요' }),
        ]);
      })),
    ];
  }

  /* ---------------- dojo ---------------- */

  function dojoView() {
    const rs = ctx.rs();
    const devMode = ctx.devOn();
    const lock = B.lockReason(rs, devMode);
    if (lock) return [el('div', { className: 'pk-note', dataset: { bgLock: '1' }, text: `${lock}.` })];
    if (B.syncDojo(rs)) ctx.persist();
    const leaders = B.dojoLeaders(db, rs);
    const talker = ui.talk && leaders.find((l) => l.id === ui.talk.id);
    const beaten = leaders.filter((l) => l.wins > 0).length;
    return [
      talker ? el('div', { className: 'pk-card-sub pk-bg-talk', dataset: { bgTalk: ui.talk.won ? 'win' : 'lose' } }, [
        makeImg(talker.trainer.sprite, '', { size: 56 }),
        el('span', { className: 'pk-bg-text' }, [small(talker.trainer.nameKo), el('strong', { text: ui.talk.won ? talker.trainer.outro : '좋은 승부였어. 언제든 다시 도전해 줘!' }), ui.talk.note ? small(ui.talk.note) : null]),
      ]) : el('p', { className: 'pk-bg-small', text: '전화번호를 받은 체육관 관장이 도장에 와서 기다려요. 한 사람과 하루 한 번 이길 수 있고, 져도 잃는 것은 없어요.' }),
      B.canFight(rs) ? null : el('div', { className: 'pk-note', dataset: { bgTired: '1' }, text: '싸울 수 있는 포켓몬이 없어요. 포켓몬센터에서 쉬고 오세요.' }),
      el('div', { className: 'pk-fr-title', dataset: { bgDojo: `${beaten}/${leaders.length}` }, text: `재대결에서 이긴 관장 ${beaten} / ${leaders.length}` }),
      el('div', { className: 'pk-bg-list' }, leaders.map((l) => {
        const closed = !l.phone && !devMode;
        const done = l.today && !devMode;
        const label = done ? '오늘은 이겼어요' : closed ? '전화번호가 없어요' : '승부한다';
        return el('div', { className: `pk-bg-guest ${done || closed ? 'is-done' : ''}`, dataset: { bgGuest: l.id } }, [
          makeImg(l.trainer.sprite, '', { size: 64 }),
          el('span', { className: 'pk-bg-text' }, [
            small(l.trainer.titleKo.split(' · ')[0]),
            el('strong', { text: `${l.trainer.nameKo}${l.wins ? ` · ${l.wins}번 이김` : ''}` }),
            el('span', { className: 'pk-bg-line', text: closed ? '체육관에서 이기면 전화번호를 받아요.' : done ? l.trainer.outro : l.trainer.intro }),
            small(`${getTypeKo(db, l.type)} · Lv.${Math.min(...l.levels)}~${Math.max(...l.levels)} ${l.levels.length}마리 · 상금\u00a0${formatMoney(l.prize)}`),
          ]),
          btn(label, () => fight(l.id), {
            primary: !done && !closed, disabled: Boolean(B.dojoBlock(db, rs, l.id, { devMode })), data: { bgFight: l.id }, label: `${l.trainer.nameKo} ${label}`,
          }),
        ]);
      })),
    ];
  }

  /* ---------------- a few at a time ---------------- */

  const tale = (text, values = null) => formatStoryText(text, ctx.rs(), db, values);
  const talkOf = (team) => (ui.talk && team ? el('div', { className: 'pk-card-sub pk-bg-talk', dataset: { bgTalk: ui.talk.won ? 'win' : 'lose' } }, [
    makeImg(team.sprite, '', { size: 56 }),
    el('span', { className: 'pk-bg-text' }, [small(team.nameKo), el('strong', { text: ui.talk.won ? tale(team.outro) : '좋은 승부였어요. 언제든 다시 겨룰 수 있어요!' }), ui.talk.note ? small(ui.talk.note) : null]),
  ]) : null);
  const tiredNote = (rs) => (B.canFight(rs) ? null : el('div', { className: 'pk-note', dataset: { bgTired: '1' }, text: '싸울 수 있는 포켓몬이 없어요. 포켓몬센터에서 쉬고 오세요.' }));

  function rival(team, { beaten = false, block = '' } = {}) {
    const levels = team.party.map((m) => m.level);
    const [low, high] = [Math.min(...levels), Math.max(...levels)];
    const label = beaten ? '이겼어요' : '승부한다';
    const line = beaten ? team.rematchLineKo || team.outro : team.intro;
    return el('div', { className: `pk-bg-guest ${beaten ? 'is-done' : ''}`, dataset: { bgGuest: team.id } }, [
      makeImg(team.sprite, '', { size: 64 }),
      el('span', { className: 'pk-bg-text' }, [
        small(team.titleKo), el('strong', { text: team.nameKo }), line ? el('span', { className: 'pk-bg-line', text: tale(line) }) : null,
        small(`Lv.${low === high ? low : `${low}~${high}`} ${levels.length}마리 · 상금\u00a0${formatMoney(team.prizeMult * 4 * high)}`),
      ]),
      btn(label, () => fight(team.id), { primary: !beaten, disabled: beaten || Boolean(block), data: { bgFight: team.id }, label: `${team.nameKo} ${label}` }),
    ]);
  }

  function rotationView(id) {
    const rs = ctx.rs();
    const cfg = T.rotationOf(db, id);
    const lock = T.rotationLock(db, rs, id, ctx.devOn());
    if (lock) return [el('div', { className: 'pk-note', dataset: { bgLock: '1' }, text: `${lock}.` })];
    if (!T.rotationList(db, rs, id)) { // the first list is there from the start
      T.newRotation(db, rs, id, newSeed(), ctx.devOn());
      ctx.persist();
    }
    const { teams, won, all } = T.rotationList(db, rs, id);
    const cost = all ? 0 : ctx.priceOf('field');
    return [
      talkOf(teams.find(({ team }) => team.id === ui.talk?.id)?.team) || el('p', { className: 'pk-bg-small', text: cfg.noteKo }),
      all ? el('div', { className: 'pk-note', dataset: { bgAll: '1' }, text: cfg.allKo }) : tiredNote(rs),
      el('div', { className: 'pk-fr-title', dataset: { bgWon: `${won}/${teams.length}` }, text: `이긴 ${cfg.whoKo} ${won} / ${teams.length}` }),
      el('div', { className: 'pk-bg-list' }, teams.map(({ team, beaten }) => rival(team, { beaten, block: T.rotationBlock(db, rs, id, team.id) }))),
      btn(`${cfg.newKo}${costTag(cost)}`, tapOnce(() => renew(id, cost)), { primary: all, data: { bgRenew: id } }),
    ];
  }
  const newSeed = () => Math.floor(Math.random() * 0xffffffff);

  async function renew(id, cost) {
    const cfg = T.rotationOf(db, id);
    const mine = modal;
    const seed = newSeed(); // once, for the try and the deed
    const res = await ctx.payFor({ cost, reasonKo: `${cfg.titleKo} ${cfg.enterKo}`, whatKo: '새로 시작하려면', run: (r) => T.newRotation(db, r, id, seed, ctx.devOn()) });
    if (!res) return;
    if (res.ok) {
      await ctx.persist();
      ctx.updateHeader();
    }
    if (mine !== modal || !isOpen(mine.backdrop)) return;
    if (res.ok) set({ talk: null });
    else notice(res.reason, true);
  }

  /* ---------------- the lost phone ---------------- */

  /** What was said, line by line, under the name of whoever said it. */
  const said = (head, lines, data) => el('div', { className: 'pk-card-sub pk-bg-call', dataset: { bgCall: data } }, [
    small(head), ...lines.map((line) => el('p', { text: tale(line, { count: ctx.rs().badges?.length || 0 }) })),
  ]);

  function lostView() {
    const rs = ctx.rs();
    const cfg = T.lostOf(db);
    const owner = T.ownerOf(db, rs);
    const state = T.lostState(db, rs, ctx.devOn());
    const { phase, calls, team, left, won, total } = state;
    if (ui.scene != null) {
      const parts = [owner.meet, [owner.gave, ...owner.thanks], [owner.again, ...owner.bye]];
      const last = ui.scene === parts.length - 1;
      return [said(`${cfg.placeKo} · ${owner.nameKo}`, parts[ui.scene], `scene:${ui.scene}`),
        btn(last ? '작별 인사를 한다' : '다음', () => (last ? leaveLost() : set({ scene: ui.scene + 1 })), { primary: true, data: { bgScene: String(ui.scene) } })];
    }
    if (phase === 'shut' || phase === 'done') return [el('div', { className: 'pk-note', dataset: { bgLock: '1' }, text: '지금은 아무것도 떨어져 있지 않아요.' })];
    if (phase === 'ring') {
      return [
        el('p', { className: 'pk-bg-small', text: '유원지 바닥에 누군가의 라이브캐스터가 떨어져 있어요.' }),
        btn('줍는다', tapOnce(async () => {
          if (!T.pickUpLost(db, ctx.rs(), ctx.devOn())) return;
          await ctx.persist();
          notice(ctx.gotItemLine(db.items[cfg.item].nameKo));
          paint();
        }), { primary: true, data: { bgPick: '1' } }),
      ];
    }
    const talk = phase === 'meet' ? [...owner.strong, ...owner.come] : calls ? owner.calls[calls - 1] : owner.first;
    return [
      calls || phase === 'meet' ? null : el('div', { className: 'pk-note', text: cfg.ring.map((line) => tale(line)).join(' ') }),
      said(`${owner.nameKo}에게서 온 전화`, talk, phase === 'meet' ? 'come' : String(calls)),
      talkOf(ui.talk && T.teamOfLost(db, ui.talk.id)),
      el('div', { className: 'pk-fr-title', dataset: { bgWon: `${won}/${total}` }, text: `${cfg.placeKo}에서 이긴 트레이너 ${won} / ${total}` }),
      phase === 'fight' ? tiredNote(rs) : null,
      phase === 'fight' ? el('div', { className: 'pk-bg-list' }, [rival(team, { block: T.lostBlock(db, rs, team.id) })]) : null,
      phase === 'wait' ? el('div', { className: 'pk-note', dataset: { bgLeft: String(left) }, text: `배틀을 ${left}번 더 하면 ${owner.nameKo}에게서 다시 전화가 와요. 어디에서 누구와 싸워도 돼요.` }) : null,
      phase === 'meet' ? btn(`${cfg.placeKo}에서 만난다`, tapOnce(async () => {
        if (!T.giveLostBack(db, ctx.rs())) return;
        set({ scene: 0 });
        await ctx.persist();
      }), { primary: true, data: { bgMeet: '1' } }) : null,
    ];
  }

  function leaveLost() {
    ctx.closeModal();
    if (!ctx.isBusy()) ctx.renderCurrentView({ instant: true });
  }

  /** The phone rings wherever the player is; what was said stays in the window until the next call. */
  function tellCall(rs, lines) {
    if (!lines) return;
    const cfg = T.lostOf(db);
    const { team } = T.lostState(db, rs);
    const town = ctx.world().towns.find((t) => t.id === cfg.town)?.nameKo || '';
    ctx.announce(`${T.ownerOf(db, rs).nameKo}에게서 전화가 왔다! 「${tale(lines[0])}」`);
    ctx.announce(`${town}의 ${cfg.placeKo}에서 ${team.titleKo} ${withJosa(team.nameKo, '이', '가')} 기다린다!`);
  }

  async function fight(id) {
    const rs = ctx.rs();
    if (ctx.isBusy() || rs.activeBattle) return;
    const list = rotationId(ui.id);
    if (list || ui.id === LOST) {
      const held = list ? T.rotationBlock(db, rs, list, id) : T.lostBlock(db, rs, id);
      if (held) {
        notice(`${held}.`, true);
        return;
      }
      const bout = list ? T.rotationOptions(db, rs, list, id) : T.lostOptions(db, rs);
      ctx.closeModal();
      await ctx.startBattle(bout, { word: bout.enemyTrainer.intro || '' });
      return;
    }
    const dojo = ui.id === 'dojo';
    const reason = dojo ? B.dojoBlock(db, rs, id, { devMode: ctx.devOn() }) : B.challengeBlock(rs, id, { devMode: ctx.devOn() });
    if (reason) {
      notice(`${reason}.`, true);
      return;
    }
    const opts = dojo ? B.dojoOptions(db, rs, id) : B.battleOptions(db, data, rs, id);
    ctx.closeModal();
    // A gym-leader class battle: main.mjs shows the VS cut-in after the trainer's line.
    await ctx.startBattle(opts, { word: opts.enemyTrainer.intro });
  }

  /* ---------------- tutor ---------------- */

  function tutorView() {
    const rs = ctx.rs();
    const house = B.SHARD_HOUSES[ui.id];
    const lock = house ? '' : B.lockReason(rs, ctx.devOn());
    if (lock) return [el('div', { className: 'pk-note', dataset: { bgLock: '1' }, text: `${lock}.` })];
    const coin = B.COINS[ui.coin];
    const table = ui.coin === 'shard' ? B.shardTable(db, data, house?.place || 'survival_area') : data;
    const have = ui.coin === 'bp' ? [`가진 BP ${Number(rs.frontier.bp || 0).toLocaleString('ko-KR')}`]
      : ui.coin === 'scale' ? [`가진 하트비늘 ${Number(rs.bag?.['heart-scale'] || 0)}개`]
        : ui.coin === 'shard' ? ['가진 조각', ...B.SHARD_COLORS.map((c) => `${B.SHARD_NAMES[c]} ${B.shardCount(rs, c)}`)]
          : ['가진 구슬', ...SPHERE_COLORS.map((c) => `${SPHERE_NAMES[c]} ${sphereTotal(rs, c)}`)];
    const back = () => openWindow(ui.id, { mon: ui.mon, coin: ui.coin });
    return [
      house ? null : el('div', { className: 'pk-bg-chips', role: 'group', 'aria-label': '무엇으로 낼까요' }, Object.entries(B.COINS).map(([id, c]) => el('button', {
        type: 'button', className: `pk-fac-chip ${ui.coin === id ? 'is-on' : ''}`, 'aria-pressed': String(ui.coin === id), dataset: { bgCoin: id },
        text: c.nameKo, onClick: () => set({ coin: id }),
      }))),
      el('div', { className: 'pk-bg-small pk-bg-have', dataset: { bgHave: ui.coin } }, have.map((text) => el('span', { text }))),
      ui.coin === 'sphere' ? small('구슬은 크기를 합쳐서 내요. 딱 맞지 않으면 가장 덜 남게 내고, 거스름은 없어요.') : null,
      ...tutorPanel(ctx, table, {
        selected: ui.mon, coin, labelKo: coin.labelKo, shortKo: SHORT_KO[ui.coin],
        intro: house ? '색깔 조각을 가져오면 특별한 기술을 가르쳐 줘요. 배울 포켓몬을 골라 주세요.'
          : '배틀프런티어에서는 가르치지 않는 고급 기술이에요. 배울 포켓몬을 골라 주세요.',
        onPick: (i) => set({ mon: i }), reopen: back,
        onTaught: (res) => {
          if (!res.ok) {
            notice(res.reason, true);
            return;
          }
          ctx.persist();
          ctx.updateHeader();
          if (res.msg) notice(res.msg);
          paint();
        },
      }),
    ];
  }

  /* ---------------- Grandma Wilma ---------------- */

  function openWilma(line = '드래곤타입 최고의 기술, 용성군! 너와 깊이 마음이 통한 드래곤이 있다면 가르쳐 주마.') {
    const rs = ctx.rs();
    const shell = facilityShell(rs, {
      name: 'wilma', title: '윌마의 집', subtitle: '210번도로', money: false, onClose: ctx.closeModal, line, who: ['', '윌마 할머니'],
    });
    const teach = (idx, slot = null) => {
      const mon = ctx.rs().party[idx];
      const check = B.checkWilma(db, mon);
      if (check.ok && slot == null && mon.moves.length >= 4) {
        ctx.openModal(renderMoveLearnModal(db, mon, B.WILMA_MOVE, {
          onReplace: (at) => teach(idx, at),
          onSkip: () => openWilma('그래, 마음이 정해지면 다시 오거라.'),
        }));
        return;
      }
      const res = B.teachWilma(db, mon, slot);
      if (!res.ok) {
        shell.notice(res.reason, true);
        return;
      }
      ctx.persist();
      const scene = slot == null ? playLearn(shell.panel, db, mon, { learned: B.WILMA_MOVE }) : null;
      Promise.resolve(scene).then(() => {
        if (slot != null || isOpen(shell.backdrop)) openWilma(`${withJosa(monName(db, mon), '이', '가')} 용성군을 익혔구나. 하늘을 울리는 기술이니 아껴 쓰거라.`);
      });
    };
    shell.content.append(
      el('p', { className: 'pk-fx-note', text: '친밀도가 최고인 드래곤타입 포켓몬만 배울 수 있어요. 값은 받지 않아요.' }),
      facilityPartyPicker(db, rs, { check: (m) => B.checkWilma(db, m), onPick: (idx) => teach(idx) }),
    );
    ctx.openModal(shell.backdrop);
  }

  const ROAD_HOUSES = {
    rt_route_212: { id: 'shard_tutor_212', label: '기술가르침 집', sub: '조각과 교환' },
    rt_route_210_north: { id: 'wilma', label: '윌마의 집', sub: '용성군' },
  };
  const TOWN_HOUSES = { snowpoint: { id: 'shard_tutor_snowpoint', label: '기술가르침 집', sub: '조각과 교환' } };

  return {
    kind: B.BATTLEGROUND_KIND,
    facilities: ['battleground', 'survival_tutor', 'shard_tutor_212', 'shard_tutor_snowpoint', 'wilma', 'dojo'],
    ownsLoss: true,
    opens: (id) => id === LOST ? Boolean(T.lostOf(db)) : Boolean(T.rotationOf(db, rotationId(id))),
    quick(rs) {
      const w = ctx.world();
      const town = rs.currentFlyId ? Object.values(w.towns).find((t) => t.mapId === rs.currentFlyId) : getTownForStage(w, rs.stageId);
      const house = TOWN_HOUSES[town?.id] || (rs.currentFlyId ? null : ROAD_HOUSES[rs.stageId]);
      const rows = house ? [house] : [];
      if (town?.facilities?.includes('dojo')) rows.push({ id: 'dojo', label: '격투도장', sub: '관장 재대결' });
      const list = T.rotationHere(db, rs);
      if (list) {
        const now = T.rotationList(db, rs, list);
        const sub = T.rotationLock(db, rs, list, ctx.devOn()) || (!now ? '지금 겨룰 수 있어요' : now.all ? '모두 이겼어요' : `${now.teams.length}명 가운데 ${now.won}명 이김`);
        rows.push({ id: ROTATION + list, label: T.rotationOf(db, list).enterKo, sub });
      }
      if (T.lostHere(db, town)) {
        const { phase, left, won, total } = T.lostState(db, rs, ctx.devOn());
        const sub = { ring: '유원지에서 울리고 있다', wait: `다음 전화까지 배틀 ${left}번`, fight: `관람차 앞의 승부 ${won + 1}/${total}`, meet: '주인이 찾아왔다' }[phase];
        if (sub) rows.push({ id: LOST, label: phase === 'ring' ? '떨어진 라이브캐스터' : T.lostOf(db).titleKo, sub });
      }
      return rows;
    },
    open: (id) => { if (id === 'wilma') openWilma(); else openWindow(id); },
    /** The owner of the lost phone calls after every few battles, whoever they were fought with. */
    battleEnd(rs, n) {
      tellCall(rs, T.lostBattles(db, rs, n));
    },
    afterBattle: (outcome, battle) => {
      const rested = !B.canFight(ctx.rs());
      const { rotation, lost, trainerId } = battle.special;
      if (rotation || lost) {
        const res = rotation ? T.finishRotation(db, ctx.rs(), battle, outcome) : T.finishLost(db, ctx.rs(), battle, outcome);
        ui.talk = { id: trainerId, won: outcome === 'win', note: rested ? '잠시 쉬어 포켓몬이 모두 건강해졌어요.' : '' };
        tellCall(ctx.rs(), res.call);
        return;
      }
      if (battle.special.dojo) {
        const { first, all } = B.finishDojo(db, ctx.rs(), battle, outcome);
        ui.talk = {
          id: battle.special.trainerId, won: outcome === 'win',
          note: all ? '관장 여덟 명을 모두 다시 이겼어요!' : first ? '이 관장과의 재대결에서 처음 이겼어요!' : rested ? '도장에서 쉬어 포켓몬이 모두 건강해졌어요.' : '',
        };
        return;
      }
      const { first, trophy } = B.finishBattle(ctx.rs(), battle, outcome);
      const note = trophy ? '열세 명을 모두 이겨 올클리어 트로피를 받았어요!' : first ? '도장판에 새 도장을 찍었어요!'
        : rested ? '카페에서 쉬어 포켓몬이 모두 건강해졌어요.' : '';
      ui.talk = { id: battle.special.trainerId, won: outcome === 'win', note };
    },
    resumeView: (outcome, battle) => {
      ctx.renderCurrentView({ instant: true });
      const { dojo, rotation, lost } = battle?.special || {};
      openWindow(rotation ? ROTATION + rotation : lost ? LOST : dojo ? 'dojo' : 'battleground', { talk: ui.talk });
      return true;
    },
  };
}
