/**
 * The guide line: one sentence that says where, what to do there, and where to go (or what to get) next.
 * Data gives the aim of a stage (`goalKo`: a request that reads on from `○○에서` and `○○로 가서`), what winning its
 * story battle brings (`winKo`: `…를 이기면` + it) and of a place to enter (`visits[].goalKo`); the rest is put together here.
 */
import {
  flyHubStage, getLegendLeads, getStageGates, getStageRival, getTownForStage, getWalkingPartner, formatStoryText, hasHM, isRoadStage, isStoryPast, isWayThrough, mustCatch, nextStoryHop,
} from './story.mjs';
import { withJosa } from './josa.mjs';
import { peopleStamp, personState } from './people.mjs';
import { configOf, professorKo, regionOf, textOf } from './region.mjs';
import { mustCount } from './trainers.mjs';

const WAY = { north: '북쪽', south: '남쪽', east: '동쪽', west: '서쪽', southeast: '동남쪽', southwest: '서남쪽', northwest: '서북쪽', northeast: '동북쪽' };
const LONG = 46;
/** What comes after a room of the League. */
function leagueNext(db, stage) {
  const rooms = regionOf(db).leagueStageIds || [];
  const next = rooms[rooms.indexOf(stage.id) + 1];
  if (stage.id === rooms.at(-1)) return '전당에 이름을 남기세요';
  if (!next || next !== rooms.at(-1)) return '다음 사천왕에게 도전하세요';
  return `챔피언 ${db.story.stages.find((s) => s.id === next).boss.nameKo}에게 도전하세요`;
}

const to = (place) => withJosa(place, '으로', '로');
const beat = (who) => withJosa(who, '을', '를');
/** `장막시티 · 갤럭시단 본부` → `갤럭시단 본부`. */
const placeKo = (stage) => String(stage.locationKo || stage.nameKo).split(' · ').at(-1);

/** `기라티나(오리진폼)` → `기라티나`: a form in brackets reads badly before a particle. */
const bareKo = (name) => name.replace(/\(.*\)/, '');

/** Two roads in one stage are entered at the first: `216·217번도로` → `216번도로`. */
const roadIn = (stage) => placeKo(stage).replace(/^(\d+)·\d+번/, '$1번');

const badgeOf = (db, stage) => db.rules.badges.find((b) => b.index === stage.unlockBadge || b.id === stage.unlockBadge);

/** `콜배지와 바위깨기`: what the leader of this gym gives. */
function gymPrize(db, gym) {
  const badge = badgeOf(db, gym)?.nameKo || '배지';
  const hm = !gym.hmBefore && db.rules.hms.find((h) => h.id === gym.unlockHm)?.nameKo;
  return hm ? `${withJosa(badge, '과', '와')} ${hm}` : badge;
}

/** What to do on arriving at `goal`. */
const aimOf = (goal) => (goal.type === 'gym' && !goal.visits?.some((v) => !v.gym) && !goal.goalKo
  ? `관장 ${goal.boss.nameKo}에게 도전하세요` : goal.goalKo || '');

/** `모미와 함께 `: whoever walks this part of the place with the player. */
const withPartner = (rs, stage) => {
  const partner = getWalkingPartner(stage, rs);
  return partner ? `${withJosa(partner.nameKo, '과', '와')} 함께 ` : '';
};
/** The aim of a place, told by the partner's name while they are there. */
const goalOf = (rs, stage) => (getWalkingPartner(stage, rs) && stage.partner.goalKo) || stage.goalKo;

/** A place left between two battles, named from outside: `장막시티 갤럭시단 창고`. */
function awayPlace(db, stage) {
  if (isRoadStage(stage)) return roadIn(stage);
  const [area] = stage.locationKo.split(' · ');
  const label = Object.values(db.world.gates).flat().find((g) => g.to === stage.id)?.labelKo || placeKo(stage);
  return label.includes(area) ? label : `${area} ${label}`;
}

