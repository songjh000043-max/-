/** Mega Evolution, Primal Reversion and the three weathers that come with them (`mechanics: ["mega"]`). Engine first, then the switch on a page. */
import { test, expect } from '@playwright/test';
import { computeDamage, createBattle, devWinBattle, estimateMoveDamage, monTypes, resolveMoveType, stepBattle } from '../../public/v2/games/pokemon/engine/battle.mjs';
import { applyMega, canMega, formOf, keepsItem, megaFormFor, megaOn, revertForms, viewMega } from '../../public/v2/games/pokemon/engine/mega.mjs';
import { calcStats, createMon } from '../../public/v2/games/pokemon/engine/pokemon.mjs';
import { chooseSmartPlayerAction } from '../../public/v2/games/pokemon/engine/speed.mjs';
import { getStage, makeWildBoss } from '../../public/v2/games/pokemon/engine/story.mjs';
import { gameData, othersOf, readCensus } from './games-kit.mjs';

const shared = Object.fromEntries(['moves', 'rules', 'pokedex', 'items', 'abilities'].map((name) => [name, gameData(name)]));
const regions = gameData('regions');
const regionDb = (id) => ({ ...shared, region: regions.find((r) => r.id === id) });
const db = regionDb('hoenn');
/** The same region without the rule: whatever holds here holds for every region that does not name it. */
const plain = { ...shared, region: { ...db.region, mechanics: [] } };
const FORMS = db.pokedex.megaForms;
const REAL = Object.entries(FORMS).filter(([, f]) => !f.pending && db.pokedex.species[f.base]);
const STATS = ['atk', 'def', 'spa', 'spd', 'spe'];
const NOT_NOW = '지금은 메가진화할 수 없어요';
const NO_STONE = '메가스톤을 지닌 포켓몬이 아니에요';
const USED = '이번 배틀에서는 이미 메가진화했어요';

const realRandom = Math.random;
const roll = (v) => { Math.random = typeof v === 'function' ? v : () => v; };
test.beforeEach(() => roll(0.5));
test.afterEach(() => { Math.random = realRandom; });

/** One Pokémon: `[key, moves, more]`. */
const make = ([key, moves = ['splash'], { level = 50, ...more } = {}], data = db) =>
  Object.assign(createMon(data, String(key), level, { moves, shiny: false, ability: null, nature: 'hardy' }), more);
const SNORLAX = ['143', ['splash']];
const SCEPTILE = ['254', ['leaf-blade', 'splash'], { heldItem: 'sceptilite', ability: 'overgrow' }];

/** Player team against a foe team. `spe` sets the bare Speed of both leaders, before anything changes its form. */
function fight(mine, theirs = [SNORLAX], { data = db, trainer = false, spe = null, bag = { 'mega-bracelet': 1 }, more = {} } = {}) {
  const rs = { party: mine.map((m) => make(m, data)), bag: { ...bag }, hoenn: { megaSeen: [], soot: 0 } };
  const foes = theirs.map((m) => make(m, data));
  if (spe) [rs.party[0].stats.spe, foes[0].stats.spe] = spe;
  const b = createBattle(data, trainer
    ? { kind: 'trainer', enemyTrainer: { id: 't', nameKo: '용태', ...trainer }, enemyTeam: foes, regionState: rs, ...more }
    : { kind: 'wild', wildMon: foes[0], regionState: rs, ...more });
  const act = (action) => {
    const res = stepBattle(data, b, action, rs);
    res.said = res.events.map((e) => e.text).filter(Boolean).join('\n');
    res.forms = res.events.filter((e) => e.type === 'form');
    clean(rs);
    return res;
  };
  const active = (sn) => b[`${sn}Side`].team[b[`${sn}Side`].activeIdx];
  return { b, rs, act, move: (moveIdx = 0, mega) => act({ type: 'move', moveIdx, ...(mega === undefined ? {} : { mega }) }),
    get a() { return active('player'); }, get d() { return active('enemy'); },
    can: () => canMega(data, rs, b, 'player'), intro: b.introEvents.map((e) => e.text).filter(Boolean).join('\n') };
}

/** What the save keeps of the party: never a form, its Stats or its Ability. */
function clean(rs) {
  for (const m of rs.party) {
    const at = `${m.nickname} (${m.key})`;
    expect(['megaKey', 'preMega', 'megaPlan', 'primal'].filter((k) => k in m), at).toEqual([]);
    expect(FORMS[m.key], at).toBeUndefined();
    if (m.isEgg) continue;
    const own = calcStats(db.pokedex.species[m.key], m.level, m.ivs, m.evs, m.nature, db.rules);
    for (const s of STATS) if (s !== 'spe') expect(m.stats[s], `${at} ${s}`).toBe(own[s]);
  }
  const { activeBattle, ...rest } = rs;
  expect(JSON.stringify(rest).replace(/"megaSeen":\[[^\]]*\]/, '')).not.toMatch(/-mega|-primal|megaKey|preMega/);
}

/* ------------------------------------------------------------------ no rule, no change */

test('규칙이 없는 지방: 스위치도, 메가진화도, 원시회귀도, 새 칸도 없다', () => {
  expect(regions.filter((r) => r.mechanics?.includes('mega')).map((r) => r.id)).toEqual(['hoenn']);
  for (const id of othersOf('hoenn')) {
    const data = regionDb(id);
    expect(megaOn(data), id).toBe(false);
    for (const mon of [SCEPTILE, ['382', ['surf'], { heldItem: 'blue-orb' }], ['384', ['dragon-ascent']]]) {
      const f = fight([mon], [['383', ['splash'], { heldItem: 'red-orb', primal: true, megaPlan: true }]], { data });
      expect(f.can()).toEqual({ ok: false, key: null, why: '', hidden: true });
      expect(megaFormFor(data, f.a)).toBeNull();
      expect(viewMega(data, f.b, 'player', '254-mega')).toBe(f.b);
      const { forms } = f.move(0, true);
      expect(forms).toEqual([]);
      expect(['megaUsed', 'megaQueued', 'megaMet', 'strongWeather'].filter((k) => k in f.b), id).toEqual([]);
      expect(JSON.stringify(f.b)).not.toMatch(/megaKey|preMega/);
      expect(keepsItem(data, f.a, f.a.heldItem), id).toBe(false);
    }
  }
  expect(fight([SCEPTILE], [SNORLAX], { data: plain }).can().hidden).toBe(true);
});

/* ------------------------------------------------------------------ every form */

