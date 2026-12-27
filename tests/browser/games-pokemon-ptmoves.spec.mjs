import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { battleItemBlock, battleItemPlan, busyWithMove, computeDamage, createBattle, resolveMoveType, stepBattle } from '../../public/v2/games/pokemon/engine/battle.mjs';
import { createMon } from '../../public/v2/games/pokemon/engine/pokemon.mjs';
import { withJosa } from '../../public/v2/games/pokemon/engine/josa.mjs';
import { chooseCatchAction, chooseSmartPlayerAction } from '../../public/v2/games/pokemon/engine/speed.mjs';
import { machineCatalog } from '../../public/v2/games/pokemon/engine/machines.mjs';

// The moves Platinum has that later games dropped, with the five machine moves of our species' own latest games. Engine only, no page.
const read = (name) => JSON.parse(readFileSync(new URL(`../../public/v2/games/pokemon/data/${name}.json`, import.meta.url)));
const db = Object.fromEntries(['moves', 'rules', 'pokedex', 'items', 'abilities'].map((name) => [name, read(name)]));
const ADDED = `double-slap comet-punch razor-wind jump-kick rolling-kick twineedle sonic-boom dragon-rage rage mirror-move egg-bomb bone-club clamp skull-bash
  spike-cannon constrict barrage bubble dizzy-punch psywave hyper-fang sharpen spider-web nightmare aeroblast return frustration sacred-fire smelling-salts nature-power
  assist refresh snatch camouflage luster-purge mist-ball mud-sport ice-ball needle-arm odor-sleuth doom-desire psycho-boost miracle-eye wake-up-slap natural-gift embargo
  trump-card heal-block lucky-chant me-first punishment rock-climb captivate brutal-swing magic-room speed-swap tail-slap darkest-lariat`.split(/\s+/);
const realRandom = Math.random;
const roll = (v) => { Math.random = typeof v === 'function' ? v : () => v; };
test.beforeEach(() => roll(0.5));
test.afterEach(() => { Math.random = realRandom; });

const make = (key, moves, level = 50) => createMon(db, key, level, { moves, ability: null, shiny: false });
/** Player (Eevee, fast) against a foe (Snorlax, slow). `slow` turns the order around. */
function fight(moves, foe = ['splash'], { key = '133', foeKey = '143', bench = false, trainer = false, foes = [], slow = false, carries = [] } = {}) {
  const rs = { party: [make(key, moves), ...(bench ? [make('390', ['tackle', 'quick-attack'])] : [])], bag: {} };
  const enemies = [make(foeKey, foe), ...foes];
  const b = createBattle(db, trainer
    ? { kind: 'trainer', enemyTrainer: { id: 't', nameKo: '용태', party: [], healItems: carries }, regionState: rs }
    : { kind: 'wild', wildMon: enemies[0], regionState: rs });
  if (trainer) b.enemySide.team = enemies;
  const p = b.playerSide, e = b.enemySide;
  const a = p.team[0], d = e.team[0];
  for (const m of [a, d]) Object.assign(m, { ability: null, heldItem: null });
  a.stats.spe = slow ? 50 : 200;
  d.stats.spe = slow ? 200 : 50;
  const act = (action) => {
    const res = stepBattle(db, b, action, rs);
    res.said = res.events.map((x) => x.text).filter(Boolean).join('\n');
    return res;
  };
  return { b, a, d, p, e, rs, act, move: (moveIdx = 0) => act({ type: 'move', moveIdx }),
    dmg: (slug, side = 'player') => computeDamage(db, b, side, db.moves[slug], { fixedRandom: 1 }).damage };
}
const lost = (m) => m.maxHp - m.hp;
const ratio = (x, y, by) => expect(Math.abs(x / y / by - 1), `${x} / ${y}`).toBeLessThan(0.07);

test('Pt의 기술 467개가 모두 있고, 새 58개는 다른 기술과 같은 칸을 갖는다', () => {
  expect(ADDED).toHaveLength(58);
  expect(Object.keys(db.moves)).toHaveLength(626); // 624 + 성도 Wave 1의 사이코브레이크(뮤츠)·만나자마자(톱치의 유전기술)
  const keys = Object.keys(db.moves.tackle);
  for (const slug of ADDED) {
    const m = db.moves[slug];
    expect(Object.keys(m), slug).toEqual(keys);
    expect(m.nameKo, slug).toMatch(/[가-힣]/);
    expect(m.descKo, slug).toMatch(/다\.$/);
    expect(m.descKo, slug).not.toContain('사용할 수 없는');
    expect(db.rules.typesKo[m.type], slug).toBeTruthy();
  }
});

