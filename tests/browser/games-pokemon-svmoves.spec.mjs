import { test, expect } from '@playwright/test';
import { openFromMenu, pressAway } from './games-kit.mjs';
import { readFileSync } from 'node:fs';
import { canEscapeOrSwitch, computeDamage, createBattle, estimateMoveDamage, hiddenPowerType, itemAfterBattle, regiveItem, resolveMoveType, stepBattle } from '../../public/v2/games/pokemon/engine/battle.mjs';
import { createMon } from '../../public/v2/games/pokemon/engine/pokemon.mjs';
import { chooseSmartPlayerAction } from '../../public/v2/games/pokemon/engine/speed.mjs';
import { machineCatalog } from '../../public/v2/games/pokemon/engine/machines.mjs';

// The 35 Scarlet / Violet machine moves that came in last. Engine only, no page.
const db = Object.fromEntries(['moves', 'rules', 'pokedex', 'items', 'abilities'].map((name) =>
  [name, JSON.parse(readFileSync(new URL(`../../public/v2/games/pokemon/data/${name}.json`, import.meta.url)))]));
const ADDED = `trailblaze pounce chilling-water psychic-fangs ice-spinner pollen-puff psychic-terrain fire-pledge water-pledge
  grass-pledge steel-beam scald heat-crash solar-blade grassy-glide burning-jealousy flip-turn poltergeist lash-out scale-shot
  misty-explosion temper-flare supercell-slam electroweb triple-axel coaching scorching-sands expanding-force meteor-beam
  breaking-swipe hard-press dragon-cheer alluring-voice psychic-noise upper-hand`.split(/\s+/);

const realRandom = Math.random;
const roll = (v) => { Math.random = typeof v === 'function' ? v : () => v; };
test.beforeEach(() => roll(0.5));
test.afterEach(() => { Math.random = realRandom; });

const make = (key, moves, level = 50) => createMon(db, key, level, { moves, ability: null, shiny: false });
/** Player (Eevee, fast) against a foe (Snorlax, slow) with the moves given. `bench` / `foes` add team members. */
function fight(moves, foe = ['splash'], { key = '133', foeKey = '143', bench = false, trainer = false, foes = [], slow = false } = {}) {
  const rs = { party: [make(key, moves), ...(bench ? [make('390', ['tackle', 'quick-attack'])] : [])], bag: {} };
  const enemies = [make(foeKey, foe), ...foes];
  const b = createBattle(db, trainer
    ? { kind: 'trainer', enemyTrainer: { id: 't', nameKo: '용태', team: [] }, regionState: rs }
    : { kind: 'wild', wildMon: enemies[0], regionState: rs });
  if (trainer) b.enemySide.team = enemies;
  const p = b.playerSide, e = b.enemySide;
  const a = p.team[0], d = e.team[0];
  [a, d].forEach((m) => { m.ability = null; m.heldItem = null; });
  a.stats.spe = slow ? 50 : 200;
  d.stats.spe = slow ? 200 : 50;
  const act = (action) => {
    const res = stepBattle(db, b, action, rs);
    res.said = res.events.map((x) => x.text).filter(Boolean).join('\n');
    return res;
  };
  return { b, a, d, p, e, rs, act, move: (moveIdx = 0) => act({ type: 'move', moveIdx }),
    dmg: (slug, opts = {}) => computeDamage(db, b, 'player', db.moves[slug], { fixedRandom: 1, ...opts }).damage,
    est: (slug, side = 'player') => estimateMoveDamage(db, b, side, db.moves[slug]).damage };
}
const twice = (big, small) => expect(big / small).toBeCloseTo(2, 0);
const boosted = (big, small, by) => expect(Math.abs(big / small - by)).toBeLessThan(0.08);

test('35종 모두 다른 기술과 같은 칸을 갖고, 기술머신으로 배우는 종이 있다', () => {
  const keys = Object.keys(db.moves.tackle);
  const catalog = machineCatalog(db);
  expect(ADDED).toHaveLength(35);
  for (const slug of ADDED) {
    const m = db.moves[slug];
    expect(Object.keys(m), slug).toEqual(keys);
    expect(m.slug).toBe(slug);
    expect(m.nameKo, slug).toMatch(/[가-힣]/);
    expect(m.descKo, slug).toMatch(/다\.$/);
    expect(db.rules.typesKo[m.type], slug).toBeTruthy();
    expect(m.pp, slug).toBeGreaterThan(0);
    expect(['physical', 'special', 'status']).toContain(m.category);
    if (!['psychic-terrain', 'coaching', 'dragon-cheer', 'heat-crash', 'hard-press'].includes(slug)) expect(m.power, slug).toBeGreaterThan(0);
    expect(catalog.has(slug), slug).toBe(true);
    expect(Object.values(db.pokedex.species).some((s) => s.tmMoves.includes(slug)), slug).toBe(true);
  }
});

test('35종 모두 배틀에서 이름을 부르고, 아무 일도 없는 기술이 없다', () => {
  for (const slug of ADDED) {
    const f = fight([slug], ['splash'], { bench: true });
    f.d.heldItem = 'nugget';
    const res = f.move();
    if (!db.moves[slug].flags.includes('charge')) expect(res.said, slug).toContain(`${db.moves[slug].nameKo}!`);
    expect(res.said, slug).not.toContain('undefined');
    if (db.moves[slug].flags.includes('charge')) f.move();
    const useless = ['coaching', 'dragon-cheer', 'upper-hand', 'psychic-terrain', 'poltergeist'].includes(slug);
    if (!useless) expect(f.d.hp, slug).toBeLessThan(f.d.maxHp);
  }
});

test('능력 변화: 개척하기·달려들기·찬물끼얹기·일렉트릭네트·와이드브레이커', () => {
  const stages = (slug, side, stat) => { const f = fight([slug]); f.move(); return f[side].stages[stat]; };
  expect(stages('trailblaze', 'p', 'spe')).toBe(1);
  expect(stages('pounce', 'e', 'spe')).toBe(-1);
  expect(stages('chilling-water', 'e', 'atk')).toBe(-1);
  expect(stages('electroweb', 'e', 'spe')).toBe(-1);
  expect(stages('breaking-swipe', 'e', 'atk')).toBe(-1);
});

test('사이코팽은 벽을 부수고, 아이스스피너는 필드를 없앤다', () => {
  const f = fight(['psychic-fangs']);
  Object.assign(f.e.screens, { reflect: 5, lightScreen: 5, auroraVeil: 5 });
  f.move();
  expect(f.e.screens).toMatchObject({ reflect: 0, lightScreen: 0, auroraVeil: 0 });
  const g = fight(['psychic-terrain', 'ice-spinner']);
  g.move();
  expect(g.b.terrain).toBe('psychic');
  expect(g.move(1).events.some((x) => x.type === 'terrain' && x.terrain === null)).toBe(true);
  expect(g.b.terrain).toBeNull();
  // A miss leaves the terrain alone.
  const h = fight(['psychic-terrain', 'ice-spinner']);
  h.move(); h.e.stages.eva = 6; roll(0.99); h.move(1);
  expect(h.b.terrain).toBe('psychic');
});

test('사이코필드: 5턴, 에스퍼 1.3배, 땅에 있는 포켓몬만 선제기를 막는다', () => {
  const f = fight(['psychic-terrain', 'growl', 'quick-attack'], ['quick-attack']);
  const before = f.dmg('psychic');
  expect(f.move().said).toContain('사이코필드가 펼쳐졌다');
  boosted(f.dmg('psychic'), before, 1.3);
  const hp = f.a.hp;
  const blocked = f.move(2);
  expect(blocked.said.match(/사이코필드가 지켜/g)).toHaveLength(2);
  expect([f.a.hp, f.d.hp]).toEqual([hp, f.d.maxHp]);
  expect(f.est('quick-attack')).toBe(0);
  expect(f.move().said).toContain('실패했다');
  for (let i = 0; i < 2; i++) f.move(1);
  expect(f.b.terrain).toBeNull();
  // A Flying foe is not covered, and a user in the air gets no boost.
  const g = fight(['psychic-terrain', 'quick-attack'], ['splash'], { foeKey: '398' });
  g.move(); g.move(1);
  expect(g.d.hp).toBeLessThan(g.d.maxHp);
  const h = fight(['psychic-terrain'], ['splash'], { key: '398' });
  const air = h.dmg('expanding-force'); h.move();
  expect(h.dmg('expanding-force')).toBe(air);
});

test('필드로 세지는 기술: 와이드포스·미스트버스트 1.5배, 그래스슬라이더는 먼저 나온다', () => {
  const f = fight(['psychic-terrain']);
  const wide = f.dmg('expanding-force'), mist = f.dmg('misty-explosion');
  f.move();
  boosted(f.dmg('expanding-force'), wide, 1.95); // 1.3 × 1.5
  f.b.terrain = 'misty';
  boosted(f.dmg('misty-explosion'), mist, 1.5);
  const g = fight(['grassy-glide', 'grassy-terrain'], ['tackle'], { slow: true });
  for (const m of [g.a, g.d]) m.maxHp = m.hp = 9999;
  const first = (res) => res.events.find((x) => x.type === 'move').side;
  expect(first(g.move())).toBe('enemy');
  g.move(1);
  expect(first(g.move())).toBe('player');
  g.b.terrain = 'psychic';
  expect(first(g.move())).toBe('enemy');
});

test('미스트버스트는 맞든 막히든 자신이 쓰러지고, 습기 앞에서는 쓸 수 없다', () => {
  for (const foe of ['splash', 'protect']) {
    const f = fight(['misty-explosion'], [foe], { bench: true, slow: true });
    f.move();
    expect(f.a.hp).toBe(0);
    expect(f.b.forcedSwitch).toBe(true);
  }
  const g = fight(['misty-explosion']);
  g.d.ability = 'damp';
  expect(g.move().said).toContain('습기');
  expect(g.a.hp).toBe(g.a.maxHp);
});

test('솔라블레이드·메테오빔: 한 턴 모으고, 쾌청·파워풀허브면 바로 쏜다', () => {
  const f = fight(['solar-blade']);
  f.move();
  expect(f.d.hp).toBe(f.d.maxHp);
  const plain = f.dmg('solar-blade');
  f.move();
  expect(f.d.hp).toBeLessThan(f.d.maxHp);
  f.b.weather = 'rain';
  twice(plain, f.dmg('solar-blade'));
  const s = fight(['solar-blade']);
  s.b.weather = 'sun'; s.b.weatherTurns = 5; s.move();
  expect(s.d.hp).toBeLessThan(s.d.maxHp);
  const m = fight(['meteor-beam']);
  m.move();
  expect([m.p.stages.spa, m.d.hp]).toEqual([1, m.d.maxHp]);
  m.move();
  expect(m.p.stages.spa).toBe(1);
  expect(m.d.hp).toBeLessThan(m.d.maxHp);
  const h = fight(['meteor-beam']);
  h.a.heldItem = 'power-herb'; h.move();
  expect([h.p.stages.spa, h.a.heldItem]).toEqual([1, null]);
  expect(h.d.hp).toBeLessThan(h.d.maxHp);
});

test('퀵턴: 때린 뒤 내보낼 포켓몬을 고르고, 남은 턴은 새 포켓몬이 이어받는다', () => {
  const f = fight(['flip-turn'], ['tackle'], { bench: true });
  const res = f.move();
  expect([res.turnCost, f.b.forcedSwitch, f.b.turn]).toEqual([1, true, 1]);
  expect(f.a.hp).toBe(f.a.maxHp);
  expect(f.act({ type: 'move', moveIdx: 0 }).events[0]).toMatchObject({ invalid: true, text: '교체할 포켓몬을 골라 주세요.' });
  // The break survives a save.
  f.b.pivot = JSON.parse(JSON.stringify(f.b.pivot));
  const pp = f.d.moves[0].pp;
  const next = f.act({ type: 'switch', partyIdx: 1 });
  expect([next.turnCost, f.p.activeIdx, f.b.forcedSwitch, f.b.turn]).toEqual([0, 1, false, 2]);
  expect(f.d.moves[0].pp).toBe(pp - 1);
  expect(f.p.team[1].hp).toBeLessThan(f.p.team[1].maxHp);
  expect(f.a.hp).toBe(f.a.maxHp);
  // Second in the turn: the foe has moved already and does not move again.
  const s = fight(['flip-turn'], ['tackle'], { bench: true, slow: true });
  s.move();
  expect(s.a.hp).toBeLessThan(s.a.maxHp);
  s.act({ type: 'switch', partyIdx: 1 });
  expect(s.p.team[1].hp).toBe(s.p.team[1].maxHp);
  expect(s.b.turn).toBe(2);
  // Nobody to change with, or no hit: the turn simply goes on.
  const alone = fight(['flip-turn']);
  alone.move();
  expect([alone.b.forcedSwitch, alone.b.turn]).toEqual([false, 2]);
  const guarded = fight(['flip-turn'], ['protect'], { bench: true, slow: true });
  guarded.move();
  expect(guarded.b.forcedSwitch).toBe(false);
});

test('퀵턴: 상대를 쓰러뜨리면 다음 상대가 나오기 전에 고르고, 상대 트레이너도 교체한다', () => {
  const f = fight(['flip-turn'], ['tackle'], { bench: true, trainer: true, foes: [make('390', ['tackle'])] });
  f.d.hp = 1;
  stepBattle(db, f.b, { type: 'move', moveIdx: 0 }, f.rs, { askSwitch: true });
  // Gen 9: the next opponent comes out once the turn is over, so ours is picked while its place is still empty (it was there already before).
  expect([f.e.activeIdx, f.b.forcedSwitch, Boolean(f.b.askSwitch), f.b.pivot.foe]).toEqual([0, true, false, null]);
  f.b = Object.assign(f.b, JSON.parse(JSON.stringify({ nextFoe: f.b.nextFoe, pivot: f.b.pivot }))); // a save in between keeps who comes next
  expect(chooseSmartPlayerAction(db, f.b, f.rs)).toEqual({ type: 'switch', partyIdx: 1 });
  stepBattle(db, f.b, { type: 'switch', partyIdx: 1 }, f.rs, { askSwitch: true });
  expect([f.e.activeIdx, f.b.forcedSwitch, f.b.askSwitch ?? null, f.b.turn]).toEqual([1, false, null, 2]); // just picked: not asked again
  expect(f.p.team[1].hp).toBe(f.p.team[1].maxHp);
  const g = fight(['splash'], ['flip-turn'], { trainer: true, foes: [make('390', ['tackle'])] });
  g.move();
  expect(g.e.activeIdx).toBe(1);
  expect(g.b.forcedSwitch).toBe(false);
});

