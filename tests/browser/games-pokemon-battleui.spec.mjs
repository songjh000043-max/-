/** 배틀 화면과 스피드 모드: 배틀 가방, 대상 고르기, 파티판, 볼 문구, 교체할지 묻기, 결과만 보는 배틀. */
import { test, expect } from '@playwright/test';
import { openFromMenu, pressAway } from './games-kit.mjs';
import { readFileSync } from 'node:fs';
import { createEmptyRegionState, normalizeRegionState } from '../../public/v2/games/pokemon/engine/state.mjs';
import { createMon } from '../../public/v2/games/pokemon/engine/pokemon.mjs';
import * as engine from '../../public/v2/games/pokemon/engine/battle.mjs';
import * as speed from '../../public/v2/games/pokemon/engine/speed.mjs';

const json = (name) => JSON.parse(readFileSync(new URL('../../public/v2/games/pokemon/data/' + name + '.json', import.meta.url)));
const db = { pokedex: json('pokedex'), moves: json('moves'), items: json('items'), abilities: json('abilities'), rules: json('rules'), story: json('sinnoh_story'), world: json('sinnoh_world') };
const ROAD = 'ch02_route_203';
const mon = (key, level, more = {}, opts = {}) => Object.assign(createMon(db, key, level, { shiny: false, ...opts }), more);
const TRAINER = { titleKo: '반바지꼬마', nameKo: '용태', prizeMult: 4, party: [{ key: '399', level: 5 }, { key: '396', level: 6 }] };
const region = (party, extra = {}) => Object.assign(createEmptyRegionState('sinnoh'), { started: true, stageId: ROAD, money: 1000, party, ...extra });
const wild = (rs, over = {}) => engine.createBattle(db, { kind: 'wild', wildMon: mon('399', 5), catchable: true, stageId: ROAD, regionState: rs, ...over });
const trainer = (rs, over = {}) => engine.createBattle(db, { kind: 'trainer', enemyTrainer: structuredClone(TRAINER), stageId: ROAD, regionState: rs, ...over });

/** Same dice for two runs: the engine only uses Math.random. */
function seeded(seed, run) {
  const real = Math.random;
  let a = seed;
  Math.random = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  try { return run(); } finally { Math.random = real; }
}

/* ------------------------------ 규칙 ------------------------------ */

test('배틀 가방 목록: 있으면 반드시 쓸 수 있고, 쓸 수 있는데 빠진 도구도 없다', () => {
  const listedWild = [];
  for (const [slug, def] of Object.entries(db.items)) {
    for (const kind of ['wild', 'trainer']) {
      // Somebody hurt, ailing, out of PP and fainted: every item that works in a battle finds a taker.
      // L-121: a charmed one too, since the red flute cools a charmed heart (Hoenn, Wave 2).
      const works = [null, 'psn', 'tox', 'brn', 'par', 'slp', 'frz', 'confused', 'charmed'].some((state) => [0, 1].some((partyIdx) => {
        const status = ['confused', 'charmed'].includes(state) ? null : state;
        const hurt = mon('392', 40, { status, hp: 20 });
        hurt.moves[0].pp = 0;
        const rs = region([hurt, mon('398', 40, { hp: 0 })], { bag: { [slug]: 1 } });
        const battle = (kind === 'wild' ? wild : trainer)(rs);
        if (state === 'confused') battle.playerSide.volatile.confusion = 3;
        if (state === 'charmed') battle.playerSide.volatile.attract = true;
        const res = engine.stepBattle(db, battle, { type: def.pocket === 'balls' ? 'ball' : 'item', itemSlug: slug, partyIdx }, rs);
        return !res.events[0]?.invalid;
      }));
      const listed = engine.isBattleItem({ catchable: kind === 'wild', canRun: kind === 'wild' }, def);
      expect(listed, `${kind} ${slug}`).toBe(works);
      if (listed && kind === 'wild') listedWild.push(slug);
    }
  }
  const kindOf = (kind) => listedWild.filter((slug) => engine.battleItemKind(db.items[slug]) === kind);
  expect(kindOf('ball')).toHaveLength(23); // 14 + 성도 Wave 1의 9개(규토리볼 7, 콤페볼, 사파리볼)
  expect([...kindOf('boost'), ...kindOf('side'), ...kindOf('flee')].sort()).toEqual(
    ['dire-hit', 'guard-spec', 'poke-doll', 'poke-toy', 'x-accuracy', 'x-attack', 'x-defense', 'x-sp-atk', 'x-sp-def', 'x-speed']);
  for (const slug of ['repel', 'super-repel', 'max-repel', 'escape-rope']) {
    expect(listedWild).not.toContain(slug);
    expect(db.items[slug].pocket).toBe('held');
  }
  for (const slug of ['rare-candy', 'hp-up', 'jolly-mint']) expect(listedWild).not.toContain(slug);
});

test('볼 문구에는 흔들린 횟수나 괄호가 없고, 실패한 말은 횟수마다 다르다', () => {
  const lines = new Set();
  for (let seed = 1; seed < 160; seed += 1) {
    seeded(seed, () => {
      const rs = region([mon('392', 40)], { bag: { 'poke-ball': 1 } });
      const battle = wild(rs, { wildMon: mon('130', 40) });
      const { events } = engine.stepBattle(db, battle, { type: 'ball', itemSlug: 'poke-ball' }, rs);
      const ball = events.find((e) => e.type === 'ball');
      expect(ball.text).toBe('몬스터볼을 던졌다!');
      if (!ball.caught) lines.add(events[events.indexOf(ball) + 1].text);
      for (const e of events) expect(e.text || '', e.text).not.toMatch(/[()（）]|흔들림|\d번/);
    });
  }
  expect(lines.size).toBeGreaterThanOrEqual(3);
  expect(new Set([0, 1, 2, 3].map((n) => engine.brokeFreeLine(n, '우파'))).size).toBe(4);
});

