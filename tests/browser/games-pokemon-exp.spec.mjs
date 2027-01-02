/** 경험치: 9세대 식 그대로, 학습장치로 받은 포켓몬은 한 줄, 기술·진화 물음은 그대로. */
import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { createEmptyRegionState } from '../../public/v2/games/pokemon/engine/state.mjs';
import { createMon, expForLevel, grantExpToParty } from '../../public/v2/games/pokemon/engine/pokemon.mjs';
import { createBattle, getEvYield, stepBattle } from '../../public/v2/games/pokemon/engine/battle.mjs';
import { tickDaycareProgress } from '../../public/v2/games/pokemon/engine/daycare.mjs';

const json = (name) => JSON.parse(readFileSync(new URL('../../public/v2/games/pokemon/data/' + name + '.json', import.meta.url)));
const db = { pokedex: json('pokedex'), moves: json('moves'), items: json('items'), abilities: json('abilities'), rules: json('rules'), story: json('sinnoh_story'), world: json('sinnoh_world'), region: { id: 'sinnoh' } };
const ROAD = 'ch02_route_203';
/** `near`: one point short of the next level. */
const mon = (key, level, { near = false, ...more } = {}) => {
  const m = Object.assign(createMon(db, key, level, { shiny: false }), more);
  if (near) m.exp = expForLevel(db.pokedex.species[key].growthRate, level + 1, db.rules) - 1;
  return m;
};
const region = (party, extra = {}) => Object.assign(createEmptyRegionState('sinnoh'), { started: true, stageId: ROAD, money: 1000, party, bag: { 'exp-share': 1 }, ...extra });

/* ------------------------------ 규칙 ------------------------------ */

test('9세대 식 그대로: 기본값 × 레벨 ÷ 5, 레벨 차이 보정, +1, 그다음 배율. 트레이너·전설이라고 더 주지 않는다', () => {
  // Staravia (base 119) at Lv.37: 880.
  const foe = createMon(db, '397', 37);
  expect(db.pokedex.species['397'].baseExp).toBe(119);
  const gain = (key, level, more = {}, fought = true) => {
    const rs = region([mon('392', 37), mon(key, level, more)]);
    return grantExpToParty(db, rs, foe, [rs.party[fought ? 1 : 0].uid]).gains[1].expGained;
  };
  const scaled = (base, own) => Math.floor(base * (84 / (47 + own)) ** 2.5) + 1;
  expect(gain('392', 37)).toBe(881);
  expect(gain('392', 47)).toBe(scaled(880, 47));
  expect(gain('392', 27)).toBe(scaled(880, 27));
  expect(gain('392', 47)).toBeLessThan(881);
  expect(gain('392', 27)).toBeGreaterThan(881);
  expect(gain('392', 100)).toBe(0);
  expect(gain('392', 47, {}, false), 'Exp. Share').toBe(scaled(440, 47));
  expect(gain('392', 37, { heldItem: 'lucky-egg' })).toBe(1321);
  expect(gain('392', 37, { ot: { foreign: false } })).toBe(1321);
  expect(gain('392', 37, { ot: { foreign: true } })).toBe(1497);
  // Monferno evolves at 36: held back from there on, it gains 4915/4096.
  expect(gain('391', 35)).toBe(scaled(880, 35));
  expect(gain('391', 36)).toBe(Math.floor((scaled(880, 36) * 4915) / 4096));

  // The same in every region, before its Champion and after: none has a rate of its own (`L-140`).
  const told = (extra, more = {}) => {
    const rs = region([mon('392', 37, more)], extra);
    return grantExpToParty({ ...db, region: { id: 'sinnoh', storyExpRate: 0.4 } }, rs, foe, [rs.party[0].uid]).gains[0].expGained;
  };
  expect([told({}), told({}, { heldItem: 'lucky-egg' }), told({ championCleared: true })]).toEqual([881, 1321, 881]);
  expect(JSON.stringify(json('regions'))).not.toContain('ExpRate');

  const inBattle = (kind) => {
    const rs = region([mon('392', 37)]);
    const battle = createBattle(db, {
      kind, stageId: ROAD, regionState: rs, catchable: true, wildMon: structuredClone(foe),
      enemyTrainer: { titleKo: '반바지꼬마', nameKo: '용태', prizeMult: 4, party: [{ key: '397', level: 37 }] },
    });
    knockOut(battle, rs);
    return battle.expGains[0].expGained;
  };
  expect(['wild', 'trainer', 'boss', 'wildBoss'].map(inBattle)).toEqual([881, 881, 881, 881]);
});