test('쓰는 폼 모두: 능력치·타입·특성·무게가 폼의 것이 되고, 교체해도 이어지며, 쓰러지거나 끝나면 본디 모습이다', () => {
  expect([Object.keys(FORMS).length, REAL.length]).toEqual([readCensus().megaFormsTotal, readCensus().megaFormsActive]);
  for (const [key, form] of REAL) {
    const primal = Boolean(form.orb);
    const mon = [form.base, ['splash', ...(form.move ? [form.move] : [])], { heldItem: form.item || form.orb || null, ability: 'run-away', hp: 70 }];
    const own = make(mon);
    expect(form.baseStats.hp, key).toBe(db.pokedex.species[form.base].baseStats.hp);
    const f = fight([mon, ['133']]);
    // (IVs are rolled: the numbers below are worked out from the ones this Pokémon has.)
    const { ivs, evs, nature, stats, ability } = f.rs.party[0];
    const res = primal ? { forms: f.b.introEvents.filter((e) => e.type === 'form') } : f.move(0, true);
    expect(res.forms.map((e) => [e.side, e.from, e.value, e.cause]), key).toEqual([['player', form.base, key, primal ? 'primal' : 'mega']]);
    const worn = f.a;
    expect(worn.key, key).toBe(form.base);
    expect(Object.fromEntries(STATS.map((s) => [s, worn.stats[s]])), key).toEqual(Object.fromEntries(STATS.map((s) => [s, calcStats(form, 50, ivs, evs, nature, db.rules)[s]])));
    if (form.ability !== 'trace') expect(worn.ability, key).toBe(form.ability);
    expect(monTypes(db, f.b, 'player'), key).toEqual(form.types);
    expect([worn.maxHp, worn.heldItem, worn.moves.map((m) => m.slug)], key).toEqual([own.maxHp - own.stats.hp + stats.hp, form.item || form.orb || null, mon[1]]);

    f.act({ type: 'switch', partyIdx: 1 });
    expect(f.b.playerSide.team[0].megaKey, key).toBe(key);
    const back = f.act({ type: 'switch', partyIdx: 0 });
    expect(back.forms, key).toEqual([]);
    expect(back.events.find((e) => e.type === 'switch' && e.side === 'player').form, key).toBe(key);
    expect(f.a.megaKey, key).toBe(key);

    // It falls: itself again at once.
    f.a.hp = 1;
    f.d.moves = [{ slug: 'power-gem', pp: 20, maxPp: 20 }]; // no type is immune to it
    f.move(0);
    const fallen = f.b.playerSide.team[0];
    expect([fallen.hp, fallen.megaKey, fallen.preMega], key).toEqual([0, undefined, undefined]);
    expect([fallen.stats, fallen.ability], key).toEqual([stats, ability]);
  }
});

/* ------------------------------------------------------------------ when it may be done */

test('canMega: 여섯 조건을 차례로 보고, 처음 걸리는 까닭을 말한다', () => {
  expect(fight([SCEPTILE], [SNORLAX], { bag: {} }).can()).toMatchObject({ ok: false, hidden: true });
  expect(fight([SCEPTILE]).can()).toEqual({ ok: true, key: '254-mega', why: '' });
  for (const [mon, why] of [
    [['254', ['splash']], NO_STONE], // no stone
    [['254', ['splash'], { heldItem: 'blazikenite' }], NO_STONE], // the stone of another
    [['382', ['splash'], { heldItem: 'blue-orb' }], NOT_NOW], // in its old form already
  ]) expect(fight([mon]).can()).toMatchObject({ ok: false, why });
  // The held item that does not work still counts.
  const klutz = fight([['428', ['splash'], { heldItem: 'lopunnite', ability: 'klutz' }]]);
  expect(klutz.can().ok).toBe(true);
  // X and Y are told apart by the stone.
  for (const [key, item, form] of [['6', 'charizardite-x', '6-mega-x'], ['6', 'charizardite-y', '6-mega-y'], ['150', 'mewtwonite-x', '150-mega-x'], ['150', 'mewtwonite-y', '150-mega-y']]) {
    expect(fight([[key, ['splash'], { heldItem: item }]]).can().key).toBe(form);
  }
  // In the middle of a move that goes on by itself; Encore leaves the moment open.
  const f = fight([SCEPTILE]);
  for (const v of [{ recharge: true }, { charging: 'solar-beam' }, { lockedMove: 'outrage', lockedTurns: 2 }, { bide: { turns: 1 } }]) {
    const kept = f.b.playerSide.volatile;
    f.b.playerSide.volatile = { ...kept, ...v };
    expect(f.can(), JSON.stringify(v)).toMatchObject({ ok: false, why: NOT_NOW });
    f.b.playerSide.volatile = kept;
  }
  f.b.playerSide.volatile.encore = { slug: 'leaf-blade', turns: 2 };
  expect(f.can().ok).toBe(true);
  // A transformed Ditto holds the stone for nothing.
  const ditto = fight([['132', ['transform', 'splash'], { heldItem: 'sceptilite' }]], [['254', ['splash']]]);
  ditto.move(0);
  expect(ditto.can().ok).toBe(false);
});

test('한 배틀에 한 편이 한 번: 다른 메가스톤도, 살아 돌아온 포켓몬도, 레쿠쟈도 다시 하지 못한다. 상대의 몫은 따로 센다', () => {
  const f = fight([SCEPTILE, ['257', ['splash'], { heldItem: 'blazikenite' }], ['384', ['dragon-ascent', 'splash']]], [['310', ['splash'], { heldItem: 'manectite', megaPlan: true }], SNORLAX], { trainer: true, bag: { 'mega-bracelet': 1, revive: 1 } });
  const first = f.move(1, true);
  expect(first.forms.map((e) => [e.side, e.value]).sort()).toEqual([['enemy', '310-mega'], ['player', '254-mega']]);
  expect(f.b.megaUsed).toEqual({ player: true, enemy: true });
  expect(f.b.megaQueued).toBe(false);
  for (const partyIdx of [1, 2]) {
    f.act({ type: 'switch', partyIdx });
    expect(f.can()).toMatchObject({ ok: false, why: USED, used: true });
    expect(f.move(0, true).forms).toEqual([]);
    expect(f.a.megaKey).toBeUndefined();
  }
  f.b.playerSide.team[0].hp = 0;
  revertForms({ playerSide: { team: [f.b.playerSide.team[0]] } });
  f.act({ type: 'item', itemSlug: 'revive', partyIdx: 0 });
  f.act({ type: 'switch', partyIdx: 0 });
  expect(f.can()).toMatchObject({ ok: false, used: true });
});