test('회복 도구는 언제나 대상을 고르고, 못 쓰는 포켓몬은 이유를 말한다', () => {
  const rs = region([mon('392', 40, { hp: 20 }), mon('398', 40), mon('448', 40, { hp: 0 }), mon('447', 1, { isEgg: true })],
    { bag: { potion: 3, ether: 2, 'x-attack': 1, 'max-revive': 1, antidote: 1 } });
  const battle = wild(rs);
  battle.playerSide.team[0].moves[0].pp = 0;
  battle.playerSide.team[0].moves[1].pp = 0;
  // Even with a single taker nothing is used by itself.
  expect(engine.battleItemPlan(db, battle, 'potion')).toEqual({ ask: true });
  expect(engine.battleItemPlan(db, battle, 'max-revive')).toEqual({ ask: true });
  expect(engine.battleItemPlan(db, battle, 'x-attack')).toEqual({ partyIdx: null });
  expect(engine.battleItemPlan(db, battle, 'antidote').why).toBeTruthy();
  const why = (slug) => [0, 1, 2, 3].map((idx) => engine.battleItemBlock(db, battle, slug, idx));
  expect(why('potion')).toEqual(['', '찌르호크의 체력은 이미 가득해요.', '루카리오는 기절해 있어서 쓸 수 없어요.', '알에게는 쓸 수 없어요.']);
  expect(why('max-revive')).toEqual(['초염몽은 쓰러지지 않았어요.', '찌르호크는 쓰러지지 않았어요.', '', '알에게는 쓸 수 없어요.']);
  // Refused: nothing is spent. Used: only the chosen Pokémon and the chosen move change.
  expect(engine.stepBattle(db, battle, { type: 'item', itemSlug: 'potion', partyIdx: 1 }, rs)).toMatchObject({ turnCost: 0, events: [{ invalid: true }] });
  expect(rs.bag.potion).toBe(3);
  engine.stepBattle(db, battle, { type: 'item', itemSlug: 'ether', partyIdx: 0, moveIdx: 1 }, rs);
  expect(battle.playerSide.team[0].moves.slice(0, 2).map((m) => m.pp > 0)).toEqual([false, true]);
  engine.stepBattle(db, battle, { type: 'item', itemSlug: 'max-revive', partyIdx: 2 }, rs);
  expect(battle.playerSide.team[2].hp).toBeGreaterThan(0);
  expect(battle.playerSide.activeIdx).toBe(0);
});

/** Our move always wins this turn. */
const knockOut = (battle, rs, opts = { askSwitch: true }) => {
  const foe = battle.enemySide.team[battle.enemySide.activeIdx];
  Object.assign(foe, { hp: 1, ability: null, heldItem: null });
  foe.stats.spe = 1;
  battle.playerSide.team[battle.playerSide.activeIdx].moves[0] = { slug: 'swift', pp: 20, maxPp: 20 };
  return engine.stepBattle(db, battle, { type: 'move', moveIdx: 0 }, rs, opts);
};
const duo = (more = {}) => [mon('392', 40), mon('398', 40, more)];

test('교체할지 묻기: 상대가 낼 포켓몬을 말하고, 교체는 공짜이며 상대가 먼저 때리지 않는다', () => {
  const rs = region(duo({ ability: 'intimidate' }));
  const battle = trainer(rs);
  const res = knockOut(battle, rs);
  expect(res.turnCost).toBe(1);
  expect(battle.askSwitch).toEqual({ next: 1 });
  expect(battle.turn).toBe(2);
  expect(engine.askSwitchLine(battle)).toBe('반바지꼬마 용태는 찌르꼬를 내보내려 하고 있다. 포켓몬을 교체하시겠습니까?');
  expect(res.events.some((e) => e.type === 'switch' && e.side === 'enemy')).toBe(false);
  // Kept in the save; nothing else can be done first.
  expect(normalizeRegionState(structuredClone(rs)).activeBattle.askSwitch).toEqual({ next: 1 });
  expect(engine.stepBattle(db, battle, { type: 'move', moveIdx: 0 }, rs)).toMatchObject({ turnCost: 0, events: [{ invalid: true }] });
  expect(engine.stepBattle(db, battle, { type: 'switch', partyIdx: 0 }, rs).events[0].invalid).toBe(true);
  expect(battle.askSwitch).toEqual({ next: 1 });

  const swap = engine.stepBattle(db, battle, { type: 'switch', partyIdx: 1 }, rs);
  expect(swap).toMatchObject({ turnCost: 0, outcome: null });
  expect(swap.events.filter((e) => e.type === 'switch').map((e) => [e.side, e.value])).toEqual([['player', 1], ['enemy', 1]]);
  expect(swap.events.some((e) => e.type === 'move' || e.type === 'damage')).toBe(false);
  expect([battle.askSwitch, battle.playerSide.activeIdx, battle.enemySide.activeIdx, battle.turn]).toEqual([null, 1, 1, 2]);
  expect(battle.enemySide.stages.atk).toBe(-1); // 위협 meets the newcomer, not the fallen one
  // EXP: whoever has been on the field takes the full share, the newcomer as well.
  expect(battle.participants).toEqual(rs.party.map((m) => m.uid));
  const win = knockOut(battle, rs);
  expect(win.outcome).toBe('win');
  const last = battle.expGains.slice(-2);
  expect(last.map((g) => g.uid)).toEqual(rs.party.map((m) => m.uid));
  expect(last[0].expGained).toBe(last[1].expGained);
});

