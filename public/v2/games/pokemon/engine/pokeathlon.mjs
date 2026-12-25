/**
 * The Pokéathlon Dome: five courses of three events against three other teams, told in words and played by choosing. Pure functions, no
 * DOM and no clock running: nothing depends on being quick. Everything lives in `rs.pokeathlon`; `data` = data/johto_pokeathlon.json.
 *
 * A course is 3 rounds × 3 instructions (who leads, which tactic). Whatever is rolled is in the save before it is shown: the rivals'
 * scores at the desk, the outcome of an instruction when `playTurn` returns. `run.team` keeps what the three can do, so a Pokémon
 * that leaves the box meanwhile changes nothing.
 */
import { statIvs } from './pokemon.mjs';
import { safariDateStamp } from './safari.mjs';

export const POKEATHLON_KIND = 'pokeathlon';
export const COURSE_IDS = Object.freeze(['speed', 'power', 'skill', 'stamina', 'jump']);
export const EVENT_IDS = Object.freeze(['hurdle', 'pennant', 'relay', 'block', 'circle', 'goal', 'snow', 'ring', 'lamp', 'disc']);
export const ACTIONS = Object.freeze(['dash', 'jump', 'tackle']);
export const TURN_COST = 1;
export const AP_MAX = 99999;
export const STEPS = 3;
export const STEP_KO = Object.freeze(['초반', '중반', '막판']);
export const CONDITIONS = Object.freeze([
  { nameKo: '최고', add: 5 }, { nameKo: '좋음', add: 2 }, { nameKo: '보통', add: 0 }, { nameKo: '나쁨', add: -4 },
].map(Object.freeze));
/** Chances of the four conditions: below 200 happiness, from 200 on. */
const CONDITION_ODDS = [[0.1, 0.3, 0.45, 0.15], [0.25, 0.4, 0.3, 0.05]];
export const TACTICS = Object.freeze({
  steady: Object.freeze({ nameKo: '안정', hit: 0.85, miss: 0.85, cost: 10, moves: 40 }),
  normal: Object.freeze({ nameKo: '보통', hit: 1, miss: 0.5, cost: 18, moves: 60 }),
  bold: Object.freeze({ nameKo: '승부', hit: 1.35, miss: 0.3, cost: 28, moves: 90 }),
});
export const TACTIC_IDS = Object.freeze(Object.keys(TACTICS));
const SAME_AGAIN = 8;
const REST_STEP = 6;
const REST_ROUND = 15;
const ROUND_SCALE = 0.6;
/** The three rivals: one ahead of the field, one in it, one behind. */
const SEATS = [6, 0, -6];
const SHARES = [0.4, 0.33, 0.27];
const CUP_PLUS = 8;
/** How often a rival team makes no mistake. */
const RIVAL_CLEAN = 0.5;
const ALL_MEDALS = 31;
const STATS = ['wins', 'lasts', 'points', 'fails', 'selfFails', 'falls', 'firsts', 'eventLasts', 'swaps', 'prizes', 'touches', 'seconds'];

const isObj = (v) => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
const whole = (v, max = 1e9) => clamp(Math.floor(Number(v) || 0), 0, max);
const pickKeys = (src, ids, max) => Object.fromEntries(ids.map((id) => [id, whole(src?.[id], max)]));
const fail = (reason) => ({ ok: false, reason });
const sum = (list) => list.reduce((a, b) => a + b, 0);

/* ------------------------------------------------------------------ */
/* Save                                                                */
/* ------------------------------------------------------------------ */

const five = (v, lo, hi) => (Array.isArray(v) && v.length === 5 ? v.map((n) => clamp(Math.round(Number(n) || 0), lo, hi)) : null);

