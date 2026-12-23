import {
  flyHubStage, formatStoryText, getLegendLeads, getStageRival, hasHM, isStoryPast, nextStoryHop,
} from './story.mjs';
import { withJosa } from './josa.mjs';

/** Steps on foot from here, and the visited town that saves the most of them by Fly. */
function flyShortcut(db, rs, hop) {
  if (hop.steps < 4 || !hasHM(rs, 'fly') || rs.currentFlyId) return '';
  let best = null;
  for (const id of rs.visitedFlyIds || []) {
    const hub = flyHubStage(db, db.world, { ...rs, currentFlyId: id });
    if (!hub) continue;
    const steps = hub.id === hop.goal.id ? 0 : nextStoryHop(db, db.world, rs, hub.id)?.steps;
    if (steps < (best?.steps ?? hop.steps - 1)) best = { id, steps };
  }
  const place = best && db.rules.flyLocations.find((f) => f.id === best.id);
  return place ? `타운맵에서 ${withJosa(place.nameKo, '으로', '로')} 공중날기` : '';
}

/** What to do next on the way to the next story place. */
function wayOn(db, rs, fromId) {
  const hop = nextStoryHop(db, db.world, rs, fromId);
  if (!hop) return '';
  const { gate, goal, steps } = hop;
  const fly = flyShortcut(db, rs, hop);
  if (fly) return fly;
  if (gate.kind === 'ferry') return rs.currentFlyId ? `항구에서 ${gate.labelKo}` : gate.labelKo;
  const { stageToTownId: town } = db.world;
  if (goal.type === 'gym' && gate.to === goal.id && town[fromId] === town[goal.id]) return '체육관에 들어가 도전하기';
  const place = String(goal.locationKo || goal.nameKo);
  if (steps > 1 && !place.includes(gate.labelKo)) return `${gate.labelKo} 경유 · ${place} 방면`;
  return `${withJosa(gate.labelKo, '으로', '로')} 이동하기`;
}

export function journeyGuide(db, rs, summary) {
  const { stage, phase, visit } = summary;
  if (!stage) return '';
  if (rs.currentFlyId) {
    const hub = rs.completedStages.includes(rs.stageId) && flyHubStage(db, db.world, rs);
    return (hub && wayOn(db, rs, hub.id)) || '원래 위치로 돌아가 모험 이어가기';
  }
  if (rs.activeBattle && !rs.activeBattle.outcome) {
    return rs.activeBattle.catchable ? '가방에서 볼을 골라 포획하기' : '상대의 타입에 맞춰 기술 고르기';
  }
  if (visit?.gym) {
    const left = stage.trainers.length - (rs.stageProgress.trainerIdx || 0);
    return left > 0 ? `체육관 도전 · 트레이너 ${left}명 남음` : `체육관에서 ${stage.boss.nameKo}에게 도전`;
  }
  if (visit) return visit.hint;
  if (phase === 'starter') return '함께 떠날 첫 파트너 고르기';
  // A side road of the journey never holds the player: its trainers are a choice.
  if (stage.passage && (phase === 'wild' || phase === 'trainer')) {
    const way = wayOn(db, rs, stage.id);
    if (way) return way;
  }
  // The counts the old progress chips carried; a road never tells when its next trainer turns up.
  if (phase === 'trainer') {
    return `${withJosa(stage.trainers[summary.trainerIdx].nameKo, '과', '와')} 승부하기 · 트레이너 ${summary.trainerIdx + 1}/${stage.trainers.length}`;
  }
  if (phase === 'wild') {
    if (stage.trainers.length) return '야생 포켓몬을 찾으며 다음 트레이너 만나기';
    const need = stage.encounters?.targetWins || 0;
    return need ? `야생 포켓몬 찾아보기 · ${Math.min(need, rs.stageProgress?.wildWins || 0)}/${need}` : '야생 포켓몬 찾아보기';
  }
  if (phase === 'boss') {
    // Only a gym leader is "challenged"; everyone else is a plain battle, like the button under the stage.
    const who = (summary.rivalBattle ? getStageRival(stage, rs) : stage.boss).nameKo;
    return stage.type === 'gym' && !summary.rivalBattle ? `${who}에게 도전하기` : `${withJosa(who, '과', '와')} 승부하기`;
  }
  if (phase === 'wildBoss') return `${stage.wildBoss.nameKo} 포획에 도전하기`;
  if (phase === 'dialogue' || phase === 'afterDialogue') {
    const line = summary.lines[summary.current];
    if (line?.ask) return '마박사의 질문에 대답하기';
    if (line?.choices?.length) return '대답을 골라 이야기 이어가기';
    // Only people are talked to: a broadcast or a Pokémon on screen is something to watch.
    const speaker = formatStoryText(line?.nameKo || '', rs, db);
    if (speaker && !String(line.sprite || '').startsWith('pokemon/') && !speaker.endsWith('방송')) {
      return `${withJosa(speaker, '과', '와')} 대화하기`;
    }
    return `${stage.locationKo || stage.nameKo}에서 주변 살피기`;
  }
  if (stage.quest && rs.completedStages.includes(stage.id) && !db.world.sceneOf?.[stage.id]) return '돌아간 뒤 타운맵의 소문 확인하기';
  if (!isStoryPast(db, rs, 'pg_fight_area')) {
    return wayOn(db, rs, stage.id) || '타운맵에서 주변 살펴보기';
  }
  const leads = getLegendLeads(db, db.world, rs);
  const open = leads.find(l => l.state === 'open');
  if (open) return `타운맵 ? · ${open.titleKo} 조사하기`;
  if (leads.some(l => l.state === 'roaming')) return '도로에서 떠도는 포켓몬 찾기';
  return wayOn(db, rs, stage.id)
    || leads.find(l => l.stageId === 'pg_arceus')?.lockReasonKo || '도감에서 남은 포켓몬 확인하기';
}
