/** Trainers met by choice, the Vs. Seeker and the League taken on again (facility contract: `features` in main.mjs). Rules live in engine/trainers.mjs. */
import { withJosa } from '../engine/josa.mjs';
import { getMetTrainers, getStage, getStageProgressSummary, getTownForStage } from '../engine/story.mjs';
import * as T from '../engine/trainers.mjs';
import { renderArrivalChoices } from './menus.mjs';

const LEAGUE_BUTTON = 'league_again';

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
  const beaten = (rs, at = where(rs)) => (at ? T.beatenTrainers(db, rs, at) : []);

  /** Everyone here who can be fought again: the road's own trainers first. */
  function rematches(rs) {
    const at = where(rs);
    if (!at) return [];
    const own = at.town ? [] : getMetTrainers(db, rs, at.stage.id).filter((t) => t.rematchable)
      .map(({ trainerIdx }) => ({ trainerIdx, trainer: at.stage.trainers[trainerIdx], place: at.stage }));
    return [...own, ...beaten(rs, at)];
  }

  /** The list of the Vs. Seeker (also of a place without its trainers on screen). */
  function openRematches() {
    const rs = ctx.rs();
    if (rs.activeBattle && !rs.activeBattle.outcome) return ctx.toast('배틀 중에는 쓸 수 없어요.');
    const list = rematches(rs);
    if (!list.length) return ctx.toast('이곳에는 다시 겨룰 수 있는 트레이너가 없어요.');
    ctx.openModal(renderArrivalChoices(list.map(({ trainer }, i) => {
      const { party } = T.rematchTeam(db, rs, trainer).trainer;
      return { stageId: String(i), titleKo: [trainer.jobKo || trainer.titleKo, trainer.nameKo].filter(Boolean).join(' '), noteKo: `Lv.${Math.max(...party.map((p) => p.level))}` };
    }), {
      title: '누구와 다시 겨룰까요?',
      onClose: ctx.closeModal,
      onPick: (i) => {
        ctx.closeModal();
        ctx.faceTrainer(list[i], { again: true });
      },
    }));
  }

  function meetNext() {
    const next = waiting(ctx.rs())[0];
    if (next) ctx.faceTrainer(next);
    else openRematches();
  }

  function startLeague() {
    const rs = ctx.rs();
    if (rs.leagueRun || !T.canStartLeague(rs)) return;
    if (!rs.party.some((m) => !m.isEgg && m.hp > 0)) return ctx.toast('싸울 수 있는 포켓몬이 없어요.');
    ctx.openModal(renderArrivalChoices([{ stageId: 'league', titleKo: '도전한다', noteKo: '사천왕 넷과 챔피언' }], {
      title: '포켓몬리그 다시 도전',
      stayLabel: '그만둔다',
      onClose: ctx.closeModal,
      onPick: async () => {
        ctx.closeModal();
        rs.leagueRun = { step: 0 };
        await ctx.persist();
        ctx.renderCurrentView();
      },
    }));
  }

  const countKo = ({ step }) => `포켓몬리그 ${step + 1}/${T.LEAGUE_ROOMS.length}`;

  return {
    kind: 'league',
    facilities: [LEAGUE_BUTTON],
    open: startLeague,
    quick(rs) {
      return !rs.leagueRun && where(rs)?.town?.id === 'league' && T.canStartLeague(rs)
        ? [{ id: LEAGUE_BUTTON, label: '포켓몬리그 다시 도전', sub: '사천왕 넷과 챔피언' }] : [];
    },
    ownsView: (rs) => Boolean(T.leagueRoom(db, rs)),
    renderView({ instant }) {
      const room = T.leagueRoom(db, ctx.rs());
      const { stage, trainer, last } = room;
      ctx.stageUI.setRoadTrainers([], { visible: false });
      ctx.stageUI.setBackdrop({ bg: stage.bg, enemyGround: stage.enemyGround, playerGround: stage.playerGround });
      ctx.stageUI.showSpeaker({ sprite: trainer.sprite, nameKo: `${last ? '챔피언' : '사천왕'} ${trainer.nameKo}`, text: trainer.intro, instant });
      ctx.renderControls('story', {
        nextLabel: `${withJosa(trainer.nameKo, '과', '와')} 승부`,
        nextSub: `${countKo(room)} · 회복은 가방으로`,
        nextOpens: 'boss',
        canSearch: false,
        devCanSkipBattle: false,
        onNext: () => ctx.startBattle(T.leagueOptions(room), { introText: trainer.intro }),
      });
      return true;
    },
    locationKo: () => '포켓몬리그',
    guideKo(rs) {
      const room = T.leagueRoom(db, rs);
      return room && `${countKo(room)} · ${withJosa(room.trainer.nameKo, '을', '를')} 이기면 ${room.last ? '전당에 한 번 더 이름을 남겨요' : '다음 방으로 갈 수 있어요'}`;
    },
    blocksSpeed: (rs) => (rs.leagueRun ? '포켓몬리그 도전은 직접 마쳐 주세요' : ''),

    /** The button of the road / town on screen: how many are still to be met; `again` where no row of met trainers shows them. */
    more(rs) {
      const at = where(rs);
      const left = waiting(rs, at).length;
      return left || (at && !at.chips && beaten(rs, at).length) ? { left } : null;
    },
    /** Beaten ones for the row of met trainers. */
    met: (rs) => beaten(rs).map(({ trainer }) => trainer),
    meetNext,
    openRematches,
    /** A chosen trainer of this place by id. */
    find: (rs, id) => rematches(rs).find(({ trainer }) => trainer.id === id) || null,
    /** A finished gym: whoever has not been met in it, and those who have. */
    gym(rs, gymId) {
      const at = { stage: getStage(db, gymId) };
      return { waiting: waiting(rs, at), beaten: beaten(rs, at) };
    },
  };
}