/** What is left to do at a place the player walked out of half-way: `조무래기를 마저 이기세요 · 1/2`. */
function restOf(db, rs, stage) {
  const prog = rs.stageId === stage.id ? rs.stageProgress : rs.stageProgressMemo?.[stage.id];
  if (!prog || ['gym', 'league'].includes(stage.type) || rs.completedStages.includes(stage.id)) return '';
  const { total, beaten, left, rest } = mustCount(db, rs, stage);
  if (!beaten && (prog.dialogueIdx || 0) < (stage.dialogues?.length || 0)) return '';
  const rival = getStageRival(stage, rs);
  const duel = rival && !prog.rivalDone && `${withJosa(rival.nameKo, '과', '와')} 승부하세요`;
  if (duel && stage.rivalFirst) return duel;
  if (left) {
    const who = rest.every(({ trainer }) => trainer.nameKo.includes('조무래기')) ? '조무래기' : '트레이너';
    return `${withPartner({ ...rs, stageId: stage.id, stageProgress: prog }, stage)}${beat(who)} ${beaten ? '마저' : '모두'} 이기세요 · ${beaten}/${total}`;
  }
  if (duel) return duel;
  if (stage.boss && !prog.bossDone) return `${withJosa(stage.boss.nameKo, '과', '와')} 승부하세요`;
  if (stage.wildBoss && !prog.wildBossDone) return stage.goalKo || '';
  return total || stage.boss || rival ? '이야기를 마저 들으세요' : '';
}

/** The visited town that saves the most steps by Fly: `{ nameKo, hub }`. */
function flyShortcut(db, rs, hop) {
  if (hop.steps < 4 || !hasHM(rs, 'fly') || rs.currentFlyId) return null;
  let best = null;
  for (const id of rs.visitedFlyIds || []) {
    const hub = flyHubStage(db, db.world, { ...rs, currentFlyId: id });
    if (!hub) continue;
    const steps = hub.id === hop.goal.id ? 0 : nextStoryHop(db, db.world, rs, hub.id)?.steps;
    if (steps < (best?.steps ?? hop.steps - 1)) best = { id, steps, hub };
  }
  const place = best && db.rules.flyLocations.find((f) => f.id === best.id);
  return place ? { nameKo: place.nameKo, hub: best.hub } : null;
}

/** Story after the Battle Zone opens: the player picks what to do, so nothing points at one next stop. */
const afterStory = (db, stage) => Boolean(stage.battleZone || stage.quest || configOf(db).freeStages?.includes(stage.id));

/** `203번도로를 지나 축복시티로`: the next stops from a place, without its own name. */
function route(hop, fromKo = '') {
  const { gate, goal, steps } = hop;
  // `210번도로 남쪽` going east: `210번도로 동쪽 215번도로로`, one word of direction is enough.
  const side = WAY[gate.direction] ? `${fromKo ? `${fromKo.replace(/ [동서남북]쪽$/, '')} ` : ''}${WAY[gate.direction]} ` : '';
  const label = gate.labelKo.startsWith(fromKo) && fromKo ? gate.labelKo : side + gate.labelKo;
  const end = roadIn(goal);
  if (gate.kind === 'ferry') {
    const ship = gate.labelKo.replace(/ 타기$/, '를').replace(/로 돌아가기$/, '행 배를');
    return `${fromKo ? `${fromKo}에서 ` : ''}${ship} 타고`;
  }
  if (steps === 1 || end.includes(gate.labelKo) || gate.labelKo.includes(end)) return to(label);
  return `${beat(label)} 지나 ${to(end)}`;
}

/** Names a place once: `○○에서 ○○를 지나 …` and `○○로 가서 ○○에서 …` lose the first of the two; `○○에서 꽃집에서 …` is `○○ 꽃집에서 …`. */
const once = (text) => text
  .replace(/^(.+?)에서 (?=(?:.* )?\1(?:에서|의|을|를| ))/, '')
  .replace(/^(.*? )?(\S.*?)(?:으로|로) 가서 (?=\2(?:에서|의|을|를| ))/, '$1')
  .replace(/^(\S+(?: \S+)?)에서 (?=(?:\S+ )?\S+에서 )/, '$1 ')
  .replace(/(\S+)(으로|로) 날아가 \1(?:에서|의) /, '$1$2 날아가 ');

/** Route + what waits there, as long as it stays readable. */
function goAndDo(way, aim) {
  if (way.endsWith('타고')) return `${way.slice(0, -1)}세요`;
  // `○○로 가서 ○○의 …` names the place once.
  const end = way.split(' 지나 ').at(-1).replace(/(으로|로)$/, '');
  const full = once(`${way} 가서 ${aim.replace(`${end}의 `, '')}`);
  return aim && full.length <= (way.includes(' 지나 ') ? LONG - 5 : LONG) ? full : `${way} 가세요`;
}