function cleanRun(raw) {
  if (!isObj(raw) || !COURSE_IDS.includes(raw.course) || !['step', 'round', 'over'].includes(raw.phase)) return null;
  const run = structuredClone(raw);
  const three = (list) => Array.isArray(list) && list.length === 3;
  if (!three(run.team) || run.team.some((m) => !isObj(m) || !m.uid || !m.key || !five(m.stars, 1, 5) || !five(m.gene, 0, 10))) return null;
  if (!three(run.cond) || !three(run.energy) || !three(run.rivals) || run.rivals.some((r) => !isObj(r) || !three(r.scores))) return null;
  if (!Array.isArray(run.log) || !Array.isArray(run.scores) || !ACTIONS.includes(run.effort)) return null;
  if (run.phase === 'over' && !isObj(run.result)) return null;
  run.cup = run.cup === true;
  run.cond = run.cond.map((n) => whole(n, 3));
  run.energy = run.energy.map((n) => whole(n, 100));
  run.round = whole(run.round, 2);
  run.step = whole(run.step, STEPS - 1);
  return run;
}

/** Always a new, detached object; safe with missing or broken values. */
export function normalizePokeathlon(raw) {
  const src = isObj(raw) ? raw : {};
  const numbers = (list) => (Array.isArray(list) ? list : [list]).filter((n) => Number.isFinite(n) && n >= 0).slice(0, 5);
  const strings = (v) => (Array.isArray(v) ? v.filter((x) => typeof x === 'string' && x) : []);
  return {
    ap: whole(src.ap, AP_MAX),
    run: cleanRun(src.run),
    wins: pickKeys(src.wins, COURSE_IDS),
    entries: pickKeys(src.entries, EVENT_IDS),
    records: Object.fromEntries(EVENT_IDS.map((id) => [id, src.records?.[id] == null ? [] : numbers(src.records[id])])),
    top: pickKeys(src.top, EVENT_IDS, 100),
    best: pickKeys(src.best, COURSE_IDS, 9999),
    medals: Object.fromEntries(Object.entries(isObj(src.medals) ? src.medals : {}).map(([key, bits]) => [key, whole(bits, ALL_MEDALS)]).filter(([key, bits]) => /^\d{1,4}$/.test(key) && bits)),
    cards: [...new Set((Array.isArray(src.cards) ? src.cards : []).map((n) => whole(n, 99)).filter(Boolean))],
    shop: { stamp: typeof src.shop?.stamp === 'string' ? src.shop.stamp : '', bought: strings(src.shop?.bought) },
    totals: pickKeys(src.totals, ACTIONS),
    gifts: [...new Set(strings(src.gifts))].filter((id) => ACTIONS.includes(id)),
    stats: { ...pickKeys(src.stats, STATS), first: pickKeys(src.stats?.first, EVENT_IDS) },
    suit: src.suit === true,
  };
}

const clean = new WeakSet();
/** The part of the save this module owns, in its right shape (looked over once after every load). */
export function athlonOf(rs) {
  if (!isObj(rs.pokeathlon) || !clean.has(rs.pokeathlon)) {
    rs.pokeathlon = normalizePokeathlon(rs.pokeathlon);
    clean.add(rs.pokeathlon);
  }
  return rs.pokeathlon;
}

/* ------------------------------------------------------------------ */
/* What a Pokémon can do                                               */
/* ------------------------------------------------------------------ */

export const courseOf = (data, id) => data.courses.find((c) => c.id === id) || null;
export const eventOf = (data, id) => data.events.find((e) => e.id === id) || null;
const speciesOf = (db, key) => db?.pokedex?.species?.[String(key)] || null;
const dexIdOf = (db, key) => String(speciesOf(db, key)?.dexId ?? key);

/** `[[basic, most] × 5]` of a species: speed, power, skill, stamina, jump. Every form has the values of its number. */
export function starRange(db, data, key) {
  const digits = data.stars[dexIdOf(db, key)] || '1111111111';
  return Array.from({ length: 5 }, (_, i) => [Number(digits[i * 2]), Number(digits[i * 2 + 1])]);
}

/** Stars now: the basic ones with the nature and, unless `juice` is false, the drink. */
export function starsOf(db, data, mon, { juice = true } = {}) {
  const nature = data.natures[mon.nature] || [];
  const drink = (juice && five(mon.aprijuice, -5, 5)) || [];
  return starRange(db, data, mon.key).map(([base, most], i) => clamp(base + (nature[i] || 0) + (drink[i] || 0), 1, most));
}