/** The first one in the party beats the opponent on the field; every line the turn wrote. */
function knockOut(battle, rs) {
  battle.playerSide.team[0].moves = [{ slug: 'swift', pp: 10, maxPp: 10 }];
  Object.assign(battle.enemySide.team[0], { hp: 1, ability: null });
  battle.enemySide.team[0].stats.spe = 1;
  return stepBattle(db, battle, { type: 'move', moveIdx: 0 }, rs).events;
}
const expLines = (party, extra) => {
  const rs = region(party, extra);
  const battle = createBattle(db, { kind: 'wild', wildMon: mon('113', 40), stageId: ROAD, regionState: rs });
  const events = knockOut(battle, rs).filter((e) => /경험치/.test(e.text || ''));
  return { battle, events, lines: events.map((e) => e.text), rs };
};

test('학습장치: 싸운 포켓몬은 한 줄씩, 나머지는 모두 한 줄', () => {
  const same = expLines([mon('392', 40), mon('397', 40), mon('404', 40)]);
  expect(same.lines).toEqual([
    `초염몽은 경험치 ${same.battle.expGains[0].expGained}${/[2459]$/.test(same.battle.expGains[0].expGained) ? '를' : '을'} 얻었다!`,
    `나머지 포켓몬은 경험치를 ${same.battle.expGains[1].expGained}씩 얻었다!`,
  ]);
  expect(same.events[0]).toMatchObject({ type: 'exp', value: { uid: same.rs.party[0].uid } });

  const party = (up) => ['397', '404', '75', '315', '444'].map((key, i) => mon(key, [38, 36, 41, 39, 40][i], { near: up.includes(i) }));
  const told = (up) => expLines([mon('392', 40), ...party(up)]).lines;
  expect(told([])).toHaveLength(2);
  expect(told([])[1]).toMatch(/^나머지 포켓몬은 경험치를 \d+~\d+ 얻었다!$/);
  expect(told([1])[1]).toMatch(/얻었다! 럭시오 Lv\.37로 올랐다!$/);
  expect(told([1, 2])[1]).toMatch(/얻었다! 럭시오 Lv\.37, 데구리 Lv\.42로 올랐다!$/);
  expect(told([0, 1, 2, 3, 4])[1]).toMatch(/얻었다! 찌르버드 외 4마리의 레벨이 올랐다!$/);

  // Nobody left to sum up: one waiting is named, the fainted, the full-grown and those who get nothing are not counted.
  expect(expLines([mon('392', 40), mon('397', 40)]).lines[1]).toMatch(/^찌르버드는 경험치 \d+[을를] 얻었다!$/);
  expect(expLines([mon('392', 40), mon('397', 100), mon('404', 100)]).lines).toHaveLength(1);
  expect(expLines([mon('392', 40), mon('397', 40), mon('404', 40)], { expShareOff: true }).lines).toHaveLength(1);
});

test('한 줄로 묶여도 배울 기술·진화는 포켓몬마다 남는다', () => {
  // Staravia evolves at 34, Luxio is past its level already and learns Volt Switch at 31 with four moves known.
  const { battle, lines } = expLines([mon('392', 40), mon('397', 33, { near: true }), mon('404', 30, { near: true })]);
  expect(lines).toHaveLength(2);
  const [own, staravia, luxio] = battle.expGains;
  expect([own.bench, staravia.bench, luxio.bench]).toEqual([false, true, true]);
  expect(staravia).toMatchObject({ leveledUp: true, newLevel: 34 });
  expect(staravia.evolutions.map((e) => e.toKey)).toEqual(['398']);
  expect(luxio).toMatchObject({ leveledUp: true, newLevel: 31, pendingMoves: ['volt-switch'] });
  expect(luxio.evolutions.map((e) => e.toKey)).toEqual(['405']);
});

test('노력치: 쓰러뜨린 종의 값 그대로, 학습장치가 켜져 있으면 대기 중인 포켓몬도 받는다', () => {
  // A species with a yield of its own next to the real one, so nothing here hangs on the numbers in the data.
  const own = { ...db, pokedex: { ...db.pokedex, species: { ...db.pokedex.species, 113: { ...db.pokedex.species['113'], evYield: { hp: 1, spd: 2 } } } } };
  const after = (extra, heldItem = null) => {
    const rs = region([mon('392', 40), mon('397', 40, { heldItem }), mon('404', 40, { hp: 0 })], extra);
    const battle = createBattle(own, { kind: 'wild', wildMon: mon('113', 40), stageId: ROAD, regionState: rs });
    battle.playerSide.team[0].moves = [{ slug: 'swift', pp: 10, maxPp: 10 }];
    Object.assign(battle.enemySide.team[0], { hp: 1, ability: null });
    battle.enemySide.team[0].stats.spe = 1;
    stepBattle(own, battle, { type: 'move', moveIdx: 0 }, rs);
    return rs.party.map(({ evs }) => Object.fromEntries(Object.entries(evs).filter(([, n]) => n > 0)));
  };
  const one = { hp: 1, spd: 2 };
  expect(getEvYield(own.pokedex.species['113'])).toEqual(one);
  expect(after({})).toEqual([one, one, {}]); // the fainted one gets nothing
  expect(after({ expShareOff: true })).toEqual([one, {}, {}]);
  expect(after({ bag: {} })).toEqual([one, {}, {}]);
  // Its own Power item works for the one that waits, too.
  expect(after({}, 'power-weight')[1]).toEqual({ hp: 9, spd: 2 });
  // The caller's copy is its own: the data stays as it is.
  getEvYield(own.pokedex.species['113']).hp = 99;
  expect(own.pokedex.species['113'].evYield.hp).toBe(1);
});