test('배턴터치·막말내뱉기·순간이동: 플레이어도 내보낼 포켓몬을 고르고, 배턴터치는 능력 변화를 넘긴다', () => {
  const pass = fight(['baton-pass'], ['splash'], { bench: true });
  Object.assign(pass.p.stages, { atk: 2, spe: -1 });
  Object.assign(pass.p.volatile, { substituteHp: 30, focusEnergy: true, taunt: 0, encore: 2 });
  pass.move();
  expect([pass.b.forcedSwitch, pass.b.turn]).toEqual([true, 1]);
  // A save in between keeps what is handed on.
  pass.b.pivot = JSON.parse(JSON.stringify(pass.b.pivot));
  const { events } = pass.act({ type: 'switch', partyIdx: 1 });
  expect(events.some((e) => e.text === '능력 변화가 그대로 이어졌다!')).toBe(true);
  expect([pass.p.activeIdx, pass.p.stages.atk, pass.p.stages.spe, pass.p.volatile.substituteHp, pass.p.volatile.focusEnergy, pass.p.volatile.encore, pass.b.turn]).toEqual([1, 2, -1, 30, true, 0, 2]);
  const shot = fight(['parting-shot'], ['splash'], { bench: true });
  shot.p.stages.atk = 1;
  shot.move();
  expect([shot.e.stages.atk, shot.e.stages.spa, shot.b.forcedSwitch]).toEqual([-1, -1, true]);
  shot.act({ type: 'switch', partyIdx: 1 });
  expect([shot.p.activeIdx, shot.p.stages.atk]).toEqual([1, 0]);
  // Teleport comes last: the foe has already hit the one that leaves.
  const tele = fight(['teleport'], ['tackle'], { bench: true, trainer: true, foes: [make('390', ['tackle'])] });
  tele.move();
  expect([tele.b.forcedSwitch, tele.a.hp < tele.a.maxHp, tele.b.pivot.foe]).toEqual([true, true, null]);
  tele.act({ type: 'switch', partyIdx: 1 });
  expect(tele.p.team[1].hp).toBe(tele.p.team[1].maxHp);
  // Nobody to change with: it fails and the turn goes on.
  for (const slug of ['baton-pass', 'teleport']) {
    const alone = fight([slug], ['splash'], { trainer: true });
    expect(alone.move().said, slug).toContain('실패했다');
    expect([alone.b.forcedSwitch, alone.b.turn], slug).toEqual([false, 2]);
  }
  // A trainer’s Baton Pass still hands its changes on.
  const foe = fight(['splash'], ['baton-pass'], { trainer: true, foes: [make('390', ['tackle'])] });
  foe.e.stages.def = 3;
  foe.move();
  expect([foe.e.activeIdx, foe.e.stages.def]).toEqual([1, 3]);
});

test('마지막일침·불태우기·고양이돈받기·성스러운칼·트라이어택·잠재파워의 고유 효과', () => {
  // Fell Stinger: only the blow that fells raises Attack.
  const sting = fight(['fell-stinger'], ['splash'], { trainer: true, foes: [make('390', ['splash'])] });
  sting.move();
  expect(sting.p.stages.atk).toBe(0);
  sting.d.hp = 1;
  sting.move();
  expect(sting.p.stages.atk).toBe(3);
  // Incinerate: a berry is gone before it can be eaten, anything else stays.
  for (const [item, ability, left] of [['sitrus-berry', null, null], ['leftovers', null, 'leftovers'], ['sitrus-berry', 'sticky-hold', 'sitrus-berry']]) {
    const f = fight(['incinerate']);
    Object.assign(f.d, { heldItem: item, ability });
    const { said } = f.move();
    expect([f.d.heldItem, said.includes('불타 버렸다')], `${item} ${ability}`).toEqual([left, left === null]);
  }
  // Pay Day: 5 × level for every use, picked up after a win, doubled by the Amulet Coin.
  for (const [item, money] of [[null, 500], ['amulet-coin', 1000]]) {
    const f = fight(['pay-day']);
    Object.assign(f.rs, { money: 100, playerName: '빛나' });
    f.a.heldItem = item;
    expect(f.move().said).toContain('동전이 여기저기 흩어졌다!');
    expect(f.rs.money).toBe(100);
    f.d.hp = 1;
    expect(f.move().said).toContain(`빛나는 흩어진 동전 ${money.toLocaleString()}원을 주웠다!`);
    expect([f.b.outcome, f.rs.money, f.b.prizeMoney]).toEqual(['win', 100 + money, 0]);
  }
  // Sacred Sword goes through raised Defense and evasion.
  const sword = fight(['sacred-sword', 'brick-break']);
  const plain = sword.dmg('sacred-sword');
  const other = sword.dmg('brick-break');
  Object.assign(sword.e.stages, { def: 6, eva: 6 });
  expect(sword.dmg('sacred-sword')).toBe(plain);
  expect(sword.dmg('brick-break')).toBeLessThan(other / 3);
  roll(0.9);
  sword.move();
  expect(sword.d.hp).toBeLessThan(sword.d.maxHp);
  // Tri Attack: 20 % for one of three.
  const seen = new Set();
  let hits = 0;
  Math.random = realRandom;
  for (let i = 0; i < 600; i++) {
    const f = fight(['tri-attack']);
    f.d.stats.spd = 999;
    f.move();
    if (f.d.status) { hits += 1; seen.add(f.d.status); }
  }
  expect([...seen].sort()).toEqual(['brn', 'frz', 'par']);
  expect(hits).toBeGreaterThan(70);
  expect(hits).toBeLessThan(175);
  // Hidden Power: the type comes from the IVs, Normalize does not touch it.
  const ivs = (list) => Object.fromEntries(['hp', 'atk', 'def', 'spa', 'spd', 'spe'].map((k, i) => [k, list[i]]));
  for (const [list, type] of [[[31, 31, 31, 31, 31, 31], 'dark'], [[31, 0, 31, 31, 31, 31], 'dragon'], [[31, 0, 30, 31, 31, 31], 'ice'], [[31, 31, 31, 30, 31, 31], 'electric'], [[0, 0, 0, 0, 0, 0], 'fighting']]) {
    const f = fight(['hidden-power'], ['splash'], { key: '201' });
    Object.assign(f.a, { ivs: ivs(list), ability: 'normalize' });
    expect([hiddenPowerType(f.a), resolveMoveType(f.b, db.moves['hidden-power'], db)], list.join()).toEqual([type, type]);
  }
});

test('숨은 상대에게 두 배, 프리즈드라이와 물타입, 맑은 날의 번개, 독타입의 맹독', () => {
  // Gust in the sky, Earthquake underground and Surf under water hit twice as hard; Thunder and Sky Uppercut only reach.
  for (const [slug, place, times] of [['gust', 'sky', 2], ['twister', 'sky', 2], ['earthquake', 'ground', 2], ['magnitude', 'ground', 2], ['surf', 'water', 2], ['whirlpool', 'water', 2], ['thunder', 'sky', 1], ['earthquake', 'water', 1]]) {
    const f = fight([slug]);
    Object.assign(f.d.stats, { def: 20, spd: 20 });
    const before = f.dmg(slug);
    f.e.volatile.semiInvuln = place;
    expect(Math.abs(f.dmg(slug) / before - times), `${slug} ${place}`).toBeLessThan(0.08);
  }
  // Freeze-Dry: Water counts as a weakness, together with the other type.
  const eff = (slug, foeKey) => { const f = fight([slug], ['splash'], { foeKey }); return computeDamage(db, f.b, 'player', db.moves[slug], { fixedRandom: 1 }).eff; };
  expect(['129', '130', '143', '395'].map((k) => eff('freeze-dry', k))).toEqual([2, 4, 1, 1]);
  expect(['129', '130'].map((k) => eff('ice-beam', k))).toEqual([0.5, 1]);
  // Thunder: 70 % as a rule, always in the rain, 50 % in the sun.
  const lands = (weather, at) => {
    const f = fight(['thunder']);
    Object.assign(f.b, { weather, weatherTurns: 5 });
    roll(at);
    f.move();
    return f.d.hp < f.d.maxHp;
  };
  expect([lands(null, 0.69), lands('sun', 0.55), lands('sun', 0.49), lands('rain', 0.99)]).toEqual([true, false, true, true]);
  // Toxic from a Poison type finds its target anywhere.
  const tox = (key, place = null) => {
    const f = fight(['toxic'], ['splash'], { key });
    f.e.volatile.semiInvuln = place;
    roll(0.99);
    f.move();
    return f.d.status;
  };
  expect([tox('133'), tox('453'), tox('453', 'ground'), tox('133', 'ground')]).toEqual([null, 'tox', 'tox', null]);
});

test('따라가때리기: 떠나는 포켓몬을 떠나기 전에 두 배로 때리고, 그걸로 그 턴이 끝난다', () => {
  // The player calls its Pokémon back.
  const back = fight(['splash'], ['pursuit'], { bench: true, trainer: true });
  const stay = fight(['splash'], ['pursuit'], { bench: true, trainer: true });
  stay.move();
  const res = back.act({ type: 'switch', partyIdx: 1 });
  twice(back.a.maxHp - back.a.hp, stay.a.maxHp - stay.a.hp);
  const [fresh] = back.p.team.slice(1);
  expect([back.p.activeIdx, fresh.hp, back.b.turn, back.b.forcedSwitch]).toEqual([1, fresh.maxHp, 2, false]);
  expect(res.events.findIndex((e) => e.text?.includes('따라가때리기'))).toBeLessThan(res.events.findIndex((e) => e.type === 'switch'));
  // Evasion does not help the one that leaves; falling on the way out asks for a new choice.
  const fall = fight(['splash'], ['pursuit'], { bench: true, trainer: true });
  fall.p.stages.eva = 6;
  fall.a.hp = 1;
  roll(0.99);
  fall.act({ type: 'switch', partyIdx: 1 });
  expect([fall.a.hp, fall.p.activeIdx, fall.b.forcedSwitch]).toEqual([0, 0, true]);
  fall.act({ type: 'switch', partyIdx: 1 });
  expect([fall.p.activeIdx, fall.p.team[1].hp, fall.b.forcedSwitch]).toEqual([1, fall.p.team[1].maxHp, false]);
  roll(0.5);
  // The same on U-turn, both ways, unless the chaser has already moved.
  const turn = fight(['u-turn'], ['pursuit'], { bench: true, trainer: true });
  turn.move();
  expect([turn.b.forcedSwitch, turn.b.pivot.foe]).toEqual([true, null]);
  twice(turn.a.maxHp - turn.a.hp, stay.a.maxHp - stay.a.hp);
  turn.act({ type: 'switch', partyIdx: 1 });
  expect([turn.p.activeIdx, turn.p.team[1].hp, turn.b.turn]).toEqual([1, turn.p.team[1].maxHp, 2]);
  const foe = fight(['pursuit'], ['u-turn'], { trainer: true, slow: true, foes: [make('390', ['splash'])] });
  foe.move();
  expect([foe.e.activeIdx, foe.d.hp < foe.d.maxHp, foe.e.team[1].hp]).toEqual([1, true, foe.e.team[1].maxHp]);
  const late = fight(['u-turn'], ['pursuit'], { bench: true, trainer: true, slow: true });
  late.move();
  twice(turn.a.maxHp - turn.a.hp, late.a.maxHp - late.a.hp);
  // A foe with other plans still acts after the change.
  const calm = fight(['splash'], ['tackle', 'pursuit'], { bench: true, trainer: true });
  calm.d.moves[1].pp = 0;
  calm.act({ type: 'switch', partyIdx: 1 });
  expect([calm.a.hp, calm.p.team[1].hp < calm.p.team[1].maxHp]).toEqual([calm.a.maxHp, true]);
});

test('폴터가이스트는 상대가 도구를 지녔을 때만, 기선제압은 상대가 선제 공격기를 고른 턴에만 통한다', () => {
  const f = fight(['poltergeist'], ['splash'], { foeKey: '390' });
  expect(f.move().said).toContain('실패했다');
  expect(f.est('poltergeist')).toBe(0);
  f.d.heldItem = 'nugget';
  expect(f.est('poltergeist')).toBeGreaterThan(0);
  expect(f.move().said).toContain('떠올라');
  expect(f.d.hp).toBeLessThan(f.d.maxHp);
  const hand = (foe, opts) => { const g = fight(['upper-hand'], foe, opts); g.move(); return g; };
  const hit = hand(['quick-attack']);
  expect(hit.d.hp).toBeLessThan(hit.d.maxHp);
  expect(hit.a.hp).toBe(hit.a.maxHp); // flinched
  for (const foe of ['tackle', 'splash', 'protect', 'baby-doll-eyes']) expect(hand([foe]).d.hp, foe).toBe(hit.d.maxHp);
  const late = hand(['fake-out'], { slow: true });
  expect(late.d.hp).toBe(late.d.maxHp);
  expect(fight(['upper-hand'], ['tackle']).est('upper-hand')).toBe(0);
});

test('분풀이·질투의불꽃·매혹의보이스는 이 턴의 능력 변화만 본다', () => {
  const lash = (foe) => { const f = fight(['lash-out'], [foe], { slow: true }); f.move(); return f.d.maxHp - f.d.hp; };
  twice(lash('tail-whip'), lash('splash'));
  const f = fight(['splash', 'lash-out'], ['tail-whip'], { slow: true });
  f.move(); f.d.moves[0].slug = 'splash';
  const hp = f.d.hp; f.move(1);
  expect(hp - f.d.hp).toBe(lash('splash'));
  for (const [slug, seen] of [['burning-jealousy', (g) => g.d.status === 'brn'], ['alluring-voice', (g) => g.e.volatile.confusion > 0]]) {
    const raised = fight([slug], ['harden'], { slow: true }); raised.move();
    expect(seen(raised), slug).toBe(true);
    const still = fight([slug], ['splash'], { slow: true }); still.e.stages.def = 2; still.move();
    expect(seen(still), slug).toBe(false);
    const before = fight([slug], ['harden']); before.move(); // the foe raises it only afterwards
    expect(seen(before), slug).toBe(false);
  }
});

test('열불내기는 앞 턴 기술이 실패했거나 움직이지 못했으면 두 배', () => {
  const f = fight(['temper-flare', 'poltergeist', 'growl'], ['splash'], { foeKey: '390' });
  const base = f.dmg('temper-flare');
  f.move(1);
  twice(f.dmg('temper-flare'), base);
  f.e.stages.atk = 0; f.move(2);
  expect(f.dmg('temper-flare')).toBe(base);
  f.a.status = 'slp'; f.a.sleepTurns = 3; f.move(2);
  expect(f.p.volatile.lastFailed).toBe(true);
});