/** Talent 0–10 for each of the five, out of the individual values. */
export function geneOf(mon) {
  const iv = statIvs(mon) || {};
  const at = (s) => clamp(Number(iv[s]) || 0, 0, 31);
  return [at('spe'), at('atk'), at('spa'), at('hp'), Math.floor((at('def') + at('spd')) / 2)].map((n) => Math.floor((10 * n) / 31));
}

/** The weighted value (10–60) of an event, `fit` = types and ability. `who` = `{ key, stars, gene, ability }`. */
export function powerIn(db, event, who) {
  const value = sum(event.weights.map((w, i) => w * (who.stars[i] * 10 + who.gene[i]))) / 100;
  const types = speciesOf(db, who.key)?.types || [];
  const fit = sum(types.map((t) => (event.good.includes(t) ? 4 : event.bad.includes(t) ? -4 : 0))) + (event.abilities.includes(who.ability) ? 4 : 0);
  return { value, fit };
}

const athlete = (db, data, mon) => ({
  uid: mon.uid, key: String(mon.key), nameKo: mon.nickname || speciesOf(db, mon.key)?.nameKo || '포켓몬', shiny: mon.shiny === true, gender: mon.gender,
  ability: mon.ability || '', stars: starsOf(db, data, mon), plain: sum(starsOf(db, data, mon, { juice: false })), gene: geneOf(mon), happy: (mon.happiness ?? 70) >= 200,
});

/** How well a Pokémon suits a course: the mean over its three events. */
export function courseFit(db, data, courseId, mon) {
  const who = athlete(db, data, mon);
  return sum(courseOf(data, courseId).events.map((id) => { const p = powerIn(db, eventOf(data, id), who); return p.value + p.fit; })) / 3;
}

/** Everyone who may take part: the party, then the boxes of this region. Eggs may not, fainted ones may. */
export const entrants = (rs) => [...(rs.party || []), ...(rs.boxes || []).flat()].filter((m) => m && !m.isEgg && m.uid);

/** The three that suit a course best. */
export const suggestTeam = (db, data, rs, courseId) => entrants(rs).map((mon) => [mon.uid, courseFit(db, data, courseId, mon)])
  .sort((a, b) => b[1] - a[1]).slice(0, 3).map(([uid]) => uid);

/* ------------------------------------------------------------------ */
/* A course                                                            */
/* ------------------------------------------------------------------ */

export const rankOf = (a, courseId) => Math.min(4, a.wins[courseId]);

const drawFrom = (list, n, rng) => {
  const pool = [...list];
  return Array.from({ length: n }, () => pool.splice(Math.min(pool.length - 1, Math.floor(rng() * pool.length)), 1)[0]);
};
const roll = (rng, lo, hi) => lo + Math.min(hi - lo, Math.floor(rng() * (hi - lo + 1)));
/** Number of the first chance that comes up. */
function draw(odds, rng) {
  let r = rng();
  const at = odds.findIndex((p) => (r -= p) < 0);
  return at < 0 ? odds.length - 1 : at;
}

/** At the desk: the team, its form of the day and everything the rivals will do. */
export function startCourse(db, data, rs, { course: courseId, team = [], cup = false, now = Date.now() } = {}, { rng = Math.random } = {}) {
  const a = athlonOf(rs);
  const course = courseOf(data, courseId);
  if (!course) return fail('없는 코스예요.');
  if (a.run) return fail('이미 진행 중인 코스가 있어요.');
  if (cup && !museum(data, rs).find((r) => r.id === 'friendship').open) return fail('우정의 방이 열리면 참가할 수 있어요.');
  const all = entrants(rs);
  const mons = [...new Set(team)].map((uid) => all.find((m) => m.uid === uid)).filter(Boolean);
  if (mons.length !== 3) return fail(`포켓몬 3마리를 골라 주세요. (${mons.length}/3)`);
  const rank = rankOf(a, courseId);
  const events = course.events.map((id) => eventOf(data, id));
  const effort = drawFrom([...new Set(events.map((e) => e.action))], 1, rng)[0];
  const chances = events.filter((e) => e.action === effort).length * STEPS;
  const athletes = mons.map((m) => athlete(db, data, m));
  a.run = {
    course: courseId, cup, team: athletes.map(({ happy, ...m }) => m),
    cond: athletes.map((m) => draw(CONDITION_ODDS[m.happy ? 1 : 0], rng)),
    energy: [100, 100, 100],
    rivals: drawFrom(data.teams.filter((t) => t.course === courseId && t.cup === cup), 3, rng).map((t, i) => ({
      id: t.id,
      scores: events.map(() => clamp(48 + 6 * rank + SEATS[i] + (cup ? CUP_PLUS : 0) + roll(rng, -8, 8), 0, 100)),
      stars: 36 + 5 * rank + SEATS[i],
      clean: rng() < RIVAL_CLEAN,
      effort: Math.round(chances * TACTICS.normal.moves * (0.45 + 0.3 * rng())),
    })),
    round: 0, step: 0, log: [], scores: [], effort, phase: 'step', startedAt: now, seenAt: now,
  };
  for (const id of course.events) a.entries[id] += 1;
  return { ok: true, run: a.run };
}

