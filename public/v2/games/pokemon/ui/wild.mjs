/** Wild Pokémon that `모험하기` does not lead to: those out on the water of a road, the water and ruins of a town, and `낚시` wherever a rod catches something. */
import { findWild, formatStoryText, getStage, getStageProgressSummary, getTownForStage, isRoadStage, isStageCleared } from '../engine/story.mjs';
import { drawWild, rodSpots, searchSpots, swarmToday, wildBattleOpts, wildIntroKo, wildPool, wildSpots } from '../engine/wild.mjs';
import { withJosa } from '../engine/josa.mjs';
import { createFishing, fishLabel, shoreScene } from './fishing.mjs';
import { el, facilityShell, getSpecies, makeImg } from './menus.mjs';

/** An outbreak in the water stands on the button that leads there (the `!` also shows on `야외 활동`). */
const withNews = (label, spots) => [label, ...spots.filter((s) => /대량발생$/.test(s.todayKo)).slice(0, 1).map((s) => `${s.todayKo}!`)].join(' · ');

/** The town on screen, in the shape of a place with wild Pokémon (its backdrop is only used by dry spots). */
function townAt(world, rs) {
  const town = rs.currentFlyId ? world.towns.find((t) => t.mapId === rs.currentFlyId) : getTownForStage(world, rs.stageId);
  return town?.encounters ? { ...town, locationKo: town.nameKo } : null;
}

/** Whoever waits on this road can wait a little longer; only a rival at its very beginning cannot. */
function canStray(db, rs, stage) {
  const { phase } = getStageProgressSummary(db, rs);
  return ['wild', 'trainer', 'wildBoss', 'complete'].includes(phase) || (phase === 'boss' && !stage.rivalFirst);
}

/** The grass of a town is open once something of its story is done. */
const grassOpen = (db, rs, town) => town.stageIds.some((id) => isStageCleared(db, rs, id));

export const NO_FIGHTER_KO = '싸울 수 있는 포켓몬이 없어요.';
/** The same where the player has to press again later: what to do first. */
export const REST_FIRST_KO = `${NO_FIGHTER_KO} 포켓몬센터에서 쉬고 오세요.`;
export const hasFighter = (rs) => (rs.party || []).some((m) => m && !m.isEgg && m.hp > 0);

/**
 * Where wild Pokémon can be met right now, on foot or by the water: `{ place, stageId, land }` (`stageId` null in a town, `land` false:
 * only its water), or `{ whyKo }`.
 */
export function wildHere(db, world, rs) {
  const { phase } = getStageProgressSummary(db, rs);
  const later = { whyKo: '이야기를 조금 더 진행하면 여기서 야생 포켓몬을 만날 수 있어요.' };
  const town = townAt(world, rs);
  if (town) return rs.currentFlyId || ['visit', 'town', 'complete'].includes(phase) ? { place: town, stageId: null, land: grassOpen(db, rs, town) } : later;
  const stage = rs.currentFlyId ? null : getStage(db, rs.stageId);
  if (!wildPool(stage).length) return { whyKo: '여기에는 야생 포켓몬이 없어요. 풀숲이나 물가가 있는 곳에서 열어 보세요.' };
  const reached = isRoadStage(stage) || phase === 'wildBoss' || isStageCleared(db, rs, stage.id);
  return reached && canStray(db, rs, stage) ? { place: stage, stageId: stage.id, land: true } : later;
}

export function createWildFeature(ctx) {
  const { db } = ctx;
  const fishing = createFishing(ctx);

  const townHere = (rs) => townAt(ctx.world(), rs);

  function fishButton(rs, place, sub = '') {
    const rods = rodSpots(db, place, rs);
    return rods.length ? [{ id: 'wild_fish', label: withNews(fishLabel(ctx, rods), rods), sub }] : [];
  }
  function surfButton(rs, place, sub) {
    const water = wildSpots(db, place, rs).filter((s) => s.kind === 'surf' && s.open);
    return water.length ? [{ id: 'wild_surf', label: withNews('파도타기', water), sub }] : [];
  }

  /** The road itself is searched by `모험하기`; on a sea that is the water already. */
  const roadButtons = (rs, stage) => (canStray(db, rs, stage) ? [
    ...fishButton(rs, stage),
    ...(searchSpots(db, stage, rs).some((s) => s.kind === 'surf') ? [] : surfButton(rs, stage, '물 위의 야생 포켓몬')),
  ] : []);

  function townButtons(rs, town) {
    const land = wildSpots(db, town, rs).filter((s) => s.open && s.kind === 'walk');
    const water = `${town.nameKo} 물가`;
    return [
      ...(grassOpen(db, rs, town) ? land.map((s) => ({ id: `wild_walk_${s.id}`, label: s.nameKo, sub: '야생 포켓몬 찾기' })) : []),
      ...fishButton(rs, town, water),
      ...surfButton(rs, town, water),
    ];
  }

  function canFight() {
    if (hasFighter(ctx.rs())) return true;
    ctx.toast(NO_FIGHTER_KO);
    return false;
  }

  /** The battle with what was found in a town, or on the road `stageId` (its battles are those of the road). */
  const meet = (found, stageId = null) => ctx.startBattle(
    { ...wildBattleOpts(found, stageId), ...(stageId ? {} : { special: { kind: 'wild' } }) },
    { introText: wildIntroKo(found) },
  );

  /** At the water of a town, or of the road. A spray does not reach the fish. */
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
        if (found) meet(found, stageId);
      },
    });
  }

  function meetInTown(town, spotId) {
    if (!canFight()) return;
    const found = drawWild(db, town, ctx.rs(), { spotId });
    if (found) meet(found);
  }

  /** Out on the water of a road: a spray keeps them away, and the roaming legends pass by. */
  function surf(stage) {
    const rs = ctx.rs();
    if (!canFight()) return;
    const found = findWild(db, stage, rs, { spotId: 'surf' });
    if (found) meet(found, stage.id);
    else ctx.toast(noWildKo(rs, ctx.devOn()));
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
      if (town) meetInTown(town, id === 'wild_surf' ? 'surf' : id.slice('wild_walk_'.length));
      else surf(stage);
    },
  };
}

/** Why no wild Pokémon came although the player looked for one. */
export const noWildKo = (rs, devOn) => (devOn && rs.devNoWild ? '야생 포켓몬 차단을 켜 두어서 나타나지 않아요.'
  : rs.repelRemaining > 0 ? '스프레이를 뿌려서 야생 포켓몬이 다가오지 않아요. 만나려면 스프레이를 꺼 주세요.' : '야생 포켓몬이 보이지 않아요.');