test('원작 기술머신 92개와 비전머신 8개를 모두 살 수 있고, 유전기술도 빠짐이 없다', () => {
  const PT_MACHINES = `focus-punch dragon-claw water-pulse calm-mind roar toxic hail bulk-up bullet-seed hidden-power sunny-day taunt ice-beam blizzard hyper-beam light-screen protect
    rain-dance giga-drain safeguard frustration solar-beam iron-tail thunderbolt thunder earthquake return dig psychic shadow-ball brick-break double-team reflect shock-wave
    flamethrower sludge-bomb sandstorm fire-blast rock-tomb aerial-ace torment facade secret-power rest attract thief steel-wing skill-swap snatch overheat roost focus-blast
    energy-ball false-swipe brine fling charge-beam endure dragon-pulse drain-punch will-o-wisp silver-wind embargo explosion shadow-claw payback recycle giga-impact rock-polish
    flash stone-edge avalanche thunder-wave gyro-ball swords-dance stealth-rock psych-up captivate dark-pulse rock-slide x-scissor sleep-talk natural-gift poison-jab dream-eater
    grass-knot swagger pluck u-turn substitute flash-cannon trick-room cut fly surf strength defog rock-smash waterfall rock-climb`.split(/\s+/);
  expect(new Set(PT_MACHINES).size).toBe(100);
  const catalog = machineCatalog(db);
  expect(PT_MACHINES.filter((slug) => !catalog.has(slug))).toEqual([]);
  const { species } = db.pokedex;
  expect(species['241'].eggMoves).toContain('dizzy-punch');
  expect(species['453'].eggMoves).toContain('smelling-salts');
  expect(Object.values(species).flatMap((s) => [...(s.tmMoves || []), ...(s.eggMoves || [])].filter((slug) => !db.moves[slug]).map((slug) => `${s.key} ${slug}`))).toEqual([]);
});

test('58개 모두 배틀에서 이름을 부르고, 공격기는 데미지를 준다', () => {
  for (const slug of ADDED) {
    const f = fight([slug], ['splash'], { bench: true });
    f.a.heldItem = 'oran-berry';
    const said = f.move().said + (db.moves[slug].flags.includes('charge') || slug === 'doom-desire' ? f.move().said + f.move().said : '');
    expect(said, slug).toContain(db.moves[slug].nameKo);
    expect(said, slug).not.toMatch(/undefined|null|NaN/);
    if (db.moves[slug].category !== 'status') expect(f.d.hp, slug).toBeLessThan(f.d.maxHp);
  }
});

test('데미지가 정해진 기술과 위력이 바뀌는 기술', () => {
  for (const [slug, hp] of [['sonic-boom', 20], ['dragon-rage', 40]]) { const f = fight([slug]); f.move(); expect(lost(f.d), slug).toBe(hp); }
  // Psywave: half to one and a half times the level.
  const wave = (at) => { const f = fight(['psywave']); roll(at); const n = f.dmg('psywave'); roll(0.5); return n; };
  expect([wave(0), wave(0.5), wave(0.999)]).toEqual([25, 50, 74]);
  // Return and Frustration follow the friendship; a trainer's Pokémon always has the right one.
  const f = fight(['return'], ['frustration']);
  f.a.happiness = 255;
  const best = f.dmg('return');
  f.a.happiness = 0;
  expect(best / f.dmg('return')).toBeGreaterThan(8); // 102 against 1 (every hit does two points more)
  expect(f.dmg('frustration')).toBe(best);
  Object.assign(f.d, { happiness: 255 });
  expect(f.dmg('frustration', 'enemy')).toBeGreaterThan(40);
  // Trump Card: 40 with PP to spare, 200 with the last one.
  const last = fight(['trump-card']);
  const slot = last.a.moves[0];
  Object.assign(last.d.stats, { def: 20, spd: 20 });
  slot.pp = 5;
  const full = last.dmg('trump-card');
  slot.pp = 0;
  ratio(last.dmg('trump-card'), full, 5);
  // Punishment: 60, 20 more for every raise, 200 at most.
  const pun = fight(['punishment']);
  pun.d.stats.def = 20;
  const plain = pun.dmg('punishment');
  Object.assign(pun.e.stages, { spa: 3, spe: 1 });
  ratio(pun.dmg('punishment'), plain, 140 / 60);
  Object.assign(pun.e.stages, { spa: 6, spe: 6, atk: 6 });
  ratio(pun.dmg('punishment'), plain, 200 / 60);
  // Ailments that double the blow and end with it.
  for (const [slug, status] of [['smelling-salts', 'par'], ['wake-up-slap', 'slp']]) {
    const g = fight([slug]);
    const one = g.dmg(slug);
    Object.assign(g.d, { status, sleepTurns: 3 });
    ratio(g.dmg(slug), one, 2);
    g.move();
    expect(g.d.status, slug).toBeNull();
  }
  const lariat = fight(['darkest-lariat']);
  const open = lariat.dmg('darkest-lariat');
  lariat.e.stages.def = 6;
  expect(lariat.dmg('darkest-lariat')).toBe(open);
});

