/**
 * Battle Frontier (Tower, Factory, Arcade, Castle, Hall): runs, opponents, Frontier Brains, BP shop, move tutor.
 * Pure functions, no DOM. Everything lives in `rs.frontier`; battles run on copies (`run.arena`), so the
 * real party, items, HP and PP are never touched. `data` = data/frontier.json (sets, brains, tutor table), laid over by
 * the file of the region. A region with facilities of its own names them in `data.facilities`; `placeKo`, `classes`, `intros`,
 * `moreSets` and `recordKo` are then its own words, people and teams. `data.trains[id]` is a facility whose every person and team
 * is listed there: `cars` (which people stand in which car of a set), `people`, `pools` and `setRows`.
 */
import { calcStats, statIvs, statNature, createMon, expForLevel, learnOrReplaceMove } from './pokemon.mjs';
import { createBattle, isStatusImmune } from './battle.mjs';
import { withJosa } from './josa.mjs';
import { megaOn } from './mega.mjs';
import { buyLimit, fullKo } from './machines.mjs';

export const FRONTIER_KIND = 'frontier';
export const LEVEL_CAP = 50;
export const BRAIN_BP = 20;
export const PRINT_KO = Object.freeze({ silver: '은', gold: '금' });

const place = (id) => ({
  bg: `bg/battle_${id}_day.png`,
  enemyGround: `grounds/battle_${id}_enemy_all.png`,
  playerGround: `grounds/battle_${id}_player_all.png`,
});

export const FACILITIES = Object.freeze({
  tower: {
    id: 'tower', nameKo: '배틀타워', pick: 3, round: 7, brainAt: [21, 49], ...place('tower'),
    ruleKo: '포켓몬 3마리로 끝없이 이어지는 승부',
    brain: { nameKo: '종수', titleKo: '타워타이쿤', sprite: 'trainers/palmer.png', intro: '여기까지 올라온 실력, 내가 직접 확인해 주지!' },
  },
  factory: {
    id: 'factory', nameKo: '배틀팩토리', pick: 3, round: 7, brainAt: [21, 49], ...place('factory'),
    ruleKo: '빌린 포켓몬으로 싸우고, 이기면 상대와 교환',
    brain: { nameKo: '다슬', titleKo: '팩토리헤드', sprite: 'trainers/thorton.png', intro: '네 데이터는 전부 모아 뒀어. 이제 분석한 대로 되는지 볼까!' },
  },
  arcade: {
    id: 'arcade', nameKo: '배틀아케이드', pick: 3, round: 7, brainAt: [21, 49], ...place('arcade'),
    ruleKo: '배틀 전 룰렛이 승부의 조건을 바꿔요',
    brain: { nameKo: '달리아', titleKo: '아케이드스타', sprite: 'trainers/dahlia.png', intro: '운도 실력이야! 자, 신나게 즐겨 보자!' },
  },
  castle: {
    id: 'castle', nameKo: '배틀캐슬', pick: 3, round: 7, brainAt: [21, 49], ...place('castle'),
    ruleKo: '회복 없이 싸우고, 모은 CP로 준비해요',
    brain: { nameKo: '코크란', titleKo: '캐슬발레', sprite: 'trainers/darach.png', intro: '아가씨께서 지켜보고 계십니다. 전력으로 모시겠습니다.' },
  },
  hall: {
    id: 'hall', nameKo: '배틀스테이지', pick: 1, round: 10, brainAt: [50, 170], ...place('hall'),
    ruleKo: '한 마리로 17개 타입에 도전',
    brain: { nameKo: '케이트', titleKo: '스테이지마돈나', sprite: 'trainers/argenta.png', intro: '당신과 당신의 포켓몬이 쌓아 온 시간, 이 무대에서 보여 주세요.' },
  },
});
export const FACILITY_IDS = Object.freeze(Object.keys(FACILITIES));

const maisonBrain = (intro) => ({ nameKo: '라뉴이', titleKo: '배틀샤틀레느', sprite: 'trainers/hoenn/nita.png', intro });
/**
 * Facilities only some regions have. `brainAt` with null = no such Brain there; `noLegends`: Legendary and Mythical Pokémon stay out;
 * `needs`: the best streak elsewhere that opens it; `megaFrom`: opponents bring a Mega Stone from that win on;
 * `headStart`: opponents are as strong as after so many wins; `barItems`: items that stay outside; `setBp`: BP for the first, second …
 * set in a row (the last one repeats); `brainBp`: what the Brain pays.
 */
const MORE_FACILITIES = Object.freeze({
  maison: {
    id: 'maison', nameKo: '배틀하우스 싱글', pick: 3, round: 10, brainAt: [20, null], noLegends: true, megaFrom: 20, ...place('tower'),
    ruleKo: '포켓몬 3마리로 이어 가는 1대1 승부',
    brain: maisonBrain('에헤헷! 라뉴이야! 배틀하우스에 온 것을 환영해! 각오하라고! 이얍!!'),
  },
  maison_super: {
    id: 'maison_super', nameKo: '배틀하우스 슈퍼싱글', pick: 3, round: 10, brainAt: [null, 50], noLegends: true, megaFrom: 20, headStart: 14, ...place('tower'),
    needs: { of: 'maison', best: 20 },
    ruleKo: '처음부터 강한 상대가 나오는 승부',
    brain: maisonBrain('에헤헷! 난 라뉴이야! 나는 챔피언님을 아~주 보고 싶었어! 어서 시작하자고! 각오해~! 이얍!!'),
  },
  subway: {
    id: 'subway', nameKo: '싱글 트레인', pick: 3, round: 7, brainAt: [21, null], noLegends: true, barItems: ['soul-dew'], setBp: [3], brainBp: 0, ...place('tower'),
    ruleKo: '달리는 지하철에서 이어지는 1대1 승부',
    brain: { nameKo: '상행', titleKo: '서브웨이마스터', sprite: 'trainers/unova/subway_boss_ingo.png', intro: '' },
  },
  subway_super: {
    id: 'subway_super', nameKo: '슈퍼싱글 트레인', pick: 3, round: 7, brainAt: [null, 49], noLegends: true, barItems: ['soul-dew'], setBp: [5, 6, 7, 8, 9, 10], brainBp: 0, ...place('tower'),
    needs: { of: 'subway', best: 21 },
    ruleKo: '처음부터 강한 상대가 타는 지하철',
    brain: { nameKo: '상행', titleKo: '서브웨이마스터', sprite: 'trainers/unova/subway_boss_ingo.png', intro: '' },
  },
});
/** One facility, of whichever region. Undefined = there is no such place. */
export const facilityOf = (id) => FACILITIES[id] || MORE_FACILITIES[id];
/** The facilities a region has, in order: those its file names, or the five of the Frontier. */
export const frontierPlaces = (data) => (data?.facilities || FACILITY_IDS).map(facilityOf).filter(Boolean);
export const placeKo = (data) => data?.placeKo || '배틀프런티어';
/** What the strongest of a facility are called. */
export const brainKo = (data) => data?.brainKo || '프런티어 브레인';

/** Partner Tower: who comes along (two Pokémon each, `data.partners[id]` = two sets and one spare). */
export const PARTNERS = Object.freeze({
  cheryl: { id: 'cheryl', nameKo: '모미', sprite: 'trainers/trainer_cheryl.png', styleKo: '오래 버티는 높은 내구',
    metStage: 'ch04_eterna_forest', helloKo: '저는 모미예요. 잘 버티는 포켓몬이라면 자신 있어요. 함께해도 될까요?',
    againKo: '{player} 씨, 오랜만이에요! 영원의숲에서 받은 도움, 이제 제가 갚을게요.' },
  mira: { id: 'mira', nameKo: '미루', sprite: 'trainers/trainer_mira.png', styleKo: '강한 특수공격',
    metStage: 'ch05_wayward_cave', helloKo: '미루는 미루예요! 배틀타워에서 같이 싸울 사람을 찾고 있어요!',
    againKo: '앗, {player}다! 미루, 이제 길도 안 잃고 배틀도 잘해요! 같이 가요!' },
  riley: { id: 'riley', nameKo: '현이', sprite: 'trainers/trainer_riley.png', styleKo: '강한 물리공격',
    metStage: 'ch09_iron_island', helloKo: '나는 현이라고 하네. 괜찮다면 내 파동을 자네에게 보태지.',
    againKo: '또 만났군, {player}. 강철섬에서처럼 등을 맡기겠네.' },
  marley: { id: 'marley', nameKo: '미정', sprite: 'trainers/trainer_marley.png', styleKo: '먼저 움직이는 스피드',
    metStage: 'pg_victory_road_marley', helloKo: '……미정. ……같이 싸울 사람, 찾고 있어?',
    againKo: '……{player}. 기다렸어. ……조금만.' },
  buck: { id: 'buck', nameKo: '맥', sprite: 'trainers/trainer_buck.png', styleKo: '바위·강철의 단단한 방어',
    metStage: 'pg_stark_mountain', helloKo: '난 맥! 사천왕 대엽의 동생이지만, 난 내 방식대로 강해질 거야!',
    againKo: '어이, {player}! 하드마운틴 때처럼 뜨겁게 가 보자고!' },
});
export const PARTNER_IDS = Object.freeze(Object.keys(PARTNERS));
/** Who comes along in the region of `data`: its own people (`data.partnerPeople`), or the five above. */
export const partnersOf = (data) => data?.partnerPeople || PARTNERS;
export const PARTNER_PICK = 2;

