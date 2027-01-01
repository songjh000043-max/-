/** Kanto, Wave 3-C: the Trainer Tower, the diaries of the Pokémon Mansion, the five steps of the Vs. Seeker and the five stars of the card. */
import { test, expect } from '@playwright/test';
import { existsSync, readFileSync } from 'node:fs';
import * as T from '../../public/v2/games/pokemon/engine/trainer_tower.mjs';
import { stepBattle } from '../../public/v2/games/pokemon/engine/battle.mjs';
import { createMon } from '../../public/v2/games/pokemon/engine/pokemon.mjs';
import { ownOf, regionRule } from '../../public/v2/games/pokemon/engine/region.mjs';
import { speedHoldReason } from '../../public/v2/games/pokemon/engine/speed.mjs';
import { createEmptyRegionState, normalizeRegionState } from '../../public/v2/games/pokemon/engine/state.mjs';
import { rematchTeam, seekerLevel } from '../../public/v2/games/pokemon/engine/trainers.mjs';
import { gameData, othersOf } from './games-kit.mjs';

const GAME = new URL('../../public/v2/games/pokemon/', import.meta.url);
const facilities = gameData('kanto_facilities');
const db = {
  ...Object.fromEntries(['pokedex', 'moves', 'abilities', 'items'].map((name) => [name, gameData(name)])),
  region: gameData('regions').find((r) => r.id === 'kanto'), rules: { ...gameData('rules'), ...gameData('kanto_rules') },
  story: gameData('kanto_story'), world: gameData('kanto_world'), rematches: gameData('kanto_rematches'), facilities,
};
const data = facilities.trainerTower;
const foes = [...data.single, ...data.knockout];
const DEX150 = Array.from({ length: 150 }, (_, i) => String(i + 1));
const region = (over = {}) => normalizeRegionState({
  ...createEmptyRegionState('kanto'), started: true, playerName: '레드', starterKey: '1', starterSlug: 'bulbasaur', money: 500, championCleared: true,
  party: [createMon(db, '150', 70, { moves: ['psychic', 'ice-beam', 'thunderbolt', 'flamethrower'], heldItem: 'sitrus-berry' }), createMon(db, '143', 64)], bag: {}, ...over,
}, 'kanto');
/** Fights on by hand: the opponents are down to 1 HP and only splash about. */
function fightOut(rs, battle) {
  for (const m of battle.enemySide.team) Object.assign(m, { hp: 1, ability: null, heldItem: null, moves: [{ slug: 'splash', pp: 40, maxPp: 40 }] });
  let res = {};
  for (let i = 0; i < 40 && !res.outcome; i += 1) {
    const { team, activeIdx } = battle.playerSide;
    res = stepBattle(db, battle, { type: 'move', moveIdx: Math.max(0, team[activeIdx].moves.findIndex((m) => m.pp > 0)) }, T.towerState(rs));
  }
  return res.outcome;
}
/** Begins the next battle as the window does, wins it, and calls it `turns` long. */
function winNext(rs, turns = 3) {
  const battle = T.beginTowerBattle(db, data, rs);
  rs.activeBattle = battle;
  expect(fightOut(rs, battle)).toBe('win');
  battle.turn = turns;
  rs.activeBattle = null;
  return T.finishTowerBattle(data, rs, battle, 'win');
}
const climb = (rs, course, turns) => {
  expect(T.startTower(rs, course)).toEqual({ ok: true });
  for (let i = 0; i < 40; i += 1) {
    const res = winNext(rs, turns);
    if (res.result === 'clear') return res;
  }
  throw new Error('끝나지 않음');
};

/* ---------------- data ---------------- */