test('교체할지 묻기: 그대로 싸우면 같은 포켓몬이 나오고, 묻지 않는 배틀은 바로 이어진다', () => {
  let rs = region(duo());
  let battle = trainer(rs);
  knockOut(battle, rs);
  const stay = engine.stepBattle(db, battle, { type: 'stay' }, rs);
  expect(stay).toMatchObject({ turnCost: 0 });
  expect([battle.askSwitch, battle.playerSide.activeIdx, battle.enemySide.activeIdx]).toEqual([null, 0, 1]);

  const quiet = (setup, opts) => {
    rs = region(setup.party || duo());
    battle = trainer(rs, setup.battle);
    setup.tweak?.(battle);
    const { events } = knockOut(battle, rs, opts);
    return !battle.askSwitch && events.some((e) => e.type === 'switch' && e.side === 'enemy');
  };
  expect(quiet({}, {}), 'switched off or speed mode').toBe(true);
  expect(quiet({ party: duo({ hp: 0 }) }), 'nobody to switch to').toBe(true);
  expect(quiet({ party: duo({ isEgg: true }) }), 'only an egg').toBe(true);
  expect(quiet({ battle: { special: { kind: 'frontier' } } }), 'facility').toBe(true);
  // Both fall in one turn: straight to the forced switch.
  expect(quiet({ tweak: (b) => { Object.assign(b.playerSide.team[0], { hp: 1, status: 'psn' }); } })).toBe(true);
  expect(battle.forcedSwitch).toBe(true);
});

test('스피드 모드의 한 점은 직접 싸운 한 턴과 같고, P가 떨어지면 그 턴에서 멈춘다', async () => {
  const smart = (battle, rs) => engine.stepBattle(db, battle, speed.chooseSmartPlayerAction(db, battle, rs), rs, { devMode: false });
  const look = (battle) => [battle.outcome, battle.turn, ...[battle.playerSide, battle.enemySide].flatMap((s) => s.team.map((m) => m.hp))];
  /** The same dice for the turns of the battle, whatever is rolled between them. */
  const dice = async (seed, run) => {
    const real = Math.random;
    try { Math.random = seeded(seed, () => { const n = Array.from({ length: 400 }, () => Math.random()); return () => n.shift() ?? 0.5; }); return await run(); } finally { Math.random = real; }
  };
  for (let seed = 1; seed <= 12; seed += 1) {
    const rs = region([mon('392', 9), mon('398', 8)], { bag: { potion: 2 }, stageProgress: { dialogueIdx: 100, rivalDone: true } });
    rs.activeBattle = trainer(rs);
    const auto = structuredClone(rs);
    let p = 1;
    const api = { points: { balance: () => p, spend: (n) => { p -= n; return true; } } };
    const [hand, mine] = [rs.activeBattle, auto.activeBattle];
    for (let turn = 0; turn < 40 && !hand.outcome; turn += 1) {
      await dice(seed * 100 + turn, () => { const res = smart(hand, rs); expect(res.turnCost).toBe(1); });
      p = 1;
      let seen = null;
      const run = await dice(seed * 100 + turn, () => speed.runSpeedMode(db, auto, api, { budget: 1, world: db.world, onTurn: (b) => { if (b === mine) seen = look(b); } }));
      expect([run.pointsSpent, run.turns, p], `seed ${seed}`).toEqual([1, 1, 0]);
      expect(seen, `seed ${seed} turn ${turn}`).toEqual(look(hand));
    }
    expect(hand.outcome, `seed ${seed}`).toBeTruthy();
  }
  const rs = region([mon('392', 5), mon('398', 5)]);
  const battle = trainer(rs);
  rs.activeBattle = battle;
  for (const foe of battle.enemySide.team) Object.assign(foe, { hp: 900, maxHp: 900 });
  for (const own of battle.playerSide.team) Object.assign(own, { hp: 900, maxHp: 900 });
  let p = 2;
  const api = { points: { balance: () => p, spend: (n) => { p -= n; return true; } } };
  expect((await speed.runSpeedMode(db, rs, api, { world: db.world })).reason).toBe('budget');
  expect([p, battle.outcome, battle.turn]).toEqual([0, null, 3]);
});

test('스피드 모드여도 직접 싸우는 배틀: 시설, 잡아야 하는 전설, 떠돌이', () => {
  const rs = region([mon('392', 40)]);
  expect(speed.speedHoldReason(db, rs, trainer(rs))).toBe('');
  expect(speed.speedHoldReason(db, rs, wild(rs))).toBe('');
  expect(speed.speedHoldReason(db, rs, trainer(rs, { special: { kind: 'frontier' } }))).not.toBe('');
  const legend = db.story.stages.find((s) => s.wildBoss?.untilCaught);
  expect(speed.speedHoldReason(db, rs, wild(rs, { kind: 'wildBoss', stageId: legend.id }))).not.toBe('');
  const roamer = wild(rs, { wildMon: mon('481', 50) });
  rs.roamers = { 481: { uid: roamer.enemySide.team[0].uid } };
  expect(speed.speedHoldReason(db, rs, roamer)).not.toBe('');
});

/* ------------------------------ 화면 ------------------------------ */