export const eventNow = (data, run) => eventOf(data, courseOf(data, run.course).events[run.round]);
const roundLog = (run, round = run.round) => run.log.slice(round * STEPS, round * STEPS + STEPS);

/** What an instruction would bring: `{ p, chance, hit, miss, expect, cost, tired }`; `why` = it cannot be given. */
export function preview(db, data, run, mon, tactic) {
  const event = eventNow(data, run);
  const t = TACTICS[tactic];
  const { value, fit } = powerIn(db, event, run.team[mon]);
  const cond = CONDITIONS[run.cond[mon]].add;
  const energy = run.energy[mon];
  const tired = energy >= 50 ? 0 : energy >= 25 ? -4 : -10;
  const p = clamp(value + fit + cond + tired, 5, 75);
  const chance = tactic === 'steady' ? 100 : tactic === 'normal' ? 90 : Math.round(clamp(45 + (p - 35) * 1.2 + cond, 25, 90));
  const last = roundLog(run).at(-1);
  return {
    p, chance, hit: p * t.hit, miss: p * t.miss, expect: (p * t.hit * chance + p * t.miss * (100 - chance)) / 100,
    cost: t.cost + (last?.mon === mon ? SAME_AGAIN : 0), tired, why: energy > 0 ? '' : '지쳐서 쉬어야 해요',
  };
}

/** Points of the round so far, before it is over (0–100). */
export const roundScore = (run, round = run.round) => Math.min(100, Math.round(sum(roundLog(run, round).map((l) => l.pts)) * ROUND_SCALE));

/** A round score in the unit of the event: 60 = the basic record, 85 = the trophy record. */
export function recordOf(event, score) {
  const n = Math.max(0, event.base + ((score - 60) * (event.trophy - event.base)) / 25);
  // The small extra keeps a whole number whole (80.0, not 79.9).
  return event.trophy < event.base ? Math.floor(n * 10 + 1e-6) / 10 : Math.floor(n + 1e-6);
}
export const recordKo = (event, n) => (event.trophy < event.base ? `${n.toFixed(1)}${event.unitKo}` : `${n}${event.unitKo}`);
const better = (event, a, b) => (event.trophy < event.base ? a < b : a > b);

/** One instruction. The caller has taken the study point; the whole outcome is in the save when this returns. */
export function playTurn(db, data, rs, { mon, tactic }, { rng = Math.random, now = Date.now() } = {}) {
  const a = athlonOf(rs);
  const { run } = a;
  if (run?.phase !== 'step' || !run.team[mon] || !TACTICS[tactic]) return fail('지금은 지시할 수 없어요.');
  const look = preview(db, data, run, mon, tactic);
  if (look.why) return fail(`${run.team[mon].nameKo}: ${look.why}.`);
  const event = eventNow(data, run);
  const hit = rng() * 100 < look.chance;
  const pts = Math.round((hit ? look.hit : look.miss) * 10) / 10;
  if (run.log.length && run.log.at(-1).mon !== mon) a.stats.swaps += 1;
  run.log.push({ mon, tactic, ok: hit, pts });
  run.energy = run.energy.map((e, i) => (i === mon ? Math.max(0, e - look.cost) : Math.min(100, e + REST_STEP)));
  a.totals[event.action] += TACTICS[tactic].moves;
  a.stats.touches += 1;
  a.stats.seconds += clamp(Math.round((now - run.seenAt) / 1000), 0, 120);
  run.seenAt = now;
  if (!hit) {
    a.stats.fails += 1;
    if (tactic === 'bold') a.stats.selfFails += 1;
    if (['ring', 'lamp'].includes(event.id)) a.stats.falls += 1;
  }
  if (run.step < STEPS - 1) {
    run.step += 1;
    return { ok: true, hit, pts, energy: run.energy[mon], roundOver: false, courseOver: false };
  }
  endRound(a, run, event);
  const courseOver = run.round === 2;
  if (courseOver) endCourse(db, data, a, run);
  return { ok: true, hit, pts, energy: run.energy[mon], roundOver: true, courseOver };
}