/* ------------------------------ 화면 ------------------------------ */

const LONG = '가나다라마바사아자차';
const TRAINER = { titleKo: '반바지꼬마', nameKo: '용태', prizeMult: 4, party: [{ key: '113', level: 40 }] };

/** The game on Route 203 with `party` ([key, level, near, nickname]): in a battle about to be won. */
async function open(page, party, { size, fast = true } = {}) {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.setViewportSize(size || { width: 1280, height: 800 });
  await page.goto(`http://127.0.0.1:${process.env.PK_PORT || '4173'}/v2/games/pokemon/data/regions.json`);
  await page.addStyleTag({ url: '/v2/style.css' });
  await page.evaluate(async ([party, fast, trainer, road]) => {
    window.__pkFastAnim = fast;
    document.body.innerHTML = '<div class="game-host"></div><div id="toast" hidden></div>';
    const { mount } = await import('/v2/games/pokemon/main.mjs');
    let bal = 50;
    await mount(document.querySelector('.game-host'), {
      store: { key: 'dc-game:pokemon:exp-test', set() {} }, points: { balance: () => bal, spend: (n) => { bal -= n; return true; } },
    });
    const { createMon, expForLevel } = await import('/v2/games/pokemon/engine/pokemon.mjs');
    const { createBattle } = await import('/v2/games/pokemon/engine/battle.mjs');
    const debug = window.__pkDebug;
    const db = debug.getDb();
    const save = debug.getState();
    const ids = db.story.stages.map((s) => s.id);
    save.currentRegion = 'sinnoh';
    const rs = save.regions.sinnoh;
    Object.assign(rs, {
      started: true, starterSlug: 'chimchar', starterKey: '390', money: 5000, badges: ['1'], stageId: road,
      completedStages: ids.slice(0, ids.indexOf(road)), stageProgress: { dialogueIdx: 100, trainerIdx: 0, wildWins: 3, wildSteps: 9, rivalDone: true, scenes: { rival: 99, rivalWon: 99 } },
      bag: { 'exp-share': 1 },
      party: party.map(([key, level, near, nickname]) => {
        const m = createMon(db, key, level, { shiny: false });
        if (near) m.exp = expForLevel(db.pokedex.species[key].growthRate, level + 1, db.rules) - 1;
        if (nickname) m.nickname = nickname;
        return m;
      }),
    });
    const stage = db.story.stages.find((s) => s.id === road);
    const battle = createBattle(db, { kind: 'trainer', enemyTrainer: trainer, regionState: rs, stageId: road, bg: stage.bg, enemyGround: stage.enemyGround, playerGround: stage.playerGround });
    battle.playerSide.team[0].moves = [{ slug: 'swift', pp: 10, maxPp: 10 }];
    Object.assign(battle.enemySide.team[0], { hp: 1, ability: null });
    battle.enemySide.team[0].stats.spe = 1;
    await debug.setState(save);
    window.said = [];
    new MutationObserver(() => {
      const node = document.querySelector('.pk-dialogue-text');
      const text = node?.textContent.trim();
      if (!text || !text.includes('경험치')) return;
      const range = document.createRange();
      range.selectNodeContents(node);
      const rows = new Set([...range.getClientRects()].filter((r) => r.width > 1).map((r) => Math.round(r.top / 6))).size;
      window.said.push({ text, rows, over: node.scrollWidth > node.clientWidth + 1 });
    }).observe(document.body, { subtree: true, childList: true, characterData: true });
  }, [party, fast, TRAINER, ROAD]);
  return errors;
}
const win = async (page) => {
  await page.locator('.pk-cmd-fight').click();
  await page.locator('.pk-move-btn').first().click();
};
const SIX = [['392', 40, false, LONG], ['397', 38, true], ['404', 36, true], ['75', 41, true], ['315', 39, true], ['444', 40, true]];

