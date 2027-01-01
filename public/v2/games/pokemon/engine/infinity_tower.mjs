/**
 * The two towers of trainers, one on each side of the story: ten areas of rooms, a boss behind the door of each. Pure, no DOM.
 * Data: `db.facilities.tower` = `{ openAfter, areas: [[n, lowest level, highest, floors, grid]], npcs: [people by kind of room], people, sets, kinds,
 * rewards, sides: { <side>: { stage, city, bosses, rooms, shares, helpers, … } } }`.
 *
 * A run keeps a seed and what happened (`rs.<region>.tower.run`). Rooms, people and their Pokémon are worked out from the seed each time, so a page
 * loaded again finds the very same tower. Battles are fought with the real party: EXP and wounds stay, the prize money only if the boss falls.
 */
import { createBattle } from './battle.mjs';
import { buildSetMon, drawSets, setOfRow } from './frontier.mjs';
import { withJosa } from './josa.mjs';
import { bumpMedal } from './medals.mjs';
import { healParty } from './pokemon.mjs';
import { regionOf } from './region.mjs';
import { facilitiesOf, giveItem } from './town_services.mjs';

export const TOWER_KIND = 'infinityTower';
export const SIDES = Object.freeze(['black', 'white']);
/** The boss who waits at the very end, in the place of the last area's boss, until this side is done. */
const LAST = 10;
const TEAM = 3;
const PRIZE = Object.freeze({ trainer: 4, boss: 10 });
/** North, east, south, west: the bit of the doorway, and the way in rows and columns. */
const WAYS = Object.freeze([[1, -1, 0, '위쪽'], [2, 0, 1, '오른쪽'], [4, 1, 0, '아래쪽'], [8, 0, -1, '왼쪽']]);
export const wayKo = (way) => WAYS[way][3];
const PHASES = ['room', 'battle', 'done', 'won', 'lost'];