test('레쿠쟈: 메가스톤 없이 화룡점정만 배우고 있으면 된다. 도구도 PP도 묻지 않고, 흉내 낸 것은 세지 않는다', () => {
  expect(fight([['384', ['splash']]]).can()).toMatchObject({ ok: false, why: NO_STONE });
  const f = fight([['384', ['dragon-ascent', 'splash'], { heldItem: 'leftovers', ability: 'air-lock' }]]);
  f.a.moves[0].pp = 0;
  expect(f.can()).toMatchObject({ ok: true, key: '384-mega' });
  const said = f.move(1, true).said;
  expect(said).toContain('메가레쿠쟈');
  expect([f.a.ability, f.a.heldItem, f.b.strongWeather]).toEqual(['delta-stream', 'leftovers', 'delta-stream']);
  const mimic = fight([['384', ['splash']]]);
  mimic.a.moves[0] = { slug: 'dragon-ascent', pp: 5, maxPp: 5, mimicOriginal: { slug: 'mimic', pp: 9, maxPp: 10 } };
  expect(mimic.can().ok).toBe(false);
});

/* ------------------------------------------------------------------ order of things */

test('메가진화한 턴부터 새 스피드로 겨룬다. 트릭룸에서는 느린 쪽이 먼저 메가진화하고, 동률은 따로 뽑는다', () => {
  // Bare Speed 100 against 120, as Mega Sceptile far above it.
  const order = (res) => res.events.filter((e) => e.type === 'move').map((e) => e.side);
  const foe = [['143', ['tackle']]];
  const slow = fight([SCEPTILE], foe, { spe: [100, 120] });
  slow.rs.party[0].stats.spe = 100;
  expect(order(slow.move(0))).toEqual(['enemy', 'player']);
  const fast = fight([SCEPTILE], foe, { spe: [100, 120] });
  const res = fast.move(0, true);
  expect(order(res)).toEqual(['player', 'enemy']);
  expect(res.events.findIndex((e) => e.type === 'form')).toBeLessThan(res.events.findIndex((e) => e.type === 'move'));
  // Prankster of the form raises the status move of the same turn.
  const prank = fight([['354', ['will-o-wisp'], { heldItem: 'banettite' }]], [['143', ['tackle']]], { spe: [10, 200] });
  prank.b.enemySide.team[0].stats.spe = 999;
  expect(order(prank.move(0, true))).toEqual(['player', 'enemy']);

  const both = (spe, more = {}) => {
    const f = fight([SCEPTILE], [['310', ['splash'], { heldItem: 'manectite', megaPlan: true }]], { trainer: true, spe });
    Object.assign(f.b, more);
    return f.move(1, true).forms.map((e) => e.side);
  };
  expect(both([100, 90])).toEqual(['player', 'enemy']);
  expect(both([90, 100])).toEqual(['enemy', 'player']);
  expect(both([90, 100], { trickRoomTurns: 4 })).toEqual(['player', 'enemy']);
  roll(0.9);
  expect(both([90, 90])).toEqual(['player', 'enemy']);
  roll(0.1);
  expect(both([90, 90])).toEqual(['enemy', 'player']);
});

test('스위치: 막힌 기술·교체·도구로는 꺼지지 않고, 조건이 안 되는 포켓몬이 나오면 꺼지며, 다음 배틀은 꺼진 채 시작한다', () => {
  const f = fight([SCEPTILE, ['257', ['splash'], { heldItem: 'blazikenite' }], ['133']], [SNORLAX], { bag: { 'mega-bracelet': 1, potion: 2 } });
  f.b.megaQueued = true;
  f.a.moves[0].pp = 0;
  expect(f.move(0).events[0].invalid).toBe(true);
  expect(f.b.megaQueued).toBe(true);
  f.a.hp -= 30;
  expect(f.act({ type: 'item', itemSlug: 'potion', partyIdx: 0 }).forms).toEqual([]);
  expect(f.b.megaQueued).toBe(true);
  expect(f.act({ type: 'switch', partyIdx: 1 }).forms).toEqual([]);
  expect(f.b.megaQueued).toBe(true); // Blaziken can as well
  f.act({ type: 'switch', partyIdx: 2 });
  expect(f.b.megaQueued).toBe(false);
  // Asleep it still mega evolves, it only does not move.
  const sleepy = fight([SCEPTILE]);
  Object.assign(sleepy.a, { status: 'slp', sleepTurns: 3 });
  expect(sleepy.move(0, true).forms).toHaveLength(1);
  const over = fight([SCEPTILE]);
  over.b.megaQueued = true;
  devWinBattle(db, over.b, over.rs);
  expect(over.b.megaQueued).toBe(false);
  expect('megaQueued' in fight([SCEPTILE]).b).toBe(false);
});

test('입는 동안: 앞서 바뀐 특성·나눈 능력치·물붓기가 지워지고, 새 특성의 등장 효과가 한 번 난다. 부스트와 상태이상은 그대로다', () => {
  const f = fight([['310', ['splash'], { heldItem: 'manectite' }]]);
  Object.assign(f.a, { ability: null, originalMoveAbility: 'static', status: 'par' });
  f.b.playerSide.volatile.typeOverride = ['water'];
  f.b.playerSide.stages.atk = 2;
  const res = f.move(0, true);
  expect([f.a.ability, f.a.originalMoveAbility, f.a.status, f.b.playerSide.stages.atk]).toEqual(['intimidate', undefined, 'par', 2]);
  expect(monTypes(db, f.b, 'player')).toEqual(['electric']);
  expect(f.b.enemySide.stages.atk).toBe(-1);
  expect(res.said.match(/위협/g)).toHaveLength(1);
  // Speed Boost already works at the end of that very turn.
  const quick = fight([['257', ['splash'], { heldItem: 'blazikenite' }]]);
  quick.move(0, true);
  expect(quick.b.playerSide.stages.spe).toBe(1);
  // Neutralizing Gas presses down the new Ability too.
  const gas = fight([['310', ['splash'], { heldItem: 'manectite' }]], [['110', ['splash'], { ability: 'neutralizing-gas' }]]);
  gas.move(0, true);
  expect(gas.b.enemySide.stages.atk).toBe(0);
  expect(gas.a.megaKey).toBe('310-mega');
});

/* ------------------------------------------------------------------ the save */