/** What to do next on the way to the next story place. */
function wayOn(db, rs, from) {
  const hop = from && nextStoryHop(db, db.world, rs, from.id);
  if (!hop) return '';
  const rest = restOf(db, rs, hop.goal);
  const aim = rest || aimOf(hop.goal);
  const fly = flyShortcut(db, rs, hop);
  if (fly) {
    const next = fly.hub.id === hop.goal.id ? null : nextStoryHop(db, db.world, rs, fly.hub.id);
    const there = `타운맵에서 ${to(fly.nameKo)} 날아`;
    return next ? `${there}간 뒤 ${next.steps > 1 ? route({ ...next, gate: { ...next.gate, direction: null } }) : route(next)} 가세요`.replace('타고 가세요', '타세요') : goAndDo(there, aim).replace('날아 가', '날아가');
  }
  const gym = hop.goal;
  // Already in town: only the door is left.
  if (gym.type === 'gym' && hop.steps === 1 && placeKo(gym) === placeKo(from)) {
    return gym.goalKo && gym.visits?.some((v) => !v.gym) ? `${placeKo(gym)}에서 ${gym.goalKo}` : gymAim(db, gym, mustCount(db, rs, gym).left);
  }
  if (gym.type === 'league' && from.type === 'league') return `${gym.id === regionOf(db).leagueStageIds?.at(-1) ? '챔피언룸으로' : '다음 방으로'} 가서 ${aim}`;
  const way = route(hop, placeKo(from));
  return rest && !way.endsWith('타고') ? `${way} 돌아가 ${rest}` : goAndDo(way, aim);
}

/** `무쇠시티 체육관의 트레이너 2명을 이기고 관장 강석에게 도전하세요`, then the leader and what he gives. */
function gymAim(db, gym, left) {
  const hall = `${placeKo(gym)} 체육관의`;
  const leader = `관장 ${gym.boss.nameKo}`;
  if (left > 0) return `${hall} 트레이너 ${left}명을 이기고 ${leader}에게 도전하세요`;
  const use = db.world.hmUseKo?.[gym.unlockHm];
  if (!use) return `${hall} ${beat(leader)} 이겨 ${beat(gymPrize(db, gym))} 얻으세요`;
  const hm = db.rules.hms.find((h) => h.id === gym.unlockHm).nameKo;
  return `${hall} ${beat(gym.boss.nameKo)} 이겨 ${use} ${beat(gym.hmBefore ? '배지' : hm)} 얻으세요`;
}

/** A road that does not hold the player on the way they are going: a way through, unless its trainers stand before a new place. */
function passes(db, rs, stage) {
  if (!isWayThrough(db, rs, stage)) return false;
  const gate = nextStoryHop(db, db.world, rs, stage.id)?.gate;
  return !gate || gate.unlocked || !mustCount(db, rs, stage).left;
}

/** Where this road leads for the player: the next story stop, or the side they did not come in by. */
function leadsTo(db, rs, stage) {
  if (afterStory(db, stage)) return '';
  const hop = nextStoryHop(db, db.world, rs, stage.id);
  // Far ahead only the next story place counts: the way there is told once the story here is over.
  if (hop) return hop.steps > 1 && hop.gate.kind !== 'ferry' ? to(roadIn(hop.goal)) : route(hop);
  const { enteredFrom } = rs.stageProgress || {};
  const gate = enteredFrom && getStageGates(db, db.world, rs, stage.id).find((g) => g.to !== enteredFrom && !g.lead);
  return gate ? to(gate.labelKo) : '';
}

/** `204번도로의 트레이너를 모두 이기고 꽃향기마을로 가세요 · 트레이너 2/5` */
function roadAim(db, rs, stage) {
  const { total, beaten } = mustCount(db, rs, stage);
  const place = placeKo(stage);
  if (!total) {
    const need = stage.encounters?.targetWins || 0;
    return `${place}에서 야생 포켓몬을 찾아 잡거나 이기세요${need ? ` · ${Math.min(need, rs.stageProgress?.wildWins || 0)}/${need}` : ''}`;
  }
  // Roads with an aim of their own (a rescue, a house to find) say that instead of the way out.
  if (stage.winKo || afterStory(db, stage)) return `${place}에서 ${goalOf(rs, stage)} · 트레이너 ${beaten}/${total}`;
  const way = leadsTo(db, rs, stage);
  return `${withPartner(rs, stage)}${place}의 트레이너를 모두 이기${way ? `고 ${way} 가` : ''}세요 · 트레이너 ${beaten}/${total}`;
}