test('자연의은혜: 열매마다 타입과 위력이 다르고, 열매는 배틀에서 사라진다', () => {
  const f = fight(['natural-gift']);
  expect(f.move().said).toContain('실패했다');
  f.a.heldItem = 'sitrus-berry';
  const { natural_gift_type: type } = db.items['sitrus-berry'].numbers;
  expect(resolveMoveType(f.b, db.moves['natural-gift'], db)).toBe(type);
  f.move();
  expect([f.d.hp < f.d.maxHp, f.a.heldItem]).toEqual([true, null]);
});

test('분노는 맞을 때마다 공격이 오르고, 더블니들은 두 번 다 독을 노린다', () => {
  const f = fight(['rage', 'splash'], ['tackle']);
  f.move();
  f.move();
  expect(f.p.stages.atk).toBe(2);
  f.move(1);
  expect(f.p.stages.atk).toBe(2);
  let poisoned = 0;
  Math.random = realRandom;
  for (let i = 0; i < 500; i++) { const g = fight(['twineedle']); g.move(); poisoned += g.d.status === 'psn'; }
  expect(poisoned / 500).toBeGreaterThan(0.26);
  expect(poisoned / 500).toBeLessThan(0.46);
});

test('다른 기술을 부르는 기술: 따라하기·조수·자연의힘·선취', () => {
  const mirror = fight(['mirror-move'], ['tackle'], { slow: true });
  expect(mirror.move().said).toContain('몸통박치기!');
  expect(lost(mirror.d)).toBeGreaterThan(0);
  expect(fight(['mirror-move'], ['tackle']).move().said).toContain('실패했다');
  const help = fight(['assist'], ['splash'], { bench: true });
  expect(help.move().said).toMatch(/(몸통박치기|전광석화)!/);
  expect(fight(['assist']).move().said).toContain('실패했다');
  for (const [terrain, slug] of [[null, 'tri-attack'], ['electric', 'thunderbolt'], ['grassy', 'energy-ball'], ['misty', 'moonblast'], ['psychic', 'psychic']]) {
    const f = fight(['nature-power']);
    Object.assign(f.b, { terrain, terrainTurns: 5 });
    expect(f.move().said, slug).toContain(`${db.moves[slug].nameKo}!`);
  }
  // Me First: the foe's own attack, half again as strong, and only before the foe has moved.
  const first = fight(['me-first'], ['tackle']);
  first.move();
  ratio(lost(first.d), fight(['tackle']).dmg('tackle') * 0.925, 1.5);
  expect(fight(['me-first'], ['tackle'], { slow: true }).move().said).toContain('실패했다');
  expect(fight(['me-first'], ['splash']).move().said).toContain('실패했다');
});

test('가로채기: 상대의 회복·강화 기술을 대신 쓴다', () => {
  const f = fight(['snatch'], ['swords-dance'], { slow: true });
  const { said } = f.move();
  expect(said).toContain('가로챘다');
  expect([f.p.stages.atk, f.e.stages.atk]).toEqual([2, 0]);
  const heal = fight(['snatch'], ['recover']);
  heal.a.hp = 10;
  heal.d.hp = 10;
  heal.move();
  expect([heal.a.hp > 10, heal.d.hp]).toEqual([true, 10]);
});

test('도구를 못 쓰게 하는 기술: 금제와 매직룸', () => {
  const f = fight(['embargo', 'splash'], ['splash']);
  Object.assign(f.d, { heldItem: 'leftovers', hp: 50 });
  f.move();
  for (let i = 0; i < 3; i++) f.move(1);
  expect(f.d.hp).toBe(50);
  expect(f.move(1).said).toContain('다시 도구를 쓸 수 있게');
  f.move(1);
  expect(f.d.hp).toBeGreaterThan(50);
  // Nor can its trainer help it.
  const mine = fight(['splash'], ['embargo']);
  mine.move();
  mine.a.hp = 5;
  mine.rs.bag.potion = 1;
  expect(battleItemBlock(db, mine.b, 'potion', 0)).toContain('금제');
  const room = fight(['magic-room', 'splash'], ['splash'], { bench: true });
  Object.assign(room.d, { heldItem: 'leftovers', hp: 50 });
  Object.assign(room.p.team[1], { heldItem: 'leftovers', hp: 20 });
  room.move();
  room.act({ type: 'switch', partyIdx: 1 });
  expect([room.d.hp, room.p.team[1].hp]).toEqual([50, 20]);
  room.act({ type: 'switch', partyIdx: 0 });
  room.move(1);
  room.move(1);
  expect(room.d.hp).toBe(50);
  room.move(1);
  expect([room.d.hp > 50, room.d.magicRoom, room.p.team[1].magicRoom]).toEqual([true, undefined, undefined]);
});