test('저장: 턴마다, 이김·짐·잡음·도망·개발자 승리 뒤에도 파티와 PC에 폼이 남지 않는다', () => {
  // (`fight().act` looks at the party after every single turn.)
  const party = () => [[...SCEPTILE.slice(0, 2), { ...SCEPTILE[2], level: 50 }]];
  const own = (f) => [f.rs.party[0].stats, f.rs.party[0].ability];
  const ended = {
    win: (f) => { f.d.hp = 1; return f.move(0); },
    caught: (f) => { roll(0); f.d.hp = 1; return f.act({ type: 'ball', itemSlug: 'master-ball' }); },
    fled: (f) => { f.a.stats.spe = 999; return f.act({ type: 'run' }); },
    lose: (f) => { f.a.hp = 1; f.d.moves = [{ slug: 'swift', pp: 9, maxPp: 9 }]; return f.move(1); },
    dev: (f) => devWinBattle(db, f.b, f.rs),
  };
  for (const [how, end] of Object.entries(ended)) {
    roll(0.5);
    const f = fight(party(), [SNORLAX], { bag: { 'mega-bracelet': 1, 'master-ball': 1 } });
    f.rs.pcBoxes = Array.from({ length: 3 }, () => []);
    const before = structuredClone(own(f));
    const gained = f.rs.party[0].level;
    f.move(1, true);
    expect(f.b.playerSide.team[0].megaKey, how).toBe('254-mega');
    end(f);
    expect(f.b.outcome, how).toBeTruthy();
    clean(f.rs);
    for (const side of [f.b.playerSide, f.b.enemySide]) for (const m of side.team) expect([m.megaKey, m.preMega], how).toEqual([undefined, undefined]);
    if (f.rs.party[0].level === gained) expect(own(f), how).toEqual(before);
    expect(f.rs.hoenn.megaSeen, how).toEqual(['254-mega']);
    expect(f.rs.party[0].heldItem, how).toBe('sceptilite');
  }
});

test('저장: 싸우는 중에 레벨이 오르면 메가 모습과 본디 모습이 모두 새 레벨이 되고, 변신 뒤에도 본디 값이 적힌다', () => {
  const f = fight([['254', ['leaf-blade', 'splash'], { heldItem: 'sceptilite', level: 20 }]], [['242', ['splash'], { level: 60 }], ['129', ['splash'], { level: 5 }]], { trainer: true });
  f.move(1, true);
  f.d.hp = 1;
  f.move(0);
  const [mine, saved] = [f.a, f.rs.party[0]];
  expect(saved.level).toBeGreaterThan(20);
  expect(mine.level).toBe(saved.level);
  expect(mine.megaKey).toBe('254-mega');
  const as = (sp) => STATS.map((s) => calcStats(sp, saved.level, saved.ivs, saved.evs, saved.nature, db.rules)[s]);
  expect(STATS.map((s) => mine.stats[s])).toEqual(as(FORMS['254-mega']));
  expect(STATS.map((s) => saved.stats[s])).toEqual(as(db.pokedex.species['254']));

  const turned = fight([['254', ['transform', 'splash'], { heldItem: 'sceptilite', ability: 'overgrow' }]]);
  turned.move(1, true);
  turned.move(0);
  expect(turned.a.preTransform).toBeTruthy();
  turned.act({ type: 'run' });
  clean(turned.rs);
});

test('저장: 메가진화한 배틀은 JSON을 오가도 똑같이 이어지고, 새 칸이 없는 옛 배틀도 끝까지 간다', () => {
  const start = () => {
    const f = fight([SCEPTILE], [['143', ['tackle']]]);
    return f;
  };
  roll(0.5);
  const f = start();
  f.move(1, true);
  const kept = JSON.parse(JSON.stringify(f.rs));
  const other = kept.activeBattle || JSON.parse(JSON.stringify(f.b));
  expect(formOf(db, other.playerSide.team[0])).toBe(FORMS['254-mega']);
  const one = f.move(0);
  const two = stepBattle(db, other, { type: 'move', moveIdx: 0 }, kept);
  expect(two.events).toEqual(one.events);
  const old = start();
  for (const k of ['megaUsed', 'megaQueued', 'megaMet', 'strongWeather']) expect(k in old.b).toBe(false);
  for (let i = 0; i < 60 && !old.b.outcome; i += 1) old.move(0);
  expect(old.b.outcome).toBeTruthy();
});

test('마지막 포켓몬이 메가진화해 함께 쓰러지면 진 것이다', () => {
  const f = fight([['376', ['explosion'], { heldItem: 'metagrossite' }]], [['143', ['splash'], { hp: 1 }]]);
  f.move(0, true);
  expect([f.a.hp, f.d.hp, f.b.outcome]).toEqual([0, 0, 'lose']);
  clean(f.rs);
});

/* ------------------------------------------------------------------ Primal Reversion */

test('원시회귀: 구슬을 지니면 나오는 순간 저절로. 한 번의 기회를 쓰지 않고, 쓰러졌다 살아나면 또 한다', () => {
  const f = fight([['382', ['surf', 'splash'], { heldItem: 'blue-orb', ability: 'drizzle' }], SCEPTILE, ['383', ['splash'], { heldItem: 'red-orb', ability: 'drought' }]], [SNORLAX], { bag: { revive: 1, 'mega-bracelet': 1 } });
  expect([f.a.megaKey, f.a.ability, f.b.strongWeather, f.b.weather]).toEqual(['382-primal', 'primordial-sea', 'primordial-sea', 'rain']);
  expect(f.intro).toContain('원시회귀');
  expect(f.b.megaUsed).toBeUndefined();
  f.act({ type: 'switch', partyIdx: 1 });
  expect(f.b.strongWeather).toBeUndefined();
  expect(f.move(1, true).forms.map((e) => e.cause)).toEqual(['mega']);
  const red = f.act({ type: 'switch', partyIdx: 2 });
  expect(red.forms.map((e) => [e.value, e.cause])).toEqual([['383-primal', 'primal']]);
  expect(red.events.findIndex((e) => e.type === 'form')).toBeLessThan(red.events.findIndex((e) => e.type === 'weather' && e.strong));
  expect(f.b.megaUsed).toMatchObject({ player: true });
  // It fell and was brought back: the orb works again.
  const blue = f.b.playerSide.team[0];
  Object.assign(blue, { hp: 0, stats: { ...blue.preMega.stats }, ability: blue.preMega.ability });
  delete blue.megaKey;
  delete blue.preMega;
  f.act({ type: 'item', itemSlug: 'revive', partyIdx: 0 });
  expect(f.act({ type: 'switch', partyIdx: 0 }).forms.map((e) => e.value)).toEqual(['382-primal']);
});

test('원시회귀: 야생의 표지 전설은 구슬 없이 하고, 잡으면 본디 모습으로 들어온다', () => {
  const f = fight([SCEPTILE], [['383', ['splash'], { primal: true, ability: 'drought', level: 45 }]], { bag: { 'mega-bracelet': 1, 'master-ball': 1 } });
  expect([f.d.megaKey, f.d.heldItem ?? null]).toEqual(['383-primal', null]);
  roll(0);
  f.act({ type: 'ball', itemSlug: 'master-ball' });
  expect(f.b.outcome).toBe('caught');
  expect(f.rs.party).toHaveLength(2);
  expect([f.rs.party[1].key, f.rs.party[1].ability, 'primal' in f.rs.party[1]]).toEqual(['383', 'drought', false]);
});

