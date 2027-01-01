/** Trainers met by choice, the Vs. Seeker and the League taken on again (facility contract: `features` in main.mjs). Rules live in engine/trainers.mjs. */
import { withJosa } from '../engine/josa.mjs';
import { getMetTrainers, getStage, getStageProgressSummary, getTownForStage, whiteoutToCenter, withNamesSaid } from '../engine/story.mjs';
import * as T from '../engine/trainers.mjs';
import { renderArrivalChoices } from './menus.mjs';
import { openSeekerWindow } from './seeker.mjs';
import { hasFighter, NO_FIGHTER_KO, REST_FIRST_KO } from './wild.mjs';

const LEAGUE_BUTTON = 'league_again';
const SEEKER = 'vs-seeker';
const BOSS_BUTTON = 'boss_again';
/** Buildings where the Vs. Seeker does not work. */
const NO_SEEKER = ['gym', 'league'];

export function createTrainersFeature(ctx) {
  const { db } = ctx;

  /** Whose trainers this screen has: `{ stage, town }`, null while the story is telling something. */
  function where(rs) {
    if (rs.leagueRun) return null;
    if (rs.currentFlyId) {
      const town = ctx.townHere(rs);
      return town ? { town } : null;
    }
    const { stage, phase, road, lines } = getStageProgressSummary(db, rs);
    if (!stage || lines) return null;
    const town = getTownForStage(ctx.world(), stage.id);
    if (town && (phase === 'visit' || phase === 'town' || (phase === 'complete' && !road))) return { stage, town };
    if (phase === 'boss' && stage.rivalFirst) return null;
    return ['wild', 'trainer', 'boss', 'complete'].includes(phase) ? { stage, chips: road && phase !== 'boss' } : null;
  }

  const waiting = (rs, at = where(rs)) => (at ? T.waitingTrainers(db, rs, at) : []);
  /** Met by choice, and in a town those who have to be beaten as well: on a road or in a building they come out of the main button. */
  const chosen = (rs, at = where(rs)) => waiting(rs, at).filter((f) => at.town || !f.must);
  const beaten = (rs, at = where(rs)) => (at ? T.beatenTrainers(db, rs, at) : []);

  /** Everyone here who can be fought again: the road's own trainers first. */
  function rematches(rs) {
    const at = where(rs);
    if (!at) return [];
    const own = at.town ? [] : getMetTrainers(db, rs, at.stage.id).filter((t) => t.rematchable)
      .map(({ trainerIdx }) => ({ trainerIdx, trainer: at.stage.trainers[trainerIdx], place: at.stage }));
    return [...own, ...beaten(rs, at)];
  }

  /** Those further down a road that is not behind the player yet: they step up in their own order. */
  const ahead = (rs, at) => (at?.chips ? T.mustCount(db, rs, at.stage).rest.map((x) => x.trainer) : []);

  const topLv = (trainer) => `Lv.${Math.max(...trainer.party.map((p) => p.level))}`;
  /** Those among the beaten who answered with `!!`. */
  const readyHere = (rs) => {
    const ids = T.seekerReady(rs);
    return ids.length ? rematches(rs).filter(({ trainer }) => ids.includes(trainer.id)) : [];
  };

  /** Everyone around for the window of the Vs. Seeker: `!!`, then `!`, then those who do not feel like it. */
  function around(rs) {
    const at = where(rs);
    const face = ({ trainer }, over) => ({ key: trainer.id, titleKo: trainer.titleKo, nameKo: trainer.nameKo, sprite: trainer.sprite, noteKo: '', ...over });
    const go = (found, opts) => () => {
      ctx.closeModal();
      ctx.faceTrainer(found, opts);
    };
    const ids = T.seekerReady(rs);
    const known = rematches(rs);
    return [
      ...known.filter((f) => ids.includes(f.trainer.id)).map((f) => face(f, { kind: 'ready', noteKo: topLv(T.rematchTeam(db, rs, f.trainer).trainer), onPick: go(f, { again: true }) })),
      ...chosen(rs, at).map((f) => face(f, { kind: 'new', noteKo: '첫 승부', onPick: go(f) })),
      ...ahead(rs, at).map((trainer) => face({ trainer }, { kind: 'new', noteKo: '길 앞쪽' })),
      ...known.filter((f) => !ids.includes(f.trainer.id)).map((f) => face(f, { kind: 'calm' })),
    ];
  }

  function openSeeker() {
    const rs = ctx.rs();
    if (ctx.isBusy()) return;
    if (rs.activeBattle && !rs.activeBattle.outcome) return ctx.toast('배틀 중에는 쓸 수 없어요.');
    const stage = rs.currentFlyId ? null : getStage(db, rs.stageId);
    if (rs.leagueRun || (NO_SEEKER.includes(stage?.type) && !where(rs)?.town)) return ctx.toast('여기에서는 배틀서처를 쓸 수 없어요.');
    if (ctx.screenTaken()) return ctx.toast('지금 하던 일을 마친 뒤에 쓸 수 있어요.');
    T.dropSeekerElsewhere(rs);
    openSeekerWindow({
      rs,
      placeKo: where(rs)?.town?.nameKo || stage?.locationKo || stage?.nameKo || '',
      look: () => around(rs),
      seek: () => {
        T.useSeeker(rs, rematches(rs).map(({ trainer }) => trainer));
        ctx.persist();
        ctx.renderCurrentView({ instant: true });
      },
      found: T.seekerReady(rs).length > 0,
      openModal: ctx.openModal,
      closeModal: ctx.closeModal,
    });
  }

  function meetNext() {
    const next = chosen(ctx.rs())[0];
    if (next) ctx.faceTrainer(next);
  }

  function startLeague() {
    const rs = ctx.rs();
    if (rs.leagueRun || !T.canStartLeague(rs, db)) return;
    if (!rs.party.some((m) => !m.isEgg && m.hp > 0)) return ctx.toast(REST_FIRST_KO);
    ctx.openModal(renderArrivalChoices([{ stageId: 'league', titleKo: '도전한다', noteKo: '사천왕 넷과 챔피언' }], {
      title: '포켓몬리그 다시 도전',
      stayLabel: '그만두다',
      onClose: ctx.closeModal,
      onPick: async () => {
        ctx.closeModal();
        rs.leagueRun = { step: 0 };
        await ctx.persist();
        ctx.renderCurrentView();
      },
    }));
  }

  /**
   * The next room. With nobody left to fight there is no battle and nothing is paid: something in the bag that wakes a Pokémon up comes
   * first, without it the challenge is over and the party is taken to the last Center (no other way leads out of these rooms).
   */
  async function enterRoom(room) {
    const rs = ctx.rs();
    if (!rs.leagueRun) return undefined;
    if (hasFighter(rs)) return ctx.startBattle(T.leagueOptions(room));
    if (Object.entries(rs.bag || {}).some(([slug, qty]) => qty > 0 && (db.items[slug]?.revivePct || db.items[slug]?.reviveAllPct))) {
      return ctx.toast(`${NO_FIGHTER_KO} 가방의 도구로 기운을 차리게 해 주세요.`);
    }
    rs.leagueRun = null;
    ctx.rushedTo(whiteoutToCenter(db, rs, ctx.world()), NO_FIGHTER_KO);
    await ctx.persist();
    return ctx.renderCurrentView();
  }

  function meetBoss() {
    const rs = ctx.rs();
    const found = T.dailyBoss(db, rs);
    if (!found) return undefined;
    if (!found.ready) return ctx.toast('오늘은 이미 겨뤘어요. 내일 다시 도전할 수 있어요.');
    if (!rs.party.some((m) => m && !m.isEgg && m.hp > 0)) return ctx.toast(REST_FIRST_KO);
    return ctx.startBattle(T.dailyBossOptions(found));
  }

  const countKo = ({ step }) => `포켓몬리그 ${step + 1}/${T.leagueRooms(db).length}`;

  return {
    kind: 'league',
    facilities: [LEAGUE_BUTTON, SEEKER, BOSS_BUTTON],
    open: (id) => (id === SEEKER ? openSeeker() : id === BOSS_BUTTON ? meetBoss() : startLeague()),
    quick(rs) {
      const at = where(rs);
      const out = !rs.leagueRun && at?.town?.stageIds?.includes(T.leagueRooms(db)[0]) && T.canStartLeague(rs, db)
        ? [{ id: LEAGUE_BUTTON, label: '포켓몬리그 다시 도전', sub: '사천왕 넷과 챔피언' }] : [];
      const boss = T.dailyBoss(db, rs);
      if (boss) out.push({ id: BOSS_BUTTON, label: `${withJosa(boss.trainer.nameKo, '과', '와')} 다시 승부${boss.ready ? '' : ' · 내일'}`, sub: boss.always ? '몇 번이든' : '하루에 한 번' });
      if (!at || !T.hasSeeker(rs) || !(rematches(rs).length || waiting(rs, at).length || ahead(rs, at).length)) return out;
      const n = readyHere(rs).length;
      return [...out, { id: SEEKER, label: n ? `배틀서처 · ${n}명 !!` : '배틀서처', sub: '다시 겨룰 트레이너 찾기' }];
    },
    /** Every redraw: nobody keeps waiting on a road left behind. */
    onView: T.dropSeekerElsewhere,
    ownsView: (rs) => Boolean(T.leagueRoom(db, rs)),
    renderView({ instant }) {
      const room = T.leagueRoom(db, ctx.rs());
      const { stage, last } = room;
      const trainer = withNamesSaid(db, ctx.rs(), room.trainer);
      ctx.stageUI.setRoadTrainers([], { visible: false });
      ctx.stageUI.setBackdrop({ bg: stage.bg, enemyGround: stage.enemyGround, playerGround: stage.playerGround });
      ctx.stageUI.showSpeaker({ sprite: trainer.sprite, nameKo: `${last ? '챔피언' : '사천왕'} ${trainer.nameKo}`, text: trainer.intro, instant });
      ctx.renderControls('story', {
        nextLabel: `${withJosa(trainer.nameKo, '과', '와')} 승부`,
        nextSub: `${countKo(room)} · 회복은 가방으로`,
        nextOpens: 'boss',
        canSearch: false,
        devCanSkipBattle: false,
        onNext: () => enterRoom(room),
      });
      return true;
    },
    locationKo: () => '포켓몬리그',
    guideKo(rs) {
      const room = T.leagueRoom(db, rs);
      return room && `${countKo(room)} · ${withJosa(room.trainer.nameKo, '을', '를')} 이기면 ${room.last ? '전당에 한 번 더 이름을 남겨요' : '다음 방으로 갈 수 있어요'}`;
    },
    blocksSpeed: (rs) => (rs.leagueRun ? '포켓몬리그 도전은 직접 마쳐 주세요' : ''),

    /**
     * The button of the road / town on screen: how many are still to be met. `must`: a town waits for so many of them.
     * `regular`: so many always stand there, left over from before they had to be beaten.
     */
    more(rs) {
      const list = chosen(rs);
      return list.length ? {
        left: list.length, must: list.filter((f) => f.must).length, regular: list.filter((f) => T.mustExtras(f.place).includes(f.trainer)).length,
      } : null;
    },
    /** Those who answered the Vs. Seeker with `!!`, for the row beside the road. */
    ready: readyHere,
    waiting: (rs) => chosen(rs),
    meetNext,
    openSeeker,
    /** A chosen trainer of this place by id. */
    find: (rs, id) => rematches(rs).find(({ trainer }) => trainer.id === id) || null,
    /** A finished gym: whoever has not been met in it, and those who have. */
    gym(rs, gymId) {
      const at = { stage: getStage(db, gymId) };
      return { waiting: waiting(rs, at), beaten: beaten(rs, at) };
    },
  };
}