test('상태를 거는 기술: 회복봉인·악몽·주술·리프레시·보호색·흙놀이·미라클아이·스피드스왑·유혹', () => {
  const block = fight(['heal-block'], ['recover']);
  block.d.hp = 40;
  block.move();
  expect(block.d.hp).toBe(40);
  const dream = fight(['nightmare', 'splash'], ['splash']);
  expect(dream.move().said).toContain('실패했다');
  Object.assign(dream.d, { status: 'slp', sleepTurns: 9 });
  dream.move();
  expect(lost(dream.d)).toBe(Math.floor(dream.d.maxHp / 4));
  dream.d.status = null;
  const { hp } = dream.d;
  dream.move(1);
  expect(dream.d.hp).toBe(hp);
  // Lucky Chant: not even Frost Breath, which always lands a critical hit.
  const luck = fight(['lucky-chant', 'splash'], ['frost-breath']);
  const crit = (res) => res.said.includes('급소에 맞았다');
  luck.move();
  expect(crit(luck.move(1))).toBe(false);
  expect(crit(fight(['splash'], ['frost-breath']).move())).toBe(true);
  for (const [status, left] of [['brn', null], ['par', null], ['frz', 'frz']]) {
    const f = fight(['refresh']);
    roll(0.9);
    f.a.status = status;
    f.move();
    expect(f.a.status, status).toBe(left);
  }
  roll(0.5);
  const coat = fight(['camouflage']);
  Object.assign(coat.b, { terrain: 'grassy', terrainTurns: 5 });
  expect(coat.move().said).toContain('풀타입이 되었다');
  expect(coat.p.volatile.typeOverride).toEqual(['grass']);
  const mud = fight(['mud-sport', 'thunderbolt']);
  mud.d.stats.spd = 20;
  const bolt = mud.dmg('thunderbolt');
  mud.move();
  ratio(mud.dmg('thunderbolt'), bolt, 1 / 3);
  const eye = fight(['miracle-eye', 'psychic'], ['splash'], { foeKey: '197' });
  expect(eye.dmg('psychic')).toBe(0);
  eye.move();
  expect(eye.dmg('psychic')).toBeGreaterThan(0);
  const swap = fight(['speed-swap', 'splash'], ['splash']);
  swap.move();
  expect([swap.p.volatile.split.spe, swap.e.volatile.split.spe]).toEqual([50, 200]);
  expect(swap.move(1).events.find((e) => e.type === 'move').side).toBe('enemy');
  const charm = (a, d) => { const f = fight(['captivate']); f.a.gender = a; f.d.gender = d; f.move(); return f.e.stages.spa; };
  expect([charm('female', 'male'), charm('male', 'male'), charm('genderless', 'male')]).toEqual([-2, 0, 0]);
});

test('날씨와 벽: 시작할 때도 끝날 때도 무슨 일인지 말해 준다', () => {
  const said = (f, turns) => Array.from({ length: turns }, (_, i) => f.move(i ? 1 : 0).said);
  const rain = said(fight(['rain-dance', 'splash']), 5);
  expect(rain[0]).toContain('비가 내리기 시작했다!');
  expect(rain[4]).toContain('비가 그쳤다!');
  for (const [slug, over] of [['reflect', '우리 편의 리플렉터가 사라졌다!'], ['light-screen', '우리 편의 빛의장막이 사라졌다!'], ['tailwind', '우리 편에게 불던 순풍이 멎었다!']]) {
    const lines = said(fight([slug, 'splash']), 6).filter((line) => line.includes(over));
    expect(lines, slug).toHaveLength(1);
  }
});

test('파멸의소원은 두 턴 뒤에 강철타입으로 떨어진다', () => {
  const f = fight(['doom-desire', 'splash']);
  f.move();
  f.move(1);
  expect(f.d.hp).toBe(f.d.maxHp);
  expect(f.move(1).said).toContain('파멸의소원의 공격을 받았다');
  expect(f.d.hp).toBeLessThan(f.d.maxHp);
});