test('원시회귀: 두 편이 함께면 빠른 쪽부터라 늦은 쪽의 날씨가 남고, 변신한 메타몽은 하지 않는다. 싸우는 중에 받은 구슬도 듣는다', () => {
  const pair = (spe) => fight([['382', ['splash'], { heldItem: 'blue-orb' }]], [['383', ['splash'], { primal: true }]], { spe });
  expect(pair([200, 100]).b.strongWeather).toBe('desolate-land');
  expect(pair([100, 200]).b.strongWeather).toBe('primordial-sea');
  const ditto = fight([['132', ['transform', 'splash'], { heldItem: 'blue-orb' }]], [['382', ['splash']]]);
  ditto.move(0);
  ditto.move(0);
  expect(ditto.a.megaKey).toBeUndefined();
  const given = fight([['133', ['trick'], { heldItem: 'red-orb' }]], [['383', ['splash']]]);
  // The orb and Groudon belong together: once it holds it nobody takes it away, but it can be handed over.
  given.move(0);
  expect(given.d.heldItem === 'red-orb' ? given.d.megaKey : '383-primal').toBe('383-primal');
});

/* ------------------------------------------------------------------ the three weathers */

const WATER = ['130', ['surf', 'soak', 'rain-dance', 'splash']];
const FIRE = ['6', ['flamethrower', 'will-o-wisp', 'sunny-day', 'splash']];
const LAND = ['383', ['splash'], { heldItem: 'red-orb' }];
const SEA = ['382', ['splash'], { heldItem: 'blue-orb' }];
const dmg = (f, slug, side = 'player') => computeDamage(db, f.b, side, db.moves[slug], { fixedRandom: 1 }).damage;

test('끝의대지·시작의바다: 물·불꽃 공격기술이 사라지고, 변화기술은 된다. PP는 줄고 상대 특성은 일어나지 않는다', () => {
  for (const [foe, mine, swallowed, status, stronger] of [[LAND, WATER, 'surf', 'soak', 'flamethrower'], [SEA, FIRE, 'flamethrower', 'will-o-wisp', 'surf']]) {
    const f = fight([mine], [foe]);
    const { hp } = f.d;
    const pp = f.a.moves[0].pp;
    const { said, events } = f.move(0);
    expect(events.some((e) => e.type === 'damage' && e.side === 'enemy'), swallowed).toBe(false);
    expect([f.d.hp, f.a.moves[0].pp], swallowed).toEqual([hp, pp - 1]);
    expect(said, swallowed).toContain(`${db.moves[swallowed].nameKo}!`);
    expect(estimateMoveDamage(db, f.b, 'player', db.moves[swallowed]), swallowed).toMatchObject({ damage: 0, eff: 0 });
    f.move(1);
    expect(status === 'soak' ? monTypes(db, f.b, 'enemy') : f.d.status, status).toEqual(status === 'soak' ? ['water'] : 'brn');
    // Its own type hits half as hard again.
    const strong = dmg(f, stronger, 'enemy');
    f.b.weather = null;
    expect(strong / dmg(f, stronger, 'enemy'), stronger).toBeCloseTo(1.5, 1);
  }
  // The final type counts: Pixilate and the rest aside, Weather Ball is Fire under that sun and Water under that rain.
  const ball = fight([['351', ['weather-ball']]], [LAND]);
  expect(resolveMoveType(ball.b, db.moves['weather-ball'], db)).toBe('fire');
  // A two-turn move that will be Fire does not even start to charge.
  const solar = fight([['130', ['dive', 'splash']]], [LAND]);
  solar.move(0);
  expect(solar.b.playerSide.volatile.charging || null).toBeNull();
});

test('전용 날씨: 보통 날씨의 기술과 특성은 덮지 못하고, 전용끼리는 나중 것이 이기며, 턴이 지나도 그치지 않는다', () => {
  const f = fight([WATER, ['279', ['splash'], { ability: 'drizzle' }], SEA], [LAND]);
  expect(f.move(2).said).toContain('하지만 실패했다!');
  f.act({ type: 'switch', partyIdx: 1 });
  expect([f.b.weather, f.b.strongWeather]).toEqual(['sun', 'desolate-land']);
  for (let i = 0; i < 9; i += 1) f.move(0);
  expect([f.b.weather, f.b.strongWeather]).toEqual(['sun', 'desolate-land']);
  f.act({ type: 'switch', partyIdx: 2 });
  expect([f.b.weather, f.b.strongWeather]).toEqual(['rain', 'primordial-sea']);
  // Ordinary sun shining already: the strong one still takes its place.
  const sunny = fight([['133', ['splash']], LAND]);
  Object.assign(sunny.b, { weather: 'sun', weatherTurns: 3 });
  sunny.act({ type: 'switch', partyIdx: 1 });
  expect([sunny.b.strongWeather, sunny.b.weatherTurns]).toEqual(['desolate-land', 0]);
});

test('전용 날씨: 부른 쪽이 물러나거나 쓰러지거나 특성을 잃으면 바로 그치고, 같은 특성이 남아 있으면 이어진다', () => {
  const gone = (f) => [f.b.weather, f.b.strongWeather];
  const left = fight([LAND, ['133']]);
  expect(left.act({ type: 'switch', partyIdx: 1 }).said).toContain('가라앉았다');
  expect(gone(left)).toEqual([null, undefined]);
  const fell = fight([['143', ['tackle']]], [LAND, ['133']], { trainer: true, spe: [999, 1] });
  fell.d.hp = 1;
  fell.move(0);
  expect(gone(fell)).toEqual([null, undefined]);
  const acid = fight([['143', ['gastro-acid']]], [LAND]);
  acid.move(0);
  expect(gone(acid)).toEqual([null, undefined]);
  const two = fight([LAND, ['133']], [LAND]);
  two.act({ type: 'switch', partyIdx: 1 });
  expect(gone(two)).toEqual(['sun', 'desolate-land']);
  // The weather of the place comes back.
  const place = fight([LAND, ['133']]);
  place.b.baseWeather = 'rain';
  place.act({ type: 'switch', partyIdx: 1 });
  expect(gone(place)).toEqual(['rain', undefined]);
  // The battle is over: not a word about the weather.
  const last = fight([['143', ['tackle']]], [LAND], { spe: [999, 1] });
  last.d.hp = 1;
  expect(last.move(0).said).not.toContain('가라앉았다');
});