/** The game on a page, on Route 203, in a battle (`wild` | `trainer` | null) set up by `more`. */
async function open(page, kind, more = {}) {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.setViewportSize(more.size || { width: 1280, height: 800 });
  await page.goto(`http://127.0.0.1:${process.env.PK_PORT || '4173'}/v2/games/pokemon/data/regions.json`);
  await page.addStyleTag({ url: '/v2/style.css' });
  await page.evaluate(async ([kind, more, trainerData]) => {
    window.__pkFastAnim = more.fast !== false;
    window.bal = more.bal ?? 50;
    document.body.innerHTML = '<div class="game-host"></div><div id="toast" hidden></div>';
    const { mount } = await import('/v2/games/pokemon/main.mjs');
    await mount(document.querySelector('.game-host'), {
      store: { key: 'dc-game:pokemon:battleui-test', set() {} }, points: { balance: () => window.bal, spend: (n) => { window.bal -= n; return true; }, onChange: (f) => { window.earn = (n) => { window.bal += n; f(window.bal); }; return () => {}; } },
    });
    const { createMon } = await import('/v2/games/pokemon/engine/pokemon.mjs');
    const { createBattle } = await import('/v2/games/pokemon/engine/battle.mjs');
    const debug = window.__pkDebug;
    const db = debug.getDb();
    const save = debug.getState();
    const make = (key, level, extra = {}) => Object.assign(createMon(db, key, level, { shiny: false }), extra);
    const ids = db.story.stages.map((s) => s.id);
    save.currentRegion = 'sinnoh';
    save.speedMode = more.speed === true;
    const rs = save.regions.sinnoh;
    Object.assign(rs, {
      started: true, starterSlug: 'chimchar', starterKey: '390', money: 5000, badges: ['1'], stageId: 'ch02_route_203',
      completedStages: ids.slice(0, ids.indexOf('ch02_route_203')), stageProgress: { dialogueIdx: 100, trainerIdx: 0, wildWins: 3, wildSteps: 9, rivalDone: true, scenes: { rival: 99, rivalWon: 99 } },
      party: [make('392', 40, { hp: 60 }), make('398', 40, { hp: 30, status: 'par' }), make('448', 40, { hp: 0, status: 'psn' }), make('350', 40), make('447', 1, { isEgg: true })],
      bag: { potion: 3, ether: 2, 'max-revive': 1, 'poke-ball': 5, 'x-attack': 1, 'poke-doll': 1, repel: 2, 'rare-candy': 1, antidote: 1, 'exp-share': 1 }, ...more.rs,
    });
    if (kind) {
      const stage = db.story.stages.find((s) => s.id === rs.stageId);
      const base = { regionState: rs, stageId: rs.stageId, bg: stage.bg, enemyGround: stage.enemyGround, playerGround: stage.playerGround };
      const battle = kind === 'wild'
        ? createBattle(db, { ...base, kind: 'wild', wildMon: make(...(more.foe || ['399', 5])), catchable: true })
        : createBattle(db, { ...base, kind: 'trainer', enemyTrainer: trainerData });
      const own = battle.playerSide.team[0];
      own.moves = ['swift', 'flamethrower', 'close-combat', 'slash'].map((slug) => ({ slug, pp: 10, maxPp: 10 }));
      if (more.lowPp) own.moves[1].pp = 3;
      for (const foe of battle.enemySide.team) { foe.stats.spe = 1; foe.ability = null; if (more.weak) foe.hp = 1; }
    }
    await debug.setState(save);
  }, [kind, more, TRAINER]);
  return errors;
}
const live = (page) => page.evaluate(() => window.__pkDebug.getState().regions.sinnoh);
const say = (page) => page.locator('.pk-dialogue-text');
const command = (page, name) => page.locator('.pk-cmd-pad').getByRole('button', { name }).click();
const back = (page) => page.locator('.pk-ctrl-battle .pk-pt-back');
const pocket = (page, id) => page.locator(`[data-pk-battle-pocket="${id}"]`).click();
const item = (page, name) => page.locator('.pk-bagb .pk-bag-item', { hasText: name });
/** Picks a tool of the bag and says yes. */
const use = async (page, name) => {
  await item(page, name).click();
  await pressAway(page.locator('[data-pk-bag-use]:not([data-pk-bag-use="no"])'));
};
const slots = (page) => page.locator('.pk-ptb .pk-ptc');

for (const [width, height] of [[1280, 800], [420, 800], [390, 844], [320, 640]]) {
  test(`배틀 하위 화면 ${width}px: 같은 머리줄, 넘침 없음, 40px 버튼`, async ({ page }) => {
    const errors = await open(page, 'wild', { size: { width, height }, lowPp: true });
    const check = async (label) => {
      expect(await page.evaluate(() => {
        const bad = document.documentElement.scrollWidth > innerWidth ? ['sideways'] : [];
        const panel = document.querySelector('.pk-ctrl-battle').getBoundingClientRect();
        if (panel.bottom > innerHeight + 1) bad.push(`below ${panel.bottom}`);
        for (const n of document.querySelectorAll('.pk-ctrl-battle *')) {
          const b = n.getBoundingClientRect();
          if (!b.width) continue;
          if (b.left < panel.left - 1 || b.right > panel.right + 1) bad.push(`out ${n.className}`);
          // The head line and the pockets reach past their own edge (`::after`); a mouse needs less than a thumb.
          const need = n.matches('.pk-pt-back, .pk-pt-switch, .pk-bag-tabs button, .pk-bag-recent') ? 31.5 : innerWidth > 1000 ? 34 : 39.5;
          if (n.matches('button') && b.height < need) bad.push(`small ${n.className}`);
        }
        return bad;
      }), label).toEqual([]);
    };
    await check('root');
    const heads = [];
    for (const [name, title] of [[/싸우기/, '싸우기'], [/가방/, '가방'], [/포켓몬/, '포켓몬']]) {
      await command(page, name);
      await check(title);
      await expect(page.locator('.pk-pt-head-title')).toHaveText(title);
      await expect(back(page)).toHaveText('뒤로');
      heads.push(await page.evaluate(() => ['.pk-pt-head-title', '.pk-pt-back'].map((s) => {
        const b = document.querySelector(s).getBoundingClientRect();
        return s === '.pk-pt-back' ? [b.right, b.top, b.width, b.height].map(Math.round) : [Math.round(b.left)];
      })));
      await back(page).click();
      await expect(page.locator('.pk-cmd-pad')).toBeVisible();
    }
    expect(heads[2]).toEqual(heads[1]);
    // On a phone the way back stands beside the moves instead of over them.
    if (!await page.locator('.pk-root.is-pocket').count()) expect(heads[0]).toEqual(heads[1]);
    expect(errors).toEqual([]);
  });
}