test('썬더다이브는 빗나가거나 막히면 HP 절반, 철제광선은 결과와 상관없이 HP 절반을 잃는다', () => {
  const lost = (slug, foe, opts = {}, tune = () => {}) => {
    const f = fight([slug], [foe], { slow: true, ...opts });
    f.a.maxHp = f.a.hp = 121; tune(f); f.move();
    return 121 - f.a.hp;
  };
  const miss = (f) => { f.e.stages.eva = 6; roll(0.9); };
  expect(lost('supercell-slam', 'splash')).toBe(0);
  expect(lost('supercell-slam', 'splash', {}, miss)).toBe(60);
  expect(lost('supercell-slam', 'protect')).toBe(60);
  expect(lost('supercell-slam', 'splash', { foeKey: '443' })).toBe(60); // Ground type
  expect(lost('high-jump-kick', 'splash', {}, miss)).toBe(60);
  expect(lost('steel-beam', 'splash')).toBe(61);
  expect(lost('steel-beam', 'protect')).toBe(61);
  expect(lost('steel-beam', 'splash', {}, miss)).toBe(61);
  expect(lost('steel-beam', 'splash', {}, (f) => { f.a.ability = 'magic-guard'; })).toBe(0);
});

test('트리플악셀은 20·40·60으로 매번 명중을 재고, 스케일샷은 끝난 뒤 한 번만 능력이 바뀐다', () => {
  const f = fight(['triple-axel'], ['splash'], { foeKey: '398' });
  f.a.stats.atk = 900;
  const at = (kick) => computeDamage(db, f.b, 'player', { ...db.moves['triple-axel'], kick }, { fixedRandom: 1 }).damage;
  twice(at(2), at(1)); boosted(at(3), at(1), 3);
  f.d.maxHp = f.d.hp = 9999;
  expect(f.move().said).toContain('3번 맞았다');
  // 0.95 misses at 90%: the first hit lands, the second does not.
  const g = fight(['triple-axel']); g.d.maxHp = g.d.hp = 9999;
  roll(() => (g.d.hp < 9999 ? 0.95 : 0.5));
  g.move();
  roll(0.5);
  expect(9999 - g.d.hp).toBeGreaterThan(0);
  expect(9999 - g.d.hp).toBeLessThan(at(3));
  const s = fight(['scale-shot']); s.d.maxHp = s.d.hp = 9999;
  expect(s.move().said).toContain('3번 맞았다');
  expect([s.p.stages.spe, s.p.stages.def]).toEqual([1, -1]);
  const k = fight(['scale-shot']); k.a.ability = 'skill-link'; k.d.maxHp = k.d.hp = 9999;
  expect(k.move().said).toContain('5번 맞았다');
});

test('하드프레스는 상대의 남은 HP, 히트스탬프는 무게 차이로 위력이 정해진다', () => {
  const f = fight(['hard-press']);
  const power = (slug, want) => expect(f.dmg(slug), `${slug} ${want}`)
    .toBe(computeDamage(db, f.b, 'player', { ...db.moves[slug], slug: 'tackle', power: want }, { fixedRandom: 1 }).damage);
  power('hard-press', 100);
  f.d.maxHp = 200; f.d.hp = 100; power('hard-press', 50);
  f.d.hp = 1; power('hard-press', 1);
  power('heat-crash', 40);
  f.a.key = '143'; f.d.key = '133'; power('heat-crash', 120);
});

test('열탕·열사의대지는 화상을 입히고, 얼음은 녹이되 그때는 화상이 없다', () => {
  for (const slug of ['scald', 'scorching-sands']) {
    const f = fight([slug]); roll(0.2); f.move(); roll(0.5);
    expect(f.d.status, slug).toBe('brn');
    const g = fight([slug]); g.d.status = 'frz'; roll(0.2); const res = g.move(); roll(0.5);
    expect(g.d.status, slug).toBeNull();
    expect(res.said).toContain('얼음이 녹았다');
    const u = fight([slug]); u.a.status = 'frz'; u.move();
    expect(u.a.status, slug).toBeNull();
    expect(u.d.hp).toBeLessThan(u.d.maxHp);
  }
});

test('사이코노이즈: 이 턴과 다음 턴에 회복 기술·흡수·먹다남은음식·열매가 모두 막힌다', () => {
  const f = fight(['psychic-noise', 'splash'], ['recover', 'splash']);
  f.d.heldItem = 'leftovers'; f.d.hp = 60;
  const res = f.move();
  const hp = f.d.hp;
  expect(res.said).toContain('회복을 할 수 없게');
  expect(res.said).toContain('쓸 수 없다');
  expect(hp).toBeLessThan(60);
  f.move(1);
  expect(f.d.hp).toBe(hp);
  expect(f.e.volatile.healBlock).toBe(0);
  f.move(1);
  expect(f.d.hp).toBeGreaterThan(hp);
  const g = fight(['splash'], ['tackle']);
  g.p.volatile.healBlock = 2; g.a.heldItem = 'sitrus-berry'; g.a.maxHp = 600; g.a.hp = 300; g.move();
  expect(g.a.heldItem).toBe('sitrus-berry');
  g.move(); g.move();
  expect(g.a.heldItem).toBeNull();
  // Leech Seed still takes HP, but gives none back.
  const l = fight(['splash']); l.e.volatile.leechSeed = true; l.p.volatile.healBlock = 2; l.a.hp = 40; l.move();
  expect(l.a.hp).toBe(40);
  expect(l.d.hp).toBeLessThan(l.d.maxHp);
});

test('1:1 배틀: 코칭·드래곤옐은 실패하고, 맹세 셋은 위력 80, 꽃가루경단은 상대를 공격한다', () => {
  for (const slug of ['coaching', 'dragon-cheer']) {
    const f = fight([slug]);
    expect(f.move().said, slug).toContain('실패했다');
    expect(f.p.stages).toMatchObject({ atk: 0, def: 0, crit: 0 });
  }
  for (const slug of ['fire-pledge', 'water-pledge', 'grass-pledge']) expect(db.moves[slug]).toMatchObject({ power: 80, category: 'special' });
  const f = fight(['pollen-puff']); f.d.hp -= 1; const hp = f.d.hp; f.move();
  expect(f.d.hp).toBeLessThan(hp);
});

test('작아지기를 쓴 상대에게 히트스탬프·썬더다이브는 반드시 맞고 두 배', () => {
  for (const slug of ['heat-crash', 'supercell-slam']) {
    const f = fight([slug], ['minimize'], { slow: true });
    const base = f.dmg(slug);
    roll(0.99); f.move(); roll(0.5);
    expect(f.d.hp, slug).toBeLessThan(f.d.maxHp);
    twice(f.dmg(slug), base);
  }
});

test('상대 AI: 안 통하는 기술 대신 다른 기술을 고른다', () => {
  const picks = (moves, tune = () => {}) => {
    const f = fight(['splash'], moves, { trainer: true, foes: [make('390', ['tackle'])] });
    tune(f);
    return f.move().events.find((x) => x.type === 'move' && x.side === 'enemy').value;
  };
  for (const slug of ['poltergeist', 'upper-hand', 'coaching', 'dragon-cheer']) expect(picks([slug, 'tackle']), slug).toBe('tackle');
  expect(picks(['quick-attack', 'tackle'], (f) => { f.b.terrain = 'psychic'; f.b.terrainTurns = 5; f.a.hp = 1; })).toBe('tackle');
  expect(picks(['psychic-terrain', 'tackle'], (f) => { f.b.terrain = 'psychic'; f.b.terrainTurns = 5; })).toBe('tackle');
  expect(picks(['steel-beam', 'iron-head'], (f) => { f.d.hp = 40; f.a.maxHp = f.a.hp = 9999; })).toBe('iron-head');
});

test('스피드 모드와 상대가 35종만 써도 배틀이 끝까지 간다', () => {
  let seed = 7;
  roll(() => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; });
  const attacks = ADDED.filter((s) => db.moves[s].category !== 'status');
  const odd = [];
  for (const slug of ADDED) {
    for (let i = 0; i < 4; i++) {
      const extra = () => [slug, attacks[Math.floor(Math.random() * attacks.length)], 'tackle'];
      const f = fight(extra(), extra(), { bench: true, trainer: true, foes: [make('390', extra()), make('448', extra())] });
      f.p.team[1].moves = make('390', extra()).moves;
      let steps = 0;
      while (!f.b.outcome && steps < 150) {
        const res = f.act(chooseSmartPlayerAction(db, f.b, f.rs));
        steps += 1;
        if (res.events[0]?.invalid || /undefined|NaN|null/.test(res.said)) { odd.push([slug, res.said]); break; }
        for (const m of [...f.p.team, ...f.e.team]) if (!(m.hp >= 0 && m.hp <= m.maxHp)) odd.push([slug, 'hp', m.hp]);
      }
      if (!f.b.outcome && !odd.length) odd.push([slug, 'never ends']);
      expect(f.b.pivot ?? null).toBeNull();
    }
  }
  expect(odd).toEqual([]);
});

test('스피드 모드: 퀵턴 뒤에는 약한 포켓몬 대신 싸울 만한 포켓몬을 내보낸다', () => {
  const f = fight(['flip-turn'], ['splash'], { bench: true });
  f.p.team.push(make('387', ['razor-leaf'], 5));
  f.move();
  expect(chooseSmartPlayerAction(db, f.b, f.rs)).toEqual({ type: 'switch', partyIdx: 1 });
  const g = fight(['flip-turn', 'tackle']);
  g.p.team.push(make('387', ['razor-leaf'], 5));
  expect(chooseSmartPlayerAction(db, g.b, g.rs)).toEqual({ type: 'move', moveIdx: 1 });
});