function endRound(a, run, event) {
  const score = roundScore(run);
  const { round } = run;
  run.scores.push(score);
  run.energy = run.energy.map((e) => Math.min(100, e + REST_ROUND));
  const record = recordOf(event, score);
  run.record = { value: record, fresh: !a.records[event.id].length || better(event, record, a.records[event.id][0]) };
  a.records[event.id] = [...a.records[event.id], record].sort((x, y) => (better(event, x, y) ? -1 : better(event, y, x) ? 1 : 0)).slice(0, 5);
  a.top[event.id] = Math.max(a.top[event.id], score);
  const others = run.rivals.map((r) => r.scores[round]);
  if (others.every((s) => score >= s)) {
    a.stats.firsts += 1;
    a.stats.first[event.id] += 1;
  } else if (others.every((s) => score < s)) a.stats.eventLasts += 1;
  run.phase = 'round';
}

/** The awards, the place and what is earned. `result.teams[0]` = the player, then the rivals. */
function endCourse(db, data, a, run) {
  const own = run.team.map((_, i) => sum(run.log.filter((l) => l.mon === i).map((l) => l.pts)) * ROUND_SCALE);
  const actions = courseOf(data, run.course).events.map((id) => eventOf(data, id).action);
  const efforts = run.team.map((_, i) => sum(run.log.map((l, n) => (l.mon === i && actions[Math.floor(n / STEPS)] === run.effort ? TACTICS[l.tactic].moves : 0))));
  const teams = [
    { scores: run.scores, stars: sum(run.team.map((m) => m.plain)), clean: run.log.every((l) => l.ok), effort: Math.max(...efforts), king: Math.max(...own) },
    ...run.rivals.map((r) => ({ scores: r.scores, stars: r.stars, clean: r.clean, effort: r.effort, king: sum(r.scores) * SHARES[0] })),
  ];
  const lowest = Math.min(...teams.map((t) => t.stars));
  const most = (key) => Math.max(...teams.map((t) => t[key]));
  const [effort, king] = [most('effort'), most('king')];
  const rows = teams.map((t) => {
    const bonus = {
      challenge: t.stars === lowest ? Math.max(0, 75 - t.stars) : 0,
      clean: t.clean ? 10 : 0,
      effort: effort > 0 && t.effort === effort ? 10 : 0,
      king: king > 0 && t.king === king ? 20 : 0,
    };
    return { scores: [...t.scores], bonus, total: sum(t.scores) + sum(Object.values(bonus)) };
  });
  const [me, ...rest] = rows;
  // The player stands above a rival with the same total.
  const place = 1 + rest.filter((r) => r.total > me.total).length;
  const first = place === 1;
  const prize = first ? (run.cup ? 300 : 100) : 0;
  const ap = me.total + prize;
  const newBest = me.total > a.best[run.course];
  a.ap = Math.min(AP_MAX, a.ap + ap);
  a.best[run.course] = Math.max(a.best[run.course], me.total);
  a.stats.points += me.total;
  a.stats.prizes += (me.bonus.effort ? 1 : 0) + (me.bonus.king ? 1 : 0);
  if (first) {
    a.stats.wins += 1;
    a.wins[run.course] += 1;
    for (const m of run.team) {
      const key = dexIdOf(db, m.key);
      a.medals[key] = (a.medals[key] || 0) | (1 << COURSE_IDS.indexOf(run.course));
    }
  } else if (place === 4) a.stats.lasts += 1;
  run.result = { teams: rows, place, prize, ap, newBest };
}

