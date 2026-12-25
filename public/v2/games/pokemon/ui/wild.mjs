/** Where to look for wild Pokémon: the spots of a road (`장소 고르기`), the water and ruins of a town, and `낚시` wherever a rod catches something. */
import { formatStoryText, getStage, getStageProgressSummary, getTownForStage, isRoadStage, isStageCleared } from '../engine/story.mjs';
import { chosenSpot, drawWild, isRodSpot, rodSpots, swarmToday, wildBattleOpts, wildIntroKo, wildSpots } from '../engine/wild.mjs';
import { withJosa } from '../engine/josa.mjs';
import { createFishing, shoreScene } from './fishing.mjs';
import { el, facilityShell, getSpecies, makeImg } from './menus.mjs';
import { renderArrivalChoices } from './pt_windows.mjs';

const ANYWHERE = 'all';
const walkable = (spots) => spots.filter((s) => s.open && s.kind === 'walk');

export function createWildFeature(ctx) {
  const { db } = ctx;
  const fishing = createFishing(ctx);

  /** The town on screen, in the shape of a place with wild Pokémon (its backdrop is only used by dry spots). */
  function townHere(rs) {
    const town = rs.currentFlyId ? ctx.world().towns.find((t) => t.mapId === rs.currentFlyId) : getTownForStage(ctx.world(), rs.stageId);
    return town?.encounters ? { ...town, locationKo: town.nameKo } : null;
  }

  const fishButton = (rs, place, sub = '') => (rodSpots(db, place, rs).length ? [{ id: 'wild_fish', label: '낚시', sub }] : []);
  const drySpots = (rs, stage) => wildSpots(db, stage, rs).filter((s) => s.kind !== 'rod');

  /** Whoever waits on this road can wait a little longer; only a rival at its very beginning cannot. */
  function canFish(rs, stage) {
    const { phase } = getStageProgressSummary(db, rs);
    return ['wild', 'trainer', 'wildBoss', 'complete'].includes(phase) || (phase === 'boss' && !stage.rivalFirst);
  }

  /** `장소 고르기` only where there is a choice; the spot chosen stands on the search button itself. */
  const roadButtons = (rs, stage) => [
    ...(drySpots(rs, stage).length > 1 ? [{ id: 'wild_spot', label: '장소 고르기', sub: '야생 포켓몬을 찾을 곳' }] : []),
    ...(canFish(rs, stage) ? fishButton(rs, stage) : []),
  ];

  function townButtons(rs, town) {
    const spots = wildSpots(db, town, rs).filter((s) => s.open);
    const water = `${town.nameKo} 물가`;
    const story = town.stageIds.some((id) => isStageCleared(db, rs, id));
    return [
      ...(story ? walkable(spots).map((s) => ({ id: `wild_walk_${s.id}`, label: s.nameKo, sub: '야생 포켓몬 찾기' })) : []),
      ...fishButton(rs, town, water),
      ...(spots.some((s) => s.kind === 'surf') ? [{ id: 'wild_surf', label: '파도타기', sub: water }] : []),
    ];
  }

  function choose(title, spots, onPick) {
    ctx.openModal(renderArrivalChoices(spots.map((s) => ({ stageId: s.id, titleKo: s.nameKo, lockKo: s.lockKo, noteKo: [s.nowKo, s.todayKo].filter(Boolean).join(' · ') })), {
      title,
      onClose: ctx.closeModal,
      onPick: (id) => {
        ctx.closeModal();
        onPick(id);
      },
    }));
  }

  function canFight() {
    if ((ctx.rs().party || []).some((m) => m && !m.isEgg && m.hp > 0)) return true;
    ctx.toast('싸울 수 있는 포켓몬이 없어요.');
    return false;
  }

  /** At the water of a town, or of the road (its battles are those of the road). A spray does not reach the fish. */
  function fish(place, stageId) {
    const rs = ctx.rs();
    if (ctx.devOn() && rs.devNoWild) {
      ctx.toast(noWildKo(rs, true));
      return;
    }
    const rods = rodSpots(db, place, rs);
    if (!rods.length || !canFight()) return;
    fishing.open({
      placeKo: place.locationKo || place.nameKo,
      rods: rods.map((s) => ({ ...s, noteKo: s.todayKo })),
      scene: shoreScene(stageId ? place.bg : ''),
      land: (spotId) => {
        const found = drawWild(db, place, ctx.rs(), { spotId });
        if (found) ctx.startBattle({ ...wildBattleOpts(found, stageId), ...(stageId ? {} : { special: { kind: 'wild' } }) }, { introText: wildIntroKo(found) });
      },
    });
  }

  function meetInTown(town, spotId) {
    const rs = ctx.rs();
    if (!canFight()) return;
    const found = drawWild(db, town, rs, { spotId });
    if (!found) return;
    ctx.startBattle({ ...wildBattleOpts(found), special: { kind: 'wild' } }, { introText: wildIntroKo(found) });
  }

  /** Sandgem Town: the assistant's little sister knows where the outbreak is. */
  const SISTER_TOWN = 'sandgem';
  const isSisterTown = (rs) => (rs.currentFlyId ? ctx.world().towns.find((t) => t.mapId === rs.currentFlyId) : getTownForStage(ctx.world(), rs.stageId))?.id === SISTER_TOWN;

  function openSwarm() {
    const rs = ctx.rs();
    const at = swarmToday(db, rs);
    if (!at) return;
    const sp = getSpecies(db, at.key);
    const shell = facilityShell(rs, {
      name: 'swarm',
      title: '대량발생 소식',
      who: ['trainers/lass.png', formatStoryText('{assistant}의 여동생', rs, db)],
      line: `오늘은 ${at.placeKo}에 ${withJosa(sp.nameKo, '이', '가')} 아주 많이 나타났대! 내일이면 다른 곳으로 가 버릴 거야.`,
      size: 'pk-modal-sm',
      money: false,
      onClose: ctx.closeModal,
    });
    shell.panel.classList.add('pk-win');
    shell.content.append(el('div', { className: 'pk-win-say pk-pt-win', dataset: { pkSwarm: at.key } }, [
      makeImg(sp.sprites?.front || `pokemon/front/${at.key}.png`, '', { size: 80, pixel: true }),
      el('div', {}, [el('strong', { text: sp.nameKo }), el('small', { text: at.placeKo })]),
    ]));
    ctx.openModal(shell.backdrop);
  }

  return {
    kind: 'wild',
    quick(rs) {
      if (isSisterTown(rs) && swarmToday(db, rs)) return [{ id: 'wild_swarm', label: '대량발생 소식', sub: formatStoryText('{assistant}의 여동생', rs, db) }];
      const town = townHere(rs);
      if (town) return townButtons(rs, town);
      const stage = rs.currentFlyId ? null : getStage(db, rs.stageId);
      return stage && (isRoadStage(stage) || isStageCleared(db, rs, stage.id)) ? roadButtons(rs, stage) : [];
    },
    opens: (id) => id.startsWith('wild_'),
    open(id) {
      if (ctx.isBusy()) return;
      if (id === 'wild_swarm') {
        openSwarm();
        return;
      }
      const rs = ctx.rs();
      const town = townHere(rs);
      const stage = town ? null : getStage(db, rs.stageId);
      if (id === 'wild_fish') {
        fish(town || stage, stage?.id ?? null);
        return;
      }
      if (town) {
        meetInTown(town, id === 'wild_surf' ? 'surf' : id.slice('wild_walk_'.length));
        return;
      }
      const spots = drySpots(rs, stage);
      const all = walkable(spots).length > 1 ? [{ id: ANYWHERE, nameKo: '걸어서 가는 모든 곳' }] : [];
      const now = chosenSpot(db, stage, rs)?.id ?? (all[0] || walkable(spots)[0])?.id;
      choose('어디에서 찾을까요?', [...all, ...spots].map((s) => (s.id === now ? { ...s, nowKo: '지금 찾는 곳' } : s)), (spotId) => {
        if (spotId === ANYWHERE) delete rs.stageProgress.spot;
        else rs.stageProgress.spot = spotId;
        ctx.findWild();
      });
    },
    /** Rods were once remembered as the spot of a road. */
    onView(rs) {
      if (isRodSpot(rs.stageProgress?.spot)) delete rs.stageProgress.spot;
    },
  };
}

/** Why no wild Pokémon came although the player looked for one. */
export const noWildKo = (rs, devOn) => (devOn && rs.devNoWild ? '야생 포켓몬 차단을 켜 두어서 나타나지 않아요.'
  : rs.repelRemaining > 0 ? '스프레이를 뿌려서 야생 포켓몬이 다가오지 않아요.' : '야생 포켓몬이 보이지 않아요.');