/** Battle Tower ranks: total wins and best streak (singles and partner together) needed for rank 1, 2, … 10. */
export const TOWER_RANKS = Object.freeze([[0, 0], [3, 3], [7, 7], [14, 10], [21, 14], [35, 21], [60, 28], [90, 35], [130, 42], [200, 49]]
  .map(([wins, best]) => Object.freeze({ wins, best })));
/** Species kept in the "most used" list. */
const USED_LIMIT = 40;

/** Battle Hall: the 17 types of the original (no Fairy). */
export const HALL_TYPES = Object.freeze(['normal', 'fire', 'water', 'electric', 'grass', 'ice', 'fighting', 'poison', 'ground',
  'flying', 'psychic', 'bug', 'rock', 'ghost', 'dragon', 'dark', 'steel']);

const PHASES = ['rent', 'type', 'roulette', 'ready', 'battle', 'swap', 'round', 'over'];
const STREAK_KEYS = ['tower', 'towerPartner', 'factory50', 'factory100', 'arcade', 'castle', 'hall'];

const CLASSES = [
  ['엘리트트레이너', 'ace_trainer_male', ['준호', '태경', '시온', '도윤', '재하']],
  ['베테랑트레이너', 'veteran', ['만수', '기철', '원섭', '창호']],
  ['드래곤조련사', 'dragon_tamer', ['용하', '승룡', '건우']],
  ['초능력자', 'psychic_male', ['영훈', '묵현', '세린']],
  ['태권왕', 'black_belt', ['대산', '무혁', '강철']],
  ['등산가', 'hiker', ['석호', '봉구', '산하']],
  ['연구원', 'scientist', ['정안', '하진', '규식']],
  ['짧은치마', 'lass', ['다은', '소희', '유나']],
  ['반바지꼬마', 'youngster', ['민재', '동우', '찬이']],
  ['피크닉걸', 'picnicker', ['보라', '새롬', '지아']],
  ['선원', 'sailor', ['해성', '도진', '파랑']],
  ['유적마니아', 'ruin_maniac', ['고석', '영배', '덕수']],
  ['기타리스트', 'guitarist', ['리온', '준서', '현']],
  ['스키선수', 'skier_female', ['설아', '눈별', '하린']],
  ['낚시꾼', 'fisherman', ['철용', '광수', '어진']],
];
const INTROS = ['연승은 여기서 끝이야!', '좋은 승부를 기대할게!', '내 포켓몬들은 만만치 않아!', '프런티어의 실력을 보여 주지!',
  '긴장되는걸… 그래도 이길 거야!', '여기까지 온 걸 보니 제법인데?', '전략은 이미 세워 뒀어!'];

const clone = (v) => (v === undefined ? undefined
  : typeof structuredClone === 'function' ? structuredClone(v) : JSON.parse(JSON.stringify(v)));
const isObj = (v) => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
const int = (v, max = 1e9) => Math.min(max, Math.max(0, Math.floor(Number(v) || 0)));
const pickOne = (list, rng) => list[Math.min(list.length - 1, Math.floor(rng() * list.length))];
const speciesOf = (db, key) => db?.pokedex?.species?.[String(key)] || null;
const dexOf = (db, mon) => String(speciesOf(db, mon.key)?.dexId ?? mon.key);
const itemKo = (db, slug) => db.items?.[slug]?.nameKo || slug;
const fail = (reason) => ({ ok: false, reason });
/** Too little CP. The screen reads `code`, never the words. */
const failCp = () => ({ ok: false, code: 'NO_CP', reason: 'CP가 모자라요.' });
/** What `castleBlock` answers when only the CP is missing: the castle screen compares these very words. */
const CP_SHORT = 'CP가 모자라요';
const alive = (m) => Boolean(m) && m.hp > 0;