const isObj = (v) => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
const int = (v) => Math.max(0, Math.floor(Number(v)) || 0);
const fail = (reason) => ({ ok: false, reason });
const pickOf = (list, rng) => list[Math.min(list.length - 1, Math.floor(rng() * list.length))];
function shuffled(list, rng) {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.min(i, Math.floor(rng() * (i + 1)));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}
/** The same numbers for the same words, always. */
function diceOf(text) {
  let h = 2166136261;
  for (const ch of text) h = Math.imul(h ^ ch.codePointAt(0), 16777619);
  return () => {
    h = (h + 0x6d2b79f5) | 0;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const towerData = (db) => facilitiesOf(db)?.tower || null;

/* ---------------- save ---------------- */

const validRun = (run) => isObj(run) && SIDES.includes(run.side) && run.area >= 1 && run.area <= LAST && Number.isFinite(run.seed) && PHASES.includes(run.phase)
  && Number.isInteger(run.floor) && Number.isInteger(run.at) && ['seen', 'beaten', 'helped'].every((key) => Array.isArray(run[key]));

/** The corner of the save: `{ black, white, run }`, the highest area done on each side. A broken run is gone, never the records. */
export function towerOf(db, rs) {
  const { id } = regionOf(db);
  if (!isObj(rs[id])) rs[id] = {};
  if (!isObj(rs[id].tower)) rs[id].tower = {};
  const tower = rs[id].tower;
  for (const side of SIDES) tower[side] = Math.min(LAST, int(tower[side]));
  if (!validRun(tower.run)) tower.run = null;
  return tower;
}

/** Why this side cannot be entered now ('' = open). */
export function towerLock(db, rs, side, devMode = rs.devMode === true) {
  const data = towerData(db);
  const place = data?.sides[side];
  if (!place) return '아직 갈 수 없는 곳이에요';
  if (devMode) return '';
  if (!rs.completedStages?.includes(data.openAfter)) return '이야기가 더 나아가면 열려요';
  return rs[regionOf(db).id]?.keys?.[place.city] === true ? '' : '이 도시로 가는 열쇠가 필요해요';
}

/** The side whose tower the player stands at, or null. */
export const sideHere = (db, rs) => (rs?.currentFlyId ? null : SIDES.find((side) => towerData(db)?.sides[side].stage === rs?.stageId) || null);

/** The ten areas as the counter lists them. */
export function areaRows(db, rs, side, devMode = rs.devMode === true) {
  const data = towerData(db);
  const best = towerOf(db, rs)[side];
  return data.areas.map(([area, low, high, floors, size]) => ({
    area, low, high, floors, size, boss: bossOf(db, rs, side, area), cleared: area <= best, open: devMode || area <= best + 1,
  }));
}

/** Whoever waits behind the door of an area. */
export function bossOf(db, rs, side, area) {
  const place = towerData(db).sides[side];
  const family = area === LAST && towerOf(db, rs)[side] < LAST && !rs.completedStages?.includes(place.benga);
  return place.bosses[family ? LAST : area - 1];
}

/* ---------------- the rooms ---------------- */

const neighbour = (at, way, size) => {
  const [row, col] = [Math.floor(at / size) + WAYS[way][1], (at % size) + WAYS[way][2]];
  return row < 0 || col < 0 || row >= size || col >= size ? -1 : row * size + col;
};

/** Doorways of one floor: a maze dug from the first room, then one more doorway for each room. The room with the door is entered from below only. */
function digFloor(size, goal, rng) {
  const links = Array(size * size).fill(0);
  const join = (a, way) => {
    const b = neighbour(a, way, size);
    links[a] |= WAYS[way][0];
    links[b] |= WAYS[(way + 2) % 4][0];
    return b;
  };
  const free = (at, way) => { const to = neighbour(at, way, size); return to >= 0 && to !== goal ? to : -1; };
  const seen = new Set([0]);
  const path = [0];
  while (path.length) {
    const at = path.at(-1);
    const ways = [0, 1, 2, 3].filter((way) => { const to = free(at, way); return to >= 0 && !seen.has(to); });
    if (ways.length) {
      const to = join(at, pickOf(ways, rng));
      seen.add(to);
      path.push(to);
    } else path.pop();
  }
  for (let at = 1; at < links.length; at += 1) {
    const ways = at === goal ? [] : [0, 1, 2, 3].filter((way) => free(at, way) >= 0);
    if (ways.length) join(at, pickOf(ways, rng));
  }
  if (goal >= 0) join(goal, 2);
  return links;
}

/** People of one floor by room: class shares like the original's, nobody twice on a floor. */
function fillFloor(data, place, side, area, kinds, used, rng) {
  const bit = side === 'black' ? 1 : 2;
  const pool = data.people.map((p, i) => [p, i]).filter(([p]) => p[2] <= area - 1 && p[3] >= area - 1 && p[4] & bit);
  const shares = shuffled(place.shares[area - 1].flatMap((n, kind) => Array(n).fill(kind)), rng);
  const here = new Set();
  const next = () => {
    const kind = shares.pop();
    const left = pool.filter(([, i]) => !here.has(i));
    const same = left.filter(([p]) => p[5] === kind);
    const fresh = same.filter(([, i]) => !used.has(i));
    const [, who] = pickOf(fresh.length ? fresh : same.length ? same : left, rng);
    here.add(who);
    used.add(who);
    return who;
  };
  return kinds.map((kind) => Array.from({ length: kind < 0 ? 0 : data.npcs[kind] }, () => ({ who: next(), eyes: rng() < 0.5 })));
}

const plans = new WeakMap();
/** The whole area of a run: `{ size, floors: [{ links, people, helper: { room, who } }], goal: [floor, room], gate: [floor, room, i] }`. */
export function planOf(db, run) {
  const data = towerData(db);
  const key = `${run.side}|${run.area}|${run.seed}`;
  const known = plans.get(data);
  if (known?.key === key) return known.plan;
  const rng = diceOf(key);
  const place = data.sides[run.side];
  const [, , , count, size] = data.areas[run.area - 1];
  const rooms = size * size;
  // Never the first room, never the lowest row: whoever comes through this door comes from below.
  const goal = [Math.floor(rng() * count), 1 + Math.floor(rng() * (rooms - size - 1))];
  const used = new Set();
  const floors = Array.from({ length: count }, (_, floor) => {
    const door = goal[0] === floor ? goal[1] : -1;
    const kinds = shuffled(place.rooms[run.area - 1][floor].flatMap((n, kind) => Array(n).fill(kind)), rng);
    if (door > 0) { // a room without anybody, if there is one, is the one with the door
      const quiet = kinds.findIndex((kind) => !data.npcs[kind]);
      if (quiet >= 0) [kinds[quiet], kinds[door - 1]] = [kinds[door - 1], kinds[quiet]];
    }
    const free = Array.from({ length: rooms - 1 }, (__, i) => i + 1).filter((room) => room !== door);
    return {
      links: digFloor(size, door, rng),
      people: fillFloor(data, place, run.side, run.area, [-1, ...kinds], used, rng),
      helper: { room: pickOf(free, rng), who: (run.area > 5 ? 5 : 0) + Math.floor(rng() * 5) },
    };
  });
  const posts = floors.flatMap((f, floor) => f.people.flatMap((list, room) => (floor === goal[0] && (room === goal[1] || room === goal[1] + size) ? [] : list.map((_, i) => [floor, room, i]))));
  const plan = { size, floors, goal, gate: pickOf(posts, rng) };
  plans.set(data, { key, plan });
  return plan;
}

const idOf = (...parts) => parts.join(':');
const beaten = (run, floor, room, i) => run.beaten.includes(idOf(floor, room, i));
export const gateOpen = (db, run) => beaten(run, ...planOf(db, run).gate);

/** A person of the tower as the screen shows them. */
function personOf(db, run, floor, room, i) {
  const data = towerData(db);
  const [nameKo, kind] = data.people[planOf(db, run).floors[floor].people[room][i].who];
  const [classKo, sprite] = data.kinds[kind];
  return { id: idOf(floor, room, i), nameKo, classKo, sprite, beaten: beaten(run, floor, room, i) };
}

/** The room the player is in, and the floor as far as it is known. Null without a run. */
export function towerView(db, rs) {
  const { run } = towerOf(db, rs);
  if (!run) return null;
  const data = towerData(db);
  const plan = planOf(db, run);
  const { size, goal } = plan;
  const floor = plan.floors[run.floor];
  const isGoal = (room) => goal[0] === run.floor && goal[1] === room;
  const people = floor.people[run.at].map((p, i) => ({ ...personOf(db, run, run.floor, run.at, i), eyes: p.eyes }));
  const stare = people.find((p) => p.eyes && !p.beaten);
  const back = (to, at) => run.from?.[0] === to && run.from[1] === at;
  const block = (to, at) => (stare && !back(to, at) ? `${withJosa(stare.nameKo, '이', '가')} 승부를 기다려요` : '');
  const helper = floor.helper.room === run.at ? data.sides[run.side].helpers[floor.helper.who] : null;
  const [helperClass, helperSprite] = helper ? data.kinds[helper[1]] : [];
  return {
    side: run.side, area: run.area, phase: run.phase, floor: run.floor, floors: plan.floors.length, size, at: run.at, moves: run.moves, battles: run.battles, earned: run.earned,
    rooms: floor.links.map((links, room) => {
      const seen = run.seen.includes(idOf(run.floor, room));
      return { room, seen, here: room === run.at, ...(seen ? { links, goal: isGoal(room), stairs: room === 0 && plan.floors.length > 1, left: floor.people[room].filter((_, i) => !beaten(run, run.floor, room, i)).length } : {}) };
    }),
    exits: WAYS.flatMap(([bit], way) => {
      if (!(floor.links[run.at] & bit)) return [];
      const room = neighbour(run.at, way, size);
      return [{ way, room, seen: run.seen.includes(idOf(run.floor, room)), whyKo: block(run.floor, room) }];
    }),
    stairs: run.at !== 0 ? [] : [run.floor + 1, run.floor - 1].filter((to) => to >= 0 && to < plan.floors.length).map((to) => ({ to, up: to > run.floor })),
    people, stare: stare || null,
    helper: helper ? { nameKo: helper[0], classKo: helperClass, sprite: helperSprite, used: run.helped.includes(run.floor), lineKo: data.sides[run.side].helperKo[0] } : null,
    door: isGoal(run.at) ? { open: gateOpen(db, run), whyKo: stare ? block(-1, -1) : '', boss: bossOf(db, rs, run.side, run.area) } : null,
  };
}

/* ---------------- a run ---------------- */

const canFight = (rs) => (rs.party || []).some((m) => m && !m.isEgg && m.hp > 0);
const noteSeen = (run) => {
  const id = idOf(run.floor, run.at);
  if (!run.seen.includes(id)) run.seen.push(id);
};

/** Goes in: everybody is rested once, and the rooms are drawn. */
export function startTower(db, rs, side, area, { devMode = rs.devMode === true } = {}, rng = Math.random) {
  const tower = towerOf(db, rs);
  if (tower.run && !['won', 'lost'].includes(tower.run.phase)) return fail('이미 도전하고 있어요.');
  const lock = towerLock(db, rs, side, devMode);
  if (lock) return fail(`${lock}.`);
  const row = areaRows(db, rs, side, devMode).find((r) => r.area === area);
  if (!row?.open) return fail('앞 에리어의 보스를 먼저 이겨야 해요.');
  if (!(rs.party || []).some((m) => m && !m.isEgg)) return fail('싸울 수 있는 포켓몬이 없어요.');
  healParty(rs);
  tower.run = { side, area, seed: 1 + Math.floor(rng() * 2147483646), phase: 'room', floor: 0, at: 0, from: null, seen: ['0:0'], beaten: [], helped: [], battles: 0, moves: 0, earned: 0 };
  return { ok: true };
}

function step(run, floor, at) {
  run.from = [run.floor, run.at];
  [run.floor, run.at] = [floor, at];
  run.moves += 1;
  noteSeen(run);
  return { ok: true };
}

/** One room on. A trainer who has seen the player lets them go back only. */
export function goRoom(db, rs, way) {
  const { run } = towerOf(db, rs);
  if (run?.phase !== 'room') return fail('지금은 움직일 수 없어요.');
  const exit = towerView(db, rs).exits.find((e) => e.way === way);
  if (!exit) return fail('그쪽에는 길이 없어요.');
  return exit.whyKo ? fail(`${exit.whyKo}.`) : step(run, run.floor, exit.room);
}

/** The stairs, in the first room of each floor. */
export function goFloor(db, rs, to) {
  const { run } = towerOf(db, rs);
  if (run?.phase !== 'room') return fail('지금은 움직일 수 없어요.');
  return towerView(db, rs).stairs.some((s) => s.to === to) ? step(run, to, 0) : fail('여기에는 계단이 없어요.');
}

/** The doctor or nurse of a floor, once. */
export function askHelper(db, rs) {
  const { run } = towerOf(db, rs);
  const helper = run?.phase === 'room' ? towerView(db, rs).helper : null;
  if (!helper) return fail('여기에는 도와줄 사람이 없어요.');
  if (helper.used) return fail('벌써 한 번 쉬었어요.');
  run.helped.push(run.floor);
  healParty(rs);
  return { ok: true, textKo: '포켓몬이 모두 건강해졌어요!' };
}

/** Three Pokémon of somebody, the same ones each time. */
function teamOf(db, run, id) {
  const data = towerData(db);
  const [floor, room, i] = id.split(':').map(Number);
  const [, low, high] = data.areas[run.area - 1];
  const rng = diceOf(`${run.seed}|${id}`);
  const sets = data.people[planOf(db, run).floors[floor].people[room][i].who][6].map((n) => setOfRow(data.sets[n]));
  return drawSets(db, sets, TEAM, [], rng).map((set) => buildSetMon(db, set, low + Math.floor(rng() * (high - low + 1)), 0, rng, 1, data.sides[run.side].nameKo));
}

/** The battle against somebody in this room (`'<floor>:<room>:<i>'`) or `'boss'`; or why not. The caller puts it into `rs.activeBattle`. */
export function beginTower(db, rs, id, scene, { devMode = false } = {}) {
  const { run } = towerOf(db, rs);
  const view = run?.phase === 'room' ? towerView(db, rs) : null;
  if (!view) return fail('지금은 싸울 수 없어요.');
  if (!canFight(rs)) return fail('싸울 수 있는 포켓몬이 없어요. 도구로 기운을 차리게 해 주세요.');
  const place = towerData(db).sides[run.side];
  let foe;
  if (id === 'boss') {
    if (!view.door?.open) return fail('아직 열리지 않는 문이에요.');
    if (view.door.whyKo) return fail(`${view.door.whyKo}.`);
    const { boss } = view.door;
    foe = { kind: 'boss', enemyTrainer: { id: boss.id, nameKo: boss.nameKo, titleKo: boss.titleKo, sprite: boss.sprite, intro: (towerOf(db, rs)[run.side] >= run.area && boss.again) || boss.intro, outro: boss.outro, role: 'leader', isBoss: true, prizeMult: PRIZE.boss, party: boss.party } };
  } else {
    const who = view.people.find((p) => p.id === id);
    if (!who || who.beaten) return fail('여기에서는 싸울 상대가 없어요.');
    foe = { kind: 'trainer', enemyTrainer: { id: TOWER_KIND, nameKo: who.nameKo, titleKo: who.classKo, sprite: who.sprite, intro: '', outro: '', role: 'trainer', prizeMult: PRIZE.trainer, party: [] }, enemyTeam: teamOf(db, run, id) };
  }
  const battle = createBattle(db, { ...foe, regionState: rs, ...scene, stageId: null, special: { kind: TOWER_KIND, side: run.side, area: run.area, foe: id, placeKo: place.nameKo, softLoss: true }, devMode });
  run.phase = 'battle';
  run.foe = id;
  return { ok: true, battle };
}

/** Takes back the prize money of an area that was not finished. */
function refund(rs, run) {
  const back = Math.min(int(rs.money), int(run.earned));
  rs.money = int(rs.money) - back;
  run.earned = 0;
  return back;
}

/** The battle is over. Needs no file of the region, so it can run right after a reload; `finishTower` goes on from it. */
export function endTowerBattle(db, rs, battle, outcome) {
  const { run } = towerOf(db, rs);
  if (run?.phase !== 'battle') return;
  run.battles += 1;
  if (outcome === 'win') {
    run.earned += int(battle?.prizeMoney);
    run.phase = 'done';
    return;
  }
  run.phase = 'lost';
  run.back = refund(rs, run);
  healParty(rs);
}

/** Where to look next, from somebody who lost: always true. */
export function hintOf(db, run) {
  const { gate, goal, size } = planOf(db, run);
  const open = gateOpen(db, run);
  const [floor, room] = open ? goal : gate;
  const what = open ? '문지기가 있는 방' : '게이트 트레이너';
  if (floor !== run.floor) return `${withJosa(what, '은', '는')} ${floor + 1}층에 있어요.`;
  const [dy, dx] = [Math.floor(room / size) - Math.floor(run.at / size), (room % size) - (run.at % size)];
  const sides = [dy < 0 && '위쪽', dy > 0 && '아래쪽', dx < 0 && '왼쪽', dx > 0 && '오른쪽'].filter(Boolean);
  return sides.length ? `${withJosa(what, '은', '는')} 여기에서 ${sides.join(' · ')}에 있어요.` : `${withJosa(what, '은', '는')} 바로 이 방에 있어요.`;
}

/** What the boss hands over: `[{ slug, qty }]`. */
function drawPrize(db, area, rng) {
  const r = towerData(db).rewards;
  if (area <= 5) return [{ slug: pickOf(r.vitaminItems, rng), qty: r.vitamins[area - 1] }];
  if (rng() * 100 < r.candyPct) return [{ slug: r.candy, qty: 1 }];
  return area < LAST ? [{ slug: pickOf(r.featherItems, rng), qty: r.feathers[area - 6] }] : [{ slug: pickOf(r.berries, rng), qty: 1 }];
}

/** What a won battle brought: `{ result: 'room', gate, hintKo }` or `{ result: 'won', area, first, prize, earned }`. Null = nothing to settle. */
export function finishTower(db, rs, rng = Math.random) {
  const tower = towerOf(db, rs);
  const { run } = tower;
  if (run?.phase !== 'done') return null;
  const id = run.foe;
  delete run.foe;
  bumpMedal(db, rs, 'towerWin');
  if (id !== 'boss') {
    run.beaten.push(id);
    run.phase = 'room';
    return { result: 'room', gate: id === idOf(...planOf(db, run).gate), hintKo: hintOf(db, run) };
  }
  const { area, side } = run;
  const level = area > 5 ? 'High' : area > 1 ? 'Low' : '';
  if (level) {
    const everybody = planOf(db, run).floors.reduce((sum, f) => sum + f.people.flat().length, 0);
    if (run.beaten.length >= everybody) bumpMedal(db, rs, `all${level}`);
    if (run.battles <= (area > 5 ? 6 : 4)) bumpMedal(db, rs, `few${level}`);
    if (run.moves <= (area > 5 ? 40 : 8)) bumpMedal(db, rs, `fast${level}`);
  }
  const first = tower[side] < area;
  tower[side] = Math.max(tower[side], area);
  run.phase = 'won';
  run.prize = drawPrize(db, area, rng).filter(({ slug, qty }) => giveItem(rs, slug, qty));
  return { result: 'won', area, first, prize: run.prize, earned: run.earned };
}

/** Out of the tower. Before the boss has fallen the prize money goes back; what was given back is the answer. */
export function leaveTower(db, rs) {
  const tower = towerOf(db, rs);
  const { run } = tower;
  if (!run) return 0;
  const back = ['won', 'lost'].includes(run.phase) ? 0 : refund(rs, run);
  tower.run = null;
  return back;
}