test('화면: 배턴터치 뒤에 파티가 열리고, 다시 들어와도 고르던 자리이며, 고르면 턴이 이어진다', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`http://127.0.0.1:${process.env.PK_PORT || '4173'}/v2/games/pokemon/data/regions.json`);
  await page.addStyleTag({ url: '/v2/style.css' });
  await page.evaluate(async () => {
    window.__pkFastAnim = true;
    document.body.innerHTML = '<div class="game-host"></div><div id="toast" hidden></div>';
    const root = '/v2/games/pokemon/';
    const { mount } = await import(`${root}main.mjs`);
    await mount(document.querySelector('.game-host'), { store: { key: 'dc-game:pokemon:pivot-test', set() {} }, points: { balance: () => 5000, spend: () => true } });
    const [{ createMon: make }, { createBattle: start }] = await Promise.all([import(`${root}engine/pokemon.mjs`), import(`${root}engine/battle.mjs`)]);
    const debug = window.__pkDebug;
    const data = debug.getDb();
    const save = debug.getState();
    const mon = (key, level, moves) => make(data, key, level, { shiny: false, moves });
    const rs = save.regions.sinnoh;
    Object.assign(save, { currentRegion: 'sinnoh', speedMode: false });
    Object.assign(rs, { started: true, starterKey: '390', starterSlug: 'chimchar', stageId: 'ch02_route_203', stageProgress: { dialogueIdx: 100, trainerIdx: 100, bossDone: true, rivalDone: true },
      party: [mon('133', 60, ['baton-pass', 'tackle']), mon('392', 60, ['tackle']), mon('398', 60, ['tackle'])] });
    rs.activeBattle = start(data, { kind: 'wild', stageId: rs.stageId, wildMon: mon('143', 20, ['splash']), regionState: rs });
    rs.activeBattle.playerSide.stages.atk = 2;
    await debug.setState(save);
  });
  const battle = () => page.evaluate(() => window.__pkDebug.getState().regions.sinnoh.activeBattle);
  await page.locator('.pk-cmd-fight, [data-pk-cmd="fight"]').first().click();
  await page.locator('.pk-controls-slot button', { hasText: '배턴터치' }).click();
  await expect.poll(async () => (await battle()).forcedSwitch).toBe(true);
  const cards = page.locator('.pk-controls-slot button.pk-ptc');
  await expect(cards).toHaveCount(3);
  await expect(page.locator('.pk-dialogue-text')).toHaveText('다음에 내보낼 포켓몬을 골라 주세요!');
  if (process.env.PK_SHOTS_DIR) await page.screenshot({ path: `${process.env.PK_SHOTS_DIR}/baton-pass-390.png` });
  await page.evaluate(() => window.__pkDebug.setState(JSON.parse(JSON.stringify(window.__pkDebug.getState()))));
  await expect(cards).toHaveCount(3);
  await cards.nth(2).click();
  await page.locator('[data-pk-battle-cmd="switch"]').click();
  await expect.poll(async () => page.locator('.pk-hud').last().textContent()).toContain('찌르호크');
  await expect.poll(async () => (await battle()).turn).toBe(2);
  expect(await battle()).toMatchObject({ forcedSwitch: false, pivot: null, playerSide: { activeIdx: 2, stages: { atk: 2 } } });
  await expect(page.locator('.pk-controls-slot .pk-ptc')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('잠듦은 1~3턴을 온전히 자고, 맹독은 1/16부터 늘며 교체하면 처음부터다', () => {
  for (const [dice, asleep] of [[0, 1], [0.5, 2], [0.99, 3]]) {
    const f = fight(['spore', 'splash'], ['tackle']);
    roll(dice);
    f.move();
    roll(0.5);
    let turns = 0;
    while (f.d.status === 'slp' && turns < 9) {
      turns += 1; // this turn went by asleep
      f.move(1);
    }
    expect([f.d.status, turns], `dice ${dice}`).toEqual([null, asleep]);
  }
  const f = fight(['splash'], ['toxic'], { bench: true });
  const parts = [];
  const pass = (action) => {
    const { hp } = f.a;
    f.act(action);
    parts.push(Math.round(((hp - f.a.hp) * 16) / f.a.maxHp));
  };
  for (let i = 0; i < 3; i += 1) pass({ type: 'move', moveIdx: 0 });
  expect(parts).toEqual([1, 2, 3]);
  f.d.moves = make('143', ['splash']).moves;
  f.act({ type: 'switch', partyIdx: 1 });
  expect([f.a.status, f.a.toxCounter]).toEqual(['tox', 0]);
  const { hp } = f.a;
  f.act({ type: 'switch', partyIdx: 0 });
  expect(Math.round(((hp - f.a.hp) * 16) / f.a.maxHp)).toBe(1);
});

test('와이드가드는 여럿을 노리는 기술을, 패스트가드는 먼저 나오는 기술을 막는다', () => {
  const quiet = (mine, foe) => {
    const f = fight(mine, [foe], { foeKey: '143' });
    const said = f.move(0).said;
    return [f.a.hp === f.a.maxHp && Object.values(f.p.stages).every((v) => v === 0), said.includes('막아냈다')];
  };
  expect(quiet(['wide-guard'], 'heat-wave')).toEqual([true, true]);
  expect(quiet(['wide-guard'], 'growl')).toEqual([true, true]);
  expect(quiet(['quick-guard'], 'growl')).toEqual([false, false]);
  expect(quiet(['quick-guard'], 'extreme-speed')).toEqual([true, true]);
  expect(quiet(['wide-guard'], 'extreme-speed')).toEqual([false, false]);
  // One turn only, never failing, but the next Protect is harder.
  const f = fight(['wide-guard', 'splash'], ['growl']);
  for (let i = 0; i < 4; i += 1) f.move(0);
  expect([f.p.stages.atk, f.p.volatile.protectStreak]).toEqual([0, 4]);
  f.move(1);
  expect(f.p.stages.atk).toBe(-1);
});

test('집단구타는 때리는 포켓몬마다 자기 공격으로, 쓴 포켓몬은 상태 이상이어도 때린다', () => {
  const f = fight(['beat-up'], ['splash'], { key: '129', bench: true });
  const base = (mon) => 5 + Math.floor(db.pokedex.species[mon.key].baseStats.atk / 10);
  expect(base(f.p.team[1])).toBeGreaterThan(base(f.a));
  f.a.status = 'psn';
  const hits = f.move(0).events.filter((e) => e.type === 'damage' && e.side === 'enemy');
  expect(hits).toHaveLength(2);
  const at = (member) => computeDamage(db, f.b, 'player', { ...db.moves['beat-up'], member: member.key }, { fixedRandom: 1 }).damage;
  expect(at(f.a)).toBe(computeDamage(db, f.b, 'player', { ...db.moves['beat-up'], slug: 'bite', power: base(f.a) }, { fixedRandom: 1 }).damage);
  expect(at(f.p.team[1])).toBeGreaterThan(at(f.a));
});

test('신비의부적은 독압정도 막고, 대타출동 뒤의 포켓몬은 안개제거에 회피율이 떨어지지 않는다', () => {
  const enter = (safeguard) => {
    const f = fight(['splash'], ['splash'], { bench: true, trainer: true });
    f.p.team[1].ability = null;
    f.p.hazards.toxicSpikes = 1;
    f.p.screens.safeguard = safeguard;
    f.act({ type: 'switch', partyIdx: 1 });
    return f.p.team[1].status ?? null;
  };
  expect([enter(0), enter(5)]).toEqual(['psn', null]);
  const f = fight(['splash'], ['defog']);
  f.p.volatile.substituteHp = 40;
  f.p.hazards.spikes = 2;
  f.move(0);
  expect([f.p.stages.eva, f.p.hazards.spikes]).toEqual([0, 0]);
  f.p.volatile.substituteHp = 0;
  f.move(0);
  expect(f.p.stages.eva).toBe(-1);
});

test('날뛰던 기술은 마지막 턴이면 막혀도 혼란에 빠지고, 그 전에 빗나가면 혼란 없이 끝난다', () => {
  const second = (left, foe, setup = () => {}) => {
    const f = fight(['outrage', 'splash'], [foe]);
    Object.assign(f.p.volatile, { lockedMove: 'outrage', lockedTurns: left });
    f.d.stats.spe = 400;
    setup(f);
    f.move(0);
    return [f.p.volatile.confusion > 0, f.p.volatile.lockedMove];
  };
  expect(second(1, 'splash')).toEqual([true, null]);
  expect(second(1, 'protect')).toEqual([true, null]);
  expect(second(2, 'protect')).toEqual([false, null]);
  expect(second(2, 'splash')).toEqual([false, 'outrage']);
  const fairy = (f) => { f.e.volatile.typeOverride = ['fairy']; };
  expect([second(1, 'splash', fairy), second(2, 'splash', fairy)]).toEqual([[true, null], [false, null]]);
  expect(second(1, 'splash', (f) => { f.a.ability = 'own-tempo'; })).toEqual([false, null]);
});

test('변환자재는 쓸 수 없는 때의 기술로는 타입이 바뀌지 않는다', () => {
  const type = (slug, setup = () => {}) => {
    const f = fight([slug], ['splash']);
    f.a.ability = 'protean';
    setup(f);
    f.move(0);
    return f.p.volatile.typeOverride?.[0] ?? null;
  };
  expect(['fling', 'sucker-punch', 'snore', 'natural-gift', 'last-resort'].map((slug) => type(slug))).toEqual([null, null, null, null, null]);
  expect(type('fling', (f) => { f.a.heldItem = 'iron-ball'; })).toBe('dark');
  expect(type('bite')).toBe('dark');
});

test('대타출동을 쓰면 조이기에서 풀려나고, 조이던 상대가 쓰러진 턴에는 피해가 없다', () => {
  const f = fight(['substitute', 'splash'], ['splash']);
  Object.assign(f.p.volatile, { bound: 4, boundKo: '바다회오리' });
  f.move(0);
  expect([f.p.volatile.bound, f.a.hp]).toEqual([0, f.a.maxHp - Math.floor(f.a.maxHp / 4)]);
  const g = fight(['tackle'], ['splash'], { trainer: true, foes: [make('390', ['splash'])] });
  Object.assign(g.p.volatile, { bound: 4, boundKo: '바다회오리' });
  g.d.hp = 1;
  g.move(0);
  expect([g.d.hp, g.a.hp, g.p.volatile.bound]).toEqual([0, g.a.maxHp, 0]);
});

test('열매를 가져가는 기술은 상대가 열매를 먹기 전에 가져간다', () => {
  const after = (slug) => {
    const f = fight([slug], ['splash'], { trainer: true });
    Object.assign(f.d, { heldItem: 'sitrus-berry', hp: Math.floor(f.d.maxHp / 2) + 2 });
    const { said } = f.move(0);
    return [f.d.hp < f.d.maxHp / 2, f.d.heldItem, said.includes('체력을 회복했다')];
  };
  for (const slug of ['knock-off', 'thief', 'covet', 'incinerate']) expect(after(slug), slug).toEqual([true, null, false]);
  expect(after('tackle')[2]).toBe(true);
  // One with something in its own hands takes nothing: the berry is eaten after all.
  const f = fight(['thief'], ['splash'], { trainer: true });
  f.a.heldItem = 'leftovers';
  Object.assign(f.d, { heldItem: 'sitrus-berry', hp: Math.floor(f.d.maxHp / 2) + 2 });
  f.move(0);
  expect([f.d.heldItem, f.d.hp > f.d.maxHp / 2]).toEqual([null, true]);
});

test('막말내뱉기는 능력을 하나도 못 떨어뜨리면 물러나지 않는다', () => {
  const go = (setup) => {
    const f = fight(['parting-shot'], ['splash'], { bench: true, trainer: true });
    setup(f);
    f.move(0);
    return Boolean(f.b.pivot || f.b.forcedSwitch);
  };
  expect([go(() => {}), go((f) => { f.d.ability = 'clear-body'; }), go((f) => { f.e.screens.mist = 3; })]).toEqual([true, false, false]);
});

test('분노는 맞혔을 때만 화가 쌓인다', () => {
  const atk = (types) => {
    const f = fight(['rage', 'splash'], ['tackle']);
    if (types) f.e.volatile.typeOverride = types;
    f.move(0);
    return f.p.stages.atk;
  };
  expect([atk(null), atk(['ghost'])]).toEqual([1, 0]);
});

test('변색은 기술의 추가 효과까지 끝난 뒤에 타입을 바꾼다', () => {
  const dice = Math.random;
  try {
    Math.random = () => 0.01;
    const f = fight(['poison-sting'], ['splash']);
    f.d.ability = 'color-change';
    f.move(0);
    expect([f.d.status, f.e.volatile.typeOverride]).toEqual(['psn', ['poison']]);
  } finally { Math.random = dice; }
});

test('드래곤테일로 끌려 나온 포켓몬은 앞의 포켓몬이 받을 변색과 나쁜손버릇을 물려받지 않는다', () => {
  for (const ability of ['color-change', 'pickpocket']) {
    const f = fight(['dragon-tail'], ['splash'], { trainer: true, foes: [make('242', ['splash'])] });
    Object.assign(f.d, { ability, hp: 900, maxHp: 900 });
    f.a.heldItem = 'leftovers';
    const { said } = f.move(0);
    expect([f.e.activeIdx, f.e.volatile.typeOverride || null, f.e.team[1].heldItem, f.a.heldItem], ability).toEqual([1, null, null, 'leftovers']);
    expect(said, ability).not.toMatch(/변색|슬쩍/);
  }
});

test('나쁜손버릇은 생명의구슬이 깎기 전에 가져가고, 가로채기는 와이드가드도 가로챈다', () => {
  const f = fight(['tackle'], ['splash']);
  Object.assign(f.d, { ability: 'pickpocket', hp: 900, maxHp: 900 });
  f.a.heldItem = 'life-orb';
  f.move(0);
  expect([f.a.hp, f.a.heldItem, f.d.heldItem]).toEqual([f.a.maxHp, null, 'life-orb']);
  const g = fight(['snatch'], ['wide-guard']);
  expect(g.move(0).said).toContain('와이드가드를 가로챘다!');
});

test('야생은 레벨이 높은 상대에게 듣지 않는 울부짖기를 고르지 않는다', () => {
  const f = fight(['splash'], ['roar', 'tackle']);
  Object.assign(f.a, { hp: 900, maxHp: 900 });
  Object.assign(f.d, { level: 20, hp: 900, maxHp: 900 });
  f.p.stages.atk = 2;
  const said = Array.from({ length: 25 }, () => { f.p.volatile.enteredTurn = -9; return f.move(0).said; }).join();
  expect(said).not.toContain('울부짖기');
});

test('배턴터치는 금제와 위액도 이어 준다', () => {
  const f = fight(['baton-pass'], ['splash'], { bench: true, trainer: true });
  const next = f.p.team[1];
  Object.assign(next, { ability: 'intimidate', heldItem: 'leftovers' });
  Object.assign(f.a, { ability: null, originalMoveAbility: 'overgrow', embargo: 4 });
  f.move(0);
  f.act({ type: 'switch', partyIdx: 1 });
  expect([next.ability, next.embargo > 0, f.e.stages.atk, f.a.ability, f.a.embargo]).toEqual([null, true, 0, 'overgrow', undefined]);
  f.act({ type: 'switch', partyIdx: 0 });
  expect([next.ability, next.embargo]).toEqual(['intimidate', undefined]);
  // An ability changed earlier and only held down by the gas is no Gastro Acid.
  const g = fight(['baton-pass'], ['splash'], { bench: true, trainer: true });
  g.p.team[1].ability = 'intimidate';
  Object.assign(g.a, { ability: null, suppressedAbility: 'insomnia', originalMoveAbility: 'overgrow' });
  g.move(0);
  g.act({ type: 'switch', partyIdx: 1 });
  expect(g.p.team[1].ability).toBe('intimidate');
});

test('묶은 상대가 물러나거나 쓰러지면 조이기와 도망 금지가 풀린다', () => {
  for (const hold of [{ bound: 5, boundKo: '김밥말이' }, { cantEscape: true }]) {
    const f = fight(['tackle'], ['splash'], { bench: true, trainer: true, foes: [make('143', ['splash'])] });
    Object.assign(f.p.volatile, hold);
    expect(canEscapeOrSwitch(db, f.b, 'player')).toBe(false);
    f.d.hp = 1;
    f.move();
    expect([f.e.activeIdx, Number(f.p.volatile.bound || 0), Boolean(f.p.volatile.cantEscape)]).toEqual([1, 0, false]);
  }
});

test('쓰러져서 끝난 턴의 방어·버티기·풀죽음은 다음 턴에 남지 않는다', () => {
  // The needles take our last HP: the turn still comes to its end, which takes the guard down.
  const f = fight(['tackle'], ['spiky-shield'], { bench: true });
  f.a.hp = 1;
  f.move();
  expect([f.a.hp, f.b.forcedSwitch, f.e.volatile.protect, f.e.volatile.spikyShield]).toEqual([0, true, false, false]);
  Object.assign(f.e.volatile, { protect: true, spikyShield: true, endure: true, flinch: true });
  // A refused pick changes nothing.
  f.act({ type: 'switch', partyIdx: 0 });
  expect(f.e.volatile).toMatchObject({ protect: true, spikyShield: true, endure: true, flinch: true });
  f.act({ type: 'switch', partyIdx: 1 });
  expect(f.e.volatile).toMatchObject({ protect: false, spikyShield: false, endure: false, flinch: false });
  f.d.moves = make('143', ['splash']).moves;
  const { hp } = f.p.team[1];
  f.move();
  expect(f.d.hp).toBeLessThan(f.d.maxHp);
  expect(f.p.team[1].hp).toBe(hp);
});

test('유턴·볼트체인지·퀵턴으로 바꾸는 동안에는 턴이 끝나지 않아 상대의 풀죽음이 남는다', () => {
  for (const slug of ['u-turn', 'volt-switch', 'flip-turn']) {
    const f = fight([slug], ['tackle'], { bench: true });
    f.move();
    expect([f.b.forcedSwitch, Boolean(f.b.pivot?.foe)], slug).toEqual([true, true]);
    f.e.volatile.flinch = true; // King's Rock
    const { hp } = f.p.team[1];
    const res = f.act({ type: 'switch', partyIdx: 1 });
    expect(res.said, slug).toContain('풀이 죽어 움직일 수 없다');
    expect([f.p.team[1].hp, f.e.volatile.flinch, f.b.turn], slug).toEqual([hp, false, 2]);
  }
});

test('비장의무기: 나온 뒤에 다른 기술을 모두 써야 나가고, 교체하면 처음부터이며, 상대와 스피드 모드도 그 전에는 고르지 않는다', () => {
  const f = fight(['last-resort', 'splash', 'harden'], ['splash'], { bench: true });
  const failed = (i) => /비장의무기!\n하지만 실패했다/.test(f.move(i).said);
  expect(failed(0)).toBe(true);
  f.move(1);
  expect([failed(0), f.est('last-resort')]).toEqual([true, 0]);
  f.move(2);
  expect(f.est('last-resort')).toBeGreaterThan(0);
  const { hp } = f.d;
  expect(failed(0)).toBe(false);
  expect(f.d.hp).toBeLessThan(hp);
  f.act({ type: 'switch', partyIdx: 1 }); f.act({ type: 'switch', partyIdx: 0 });
  expect(f.b.playerSide.activeIdx).toBe(0);
  f.d.hp = f.d.maxHp;
  expect(failed(0)).toBe(true);
  // Alone, or called without being known, it always fails.
  expect(fight(['last-resort']).move().said).toContain('실패했다');
  const foe = fight(['splash'], ['last-resort', 'tackle'], { trainer: true, foes: [make('390', ['tackle'])] });
  expect(foe.move().events.find((x) => x.type === 'move' && x.side === 'enemy').value).toBe('tackle');
  expect(foe.est('last-resort', 'enemy')).toBeGreaterThan(foe.est('tackle', 'enemy'));
});

const lostBy = (m) => m.maxHp - m.hp;
/** The move the player really made this turn. */
const made = (res) => res.events.filter((e) => e.type === 'move' && e.side === 'player').map((e) => e.value).join();

test('난동·역린·꽃잎댄스·소란피기는 무효이거나 빗나가면 붙잡히지 않고, 맞으면 예전처럼 이어진다', () => {
  for (const [slug, foeKey] of [['outrage', '35'], ['thrash', '92'], ['petal-dance', '143'], ['uproar', '92']]) {
    const f = fight([slug, 'splash'], ['splash'], { key: '149', foeKey });
    if (slug === 'petal-dance') { f.p.stages.acc = -6; roll(0.95); }
    f.d.hp = f.d.maxHp = 9999;
    expect([made(f.move(0)), f.d.hp, f.p.volatile.lockedMove || null, f.p.volatile.confusion], slug).toEqual([slug, 9999, null, 0]);
    expect(made(f.move(1)), slug).toBe('splash');
    roll(0.5);
  }
  const hit = fight(['outrage', 'splash'], ['splash'], { key: '149' });
  hit.d.hp = hit.d.maxHp = 9999;
  expect([made(hit.move(0)), made(hit.move(1))]).toEqual(['outrage', 'outrage']);
  for (let i = 0; i < 3 && hit.p.volatile.lockedMove; i += 1) hit.move(1);
  expect([hit.p.volatile.lockedMove, hit.p.volatile.confusion > 0]).toEqual([null, true]);
});

test('야생이 가져간 내 도구는 잡아도 하나뿐이고, 야생이 처음 지닌 도구는 하나도 사라지지 않는다', () => {
  /** What everybody holds, and the bag, after the wild one was caught. */
  const after = (f) => {
    f.rs.bag['master-ball'] = 1;
    expect(f.act({ type: 'ball', itemSlug: 'master-ball' }).outcome).toBe('caught');
    const held = f.rs.party.map((m) => m.heldItem);
    for (const m of f.rs.party) for (const mark of ['borrowed', 'itemLent', 'consumedLent', 'battleOrigItem']) expect(m).not.toHaveProperty(mark);
    const bag = Object.entries(f.rs.bag).filter(([slug, n]) => n > 0 && !slug.endsWith('-ball')).flatMap(([slug, n]) => Array(n).fill(slug));
    return [...held, ...bag];
  };
  const start = (moves, foe, { mine = 'leftovers', theirs = null, foeAbility = null, bench = false } = {}) => {
    const f = fight(moves, foe, { bench });
    for (const m of [f.a, f.d]) m.hp = m.maxHp = 999;
    if (bench) f.p.team[1].heldItem = f.p.team[1].ability = null;
    f.a.heldItem = mine;
    f.d.heldItem = theirs;
    f.d.ability = foeAbility;
    return f;
  };
  const calm = (f) => { f.d.moves = make('143', ['splash']).moves; };
  const cases = {
    'Thief': [start(['splash'], ['thief']), [0], ['leftovers', null]],
    // What it swapped to us is ours for good, as everything taken from a wild one: with our own back in the hand it goes to the bag.
    'Trick for its own item': [start(['splash'], ['trick'], { theirs: 'oran-berry' }), [0], ['leftovers', null, 'oran-berry']],
    'Trick with empty hands': [start(['splash'], ['trick']), [0], ['leftovers', null]],
    'Pickpocket': [start(['tackle'], ['splash'], { foeAbility: 'pickpocket' }), [0], ['leftovers', null]],
    'Sticky Barb': [start(['splash'], ['tackle'], { mine: 'sticky-barb' }), [0], ['sticky-barb', null]],
    'Fling, then Pickup': [start(['fling'], ['splash'], { foeAbility: 'pickup' }), [0], ['leftovers', null]],
    'my own Trick': [start(['trick'], ['splash'], { theirs: 'oran-berry' }), [0], ['oran-berry', 'leftovers']],
  };
  for (const [name, [f, turns, want]] of Object.entries(cases)) {
    for (const i of turns) f.move(i);
    expect(after(f), name).toEqual(want);
  }
  // Stolen, then won back with Thief: in the hand again, not one more in the bag.
  const back = start(['splash', 'thief'], ['thief']);
  back.move(0);
  expect([back.a.heldItem, back.d.heldItem]).toEqual([null, 'leftovers']);
  calm(back);
  back.move(1);
  expect([back.a.heldItem, back.d.heldItem, back.b.loot || []]).toEqual(['leftovers', null, []]);
  expect(after(back)).toEqual(['leftovers', null]);
  // Won back by another one of the team: it still goes to its owner.
  const other = start(['splash'], ['thief'], { bench: true });
  other.p.team[1].moves = make('390', ['thief']).moves;
  other.move(0);
  calm(other);
  other.act({ type: 'switch', partyIdx: 1 });
  other.move(0);
  expect(other.p.team[1].heldItem).toBe('leftovers');
  expect(after(other)).toEqual(['leftovers', null, null]);
  // Swapped three times over.
  const thrice = start(['splash', 'trick'], ['trick'], { theirs: 'oran-berry' });
  thrice.move(0);
  calm(thrice);
  thrice.move(1);
  expect([thrice.a.heldItem, thrice.d.heldItem]).toEqual(['leftovers', 'oran-berry']);
  thrice.move(1);
  expect(after(thrice).filter(Boolean).sort()).toEqual(['leftovers', 'oran-berry']);
});

test('일격필살은 대타출동을 먼저 깨고, 길동무와 원한은 일격필살에도 통한다', () => {
  const sub = fight(['guillotine']);
  sub.e.volatile.substituteHp = 50;
  roll(0);
  sub.move();
  expect([sub.d.hp, sub.e.volatile.substituteHp]).toEqual([sub.d.maxHp, 0]);
  const bond = fight(['guillotine'], ['splash'], { bench: true });
  bond.e.volatile.destinyBond = true;
  bond.move();
  expect([bond.a.hp, bond.d.hp]).toEqual([0, 0]);
  const grudge = fight(['guillotine']);
  grudge.e.volatile.grudge = true;
  grudge.move();
  expect(grudge.a.moves[0].pp).toBe(0);
});

test('마지막 포켓몬끼리 함께 쓰러지면 누가 먼저 쓰러졌든 진다(원작의 무승부)', () => {
  const last = (moves, opts = {}) => {
    const f = fight(moves, ['splash'], { trainer: true, ...opts });
    f.rs.money = 1000;
    f.d.hp = 1;
    return f;
  };
  const both = (f) => [f.a.hp, f.d.hp, f.b.outcome, f.rs.money, f.rs.activeBattle];
  for (const [slug, set] of [['explosion', () => {}], ['brave-bird', (f) => { f.a.hp = 1; }], ['tackle', (f) => { f.a.hp = 1; f.a.heldItem = 'life-orb'; }],
    ['tackle', (f) => { f.e.volatile.destinyBond = true; }]]) {
    const f = last([slug]);
    set(f);
    const res = f.move();
    expect(both(f), slug).toEqual([0, 0, 'lose', 1000, null]);
    expect(res.events.filter((x) => x.type === 'faint').map((x) => x.side)).toEqual(['enemy', 'player']);
    expect(res.said).toContain('눈앞이 깜깜해졌다');
    expect(res.said).not.toContain('승부에서 이겼다');
  }
  // One more that can fight: the battle is won. A foe with one more: ours to lose, as ever.
  const bench = last(['explosion'], { bench: true });
  bench.move();
  expect([bench.a.hp, bench.b.outcome]).toEqual([0, 'win']);
  // The one that falls first at the end of a turn ends the battle: the other is not hurt any more.
  const poison = last(['splash']);
  Object.assign(poison.d, { status: 'psn' });
  Object.assign(poison.a, { status: 'brn', hp: 1 });
  poison.move();
  expect([poison.a.hp, poison.d.hp, poison.b.outcome]).toEqual([1, 0, 'win']);
});

test('스피드 모드: 마지막 포켓몬이면 함께 쓰러질 기술을 고르지 않는다', () => {
  const pick = (moves, set, bench = false) => {
    const f = fight(moves, ['splash'], { bench });
    f.d.hp = 1;
    set(f);
    return chooseSmartPlayerAction(db, f.b, f.rs).moveIdx;
  };
  expect(pick(['brave-bird', 'tackle'], (f) => { f.a.hp = f.a.maxHp; })).toBe(0); // recoil it lives through
  expect(pick(['explosion', 'tackle'], () => {})).toBe(1);
  const low = (f) => { f.a.hp = 1; f.d.hp = 30; f.d.stats.def = 400; };
  expect(pick(['brave-bird', 'tackle'], low)).toBe(1);
  expect(pick(['brave-bird'], low)).toBe(0); // nothing else to do
});

test('고스트가 아닌 포켓몬의 저주는 자신에게 쓰는 기술이다', () => {
  const self = (ability, prepare) => {
    const f = fight(['curse'], ['splash'], { foeKey: '197' });
    f.a.ability = ability;
    prepare(f);
    f.move();
    return [f.p.stages.atk, f.p.stages.def];
  };
  expect(self(null, (f) => { f.e.volatile.semiInvuln = 'sky'; f.e.volatile.charging = 'fly'; f.d.moves = make('143', ['fly']).moves; })).toEqual([1, 1]);
  expect(self('prankster', () => {})).toEqual([1, 1]);
  expect(self('prankster', (f) => { f.b.terrain = 'psychic'; f.b.terrainTurns = 5; })).toEqual([1, 1]);
  // A Ghost's one aims at the foe, and misses it up in the sky.
  const ghost = fight(['curse'], ['fly'], { key: '92' });
  Object.assign(ghost.e.volatile, { semiInvuln: 'sky', charging: 'fly' });
  ghost.move();
  expect(Boolean(ghost.e.volatile.curse)).toBe(false);
});

test('먼저 앙코르를 받으면 그 턴부터 고른 기술 대신 앙코르 받은 기술이 나가고, PP도 거기서 준다', () => {
  const f = fight(['tackle', 'growl'], ['encore'], { slow: true });
  f.p.volatile.lastMove = 'tackle';
  const [tackle, growl] = f.a.moves.map((m) => m.pp);
  expect(made(f.move(1))).toBe('tackle');
  expect(f.a.moves.map((m) => m.pp)).toEqual([tackle - 1, growl]);
});

test('틀깨기는 능력 하락을 막는 특성을 뚫고, 부풀린가슴은 원래대로 뚫는다', () => {
  for (const [slug, ability, stat] of [['growl', 'clear-body', 'atk'], ['growl', 'white-smoke', 'atk'], ['growl', 'hyper-cutter', 'atk'],
    ['sand-attack', 'keen-eye', 'acc'], ['sand-attack', 'illuminate', 'acc'], ['tail-whip', 'big-pecks', 'def']]) {
    const drop = (mine) => {
      const f = fight([slug]);
      f.a.ability = mine;
      f.d.ability = ability;
      f.move();
      return f.e.stages[stat];
    };
    expect([drop(null), drop('mold-breaker')], ability).toEqual([0, -1]);
  }
});

test('우리 포켓몬이 쓰러진 턴에도 날씨·독·남은 턴이 끝까지 가고, 내보낼 포켓몬은 그 뒤에 묻는다', () => {
  /** Ours falls to a Tackle; `foes` wait behind the poisoned opponent. */
  const fall = (opts = {}, prepare = () => {}) => {
    const f = fight(['splash'], ['tackle'], { slow: true, bench: true, trainer: true, ...opts });
    f.a.hp = 1;
    prepare(f);
    return { f, res: f.move() };
  };
  const ask = (res) => res.events.flatMap((e, i) => (e.prompt ? [i - res.events.length] : []));
  const sand = fall({}, (f) => {
    Object.assign(f.d, { status: 'tox', toxCounter: 1 });
    Object.assign(f.b, { weather: 'sand', weatherTurns: 3 });
    f.e.screens.reflect = 3;
  });
  const { maxHp } = sand.f.d;
  expect(lostBy(sand.f.d)).toBe(Math.floor(maxHp / 16) + Math.floor((maxHp * 2) / 16));
  expect([sand.f.b.weatherTurns, sand.f.e.screens.reflect, sand.f.b.forcedSwitch, sand.f.b.turn]).toEqual([2, 2, true, 2]);
  expect(ask(sand.res)).toEqual([-1]); // one question, and the last thing said
  expect(sand.res.events.filter((e) => e.type === 'faint')).toHaveLength(1);
  expect(sand.f.b.log.at(-1)).toBe(sand.res.events.at(-1).text);

  const poisoned = (f) => Object.assign(f.d, { status: 'psn', hp: 1 });
  const won = fall({}, poisoned);
  expect([won.res.outcome, won.f.b.forcedSwitch, ask(won.res)]).toEqual(['win', false, []]);
  const next = fall({ foes: [make('133', ['splash'])] }, poisoned);
  expect([next.res.outcome, next.f.e.activeIdx, next.f.b.forcedSwitch, ask(next.res)]).toEqual([null, 1, true, [-1]]);
  next.f.act({ type: 'switch', partyIdx: 1 });
  expect([next.f.b.forcedSwitch, next.f.p.activeIdx]).toEqual([false, 1]);
  expect(fall({ bench: false }, poisoned).res.outcome).toBe('lose');
  // The one that planted the seeds is gone: they take nothing.
  const seeds = fall({}, (f) => { f.e.volatile.leechSeed = true; });
  expect(lostBy(seeds.f.d)).toBe(0);
});

test('되돌려 보낸 막말내뱉기는 교체 예약을 남기지 않는다', () => {
  for (const how of ['magic-bounce', 'magic-coat']) {
    const f = fight(how === 'magic-coat' ? ['magic-coat', 'tackle'] : ['splash', 'tackle'], ['parting-shot'], { bench: true });
    if (how === 'magic-bounce') f.a.ability = how;
    f.move(0);
    expect([f.b.pivot ?? null, f.b.forcedSwitch, f.e.stages.atk], how).toEqual([null, false, -1]);
    f.d.moves = make('143', ['splash']).moves;
    f.move(1);
    expect([f.b.forcedSwitch, f.p.activeIdx, f.b.turn], how).toEqual([false, 0, 3]);
  }
});

test('버티기도 방어처럼 이어서 쓰면 실패하고, 연속 횟수를 방어와 함께 센다', () => {
  for (const moves of [['endure', 'endure'], ['protect', 'endure'], ['endure', 'protect']]) {
    const f = fight(moves, ['tackle']);
    f.a.hp = 1;
    expect(f.move(0).said, moves.join()).toContain(moves[0] === 'endure' ? '버티기 자세' : '방어 자세');
    expect(f.a.hp, moves.join()).toBe(1);
    expect(f.move(1).said, moves.join()).toContain('하지만 실패했다!'); // 1/3 against a roll of 0.5
    expect(f.a.hp, moves.join()).toBe(0);
  }
});

test('뿌리박기를 한 포켓몬은 교체할 수 없고, 포인트도 들지 않는다', () => {
  const f = fight(['ingrain'], ['splash'], { bench: true });
  f.move();
  const { turn } = f.b;
  const res = f.act({ type: 'switch', partyIdx: 1 });
  expect([res.turnCost, f.p.activeIdx, f.b.turn]).toEqual([0, 0, turn]);
  expect(res.said).toContain('붙잡혀 있어서 교체할 수 없다');
});

test('나올 때는 함정이 특성보다 먼저다: 함정에 쓰러지는 포켓몬은 위협하지 못한다', () => {
  const drop = (hp) => {
    const next = make('130', ['splash']);
    next.ability = 'intimidate';
    next.hp = Math.min(next.maxHp, hp);
    const f = fight(['tackle'], ['splash'], { trainer: true, foes: [next, make('143', ['splash'])] });
    f.e.hazards.stealthRock = true;
    f.d.hp = 1;
    f.move();
    return [next.hp > 0, f.p.stages.atk];
  };
  expect([drop(1), drop(999)]).toEqual([[false, 0], [true, -1]]);
});

test('혼란으로 자신을 때리는 데미지는 공격·방어의 능력 변화를 따른다', () => {
  const hit = (stages) => {
    const f = fight(['tackle'], ['splash']);
    f.a.hp = f.a.maxHp = 999;
    f.p.volatile.confusion = 3;
    Object.assign(f.p.stages, stages);
    roll(0.1);
    expect(f.move().said).toContain('자신을 공격했다');
    roll(0.5);
    return lostBy(f.a);
  };
  const plain = hit({});
  expect(hit({ atk: 6 }) / plain).toBeGreaterThan(3);
  expect(hit({ atk: -6 }) / plain).toBeLessThan(0.45);
  expect(hit({ def: 6 }) / plain).toBeLessThan(0.45);
});

test('쾌청에서는 얼어붙지 않는다', () => {
  const after = (weather) => {
    const f = fight(['ice-beam']);
    Object.assign(f.b, { weather, weatherTurns: 5 });
    roll(0);
    const { said } = f.move(); // the same roll thaws it again in its own turn
    roll(0.5);
    return /얼어붙었다/.test(said);
  };
  expect([after('sun'), after(null)]).toEqual([false, true]);
});

test('앙코르 받은 기술이 도발로 막히면 발버둥치고, 방어에 막힌 역린은 그 자리에서 풀린다', () => {
  const f = fight(['growl', 'tackle']);
  Object.assign(f.p.volatile, { encore: 3, encoreMove: 'growl', taunt: 3 });
  expect(made(f.move(0))).toBe('struggle');
  // The trainer's Pokémon, too.
  const g = fight(['splash'], ['growl', 'tackle'], { trainer: true });
  Object.assign(g.e.volatile, { encore: 3, encoreMove: 'growl', taunt: 3 });
  expect(g.move(0).events.find((e) => e.type === 'move' && e.side === 'enemy').value).toBe('struggle');

  const lock = fight(['outrage', 'splash'], ['splash'], { key: '149' });
  lock.d.hp = lock.d.maxHp = 9999;
  lock.move(0);
  expect(lock.p.volatile.lockedMove?.slug || lock.p.volatile.lockedMove).toBeTruthy();
  lock.d.moves = make('143', ['protect']).moves;
  expect(lock.move(0).said).toContain('공격을 막아냈다');
  expect(lock.p.volatile.lockedMove || null).toBeNull();
});

test('희망사항은 독 데미지보다 먼저 이루어진다', () => {
  const f = fight(['splash']);
  Object.assign(f.a, { hp: 5, status: 'tox', toxCounter: 3 });
  f.p.wish = { turns: 1, amount: 60, from: '이브이' };
  const res = f.move();
  expect(res.said).toContain('희망사항이 이루어졌다');
  expect([res.outcome, f.a.hp > 5, f.p.wish]).toEqual([null, true, null]);
});

test('교체로 나온 포켓몬이 함정에 쓰러지거나 따라가때리기에 쓰러져도 턴 끝은 온다', () => {
  const end = (foe, prepare) => {
    const f = fight(['splash'], foe, { bench: true, trainer: true });
    Object.assign(f.b, { weather: 'sand', weatherTurns: 5 });
    f.e.screens.reflect = 5;
    prepare(f);
    const res = f.act({ type: 'switch', partyIdx: 1 });
    expect(res.events.filter((e) => e.prompt)).toHaveLength(1);
    expect(res.events.at(-1).prompt).toBe(true);
    return [f.b.weatherTurns, f.e.screens.reflect, f.b.turn, f.b.forcedSwitch, lostBy(f.d) > 0, res.turnCost];
  };
  const stones = (f) => { f.p.hazards.stealthRock = true; f.p.team[1].hp = 1; f.rs.party.push(make('143', ['splash'])); f.p.team.push(make('143', ['splash'])); };
  expect(end(['splash'], stones)).toEqual([4, 4, 2, true, true, 1]);
  expect(end(['pursuit'], (f) => { f.a.hp = 1; })).toEqual([4, 4, 2, true, true, 1]);
});

test('새로 나온 상대는 지난 턴의 날씨와 미래예지를 맞지 않는다', () => {
  for (const askSwitch of [false, true]) {
    const next = make('133', ['splash']);
    const f = fight(['tackle'], ['splash'], { bench: true, trainer: true, foes: [next] });
    f.d.hp = 1;
    Object.assign(f.b, { weather: 'sand', weatherTurns: 5 });
    stepBattle(db, f.b, { type: 'move', moveIdx: 0 }, f.rs, { askSwitch });
    expect(Boolean(f.b.askSwitch), String(askSwitch)).toBe(askSwitch);
    if (askSwitch) stepBattle(db, f.b, { type: 'stay' }, f.rs, { askSwitch });
    expect([f.e.activeIdx, lostBy(next), f.b.weatherTurns, f.b.turn, f.b.nextFoe ?? null], String(askSwitch)).toEqual([1, 0, 4, 2, null]);
    // For the trainer's choice it is not the first turn of the battle's lead (at 0 it plays far more status moves).
    if (!askSwitch) expect(f.e.volatile.turnsActive).toBe(1);
  }
  const seer = fight(['future-sight', 'splash', 'tackle'], ['splash'], { trainer: true, foes: [make('133', ['splash'])] });
  seer.d.hp = seer.d.maxHp = 999;
  seer.move(0); seer.move(1);
  seer.d.hp = 1;
  seer.move(2);
  expect([seer.e.activeIdx, lostBy(seer.e.team[1])]).toEqual([1, 0]);
});

/** A trainer of `role` sends out a Snorlax that can do nothing to our Gastly: what it does over a turn. */
const stuck = (role, { foe = ['body-slam', 'hyper-beam'], bench = [make('359', ['bite'])], prepare = () => {} } = {}) => {
  const f = fight(['splash'], foe, { key: '92', trainer: true, foes: bench });
  f.b.enemyTrainer.role = role;
  f.a.hp = f.a.maxHp = 999;
  prepare(f);
  f.move();
  return f.e.activeIdx;
};

test('관장·사천왕·챔피언은 공격이 하나도 안 통하면 때릴 수 있는 포켓몬으로 바꾸고, 일반 트레이너는 그대로 싸운다', () => {
  expect(['leader', 'elite_four', 'champion', undefined, 'rival'].map((role) => stuck(role))).toEqual([1, 1, 1, 0, 1]); // the rival is past Lv.40
  expect(stuck('rival', { prepare: (f) => f.e.team.forEach((m) => { m.level = 30; }) })).toBe(0);
  // Never for one that could not hurt us either; the one behind it can.
  expect(stuck('champion', { bench: [make('133', ['tackle'])] })).toBe(0);
  expect(stuck('champion', { bench: [make('133', ['tackle']), make('359', ['bite'])] })).toBe(2);
  // Something that works is enough to stay, an ability counts, and its switches still run out.
  expect(stuck('champion', { foe: ['body-slam', 'crunch'] })).toBe(0);
  expect(stuck('champion', { foe: ['earthquake'], prepare: (f) => { f.a.ability = 'levitate'; } })).toBe(1);
  expect(stuck('champion', { prepare: (f) => { f.b.enemySwitches = 3; } })).toBe(0);
  expect(stuck('champion', { prepare: (f) => { f.e.volatile.cantEscape = true; } })).toBe(0);
});

test('강한 트레이너는 멸망의노래로 쓰러지기 바로 전에 교체한다', () => {
  const at = (role, perish) => stuck(role, { foe: ['crunch'], prepare: (f) => { f.e.volatile.perish = perish; } });
  expect([at('champion', 1), at('leader', 1), at('champion', 3), at(undefined, 1)]).toEqual([1, 1, 0, 1]);
  const f = fight(['splash'], ['crunch'], { trainer: true, foes: [make('359', ['bite'])] });
  f.b.enemyTrainer.role = 'champion';
  f.a.hp = f.a.maxHp = 999;
  f.e.volatile.perish = 1;
  f.move();
  expect([f.e.activeIdx, f.d.hp > 0]).toEqual([1, true]);
  // An ordinary trainer lets it fall.
  const plain = fight(['splash'], ['crunch'], { trainer: true, foes: [make('359', ['bite'])] });
  plain.e.volatile.perish = 1;
  plain.move();
  expect([plain.e.activeIdx, plain.d.hp]).toEqual([1, 0]);
});

test('배틀 중에 메뉴로 지닌 도구를 바꿔도 도구는 늘지도 사라지지도 않는다', () => {
  const total = (f) => {
    const all = {};
    const add = (slug, n = 1) => { if (slug && n > 0 && !slug.endsWith('-ball')) all[slug] = (all[slug] || 0) + n; };
    f.rs.party.forEach((m) => add(m.heldItem));
    Object.entries(f.rs.bag).forEach(([slug, n]) => add(slug, n));
    return all;
  };
  /** The party menu: the item in the hand goes to the bag, the new one comes out of it, and the battle is told. */
  const menu = (f, idx, slug) => {
    const mon = f.rs.party[idx];
    if (mon.heldItem) f.rs.bag[mon.heldItem] = (f.rs.bag[mon.heldItem] || 0) + 1;
    if (slug) f.rs.bag[slug] -= 1;
    mon.heldItem = slug;
    sync(f);
  };
  /** What `afterRosterChange` does with every one of the team. */
  const sync = (f) => f.p.team.forEach((copy) => regiveItem(f.b, copy, f.rs.party.find((m) => m.uid === copy.uid).heldItem ?? null));
  const start = (moves, foe, theirs = null, opts = {}) => {
    const f = fight(moves, foe, { bench: true, ...opts });
    for (const m of [f.a, f.d]) m.hp = m.maxHp = 999;
    f.a.heldItem = f.rs.party[0].heldItem = 'charcoal';
    f.p.team[1].heldItem = f.rs.party[1].heldItem = null;
    f.d.heldItem = theirs;
    f.rs.bag = { nugget: 1, 'master-ball': 1 };
    return f;
  };
  const caught = (f) => { expect(f.act({ type: 'ball', itemSlug: 'master-ball' }).outcome).toBe('caught'); return total(f); };
  const calm = (f) => { f.d.moves = make('143', ['splash']).moves; };

  // Stolen, then another item in its place: the old one is in the bag already, the thief brings no second one.
  const taken = start(['splash'], ['thief']);
  taken.move();
  expect([taken.d.heldItem, itemAfterBattle(taken.a), taken.rs.party[0].heldItem]).toEqual(['charcoal', 'charcoal', 'charcoal']);
  calm(taken);
  menu(taken, 0, 'nugget');
  expect(taken.a.heldItem).toBe('nugget');
  expect(caught(taken)).toEqual({ charcoal: 1, nugget: 1 });

  // The new one is stolen, too.
  const twice = start(['splash'], ['trick'], 'leftovers');
  twice.move();
  calm(twice);
  menu(twice, 0, 'nugget');
  twice.d.moves = make('143', ['trick']).moves;
  twice.move();
  expect(caught(twice)).toEqual({ charcoal: 1, nugget: 1, leftovers: 1 });

  // Another one of ours holds what it won back; it is given an item of its own, and one that only gets a new name keeps what it has.
  const back = start(['splash'], ['thief']);
  back.p.team[1].moves = make('390', ['thief']).moves;
  back.move();
  calm(back);
  back.act({ type: 'switch', partyIdx: 1 });
  back.move();
  sync(back);
  expect(back.p.team[1].heldItem).toBe('charcoal');
  menu(back, 1, 'nugget');
  expect(caught(back)).toEqual({ charcoal: 1, nugget: 1 });

  // A trainer's item never stays with us, whatever the menu does.
  const theirs = start(['thief', 'splash'], ['splash'], 'leftovers', { trainer: true });
  theirs.a.heldItem = theirs.rs.party[0].heldItem = null;
  theirs.move(0);
  expect(theirs.a.heldItem).toBe('leftovers');
  sync(theirs);
  expect(theirs.rs.party[0].heldItem).toBeNull();
  menu(theirs, 0, 'nugget');
  theirs.d.hp = 1;
  theirs.move(0);
  expect([theirs.b.outcome, total(theirs)]).toEqual(['win', { nugget: 1 }]);
});

test('배틀이 열리자마자 먹은 열매는 첫 턴 전에도 파티에 남아 있지 않다', () => {
  const start = (heldItem, hp) => {
    const mon = Object.assign(make('143', ['splash']), { ability: null, heldItem, hp });
    const rs = { party: [mon], bag: {} };
    return { rs, b: createBattle(db, { kind: 'wild', wildMon: make('133', ['splash']), regionState: rs }) };
  };
  const { rs, b } = start('sitrus-berry', 20);
  const [mon] = b.playerSide.team;
  expect([mon.heldItem, rs.party[0].heldItem]).toEqual([null, null]);
  expect(mon.hp).toBeGreaterThan(20);
  expect(rs.party[0].hp).toBe(mon.hp);
  // Not hungry, or an item that is not eaten: it stays.
  expect(start('sitrus-berry', 200).rs.party[0].heldItem).toBe('sitrus-berry');
  expect(start('charcoal', 20).rs.party[0]).toMatchObject({ heldItem: 'charcoal', hp: 20 });
});

test('화면: 도둑맞은 뒤 파티 메뉴에서 다른 도구를 지니게 하고 잡아도, 도구는 하나씩이다', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`http://127.0.0.1:${process.env.PK_PORT || '4173'}/v2/games/pokemon/data/regions.json`);
  await page.addStyleTag({ url: '/v2/style.css' });
  await page.evaluate(async () => {
    window.__pkFastAnim = true;
    document.body.innerHTML = '<div class="game-host"></div><div id="toast" hidden></div>';
    const root = '/v2/games/pokemon/';
    const { mount } = await import(`${root}main.mjs`);
    await mount(document.querySelector('.game-host'), { store: { key: 'dc-game:pokemon:menu-item-test', set() {} }, points: { balance: () => 5000, spend: () => true } });
    const [{ createMon: create }, { createBattle: start }] = await Promise.all([import(`${root}engine/pokemon.mjs`), import(`${root}engine/battle.mjs`)]);
    const debug = window.__pkDebug;
    const data = debug.getDb();
    const save = debug.getState();
    const mon = (key, level, moves, more) => Object.assign(create(data, key, level, { shiny: false, moves }), { ability: null, heldItem: null }, more);
    const rs = save.regions.sinnoh;
    Object.assign(save, { currentRegion: 'sinnoh', speedMode: false });
    Object.assign(rs, { started: true, starterKey: '390', starterSlug: 'chimchar', stageId: 'ch02_route_203', stageProgress: { dialogueIdx: 100, trainerIdx: 100, bossDone: true, rivalDone: true },
      bag: { nugget: 1, 'master-ball': 1 }, party: [mon('143', 60, ['splash'], { heldItem: 'charcoal' }), mon('392', 60, ['tackle'])] });
    rs.activeBattle = start(data, { kind: 'wild', stageId: rs.stageId, wildMon: mon('133', 20, ['thief']), regionState: rs });
    await debug.setState(save);
  });
  const region = () => page.evaluate(() => window.__pkDebug.getState().regions.sinnoh);
  const shot = async (name) => { if (process.env.PK_SHOTS_DIR) await page.screenshot({ path: `${process.env.PK_SHOTS_DIR}/${name}.png` }); };
  const controls = page.locator('.pk-controls-slot');
  await controls.locator('.pk-cmd-fight').click();
  await controls.locator('button', { hasText: '튀어오르기' }).click();
  await expect.poll(async () => (await region()).activeBattle.enemySide.team[0].heldItem).toBe('charcoal');
  await expect(controls.locator('.pk-cmd-bag')).toBeEnabled();

  await openFromMenu(page, 'party');
  const party = page.locator('[data-pk-modal="party"]');
  await party.locator('.pk-party-card').first().click();
  await party.locator('[data-pk-party-cmd="item"]').click();
  await page.locator('.pk-pkd-layer [data-pk-detail-give="nugget"]').click();
  await page.locator('[data-pk-swap="yes"]').click();
  await expect.poll(async () => (await region()).party[0].heldItem).toBe('nugget');
  await page.keyboard.press('Escape');
  await expect(page.locator('.pk-pkd-layer')).toHaveCount(0);
  await shot('menu-item-party');
  const told = await region();
  expect([told.activeBattle.playerSide.team[0].heldItem, told.bag.charcoal, told.bag.nugget ?? 0]).toEqual(['nugget', 1, 0]);
  await party.locator('.pk-ptp-end').click();
  await expect(party).toHaveCount(0);

  await controls.locator('.pk-cmd-bag').click();
  await controls.locator('[data-pk-battle-pocket="balls"]').click();
  await controls.locator('[data-pk-battle-item="master-ball"]').click();
  await pressAway(controls.locator('[data-pk-bag-use="master-ball"]'));
  await expect.poll(async () => (await region()).party.length).toBe(3);
  const after = await region();
  expect(after.party.map((m) => m.heldItem)).toEqual(['nugget', null, null]);
  expect([after.bag.charcoal, after.bag.nugget ?? 0]).toEqual([1, 0]);
  expect(errors).toEqual([]);
});