test('트레이너의 도구: 배틀용 도구는 나오자마자, 상태를 고치는 약은 상태 이상일 때, 상처약은 위험할 때 쓴다', () => {
  const x = fight(['splash'], ['tackle'], { trainer: true, carries: ['x-defense', 'potion'] });
  expect(x.move().said).toContain('디펜드업');
  expect([x.e.stages.def, x.b.enemyHealItems]).toEqual([2, ['potion']]);
  const { hp } = x.a;
  x.move();
  expect(x.a.hp).toBeLessThan(hp);
  x.d.hp = 5;
  expect(x.move().said).toContain('상처약');
  expect(x.d.hp).toBe(25);
  const cure = fight(['splash'], ['tackle'], { trainer: true, carries: ['full-heal', 'super-potion'] });
  cure.move();
  expect(cure.b.enemyHealItems).toHaveLength(2);
  cure.d.status = 'psn';
  cure.move();
  expect([cure.d.status, cure.b.enemyHealItems]).toEqual([null, ['super-potion']]);
  // Under Embargo nothing helps.
  const banned = fight(['embargo'], ['tackle'], { trainer: true, carries: ['potion'] });
  banned.move();
  banned.d.hp = 5;
  banned.move();
  expect(banned.d.hp).toBe(5);
});

test('트레이너가 원작 기술을 그대로 쓴다: 자료에 없어 기본 기술로 싸우던 22마리', () => {
  const teams = [];
  const walk = (o) => { if (o && typeof o === 'object') { if (Array.isArray(o.party) && o.id) teams.push(o); Object.values(o).forEach(walk); } };
  walk(read('sinnoh_story'));
  const moves = (id, key) => teams.find((t) => t.id === id && t.party.some((p) => p.key === key)).party.filter((p) => p.key === key).map((p) => p.moves);
  expect(moves('picnicker_karina', '393')).toContainEqual(['bubble', 'peck']);
  expect(moves('ace_trainer_olivia', '427')).toContainEqual(['dizzy-punch', 'quick-attack', 'jump-kick', 'shadow-ball']);
  expect(moves('psychic_kendra', '94')).toContainEqual(['shadow-ball', 'dark-pulse', 'frustration', 'sludge-bomb']);
  for (const t of teams) for (const p of t.party) for (const slug of p.moves || []) expect(db.moves[slug], `${t.id} ${slug}`).toBeTruthy();
});

test('상대와 우리가 새 기술만 써도 배틀이 끝까지 간다', () => {
  Math.random = realRandom;
  const odd = [];
  for (let i = 0; i < ADDED.length; i += 2) {
    const four = [0, 1, 2].map((k) => ADDED[(i + k * 7) % ADDED.length]);
    const f = fight([...four, 'tackle'], [...four.reverse(), 'tackle'], { bench: true, trainer: true, foes: [make('390', ['tackle'])] });
    let n = 0;
    while (!f.b.outcome && n++ < 150) {
      const res = f.b.forcedSwitch
        ? f.act({ type: 'switch', partyIdx: f.p.team.findIndex((m, k) => m.hp > 0 && k !== f.p.activeIdx) })
        : f.move(n % 4);
      if (/undefined|NaN/.test(res.said)) odd.push([four, res.said]);
      if (res.events.some((e) => e.invalid)) f.act({ type: 'move', moveIdx: f.a.moves.findIndex((m) => m.pp > 0) });
    }
    for (const m of [...f.p.team, ...f.e.team]) if (!(m.hp >= 0 && m.hp <= m.maxHp)) odd.push([four, m.hp]);
  }
  expect(odd).toEqual([]);
});

/* ------------------- Bide · Lucky Chant · Feint · price of a turn ------------------- */

test('참기: 두 턴을 참고 셋째 턴에 받은 데미지의 두 배를 돌려주며, 우리와 상대가 같다', () => {
  // The foe is faster, yet Bide goes first (+1). Sonic Boom takes exactly 20 each time.
  const f = fight(['bide', 'tackle'], ['sonic-boom'], { slow: true });
  const pp = f.a.moves[0].pp;
  const one = f.move();
  expect(one.said).toContain('꾹 참고 있다!');
  expect(one.said.indexOf('참기')).toBeLessThan(one.said.indexOf('소닉붐'));
  expect(f.p.volatile.bide).toEqual({ turns: 2, damage: 20 });
  // Whatever button is pressed, it keeps holding out.
  const two = f.move(1);
  expect(two.said).toContain('꾹 참고 있다!');
  expect(two.said).not.toContain('몸통박치기');
  expect([f.p.volatile.bide, lost(f.d)]).toEqual([{ turns: 1, damage: 40 }, 0]);
  const three = f.move(1);
  expect(three.said).toContain('참기가 풀렸다!');
  expect([lost(f.d), f.p.volatile.bide, pp - f.a.moves[0].pp]).toEqual([80, null, 1]);
  // The fourth turn is free again.
  expect(f.move(1).said).toContain('몸통박치기');

  const foe = fight(['sonic-boom'], ['bide'], { trainer: true });
  foe.move(); foe.move();
  expect([foe.e.volatile.bide, lost(foe.a)]).toEqual([{ turns: 1, damage: 40 }, 0]);
  expect(foe.move().said).toContain('참기가 풀렸다!');
  expect([lost(foe.a), foe.e.volatile.bide]).toEqual([80, null]);
});