test('에어록·날씨부정: 전용 날씨가 있어도 물기술이 살고 1.5배도 없다. 날씨 자체는 남는다', () => {
  for (const ability of ['air-lock', 'cloud-nine']) {
    const f = fight([['130', ['surf', 'splash'], { ability }]], [LAND]);
    const { hp } = f.d;
    f.move(0);
    expect(f.d.hp, ability).toBeLessThan(hp);
    expect(f.b.strongWeather, ability).toBe('desolate-land');
    const hushed = dmg(f, 'flamethrower', 'enemy');
    f.a.ability = null;
    expect(dmg(f, 'flamethrower', 'enemy') / hushed, ability).toBeCloseTo(1.5, 1);
  }
});

test('델타스트림: 비행의 약점만 등배가 된다. 스텔스록은 그대로 아프고, 솔라빔·광합성은 날씨가 없는 것과 같다', () => {
  const f = fight([['384', ['dragon-ascent', 'splash']], ['133']], [['143', ['splash']]]);
  const eff = (slug) => estimateMoveDamage(db, f.b, 'enemy', db.moves[slug]).eff;
  const before = ['rock-slide', 'ice-beam', 'earthquake', 'dragon-pulse', 'thunderbolt'].map(eff);
  f.move(1, true);
  expect(before).toEqual([2, 4, 0, 2, 1]);
  expect(['rock-slide', 'ice-beam', 'earthquake', 'dragon-pulse', 'thunderbolt'].map(eff)).toEqual([1, 2, 0, 2, 0.5]);
  expect(f.b.weather).toBe('wind');
  expect(resolveMoveType(f.b, db.moves['weather-ball'], db)).toBe('normal');
  const solar = dmg(f, 'solar-beam', 'enemy');
  delete f.b.strongWeather;
  f.b.weather = null;
  expect(dmg(f, 'solar-beam', 'enemy')).toBe(solar);
});

/* ------------------------------------------------------------------ abilities and items */

test('새 특성: 단단한발톱 1.3배, 메가런처·옹골찬턱 1.5배, 스킨 셋은 노말을 바꾸고 1.2배, 부자유친은 두 번(둘째 1/4)', () => {
  const ratio = (ability, slug, foe = '143') => {
    const f = fight([['133', [slug]]], [[foe, ['splash']]]);
    const bare = dmg(f, slug);
    f.a.ability = ability;
    return dmg(f, slug) / bare;
  };
  const near = (got, by, why) => expect(Math.abs(got - by), why).toBeLessThan(0.06);
  near(ratio('tough-claws', 'x-scissor'), 1.3, 'contact');
  near(ratio('tough-claws', 'earthquake'), 1, 'no contact');
  near(ratio('mega-launcher', 'dark-pulse'), 1.5, 'pulse');
  near(ratio('strong-jaw', 'crunch'), 1.5, 'bite');
  near(ratio('strong-jaw', 'x-scissor'), 1, 'no bite');
  for (const [ability, type] of [['pixilate', 'fairy'], ['aerilate', 'flying'], ['refrigerate', 'ice']]) {
    const f = fight([['94', ['hyper-voice', 'flamethrower', 'hidden-power'], { ability }]]);
    expect([resolveMoveType(f.b, db.moves['hyper-voice'], db), resolveMoveType(f.b, db.moves.flamethrower, db)], ability).toEqual([type, 'fire']);
    expect(resolveMoveType(f.b, db.moves['hidden-power'], db), ability).not.toBe(undefined);
    near(ratio(ability, 'hyper-voice') * 1.5, 1.2, ability); // Eevee loses its own-type bonus
  }
  const hits = (slug, foe = SNORLAX) => {
    const f = fight([['115', [slug], { ability: 'parental-bond', level: 40 }]], [foe]);
    return f.move(0).events.filter((e) => e.type === 'damage' && e.side === 'enemy').map((e) => e.value);
  };
  const [one, two] = hits('body-slam');
  expect(two / one).toBeCloseTo(0.25, 1);
  expect(hits('seismic-toss')).toEqual([40, 40]);
  expect(hits('double-hit')).toHaveLength(2);
});

test('짝이 맞는 메가스톤·구슬은 빼앗기지도 떨어지지도 바뀌지도 던져지지도 않는다. 짝이 아니면 보통 도구다', () => {
  for (const slug of ['knock-off', 'thief', 'trick', 'covet']) {
    const mate = fight([['143', [slug]]], [['254', ['splash'], { heldItem: 'sceptilite' }]]);
    mate.move(0);
    expect([mate.d.heldItem, mate.a.heldItem ?? null], slug).toEqual(['sceptilite', null]);
    const other = fight([['143', [slug]]], [['133', ['splash'], { heldItem: 'sceptilite' }]]);
    other.move(0);
    expect(other.d.heldItem ?? null, slug).toBeNull();
  }
  const mine = fight([['254', ['trick', 'fling'], { heldItem: 'sceptilite' }]], [['143', ['splash'], { heldItem: 'leftovers' }]]);
  expect(mine.move(0).said).toContain('실패');
  expect(mine.move(1).said).toContain('실패');
  expect([mine.a.heldItem, mine.d.heldItem]).toEqual(['sceptilite', 'leftovers']);
  const orb = fight([['143', ['knock-off']]], [['383', ['splash'], { heldItem: 'red-orb' }]]);
  orb.move(0);
  expect(orb.d.heldItem).toBe('red-orb');
  // Knock Off is stronger only against an item it can knock off.
  const power = (key) => { const f = fight([['143', ['knock-off']]], [[key, ['splash'], { heldItem: 'sceptilite' }]]); const held = dmg(f, 'knock-off'); f.d.heldItem = null; return held / dmg(f, 'knock-off'); };
  expect(power('133')).toBeCloseTo(1.5, 1);
  expect(power('254')).toBe(1);
});

/* ------------------------------------------------------------------ the foe and the speed mode */

