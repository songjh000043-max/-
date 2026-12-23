/** Where to look for wild Pokémon: the spots of a road (`찾을 곳`), and the water and ruins of a town. */
import { getStage, getTownForStage, isRoadStage, isStageCleared } from '../engine/story.mjs';
import { chosenSpot, drawWild, wildBattleOpts, wildIntroKo, wildSpots } from '../engine/wild.mjs';
import { renderArrivalChoices } from './pt_windows.mjs';

const ANYWHERE = 'all';
const walkable = (spots) => spots.filter((s) => s.open && s.kind === 'walk');

export function createWildFeature(ctx) {
  const { db } = ctx;

  /** The town on screen, in the shape of a place with wild Pokémon (its backdrop is only used by dry spots). */
  function townHere(rs) {
    const town = rs.currentFlyId ? ctx.world().towns.find((t) => t.mapId === rs.currentFlyId) : getTownForStage(ctx.world(), rs.stageId);
    return town?.encounters ? { ...town, locationKo: town.nameKo } : null;
  }

  /** `찾을 곳 · 험한 샛길`: only where there is a choice. */
  function roadButton(rs, stage) {
    const spots = wildSpots(db, stage, rs);
    if (spots.length < 2) return [];
    const walk = walkable(spots);
    const now = chosenSpot(db, stage, rs)?.nameKo || (walk.length === 1 ? walk[0].nameKo : '모든 곳');
    return [{ id: 'wild_spot', label: `찾을 곳 · ${now}`, sub: '' }];
  }

  function townButtons(rs, town) {
    const spots = wildSpots(db, town, rs).filter((s) => s.open);
    const water = spots.filter((s) => s.kind !== 'walk');
    const kinds = [water.some((s) => s.kind === 'surf') && '파도타기', water.some((s) => s.kind === 'rod') && '낚시'].filter(Boolean);
    const story = town.stageIds.some((id) => isStageCleared(db, rs, id));
    return [
      ...(story ? walkable(spots).map((s) => ({ id: `wild_walk_${s.id}`, label: s.nameKo, sub: '야생 포켓몬 찾기' })) : []),
      kinds.length ? { id: 'wild_water', label: `${town.nameKo} 물가`, sub: kinds.join(' · ') } : null,
    ].filter(Boolean);
  }

  function choose(title, spots, onPick) {
    ctx.openModal(renderArrivalChoices(spots.map((s) => ({ stageId: s.id, titleKo: s.nameKo, lockKo: s.lockKo, noteKo: s.todayKo })), {
      title,
      onClose: ctx.closeModal,
      onPick: (id) => {
        ctx.closeModal();
        onPick(id);
      },
    }));
  }

  function meetInTown(town, spotId) {
    const rs = ctx.rs();
    if (!(rs.party || []).some((m) => m && !m.isEgg && m.hp > 0)) {
      ctx.toast('싸울 수 있는 포켓몬이 없어요.');
      return;
    }
    const found = drawWild(db, town, rs, { spotId });
    if (!found) return;
    ctx.startBattle({ ...wildBattleOpts(found), special: { kind: 'wild' } }, { introText: wildIntroKo(found) });
  }

  return {
    kind: 'wild',
    quick(rs) {
      const town = townHere(rs);
      if (town) return townButtons(rs, town);
      const stage = rs.currentFlyId ? null : getStage(db, rs.stageId);
      return stage && (isRoadStage(stage) || isStageCleared(db, rs, stage.id)) ? roadButton(rs, stage) : [];
    },
    opens: (id) => id.startsWith('wild_'),
    open(id) {
      if (ctx.isBusy()) return;
      const rs = ctx.rs();
      const town = townHere(rs);
      if (town) {
        if (id !== 'wild_water') {
          meetInTown(town, id.slice('wild_walk_'.length));
          return;
        }
        const water = wildSpots(db, town, rs).filter((s) => s.open && s.kind !== 'walk');
        if (water.length === 1) meetInTown(town, water[0].id);
        else choose('어떻게 찾을까요?', water, (spotId) => meetInTown(town, spotId));
        return;
      }
      const stage = getStage(db, rs.stageId);
      const spots = wildSpots(db, stage, rs);
      const all = walkable(spots).length > 1 ? [{ id: ANYWHERE, nameKo: '걸어서 가는 모든 곳' }] : [];
      choose('어디에서 찾을까요?', [...all, ...spots], (spotId) => {
        if (spotId === ANYWHERE) delete rs.stageProgress.spot;
        else rs.stageProgress.spot = spotId;
        ctx.findWild();
      });
    },
  };
}

/** Why no wild Pokémon came although the player looked for one. */
export const noWildKo = (rs, devOn) => (devOn && rs.devNoWild ? '야생 포켓몬 차단을 켜 두어서 나타나지 않아요.'
  : rs.repelRemaining > 0 ? '스프레이를 뿌려서 야생 포켓몬이 다가오지 않아요.' : '야생 포켓몬이 보이지 않아요.');