test('참기: 고스트·타입 상성·회피는 무시하고, 방어에는 막힌다', () => {
  for (const [foeKey, who] of [['94', '고스트'], ['208', '강철·땅'], ['292', '불가사의부적']]) {
    const f = fight(['bide'], ['sonic-boom'], { foeKey });
    if (foeKey === '292') f.d.ability = 'wonder-guard';
    f.move(); f.move();
    const said = f.move().said;
    expect(said, who).not.toMatch(/효과가/);
    expect(lost(f.d), who).toBe(Math.min(80, f.d.maxHp));
  }
  // Six stages of evasion and the worst roll: Tackle misses, Bide does not.
  const dodge = fight(['bide', 'tackle'], ['sonic-boom']);
  dodge.e.stages.eva = 6;
  roll(0.99);
  dodge.move(1);
  expect(lost(dodge.d)).toBe(0);
  roll(0.5); // Sonic Boom itself has to hit
  dodge.move(); dodge.move();
  roll(0.99);
  dodge.move();
  expect(lost(dodge.d)).toBe(80);
  roll(0.5);

  const wall = fight(['bide'], ['sonic-boom', 'protect']);
  const only = (slug) => wall.d.moves.forEach((m) => { m.pp = m.slug === slug ? 10 : 0; });
  only('sonic-boom');
  wall.move(); wall.move();
  only('protect');
  expect(wall.move().said).toContain('공격을 막아냈다!');
  expect([lost(wall.d), wall.p.volatile.bide]).toEqual([0, null]);
});

test('참기: 화상·날씨의 데미지는 세지 않고, 받은 공격이 없으면 실패한다', () => {
  const f = fight(['bide'], ['splash'], { foeKey: '208' }); // the sandstorm does not hurt Steelix
  f.a.status = 'brn';
  Object.assign(f.b, { weather: 'sand', weatherTurns: 5 });
  f.move(); f.move();
  expect(lost(f.a)).toBeGreaterThan(0);
  expect(f.p.volatile.bide).toEqual({ turns: 1, damage: 0 });
  const said = f.move().said;
  expect(said).toContain('참기가 풀렸다!');
  expect(said).toContain('하지만 실패했다!');
  expect([lost(f.d), f.p.volatile.bide]).toEqual([0, null]);
});

test('참기: 잠들거나 얼거나 쓰러지면 끝나고, 참는 동안에는 교체할 수 없다', () => {
  const asleep = fight(['bide'], ['spore']);
  asleep.move();
  expect([asleep.a.status, asleep.p.volatile.bide]).toEqual(['slp', null]);

  const frozen = fight(['bide'], ['ice-beam']);
  roll(0);
  frozen.move();
  roll(0.5);
  expect([frozen.a.status, frozen.p.volatile.bide]).toEqual(['frz', null]);

  const away = fight(['bide'], ['sonic-boom'], { bench: true });
  away.move();
  expect(away.p.volatile.bide.damage).toBe(20);
  // Gen 9 (and every game before it): a Pokémon that is biding cannot be called back. It used to be, and Bide was over with it.
  const { turn } = away.b;
  const stay = away.act({ type: 'switch', partyIdx: 1 });
  expect([stay.turnCost, stay.events[0].invalid, away.p.activeIdx, away.b.turn]).toEqual([0, true, 0, turn]);
  expect(away.p.volatile.bide).toEqual({ turns: 2, damage: 20 });
  away.move();
  expect(away.p.volatile.bide).toEqual({ turns: 1, damage: 40 }); // and it goes on

  const down = fight(['bide'], ['sonic-boom'], { bench: true });
  down.a.hp = 10;
  down.move();
  expect([down.a.hp, down.b.forcedSwitch]).toEqual([0, true]);
  down.act({ type: 'switch', partyIdx: 1 });
  expect(down.p.volatile.bide).toBeNull();
  expect(down.move().said).toContain('몸통박치기');
});

test('주술: 다섯 턴이 지나면 풀리고, 그때 알려 준다', () => {
  for (const [side, f] of [['p', fight(['lucky-chant', 'splash'])], ['e', fight(['splash', 'splash'], ['lucky-chant'])]]) {
    const over = '주술의 효과가 사라졌다!';
    const left = [];
    for (let turn = 1; turn <= 5; turn += 1) {
      const { said } = f.move(turn === 1 ? 0 : 1);
      if (side === 'e') f.d.moves[0] = { slug: 'splash', pp: 40, maxPp: 40 };
      left.push(f[side].screens.luckyChant);
      expect(said.includes(over), `${side} ${turn}턴`).toBe(turn === 5);
    }
    expect(left).toEqual([4, 3, 2, 1, 0]);
    expect(f.move(1).said).not.toContain(over);
  }
});