test('상대: 팀 자료의 mega 표시가 있는 포켓몬만, 처음 기술을 쓰는 차례에 한다. 주인공이 교체·도구를 써도 기술보다 먼저다', () => {
  const team = (more) => ({ party: [{ key: '310', level: 50, moves: ['splash'], heldItem: 'manectite', ability: 'static', ...more }] });
  const start = (more) => {
    const rs = { party: [make(['133', ['splash']]), make(['143'])], bag: { potion: 1 } };
    const b = createBattle(db, { kind: 'trainer', enemyTrainer: { id: 'b', nameKo: '암페어', boss: true, ...team(more) }, regionState: rs });
    return { rs, b };
  };
  const silent = start({});
  expect(stepBattle(db, silent.b, { type: 'move', moveIdx: 0 }, silent.rs).events.some((e) => e.type === 'form')).toBe(false);
  for (const action of [{ type: 'move', moveIdx: 0 }, { type: 'switch', partyIdx: 1 }]) {
    const { rs, b } = start({ mega: true });
    const { events } = stepBattle(db, b, action, rs);
    const at = (type) => events.findIndex((e) => e.type === type && e.side === 'enemy');
    expect(events[at('form')], action.type).toMatchObject({ value: '310-mega', cause: 'mega' });
    expect(at('form'), action.type).toBeLessThan(at('move'));
    if (action.type === 'switch') expect(events.findIndex((e) => e.type === 'switch')).toBeLessThan(at('form'));
    expect(b.megaUsed).toEqual({ player: false, enemy: true });
  }
  // The data of a team never lets a wild one or the wrong stone through.
  const wrong = start({ mega: true, heldItem: 'leftovers' });
  expect(canMega(db, null, wrong.b, 'enemy').ok).toBe(false);
});

test('스피드 모드: 스스로 켜지 않고, 켜 두었으면 메가 모습으로 어림해 함께 보낸다. 배틀은 바꾸지 않는다', () => {
  const f = fight([['254', ['leaf-blade', 'dragon-claw'], { heldItem: 'sceptilite' }]]);
  expect(chooseSmartPlayerAction(db, f.b, f.rs).mega).toBeUndefined();
  f.b.megaQueued = true;
  const before = JSON.stringify(f.b);
  const action = chooseSmartPlayerAction(db, f.b, f.rs);
  expect(action).toMatchObject({ type: 'move', mega: true });
  expect(JSON.stringify(f.b)).toBe(before);
  expect(f.act(action).forms.map((e) => e.value)).toEqual(['254-mega']);
  expect(chooseSmartPlayerAction(db, f.b, f.rs).mega).toBeUndefined();
});

test('viewMega·applyMega: 어림한 배틀은 진짜를 건드리지 않고, 두 번 입히지 않는다', () => {
  const f = fight([SCEPTILE]);
  const before = JSON.stringify(f.b);
  const view = viewMega(db, f.b, 'player', '254-mega');
  expect(monTypes(db, view, 'player')).toEqual(['grass', 'dragon']);
  expect(JSON.stringify(f.b)).toBe(before);
  expect(applyMega(db, f.b, 'player', '257-mega')).toBeNull();
  expect(applyMega(db, f.b, 'player', '254-mega')).toMatchObject({ key: '254-mega', cause: 'mega' });
  expect(applyMega(db, f.b, 'player', '254-mega')).toBeNull();
  revertForms(f.b);
  revertForms(f.b);
  expect(f.a.stats).toEqual(f.rs.party[0].stats);
});

test('상대의 메가진화: 물러나는 쪽을 뒤쫓을 때는 먼저, 약을 쓰는 쪽에게는 약 다음에 한다', () => {
  const start = (hp) => {
    const rs = { party: [make(['143', ['splash'], { hp }]), make(['143'])], bag: { potion: 1 } };
    const enemyTrainer = { id: 'b', nameKo: '암페어', boss: true, party: [{ key: '310', level: 50, moves: ['pursuit'], heldItem: 'manectite', ability: 'static', mega: true }] };
    return { rs, b: createBattle(db, { kind: 'trainer', enemyTrainer, regionState: rs }) };
  };
  const away = start(200);
  const left = stepBattle(db, away.b, { type: 'switch', partyIdx: 1 }, away.rs).events;
  const form = (list) => list.findIndex((e) => e.type === 'form' && e.side === 'enemy');
  expect(form(left)).toBeGreaterThanOrEqual(0);
  expect(form(left)).toBeLessThan(left.findIndex((e) => e.type === 'switch' && e.side === 'player'));
  const cured = start(100);
  const healed = stepBattle(db, cured.b, { type: 'item', itemSlug: 'potion', partyIdx: 0 }, cured.rs).events;
  const potion = healed.findIndex((e) => /상처약/.test(e.text || ''));
  expect(potion).toBeGreaterThanOrEqual(0);
  expect(form(healed)).toBeGreaterThan(potion);
});

test('사당의 전설은 대표 기술을 쓴다: 그란돈 단애의칼, 가이오가 근원의파동', () => {
  const story = gameData('hoenn_story');
  for (const id of ['hn08_primal_legend', 'hn_pg_mirror_primal']) for (const variant of ['ruby', 'sapphire']) {
    const rs = { variant, party: [], bag: {} };
    const stage = getStage({ ...db, story }, id, rs);
    const mon = makeWildBoss({ ...db, story }, stage, rs);
    expect(mon.moves.map((m) => m.slug), `${id} ${variant}`).toEqual(stage.wildBoss.moves);
    expect(mon.moves.map((m) => m.slug), `${id} ${variant}`).toContain({ 383: 'precipice-blades', 382: 'origin-pulse' }[mon.key]);
  }
});

/* ------------------------------------------------------------------ the switch on the page */

const BASE = '/v2/games/pokemon/';
async function mountSwitch(page, { width, pocket, regionId = 'hoenn', bracelet = true, stone = true, used = false }) {
  await page.setViewportSize({ width, height: 844 });
  await page.goto(`http://127.0.0.1:${process.env.PK_PORT || '4173'}${BASE}style.css`);
  await page.setContent(`<!doctype html><div class="game-host" data-game="pokemon"><div class="pk-root${pocket ? ' is-pocket' : ''}"><div class="pk-controls"></div></div></div>`);
  await page.addStyleTag({ url: '/v2/style.css' });
  await page.addStyleTag({ url: `${BASE}style.css` });
  await page.evaluate(async ([base, opt]) => {
    const json = (name) => fetch(`${base}data/${name}.json`).then((r) => r.json());
    const names = ['moves', 'rules', 'pokedex', 'items', 'abilities'];
    const data = Object.fromEntries(await Promise.all(names.map(async (n) => [n, await json(n)])));
    data.region = (await json('regions')).find((r) => r.id === opt.regionId);
    const { createMon } = await import(`${base}engine/pokemon.mjs`);
    const { createBattle } = await import(`${base}engine/battle.mjs`);
    const { renderControls } = await import(`${base}ui/battle_controls.mjs`);
    const { ensureMenuStyles } = await import(`${base}ui/menu_kit.mjs`);
    ensureMenuStyles(); // as main.mjs does
    const mon = createMon(data, '254', 50, { moves: ['leaf-blade', 'dragon-pulse', 'earthquake', 'protect'] });
    if (opt.stone) mon.heldItem = 'sceptilite';
    const rs = { party: [mon], bag: opt.bracelet ? { 'mega-bracelet': 1 } : {} };
    const battle = createBattle(data, { kind: 'wild', wildMon: createMon(data, '143', 50), regionState: rs });
    if (opt.used) battle.megaUsed = { player: true, enemy: false };
    window.__said = [];
    const paint = () => renderControls(document.querySelector('.pk-controls'), {
      db: data, battle, party: battle.playerSide.team, bag: rs.bag, mode: 'battle', subView: 'moves', playerMon: battle.playerSide.team[0], enemyMon: battle.enemySide.team[0],
      onSay: (text) => window.__said.push(text), onToggleMega: () => { battle.megaQueued = !battle.megaQueued; paint(); }, onSetSubView: () => {},
    });
    paint();
  }, [BASE, { regionId, bracelet, stone, used }]);
  return page.locator('.pk-mega-btn');
}