for (const [width, height, least] of [[390, 844, 6], [390, 664, 6], [320, 640, 6], [375, 553, 4], [844, 390, 4], [1280, 800, 9], [1920, 1080, 9]]) {
  test(`배틀 가방 ${width}x${height}: 이름만 있어 ${least}개는 한눈에 보이고, 누르면 대사창이 설명하고 아래에서 쓸지 묻는다`, async ({ page }) => {
    const balls = ['poke-ball', 'great-ball', 'ultra-ball', 'net-ball', 'nest-ball', 'dusk-ball', 'quick-ball', 'timer-ball', 'heal-ball'];
    const errors = await open(page, 'wild', { size: { width, height }, rs: { bag: Object.fromEntries(balls.map((b) => [b, 3])) } });
    // The picture never moves, and nothing is pushed off the window.
    const picture = () => page.locator('.pk-stage').evaluate((n) => { const b = n.getBoundingClientRect(); return [b.left, b.top, b.width, b.height].map(Math.round); });
    const before = await picture();
    const still = async (at) => {
      expect(await picture(), at).toEqual(before);
      expect(await page.locator('.pk-ctrl-battle').evaluate((n) => Math.round(n.getBoundingClientRect().bottom - innerHeight)), at).toBeLessThanOrEqual(0);
    };
    await command(page, /가방/);
    const whole = await page.locator('.pk-bag-list').evaluate((list) => {
      const box = list.getBoundingClientRect();
      return [...list.children].map((n) => n.getBoundingClientRect()).filter((r) => r.top >= box.top && r.bottom <= box.bottom + 1).length;
    });
    expect(whole).toBeGreaterThanOrEqual(least);
    await still('list');
    await item(page, '네트볼').click();
    await expect(say(page)).toHaveText(db.items['net-ball'].effectKo);
    await expect(page.locator('.pk-dialogue')).toBeVisible();
    await expect(page.locator('[data-pk-bag-ask="net-ball"]')).toContainText('네트볼 ×3');
    await still('question');
    if (process.env.PK_SHOTS_DIR) await page.screenshot({ path: `${process.env.PK_SHOTS_DIR}/battlebag-${width}x${height}-ask.png` });
    // Nothing is thrown yet: both ways back lead to the list.
    await pressAway(page.locator('[data-pk-bag-use="no"]'));
    await expect(page.locator('.pk-bagb .pk-bag-item')).toHaveCount(9);
    if (process.env.PK_SHOTS_DIR) await page.screenshot({ path: `${process.env.PK_SHOTS_DIR}/battlebag-${width}x${height}.png` });
    await item(page, '힐볼').click();
    await back(page).click();
    await expect(page.locator('.pk-bagb .pk-bag-item')).toHaveCount(9);
    expect((await live(page)).bag).toMatchObject({ 'net-ball': 3, 'heal-ball': 3 });
    await back(page).click();
    await expect(page.locator('.pk-cmd-pad')).toBeVisible();
    await still('commands');
    expect(errors).toEqual([]);
  });
}

test('배틀 가방: 쓸 수 있는 것만 있고, 사용한다를 누르면 바로 닫힌 뒤 결과가 나온다', async ({ page }) => {
  await open(page, 'wild', { fast: false });
  await command(page, /가방/);
  await expect(page.locator('.pk-bagb .pk-bag-item')).toHaveText([/몬스터볼/]);
  await pocket(page, 'battle');
  expect((await page.locator('.pk-bagb .pk-bag-item strong').allTextContents()).sort()).toEqual(['삐삐인형', '플러스파워']);
  // The bag is gone while the turn is still playing (real speed here).
  await item(page, '플러스파워').click();
  const open_ = await page.evaluate(() => {
    document.querySelector('[data-pk-bag-use="x-attack"]').click();
    return [Boolean(document.querySelector('.pk-bagb')), Boolean(document.querySelector('.pk-cmd-pad')), document.querySelector('.pk-cmd-bag').disabled];
  });
  expect(open_).toEqual([false, true, true]);
  await expect.poll(async () => (await live(page)).activeBattle.playerSide.stages.atk).toBeGreaterThan(0);
  await expect(page.locator('.pk-cmd-bag')).toBeEnabled({ timeout: 20000 });
  await expect(page.locator('.pk-bagb')).toHaveCount(0);
});

test('회복 도구: 대상을 고르고, 이유를 말하며, 뒤로는 가방으로, PP는 기술까지 고른다', async ({ page }) => {
  const errors = await open(page, 'wild', { lowPp: true });
  await command(page, /가방/);
  await pocket(page, 'medicine');
  // Nobody can take it: the bag stays and the dialogue box says so.
  await use(page, '해독제');
  await expect(say(page)).toContainText('효과가 없어요');
  await expect(page.locator('.pk-bagb')).toBeVisible();

  await use(page, '상처약');
  await expect(page.locator('.pk-bagb')).toHaveCount(0);
  await expect(page.locator('[data-pk-battle-party="item"]')).toBeVisible();
  await expect(say(page)).toHaveText('상처약을 누구에게 쓸까요?');
  await slots(page).nth(2).click();
  await expect(say(page)).toHaveText('루카리오는 기절해 있어서 쓸 수 없어요.');
  await slots(page).nth(3).click();
  await expect(say(page)).toHaveText('밀로틱의 체력은 이미 가득해요.');
  await slots(page).nth(4).click();
  await expect(say(page)).toHaveText('알에게는 쓸 수 없어요.');
  expect((await live(page)).bag.potion).toBe(3);
  await back(page).click();
  await expect(page.locator('.pk-bagb')).toBeVisible();
  await expect(page.locator('[data-pk-battle-pocket="medicine"]')).toHaveAttribute('aria-pressed', 'true');

  // The one on the bench is healed, not the one in battle.
  await use(page, '상처약');
  await slots(page).nth(1).click();
  await expect(page.locator('.pk-cmd-bag')).toBeEnabled();
  let rs = await live(page);
  expect([rs.bag.potion, rs.party[1].hp, rs.activeBattle.playerSide.activeIdx]).toEqual([2, 50, 0]);

  await command(page, /가방/);
  await use(page, 'PP에이드');
  await slots(page).nth(0).click();
  await expect(say(page)).toHaveText('초염몽의 어느 기술에 쓸까요?');
  await expect(page.locator('.pk-ptb .pk-ptp-menu button').first()).toHaveText('화염방사 3/10');
  await page.locator('[data-pk-battle-move="1"]').click();
  await expect(page.locator('.pk-cmd-bag')).toBeEnabled();
  rs = await live(page);
  expect([rs.party[0].moves[1].pp, rs.bag.ether]).toEqual([10, 1]);
  expect(errors).toEqual([]);
});