/** From the board of a round to the next one, or to the closing ceremony. */
export function nextRound(rs) {
  const { run } = athlonOf(rs);
  if (run?.phase !== 'round') return false;
  if (run.result) run.phase = 'over';
  else Object.assign(run, { round: run.round + 1, step: 0, phase: 'step' });
  delete run.record;
  return true;
}

/** Leaves the dome floor: after the ceremony, or giving up (what was earned in this course is lost, records stay). */
export function leaveCourse(rs) {
  const a = athlonOf(rs);
  if (!a.run) return false;
  a.run = null;
  return true;
}

/* ------------------------------------------------------------------ */
/* Museum and gifts                                                    */
/* ------------------------------------------------------------------ */

const beaten = (event, records, goal, strict) => records.some((n) => better(event, n, goal) || (!strict && n === goal));
/** What the Solidarity Room writes for a course total. */
export const courseRecord = (data, total) => Math.round(total * data.rooms.find((r) => r.id === 'solidarity').scale);
export const medalCount = (a) => sum(Object.values(a.medals).map((bits) => COURSE_IDS.filter((_, i) => bits & (1 << i)).length));
export const medalists = (a) => Object.values(a.medals).filter((bits) => bits === ALL_MEDALS).length;
export const friendshipTotal = (a) => sum(Object.values(a.best)) + sum(Object.values(a.top)) + medalCount(a);

/** The four rooms: `{ id, nameKo, open, lockKo, trophies: [{ labelKo, haveKo, done }] }`, ten trophies each. */
export function museum(data, rs) {
  const a = athlonOf(rs);
  const people = medalists(a);
  const total = friendshipTotal(a);
  const open = {
    solidarity: true,
    trust: COURSE_IDS.every((id) => a.wins[id] > 0),
    potential: people > 0,
    friendship: data.events.every((e) => beaten(e, a.records[e.id], e.base, true)),
  };
  const lists = {
    solidarity: (r) => data.courses.flatMap((c) => r.goals.map((goal) => {
      const have = courseRecord(data, a.best[c.id]);
      return { labelKo: `${c.nameKo} ${goal}포인트`, haveKo: `${have}포인트`, done: have >= goal };
    })),
    trust: (r) => r.goals.map((goal) => ({ labelKo: `메달리스트 ${goal}종`, haveKo: `${people}종`, done: people >= goal })),
    potential: () => data.events.map((e) => ({ labelKo: `${e.nameKo} ${recordKo(e, e.trophy)}`, haveKo: a.records[e.id].length ? recordKo(e, a.records[e.id][0]) : '기록 없음', done: beaten(e, a.records[e.id], e.trophy, false) })),
    friendship: (r) => r.goals.map((goal) => ({ labelKo: `총점 ${goal}포인트`, haveKo: `${total}포인트`, done: total >= goal })),
  };
  let way = true;
  return data.rooms.map((room) => {
    way = way && open[room.id];
    return { ...room, open: way, trophies: lists[room.id](room) };
  });
}

const giveItem = (rs, slug, n = 1) => {
  rs.bag = isObj(rs.bag) ? rs.bag : {};
  rs.bag[slug] = Math.min(999, (rs.bag[slug] || 0) + n);
};
/** The three people of the dome who count dashes, jumps and tackles: what they hand over now. */
export function claimGifts(data, rs) {
  const a = athlonOf(rs);
  const due = data.gifts.filter((g) => a.totals[g.id] >= g.over && !a.gifts.includes(g.id) && (rs.bag?.[g.slug] || 0) < 999);
  for (const g of due) {
    giveItem(rs, g.slug);
    a.gifts.push(g.id);
  }
  return due;
}

/* ------------------------------------------------------------------ */
/* Shops                                                               */
/* ------------------------------------------------------------------ */

const APRICORN = /^(red|yellow|blue|green|pink|white|black)-apricorn$/;
export const APRICORN_MAX = 99;
export const heldCount = (rs, slug) => { const [, color] = APRICORN.exec(slug) || []; return Number(color ? rs.apricorn?.box?.[color] : rs.bag?.[slug]) || 0; };