test('도구의 주인을 적기 전에 저장한 배틀도 이어서 하면 도구가 하나씩 돌아온다', () => {
  const f = fight(['splash'], ['splash']);
  // Trick, as the game wrote it down until release 469.
  Object.assign(f.a, { heldItem: 'oran-berry', battleOrigItem: 'leftovers' });
  Object.assign(f.d, { heldItem: 'leftovers', borrowed: { own: null, item: 'leftovers' } });
  delete f.b.loans;
  f.rs.bag = { 'master-ball': 1 };
  expect(f.act({ type: 'ball', itemSlug: 'master-ball' }).outcome).toBe('caught');
  expect([f.rs.party.map((m) => m.heldItem), f.rs.bag['oran-berry'], f.rs.party[1].borrowed]).toEqual([['leftovers', null], 1, undefined]);
});

test('트레이너의 열매를 주워도 배틀이 끝나면 내 것이 되지 않는다', () => {
  const f = fight(['tackle', 'splash'], ['splash'], { trainer: true });
  f.a.ability = 'pickup';
  Object.assign(f.d, { heldItem: 'sitrus-berry', hp: Math.floor(f.d.maxHp / 2) + 1 });
  f.move(0);
  expect(f.a.heldItem).toBe('sitrus-berry');
  f.d.hp = 1;
  f.move(0);
  expect([f.b.outcome, f.rs.party[0].heldItem, f.rs.bag['sitrus-berry'] ?? 0]).toEqual(['win', null, 0]);
});