/** `축복시티의 트레이너를 모두 이기고 203번도로로 가세요 · 트레이너 0/2`: those in the streets of a town. */
function townAim(db, rs, stage, { total, beaten }) {
  const way = leadsTo(db, rs, stage);
  return `${placeKo(stage)}의 트레이너를 모두 이기${way ? `고 ${way.endsWith('타고') ? way.replace(/타고$/, '타') : `${way} 가`}` : ''}세요 · 트레이너 ${beaten}/${total}`;
}

/** The battle on screen: what winning it means for the journey. */
function battleAim(db, rs, summary) {
  const b = rs.activeBattle;
  const { stage } = summary;
  const place = placeKo(stage);
  const who = b.enemyTrainer?.nameKo || '';
  const { total, beaten, left, rest } = summary.must;
  // One of those who have to be beaten here counts like the story's own.
  const asked = Boolean(b.meet?.first) && !rs.currentFlyId && rest.some((x) => x.trainer.id === b.meet.id);
  if (b.meet?.first && !asked) return `${withJosa(who, '과', '와')} 겨루고 있어요. 이기면 상금과 경험치를 받아요`;
  if (b.rematch && !asked) return `${withJosa(who, '과', '와')} 다시 겨루고 있어요. 이기면 상금과 경험치를 받아요`;
  if (b.kind === 'wildBoss') {
    const mon = bareKo(stage.wildBoss?.nameKo || '포켓몬');
    return mustCatch(stage, rs) ? `${place}에서 ${beat(mon)} 잡으세요. 놓쳐도 다시 만날 수 있어요`
      : `${place}에서 ${beat(mon)} 잡거나 쓰러뜨리면 이야기가 이어져요`;
  }
  if (b.kind === 'wild') {
    const town = b.special && (db.world.towns.find((t) => t.mapId === rs.currentFlyId) || getTownForStage(db.world, stage.id));
    if (town) return `${town.nameKo} · 야생 포켓몬을 잡거나 이겨서 파티를 키워요`;
    return summary.road && left && !passes(db, rs, stage)
      ? `${place} · 트레이너를 만날 때까지 야생 포켓몬과 싸워요` : `${place} · 야생 포켓몬을 잡거나 이겨서 파티를 키워요`;
  }
  if (b.special?.kind === 'battleground') return `${withJosa(who, '과', '와')} 겨루고 있어요. 져도 잃는 것은 없어요`;
  if (b.kind === 'boss' && b.special?.softLoss) {
    const next = getTownForStage(db.world, stage.nextStageId); // the story goes on at home, or right there
    const home = next?.facilities?.includes('mom') ? `${next.nameKo} 집에서 ` : '';
    return `${withJosa(who, '과', '와')}의 첫 승부예요. 져도 ${home}이야기가 이어져요`;
  }
  if (b.kind === 'boss' && (summary.rivalBattle || who === getStageRival(stage, rs)?.nameKo)) {
    const way = leadsTo(db, rs, stage);
    if (stage.rivalFirst) return `라이벌 ${beat(who)} 이기면 ${beat(place)} 지나갈 수 있어요`;
    return !way ? `라이벌 ${beat(who)} 이기면 상금과 경험치를 받아요` : `라이벌 ${beat(who)} 이기면 ${way} 갈 수 있어요`;
  }
  if (stage.type === 'gym') {
    if (b.kind === 'boss') return `관장 ${beat(who)} 이기면 ${beat(gymPrize(db, stage))} 받아요`;
    if (b.gymPuzzle) return `${place} 체육관 · 이기면 이 자리에서 관장 ${stage.boss.nameKo}에게 가는 길을 이어 가요`;
    return left > 1 ? `${place} 체육관 · ${left}명을 이기면 관장 ${stage.boss.nameKo}에게 도전할 수 있어요`
      : `이 트레이너를 이기면 관장 ${stage.boss.nameKo}에게 도전할 수 있어요`;
  }
  const win = stage.winKo || '이야기가 이어져요';
  if (b.kind === 'boss') return `${beat(who)} 이기면 ${win}`;
  if (summary.road) {
    const way = passes(db, rs, stage) ? '' : leadsTo(db, rs, stage);
    const count = `트레이너 ${Math.min(beaten + 1, total)}/${total}`;
    if (stage.winKo) return `${place} · ${count}, 모두 이기면 ${(getWalkingPartner(stage, rs) && stage.partner.winKo) || stage.winKo}`;
    return way ? `${place} · ${count}, 모두 이기면 ${way} 갈 수 있어요` : `${place} · ${count}, 이기면 상금과 경험치를 받아요`;
  }
  if (stage.type === 'town' && asked) return townAim(db, rs, stage, summary.must);
  if (stage.boss) return `${place} · ${left}명을 이기면 ${withJosa(stage.boss.nameKo, '과', '와')} 겨룰 수 있어요`;
  return `${place} · ${left > 1 ? `${left}명을 모두` : '이 상대를'} 이기면 ${win}`;
}