for (const [name, size] of [['폰 402px', { width: 402, height: 874 }], ['컴퓨터', { width: 1280, height: 800 }]]) {
  test(`${name}: 경험치 문구는 긴 이름이어도 두 줄 안`, async ({ page }) => {
    for (const [up, nick] of [[[1], LONG], [[1, 2], ''], [[1, 2], LONG], [[1, 2, 3], ''], [[1, 2, 3, 4, 5], LONG]]) {
      const errors = await open(page, SIX.map(([key, level, , own], i) => [key, level, up.includes(i), own || nick]), { size, fast: !process.env.PK_SHOTS_DIR });
      await win(page);
      const bench = () => page.evaluate(() => window.said.filter((s) => s.text.startsWith('나머지 포켓몬은')));
      await expect.poll(async () => (await bench()).at(-1)?.text || '', { timeout: 20000 }).toMatch(/올랐다!$/);
      const said = await page.evaluate(() => window.said);
      expect(said.filter((s) => s.rows > 2 || s.over), JSON.stringify(said.slice(-3))).toEqual([]);
      if (process.env.PK_SHOTS_DIR) await page.screenshot({ path: `${process.env.PK_SHOTS_DIR}/exp-${size.width}-${up.length}${nick ? 'long' : ''}.png` });
      expect(errors).toEqual([]);
    }
  });
}

test('방금 잡은 포켓몬은 자기를 잡은 경험치와 노력치를 받지 않는다', () => {
  const rs = region([mon('392', 50)], { bag: { 'exp-share': 1, 'master-ball': 1 } });
  const wild = mon('143', 30);
  const battle = createBattle(db, { kind: 'wild', wildMon: wild, catchable: true, regionState: rs });
  expect(stepBattle(db, battle, { type: 'ball', itemSlug: 'master-ball' }, rs).outcome).toBe('caught');
  const [mine, caught] = rs.party;
  expect(caught).toMatchObject({ key: '143', level: 30, exp: wild.exp });
  expect(Object.values(caught.evs).reduce((a, b) => a + b, 0)).toBe(0);
  expect(mine.exp).toBeGreaterThan(expForLevel(db.pokedex.species['392'].growthRate, 50, db.rules));
});

test('배틀 도중 부화한 포켓몬은 알의 능력치를 물려받지 않는다', () => {
  // The speed mode counts steps between the turns of one battle, whose team still holds the egg of the same uid.
  const ones = { hp: 1, atk: 1, def: 1, spa: 1, spd: 1, spe: 1 };
  const egg = { isEgg: true, uid: 'egg1', speciesKey: '447', eggStepsLeft: 1, ivs: ones, nature: 'hardy', moves: [], stats: ones, hp: 1, maxHp: 1, level: 1 };
  const rs = region([mon('392', 50, { moves: [{ slug: 'splash', pp: 40, maxPp: 40 }] }), egg]);
  const battle = createBattle(db, { kind: 'wild', wildMon: mon('143', 30, { moves: [{ slug: 'splash', pp: 40, maxPp: 40 }] }), regionState: rs });
  tickDaycareProgress(db, rs, null, 1);
  const born = structuredClone(rs.party[1]);
  expect([born.isEgg || false, born.key, born.moves.length > 0]).toEqual([false, '447', true]);
  stepBattle(db, battle, { type: 'move', moveIdx: 0 }, rs);
  for (const field of ['key', 'level', 'maxHp', 'hp', 'stats', 'moves', 'ability']) expect(rs.party[1][field], field).toEqual(born[field]);
});

test('배틀 뒤에 기술 배우기와 진화를 포켓몬마다 묻는다', async ({ page }) => {
  const errors = await open(page, [['392', 40], ['397', 33, true], ['404', 30, true]]);
  await win(page);
  const skip = async (move) => {
    await expect(page.locator('[data-pk-modal="move-learn"]')).toContainText(move);
    await page.getByRole('button', { name: '배우지 않기' }).click();
    await page.locator('[data-pk-learn-skip="yes"]').click();
  };
  const evolve = async (to) => {
    await expect(page.locator('[data-pk-modal="evolution"]')).toContainText(`${to}로 진화했다!`);
    await page.locator('[data-pk-evo="confirm"]').click();
  };
  await skip('볼트체인지');
  await evolve('찌르호크');
  await skip('인파이트'); // what Staraptor learns by evolving
  await evolve('렌트라');
  await expect.poll(() => page.evaluate(() => window.__pkDebug.getState().regions.sinnoh.party.map((m) => m.key))).toEqual(['392', '398', '405']);
  expect(errors).toEqual([]);
});