test('맹독 피해는 다음 배틀에서 다시 1/16부터 센다', () => {
  const f = fight(['splash'], ['splash']);
  f.a.status = 'tox';
  f.move(0);
  f.move(0);
  expect(f.a.toxCounter).toBe(2);
  const next = createBattle(db, { kind: 'wild', wildMon: make('143', ['splash']), regionState: { party: [f.a], bag: {} } });
  expect(next.playerSide.team[0]).toMatchObject({ status: 'tox', toxCounter: 0 });
});

test('조이는 기술은 4~5번, 끈기갈고리손톱을 지니면 7번 피해를 준다', () => {
  const hits = (item, r) => {
    const f = fight(['fire-spin', 'splash'], ['splash']);
    f.a.heldItem = item;
    f.d.maxHp = f.d.hp = 9999;
    roll(r);
    let n = 0;
    for (let i = 0; i < 9; i++) n += (f.move(i ? 1 : 0).said.match(/회오리불꽃의 피해를 입었다/g) || []).length;
    return n;
  };
  expect([hits(null, 0.3), hits(null, 0.7), hits('grip-claw', 0.3)]).toEqual([4, 5, 7]);
});

test('울부짖기와 드래곤테일은 나보다 레벨이 높은 야생 포켓몬을 쫓아내지 못한다', () => {
  for (const [level, outcome] of [[51, null], [50, 'ran']]) {
    for (const slug of ['roar', 'dragon-tail']) {
      const f = fight([slug], ['splash']);
      Object.assign(f.d, { level, hp: 9999, maxHp: 9999 });
      const res = f.move(0);
      expect(f.b.outcome ?? null, `${slug} ${level}`).toBe(outcome);
      if (slug === 'roar' && !outcome) expect(res.said).toContain('실패했다');
      if (slug === 'dragon-tail') expect(f.d.hp).toBeLessThan(9999);
    }
  }
});