test('HP가 0이면 다른 상태였어도 기절로 보인다: 교체판, 파티 창, 능력치', async ({ page }) => {
  await open(page, 'wild');
  await command(page, /포켓몬/);
  const down = slots(page).nth(2);
  await expect(down.locator('.pk-pt-status')).toHaveText('기절');
  await expect(down).not.toContainText('Lv.');
  await expect(down).toHaveClass(/is-fainted/);
  await openFromMenu(page, 'party');
  const card = page.locator('[data-pk-modal="party"] .pk-ptc').nth(2);
  await expect(card.locator('.pk-pt-status')).toHaveText('기절');
  await card.click();
  await page.locator('[data-pk-party-detail]').click();
  await expect(page.locator('.pk-mdv-head .pk-pt-status').first()).toHaveText('기절');
});

test('교체할지 묻기 화면: 질문, 뒤로, 새로고침, 교체, 스위치', async ({ page }) => {
  const errors = await open(page, 'trainer', { weak: true });
  await command(page, /싸우기/);
  await page.locator('.pk-move-btn').first().click();
  const ask = page.locator('[data-pk-battle-ask]');
  const question = '반바지꼬마 용태는 찌르꼬를 내보내려 하고 있다. 포켓몬을 교체하시겠습니까?';
  await expect(ask).toBeVisible();
  await expect(say(page)).toHaveText(question);
  await expect(ask.locator('.pk-cmd-btn')).toHaveText(['포켓몬을 교체한다', '그대로 싸운다']);
  await ask.getByRole('button', { name: '포켓몬을 교체한다' }).click();
  await expect(page.locator('[data-pk-battle-party="free"]')).toBeVisible();
  await back(page).click();
  await expect(say(page)).toHaveText(question);
  // Loaded again from the save.
  await page.evaluate(async () => { const d = window.__pkDebug; await d.setState(structuredClone(d.getState())); });
  await expect(ask).toBeVisible();
  await expect(say(page)).toHaveText(question);
  const toggle = ask.getByRole('switch', { name: '교체할지 묻기' });
  await expect(toggle).toHaveAttribute('aria-checked', 'true');
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-checked', 'false');
  expect((await live(page)).askSwitchOff).toBe(true);
  await ask.getByRole('button', { name: '포켓몬을 교체한다' }).click();
  const inParty = page.locator('.pk-ptb').getByRole('switch', { name: '교체할지 묻기' });
  await expect(inParty).toHaveAttribute('aria-checked', 'false');
  await inParty.click();
  await expect(inParty).toHaveAttribute('aria-checked', 'true');
  expect((await live(page)).askSwitchOff).toBeUndefined();
  const points = await page.evaluate(() => window.bal);
  await slots(page).nth(3).click();
  await page.locator('[data-pk-battle-cmd="switch"]').click();
  await expect(say(page)).toHaveText('밀로틱은 무엇을 할까?');
  const { activeBattle } = await live(page);
  expect([activeBattle.playerSide.activeIdx, activeBattle.enemySide.activeIdx, activeBattle.playerSide.team[3].hp]).toEqual([3, 1, activeBattle.playerSide.team[3].maxHp]);
  expect(await page.evaluate(() => window.bal)).toBe(points);
  expect(errors).toEqual([]);
});

test('교체할지 묻기를 끄면 상대가 바로 다음 포켓몬을 내보낸다', async ({ page }) => {
  await open(page, 'trainer', { weak: true, rs: { askSwitchOff: true } });
  await command(page, /싸우기/);
  await page.locator('.pk-move-btn').first().click();
  await expect.poll(async () => (await live(page)).activeBattle?.enemySide.activeIdx).toBe(1);
  await expect(page.locator('.pk-cmd-fight')).toBeEnabled();
  await expect(page.locator('[data-pk-battle-ask]')).toHaveCount(0);
});

const roadBattle = (page) => page.locator('[data-pk-action="wild"][data-pk-opens="trainer"]').click();

