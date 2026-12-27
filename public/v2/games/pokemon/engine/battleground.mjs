/**
 * Survival Area: the Battleground café (13 top trainers, four a day) and the advanced move tutor's payments; the dojo where the
 * Gym Leaders of a region fight once more (`rs.rematch`, `db.rematches.gym`).
 * Pure functions, no DOM; state lives in `rs.battleground`. `data` = data/battleground.json (teams, tutor table).
 */
import { seeMon } from './looks.mjs';
import { healParty, learnOrReplaceMove } from './pokemon.mjs';
import { PAY_BP, buildSetMon } from './frontier.mjs';
import { safariDateStamp } from './safari.mjs';
import { recordDailyWin } from './trainers.mjs';
import { SPHERE_NAMES, paySpheres, sphereTotal } from './underground.mjs';

export const BATTLEGROUND_KIND = 'battleground';
export const GUESTS_A_DAY = 4;
export const PLACE = Object.freeze({
  bg: 'bg/indoors_1_day.png', enemyGround: 'grounds/indoors_enemy_all.png', playerGround: 'grounds/indoors_player_all.png',
});

const guest = (id, nameKo, titleKo, themeKo, prizeMult, hello, intro, win, lose) => Object.freeze({
  id, nameKo, titleKo, themeKo, prizeMult, sprite: `trainers/${['cheryl', 'mira', 'riley', 'marley', 'buck'].includes(id) ? 'trainer' : 'leader'}_${id}.png`,
  hello, intro, win, lose,
});
/** The prize is `prizeMult` × 4 × the ace's Lv.65: 10,140 to 13,000. `win` / `lose` = what they say after the player's win / loss. */
export const TRAINERS = Object.freeze([
  guest('roark', '강석', '무쇠체육관 관장', '바위', 42, '탄광 일을 마치고 들렀어. 한판 어때?', '더 단단해진 바위의 힘을 보여 줄게!', '이 정도 바위도 부수다니, 정말 대단해!', '바위는 쉽게 깨지지 않아. 또 도전해 줘!'),
  guest('gardenia', '유채', '영원체육관 관장', '풀', 42, '여기 차는 향이 참 좋아. 승부하고 마실까?', '숲에서 자란 아이들, 얕보면 큰일 나!', '아이참, 활짝 피어나기도 전에 져 버렸네!', '후후, 풀은 밟혀도 다시 일어나는 법이야!'),
  guest('maylene', '자두', '장막체육관 관장', '격투', 43, '수련하고 왔더니 배가 고파요… 그래도 승부!', '맨발로 다진 실력, 전부 보여 드릴게요!', '졌습니다! 한 수 배웠어요!', '이겼다! 더 강해져서 또 만나요!'),
  guest('wake', '맥실러', '들판체육관 관장', '물', 44, '어서 와라! 이 카페 링도 나쁘지 않지!', '파도 같은 기세에 휩쓸려 보아라!', '크하하! 시원하게 졌구나! 좋은 승부였다!', '크하하! 파도는 몇 번이고 다시 온다!'),
  guest('fantina', '멜리사', '연고체육관 관장', '고스트', 45, '봉주르! 우아한 승부를 함께해 주시겠어요?', '고스트의 춤으로 당신을 홀려 볼게요!', '트레 비앙! 당신이 오늘의 주인공이에요.', '조금만 더 화려하게! 다음 무대를 기다릴게요.'),
  guest('byron', '동관', '운하체육관 관장', '강철', 46, '오, 젊은 친구! 몸 좀 풀어 볼 텐가?', '내 자랑스러운 강철의 벽을 넘어 봐라!', '으하하! 강철을 뚫다니, 훌륭하다!', '강철은 두드릴수록 강해진다. 다시 와라!'),
  guest('candice', '무청', '선단체육관 관장', '얼음', 46, '여긴 따뜻해서 좋다! 그래도 기합은 충분해!', '포켓몬도 멋도 전부 기합이야! 간다!', '우와, 내 기합보다 네 기합이 뜨거웠어!', '봤지? 이게 바로 얼음의 기합이야!'),
  guest('volkner', '전진', '물가체육관 관장', '전기', 50, '…마침 짜릿한 승부가 그리웠던 참이야.', '날 다시 불타오르게 해 줘. 시작한다!', '그래, 이 떨림이야. 이래서 승부를 못 끊지.', '아직 짜릿함이 부족해. 더 강해져서 와.'),
  guest('cheryl', '모미', '포켓몬 트레이너', '고내구', 39, '어머, 반가워요. 숲에서 있었던 일이 생각나네요.', '느긋해 보여도 쉽게 쓰러지지 않는답니다.', '참 믿음직한 분이 되셨네요. 제가 졌어요.', '서두르지 말고, 쉬었다가 또 와 주세요.'),
  guest('mira', '미루', '포켓몬 트레이너', '특수', 40, '미루, 이제 길 안 잃어버려! 강해졌거든!', '미루의 포켓몬들, 엄청 세졌다고!', '와아, 졌다! 그래도 정말 재미있었어!', '미루가 이겼다! 봤어? 봤지?'),
  guest('riley', '현이', '포켓몬 트레이너', '물리', 48, '자네의 파동이 느껴져서 기다리고 있었네.', '루카리오와 함께, 온 힘으로 상대하겠네!', '훌륭한 파동이군. 자네와 싸우길 잘했네.', '흔들리는 파동도 언젠가 곧아질 걸세.'),
  guest('marley', '미정', '포켓몬 트레이너', '스피드', 41, '……안녕. ……승부, 할래?', '……빠르니까, 놓치지 마.', '……졌어. ……그래도, 즐거웠어.', '……이겼네. ……또 하자.'),
  guest('buck', '맥', '포켓몬 트레이너', '방어', 44, '이야, 너구나! 요즘도 뜨겁게 싸우고 있냐?', '단단한 게 최고라는 걸 알려 주지!', '크으, 이 방어를 뚫어? 완전 뜨거운데!', '하하! 단단하지? 언제든 다시 덤벼!'),
]);
export const TRAINER_IDS = Object.freeze(TRAINERS.map((t) => t.id));
export const trainerOf = (id) => TRAINERS.find((t) => t.id === id) || null;

