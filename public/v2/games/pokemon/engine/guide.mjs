import { formatStoryText, getLegendLeads, getStageGates } from './story.mjs';
import { withJosa } from './josa.mjs';

// Look along unlocked exits, so a detour doesn't send the player to an already finished gym.
function nextExit(db, rs, start) {
  const seen = new Set([start]);
  const queue = [{ id: start }];
  for (const { id, first } of queue) {
    for (const gate of getStageGates(db, db.world, rs, id)) {
      if (!gate.unlocked || seen.has(gate.to)) continue;
      seen.add(gate.to);
      const target = db.story.stages.find(s => s.id === gate.to);
      if (!target || target.side || target.postgame) continue;
      if (!rs.completedStages.includes(gate.to)) return { first: first || gate, target };
      queue.push({ id: gate.to, first: first || gate });
    }
  }
  return null;
}

export function journeyGuide(db, rs, summary) {
  const { stage, phase, visit } = summary;
  if (!stage) return '';
  if (rs.currentFlyId) {
    if (rs.currentFlyId === 'CANALAVE_CITY' && !rs.completedStages.includes('ch09_iron_island')
        && rs.completedStages.includes('ch09_canalave_gym')) return '항구에서 강철섬행 배 타기';
    return '원래 위치로 돌아가 모험 이어가기';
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
    const who = summary.rivalBattle ? '용식' : stage.boss.nameKo;
    return stage.type === 'gym' && !summary.rivalBattle ? `${who}에게 도전하기` : `${withJosa(who, '과', '와')} 승부하기`;
  }
  if (phase === 'wildBoss') return `${stage.wildBoss.nameKo} 포획에 도전하기`;
  if (phase === 'dialogue' || phase === 'afterDialogue') {
    const lines = phase === 'dialogue' ? stage.dialogues : stage.afterDialogues;
    const line = lines[summary.current];
    if (line?.choices?.length) return '대답을 골라 이야기 이어가기';
    // Only people are talked to: a broadcast or a Pokémon on screen is something to watch.
    const speaker = formatStoryText(line?.nameKo || '', rs, db);
    if (speaker && !String(line.sprite || '').startsWith('pokemon/') && !speaker.endsWith('방송')) {
      return `${withJosa(speaker, '과', '와')} 대화하기`;
    }
    return `${stage.locationKo || stage.nameKo}에서 주변 살피기`;
  }
  if (stage.quest && rs.completedStages.includes(stage.id)) return '돌아간 뒤 타운맵의 소문 확인하기';
  if (rs.championCleared) {
    const leads = getLegendLeads(db, db.world, rs);
    const open = leads.find(l => l.state === 'open');
    if (open) return `타운맵 ? · ${open.titleKo} 조사하기`;
    if (leads.some(l => l.state === 'roaming')) return '도로에서 떠도는 포켓몬 찾기';
    return leads.find(l => l.stageId === 'pg_arceus')?.lockReasonKo || '도감에서 남은 포켓몬 확인하기';
  }
  const path = nextExit(db, rs, stage.id);
  if (!path) return stage.nextStageId ? '다음 목적지로 이동하기' : '타운맵에서 주변 살펴보기';
  const { first, target } = path;
  if (first.kind === 'ferry') return first.labelKo;
  if (first.to !== target.id) return `${first.labelKo} 경유 · ${target.locationKo} 방면`;
  if (target.type === 'gym' && db.world.stageToTownId[stage.id] === db.world.stageToTownId[target.id]) return '체육관에 들어가 도전하기';
  return `${withJosa(first.labelKo, '으로', '로')} 이동하기`;
}