test('흉내내기는 방어처럼 흉내낼 수 없는 기술을 따라 하지 않는다', () => {
  const f = fight(['copycat'], ['protect'], { slow: true });
  expect(f.move(0).said).toContain('실패했다');
  const ok = fight(['copycat'], ['tackle'], { slow: true });
  const before = ok.d.hp;
  ok.move(0);
  expect(ok.d.hp).toBeLessThan(before);
});

test('얼었을 때 불꽃 기술이라고 다 녹지는 않고, 화염자동차처럼 녹이는 기술만 녹는다', () => {
  for (const [slug, status] of [['ember', 'frz'], ['flame-wheel', null]]) {
    const f = fight([slug], ['splash']);
    f.a.status = 'frz';
    f.move(0);
    expect(f.a.status, slug).toBe(status);
  }
});

test('록온은 노린 상대가 바뀌면 풀린다', () => {
  const f = fight(['lock-on'], ['u-turn'], { trainer: true, foes: [make('390', ['splash'])] });
  f.move(0);
  expect([f.e.activeIdx, f.p.volatile.lockOn]).toEqual([1, 0]);
  const stays = fight(['lock-on'], ['splash'], { trainer: true, foes: [make('390', ['splash'])] });
  stays.move(0);
  expect(stays.p.volatile.lockOn).toBeGreaterThan(0);
});

test('프레셔는 자기편에게 쓰는 기술의 PP를 더 깎지 않는다', () => {
  const spent = (slug) => {
    const f = fight([slug], ['splash']);
    f.d.ability = 'pressure';
    const { pp } = f.a.moves[0];
    f.move(0);
    return pp - f.a.moves[0].pp;
  };
  expect(['reflect', 'swords-dance', 'aromatherapy', 'tackle', 'stealth-rock', 'rain-dance', 'imprison'].map(spent)).toEqual([1, 1, 1, 2, 2, 2, 2]);
});

test('해감액은 꿈먹기와 힘흡수에도 되갚는다', () => {
  for (const slug of ['dream-eater', 'strength-sap', 'giga-drain']) {
    const f = fight([slug], ['splash']);
    Object.assign(f.d, { ability: 'liquid-ooze', status: 'slp', sleepTurns: 5 });
    f.a.hp = f.a.maxHp - 1;
    expect(f.move(0).said, slug).toContain('해감액');
    expect(f.a.hp, slug).toBeLessThan(f.a.maxHp - 1);
  }
});

test('기습은 반동으로 쉬는 상대에게 실패한다', () => {
  const f = fight(['splash', 'sucker-punch'], ['hyper-beam']);
  f.a.hp = f.a.maxHp = 9999;
  f.move(0);
  expect(f.e.volatile.recharge).toBe(true);
  expect(f.move(1).said).toContain('실패했다');
});

test('땅속과 물속에서는 모래바람과 싸라기눈을 맞지 않고, 하늘에서는 맞는다', () => {
  for (const weather of ['sand', 'hail']) {
    for (const [slug, hurt] of [['dig', false], ['dive', false], ['fly', true]]) {
      const f = fight([slug], ['splash']);
      Object.assign(f.b, { weather, weatherTurns: 5 });
      f.move(0);
      expect(f.a.hp < f.a.maxHp, `${weather} ${slug}`).toBe(hurt);
    }
  }
});

test('사이코쇼크는 방어로 받으므로 설경의 얼음 타입에게 약해지고, 모래바람의 바위 타입에게는 그대로다', () => {
  const f = fight(['psyshock', 'psychic'], ['splash'], { foeKey: '139' });
  const [shock, mind] = [f.dmg('psyshock'), f.dmg('psychic')];
  f.b.weather = 'sand';
  expect(f.dmg('psyshock')).toBe(shock);
  boosted(mind, f.dmg('psychic'), 1.5);
  const ice = fight(['psyshock', 'psychic'], ['splash'], { foeKey: '364' });
  const before = [ice.dmg('psyshock'), ice.dmg('psychic')];
  ice.b.weather = 'snow';
  boosted(before[0], ice.dmg('psyshock'), 1.5);
  expect(ice.dmg('psychic')).toBe(before[1]);
});

test('노말스킨은 스스로 타입이 정해지는 기술을 더 세게 하지 않는다', () => {
  const f = fight(['tackle'], ['splash']);
  const before = [f.dmg('tackle'), f.dmg('judgment')];
  f.a.ability = 'normalize';
  boosted(f.dmg('tackle'), before[0], 1.2);
  expect(f.dmg('judgment')).toBe(before[1]);
});

test('테크니션은 날씨로 반이 된 솔라빔을 돕지 않고, 천진은 속임수에도 자기 공격 변화를 무시한다', () => {
  const f = fight(['tackle'], ['splash']);
  f.b.weather = 'sand';
  const beam = f.dmg('solar-beam');
  const play = f.dmg('foul-play');
  f.a.ability = 'technician';
  expect(f.dmg('solar-beam')).toBe(beam);
  f.e.stages.atk = 2;
  twice(f.dmg('foul-play'), play);
  f.d.ability = 'unaware';
  expect(f.dmg('foul-play')).toBe(play);
});

test('턴 끝: 날씨는 끝나는 턴에는 아프지 않아 모래바람은 네 번만 피해를 준다', () => {
  const f = fight(['sandstorm', 'splash'], ['splash']);
  f.d.maxHp = f.d.hp = 1600;
  const said = Array.from({ length: 6 }, (_, i) => f.move(i ? 1 : 0).said);
  expect(said.map((t) => /모래바람에 피해/.test(t))).toEqual([true, true, true, true, false, false]);
  expect(said[4]).toContain('모래바람이');
  expect(f.d.hp).toBe(1200);
});

test('턴 끝: 효과마다 빠른 쪽부터, 씨뿌리기는 독보다 먼저, 아쿠아링과 뿌리박기는 따로 회복한다', () => {
  for (const slow of [false, true]) {
    const f = fight(['splash'], ['splash'], { slow });
    f.a.status = f.d.status = 'psn';
    const { events } = f.move(0);
    expect(events.filter((e) => e.type === 'damage').map((e) => e.side)).toEqual(slow ? ['enemy', 'player'] : ['player', 'enemy']);
  }
  const f = fight(['splash'], ['splash']);
  Object.assign(f.a, { status: 'brn', maxHp: 160, hp: 160 });
  Object.assign(f.d, { maxHp: 800, hp: 800 });
  f.e.volatile.leechSeed = true;
  f.move(0);
  expect(f.a.hp).toBe(150); // full when the seed heals it, then burned
  f.a.status = null;
  f.e.volatile.leechSeed = false;
  Object.assign(f.p.volatile, { aquaRing: true, ingrain: true });
  f.a.hp = 100;
  f.move(0);
  expect(f.a.hp).toBe(120);
});

test('턴 끝: 상대의 마지막 포켓몬이 먼저 쓰러지면 내 독은 더 돌지 않는다', () => {
  const f = fight(['splash'], ['splash'], { slow: true });
  f.a.status = f.d.status = 'psn';
  f.a.hp = f.d.hp = 1;
  expect(f.move(0).outcome).toBe('win');
  expect(f.a.hp).toBe(1);
});

/* ------------------------------------------------------------------ the 28 moves of the fifth generation */