const isObj = (v) => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
const ids = (v) => [...new Set(Array.isArray(v) ? v : [])].filter((id) => TRAINER_IDS.includes(id));

/** Always a new, detached object; safe with missing or broken values. */
export function normalizeBattleground(raw) {
  const src = isObj(raw) ? raw : {};
  const lineup = ids(src.lineupIds);
  const ok = typeof src.dailySeed === 'string' && lineup.length === GUESTS_A_DAY;
  const defeatedIds = ids(src.defeatedIds);
  return {
    dailySeed: ok ? src.dailySeed : '',
    lineupIds: ok ? lineup : [],
    clearedTodayIds: ok ? ids(src.clearedTodayIds).filter((id) => lineup.includes(id)) : [],
    defeatedIds,
    wins: Math.max(defeatedIds.length, Math.min(1e9, Math.floor(Number(src.wins) || 0))),
  };
}

function cafe(rs) {
  if (!isObj(rs.battleground) || !Array.isArray(rs.battleground.lineupIds)) rs.battleground = normalizeBattleground(rs.battleground);
  return rs.battleground;
}

export function lockReason(rs, devMode = false) {
  return devMode || rs?.championCleared ? '' : '챔피언을 이기면 열려요';
}

/** Four different trainers; the same `seed` text always seats the same ones. */
export function dailyLineup(seed) {
  let h = 2166136261;
  for (const ch of `battleground|${seed}`) h = Math.imul(h ^ ch.codePointAt(0), 16777619) >>> 0;
  const next = () => {
    h = (h + 0x6d2b79f5) >>> 0;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const pool = [...TRAINER_IDS];
  return Array.from({ length: GUESTS_A_DAY }, () => pool.splice(Math.floor(next() * pool.length), 1)[0]);
}

/** Seats today's guests when the date changed. True when something changed. */
export function syncDay(rs, now = Date.now()) {
  const c = cafe(rs);
  const today = safariDateStamp(now);
  if (c.dailySeed === today && c.lineupIds.length === GUESTS_A_DAY) return false;
  Object.assign(c, { dailySeed: today, lineupIds: dailyLineup(today), clearedTodayIds: [] });
  return true;
}

/** Developer mode: other guests for today, all of them open again. */
export function rerollGuests(rs, { now = Date.now(), rng = Math.random } = {}) {
  syncDay(rs, now);
  const c = cafe(rs);
  const before = [...c.lineupIds].sort().join();
  for (let i = 0; i < 20 && [...c.lineupIds].sort().join() === before; i += 1) c.lineupIds = dailyLineup(`${c.dailySeed}|${rng()}`);
  c.clearedTodayIds = [];
}

export const allDefeated = (rs) => cafe(rs).defeatedIds.length === TRAINER_IDS.length;
export const prizeOf = (data, id) => trainerOf(id).prizeMult * 4 * Math.max(...data.teams[id].map((s) => s.level));
export const canFight = (rs) => (rs.party || []).some((m) => m && !m.isEgg && m.hp > 0);

/** Why this guest cannot be challenged now ('' = they can). */
export function challengeBlock(rs, id, { devMode = false } = {}) {
  const c = cafe(rs);
  const lock = lockReason(rs, devMode);
  if (lock) return lock;
  if (!c.lineupIds.includes(id)) return '오늘은 오지 않은 손님이에요';
  if (c.clearedTodayIds.includes(id)) return '오늘은 이미 이겼어요';
  if (!canFight(rs)) return '싸울 수 있는 포켓몬이 없어요. 포켓몬센터에서 쉬고 오세요';
  return '';
}

/** Options for `createBattle`: the real party against the guest's five, with normal EXP and prize money. */
export function battleOptions(db, data, rs, id, rng = Math.random) {
  const { nameKo, titleKo, sprite, prizeMult, intro } = trainerOf(id);
  const enemyTeam = data.teams[id].map((s) => buildSetMon(db, s, s.level, 25, rng, 0.6));
  for (const mon of enemyTeam) seeMon(db, rs, mon);
  return {
    kind: 'boss', ...PLACE, stageId: null, enemyTeam,
    enemyTrainer: { id: `battleground_${id}`, nameKo, titleKo, sprite, prizeMult, intro, role: 'leader', isBoss: true, party: [] },
    special: { kind: BATTLEGROUND_KIND, trainerId: id, day: cafe(rs).dailySeed, softLoss: true },
  };
}

/** Takes the outcome of a café battle. `{ first, trophy }`: a new stamp / the 13th one. A fainted team rests here first. */
export function finishBattle(rs, battle, outcome, now = Date.now()) {
  const id = battle?.special?.trainerId;
  if (!canFight(rs)) healParty(rs);
  if (outcome !== 'win' || !trainerOf(id)) return { first: false, trophy: false };
  syncDay(rs, now);
  const c = cafe(rs);
  // A battle that ran past midnight still gives its stamp, but does not use up today's guest.
  if (battle.special.day === c.dailySeed && c.lineupIds.includes(id) && !c.clearedTodayIds.includes(id)) c.clearedTodayIds.push(id);
  c.wins += 1;
  const first = !c.defeatedIds.includes(id);
  if (first) c.defeatedIds.push(id);
  return { first, trophy: first && allDefeated(rs) };
}

/* ------------------------------------------------------------------ */
/* Advanced move tutor                                                 */
/* ------------------------------------------------------------------ */

/** Colour shards: `offer.shards` = `{ red?, blue?, yellow?, green? }`. */
export const SHARD_COLORS = Object.freeze(['red', 'blue', 'yellow', 'green']);
export const SHARD_NAMES = Object.freeze({ red: '빨강', blue: '파랑', yellow: '노랑', green: '초록' });
const shardRows = (offer) => SHARD_COLORS.map((c) => [c, offer.shards?.[c] || 0]).filter(([, n]) => n);
export const shardCount = (rs, color) => Number(rs.bag?.[`${color}-shard`] || 0);
export const PAY_SHARD = Object.freeze({
  nameKo: '조각', shortKo: '조각이 모자라요.', labelKo: (o) => shardRows(o).map(([c, n]) => `${SHARD_NAMES[c]} ${n}`).join(' · '),
  price: (o) => shardRows(o).reduce((sum, [, n]) => sum + n, 0),
  // Counted as "price minus what is missing", so colours never stand in for each other.
  have: (rs, o) => shardRows(o).reduce((sum, [c, n]) => sum + Math.min(n, shardCount(rs, c)), 0),
  pay: (rs, o) => {
    for (const [c, n] of shardRows(o)) {
      const left = shardCount(rs, c) - n;
      if (left > 0) rs.bag[`${c}-shard`] = left;
      else delete rs.bag[`${c}-shard`];
    }
  },
});

/** Platinum's shard tutors: `[stage, town name]`; their moves and prices are in `data.shardTutors`. */
export const SHARD_HOUSES = Object.freeze({
  shard_tutor_212: { place: 'route_212', stageId: 'rt_route_212', placeKo: '212번도로 남쪽' },
  shard_tutor_snowpoint: { place: 'snowpoint_city', townId: 'snowpoint', placeKo: '선단시티' },
});
const SPHERE_SHARD = { red: 'red', blue: 'blue', green: 'green', diamond: 'yellow', pearl: 'yellow' };

/**
 * The tutor table of a shard house in the form `tutorMoves` reads. The Survival Area's own moves can be paid
 * with eight shards of one colour as well; where Platinum has a price, that one counts.
 */
export function shardTable(db, data, place) {
  const tutor = {};
  const species = Object.values(db.pokedex.species);
  if (place === 'survival_area') {
    for (const [slug, t] of Object.entries(data.tutor)) tutor[slug] = { shards: { [SPHERE_SHARD[t.sphere[0]]]: 8 }, also: t.also };
  }
  for (const [slug, shards] of Object.entries(data.shardTutors[place])) {
    const taught = species.filter((sp) => sp.ptTutor?.includes(slug)).map((sp) => String(sp.key));
    tutor[slug] = { shards, also: [...taught, ...(tutor[slug]?.also || [])] };
  }
  return { tutor };
}

/** Grandma Wilma on Route 210: Draco Meteor for a Dragon type that trusts its trainer completely. */
export const WILMA_MOVE = 'draco-meteor';
export function checkWilma(db, mon) {
  if (!mon || mon.isEgg) return { ok: false, label: '알이에요' };
  if (!db.pokedex.species[mon.key]?.types.includes('dragon')) return { ok: false, label: '드래곤만 배워요' };
  if (mon.moves.some((m) => m.slug === WILMA_MOVE)) return { ok: false, label: '이미 배웠어요' };
  return (mon.happiness ?? 70) >= 255 ? { ok: true, label: db.moves[WILMA_MOVE].nameKo } : { ok: false, label: '아직 덜 친해요' };
}

export function teachWilma(db, mon, slot = null) {
  const check = checkWilma(db, mon);
  if (!check.ok) return { ok: false, reason: check.label };
  return learnOrReplaceMove(db, mon, WILMA_MOVE, slot);
}

/** Four ways to pay (see `PAY_BP` in frontier.mjs); `labelKo(offer)` = the price on the button. */
export const COINS = Object.freeze({
  // Looked up when used: this module and frontier.mjs load in a circle through state.mjs.
  bp: {
    nameKo: 'BP', shortKo: 'BP가 모자라요.', labelKo: (o) => `${o.bp} BP`,
    price: (o) => o.bp, have: (rs, o) => PAY_BP.have(rs, o), pay: (rs, o) => PAY_BP.pay(rs, o),
  },
  sphere: {
    nameKo: '구슬', shortKo: '구슬 크기가 모자라요.', labelKo: (o) => `${SPHERE_NAMES[o.sphere[0]]} ${o.sphere[1]}`,
    price: (o) => o.sphere[1], have: (rs, o) => sphereTotal(rs, o.sphere[0]), pay: (rs, o) => paySpheres(rs, ...o.sphere),
  },
  scale: {
    nameKo: '하트비늘', shortKo: '하트비늘이 모자라요.', labelKo: (o) => `하트비늘 ${o.scales}개`,
    price: (o) => o.scales, have: (rs) => Number(rs.bag?.['heart-scale'] || 0),
    pay: (rs, o) => {
      rs.bag['heart-scale'] -= o.scales;
      if (rs.bag['heart-scale'] <= 0) delete rs.bag['heart-scale'];
    },
  },
  shard: PAY_SHARD,
});

/* ------------------------------------------------------------------ */
/* Dojo: the Gym Leaders of the region once more                       */
/* ------------------------------------------------------------------ */

/** How one leader stands: `phone` = their number is known, `today` = beaten today, `wins` = how often so far. */
function leaderState(rs, badge, now) {
  const stamp = String(rs.rematch?.stamps?.[badge.leaderId] || '');
  return {
    phone: Array.isArray(rs.rematch?.phones) && rs.rematch.phones.includes(badge.id),
    // A date after today (the clock was set back) counts as today.
    today: stamp >= safariDateStamp(now),
    wins: Math.max(0, Math.floor(Number(rs.rematch?.wins?.[badge.leaderId]) || 0)),
  };
}

/** The leaders with a second team (`db.rematches.gym`), in the order of their badges: `{ id, type, trainer, levels, prize, phone, today, wins }`. */
export function dojoLeaders(db, rs, now = Date.now()) {
  return db.rules.badges.flatMap((badge) => {
    const team = db.rematches?.gym?.[badge.leaderId];
    const boss = db.story.stages.find((s) => s.boss?.id === badge.leaderId)?.boss;
    if (!team || !boss) return [];
    const levels = team.party.map((m) => m.level);
    return [{
      id: badge.leaderId, type: badge.type, levels, prize: boss.prizeMult * 4 * Math.max(...levels),
      trainer: { ...boss, ...team, intro: boss.rematchLineKo || boss.intro }, ...leaderState(rs, badge, now),
    }];
  });
}
const leaderOf = (db, rs, id, now) => dojoLeaders(db, rs, now).find((l) => l.id === id) || null;

/** Stamps from a day still to come move to today, so the next day opens as usual. True when something changed. */
export function syncDojo(rs, now = Date.now()) {
  const today = safariDateStamp(now);
  const late = Object.entries(rs.rematch?.stamps || {}).filter(([, day]) => String(day) > today);
  if (!late.length) return false;
  rs.rematch = { ...rs.rematch, stamps: { ...rs.rematch.stamps, ...Object.fromEntries(late.map(([id]) => [id, today])) } };
  return true;
}

/** Why this leader cannot be challenged now ('' = they can). */
export function dojoBlock(db, rs, id, { devMode = false, now = Date.now() } = {}) {
  const leader = leaderOf(db, rs, id, now);
  if (!leader) return '도장에 오지 않은 관장이에요';
  const lock = lockReason(rs, devMode);
  if (lock) return lock;
  if (!leader.phone && !devMode) return '체육관에서 이기면 전화번호를 받아요';
  if (leader.today && !devMode) return '오늘은 이미 이겼어요';
  if (!canFight(rs)) return '싸울 수 있는 포켓몬이 없어요. 포켓몬센터에서 쉬고 오세요';
  return '';
}

/** The real party against the leader's second team. Like in the café, a loss costs nothing. */
export function dojoOptions(db, rs, id, now = Date.now()) {
  const { trainer } = leaderOf(db, rs, id);
  return {
    kind: 'boss', ...PLACE, stageId: null, rematch: true,
    enemyTrainer: { ...trainer, role: 'leader', isBoss: true },
    special: { kind: BATTLEGROUND_KIND, dojo: true, trainerId: id, softLoss: true, at: now },
  };
}

/** Takes the outcome of a dojo battle. `{ first, all }`: beaten here for the first time / all of them beaten now. */
export function finishDojo(db, rs, battle, outcome, now = Date.now()) {
  const id = battle?.special?.trainerId;
  if (!canFight(rs)) healParty(rs);
  const leader = leaderOf(db, rs, id, now);
  if (outcome !== 'win' || !leader) return { first: false, all: false };
  recordDailyWin(rs, id, Math.min(now, battle.special.at || now)); // begun before midnight = the win of that day
  const first = leader.wins === 0;
  return { first, all: first && dojoLeaders(db, rs, now).every((l) => l.wins > 0) };
}