function shuffled(list, rng) {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.min(i, Math.floor(rng() * (i + 1)));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Save                                                                */
/* ------------------------------------------------------------------ */

const freshCastle = () => ({ cp: 10, ranks: { heal: 1, item: 1, info: 1 } });

function cleanRun(raw) {
  if (!isObj(raw) || !facilityOf(raw.facility) || !PHASES.includes(raw.phase)) return null;
  const run = clone(raw);
  if (!Array.isArray(run.team) || run.team.some((m) => !isObj(m) || !m.uid || !m.key || !Array.isArray(m.moves))) return null;
  if (run.phase !== 'rent' && !run.team.length) return null;
  if (run.phase === 'rent' && run.rentals != null && !Array.isArray(run.rentals)) return null;
  const okNext = isObj(run.next) && isObj(run.next.trainer) && Array.isArray(run.next.team) && run.next.team.length > 0;
  if (!okNext) run.next = null;
  // The set is already won when the encore waits: without its opponent the round simply ends.
  if (run.encore && (!okNext || !isObj(run.encore))) endEncore(run);
  if (run.facility === 'arcade' && (!isObj(run.roulette) || !Array.isArray(run.roulette.cells)
    || !ROULETTE[run.roulette.cells[run.roulette.hit]])) run.roulette = null;
  // Without a usable opponent the lobby rolls a new one (`prepareNext`).
  if (run.phase === 'battle' && !(okNext && isObj(run.arena) && Array.isArray(run.arena.party))) { run.phase = 'ready'; delete run.arena; }
  if (run.phase === 'swap' && !okNext) run.phase = 'ready';
  if (run.facility !== 'tower' || run.partner == null) delete run.partner;
  // Partners of any region: their two Pokémon in the team carry the name.
  else if (typeof run.partner !== 'string' || !(PARTNERS[run.partner] || run.team.some((m) => m.partner === run.partner))) return null;
  run.streak = int(run.streak);
  run.wins = int(run.wins, facilityOf(run.facility).round);
  run.level = run.facility === 'factory' && run.level === 100 ? 100 : LEVEL_CAP;
  run.key = streakKey(run.facility, run.level, run.partner);
  if (run.arena) delete run.arena.activeBattle;
  return run;
}

/** Tower records. Saves from before them start from the tower's best streak and print. */
function cleanTowerStats(raw, best, print) {
  const src = isObj(raw) ? raw : {};
  const partnerBy = {};
  for (const id of PARTNER_IDS) partnerBy[id] = int(src.partnerBy?.[id]);
  for (const [id, n] of Object.entries(isObj(src.partnerBy) ? src.partnerBy : {})) if (/^[a-z]{2,16}$/.test(id) && int(n)) partnerBy[id] = int(n);
  const used = Object.fromEntries(Object.entries(isObj(src.used) ? src.used : {})
    .filter(([key, n]) => /^[\w-]{1,24}$/.test(key) && int(n)).slice(0, USED_LIMIT).map(([key, n]) => [key, int(n)]));
  return {
    singleBest: Math.max(int(src.singleBest), best), partnerBest: int(src.partnerBest),
    singleWins: Math.max(int(src.singleWins), best), partnerWins: int(src.partnerWins),
    brainWins: Math.max(int(src.brainWins), print === 'none' ? 0 : 1), partnerBy, used,
  };
}

/** Always a new, detached object; safe with missing or broken values. */
export function normalizeFrontier(raw) {
  const src = isObj(raw) ? raw : {};
  const prints = {};
  const best = {};
  for (const id of FACILITY_IDS) {
    prints[id] = ['silver', 'gold'].includes(src.prints?.[id]) ? src.prints[id] : 'none';
    best[id] = int(src.best?.[id]);
  }
  const streaks = {};
  for (const key of STREAK_KEYS) streaks[key] = int(src.streaks?.[key]);
  // The facilities of other regions leave a trace only where they were played.
  for (const id of Object.keys(MORE_FACILITIES)) {
    if (['silver', 'gold'].includes(src.prints?.[id])) prints[id] = src.prints[id];
    if (int(src.best?.[id])) best[id] = int(src.best[id]);
    if (int(src.streaks?.[id])) streaks[id] = int(src.streaks[id]);
  }
  const castle = freshCastle();
  if (isObj(src.castle)) {
    castle.cp = int(src.castle.cp ?? castle.cp, 9999);
    for (const k of Object.keys(castle.ranks)) castle.ranks[k] = Math.max(1, int(src.castle.ranks?.[k], 3));
  }
  const hall = { cleared: {}, used: {} };
  for (const t of HALL_TYPES) {
    const c = int(src.hall?.cleared?.[t], 10);
    const u = int(src.hall?.used?.[t], 1023);
    if (c) hall.cleared[t] = c;
    if (u) hall.used[t] = u;
  }
  return {
    bp: int(src.bp, 9999), prints, best, streaks, castle, hall, run: cleanRun(src.run),
    towerStats: cleanTowerStats(src.towerStats, best.tower, prints.tower),
  };
}

function box(rs) {
  if (!isObj(rs.frontier) || !isObj(rs.frontier.streaks) || !isObj(rs.frontier.towerStats)) rs.frontier = normalizeFrontier(rs.frontier);
  return rs.frontier;
}

export function streakKey(facility, level = LEVEL_CAP, partner = null) {
  if (partner) return `${facility}Partner`;
  return facility === 'factory' ? `factory${level === 100 ? 100 : 50}` : facility;
}

/** Why the whole place is closed ('' = open). `data.opens` = the stage of the story that opens it, where that is not the League. */
export function lockReason(rs, devMode = false, data = null) {
  const { stage, ko } = data?.opens || {};
  if (devMode || (stage ? rs?.completedStages?.includes(stage) : rs?.championCleared)) return '';
  return ko || '챔피언을 이기면 열려요';
}

/** Best streak and print of a facility, also one never played. */
export const bestOf = (f, id) => f.best[id] || 0;
export const printOf = (f, id) => f.prints[id] || 'none';

/** Why a facility is still closed although the place itself is open ('' = it is open). */
export function facilityLock(rs, id, devMode = false) {
  const needs = facilityOf(id)?.needs;
  if (!needs || devMode || bestOf(box(rs), needs.of) >= needs.best) return '';
  return `${facilityOf(needs.of).nameKo}에서 ${needs.best}연승을 하면 열려요`;
}

/** Rank 1–10 with what is still missing for the next one (`next` = null at the top). */
export function towerRank(f) {
  const t = f.towerStats;
  const wins = t.singleWins + t.partnerWins;
  const best = Math.max(t.singleBest, t.partnerBest);
  let rank = 1;
  while (rank < TOWER_RANKS.length && wins >= TOWER_RANKS[rank].wins && best >= TOWER_RANKS[rank].best) rank += 1;
  const goal = TOWER_RANKS[rank];
  return { rank, wins, best, next: goal ? { rank: rank + 1, ...goal, winsLeft: Math.max(0, goal.wins - wins), bestLeft: Math.max(0, goal.best - best) } : null };
}

/** The species brought most often: `{ key, count }` or null. */
export function mostUsed(f) {
  const [top] = Object.entries(f.towerStats.used).sort((a, b) => b[1] - a[1]);
  return top ? { key: top[0], count: top[1] } : null;
}

function countUsed(stats, team) {
  const mine = team.filter((m) => !m.partner).map((m) => String(m.key));
  for (const key of mine) {
    if (!stats.used[key] && Object.keys(stats.used).length >= USED_LIMIT) {
      const least = Object.entries(stats.used).filter(([k]) => !mine.includes(k)).sort((a, b) => a[1] - b[1])[0][0];
      delete stats.used[least];
    }
    stats.used[key] = (stats.used[key] || 0) + 1;
  }
}

/* ------------------------------------------------------------------ */
/* Entry                                                               */
/* ------------------------------------------------------------------ */

/** Sets the level and recomputes stats; HP keeps its share. */
export function setMonLevel(db, mon, level) {
  const sp = speciesOf(db, mon.key);
  const share = mon.maxHp > 0 ? mon.hp / mon.maxHp : 1;
  mon.level = Math.max(1, Math.min(100, Math.floor(level)));
  mon.exp = expForLevel(sp?.growthRate, mon.level, db.rules);
  mon.stats = calcStats(sp, mon.level, statIvs(mon), mon.evs, statNature(mon), db.rules);
  mon.maxHp = mon.stats.hp;
  mon.hp = mon.hp > 0 ? Math.max(1, Math.min(mon.maxHp, Math.round(mon.maxHp * share))) : 0;
  return mon;
}

function refresh(mon) {
  mon.hp = mon.maxHp;
  mon.status = null;
  mon.sleepTurns = 0;
  mon.toxCounter = 0;
  for (const m of mon.moves) m.pp = m.maxPp;
  return mon;
}

/** Healed copy for the Frontier: above Lv.50 → Lv.50 stats, at or below → as it is. The original stays as it was. */
export function flatCopy(db, mon, uid) {
  const copy = clone(mon);
  copy.uid = uid;
  copy.moves = copy.moves.map((m) => {
    const slug = typeof m === 'string' ? m : m.slug;
    const maxPp = m.maxPp ?? db.moves[slug]?.pp ?? 5;
    return { slug, pp: maxPp, maxPp };
  });
  if (copy.level > LEVEL_CAP) setMonLevel(db, copy, LEVEL_CAP);
  copy.maxHp = copy.stats?.hp ?? copy.maxHp;
  return refresh(copy);
}

/** First clash of species / held item inside `mons`, as a sentence ('' = none). */
export function duplicateReason(db, mons) {
  for (let i = 0; i < mons.length; i += 1) {
    for (let j = i + 1; j < mons.length; j += 1) {
      const [a, b] = [mons[i], mons[j]];
      const names = `${withJosa(a.nickname || '포켓몬', '과', '와')} ${b.nickname || '포켓몬'}`;
      if (dexOf(db, a) === dexOf(db, b)) return `${withJosa(names, '은', '는')} 같은 종류예요. 서로 다른 포켓몬을 골라 주세요.`;
      if (a.heldItem && a.heldItem === b.heldItem) {
        return `${withJosa(names, '이', '가')} 똑같이 ${withJosa(itemKo(db, a.heldItem), '을', '를')} 지녔어요. 도구를 바꿔 주세요.`;
      }
    }
  }
  return '';
}

/** Legendary and Mythical Pokémon. */
export const isLegend = (db, mon) => {
  const sp = speciesOf(db, mon?.key);
  return Boolean(sp?.isLegendary || sp?.isMythical);
};

/** `picks` = party indexes in battle order. Developer mode may enter with fewer Pokémon. */
export function checkEntry(db, rs, facility, picks, devMode = false, partner = null) {
  const need = partner ? PARTNER_PICK : facilityOf(facility)?.pick;
  if (!need) return fail('없는 시설이에요.');
  const mons = picks.map((i) => rs.party?.[i]);
  if (mons.some((m) => !m || m.isEgg)) return fail('알은 참가할 수 없어요.');
  if (new Set(picks).size !== picks.length || picks.length > need) return fail(`${need}마리만 고를 수 있어요.`);
  const barred = facilityOf(facility).noLegends && mons.find((m) => isLegend(db, m));
  if (barred) return fail(`${withJosa(barred.nickname || speciesOf(db, barred.key)?.nameKo || '이 포켓몬', '은', '는')} 여기에 참가할 수 없어요. 전설의 포켓몬은 나갈 수 없어요.`);
  const shut = mons.find((m) => facilityOf(facility).barItems?.includes(m.heldItem));
  if (shut) return fail(`${withJosa(itemKo(db, shut.heldItem), '은', '는')} 여기에 가지고 들어갈 수 없어요. 도구를 바꿔 주세요.`);
  const dup = duplicateReason(db, mons);
  if (dup) return fail(dup);
  if (picks.length < need && !(devMode && picks.length)) return fail(`포켓몬 ${need}마리를 골라 주세요. (${picks.length}/${need})`);
  return { ok: true };
}

/** The partner's two Pokémon: spares step in for a species, other items for an item the player's own already bring. */
export function partnerTeam(db, data, id, mine, uid, rng = Math.random) {
  const taken = new Set(mine.map((m) => dexOf(db, m)));
  const sets = (data.partners?.[id] || []).filter((s) => !taken.has(dexOf(db, s))).slice(0, 2);
  if (sets.length < 2) sets.push(...pickSets(db, data.sets, 4, 2 - sets.length, [...mine, ...sets], rng));
  const items = new Set(mine.map((m) => m.heldItem).filter(Boolean));
  return sets.map((s, i) => {
    const item = items.has(s.item) ? PARTNER_ITEMS.find((slug) => !items.has(slug) && !sets.some((o) => o.item === slug)) : s.item;
    items.add(item);
    const mon = buildSetMon(db, { ...s, item }, LEVEL_CAP, 31, rng);
    return Object.assign(mon, { uid: `${uid}${i}`, partner: id, nickname: `${partnersOf(data)[id].nameKo}의 ${speciesOf(db, s.key).nameKo}` });
  });
}
const PARTNER_ITEMS = ['expert-belt', 'lum-berry', 'quick-claw', 'shell-bell', 'silk-scarf'];

export function startRun(db, data, rs, { facility, picks = [], level = LEVEL_CAP, partner = null, devMode = false, now = Date.now() } = {}, rng = Math.random) {
  const lock = lockReason(rs, devMode, data);
  if (lock) return fail(lock);
  const f = box(rs);
  if (f.run && f.run.phase !== 'over') return fail('이미 진행 중인 도전이 있어요.');
  if (!frontierPlaces(data).some((d) => d.id === facility)) return fail('없는 시설이에요.');
  const shut = facilityLock(rs, facility, devMode);
  if (shut) return fail(`${shut}.`);
  if (partner && (facility !== 'tower' || !partnersOf(data)[partner])) return fail('함께할 파트너를 골라 주세요.');
  const lv = facility === 'factory' && level === 100 ? 100 : LEVEL_CAP;
  let team = [];
  if (facility !== 'factory') {
    const res = checkEntry(db, rs, facility, picks, devMode, partner);
    if (!res.ok) return res;
    team = picks.map((i, n) => flatCopy(db, rs.party[i], `fr_${now.toString(36)}_${n}`));
    if (partner) team.push(...partnerTeam(db, data, partner, team, `fr_${now.toString(36)}_p`, rng));
  }
  const key = streakKey(facility, lv, partner);
  f.run = {
    facility, key, level: lv, streak: f.streaks[key] || 0, wins: 0, team, next: null, met: [],
    phase: facility === 'factory' ? 'rent' : 'ready', startedAt: now, ...(partner ? { partner } : {}),
  };
  prepareNext(db, data, rs, rng);
  return { ok: true, run: f.run };
}

/* ------------------------------------------------------------------ */
/* Opponents                                                           */
/* ------------------------------------------------------------------ */

const EV_SPREADS = {
  as: { atk: 252, spe: 252, hp: 4 }, cs: { spa: 252, spe: 252, hp: 4 }, ha: { hp: 252, atk: 252, spd: 4 },
  hc: { hp: 252, spa: 252, spd: 4 }, hb: { hp: 252, def: 252, spd: 4 }, hd: { hp: 252, spd: 252, def: 4 },
};

const EV_LETTERS = { h: 'hp', a: 'atk', b: 'def', c: 'spa', d: 'spd', s: 'spe' };
/** The EVs of a set: a spread from above, or 510 shared out among the letters that are there ('' = none). */
function evsOf(code) {
  if (EV_SPREADS[code]) return EV_SPREADS[code];
  const stats = [...(code || '')].map((c) => EV_LETTERS[c]).filter(Boolean);
  const each = stats.length ? Math.min(252, Math.floor(510 / stats.length / 4) * 4) : 0;
  return Object.fromEntries(stats.map((s) => [s, each]));
}

/** A set written in one short row: `[species, EVs, nature, item, ...moves]`. */
export const setOfRow = ([key, ev, nature, item, ...moves]) => ({ key, ev, nature, item, moves });

/** `count` sets that share no species and no item with each other or with `taken`; the item rule gives way before a place stays empty. */
export function drawSets(db, sets, count, taken = [], rng = Math.random) {
  const out = [];
  for (const strict of [true, false]) {
    for (const s of shuffled(sets, rng)) {
      if (out.length >= count) return out;
      const rest = [...taken, ...out];
      if (rest.some((o) => dexOf(db, o) === dexOf(db, s) || (strict && s.item && (o.item || o.heldItem) === s.item))) continue;
      out.push(s);
    }
  }
  return out;
}

/** `effort` scales the set's EVs (1 = the full 252 / 252 / 4). */
export function buildSetMon(db, set, level, iv, rng = Math.random, effort = 1, metLocation = '배틀프런티어') {
  const sp = speciesOf(db, set.key);
  const rate = sp.genderRate;
  const ivs = Object.fromEntries(['hp', 'atk', 'def', 'spa', 'spd', 'spe'].map((s) => [s, iv]));
  const mon = createMon(db, set.key, level, {
    ivs, evs: Object.fromEntries(Object.entries(evsOf(set.ev)).map(([k, v]) => [k, Math.floor(v * effort)])), nature: set.nature, heldItem: set.item || null, moves: set.moves, shiny: false,
    ability: set.ability || (sp.abilities?.length ? pickOne(sp.abilities, rng) : null),
    gender: rate == null || rate < 0 ? 'genderless' : rate === 0 ? 'm' : rate >= 8 ? 'f' : rng() * 8 < rate ? 'f' : 'm',
    metLocation,
  });
  if (set.mega && megaOn(db)) mon.megaPlan = true;
  return mon;
}

/** 1 (first round) … 4 (fourth round and later). */
const roundTier = (n) => Math.min(4, Math.ceil(n / 7));
const tierIv = (n) => [6, 12, 18, 25, 31][Math.min(4, Math.ceil(n / 7) - 1)];
const tierEffort = (n) => [0.3, 0.6, 0.85, 1][roundTier(n) - 1];

/** `count` sets of different species and items around `tier`, never one from `avoid` (Pokémon). */
function pickSets(db, pool, tier, count, avoid, rng) {
  const dex = new Set(avoid.map((m) => dexOf(db, m)));
  const items = new Set(avoid.map((m) => m.heldItem).filter(Boolean));
  const out = [];
  // Mostly the wanted tier, now and then one step easier; then any tier, then repeated items.
  const passes = [
    (s) => s.tier === tier || (s.tier === tier - 1 && rng() < 0.25),
    (s) => Math.abs(s.tier - tier) <= 1,
    () => true,
  ];
  for (const strictItem of [true, false]) {
    for (const fits of passes) {
      for (const s of shuffled(pool, rng)) {
        if (out.length >= count) return out;
        const no = dexOf(db, s);
        if (dex.has(no) || (strictItem && items.has(s.item)) || !fits(s)) continue;
        dex.add(no);
        items.add(s.item);
        out.push(s);
      }
    }
  }
  return out;
}

export const brainNumber = (facility, n) => facilityOf(facility).brainAt.indexOf(n) + 1; // 0 = no Brain
export const hallLevel = (level, rank) => Math.max(1, Math.min(100, Math.round(level * (0.7 + 0.033 * rank))));

const SETUP = new Set(['swords-dance', 'nasty-plot', 'calm-mind', 'dragon-dance', 'bulk-up', 'quiver-dance', 'curse', 'agility', 'growth', 'cotton-guard', 'acid-armor', 'cosmic-power', 'defend-order']);
const AILMENT = new Set(['toxic', 'thunder-wave', 'will-o-wisp', 'hypnosis', 'sleep-powder', 'stun-spore', 'confuse-ray', 'yawn', 'leech-seed']);
const STALL = new Set(['recover', 'soft-boiled', 'roost', 'synthesis', 'moonlight', 'morning-sun', 'slack-off', 'wish', 'protect', 'reflect', 'light-screen', 'pain-split', 'strength-sap']);

/** The Factory's advance hint: the most common type and how the team likes to fight. */
export function teamHint(db, team) {
  const types = {};
  const style = { setup: 0, ailment: 0, stall: 0 };
  for (const mon of team) {
    for (const t of speciesOf(db, mon.key)?.types || []) types[t] = (types[t] || 0) + 1;
    for (const { slug } of mon.moves) {
      if (SETUP.has(slug)) style.setup += 1;
      if (AILMENT.has(slug)) style.ailment += 1;
      if (STALL.has(slug)) style.stall += 1;
    }
  }
  const [type, n] = Object.entries(types).sort((a, b) => b[1] - a[1])[0] || ['', 0];
  const [kind, uses] = Object.entries(style).sort((a, b) => b[1] - a[1])[0];
  const typeText = n >= 2 ? `${db.rules.typesKo[type] || type} 타입이 많아요` : '특별히 많은 타입은 없어요';
  const styleText = !uses ? '힘으로 밀어붙이는 편이에요'
    : { setup: '능력을 올린 뒤 몰아치는 편이에요', ailment: '상태 이상을 노리는 편이에요', stall: '오래 버티는 편이에요' }[kind];
  return `${typeText}. ${styleText}.`;
}

/** The teams of a region: those everybody shares and its own. The ones with a Mega Stone come one at a time (`megaStar`). */
const poolOf = (data) => (data.moreSets ? [...data.sets, ...data.moreSets.filter((s) => !s.mega)] : data.sets);
function megaStar(db, data, def, n, rng) {
  const megas = n > (def.megaFrom ?? Infinity) && megaOn(db) ? (data.moreSets || []).filter((s) => s.mega) : [];
  return megas.length && rng() < 0.35 ? pickOne(megas, rng) : null;
}

/** Whoever stands in the next car. The one who follows the Brain (`after`) is rolled together with him. */
function rollCar(db, data, run, train, rng) {
  const n = run.streak + 1;
  const { round } = facilityOf(run.facility);
  const brain = brainNumber(run.facility, n);
  const built = (rows, iv) => rows.map((s) => buildSetMon(db, s, LEVEL_CAP, iv, rng, 1, placeKo(data)));
  const masters = (who, id) => ({
    trainer: { ...who, team: undefined, id, role: 'champion', isBoss: true, prizeMult: 0, party: [] },
    team: built(shuffled(who.team.map((i) => setOfRow(data.setRows[i])), rng), 31),
  });
  if (brain && train.brains?.[brain]) {
    const { trainer, team } = masters(train.brains[brain], `frontier_${run.facility}`);
    const after = train.after?.[brain] ? masters(train.after[brain], `frontier_${run.facility}_after`) : null;
    return { n, brain, trainer, team, hint: teamHint(db, team), ...(after ? { after } : {}) };
  }
  const car = train.cars[Math.min(train.cars.length - 1, Math.floor(run.streak / round))][n % round === 0 ? 1 : 0];
  let no = car[0];
  for (let i = 0; i < 12; i += 1) {
    no = Math.min(car[1], car[0] + Math.floor(rng() * (car[1] - car[0] + 1)));
    if (!(run.met || []).includes(no)) break;
  }
  run.met = [...(run.met || []), no].slice(-20);
  const [nameKo, titleKo, sprite, pool, intro, outro] = data.people[no];
  const iv = data.ivs.find(([upTo]) => no < upTo)?.[1] ?? 31;
  const team = built(drawSets(db, data.pools[pool].map((i) => setOfRow(data.setRows[i])), 3, [], rng), iv);
  return {
    n, brain: 0, team, hint: teamHint(db, team),
    trainer: { id: 'frontier', nameKo, titleKo, sprite, intro, outro, role: n > 14 ? 'leader' : n > 7 ? 'rival' : '', prizeMult: 0, party: [] },
  };
}

function rollOpponent(db, data, run, rng, { type = null, rank = 1 } = {}) {
  if (data.trains?.[run.facility]) return rollCar(db, data, run, data.trains[run.facility], rng);
  const n = run.streak + 1;
  const def = facilityOf(run.facility);
  const might = n + (def.headStart || 0);
  const brain = brainNumber(run.facility, n);
  const strongest = Math.max(...run.team.map((m) => m.level), 1);
  let level = run.facility === 'factory' ? run.level : LEVEL_CAP;
  let tier = roundTier(might);
  let iv = tierIv(might);
  let effort = brain ? 1 : tierEffort(might);
  let sets;
  if (run.facility === 'hall') {
    level = brain ? strongest : hallLevel(strongest, rank);
    tier = brain ? 4 : rank <= 3 ? 1 : rank <= 5 ? 2 : rank <= 7 ? 3 : 4;
    iv = brain ? 31 : Math.min(31, rank * 3 + 1);
    if (!brain) effort = Math.min(1, rank * 0.12);
    const total = (s) => Object.values(speciesOf(db, s.key).baseStats).reduce((a, b) => a + b, 0);
    // Argenta brings one Pokémon of any type; her second match draws only from the strongest.
    const pool = brain
      ? [...data.sets, ...(data.brains.tower?.[2] || [])].filter((s) => (s.tier || 4) === 4 && total(s) >= (brain === 2 ? 530 : 480))
      : data.sets.filter((s) => speciesOf(db, s.key).types.includes(type));
    sets = brain ? [pickOne(pool, rng)] : pickSets(db, pool, tier, 1, [], rng);
  } else if (brain && data.brains[run.facility]?.[brain]) {
    sets = shuffled([...data.brains[run.facility][brain], ...(run.partner ? data.brains.towerPartner[brain] : [])], rng);
    iv = 31;
  } else {
    if (brain) iv = 31;
    // Factory opponents never bring what the player has rented (so every trade stays legal).
    const avoid = run.facility === 'factory' ? run.team : [];
    const star = megaStar(db, data, def, n, rng);
    sets = pickSets(db, poolOf(data), brain ? 4 : tier, (run.partner ? 4 : 3) - (star ? 1 : 0), star ? [...avoid, { ...star, heldItem: star.item }] : avoid, rng);
    if (star) sets.push(star);
  }
  const team = sets.map((s) => buildSetMon(db, s, level, iv, rng, effort, placeKo(data)));
  let trainer;
  if (brain) {
    trainer = { ...def.brain, id: `frontier_${run.facility}`, role: 'champion', isBoss: true };
  } else {
    let cls;
    let nameKo;
    for (let i = 0; i < 8; i += 1) {
      cls = pickOne(data.classes || CLASSES, rng);
      nameKo = pickOne(cls[2], rng);
      if (!(run.met || []).includes(cls[0] + nameKo)) break;
    }
    run.met = [...(run.met || []), cls[0] + nameKo].slice(-10);
    trainer = { id: 'frontier', nameKo, titleKo: cls[0], sprite: cls[1].includes('/') ? cls[1] : `trainers/${cls[1]}.png`, role: n > 14 || rank > 6 ? 'leader' : n > 7 ? 'rival' : '', intro: pickOne(data.intros || INTROS, rng) };
  }
  return { n, brain, trainer: { ...trainer, prizeMult: 0, party: [] }, team, hint: teamHint(db, team), ...(type && !brain ? { type, rank } : {}) };
}

/** Rolls whatever the lobby still needs (rentals, opponent, roulette board). True when something changed. */
export function prepareNext(db, data, rs, rng = Math.random) {
  const run = box(rs).run;
  if (!run || !['rent', 'type', 'ready', 'roulette'].includes(run.phase)) return false;
  if (run.phase === 'rent') {
    if (run.rentals?.length) return false;
    const n = run.streak + 1;
    run.rentals = pickSets(db, data.sets, roundTier(n), 6, [], rng).map((s) => buildSetMon(db, s, run.level, Math.min(31, tierIv(n) + 12), rng));
    // The hint for the first opponent is given before renting, so that opponent is rolled here too.
    run.next = rollOpponent(db, data, { ...run, team: run.rentals }, rng);
    return true;
  }
  let changed = false;
  if (!run.next || run.next.n !== run.streak + 1) {
    if (run.facility === 'hall' && !brainNumber('hall', run.streak + 1)) {
      run.next = null;
      changed = run.phase !== 'type';
      run.phase = 'type';
      return changed;
    }
    run.next = rollOpponent(db, data, run, rng);
    run.roulette = null;
    run.phase = 'ready';
    changed = true;
  }
  if (run.facility === 'arcade' && !run.roulette) {
    run.roulette = rollRoulette(run, rng);
    changed = true;
  }
  if (run.facility === 'arcade') run.phase = run.roulette.stopped ? 'ready' : 'roulette';
  return changed;
}

/** Another member goes first in the next battle. */
export function leadWith(rs, idx) {
  const run = box(rs).run;
  if (!run || !run.team[idx] || !['ready', 'roulette', 'type'].includes(run.phase)) return false;
  run.team.unshift(...run.team.splice(idx, 1));
  return true;
}

/* ------------------------------------------------------------------ */
/* Factory                                                             */
/* ------------------------------------------------------------------ */

export function rentTeam(db, rs, picks) {
  const run = box(rs).run;
  if (run?.phase !== 'rent') return fail('지금은 고를 수 없어요.');
  const mons = [...new Set(picks)].map((i) => run.rentals?.[i]).filter(Boolean);
  if (mons.length !== 3) return fail(`포켓몬 3마리를 골라 주세요. (${mons.length}/3)`);
  const dup = duplicateReason(db, mons);
  if (dup) return fail(dup);
  run.team = mons.map(clone);
  run.rentals = null;
  run.phase = 'ready';
  return { ok: true };
}

export function swapReason(db, run, mine, theirs) {
  const got = run?.next?.team?.[theirs];
  if (!got || !run.team[mine]) return '교환할 포켓몬을 골라 주세요.';
  return duplicateReason(db, run.team.map((m, i) => (i === mine ? got : m)));
}

/** `mine == null` keeps the team as it is. */
export function swapRental(db, rs, mine = null, theirs = null) {
  const run = box(rs).run;
  if (run?.phase !== 'swap') return fail('지금은 교환할 수 없어요.');
  if (mine != null) {
    const reason = swapReason(db, run, mine, theirs);
    if (reason) return fail(reason);
    run.team[mine] = refresh(clone(run.next.team[theirs]));
  }
  run.next = null;
  run.phase = 'ready';
  return { ok: true };
}

/* ------------------------------------------------------------------ */
/* Arcade roulette                                                     */
/* ------------------------------------------------------------------ */

const LOANS = ['leftovers', 'life-orb', 'focus-sash', 'expert-belt', 'sitrus-berry', 'lum-berry', 'shell-bell', 'quick-claw'];
const STATUS_WORD = { psn: '독', brn: '화상', par: '마비', slp: '잠' };
const statusEvent = (who, status) => ({
  who, nameKo: `${who === 'ally' ? '우리 팀' : '상대 팀'} ${STATUS_WORD[status]}`, icon: STATUS_WORD[status], status,
  descKo: `${who === 'ally' ? '우리' : '상대'} 포켓몬이 모두 ${status === 'slp' ? '잠든 채로' : `${STATUS_WORD[status]} 상태로`} 시작해요.`,
});
const weatherEvent = (weather, icon, nameKo) => ({ who: 'field', nameKo, icon, weather, descKo: `${withJosa(nameKo, '으로', '로')} 배틀을 시작해요.` });

/** Every square of the board. `icon` = short label on the square. */
export const ROULETTE = Object.freeze({
  allyPsn: statusEvent('ally', 'psn'), allyBrn: statusEvent('ally', 'brn'), allyPar: statusEvent('ally', 'par'), allySlp: statusEvent('ally', 'slp'),
  foePsn: statusEvent('foe', 'psn'), foeBrn: statusEvent('foe', 'brn'), foePar: statusEvent('foe', 'par'), foeSlp: statusEvent('foe', 'slp'),
  sun: weatherEvent('sun', '쾌청', '쾌청'), rain: weatherEvent('rain', '비', '비'), sand: weatherEvent('sand', '모래', '모래바람'), snow: weatherEvent('snow', '싸라기눈', '싸라기눈'),
  allyHp: { who: 'ally', nameKo: '우리 팀 HP −20%', icon: 'HP↓', hp: 0.8, descKo: '우리 포켓몬이 모두 HP가 20% 줄어든 채로 시작해요.' },
  foeHp: { who: 'foe', nameKo: '상대 팀 HP −20%', icon: 'HP↓', hp: 0.8, descKo: '상대 포켓몬이 모두 HP가 20% 줄어든 채로 시작해요.' },
  allyLevel: { who: 'ally', nameKo: '우리 팀 레벨 +3', icon: 'Lv+3', level: 3, descKo: '이번 배틀 동안 우리 포켓몬의 레벨이 3 올라요.' },
  foeLevel: { who: 'foe', nameKo: '상대 팀 레벨 −3', icon: 'Lv−3', level: -3, descKo: '이번 배틀 동안 상대 포켓몬의 레벨이 3 내려가요.' },
  allySpeed: { who: 'ally', nameKo: '우리 팀 스피드 업', icon: '스피드', speed: 1.5, descKo: '이번 배틀 동안 우리 포켓몬의 스피드가 1.5배가 돼요.' },
  loan: { who: 'ally', nameKo: '도구 대여', icon: '도구', loan: true, descKo: '이번 배틀 동안 도구를 빌려 써요.' },
  bp: { who: 'field', nameKo: 'BP +1', icon: 'BP+1', bp: 1, descKo: 'BP 1을 받았어요.' },
  pass: { who: 'field', nameKo: '배틀 패스', icon: '패스', pass: true, descKo: '싸우지 않고 다음으로 넘어가요.' },
});

function rollRoulette(run, rng) {
  const ids = Object.keys(ROULETTE).filter((id) => id !== 'pass' || !run.next?.brain);
  const cells = shuffled(ids, rng).slice(0, 16);
  // The result is fixed here and saved, so a reload cannot change it. The pass comes up half as often.
  let hit = Math.min(15, Math.floor(rng() * 16));
  if (cells[hit] === 'pass' && rng() < 0.5) hit = (hit + 1) % 16;
  const roulette = { cells, hit, stopped: false };
  if (cells[hit] === 'loan') roulette.loans = shuffled(LOANS, rng).slice(0, 3);
  return roulette;
}

/** [정지]: the wheel stops on the square decided in advance. */
export function stopRoulette(rs) {
  const f = box(rs);
  const run = f.run;
  if (run?.phase !== 'roulette' || !run.roulette || run.roulette.stopped) return fail('지금은 돌릴 수 없어요.');
  const id = run.roulette.cells[run.roulette.hit];
  run.roulette.stopped = true;
  run.phase = 'ready';
  f.bp = Math.min(9999, f.bp + (ROULETTE[id].bp || 0));
  return { ok: true, id, event: ROULETTE[id], hit: run.roulette.hit };
}

/** Puts a square's effect on the battle copies. Weather is returned for the battle itself. */
export function applyRoulette(db, id, allies, foes, loans = []) {
  const ev = ROULETTE[id];
  if (!ev) return null;
  const mons = ev.who === 'ally' ? allies : ev.who === 'foe' ? foes : [];
  mons.forEach((mon, i) => {
    if (ev.level) setMonLevel(db, mon, mon.level + ev.level);
    if (ev.hp) mon.hp = Math.max(1, Math.floor(mon.hp * ev.hp));
    if (ev.speed) mon.stats.spe = Math.floor(mon.stats.spe * ev.speed);
    if (ev.loan && loans[i]) mon.heldItem = loans[i];
    if (ev.status && !isStatusImmune(db, mon, ev.status)) {
      mon.status = ev.status;
      if (ev.status === 'slp') mon.sleepTurns = 2;
    }
  });
  return ev.weather || null;
}

/** The board's 배틀 패스: counts as a cleared battle. */
export function passBattle(rs) {
  const f = box(rs);
  const run = f.run;
  const r = run?.roulette;
  if (run?.phase !== 'ready' || !r?.stopped || r.cells[r.hit] !== 'pass' || run.next?.brain) return fail('지금은 넘어갈 수 없어요.');
  advance(f, run);
  return { ok: true };
}

/* ------------------------------------------------------------------ */
/* Castle                                                              */
/* ------------------------------------------------------------------ */

export const CASTLE_BERRIES = Object.freeze(['cheri-berry', 'chesto-berry', 'pecha-berry', 'rawst-berry', 'lum-berry', 'sitrus-berry']);
export const CASTLE_ITEMS = Object.freeze(['leftovers', 'quick-claw', 'expert-belt', 'shell-bell', 'silk-scarf', 'soft-sand', 'black-belt', 'mystic-water', 'charcoal', 'magnet', 'miracle-seed']);
export const CASTLE_STRONG_ITEMS = Object.freeze(['life-orb', 'focus-sash', 'choice-band', 'choice-specs', 'choice-scarf']);
/** What CP buys. `group` + `rank`: opens at that rank of its counter; `mon`: needs a team member. */
export const CASTLE_SERVICES = Object.freeze({
  hp: { group: 'heal', rank: 1, cp: 10, mon: true, nameKo: 'HP 회복', descKo: '한 마리의 HP와 상태를 회복해요.' },
  pp: { group: 'heal', rank: 2, cp: 8, mon: true, nameKo: 'PP 회복', descKo: '한 마리의 모든 PP를 회복해요.' },
  all: { group: 'heal', rank: 3, cp: 30, nameKo: '모두 회복', descKo: '우리 팀의 HP·PP·상태를 모두 회복해요.' },
  berry: { group: 'item', rank: 1, cp: 5, mon: true, items: CASTLE_BERRIES, nameKo: '열매 빌리기', descKo: '이번 연승 동안 쓸 열매를 빌려요.' },
  item: { group: 'item', rank: 2, cp: 12, mon: true, items: CASTLE_ITEMS, nameKo: '도구 빌리기', descKo: '이번 연승 동안 쓸 도구를 빌려요.' },
  strong: { group: 'item', rank: 3, cp: 20, mon: true, items: CASTLE_STRONG_ITEMS, nameKo: '배틀 도구 빌리기', descKo: '구애 시리즈·생명의구슬·기합의띠를 빌려요.' },
  look: { group: 'info', rank: 1, cp: 5, nameKo: '상대 정보 보기', descKo: '상대 포켓몬의 기술·특성·도구를 봐요.' },
  down: { group: 'info', rank: 2, cp: 15, nameKo: '상대 레벨 −5', descKo: '다음 상대의 레벨을 5 낮춰요.' },
  skip: { group: 'info', rank: 3, cp: 50, nameKo: '배틀 패스', descKo: '다음 배틀을 이긴 것으로 치고 넘어가요.' },
});
export const CASTLE_GROUPS = Object.freeze({ heal: '회복', item: '빌리기', info: '상대 조사' });
export const CASTLE_RANK_COST = Object.freeze({ 1: 50, 2: 100 });

/** Why a service cannot be used now ('' = it can). `item`/`monIdx` are checked when given. */
export function castleBlock(db, rs, id, { monIdx = null, item = null } = {}) {
  const f = box(rs);
  const run = f.run;
  const s = CASTLE_SERVICES[id];
  if (!s || run?.facility !== 'castle' || run.phase !== 'ready' || !run.next) return '지금은 쓸 수 없어요';
  if (f.castle.ranks[s.group] < s.rank) return `${CASTLE_GROUPS[s.group]} 랭크 ${withJosa(String(s.rank), '이', '가')} 되면 열려요`;
  if (id === 'look' && run.next.seen) return '이미 확인했어요';
  if (id === 'down' && run.next.down) return '이미 낮췄어요';
  if (id === 'skip' && run.next.brain) return '프런티어 브레인과의 승부는 넘길 수 없어요';
  if (id === 'all' && !run.team.some(worn)) return '모두 건강해요';
  const mon = monIdx == null ? null : run.team[monIdx];
  if (mon && id === 'hp' && mon.hp >= mon.maxHp && !mon.status) return '이미 건강해요';
  if (mon && id === 'pp' && mon.moves.every((m) => m.pp >= m.maxPp)) return 'PP가 가득해요';
  if (mon && item && run.team.some((m) => m !== mon && m.heldItem === item)) return '다른 포켓몬이 이미 지니고 있어요';
  if (mon && item && mon.heldItem === item) return '이미 지니고 있어요';
  if (f.castle.cp < s.cp) return CP_SHORT;
  return '';
}
const worn = (m) => m.hp < m.maxHp || m.status || m.moves.some((mv) => mv.pp < mv.maxPp);

export function castleService(db, rs, id, { monIdx = null, item = null } = {}) {
  const f = box(rs);
  const s = CASTLE_SERVICES[id];
  const reason = castleBlock(db, rs, id, { monIdx, item });
  if (reason) return reason === CP_SHORT ? failCp() : fail(`${reason}.`);
  const run = f.run;
  const mon = s.mon ? run.team[monIdx] : null;
  if (s.mon && !mon) return fail('포켓몬을 골라 주세요.');
  if (s.items && !s.items.includes(item)) return fail('도구를 골라 주세요.');
  f.castle.cp -= s.cp;
  let msg = '';
  if (id === 'hp') {
    Object.assign(mon, { hp: mon.maxHp, status: null, sleepTurns: 0, toxCounter: 0 });
    msg = `${withJosa(mon.nickname, '이', '가')} 건강해졌어요!`;
  } else if (id === 'pp') {
    for (const m of mon.moves) m.pp = m.maxPp;
    msg = `${mon.nickname}의 PP를 회복했어요!`;
  } else if (id === 'all') {
    run.team.forEach(refresh);
    msg = '우리 팀이 모두 건강해졌어요!';
  } else if (s.items) {
    mon.heldItem = item;
    msg = `${mon.nickname}에게 ${withJosa(itemKo(db, item), '을', '를')} 지니게 했어요.`;
  } else if (id === 'look') {
    run.next.seen = true;
    msg = '상대 정보를 확인했어요.';
  } else if (id === 'down') {
    run.next.down = true;
    for (const m of run.next.team) setMonLevel(db, m, m.level - 5);
    msg = '다음 상대의 레벨이 5 내려갔어요.';
  } else if (id === 'skip') {
    advance(f, run);
    msg = '배틀 하나를 넘어갔어요.';
  }
  return { ok: true, msg };
}

export function castleRankUp(rs, group) {
  const f = box(rs);
  const rank = f.castle.ranks[group];
  const cost = CASTLE_RANK_COST[rank];
  if (!rank || !cost) return fail('더 올릴 수 없어요.');
  if (f.run?.facility !== 'castle' || f.run.phase !== 'ready') return fail('지금은 올릴 수 없어요.');
  if (f.castle.cp < cost) return failCp();
  f.castle.cp -= cost;
  f.castle.ranks[group] = rank + 1;
  return { ok: true, msg: `${CASTLE_GROUPS[group]} 랭크가 ${withJosa(String(rank + 1), '이', '가')} 되었어요!` };
}

/** CP for a win: 5 + 3 per Pokémon still standing + its HP left (3 / 2 / 1) + 1 without an ailment. */
export function castleReward(team) {
  let cp = 5;
  for (const m of team) {
    if (!alive(m)) continue;
    const share = m.hp / m.maxHp;
    cp += 3 + (share >= 1 ? 3 : share >= 0.5 ? 2 : 1) + (m.status ? 0 : 1);
  }
  return cp;
}

/* ------------------------------------------------------------------ */
/* Hall                                                                */
/* ------------------------------------------------------------------ */

/**
 * Ranks of one type: `cleared` = best rank ever won; `open` = ranks that can be picked now. Ranks already
 * cleared may be replayed or skipped, but each rank counts once per streak.
 */
export function hallType(rs, type) {
  const { cleared, used } = box(rs).hall;
  const top = cleared[type] || 0;
  const open = [];
  for (let r = 1; r <= Math.min(10, top + 1); r += 1) if (!((used[type] || 0) & (1 << (r - 1)))) open.push(r);
  return { type, cleared: top, open, next: open[open.length - 1] || 0 };
}

export function chooseHall(db, data, rs, type, rank, rng = Math.random) {
  const run = box(rs).run;
  if (run?.facility !== 'hall' || run.phase !== 'type' || !HALL_TYPES.includes(type)) return fail('지금은 고를 수 없어요.');
  if (!hallType(rs, type).open.includes(rank)) return fail('고를 수 없는 랭크예요.');
  run.next = rollOpponent(db, data, run, rng, { type, rank });
  run.phase = 'ready';
  return { ok: true };
}

/* ------------------------------------------------------------------ */
/* Battle                                                              */
/* ------------------------------------------------------------------ */

/**
 * The region-like object a Frontier battle runs on. The engine's `activeBattle` back-reference is swallowed
 * here: main.mjs already keeps the battle in the real region state, and a second copy would only bloat the save.
 */
export function arenaOf(rs) {
  const run = box(rs).run;
  const arena = run?.arena || { party: [], bag: {}, pokedexSeen: [], pokedexCaught: [], money: 0 };
  Object.defineProperty(arena, 'activeBattle', { configurable: true, enumerable: false, get: () => null, set: () => {} });
  return arena;
}

/** Items stay outside, but the bracelet is worn: without it nobody could mega evolve in there. */
const braceletOf = (db, rs) => (megaOn(db) && rs.bag?.['mega-bracelet'] > 0 ? { 'mega-bracelet': 1 } : {});

/** Starts the prepared battle on fresh copies. The caller puts it into `rs.activeBattle`. */
export function beginBattle(db, rs, { devMode = false } = {}) {
  const run = box(rs).run;
  if (!run || !['ready', 'battle'].includes(run.phase) || !run.next || !run.team.some(alive)) return null;
  const def = facilityOf(run.facility);
  const allies = clone(run.team);
  const foes = clone(run.next.team);
  const r = run.facility === 'arcade' ? run.roulette : null;
  if (run.facility === 'arcade' && (!r?.stopped || r.cells[r.hit] === 'pass')) return null;
  const weather = r ? applyRoulette(db, r.cells[r.hit], allies, foes, r.loans) : null;
  run.arena = {
    party: allies, bag: braceletOf(db, rs), pokedexSeen: [], pokedexCaught: [], money: 0, battlesWon: 0, playerName: rs.playerName || '트레이너',
  };
  const battle = createBattle(db, {
    kind: run.next.brain ? 'boss' : 'trainer',
    regionState: arenaOf(rs),
    enemyTrainer: run.next.trainer,
    enemyTeam: foes,
    bg: def.bg,
    enemyGround: def.enemyGround,
    playerGround: def.playerGround,
    stageId: null,
    special: { kind: FRONTIER_KIND, facility: run.facility, noBag: true },
    noGain: true,
    devMode,
  });
  // The board's weather is there first; an ability that calls its own weather still wins.
  if (weather && !battle.weather) {
    battle.weather = weather;
    battle.weatherTurns = 5;
    battle.introEvents.unshift({ type: 'weather', value: weather, text: ROULETTE[r.cells[r.hit]].descKo.replace('시작해요', '시작한다') });
  }
  run.phase = 'battle';
  return battle;
}

/** One more battle cleared: streak, best, print, BP and the next phase. */
function advance(f, run, { won = false } = {}) {
  const { facility } = run;
  const def = facilityOf(facility);
  const brain = won ? run.next?.brain || 0 : 0;
  run.streak += 1;
  run.wins += 1;
  f.streaks[run.key] = run.streak;
  if (!run.partner) f.best[facility] = Math.max(bestOf(f, facility), run.streak);
  const reward = { bp: 0, brainBp: 0, print: '' };
  if (brain) {
    reward.brainBp = def.brainBp ?? BRAIN_BP;
    const print = brain === 2 ? 'gold' : 'silver';
    // Prints belong to the singles record; with a partner the Brain pays BP only.
    if (!run.partner && f.prints[facility] !== 'gold' && f.prints[facility] !== print) {
      f.prints[facility] = print;
      reward.print = print;
    }
  }
  if (facility === 'tower') {
    const t = f.towerStats;
    const kind = run.partner ? 'partner' : 'single';
    t[`${kind}Wins`] += 1;
    t[`${kind}Best`] = Math.max(t[`${kind}Best`], run.streak);
    if (run.partner) t.partnerBy[run.partner] = (t.partnerBy[run.partner] || 0) + 1;
    if (brain) t.brainWins += 1;
    // Also right after a developer jump: nobody has fewer wins than the best streak.
    t.singleWins = Math.max(t.singleWins, f.best.tower);
  }
  const after = won ? run.next?.after : null;
  delete run.arena;
  delete run.lastCp;
  run.roulette = null;
  if (run.wins >= def.round) {
    const sets = Math.max(1, Math.floor(run.streak / def.round));
    reward.bp = def.setBp ? def.setBp[Math.min(sets, def.setBp.length) - 1] : Math.min(7, 2 + sets);
    run.phase = 'round';
    run.next = null;
  } else if (facility === 'factory') {
    run.phase = 'swap';
  } else {
    run.next = null;
    run.phase = 'ready';
  }
  if (reward.bp || brain) run.reward = reward;
  else delete run.reward;
  f.bp = Math.min(9999, f.bp + reward.bp + reward.brainBp);
  if (after && run.phase === 'round') {
    // Everything is already won and written down; one more battle follows that no record counts.
    run.encore = run.reward;
    delete run.reward;
    run.next = { n: run.streak + 1, brain: 0, extra: true, trainer: after.trainer, team: after.team, hint: '' };
    run.phase = 'ready';
  }
}

/** The battle after the Brain is over, won or lost: the set ends with the reward it had already brought. */
function endEncore(run) {
  if (isObj(run.encore)) run.reward = run.encore;
  delete run.encore;
  delete run.arena;
  run.next = null;
  run.phase = 'round';
}

function endStreak(f, run) {
  f.streaks[run.key] = 0;
  if (run.facility === 'castle') f.castle = freshCastle();
  if (run.facility === 'hall') f.hall.used = {};
  run.phase = 'over';
  run.next = null;
  run.roulette = null;
  run.rentals = null;
  delete run.arena;
  delete run.reward;
}

/** Takes the outcome of a Frontier battle (`win`, anything else is a loss). */
export function finishBattle(db, rs, outcome) {
  const f = box(rs);
  const run = f.run;
  if (run?.phase !== 'battle') return false;
  if (run.facility === 'tower') countUsed(f.towerStats, run.team);
  if (run.encore) {
    run.encoreWon = outcome === 'win' ? run.next.trainer.nameKo : '';
    endEncore(run);
    return true;
  }
  if (outcome !== 'win') {
    endStreak(f, run);
    return true;
  }
  let cp = 0;
  if (run.facility === 'castle') {
    // No automatic recovery: HP, ailments, PP and used-up items carry over.
    for (const mon of run.team) {
      const end = run.arena.party.find((m) => m.uid === mon.uid);
      if (!end) continue;
      Object.assign(mon, { hp: Math.min(mon.maxHp, end.hp), status: end.status, sleepTurns: end.sleepTurns, toxCounter: end.toxCounter, heldItem: end.heldItem });
      mon.moves.forEach((m, i) => { if (end.moves[i]?.slug === m.slug) m.pp = end.moves[i].pp; });
    }
    cp = castleReward(run.team);
    // Won together with the last faint: the lead gets up with 1 HP, so the run never gets stuck.
    if (!run.team.some(alive)) Object.assign(run.team[0], { hp: 1, status: null, sleepTurns: 0, toxCounter: 0 });
    f.castle.cp = Math.min(9999, f.castle.cp + cp);
  }
  if (run.facility === 'hall' && run.next?.type) {
    const { type, rank } = run.next;
    f.hall.cleared[type] = Math.max(f.hall.cleared[type] || 0, rank);
    f.hall.used[type] = (f.hall.used[type] || 0) | (1 << (rank - 1));
    // Every rank of every type won in one streak: the board opens again.
    if (HALL_TYPES.every((t) => f.hall.used[t] === 1023)) f.hall.used = {};
  }
  advance(f, run, { won: true });
  if (cp) run.lastCp = cp;
  return true;
}

/** After a finished round: the next one starts with a rested team (the Factory hands out new rentals). */
export function nextRound(rs) {
  const run = box(rs).run;
  if (run?.phase !== 'round') return false;
  run.wins = 0;
  delete run.reward;
  delete run.lastCp;
  delete run.encoreWon;
  run.next = null;
  if (run.facility === 'factory') {
    run.team = [];
    run.rentals = null;
    run.phase = 'rent';
  } else {
    run.team.forEach(refresh);
    run.phase = 'ready';
  }
  return true;
}

/** Leaves between rounds (the streak stays) or after a loss. */
export function leaveRun(rs) {
  const f = box(rs);
  if (!f.run || !['round', 'over'].includes(f.run.phase)) return false;
  f.run = null;
  return true;
}

/** 기권: gives up in the middle of a round, which ends the streak. */
export function forfeitRun(rs) {
  const f = box(rs);
  if (!f.run || ['round', 'over'].includes(f.run.phase)) return false;
  if (f.run.encore) endEncore(f.run);
  else endStreak(f, f.run);
  return true;
}

/** Developer mode: the streak right before the next Frontier Brain. */
export function jumpBeforeBrain(rs) {
  const f = box(rs);
  const run = f.run;
  if (!run || run.encore || !['rent', 'type', 'roulette', 'ready'].includes(run.phase)) return fail('배틀을 고르는 화면에서 쓸 수 있어요.');
  const [first, second] = facilityOf(run.facility).brainAt;
  const at = first && (run.streak + 1 < first || !second) ? first : second;
  run.streak = at - 1;
  run.wins = run.streak % facilityOf(run.facility).round;
  f.streaks[run.key] = run.streak;
  run.next = null;
  run.roulette = null;
  run.rentals = null;
  if (run.facility !== 'factory') run.phase = 'ready';
  else run.phase = run.team.length ? 'ready' : 'rent';
  return { ok: true, at };
}

/* ------------------------------------------------------------------ */
/* BP exchange & move tutor                                            */
/* ------------------------------------------------------------------ */

export const BP_SHOP = Object.freeze([
  ['power-weight', 16], ['power-bracer', 16], ['power-belt', 16], ['power-lens', 16], ['power-band', 16], ['power-anklet', 16],
  ['toxic-orb', 16], ['flame-orb', 16], ['focus-sash', 32], ['leftovers', 40], ['life-orb', 48],
  ['white-herb', 32], ['power-herb', 32], ['bright-powder', 48], ['focus-band', 48], ['scope-lens', 48], ['muscle-band', 48], ['razor-claw', 48], ['razor-fang', 48],
  ['choice-band', 48], ['choice-specs', 48], ['choice-scarf', 48], ['rocky-helmet', 48], ['rare-candy', 48], ['ability-patch', 64],
  ['liechi-berry', 16], ['ganlon-berry', 16], ['salac-berry', 16], ['petaya-berry', 16], ['apicot-berry', 16],
  ['micle-berry', 24], ['custap-berry', 24], ['enigma-berry', 24], ['jaboca-berry', 24], ['rowap-berry', 24],
  ['lansat-berry', 32], ['starf-berry', 32], ['soul-dew', 48],
]);

/** The shelf of a region: its own (`data.bpShop`), or everything above and what only it has (`data.extraShop`). Machines are `tm-<move>`. */
export const bpShop = (data) => data?.bpShop || [...BP_SHOP, ...(data?.extraShop || [])];

export function buyWithBp(db, rs, slug, data = null) {
  const f = box(rs);
  const price = bpShop(data).find(([s]) => s === slug)?.[1];
  const move = slug.startsWith('tm-') ? db.moves[slug.slice(3)] : null;
  if (!price || !(db.items[slug] || move)) return fail('교환할 수 없는 도구예요.');
  if (f.bp < price) return fail('BP가 모자라요.');
  if (!isObj(rs.bag)) rs.bag = {};
  if ((rs.bag[slug] || 0) >= buyLimit(slug)) return fail(`${fullKo(slug)}.`);
  f.bp -= price;
  rs.bag[slug] = (rs.bag[slug] || 0) + 1;
  return { ok: true, price, nameKo: move ? `기술머신 ${move.nameKo}` : itemKo(db, slug) };
}

const parents = new WeakMap();
function parentOf(db, key) {
  if (!parents.has(db)) {
    const map = {};
    for (const sp of Object.values(db.pokedex.species)) for (const e of sp.evolutions || []) map[String(e.toKey)] ??= String(sp.key);
    parents.set(db, map);
  }
  return parents.get(db)[String(key)] || null;
}

/** Can this species learn `slug` at all: its own or its earlier stages' level-up / TM moves, or the tutor table. */
export function canLearn(db, data, key, slug) {
  if (data.tutor?.[slug]?.also.includes(String(key))) return true;
  for (let k = String(key); k; k = parentOf(db, k)) {
    const sp = speciesOf(db, k);
    if (sp?.levelUpMoves?.some(([, m]) => m === slug) || sp?.tmMoves?.includes(slug)) return true;
  }
  return false;
}

/** Moves of a tutor table (`data.tutor`: slug → `{ bp, sphere?, scales?, also }`) this Pokémon does not know yet. */
export function tutorMoves(db, data, mon) {
  if (!mon || mon.isEgg) return [];
  return Object.entries(data.tutor)
    .filter(([slug]) => db.moves[slug] && !mon.moves.some((m) => (m.slug || m) === slug) && canLearn(db, data, mon.key, slug))
    .map(([slug, { also, ...price }]) => ({ slug, ...price, nameKo: db.moves[slug].nameKo }));
}

/** What a tutor takes: `price(offer)`, `have(rs, offer)`, `pay(rs, offer)`. The Survival Area adds two more. */
export const PAY_BP = Object.freeze({
  shortKo: 'BP가 모자라요.',
  price: (offer) => offer.bp,
  have: (rs) => box(rs).bp,
  pay: (rs, offer) => { box(rs).bp -= offer.bp; },
});

export function teachTutor(db, data, rs, partyIdx, slug, slot = null, coin = PAY_BP) {
  const mon = rs.party?.[partyIdx];
  const offer = tutorMoves(db, data, mon).find((m) => m.slug === slug);
  if (!offer) return fail('배울 수 없는 기술이에요.');
  if (coin.have(rs, offer) < coin.price(offer)) return fail(coin.shortKo);
  const res = learnOrReplaceMove(db, mon, slug, slot);
  if (!res.ok) return res;
  coin.pay(rs, offer);
  return { ok: true, mon, ...offer };
}