test('페인트: 방어를 뚫고 데미지를 주며 방어를 푼다', () => {
  const f = fight(['feint', 'quick-attack'], ['protect']);
  const { said } = f.move();
  expect(said).toContain('방어를 깨뜨렸다!');
  expect(said).not.toContain('막아냈다');
  expect(lost(f.d)).toBeGreaterThan(0);
  expect(f.e.volatile.protect).toBe(false);
  // Any other move is stopped, and without a guard there is nothing to break.
  const other = fight(['quick-attack'], ['protect']);
  expect(other.move().said).toContain('막아냈다');
  expect(lost(other.d)).toBe(0);
  const open = fight(['feint']);
  expect(open.move().said).not.toContain('깨뜨렸다');
  expect(lost(open.d)).toBeGreaterThan(0);
});

test('턴 값: rules.json의 battleTurn을 따르고, 도망·쓰러진 뒤 교체·DEV는 0이다', () => {
  const costs = db.rules.pointCosts;
  const { battleTurn } = costs;
  expect(battleTurn).toBe(1);
  const paid = () => {
    const bag = fight(['tackle'], ['splash'], { bench: true });
    Object.assign(bag.rs.bag, { potion: 1, 'poke-ball': 1 });
    bag.a.hp -= 30;
    roll(0.99); // the ball does not hold
    const out = [bag.move(), bag.act({ type: 'item', itemSlug: 'potion', targetIdx: 0 }), bag.act({ type: 'ball', itemSlug: 'poke-ball' }), bag.act({ type: 'switch', partyIdx: 1 })];
    roll(0.5);
    for (const res of out) expect(res.events.some((e) => e.invalid), res.said).toBe(false);
    return out.map((res) => res.turnCost);
  };
  expect(paid()).toEqual([1, 1, 1, 1]);
  try {
    costs.battleTurn = 2;
    expect(paid()).toEqual([2, 2, 2, 2]);
    expect(fight(['tackle']).act({ type: 'run' }).turnCost).toBe(0);
    const down = fight(['splash'], ['sonic-boom'], { bench: true });
    down.a.hp = 1;
    expect(down.move().turnCost).toBe(2);
    expect(down.act({ type: 'switch', partyIdx: 1 }).turnCost).toBe(0);
    const dev = fight(['tackle']);
    expect(stepBattle(db, dev.b, { type: 'move', moveIdx: 0 }, dev.rs, { devMode: true }).turnCost).toBe(0);
  } finally { costs.battleTurn = battleTurn; }
});

test('발버둥은 특성과 상관없이 최대 HP의 1/4을 잃고, 다른 반동은 돌머리와 매직가드가 막는다', () => {
  const cost = (ability, slug) => {
    const f = fight([slug]);
    f.d.hp = f.d.maxHp = 9999;
    f.a.ability = ability;
    if (slug === 'tackle') f.a.moves[0].pp = 0;
    f.move();
    return lost(f.a);
  };
  const quarter = Math.floor(fight(['tackle']).a.maxHp / 4);
  for (const ability of [null, 'rock-head', 'magic-guard']) expect(cost(ability, 'tackle'), ability).toBe(quarter);
  expect([cost(null, 'double-edge') > 0, cost('rock-head', 'double-edge'), cost('magic-guard', 'double-edge')]).toEqual([true, 0, 0]);
});

test('이미 자고 있으면 잠꼬대로 나온 잠자기는 실패한다', () => {
  const f = fight(['sleep-talk', 'rest']);
  Object.assign(f.a, { status: 'slp', sleepTurns: 3, hp: 5 });
  roll(0.9);
  expect(f.move().said).toContain('실패했다');
  expect(f.a.hp).toBe(5);
});

test('날개쉬기를 쓴 턴에는 비행타입이 아니고, 다음 턴에는 다시 비행타입이다', () => {
  const quake = (pure) => {
    const f = fight(['roost', 'splash'], ['earthquake'], { key: '149' });
    if (pure) f.p.volatile.typeOverride = ['flying'];
    f.a.hp = 20;
    const { hp } = f.a;
    const healed = Math.min(f.a.maxHp, hp + Math.ceil(f.a.maxHp / 2));
    f.move(0);
    const hurt = f.a.hp < healed - 1;
    const left = f.a.hp;
    f.move(1);
    return [hurt, f.a.hp === left, Boolean(f.p.volatile.roosted)];
  };
  expect(quake(false)).toEqual([true, true, false]); // Dragon / Flying
  expect(quake(true)).toEqual([true, true, false]); // Flying alone counts as Normal
});