/** A line on screen: hear it out, and where it leads. */
function talkAim(db, rs, summary) {
  const { stage, phase, scene } = summary;
  const place = placeKo(stage);
  const line = summary.lines[summary.current];
  if (line?.ask) return `${place}에서 ${line.nameKo || professorKo(db)}의 질문에 대답해 이름을 정하세요`;
  const speaker = formatStoryText(line?.nameKo || '', rs, db).replace(`${stage.locationKo.split(' · ')[0]} `, '');
  // Only people are talked to: a broadcast or a Pokémon on screen is something to watch.
  const person = speaker && !String(line.sprite || '').startsWith('pokemon/') && !speaker.endsWith('방송') && !speaker.endsWith('무리') ? speaker : '';
  if (line?.choices?.length) return `${place}에서 ${person ? `${person}에게 ` : ''}할 대답을 고르세요`;
  if (phase === 'afterDialogue' || scene === 'rivalWon' || scene === 'rivalLost') {
    const hear = `${place}에서 ${person ? `${person}의 이야기를 듣` : '이야기를 마저 보'}고`;
    if (scene === 'rivalWon' && stage.rivalFirst) return `${hear} 트레이너들과 겨루세요`;
    if (stage.type === 'league') return `${hear} ${leagueNext(db, stage)}`;
    const way = leadsTo(db, rs, stage).replace(new RegExp(`^${place} `), '');
    // The story can go on where the player stands, in a stage of its own: nowhere to go, then.
    if (way && way !== to(place)) return `${hear} ${way.endsWith('타고') ? way.replace(/타고$/, '타') : `${way} 가`}세요`;
    return `${place}에서 ${person ? `${person}의 이야기를 들으` : '이야기를 마저 보'}세요`;
  }
  if (scene === 'rival') return `${place}에서 ${withJosa(getStageRival(stage, rs).nameKo, '과', '와')} 승부하세요`;
  if (stage.type === 'gym' && (scene || !stage.goalKo || rs.stageProgress?.enteredAt != null)) {
    return gymAim(db, stage, summary.must.left);
  }
  const pass = passes(db, rs, stage) && wayOn(db, rs, stage);
  if (pass) return pass;
  if (scene?.startsWith('partner:')) return `${place}에서 ${goalOf(rs, stage)}`;
  return stage.goalKo ? `${place}에서 ${stage.goalKo}` : `${place}에서 ${person ? `${person}의 이야기를 들으세요` : '주변을 살펴보세요'}`;
}

/** After the Champion: rumours on the town map, roaming Pokémon, then the Pokédex. `storyId` = the story's own next place: only its rumour counts. */
function rumourAim(db, rs, storyId = null) {
  const leads = getLegendLeads(db, db.world, rs).filter((l) => !storyId || l.stageId === storyId);
  const open = leads.find((l) => l.state === 'open');
  if (open) {
    const here = db.story.stages.find((s) => s.id === rs.stageId);
    // Already where the rumour points: what it tells of lies hidden on this road. Where a door leads there, only that is left.
    if (open.stageId === here.id) return `${placeKo(here)}에서 야생 포켓몬을 이기거나 다우징머신으로 숨은 도구를 찾으세요`;
    const door = getStageGates(db, db.world, rs, here.id).find((g) => g.to === open.stageId && g.unlocked);
    if (door) return goAndDo(route({ gate: door, goal: door.kind === 'ferry' ? here : db.story.stages.find((s) => s.id === door.to), steps: 1 }, placeKo(here)), '');
    const [, where, when] = open.titleKo.match(/^(.*?)(?: \((.+)\))?$/);
    return `타운맵의 ? 표시를 눌러 ${when ? `${when}에 ` : ''}${to(where)} 가서 소문을 확인하세요`;
  }
  if (leads.some((l) => l.state === 'roaming')) return `${regionOf(db).nameKo}의 도로를 다니며 떠도는 포켓몬을 찾으세요`;
  return '';
}