test('스피드 모드: 손으로 시작한 배틀은 평소처럼 한 턴씩이고, 모아 둔 포인트는 저절로 쓰이지 않는다', async ({ page }) => {
  const errors = await open(page, null, { speed: true });
  await roadBattle(page);
  await expect(page.locator('.pk-cmd-fight')).toBeEnabled({ timeout: 15000 });
  await page.waitForTimeout(400); // anything automatic would have started by now
  expect((await live(page)).activeBattle).toMatchObject({ kind: 'trainer', turn: 1 });
  expect(await page.evaluate(() => window.bal)).toBe(50);
  await command(page, /싸우기/);
  await page.locator('.pk-move-btn').first().click();
  await expect.poll(() => page.evaluate(() => window.bal)).toBe(49);
  await expect(page.locator('[data-pk-modal]')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('스피드 모드: P가 모자라면 그 자리에서 멈춰 안내를 보여 주고, 1점을 얻으면 바로 다음 턴이 된다', async ({ page }) => {
  await open(page, 'trainer', { speed: true, bal: 0 });
  await page.evaluate(async () => {
    const save = window.__pkDebug.getState();
    save.regions.sinnoh.party = save.regions.sinnoh.party.filter((m) => !m.isEgg); // the egg here is only a picture: nothing could hatch
    const b = save.regions.sinnoh.activeBattle;
    for (const m of [...b.enemySide.team, ...b.playerSide.team]) if (m.hp) Object.assign(m, { hp: 900, maxHp: 900 });
    await window.__pkDebug.setState(save);
  });
  await command(page, /싸우기/);
  await page.locator('.pk-move-btn').first().click();
  await expect(page.locator('.pk-low-points-banner')).toContainText('학습 포인트가 모자라요');
  expect((await live(page)).activeBattle.turn).toBe(1);
  await page.evaluate(() => window.earn(1));
  await expect.poll(async () => (await live(page)).activeBattle.turn).toBe(2);
  await expect.poll(() => page.evaluate(() => window.bal)).toBe(0);
  await expect(page.locator('.pk-cmd-pad')).toBeVisible();
  await expect(page.locator('.pk-low-points-banner')).toHaveCount(0);
});

test('스피드 모드: 싸우던 중에 켜고 꺼도 묻는 창이 없고, 배틀과 포인트는 그대로다', async ({ page }) => {
  await open(page, 'trainer');
  const was = await live(page);
  const toggle = page.locator('.pk-header-toggles .pk-switch-input').first();
  for (const on of [true, false]) {
    await toggle.click();
    await expect.poll(() => page.evaluate(() => window.__pkDebug.getState().speedMode)).toBe(on);
    await page.waitForTimeout(300);
    await expect(page.locator('[data-pk-modal]')).toHaveCount(0);
    await expect(page.locator('.pk-cmd-fight')).toBeEnabled();
    expect((await live(page)).activeBattle.turn).toBe(was.activeBattle.turn);
    expect(await page.evaluate(() => window.bal)).toBe(50);
  }
  // Off: a point earned stays a point.
  await page.evaluate(() => window.earn(1));
  await page.waitForTimeout(400);
  expect([await page.evaluate(() => window.bal), (await live(page)).activeBattle.turn]).toEqual([51, was.activeBattle.turn]);
});

test('스피드 모드: 시설 배틀은 직접 싸우고, 얻은 포인트는 남기며 이유를 한 줄로 알려 준다', async ({ page }) => {
  await open(page, 'trainer', { speed: true });
  await page.evaluate(async () => {
    const d = window.__pkDebug;
    const save = d.getState();
    save.regions.sinnoh.activeBattle.special = { kind: 'test' };
    await d.setState(save);
  });
  await page.evaluate(() => window.earn(1));
  await expect(page.locator('.pk-alert, #toast, .pk-notice').filter({ hasText: '직접 싸워 주세요' }).first()).toBeAttached();
  await expect(page.locator('.pk-cmd-pad')).toBeVisible();
  expect([await page.evaluate(() => window.bal), (await live(page)).activeBattle.turn]).toEqual([51, 1]);
});

test('구애 도구: 고른 기술 말고는 꺼지고, 그 기술까지 막히면 발버둥이 뜨고 눌린다', async ({ page }) => {
  const errors = await open(page, 'wild');
  await page.evaluate(async () => {
    const save = window.__pkDebug.getState();
    const b = save.regions.sinnoh.activeBattle;
    b.playerSide.team[0].heldItem = 'choice-scarf';
    b.playerSide.team[0].ability = null;
    // It stands through a few turns and does no harm.
    Object.assign(b.enemySide.team[0], { hp: 999, maxHp: 999, moves: [{ slug: 'splash', pp: 40, maxPp: 40 }] });
    await window.__pkDebug.setState(save);
  });
  const move = (name) => page.locator('.pk-move-btn', { hasText: name });
  await command(page, /싸우기/);
  await expect(page.locator('.pk-move-btn:enabled')).toHaveCount(4);
  await move('스피드스타').click();
  await expect.poll(async () => (await live(page)).activeBattle.playerSide.volatile.choiceLock).toBe('swift');
  await command(page, /싸우기/);
  await expect(page.locator('.pk-move-btn')).toHaveCount(4);
  await expect(page.locator('.pk-move-btn:enabled')).toHaveCount(1);
  await expect(move('스피드스타')).toBeEnabled();
  for (const name of ['화염방사', '인파이트', '베어가르기']) {
    await expect(move(name)).toBeDisabled();
    await expect(move(name)).toHaveAttribute('title', /구애 도구/);
  }

  // Disable on the one move that is left.
  await page.evaluate(async () => {
    const save = window.__pkDebug.getState();
    Object.assign(save.regions.sinnoh.activeBattle.playerSide.volatile, { disable: 3, disableMove: 'swift' });
    await window.__pkDebug.setState(save);
  });
  const struggle = page.getByRole('button', { name: /발버둥/ });
  if (!await struggle.isVisible()) await command(page, /싸우기/);
  await expect(page.locator('.pk-move-btn')).toHaveCount(0);
  await expect(struggle).toBeEnabled();
  const before = (await live(page)).activeBattle;
  await struggle.click();
  await expect.poll(async () => (await live(page)).activeBattle?.turn).toBe(before.turn + 1);
  const after = (await live(page)).activeBattle;
  expect(after.enemySide.team[0].hp).toBeLessThan(before.enemySide.team[0].hp);
  expect(after.playerSide.team[0].hp, '발버둥의 반동').toBeLessThan(before.playerSide.team[0].hp);
  expect(after.playerSide.team[0].moves.map((m) => m.pp)).toEqual(before.playerSide.team[0].moves.map((m) => m.pp));
  expect(errors).toEqual([]);
});

for (const width of [320, 390, 402, 420, 600]) {
  test(`날씨 알림 ${width}px: 남은 턴까지 말하고, 상대 HP 창과 겹치지 않는다`, async ({ page }) => {
    const errors = await open(page, 'wild', { size: { width, height: 800 } });
    const show = async (over) => {
      await page.evaluate(async (more) => {
        const save = window.__pkDebug.getState();
        Object.assign(save.regions.sinnoh.activeBattle, more);
        await window.__pkDebug.setState(save);
      }, over);
      await expect(page.locator('.pk-cmd-pad')).toBeVisible();
      return page.evaluate(() => {
        const [pill, foe, stage] = ['.pk-weather-pill', '.pk-hud-enemy', '.pk-stage'].map((s) => document.querySelector(s).getBoundingClientRect());
        return {
          text: document.querySelector('.pk-weather-pill').textContent,
          cross: Math.max(0, Math.min(pill.right, foe.right) - Math.max(pill.left, foe.left)) * Math.max(0, Math.min(pill.bottom, foe.bottom) - Math.max(pill.top, foe.top)),
          out: pill.left < stage.left || pill.right > stage.right || pill.bottom > stage.bottom,
        };
      });
    };
    const all = await show({ weather: 'rain', weatherTurns: 5, terrain: 'electric', terrainTurns: 4, trickRoomTurns: 3, gravityTurns: 2 });
    expect(all.text.split('\u00a0· ')).toEqual(['비\u00a05턴', '일렉트릭필드\u00a04턴', '트릭룸\u00a03턴', '중력\u00a02턴']);
    expect([all.cross, all.out]).toEqual([0, false]);
    if (process.env.PK_SHOTS_DIR) await page.screenshot({ path: `${process.env.PK_SHOTS_DIR}/weather-${width}.png` });
    // The weather of the place itself never ends, whatever number the battle still holds.
    const base = await show({ weather: 'sand', baseWeather: 'sand', weatherTurns: 5, terrain: null, terrainTurns: 0, trickRoomTurns: 0, gravityTurns: 0 });
    expect(base).toEqual({ text: '모래바람', cross: 0, out: false });
    expect(errors).toEqual([]);
  });
}

for (const [width, height] of [[1280, 800], [390, 844], [320, 640]]) {
  test(`마지막에 던진 볼 ${width}px: 가방 옆에서 한 번에 던지고, 두 번 눌러도 하나, 마스터볼과 트레이너전에는 없다`, async ({ page }) => {
    const size = { width, height };
    const errors = await open(page, 'wild', { size, foe: ['374', 30], rs: { bag: { potion: 3, 'poke-ball': 5, 'ultra-ball': 4, 'master-ball': 1 }, lastBall: 'ultra-ball' } });
    // Every throw misses.
    await page.evaluate(() => { Math.random = () => 0.9999; });
    const ball = page.locator('[data-pk-last-ball]');
    await expect(ball).toHaveAccessibleName('하이퍼볼 던지기, 4개 남음');
    if (process.env.PK_SHOTS_DIR) await page.screenshot({ path: `${process.env.PK_SHOTS_DIR}/last-ball-${width}.png` });
    expect(await page.locator('.pk-cmd-pad').evaluate((pad) => {
      const box = pad.getBoundingClientRect();
      const bad = [...pad.querySelectorAll('button')].filter((n) => {
        const b = n.getBoundingClientRect();
        return b.right > box.right + 0.5 || b.height < (innerWidth > 1000 ? 34 : 39.5) || b.width < 40 || n.scrollWidth > n.clientWidth + 1 || n.scrollHeight > n.clientHeight + 1;
      }).map((n) => n.className);
      // The four places stay as wide as each other.
      const wide = [...pad.children].map((n) => Math.round(n.getBoundingClientRect().width));
      return [bad, Math.max(...wide) - Math.min(...wide) <= 1];
    })).toEqual([[], true]);
    await ball.dblclick();
    await expect(ball).toHaveAccessibleName('하이퍼볼 던지기, 3개 남음', { timeout: 20000 });
    await expect(ball).toBeEnabled({ timeout: 20000 });
    expect([(await live(page)).bag['ultra-ball'], await page.evaluate(() => window.bal)]).toEqual([3, 49]);
    // Medicine in between does not push it out, another ball from the bag takes its place.
    await command(page, /^가방/);
    await use(page, '몬스터볼');
    await expect(ball).toHaveAccessibleName('몬스터볼 던지기, 4개 남음', { timeout: 20000 });
    await expect.poll(async () => (await live(page)).lastBall).toBe('poke-ball');
    await page.evaluate(async () => {
      const save = window.__pkDebug.getState();
      save.regions.sinnoh.bag['poke-ball'] = 0;
      delete save.regions.sinnoh.bag['poke-ball'];
      await window.__pkDebug.setState(save);
    });
    await expect(page.locator('.pk-cmd-pad')).toBeVisible();
    await expect(ball).toHaveCount(0); // none left
    // The Master Ball is thrown from the bag only.
    await command(page, /^가방/);
    await use(page, '마스터볼');
    await expect.poll(async () => (await live(page)).bag['master-ball'] || 0, { timeout: 20000 }).toBe(0);
    expect((await live(page)).lastBall).toBe('poke-ball');
    expect(errors).toEqual([]);
  });
}

test('마지막에 던진 볼: 트레이너의 포켓몬에게는 나오지 않는다', async ({ page }) => {
  await open(page, 'trainer', { rs: { lastBall: 'poke-ball' } });
  await expect(page.locator('.pk-cmd-bag')).toBeEnabled();
  await expect(page.locator('[data-pk-last-ball]')).toHaveCount(0);
});