const SPLASH = ['splash'];
/** The stat stages of both after one use. Every chance comes true. */
const after = (slug, foe, opts) => { const f = fight([slug], foe, opts); roll(0.01); f.move(); return f; };
/** As many HP as it takes to see every hit to its end. */
const tough = (f) => { for (const m of [f.a, f.d]) { m.maxHp = 9999; m.hp = 9999; } return f; };
const GEN5 = {
  telekinesis() {
    const f = fight(['telekinesis', 'earthquake', 'hydro-pump', 'splash']);
    const ground = f.dmg('earthquake');
    expect(ground).toBeGreaterThan(0);
    f.move();
    expect(f.dmg('earthquake')).toBe(0);
    tough(f);
    roll(0.95); // Hydro Pump (80) misses at this roll, except someone who hangs in the air
    f.move(2);
    expect(f.d.hp).toBeLessThan(9999);
    roll(0.5);
    f.move(3);
    expect(f.dmg('earthquake')).toBe(ground); // three turns, and down it comes
  },
  'flame-burst'() {
    const f = fight(['flame-burst']);
    const same = { ...db.moves['flame-burst'], slug: 'ember' };
    expect(f.dmg('flame-burst')).toBe(computeDamage(db, f.b, 'player', same, { fixedRandom: 1 }).damage); // one against one: an ordinary attack of 70
    f.move();
    expect(f.d.hp).toBeLessThan(f.d.maxHp);
  },
  synchronoise() {
    const no = fight(['synchronoise'], SPLASH, { key: '150', foeKey: '9' });
    expect([no.move().said.includes('효과가 없는 것 같다…'), no.d.hp, no.est('synchronoise')]).toEqual([true, no.d.maxHp, 0]);
    const yes = fight(['synchronoise'], SPLASH, { key: '133', foeKey: '143' }); // Normal and Normal
    yes.move();
    expect(yes.d.hp).toBeLessThan(yes.d.maxHp);
    const soaked = fight(['soak', 'synchronoise'], SPLASH, { key: '9', foeKey: '143' });
    expect(soaked.est('synchronoise')).toBe(0);
    soaked.move();
    soaked.move(1);
    expect(soaked.d.hp).toBeLessThan(soaked.d.maxHp); // both are Water now
  },
  'simple-beam'() {
    const f = fight(['simple-beam'], ['swords-dance']);
    f.d.ability = 'intimidate';
    f.move();
    expect([f.d.ability, f.e.stages.atk]).toEqual(['simple', 4]);
    for (const ability of ['simple', 'truant', 'multitype', 'zen-mode']) {
      const g = fight(['simple-beam']);
      g.d.ability = ability;
      expect([g.move().said.includes('실패했다'), g.d.ability], ability).toEqual([true, ability]);
    }
    const back = fight(SPLASH, ['simple-beam'], { bench: true });
    back.a.ability = 'run-away';
    back.move();
    expect(back.a.ability).toBe('simple');
    back.act({ type: 'switch', partyIdx: 1 });
    expect(back.a.ability).toBe('run-away');
  },
  'chip-away'() {
    const f = fight(['chip-away', 'tackle']);
    const [plain, tackle] = [f.dmg('chip-away'), f.dmg('tackle')];
    f.e.stages.def = 6; f.e.stages.eva = 6;
    expect(f.dmg('chip-away')).toBe(plain);
    expect(f.dmg('tackle')).toBeLessThan(tackle);
    roll(0.9);
    f.move();
    expect(f.d.hp).toBeLessThan(f.d.maxHp); // and it does not miss someone who dodges
  },
  'sky-drop'() {
    const f = fight(['sky-drop', 'tackle'], ['tackle'], { foeKey: '133' });
    const up = f.move();
    expect(up.said).toContain('상공으로 데려갔다!');
    expect(up.said).toContain('하늘에 붙잡혀 움직일 수 없다!');
    expect([f.a.hp, f.d.hp, f.e.volatile.lifted]).toEqual([f.a.maxHp, f.d.maxHp, true]);
    f.b = Object.assign(f.b, JSON.parse(JSON.stringify(f.b))); // a reload in the middle of the air
    const down = f.move(1);
    expect(down.said).toContain('프리폴!');
    expect(down.events.filter((e) => e.type === 'move').map((e) => e.side)).toEqual(['player']); // the one that fell has no turn of its own, not even to struggle
    expect([f.b.enemySide.volatile.lifted, f.b.enemySide.team[0].hp < f.d.maxHp]).toEqual([undefined, true]);
    // 199.9 kg can be carried, 200 kg can not.
    for (const [kg, ok] of [[199.9, true], [200, false]]) {
      const heavy = { ...db, pokedex: { ...db.pokedex, species: { ...db.pokedex.species, 143: { ...db.pokedex.species[143], weightKg: kg } } } };
      const rs = { party: [make('133', ['sky-drop'])], bag: {} };
      const b = createBattle(heavy, { kind: 'wild', wildMon: make('143', SPLASH), regionState: rs });
      b.playerSide.team[0].stats.spe = 200;
      const said = stepBattle(heavy, b, { type: 'move', moveIdx: 0 }, rs).events.map((e) => e.text).join('\n');
      expect([said.includes('상공으로 데려갔다!'), said.includes('하지만 실패했다!')], String(kg)).toEqual([ok, !ok]);
      expect(estimateMoveDamage(heavy, b, 'player', db.moves['sky-drop']).damage > 0, String(kg)).toBe(ok);
    }
    // Nothing that flies is hurt, and under gravity nobody takes off.
    const bird = fight(['sky-drop'], SPLASH, { foeKey: '18' });
    bird.move(); bird.move();
    expect([bird.d.hp, bird.est('sky-drop')]).toEqual([bird.d.maxHp, 0]);
    const low = fight(['sky-drop', 'tackle'], SPLASH, { foeKey: '133' });
    low.b.gravityTurns = 5;
    expect([low.move().events[0].invalid, low.e.volatile.lifted, low.b.turn]).toEqual([true, undefined, 1]);
  },
  'shift-gear'() {
    const f = fight(['shift-gear']);
    f.move();
    expect([f.p.stages.atk, f.p.stages.spe]).toEqual([1, 2]);
  },
  'circle-throw'() {
    const wild = fight(['circle-throw']);
    const end = wild.move();
    expect([wild.d.hp < wild.d.maxHp, Boolean(end.outcome || wild.b.outcome)]).toEqual([true, true]);
    const team = fight(['circle-throw'], ['tackle'], { trainer: true, foes: [make('390', ['tackle'])] });
    const res = team.move();
    expect(res.events.filter((e) => e.type === 'move').map((e) => e.side)).toEqual(['enemy', 'player']); // −6: always last
    expect(team.e.activeIdx).toBe(1);
  },
  bestow() {
    const f = fight(['bestow', 'growl'], SPLASH, { trainer: true });
    f.a.heldItem = 'choice-band';
    f.move();
    expect([f.a.heldItem, f.d.heldItem, itemAfterBattle(f.a)]).toEqual([null, 'choice-band', 'choice-band']); // lent for the battle
    expect(f.move(1).said).toContain('울음소리!'); // whoever gave the band away is free to choose again
    const full = fight(['bestow']);
    full.a.heldItem = 'leftovers'; full.d.heldItem = 'nugget';
    expect([full.move().said.includes('실패했다'), full.a.heldItem]).toEqual([true, 'leftovers']);
    expect(fight(['bestow']).move().said).toContain('실패했다'); // nothing to give
  },
  'heart-stamp'() {
    const f = after('heart-stamp', ['tackle']);
    expect([f.a.hp, f.d.hp < f.d.maxHp]).toEqual([f.a.maxHp, true]); // flinched
  },
  'horn-leech'() {
    const healed = (item, ability) => {
      const f = tough(fight(['horn-leech']));
      f.a.hp = 5000; f.a.heldItem = item; f.d.ability = ability;
      f.move();
      return (f.a.hp - 5000) / (9999 - f.d.hp);
    };
    expect(healed(null, null)).toBeCloseTo(0.5, 1);
    expect(healed('big-root', null)).toBeCloseTo(0.65, 1);
    expect(healed(null, 'liquid-ooze')).toBeCloseTo(-0.5, 1);
  },
  steamroller() {
    const f = fight(['steamroller'], ['minimize']);
    const plain = f.dmg('steamroller');
    f.move();
    twice(f.dmg('steamroller'), plain);
    const g = after('steamroller', ['tackle']);
    expect(g.a.hp).toBe(g.a.maxHp);
  },
  'night-daze'() {
    const f = after('night-daze', SPLASH, { foeKey: '133' });
    expect(f.e.stages.acc).toBe(-1);
    const g = fight(['night-daze']);
    roll(0.45); // forty times in a hundred
    g.move();
    expect(g.e.stages.acc).toBe(0);
  },
  'head-charge'() {
    const lost = (ability) => { const f = tough(fight(['head-charge'])); f.a.ability = ability; f.move(); return (9999 - f.a.hp) / (9999 - f.d.hp); };
    expect(lost(null)).toBeCloseTo(0.25, 1);
    expect(lost('rock-head')).toBe(0);
  },
  'gear-grind'() {
    const f = tough(fight(['gear-grind']));
    const res = f.move();
    expect(res.said).toContain('2번 맞았다!');
  },
  'searing-shot'() {
    expect(after('searing-shot', SPLASH).d.status).toBe('brn');
    const f = fight(['searing-shot']);
    f.d.ability = 'flash-fire';
    f.move();
    expect(f.d.hp).toBe(f.d.maxHp);
  },
  'techno-blast'() {
    const typeWith = (item, magicRoom = false) => { const f = fight(['techno-blast'], SPLASH, { key: '649' }); f.a.heldItem = item; if (magicRoom) f.a.magicRoom = true; return resolveMoveType(f.b, db.moves['techno-blast'], db); };
    expect([null, 'douse-drive', 'shock-drive', 'burn-drive', 'chill-drive'].map((item) => typeWith(item))).toEqual(['normal', 'water', 'electric', 'fire', 'ice']);
    expect(typeWith('burn-drive', true)).toBe('normal');
    const f = fight(['techno-blast'], SPLASH, { key: '649', foeKey: '9' });
    f.a.heldItem = 'shock-drive';
    expect(f.move().said).toContain('효과가 굉장했다');
  },
  'relic-song'() {
    const f = tough(fight(['relic-song'], SPLASH, { key: '648' }));
    const own = { ...f.a.stats };
    const first = f.move();
    expect(first.said).toContain('메로엣타의 모습이 변화했다!');
    expect([f.a.stats.atk > own.atk, f.a.stats.spa < own.spa, f.p.volatile.typeOverride ?? f.b.playerSide.volatile.typeOverride]).toEqual([true, true, ['normal', 'fighting']]);
    f.move();
    expect({ ...f.a.stats, spe: own.spe }).toEqual(own); // turned back by the second song, every number with it
    expect(f.a.preForm).toBe(undefined);
    expect(after('relic-song', SPLASH).d.status).toBe('slp');
  },
  'secret-sword'() {
    const f = fight(['secret-sword']);
    f.d.stats.def = 100; f.d.stats.spd = 300;
    const soft = f.dmg('secret-sword');
    f.d.stats.def = 300; f.d.stats.spd = 100;
    boosted(soft, f.dmg('secret-sword'), soft / f.dmg('secret-sword'));
    expect(soft / f.dmg('secret-sword')).toBeGreaterThan(2.5); // it is the Defense that counts
    f.move();
    expect(f.d.hp).toBeLessThan(f.d.maxHp);
  },
  glaciate() {
    const f = fight(['glaciate']);
    f.move();
    expect(f.e.stages.spe).toBe(-1);
    const g = fight(['glaciate']);
    g.d.ability = 'clear-body';
    g.move();
    expect(g.e.stages.spe).toBe(0);
  },
  'bolt-strike'() {
    expect(after('bolt-strike', SPLASH).d.status).toBe('par');
    const f = after('bolt-strike', SPLASH, { foeKey: '125' });
    expect([f.d.status ?? null, f.d.hp < f.d.maxHp]).toEqual([null, true]);
  },
  'blue-flare'() {
    expect(after('blue-flare', SPLASH).d.status).toBe('brn');
    const f = after('blue-flare', SPLASH, { foeKey: '59' });
    expect([f.d.status ?? null, f.d.hp < f.d.maxHp]).toEqual([null, true]);
  },
  'fiery-dance'() {
    const f = fight(['fiery-dance']);
    roll(0.49);
    f.move();
    expect(f.p.stages.spa).toBe(1);
  },
  'freeze-shock'() { charges('freeze-shock', '차가운 빛에 둘러싸였다!', 'par'); },
  'ice-burn'() { charges('ice-burn', '차디찬 공기에 둘러싸였다!', 'brn'); },
  'v-create'() {
    const f = fight(['v-create']);
    f.move();
    expect([f.p.stages.def, f.p.stages.spd, f.p.stages.spe, f.p.stages.atk]).toEqual([-1, -1, -1, 0]);
  },
  'fusion-flare'() { fuses('fusion-flare', 'fusion-bolt'); },
  'fusion-bolt'() { fuses('fusion-bolt', 'fusion-flare'); },
};

function charges(slug, line, status) {
  const f = tough(fight([slug]));
  roll(0.01);
  const first = f.move();
  expect([first.said.includes(line), f.d.hp]).toEqual([true, 9999]);
  f.move();
  expect([f.d.hp < 9999, f.d.status]).toEqual([true, status]);
  const h = tough(fight([slug]));
  h.a.heldItem = 'power-herb';
  h.move();
  expect([h.d.hp < 9999, h.a.heldItem]).toEqual([true, null]);
}

/** Twice as strong right after the other one has hit in the same turn: not a turn later, and not after a miss. */
function fuses(mine, other) {
  const taken = (theirs, { evade = 0, turns = 1 } = {}) => {
    const f = tough(fight([mine, 'splash'], [theirs, 'splash'], { slow: true }));
    f.p.stages.eva = evade;
    roll(0.5);
    if (turns === 2) { f.move(1); f.d.moves = make('143', SPLASH).moves; }
    const hp = f.d.hp;
    f.move(0);
    return hp - f.d.hp;
  };
  const plain = taken('splash');
  twice(taken(other), plain);
  expect(taken(mine)).toBe(plain);
  expect(taken(other, { turns: 2 })).toBe(plain);
  expect(taken(other, { evade: 6 })).toBe(plain);
}

test('5세대 새 기술 28종: 하나도 빠짐없이 아래에서 실제로 쓴다', () => {
  expect(Object.keys(GEN5)).toHaveLength(28);
  for (const slug of Object.keys(GEN5)) expect([slug, db.moves[slug]?.nameKo]).toEqual([slug, expect.stringMatching(/[가-힣]/)]);
});
for (const [slug, run] of Object.entries(GEN5)) test(`5세대 기술 ${db.moves[slug].nameKo}`, run);