/** Turns the page of the day. A clock set back does not bring a new day: the stamp moves, what was bought stays bought. */
export function syncShop(rs, now = Date.now()) {
  const { shop } = athlonOf(rs);
  const today = safariDateStamp(now);
  if (shop.stamp === today) return false;
  if (today > shop.stamp) shop.bought = [];
  shop.stamp = today;
  return true;
}
/** All that is on show, every day the same: `{ slug, ap, daily, left, lockKo }`. */
export function shopRows(data, rs) {
  const a = athlonOf(rs);
  return data.shop.map((r) => ({
    ...r, left: Math.max(0, r.daily - a.shop.bought.filter((s) => s === r.slug).length), lockKo: r.national && !rs.nationalDex ? '전국도감을 받은 뒤에 진열돼요' : '',
  }));
}

export function buyWithAp(data, rs, slug, { now = Date.now() } = {}) {
  syncShop(rs, now);
  const a = athlonOf(rs);
  const row = shopRows(data, rs).find((r) => r.slug === slug) || data.vending.find((r) => r.slug === slug);
  if (!row) return fail('교환할 수 없는 도구예요.');
  if (row.lockKo) return fail(`${row.lockKo}.`);
  if (row.left === 0) return fail('오늘은 다 팔렸어요. 내일 또 진열돼요.');
  if (a.ap < row.ap) return fail('포인트가 모자라요.');
  const [, color] = APRICORN.exec(slug) || [];
  if (heldCount(rs, slug) >= (color ? APRICORN_MAX : 999)) return fail('더 이상 담을 수 없어요.');
  a.ap -= row.ap;
  if (row.daily) a.shop.bought.push(slug);
  if (color) rs.apricorn = { ...(isObj(rs.apricorn) ? rs.apricorn : {}), box: { ...rs.apricorn?.box, [color]: heldCount(rs, slug) + 1 } };
  else giveItem(rs, slug);
  return { ok: true, ap: row.ap };
}

/** Data cards come out six at a time (by number); the next ones as soon as these are all sold. */
export function cardStock(data, rs) {
  const { cards } = athlonOf(rs);
  const packs = Object.values(Object.groupBy ? Object.groupBy(data.cards, (c) => Math.floor((c.no - 1) / 6)) : data.cards.reduce((o, c) => { (o[Math.floor((c.no - 1) / 6)] ||= []).push(c); return o; }, {}));
  return (packs.find((pack) => pack.some((c) => !cards.includes(c.no))) || []).filter((c) => !cards.includes(c.no));
}
export function buyCard(data, rs, no) {
  const a = athlonOf(rs);
  const card = cardStock(data, rs).find((c) => c.no === no);
  if (!card) return fail('지금은 살 수 없는 카드예요.');
  if (a.ap < card.ap) return fail('포인트가 모자라요.');
  a.ap -= card.ap;
  a.cards = [...a.cards, no].sort((x, y) => x - y);
  return { ok: true, card };
}
/** What a card shows. */
export function cardValue(rs, card) {
  const { stats, totals } = athlonOf(rs);
  const [kind, id] = card.stat.split(':');
  if (kind === 'first') return `${stats.first[id]}회`;
  if (kind === 'minutes') return `${Math.floor(stats.seconds / 3600)}시간 ${Math.floor(stats.seconds / 60) % 60}분`;
  if (kind === 'points') return `${stats.points.toLocaleString('ko-KR')}포인트`;
  return `${(totals[kind] ?? stats[kind]).toLocaleString('ko-KR')}회`;
}

/** A ready-made drink for one Pokémon. It takes the place of the last one. */
export function buyJuice(data, rs, id, mon) {
  const juice = data.juices.find((j) => j.id === id);
  if (!juice) return fail('없는 드링크예요.');
  if (!mon || mon.isEgg || !(rs.party || []).includes(mon)) return fail('드링크를 마실 포켓몬을 골라 주세요.');
  if (!(rs.money >= juice.price)) return fail('돈이 모자라요.');
  rs.money -= juice.price;
  mon.aprijuice = [...juice.stars];
  return { ok: true, juice };
}