for (const width of [320, 390]) {
  test(`스위치(폰 ${width}): 돌아가기 위 42×58, 사이 4, 돌아가기 42×54. 기술 칸은 그대로고 눌러서 켜고 끈다`, async ({ page }) => {
    const before = await mountSwitch(page, { width, pocket: true, bracelet: false });
    await expect(before).toHaveCount(0);
    const box = (selector) => page.locator(selector).evaluateAll((list) => list.map((n) => { const r = n.getBoundingClientRect(); return [r.width, r.height].map(Math.round); }));
    const moves = await box('.pk-move-btn');
    const mega = await mountSwitch(page, { width, pocket: true });
    await expect(mega).toHaveAttribute('data-pk-mega', 'ready');
    await expect(mega).toHaveAttribute('aria-checked', 'false');
    expect(await box('.pk-move-btn')).toEqual(moves);
    expect([await box('.pk-mega-btn'), await box('.pk-pt-back')]).toEqual([[[42, 58]], [[42, 54]]]);
    const [top, below] = [await mega.boundingBox(), await page.locator('.pk-pt-back').boundingBox()];
    expect(Math.round(below.y - top.y - top.height)).toBe(4);
    await mega.click();
    await expect(page.locator('.pk-mega-btn')).toHaveAttribute('aria-checked', 'true');
    if (process.env.PK_SHOTS_DIR) await page.screenshot({ path: `${process.env.PK_SHOTS_DIR}/mega-switch-${width}.png` });
    await page.locator('.pk-mega-btn').click();
    await expect(page.locator('.pk-mega-btn')).toHaveAttribute('aria-checked', 'false');
  });
}

test('스위치: 할 수 없으면 까닭을 말하고, 이미 썼으면 `썼어요`, 규칙이 없는 지방에는 없다', async ({ page }) => {
  const off = await mountSwitch(page, { width: 390, pocket: true, stone: false });
  await expect(off).toHaveAttribute('aria-disabled', 'true');
  await off.click({ force: true }); // it is no `disabled` button: a press says why
  expect(await page.evaluate(() => window.__said)).toEqual([NO_STONE]);
  const used = await mountSwitch(page, { width: 390, pocket: true, used: true });
  await expect(used).toHaveText('썼어요');
  const wide = await mountSwitch(page, { width: 1200, pocket: false });
  await expect(wide.locator('.is-long')).toBeVisible();
  await expect(wide.locator('.is-short')).toBeHidden();
  for (const regionId of othersOf('hoenn')) await expect(await mountSwitch(page, { width: 390, pocket: true, regionId })).toHaveCount(0);
});

test('무대: 상대의 메가·원시 모습은 모두 폰에서도 넓은 화면에서도 무대 위로 잘리지 않는다', async ({ page }) => {
  test.setTimeout(120000);
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto(`http://127.0.0.1:${process.env.PK_PORT || '4173'}${BASE}style.css`);
  await page.setContent('<!doctype html><div class="game-host" data-game="pokemon"></div>');
  await page.addStyleTag({ url: '/v2/style.css' });
  await page.addStyleTag({ url: `${BASE}style.css` });
  await page.evaluate(async ([base, forms]) => {
    window.__pkFastAnim = true;
    const json = (name) => fetch(`${base}data/${name}.json`).then((r) => r.json());
    const names = ['moves', 'rules', 'pokedex', 'items', 'abilities', 'sprite_metrics'];
    const data = Object.fromEntries(await Promise.all(names.map(async (n) => [n, await json(n)])));
    data.region = (await json('regions')).find((r) => r.id === 'hoenn');
    const [{ createMon }, { createBattle }, { applyMega }, { createStageUI }, { getPokemonSprite, getSpriteTopTrim, loadSpriteMetrics }] = await Promise.all(
      ['engine/pokemon', 'engine/battle', 'engine/mega', 'ui/stage', 'ui/assets'].map((n) => import(`${base}${n}.mjs`)));
    await loadSpriteMetrics?.();
    const ui = createStageUI(document.querySelector('.game-host'), {});
    /** Everything drawn above the edge of the stage, in shares of the picture. */
    window.cutOff = async () => {
      const out = [];
      for (const [key, form] of forms) {
        const mon = createMon(data, form.base, 50, { shiny: false });
        const battle = createBattle(data, { kind: 'wild', wildMon: mon, regionState: { party: [createMon(data, '143', 50)], bag: {} } });
        if (!applyMega(data, battle, 'enemy', key)) { out.push(`${key} 변신 못 함`); continue; }
        // What main.mjs hands over: who stands on the field, by name.
        const view = { ...battle, playerMon: battle.playerSide.team[0], enemyMon: battle.enemySide.team[0] };
        const img = ui.stageEl.querySelector('.pk-sprite-enemy');
        const file = getPokemonSprite(form, 'front', false).split('/').pop();
        ui.updateBattleState(data, view);
        for (let i = 0; i < 50 && !(img.src.includes(file) && img.complete); i += 1) await new Promise((done) => { setTimeout(done, 20); });
        const [pic, box] = [img.getBoundingClientRect(), ui.stageEl.getBoundingClientRect()];
        const trim = getSpriteTopTrim(img.src);
        if (!img.classList.contains('pk-is-mega')) out.push(`${key} 큰 그림이 아님 ${img.src.split('/').pop()}`);
        if (pic.top + pic.height * trim < box.top - 0.5) out.push(`${key} ${Math.round(box.top - pic.top - pic.height * trim)}px`);
      }
      return out;
    };
  }, [BASE, REAL]);
  for (const [width, height] of [[320, 640], [1180, 600]]) {
    await page.setViewportSize({ width, height });
    expect(await page.evaluate(() => window.cutOff()), `${width}×${height}`).toEqual([]);
  }
});