test('자료: 싱글 8층 8명 두 마리, 넉아웃 8층 24명 한 마리. 상대는 모두 `monKey`', () => {
  expect([data.single.length, data.knockout.length, new Set(foes.map((t) => t.id)).size]).toEqual([8, 24, 32]);
  for (let floor = 1; floor <= T.FLOORS; floor += 1) {
    expect(data.single.filter((t) => t.floor === floor).map((t) => t.mons.length), `싱글 ${floor}층`).toEqual([2]);
    expect(data.knockout.filter((t) => t.floor === floor).map((t) => t.mons.length), `넉아웃 ${floor}층`).toEqual([1, 1, 1]);
  }
  // `key` would count as a place where the species can be had.
  expect(JSON.stringify({ tower: data, mansion: facilities.mansion })).not.toContain('"key"');
  expect(Object.keys(data).filter((k) => /double|mixed/.test(k))).toEqual([]);
  const bad = [];
  for (const t of foes) {
    if (!t.jobKo || 'nameKo' in t || !existsSync(new URL(`assets/${t.sprite}`, GAME))) bad.push(t.id);
    for (const m of t.mons) {
      const sp = db.pokedex.species[m.monKey];
      const total = Object.values(m.evs).reduce((a, b) => a + b, 0);
      if (!sp || !sp.abilities.includes(m.ability) || !db.items[m.heldItem] || m.moves.length !== 4 || m.moves.some((x) => !db.moves[x])) bad.push(`${t.id} ${m.monKey}`);
      if (!(m.iv >= 10 && m.iv <= 31) || Object.values(m.evs).some((v) => v > 252) || total > 510) bad.push(`${t.id} ${m.monKey} 능력`);
      if (!db.rules.natures.some((n) => n.slug === m.nature)) bad.push(`${t.id} ${m.nature}`);
    }
  }
  expect(bad).toEqual([]);
  expect([...data.shop, ...Object.values(data.prizes).flat()].filter((slug) => !db.items[slug])).toEqual([]);
  expect(Object.values(data.scene).filter((path) => !existsSync(new URL(`assets/${path}`, GAME)))).toEqual([]);
  expect(db.story.stages.some((s) => s.id === data.stageId)).toBe(true);
});

test('자료: 1층과 8층의 상대가 원작 그대로다', () => {
  const line = (t) => t.mons.map((m) => [m.monKey, m.heldItem, m.nature, m.iv, m.moves.join(' ')]);
  expect(line(data.single[0])).toEqual([
    ['160', 'focus-band', 'hardy', 15, 'surf earthquake crunch dragon-claw'], ['115', 'quick-claw', 'adamant', 15, 'crush-claw earthquake rock-tomb aerial-ace']]);
  expect(data.knockout.slice(-3).map((t) => [t.jobKo, ...line(t)[0].slice(0, 4)])).toEqual([
    ['포켓몬 레인저', '121', 'petaya-berry', 'mild', 31], ['포켓몬 레인저', '59', 'sitrus-berry', 'naughty', 31], ['엘리트 트레이너', '3', 'salac-berry', 'quiet', 31]]);
});

test('글: 56자 이하, 남은 표시와 괄호 조사가 없고 시간이 아니라 턴을 말한다', () => {
  const texts = [];
  const walk = (o) => (typeof o === 'string' ? texts.push(o) : o && typeof o === 'object' && Object.values(o).forEach(walk));
  walk([data.say, foes.map((t) => [t.jobKo, t.intro, t.outro, t.winKo]), facilities.mansion.books.map((b) => [b.labelKo, b.pages])]);
  expect(texts.filter((t) => !t.trim() || t.length > 56 || /[{}]|\((이|가|을|를|은|는|과|와)\)/.test(t))).toEqual([]);
  expect(foes.filter((t) => !t.intro || !t.outro || !t.winKo).map((t) => t.id)).toEqual([]);
  expect(JSON.stringify(data.say)).toContain('턴 수');
  expect(JSON.stringify(data.say)).not.toMatch(/시간|타임|분 |초 /);
});