/** A Pokédex that is full enough for the game director at the Hotel Grand Lake: his present is waiting. */
function dexAim(db, rs) {
  const p = db.world?.people?.find((x) => x.kind === 'dex');
  if (!p || personState(rs, p, peopleStamp(), db) !== 'new') return '';
  return `${to(p.placeKo)} 가서 ${p.nameKo}에게 도감을 보여 주세요`;
}

/** The next aim, in one sentence. */
export const journeyGuide = (db, rs, summary) => once(guideOf(db, rs, summary));

function guideOf(db, rs, summary) {
  const { stage, phase, visit } = summary;
  if (!stage) return '';
  const place = placeKo(stage);
  if (rs.activeBattle && !rs.activeBattle.outcome) return battleAim(db, rs, summary);
  if (rs.currentFlyId) {
    const hub = rs.completedStages.includes(rs.stageId) && flyHubStage(db, db.world, rs);
    const rest = !hub && restOf(db, rs, stage);
    if (rest) return `${to(awayPlace(db, stage))} 돌아가 ${rest}`;
    return (hub && wayOn(db, rs, hub)) || `원래 있던 ${to(place)} 돌아가 이야기를 이어 가세요`;
  }
  const { left, total, beaten } = summary.must;
  if (visit) return visit.gym ? gymAim(db, stage, left) : visit.goalKo || visit.hint;
  if (summary.lines) return talkAim(db, rs, summary);
  if (summary.waiting) return `${place}에서 ${stage.goalKo}`;
  if (phase === 'starter') return `${place}에서 ${textOf(db, 'starterGuideKo')}`;
  // A road behind the player already does not hold them, whoever still stands there. Unless the story goes on deep inside this very place.
  if ((phase === 'wild' || phase === 'trainer') && passes(db, rs, stage) && !nextStoryHop(db, db.world, rs, stage.id)?.gate.ownLock) {
    const way = wayOn(db, rs, stage);
    if (way) return way;
  }
  if (phase === 'trainer' || phase === 'wild') {
    if (stage.type === 'gym') return gymAim(db, stage, left);
    if (summary.road) return roadAim(db, rs, stage);
    return `${place}에서 ${stage.goalKo || '트레이너를 모두 이기세요'} · 트레이너 ${beaten}/${total}`;
  }
  if (phase === 'boss') {
    if (summary.rivalBattle) return `${place}에서 ${withJosa(getStageRival(stage, rs).nameKo, '과', '와')} 승부하세요`;
    return stage.type === 'gym' ? gymAim(db, stage, 0) : `${place}에서 ${stage.goalKo || `${withJosa(stage.boss.nameKo, '과', '와')} 승부하세요`}`;
  }
  if (phase === 'town' && left && rs.devMode !== true) return townAim(db, rs, stage, summary.must);
  if (phase === 'wildBoss') return `${place}에서 ${withJosa(bareKo(stage.wildBoss.nameKo), '과', '와')} 싸워 잡으세요`;
  if (!isStoryPast(db, rs, regionOf(db).postgameFromStageId)) {
    return wayOn(db, rs, stage) || `${place}에서 나가는 길을 골라 여행을 이어 가세요`;
  }
  if (stage.quest && rs.completedStages.includes(stage.id) && !db.world.sceneOf?.[stage.id]) {
    const out = getStageGates(db, db.world, rs, stage.id).find((g) => g.unlocked);
    const outKo = out?.labelKo.replace(/로 돌아가기$/, '');
    return `${outKo && outKo !== place ? `${to(outKo)} 돌아가 ` : ''}타운맵에서 다음 소문을 확인하세요`;
  }
  // The story first, as long as some is left: this line and the marked door name the same place.
  const way = wayOn(db, rs, stage);
  const rumour = way ? rumourAim(db, rs, nextStoryHop(db, db.world, rs, stage.id).goal.id) : dexAim(db, rs) || rumourAim(db, rs);
  if (rumour || way) return rumour || way;
  // How far the Pokédex is from opening the lead that waits for it.
  const waits = (db.world?.leads || []).filter((l) => l.lock).map((l) => l.stageId);
  const arceus = getLegendLeads(db, db.world, rs).find((l) => waits.includes(l.stageId) && l.state === 'locked')?.lockReasonKo.match(/\((.+)\)/)?.[1];
  return `도감에서 아직 못 잡은 포켓몬을 확인하고 찾아 잡으세요${arceus ? ` · ${arceus}` : ''}`;
}