test('충전 다음의 전기타입 기술 한 번만 두 배이고, 성장은 맑은 날에 2랭크 오른다', () => {
  const f = fight(['charge', 'thunderbolt', 'tackle']);
  f.d.hp = f.d.maxHp = 9999;
  const hit = (i) => { const { hp } = f.d; f.move(i); return hp - f.d.hp; };
  const plain = hit(1);
  f.move(0);
  hit(2); // another type leaves the charge alone
  const strong = hit(1);
  ratio(strong, plain, 2);
  expect(hit(1)).toBe(plain);
  const grown = (weather) => {
    const g = fight(['growth']);
    if (weather) Object.assign(g.b, { weather, weatherTurns: 5 });
    g.move();
    return [g.p.stages.atk, g.p.stages.spa];
  };
  expect([grown(null), grown('sun'), grown('rain')]).toEqual([[1, 1], [2, 2], [1, 1]]);
});

test('충전·반동·난동·참기 중에는 도구도 볼도 교체도 고를 수 없고, 점수와 도구가 그대로 남는다', () => {
  for (const [slug, key] of [['fly', '149'], ['hyper-beam', '149'], ['outrage', '149'], ['bide', '133']]) {
    const f = fight([slug, 'splash'], ['splash'], { key, bench: true });
    f.d.hp = f.d.maxHp = 9999;
    f.rs.bag = { potion: 2, 'x-attack': 1, 'poke-ball': 3 };
    f.move(0);
    f.a.hp = Math.floor(f.a.maxHp / 4);
    expect(busyWithMove(f.b, 'player'), slug).toBe(true);
    const before = JSON.stringify([f.p.volatile, f.b.turn, f.a.hp, f.d.hp, f.rs.bag]);
    for (const action of [{ type: 'item', itemSlug: 'potion', partyIdx: 0 }, { type: 'item', itemSlug: 'potion', partyIdx: 1 }, { type: 'item', itemSlug: 'x-attack' },
      { type: 'ball', itemSlug: 'poke-ball' }, { type: 'switch', partyIdx: 1 }]) {
      const res = f.act(action);
      expect([res.turnCost, res.events.length, res.events[0].invalid, res.said], `${slug} ${action.type}`)
        .toEqual([0, 1, true, `${withJosa(f.a.nickname, '은', '는')} 지금 쓰던 기술을 멈출 수 없어요.`]);
      expect(JSON.stringify([f.p.volatile, f.b.turn, f.a.hp, f.d.hp, f.rs.bag]), `${slug} ${action.type}`).toBe(before);
    }
    expect(battleItemBlock(db, f.b, 'potion', 0), slug).toContain('멈출 수 없어요');
    // A tap in the bag says so too: somebody hurt is there, so not that nobody needs it.
    for (const item of ['potion', 'x-attack', 'poke-ball']) expect(battleItemPlan(db, f.b, item).why, `${slug} ${item}`).toBe(`${withJosa(f.a.nickname, '은', '는')} 지금 쓰던 기술을 멈출 수 없어요.`);
    // The speed mode asks for nothing that is turned down: it would ask for it forever.
    expect(chooseCatchAction(db, f.b, f.rs), slug).toBeNull();
    expect(chooseSmartPlayerAction(db, f.b, f.rs).type, slug).toBe('move');
    expect(f.move(1).turnCost, slug).toBe(1);
  }
  // Encore only picks the move, and a free Pokémon does as it likes.
  const free = fight(['tackle', 'splash'], ['splash'], { bench: true });
  Object.assign(free.p.volatile, { encore: 3, encoreMove: 'splash' });
  expect([busyWithMove(free.b, 'player'), free.act({ type: 'switch', partyIdx: 1 }).turnCost, free.p.activeIdx]).toEqual([false, 1, 1]);
});

test('도구나 볼을 쓴 턴에 받은 도발은 기술을 쓴 턴과 똑같이 이어진다', () => {
  const left = (action) => {
    const f = fight(['splash', 'tackle'], ['taunt']);
    f.rs.bag = { 'x-attack': 1, 'poke-ball': 1 };
    roll(0.999);
    f.act(action);
    roll(0.5);
    return f.p.volatile.taunt;
  };
  // After a move, slower than the foe or not, the taunt counts its turns from the next one on.
  const moved = left({ type: 'move', moveIdx: 1 });
  expect(moved).toBeGreaterThan(0);
  expect([left({ type: 'item', itemSlug: 'x-attack' }), left({ type: 'ball', itemSlug: 'poke-ball' })]).toEqual([moved, moved]);
});