test('소스: 지방 이름도 `innerHTML`도 없다', () => {
  for (const file of ['engine/trainer_tower.mjs', 'ui/trainer_tower.mjs']) {
    expect(readFileSync(new URL(file, GAME), 'utf8'), file).not.toMatch(/['"`](sinnoh|johto|kanto|hoenn)['"`]|신오|성도|관동|innerHTML|\.focus\(\)/);
  }
});

/* ---------------- runs ---------------- */

test('저장: 깨진 값은 버리고, 온전한 도전은 두 번 읽어도 같다', () => {
  const empty = { run: null, clears: { single: 0, knockout: 0 }, best: { single: 0, knockout: 0 }, prizes: [] };
  for (const raw of [undefined, null, 3, [], { run: { course: 'double' }, clears: 'x', best: { single: -4 }, prizes: [3, ''] }]) expect(T.normalizeTrainerTower(raw)).toEqual(empty);
  const rs = region();
  T.startTower(rs, 'knockout');
  const once = T.normalizeTrainerTower(rs.trainerTower);
  expect(once).toEqual(rs.trainerTower);
  expect(once.run).not.toBe(rs.trainerTower.run);
  expect(T.normalizeTrainerTower(once)).toEqual(once);
  for (const over of [{ floor: 9 }, { floor: 0 }, { bout: 3 }, { level: 0 }, { team: [] }, { team: [{ uid: 'a' }] }, { course: 'constructor' }]) {
    expect(T.normalizeTrainerTower({ run: { ...once.run, ...over } }).run, JSON.stringify(over)).toBeNull();
  }
  // The save of the region keeps it.
  expect(normalizeRegionState(JSON.parse(JSON.stringify(rs)), 'kanto').trainerTower).toEqual(rs.trainerTower);
});

test('접수: 알은 빼고 사본만 회복한다. 상대 레벨은 내 파티의 최고 레벨로 끝까지 같다', () => {
  const egg = { ...createMon(db, '25', 1), isEgg: true };
  const rs = region();
  rs.party.push(egg);
  Object.assign(rs.party[0], { hp: 1, status: 'psn' });
  rs.party[1].hp = 0;
  const before = structuredClone(rs.party);
  expect(T.startTower(rs, 'single')).toEqual({ ok: true });
  const { run } = rs.trainerTower;
  expect([run.level, run.floor, run.bout, run.turns, run.team.length]).toEqual([70, 1, 0, 0, 2]);
  expect(run.team.map((m) => [m.hp === m.maxHp, m.status])).toEqual([[true, null], [true, null]]);
  expect(rs.party).toEqual(before);
  expect(T.startTower(rs, 'knockout').ok).toBe(false); // one at a time
  rs.party[0].level = 90;
  const battle = T.beginTowerBattle(db, data, rs);
  expect(battle.enemySide.team.map((m) => [m.key, m.level, m.heldItem, m.nature, m.ivs.atk])).toEqual([['160', 70, 'focus-band', 'hardy', 15], ['115', 70, 'quick-claw', 'adamant', 15]]);
  const again = T.beginTowerBattle(db, data, rs); // after a reload the same opponent stands there
  expect(again.enemySide.team.map((m) => [m.key, m.stats, m.ability, m.gender, m.moves])).toEqual(battle.enemySide.team.map((m) => [m.key, m.stats, m.ability, m.gender, m.moves]));
  expect(T.towerBlock(region({ party: [egg] }))).toContain('싸울 수 있는');
  expect(T.startTower(region(), 'double').ok).toBe(false);
});

test('싱글: 여덟 번 이기면 끝. 턴 수를 기록하고 파티·돈·경험치는 그대로다', () => {
  const rs = region();
  rs.party[0].hp = 5;
  const before = structuredClone(rs.party);
  const seen = [...rs.pokedexSeen];
  const floors = [];
  T.startTower(rs, 'single');
  for (let i = 0; i < 8; i += 1) {
    floors.push(T.nextFoe(data, rs.trainerTower.run).id);
    const res = winNext(rs, 4);
    expect(res.result).toBe(i < 7 ? 'floor' : 'clear');
    if (i === 7) expect(res).toEqual({ result: 'clear', course: 'single', turns: 32, record: true, prize: 'up-grade', owed: false });
  }
  expect(floors).toEqual(data.single.map((t) => t.id));
  expect(rs.trainerTower).toEqual({ run: null, clears: { single: 1, knockout: 0 }, best: { single: 32, knockout: 0 }, prizes: [] });
  expect([rs.party, rs.money, rs.bag, rs.pokedexSeen]).toEqual([before, 500, { 'up-grade': 1 }, seen]);
});

test('넉아웃: 층마다 세 명씩 스물네 명', () => {
  const rs = region();
  T.startTower(rs, 'knockout');
  const met = [];
  const results = [];
  while (rs.trainerTower.run && met.length < 30) {
    met.push(T.nextFoe(data, rs.trainerTower.run).id);
    results.push(winNext(rs, 2).result);
  }
  expect(met).toEqual(data.knockout.map((t) => t.id));
  expect(results).toEqual([...Array.from({ length: 7 }, () => ['next', 'next', 'floor']).flat(), 'next', 'next', 'clear']);
  expect([rs.trainerTower.best.knockout, rs.bag['metal-coat']]).toEqual([48, 1]);
});

test('기록과 상품: 더 적은 턴만 새 기록, 상품은 차례로 바뀌고 일곱 번째부터 같다', () => {
  const rs = region();
  const turns = [5, 6, 3, 4, 4, 4, 4, 4];
  const runs = turns.map((n) => climb(rs, 'single', n));
  expect(runs.map((r) => r.record)).toEqual([true, false, true, false, false, false, false, false]);
  expect(rs.trainerTower.best.single).toBe(24);
  expect(runs.map((r) => r.prize)).toEqual(['up-grade', 'dragon-scale', 'white-herb', 'hp-up', 'carbos', 'metal-coat', 'up-grade', 'up-grade']);
  // No room in the bag: it waits at the counter.
  rs.bag['up-grade'] = 999;
  expect(climb(rs, 'single', 4)).toMatchObject({ prize: 'up-grade', owed: true });
  expect([rs.trainerTower.prizes, T.claimPrizes(rs)]).toEqual([['up-grade'], []]);
  rs.bag['up-grade'] = 10;
  expect([T.claimPrizes(rs), rs.trainerTower.prizes, rs.bag['up-grade']]).toEqual([['up-grade'], [], 11]);
});

test('층 사이에 회복이 없고, 지거나 그만두면 기록 없이 원래 파티가 남는다', () => {
  const rs = region({ party: [createMon(db, '129', 5, { moves: ['splash'], heldItem: 'oran-berry' })] });
  const before = structuredClone(rs.party);
  T.startTower(rs, 'single');
  rs.trainerTower.run.level = 100;
  const battle = T.beginTowerBattle(db, data, rs);
  let res = {};
  for (let i = 0; i < 60 && !res.outcome; i += 1) res = stepBattle(db, battle, { type: 'move', moveIdx: 0 }, T.towerState(rs));
  expect([res.outcome, battle.noGain, battle.special.kind]).toEqual(['lose', true, T.TOWER_KIND]);
  expect(res.events.at(-1).text).toContain('승부에서 졌다');
  expect(T.finishTowerBattle(data, rs, battle, 'lose')).toEqual({ result: 'lost', course: 'single' });
  expect([rs.party, rs.money, rs.trainerTower.run, rs.trainerTower.best.single]).toEqual([before, 500, null, 0]);
  expect(T.finishTowerBattle(data, rs, battle, 'win')).toBeNull(); // counted once

  const hurt = region();
  const own = structuredClone(hurt.party);
  T.startTower(hurt, 'single');
  Object.assign(hurt.trainerTower.run.team[0], { hp: 7, status: 'par' });
  winNext(hurt); // the copy eats its berry, the party keeps its own
  const [copy] = hurt.trainerTower.run.team;
  expect([copy.hp < copy.maxHp, copy.status, copy.heldItem, own[0].heldItem]).toEqual([true, 'par', null, 'sitrus-berry']);
  T.leaveTower(hurt);
  expect([hurt.trainerTower.run, hurt.party, hurt.trainerTower.clears.single]).toEqual([null, own, 0]);
});

test('새로고침: 배틀 한가운데서 다시 열어도 그 턴부터 이어지고 파티는 그대로다', () => {
  const rs = region();
  const before = structuredClone(rs.party);
  T.startTower(rs, 'single');
  rs.activeBattle = T.beginTowerBattle(db, data, rs);
  stepBattle(db, rs.activeBattle, { type: 'move', moveIdx: 1 }, T.towerState(rs));
  const loaded = normalizeRegionState(JSON.parse(JSON.stringify(rs)), 'kanto');
  expect(loaded.activeBattle.special).toEqual(rs.activeBattle.special);
  expect(loaded.party.map((m) => [m.uid, m.hp, m.heldItem, m.moves])).toEqual(before.map((m) => [m.uid, m.hp, m.heldItem, m.moves]));
  expect(fightOut(loaded, loaded.activeBattle)).toBe('win');
  expect(T.finishTowerBattle(data, loaded, loaded.activeBattle, 'win').result).toBe('floor');
  expect(loaded.trainerTower.run).toMatchObject({ floor: 2, bout: 0, phase: 'floor' });
});

test('가방: 배틀 중에도 층 사이에도 진짜 가방의 도구를 쓴다', () => {
  const rs = region({ bag: { 'full-restore': 2, revive: 1, 'ultra-ball': 3, 'rare-candy': 1 } });
  T.startTower(rs, 'single');
  const { team } = rs.trainerTower.run;
  expect(T.towerMedicine(db, rs).sort()).toEqual(['full-restore', 'revive']);
  expect(T.useTowerItem(db, rs, 'full-restore', 0).ok).toBe(false); // nothing to heal: nothing is spent
  expect(T.useTowerItem(db, rs, 'rare-candy', 0).ok).toBe(false);
  team[1].hp = 0;
  expect(T.useTowerItem(db, rs, 'revive', 1).ok).toBe(true);
  expect([team[1].hp > 0, rs.bag.revive]).toEqual([true, undefined]);
  team[0].hp = 1;
  const battle = T.beginTowerBattle(db, data, rs);
  const res = stepBattle(db, battle, { type: 'item', itemSlug: 'full-restore', partyIdx: 0 }, T.towerState(rs));
  expect([Boolean(res.events[0]?.invalid), rs.bag['full-restore'], res.turnCost]).toEqual([false, 1, 1]);
  team.forEach((m) => { m.hp = 0; });
  expect([T.canGoOn(rs.trainerTower.run), T.beginTowerBattle(db, data, rs)]).toEqual([false, null]);
});

test('스피드 모드: 타워의 배틀은 직접 싸운다', () => {
  const rs = region();
  T.startTower(rs, 'knockout');
  expect(speedHoldReason(db, rs, T.beginTowerBattle(db, data, rs))).toContain('직접');
});

/* ---------------- diaries, Vs. Seeker, stars ---------------- */

test('포켓몬저택 일지 네 권: 날짜 차례이고 이야기의 글과 같다. 한 권씩 읽어도 센다', () => {
  const { books, stageId } = facilities.mansion;
  expect(books.map((b) => [b.id, b.floorKo, b.dateKo, b.source])).toEqual([
    ['diary_1', '2F', '7월 5일', 'frlg:427'], ['diary_2', '2F', '7월 10일', 'frlg:428'], ['diary_3', '3F', '2월 6일', 'frlg:438'], ['diary_4', 'B1F', '9월 1일', 'frlg:445']]);
  const told = (id) => db.story.stages.find((s) => s.id === id);
  const mansion = told(stageId);
  for (const lines of [[...mansion.dialogues, ...mansion.afterDialogues], told('kpg_mansion_journal').dialogues]) {
    for (const b of books) expect(lines.filter((l) => l.source === b.source).map((l) => l.text), b.id).toEqual(b.pages);
  }
  const rs = region({ pokedexCaught: DEX150, leagueStrongWins: 1 });
  books.forEach((b, i) => {
    expect(regionRule(db, rs, 'mewReady'), b.id).toBe(false);
    ownOf(db).onClear.readDiary(db, rs, b.id);
    expect(rs.kanto.diaries).toHaveLength(i + 1);
  });
  expect(regionRule(db, rs, 'mewReady')).toBe(true);
});

test('배틀서처: 원작의 다섯 단계가 차례로 열리고 단계마다 더 강한 팀이 나온다', () => {
  const rs = region({ championCleared: false, completedStages: [], trainerWins: { bug_catcher_colton: 0 } });
  const colton = db.story.stages.flatMap((s) => s.trainers).find((t) => t.id === 'bug_catcher_colton');
  const steps = [
    () => {}, () => { rs.bag['vs-seeker'] = 1; }, () => { rs.stageId = 'kt07_celadon_city'; },
    () => { rs.completedStages.push('kt07_celadon_city', 'kt10_fuchsia_city'); }, () => { rs.championCleared = true; }, () => { rs.completedStages.push('kpg_celio_sapphire'); },
  ];
  const tiers = steps.map((open, level) => {
    open();
    expect(seekerLevel(rs, db)).toBe(level);
    const { tier, trainer } = rematchTeam(db, rs, colton);
    if (tier) rs.trainerWins.bug_catcher_colton = tier;
    return [tier, trainer.party.at(-1).level];
  });
  expect(tiers.map(([tier]) => tier)).toEqual([0, 1, 1, 3, 3, 5]);
  expect(tiers.at(-1)[1]).toBe(51);
  // The other regions keep the steps they had.
  for (const id of othersOf('kanto')) {
    const land = { region: gameData('regions').find((r) => r.id === id), world: gameData(`${id}_world`) };
    expect(seekerLevel({ bag: {}, completedStages: [] }, land), id).toBe(0);
  }
  expect(gameData('sinnoh_world').config.seekerSteps).toHaveLength(5);
});

test('별 셋째~다섯째: 강화 리그, 두 코스, 석실 일곱 곳을 지방의 규칙이 판정한다', () => {
  const chambers = db.story.stages.filter((s) => /^kpg_\w+_chamber$/.test(s.id));
  expect(chambers).toHaveLength(7);
  const letters = chambers.map((s) => { const e = s.encounters.pool.find((x) => String(x.key) === '201'); return Array.isArray(e.looks) ? e.looks[0] : Object.keys(e.looks)[0]; });
  const rs = region();
  const now = () => ['leagueRematch', 'towerCleared', 'unownChambers'].map((name) => regionRule(db, rs, name));
  expect(now()).toEqual([false, false, false]);
  climb(rs, 'single', 1);
  rs.looksSeen = { 201: letters.slice(1) };
  expect(now()).toEqual([false, false, false]);
  climb(rs, 'knockout', 1);
  rs.looksSeen = { 201: letters };
  rs.leagueStrongWins = 1;
  expect(now()).toEqual([true, true, true]);
});

/* ---------------- screens ---------------- */

const FIVE = [['championCleared', '관동지방 클리어'], ['dexComplete', '관동도감 완성'], ['leagueRematch', '강화 리그 승리'], ['towerCleared', '트레이너타워 두 코스 클리어'], ['unownChambers', '석실 일곱 곳의 안농']]
  .map(([rule, labelKo]) => ({ id: rule, rule, labelKo }));

/** A blank page of the game with one feature on it, so the window is the same whether or not the region is open yet. */
async function blank(page, size) {
  await page.setViewportSize(size);
  await page.goto(`http://127.0.0.1:${process.env.PK_PORT || '4173'}/v2/games/pokemon/style.css`);
  await page.setContent('<!doctype html><div class="game-host" data-game="pokemon"></div>');
  await page.addStyleTag({ url: '/v2/style.css' });
  await page.addStyleTag({ url: '/v2/games/pokemon/style.css' });
}

async function openTower(page, rs, size) {
  await blank(page, size);
  await page.evaluate(async (state) => {
    const [{ loadRegion }, { createTrainerTowerFeature }] = await Promise.all([import('/v2/games/pokemon/engine/region.mjs'), import('/v2/games/pokemon/ui/trainer_tower.mjs')]);
    const host = document.querySelector('.game-host');
    const db = await loadRegion('kanto');
    const w = { rs: state, saves: 0, began: null };
    const closeModal = () => host.replaceChildren();
    w.feature = createTrainerTowerFeature({
      db, rs: () => w.rs, persist: () => { w.saves += 1; }, updateHeader() {}, renderCurrentView() {}, closeModal, devOn: () => false, isBusy: () => false,
      townHere: () => null, openModal: (node) => host.replaceChildren(node), startBattle: async (opts, { prebuilt }) => { w.began = prebuilt; },
    });
    window.tt = w;
    w.feature.open('trainer_tower');
  }, rs);
  await expect(page.locator('[data-tt-start="single"]')).toBeVisible();
}
// (The party board of the kit uses the 8px beside the text on a phone, so it is the window and its body that are measured.)
const overflow = (page) => page.evaluate(() => [...document.querySelectorAll('.pk-modal, .pk-modal-body')].filter((n) => n.scrollWidth > n.clientWidth + 1).map((n) => n.className));

for (const width of [320, 420]) {
  test(`화면 ${width}px: 접수·설명·상점·층·그만두기가 넘치지 않고, 창은 ×로만 닫힌다`, async ({ page }) => {
    const rs = region({ stageId: data.stageId, bag: { 'full-restore': 3, 'max-potion': 2, revive: 5, ether: 1 } });
    await openTower(page, rs, { width, height: 700 });
    const at = (name) => page.locator(`[data-${name}]`);
    expect(await overflow(page)).toEqual([]);
    await at('tt-explain').click();
    for (let i = 0; i < data.say.explain.length; i += 1) {
      await expect(page.locator('.pk-fac-line')).toHaveText(data.say.explain[i]);
      await at('tt-next').click();
    }
    await at('tt-shop').click();
    await expect(page.locator('.pk-shopx-row')).toHaveCount(data.shop.length);
    expect(await overflow(page)).toEqual([]);
    await at('tt-back').click();
    await page.locator('[data-tt-start="knockout"]').click();
    await expect(at('tt-foe')).toHaveCount(3);
    await at('tt-bag').click();
    await expect(at('tt-item')).toHaveCount(4);
    expect(await overflow(page)).toEqual([]);
    expect(await page.evaluate(() => [window.tt.feature.blocksSpeed(window.tt.rs) !== '', window.tt.feature.quick(window.tt.rs)[0].sub])).toEqual([true, '1층에서 이어서']);
    await at('tt-leave').click();
    await at('tt-stay').click();
    await at('tt-leave').click();
    await at('tt-leave-yes').click();
    await expect(page.locator('[data-tt-board="knockout:0:0"]')).toBeVisible();
    expect(await page.evaluate(() => [window.tt.rs.trainerTower.run, window.tt.feature.blocksSpeed(window.tt.rs)])).toEqual([null, '']);
    await page.mouse.click(2, 2);
    await expect(page.locator('.pk-modal')).toBeVisible();
    await page.locator('[data-pk-close]').click();
    await expect(page.locator('.pk-modal')).toHaveCount(0);
  });
}

test('화면: 승부를 시작하고, 마지막 층을 이기면 오너가 상품과 새 기록을 말한다', async ({ page }) => {
  const rs = region({ stageId: data.stageId });
  T.startTower(rs, 'single');
  for (let i = 0; i < 7; i += 1) winNext(rs, 2);
  const run = rs.trainerTower;
  rs.trainerTower = undefined;
  await openTower(page, rs, { width: 420, height: 800 });
  await page.evaluate((saved) => { window.tt.rs.trainerTower = saved; window.tt.feature.open('trainer_tower'); }, run);
  await expect(page.locator('[data-tt-floor="8:0"]')).toBeVisible();
  await page.locator('[data-tt-fight]').click();
  await page.evaluate(() => {
    const w = window.tt;
    w.began.turn = 3;
    w.rs.activeBattle = null;
    w.feature.afterBattle('win', w.began);
    w.feature.resumeView('win', w.began);
  });
  await expect(page.locator('[data-tt-prize="up-grade"]')).toContainText('17턴');
  const pages = [...data.say.owner, ...data.say.gift, ...data.say.record];
  for (const line of pages) {
    await expect(page.locator('.pk-fac-line')).toHaveText(line);
    await page.locator('[data-tt-next]').click();
  }
  await expect(page.locator('[data-tt-board="single:17:1"]')).toBeVisible();
});

test('트레이너 카드: 관동은 별 다섯 개까지, 다른 지방의 별 수는 규칙 그대로다', async ({ page }) => {
  const rs = region({ pokedexSeen: DEX150, pokedexCaught: DEX150, leagueStrongWins: 1 });
  rs.trainerTower = { run: null, clears: { single: 1, knockout: 1 }, best: { single: 30, knockout: 0 }, prizes: [] };
  rs.looksSeen = { 201: Array.from('ABCDEFGHIJKLMNOPQRSTUVWXYZ?!').concat(db.story.stages.flatMap((s) => (s.encounters?.pool || []).flatMap((e) => (Array.isArray(e.looks) ? e.looks : Object.keys(e.looks || {}))))) };
  await blank(page, { width: 420, height: 800 });
  const ids = othersOf('kanto');
  const card = await page.evaluate(async ([state, five, lands]) => {
    const [{ loadRegion }, { renderTrainerCard }] = await Promise.all([import('/v2/games/pokemon/engine/region.mjs'), import('/v2/games/pokemon/ui/pt_card.mjs')]);
    const load = async (id, stars) => { const db = await loadRegion(id); return stars ? { ...db, region: { ...db.region, features: [...db.region.features, 'trainerTower'] }, world: { ...db.world, config: { ...db.world.config, cardStars: stars } } } : db; };
    const count = (db, over) => Number(renderTrainerCard(db, { ...state, ...over }).querySelector('.pk-tcx').className.match(/is-star(\d)/)[1]);
    const kanto = await load('kanto', five);
    const node = renderTrainerCard(kanto, state);
    return {
      all: count(kanto, {}), noTower: count(kanto, { trainerTower: undefined }), none: count(kanto, { championCleared: false, pokedexSeen: [], pokedexCaught: [], leagueStrongWins: 0, trainerTower: undefined, looksSeen: {} }),
      rows: [...node.querySelectorAll('[data-pk-tower]')].map((n) => n.dataset.pkTower),
      others: await Promise.all(lands.map(async (id) => { const db = await loadRegion(id); return [count(db, { pokedexSeen: [], pokedexCaught: [] }), renderTrainerCard(db, state).querySelectorAll('[data-pk-tower]').length]; })),
    };
  }, [rs, FIVE, ids]);
  // Champion everywhere; the League beaten once more counts where the card of that region asks for it.
  const starsOf = (id) => 1 + gameData(`${id}_world`).config.cardStars.filter((s) => s.rule === 'leagueRematch').length;
  expect(card).toEqual({ all: 5, noTower: 4, none: 0, rows: ['single:30'], others: ids.map((id) => [starsOf(id), 0]) });
});
