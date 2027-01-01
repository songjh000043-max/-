/**
 * Hoenn before it opens: four regions in one save never touch one another (nor do the two sides of its story), old and broken saves open, and
 * what goes wrong only at the edge: an Egg in the Hall of Fame, a Mega form left behind in the save, speed mode in front of what is the
 * player's own, the Pokédex from every beginning, the arrows of a Gym on the narrowest phone.
 */
import { test, expect } from '@playwright/test';
import { createBattle, stepBattle } from '../../public/v2/games/pokemon/engine/battle.mjs';
import { createServerSave, readServer } from '../../public/v2/games/pokemon/engine/cloud.mjs';
import { makeGiftEgg } from '../../public/v2/games/pokemon/engine/daycare.mjs';
import { actGym, GYM_PUZZLE_KO, moveGym, newBoard } from '../../public/v2/games/pokemon/engine/gym_puzzle.mjs';
import { reachableTargets } from '../../public/v2/games/pokemon/engine/gym_route.mjs';
import { fitsWhen } from '../../public/v2/games/pokemon/engine/people.mjs';
import { createMon } from '../../public/v2/games/pokemon/engine/pokemon.mjs';
import { canEnterRegion, hasFeature, registerRegions, regionRule, useRegion } from '../../public/v2/games/pokemon/engine/region.mjs';
import { runSpeedMode, speedHoldReason, storyHoldReason } from '../../public/v2/games/pokemon/engine/speed.mjs';
import {
  createEmptyRegionState, createEmptySave, depositToCrossRegionBank, disableDevMode, enableDevMode, normalizeRegionState, normalizeSave, withdrawFromCrossRegionBank,
} from '../../public/v2/games/pokemon/engine/state.mjs';
import * as story from '../../public/v2/games/pokemon/engine/story.mjs';
import { brokenImages, expectNoOverflow, gameData, openGame, othersOf, patchState, playUntil, readState, startedRegions } from './games-kit.mjs';

const shared = Object.fromEntries(['pokedex', 'moves', 'abilities', 'items'].map((name) => [name, gameData(name)]));
const REGIONS = gameData('regions');
const IDS = startedRegions();
/** Which one it is, from 1: `rich` makes every number of a region from it. */
const nth = (id) => IDS.indexOf(id) + 1;
/** A file of the region that `files` of `regions.json` names; one that is not written yet is left out. */
const filed = (id, name) => (REGIONS.find((r) => r.id === id).files?.includes(name) ? { [name]: gameData(`${id}_${name}`) } : {});
const load = (id) => ({
  ...shared, region: REGIONS.find((r) => r.id === id), rules: { ...gameData('rules'), ...gameData(`${id}_rules`) }, story: gameData(`${id}_story`), world: gameData(`${id}_world`),
  rematches: gameData(`${id}_rematches`), mapInfo: gameData(`${id}_map_info`), ...filed(id, 'gym_puzzles'), ...filed(id, 'facilities'),
  ...(id === 'hoenn' && { frontier: { ...gameData('frontier'), ...gameData('hoenn_frontier') } }),
});
const DB = Object.fromEntries(IDS.map((id) => [id, load(id)]));
const db = DB.hoenn;
const { world } = db;
const { species, megaForms } = shared.pokedex;
registerRegions(REGIONS);
// The region the engine falls back on is shared by every spec of a worker: Sinnoh again when this one is over.
test.beforeAll(() => { useRegion(db); });
test.afterAll(() => { useRegion(DB.sinnoh); });
const chainOf = (d) => { const out = []; for (let s = d.story.stages[0]; s; s = story.getStage(d, s.nextStageId)) out.push(s.id); return out; };
const chain = chainOf(db);
const before = (id) => chain.slice(0, chain.indexOf(id));
const CHAMPION = 'hn_lg_steven';
const SIDES = ['ruby', 'sapphire'];
const HUB = { dialogueIdx: 999, afterDialogueIdx: 999, trainerIdx: 999, bossDone: true, rivalDone: true, wildBossDone: true };
const FRESH = { dialogueIdx: 999, afterDialogueIdx: 0, trainerIdx: 0, wildSteps: 99, wildWins: 99 };
const ALL = { badges: db.rules.badges.map((b) => b.id), hms: db.rules.hms.map((h) => h.id) };
const plain = (x) => JSON.parse(JSON.stringify(x));
const mon = (key, level, over = {}) => Object.assign(createMon(db, key, level, { shiny: false }), over);
const save = (over = {}) => normalizeRegionState({
  ...createEmptyRegionState('hoenn'), started: true, variant: 'ruby', playerName: '휘웅', starterKey: '252', starterSlug: 'treecko', party: [mon('260', 60)], stageId: 'hn_tw_rustboro', ...over,
}, 'hoenn');
const purse = (n) => { const w = { left: n }; w.points = { balance: () => w.left, spend: (c) => { if (c > w.left) return false; w.left -= c; return true; } }; return w; };

/** Hoenn's own corner of a save, nothing in it as it is in a new one. */
const own = (variant) => ({
  variant, leagueStrongWins: 2, hoenn: { soot: 1234, regiSeal: true, trick: ['room_1'], tutors: ['grass-pledge'], megaSeen: ['254-mega'], mirage: { kind: 'cave', spot: 's3' }, fossil: variant === 'ruby' ? '345' : '347' },
  gymPuzzle: { boards: {}, solved: ['hn_gym_rustboro'], skipped: ['hn_gym_dewford'] },
});
/** One region of a save worth losing: nothing in it is the same as in another one. */
function rich(id, n, variant) {
  const d = DB[id];
  const make = (key, level) => createMon(d, key, level, { shiny: false });
  const done = chainOf(d).slice(0, id === 'hoenn' ? chain.indexOf('hn_tw_rustboro') : 12 + n);
  const rs = {
    ...createEmptyRegionState(id), started: true, playerName: `주인공${n}`, starterKey: d.region.starterIds[0], starterSlug: story.starterSlugs(d)[d.region.starterIds[0]], stageId: chainOf(d)[done.length],
    completedStages: done, stageProgress: { ...HUB }, money: 1000 * n + n, bag: { potion: n, 'poke-ball': n * 10 }, badges: d.rules.badges.slice(0, n).map((b) => b.id),
    party: [make(d.region.starterIds[0], 20 + n), make('16', 10 + n)], battlesWon: n * 7, pointsSpent: n * 3, coins: n * 11, pokedexCaught: ['16'], pokedexSeen: ['16', '19'],
  };
  rs.boxes[n][n] = make('19', 5 + n);
  if (id === 'kanto') Object.assign(rs, { kanto: { fossil: '138', dojo: '106', tutors: [], diaries: ['diary_1'] }, trainerTower: { run: null, best: { single: 31, knockout: null }, clears: { single: 2, knockout: 0 }, prizes: [] } });
  else if (id === 'hoenn') Object.assign(rs, own(variant), { frontier: { bp: 20, streaks: { maison: 4, maison_super: 9 }, best: { maison: 24, maison_super: 9 }, prints: { maison: 'silver' } } });
  else rs.frontier = { ...rs.frontier, streaks: { tower: n * 6 }, best: { tower: n * 6 }, bp: n * 5 };
  return normalizeRegionState(plain(rs), id);
}
const fourRegions = (variant = 'ruby') => normalizeSave({ ...createEmptySave(), currentRegion: 'hoenn', regions: Object.fromEntries(IDS.map((id) => [id, rich(id, nth(id), variant)])) });
/** What must not leak from one region into another. */
const partsOf = (whole) => Object.fromEntries(Object.entries(whole.regions).map(([id, rs]) => [id, plain({
  money: rs.money, bag: rs.bag, boxes: rs.boxes, badges: rs.badges, party: rs.party, streaks: rs.frontier?.streaks, best: rs.frontier?.best, bp: rs.frontier?.bp, coins: rs.coins, done: rs.completedStages, at: rs.stageId,
  own: [rs.variant ?? null, rs.hoenn ?? null, rs.gymPuzzle ?? null, rs.leagueStrongWins ?? null, rs.kanto ?? null, rs.trainerTower ?? null], spent: rs.pointsSpent, won: rs.battlesWon,
})]));

/* ------------------------------------------------------------------ one save, four regions */

for (const variant of SIDES) {
  test(`격리(${variant}): 네 지방을 열 번 오가며 저마다 벌고 사도 다른 지방의 돈·가방·PC·배지·연승·갈래는 그대로다`, () => {
    let whole = fourRegions(variant);
    const first = partsOf(whole);
    expect(IDS.map((id) => first[id].money)).toEqual(IDS.map((id) => 1001 * nth(id)));
    expect(IDS.map((id) => first[id].badges.length)).toEqual(IDS.map(nth));
    expect([first.sinnoh.streaks.tower, first.johto.streaks.tower, first.hoenn.streaks.maison_super, first.hoenn.best.maison]).toEqual([6 * nth('sinnoh'), 6 * nth('johto'), 9, 24]);
    expect(IDS.map((id) => first[id].own[0])).toEqual(IDS.map((id) => (id === 'hoenn' ? variant : null)));
    expect(first.hoenn.own[1]).toEqual(own(variant).hoenn);
    try {
      for (let i = 1; i <= 10; i += 1) for (const id of IDS) {
        useRegion(DB[id]);
        whole.currentRegion = id;
        const rs = whole.regions[id];
        expect(story.getStageProgressSummary(DB[id], rs).stage.id).toBe(first[id].at);
        rs.money += 10;
        expect(story.buyItem(DB[id], rs, 'potion', 1).ok, `${i}번째 ${id}`).toBe(true);
        rs.money = first[id].money;
        whole = normalizeSave(plain(whole)); // closed and opened
        const now = partsOf(whole);
        for (const other of IDS) {
          const bag = { ...first[other].bag, potion: first[other].bag.potion + i - (IDS.indexOf(other) > IDS.indexOf(id) ? 1 : 0) };
          expect(now[other], `${i}번째 ${id} 뒤의 ${other}`).toEqual({ ...first[other], bag });
        }
        expect(whole.currentRegion).toBe(id);
      }
    } finally { useRegion(db); }
  });
}

test('클라우드: 두 기기의 호연 진행이 이어지고, 다른 지방과 갈래는 그대로다', async () => {
  let doc = null;
  let revs = 0;
  const cloud = {
    load: async () => doc && { ...doc },
    save: async (data, base) => {
      if ((doc?.rev ?? null) !== base) return { ok: false, conflict: true };
      doc = { rev: `r${revs += 1}`, savedAt: 1, data: plain(data) };
      return { ok: true, rev: doc.rev };
    },
  };
  const windowOf = (id, whole) => {
    const d = { save: whole, sync: createServerSave({ cloud, session: { id, tab: id }, getSave: () => d.save, onElsewhere: () => { throw new Error('묻지 않아야 함'); }, now: () => 1 }) };
    return d;
  };
  const a = windowOf('a', fourRegions('sapphire'));
  const { hoenn: _, ...others } = plain(a.save.regions);
  a.sync.begin({ rev: null });
  a.sync.changed();
  expect(await a.sync.flush()).toBe('saved');
  const first = await readServer(cloud);
  const b = windowOf('b', normalizeSave(first.save));
  expect(plain(b.save.regions)).toEqual(plain(a.save.regions));
  b.sync.begin({ rev: first.rev });
  b.save.regions.hoenn.hoenn.soot = 77;
  b.sync.changed();
  expect(await b.sync.flush()).toBe('saved');
  const back = normalizeSave((await readServer(cloud)).save);
  expect(plain(back.regions)).toMatchObject({ ...others, hoenn: { variant: 'sapphire', hoenn: { soot: 77, fossil: '347' }, frontier: { best: { maison: 24 } } } });
});

/** Saves of Hoenn nobody meant to write: from before it was there, empty, and torn. */
function oddSaves() {
  const whole = fourRegions();
  const old = plain(whole.regions.hoenn);
  for (const k of ['variant', 'hoenn', 'leagueStrongWins', 'gymPuzzle', 'storyRev', 'people', 'frontier', 'berries', 'seeker', 'trainerWins']) delete old[k];
  const broken = {
    ...plain(whole.regions.hoenn), variant: 'emerald', hoenn: 'x', gymPuzzle: 7, leagueStrongWins: 'many', frontier: [], daycare: null, badges: 'all', completedStages: null, bag: 3, party: 'none', boxes: {}, stageProgress: null,
  };
  const torn = { ...plain(whole.regions.hoenn), leagueStrongWins: -3, hoenn: { soot: -5, regiSeal: 'yes', trick: { room_1: true }, tutors: null, megaSeen: [1, null, '254-mega'], mirage: 's3', fossil: '138' } };
  return { whole, list: { old, empty: {}, nothing: null, text: 'hoenn', broken, torn } };
}
const NEW_CORNER = { soot: 0, regiSeal: false, trick: [], tutors: [], megaSeen: [], mirage: null, fossil: null };

test('저장: 옛·빈·깨진 호연 저장이 열리고, 두 번 열어도 같으며, 다른 지방을 건드리지 않는다', () => {
  const { whole, list } = oddSaves();
  const { hoenn: __, ...others } = plain(whole.regions);
  for (const [name, raw] of Object.entries(list)) {
    const read = normalizeSave({ ...plain(whole), regions: { ...plain(whole.regions), hoenn: raw } });
    for (const id of othersOf('hoenn')) expect(plain(read.regions[id]), `${name} ${id}`).toEqual(others[id]);
    const rs = normalizeRegionState(plain(read.regions.hoenn), 'hoenn');
    expect([Array.isArray(rs.badges), Array.isArray(rs.completedStages), Array.isArray(rs.party), Array.isArray(rs.boxes)], name).toEqual([true, true, true, true]);
    expect(plain(normalizeRegionState(plain(rs), 'hoenn')), name).toEqual(plain(rs));
    expect(() => story.getStageProgressSummary(db, rs), name).not.toThrow();
    for (const rule of ['megaSeenAll', 'maison50', 'trickSolved', 'hoennLeagueCleared', 'sealBroken', 'hoennDexReady']) expect(regionRule(db, rs, rule), `${name} ${rule}`).toBe(false);
    expect([rs.variant, rs.hoenn], name).toEqual(name === 'torn' ? ['ruby', { ...NEW_CORNER, megaSeen: ['254-mega'] }] : [null, NEW_CORNER]);
  }
  expect(normalizeSave({ ...plain(whole), regions: { ...plain(whole.regions), hoenn: list.old } }).regions.hoenn).toMatchObject({ money: 1001 * nth('hoenn'), badges: whole.regions.hoenn.badges, completedStages: whole.regions.hoenn.completedStages });
  // A save that has never heard of Hoenn does not get one until the player goes there.
  const never = normalizeSave({ ...plain(whole), currentRegion: 'sinnoh', regions: others });
  expect([Object.keys(never.regions).sort(), never.currentRegion]).toEqual([othersOf('hoenn').sort(), 'sinnoh']);
});

test('새 게임: 한 번도 다시 열지 않은 저장에도 화산재와 만난 메가 모습이 적힌다', () => {
  // As the game begins one: nothing has brought it into shape yet.
  const rs = Object.assign(createEmptyRegionState('hoenn'), { started: true, variant: 'ruby', bag: { 'mega-bracelet': 1, 'soot-sack': 1 }, party: [mon('254', 80, { heldItem: 'sceptilite', moves: [{ slug: 'swift', pp: 20, maxPp: 20 }] })] });
  const b = createBattle(db, { kind: 'wild', stageId: 'hn_rt113', wildMon: mon('261', 5), catchable: true, regionState: rs });
  b.enemySide.team[0].hp = 1;
  for (let i = 0; i < 5 && !b.outcome; i += 1) stepBattle(db, b, { type: 'move', moveIdx: 0, mega: i === 0 }, rs);
  expect([b.outcome, rs.hoenn?.megaSeen, rs.hoenn?.soot > 0]).toEqual(['win', ['254-mega'], true]);
});

test('개발자 모드: 호연에서 켰다 끄면 네 지방이 모두 처음 그대로이고, 아직 안 열린 지방의 문도 다시 닫힌다', () => {
  const whole = fourRegions('sapphire');
  const was = plain(whole.regions);
  const shut = { ...db.region, playable: false };
  expect(enableDevMode(db, whole, 'hoenn', (key, level, opts) => createMon(db, key, level, opts)).ok).toBe(true);
  expect(whole.regions.hoenn.party.map((m) => m.key)).toEqual(['493']);
  expect([whole.regions.hoenn.devMode, canEnterRegion(shut, whole.devMode)]).toEqual([true, true]);
  Object.assign(whole.regions.hoenn, { variant: 'ruby', hoenn: { ...whole.regions.hoenn.hoenn, soot: 9999, regiSeal: false } });
  whole.regions.hoenn.completedStages.push('hn_pg_jirachi');
  const again = normalizeSave(plain(whole)); // closed and opened in the middle
  expect(disableDevMode(again)).toEqual({ ok: true, restored: ['hoenn'] });
  expect(plain(again.regions)).toEqual(was);
  expect([again.devMode, 'devBackup' in again, Object.values(again.regions).some((rs) => 'devMode' in rs)]).toEqual([false, false, false]);
  expect(canEnterRegion(shut, again.devMode)).toBe(false);
});

test('전국 PC: 성호를 이기기 전에는 잠겨 있고, 이긴 뒤에는 다른 지방에서 꺼낸다', () => {
  const whole = fourRegions();
  Object.assign(whole.regions.sinnoh, { championCleared: true });
  expect(depositToCrossRegionBank(whole, 'hoenn', 'party', 1).ok).toBe(false);
  expect(depositToCrossRegionBank(whole, 'sinnoh', 'party', 1).ok).toBe(true);
  expect(withdrawFromCrossRegionBank(whole, 'hoenn', 0).ok).toBe(false); // the champion of another region is none here
  expect(whole.crossRegionBank).toHaveLength(1);
  story.completeHallOfFame(db, whole.regions.hoenn);
  expect(withdrawFromCrossRegionBank(whole, 'hoenn', 0)).toMatchObject({ ok: true, mon: { key: '16', originRegion: 'sinnoh' } });
  expect([whole.crossRegionBank.length, whole.regions.hoenn.party.length, whole.regions.sinnoh.party.length]).toEqual([0, 3, 1]);
});

/* ------------------------------------------------------------------ forms stay in the battle */

/** Where a form (`6-mega-x`, `382_primal`) or a mark of one is written down. The list of the forms met is the only place for it. */
function formsIn(value, path = '') {
  if (typeof value === 'string') return /^\d+[-_](mega|primal)/.test(value) ? [path] : [];
  if (!value || typeof value !== 'object') return [];
  return Object.entries(value).flatMap(([key, v]) => {
    const at = path ? `${path}.${key}` : key;
    return at.endsWith('hoenn.megaSeen') ? [] : [...(/^(megaKey|preMega|megaPlan|megaQueued|primal)$|^\d+[-_](mega|primal)/.test(key) ? [at] : []), ...formsIn(v, at)];
  });
}

test('메가진화·원시회귀: 이긴 배틀도 잡은 배틀도 끝나면 파티·PC·저장 어디에도 그 모습이 없다', () => {
  const realRandom = Math.random;
  try {
    for (const [key, heldItem, form] of [['6', 'charizardite-x', '6-mega-x'], ['254', 'sceptilite', '254-mega'], ['382', 'blue-orb', '382-primal'], ['383', 'red-orb', '383-primal']]) {
      const mine = mon(key, 80, { heldItem, moves: [{ slug: 'swift', pp: 20, maxPp: 20 }] });
      const rs = save({ party: [mine, mon('321', 50)], bag: { 'mega-bracelet': 1 }, hoenn: {} });
      const b = createBattle(db, { kind: 'wild', stageId: 'hn_rt104', wildMon: mon('261', 5), catchable: true, regionState: rs });
      rs.activeBattle = b;
      b.enemySide.team[0].hp = 1;
      if (form.includes('primal')) expect(b.playerSide.team[0].megaKey, form).toBe(form);
      Math.random = () => 0.5;
      for (let i = 0; i < 5 && !b.outcome; i += 1) stepBattle(db, b, { type: 'move', moveIdx: 0, mega: i === 0 }, rs);
      Math.random = realRandom;
      expect([b.outcome, b.megaMet], form).toEqual(['win', [form]]);
      story.settleBattleWin(db, rs, b, { world });
      rs.activeBattle = null;
      const whole = normalizeSave({ ...createEmptySave(), currentRegion: 'hoenn', regions: { hoenn: plain(rs) } });
      expect(formsIn(plain(whole)), form).toEqual([]);
      expect([whole.regions.hoenn.party[0].key, whole.regions.hoenn.party[0].heldItem, whole.regions.hoenn.hoenn.megaSeen], form).toEqual([key, heldItem, [form]]);
      expect(whole.regions.hoenn.party[0].ability, form).toBe(mine.ability);
    }
    // The one of the shrine stands there in its old form; with a full party it goes to the PC in its own.
    for (const [variant, key] of [['ruby', '383'], ['sapphire', '382']]) {
      const at = 'hn08_primal_legend';
      const rs = save({ variant, stageId: at, completedStages: before(at), stageProgress: { ...FRESH }, ...ALL, bag: { 'mega-bracelet': 1, 'master-ball': 1 }, party: Array.from({ length: 6 }, () => mon('321', 70)) });
      const stage = story.getStage(db, at, rs);
      const b = createBattle(db, { kind: 'wildBoss', stageId: at, wildMon: story.makeWildBoss(db, stage, rs), catchable: true, regionState: rs });
      rs.activeBattle = b;
      expect(b.enemySide.team[0].megaKey, variant).toBe(`${key}-primal`);
      Math.random = () => 0;
      stepBattle(db, b, { type: 'ball', itemSlug: 'master-ball' }, rs);
      Math.random = realRandom;
      expect(b.outcome, variant).toBe('caught');
      story.settleBattleWin(db, rs, b, { world });
      rs.activeBattle = null;
      const whole = normalizeSave({ ...createEmptySave(), currentRegion: 'hoenn', regions: { hoenn: plain(rs) } });
      expect(formsIn(plain(whole)), variant).toEqual([]);
      expect(whole.regions.hoenn.boxes.flat().filter(Boolean).map((m) => m.key), variant).toEqual([key]);
    }
  } finally { Math.random = realRandom; }
});

/* ------------------------------------------------------------------ the Pokédex from every beginning */

/**
 * Every species one save can come to own without another region, read from the files themselves: what lives and is given there, what the
 * Day Care, the fossils, the shops and the Battle Resort add. The same count as `.claude/tools/pk/hoenn/hoenn_dex_check.mjs`.
 */
function ownable(starter, fossil, variant) {
  const rs = { variant, hoenn: { fossil }, starterSlug: species[starter].slug, starterKey: starter };
  const stages = db.story.stages.map((s) => story.getStage(db, s.id, rs));
  const have = new Set([starter]);
  const bag = new Map();
  const add = (slug, n = 1) => bag.set(slug, (bag.get(slug) || 0) + n);
  for (const e of Object.values(world.routeItems)) for (const x of [...(e.field || []), ...(e.hidden || [])]) if (!x.story) add(x.item, x.qty || 1);
  for (const s of stages) for (const x of s.rewardItems || []) add(x.slug, x.qty || 1);
  for (const p of world.people) if (fitsWhen(p.when, rs)) for (const x of p.kind === 'gift' ? p.items || [] : (p.stock || []).map((slug) => ({ slug, qty: Infinity }))) add(x.slug, x.qty || 1);
  for (const f of db.facilities.departmentStore.floors) for (const slug of [...(f.items || []), ...(f.later?.items || [])]) add(slug, Infinity);
  if (hasFeature(db, 'frontier')) for (const [slug] of db.frontier.extraShop) add(slug, Infinity);
  for (const s of stages) for (const e of s.encounters?.pool || []) have.add(e.key);
  const jirachi = stages.find((s) => s.id === 'hn_pg_jirachi').wildBoss.key;
  for (const s of stages) if (s.wildBoss && s.wildBoss.catchable !== false && s.wildBoss.key !== jirachi) have.add(s.wildBoss.key);
  for (const g of world.gifts) if (fitsWhen(g.when, rs)) have.add(g.key);
  for (const [slug, key] of Object.entries(story.FOSSIL_SPECIES)) if (bag.get(slug) > 0) have.add(key);
  const parentOf = new Map(Object.entries(species).flatMap(([key, sp]) => (sp.evolutions || []).map((ev) => [ev.toKey, key])));
  const breeds = (key) => { const g = species[key].eggGroups || []; return g.length > 0 && !g.some((x) => /no-eggs|undiscovered/.test(x)); };
  const dex = shared.pokedex.dexes.hoenn.map(String);
  const take = (slug) => { if (!(bag.get(slug) > 0)) return false; bag.set(slug, bag.get(slug) - 1); return true; };
  for (let was = -1; was !== have.size;) {
    was = have.size;
    for (const p of world.people) if (p.kind === 'trade' && have.has(p.want)) have.add(p.give.key);
    if (hasFeature(db, 'daycare')) for (const key of [...have]) for (let k = key; breeds(key) && parentOf.has(k); have.add(k)) k = parentOf.get(k);
    for (const key of [...have]) for (const ev of species[key].evolutions || []) {
      if (have.has(ev.toKey) || !dex.includes(ev.toKey) || ev.stageId || ev.minBeauty || !['level-up', 'shed', 'use-item'].includes(ev.trigger)) continue;
      if (ev.trigger === 'use-item' && ((ev.heldItem && !(bag.get(ev.heldItem) > 0)) || !take(ev.item) || (ev.heldItem && !take(ev.heldItem)))) continue;
      have.add(ev.toKey);
    }
  }
  if (regionRule(db, { pokedexCaught: [...have] }, 'hoennDexReady')) have.add(jirachi);
  return { dex, missing: dex.filter((key) => !have.has(key)).map((key) => species[key].nameKo) };
}

test('호연도감: 스타팅 셋 × 화석 둘 × 갈래 둘, 열두 갈래 모두 다른 지방 없이 211종을 채운다', () => {
  let paths = 0;
  for (const starter of db.region.starterIds) for (const fossil of ['345', '347']) for (const variant of SIDES) {
    const { dex, missing } = ownable(starter, fossil, variant);
    expect([dex.length, missing], `${species[starter].nameKo}·${fossil}·${variant}`).toEqual([211, []]);
    paths += 1;
  }
  expect(paths).toBe(12);
});

/* ------------------------------------------------------------------ speed mode */

test('스피드 모드: 이름·파트너·뉴스의 옷 색·화석은 플레이어가 고르고, 모아 둔 포인트를 쓰지 않는다', async () => {
  const w = purse(50);
  const go = (rs) => runSpeedMode(db, rs, w, { world });
  const fresh = Object.assign(createEmptyRegionState('hoenn'), { started: true });
  const asked = [];
  for (let i = 0; i < 12; i += 1) {
    const { reason } = await go(fresh);
    asked.push(reason);
    if (reason !== 'need_answer') break;
    story.answerStoryAsk(db, fresh, '');
  }
  expect([asked[0], asked.at(-1), w.left]).toEqual(['need_answer', 'need_starter', 50]);
  // Every answer that decides something for good.
  const nobody = { variant: null, hoenn: NEW_CORNER };
  const decides = (l) => l.choices?.some((c) => c.set);
  const deciding = db.story.stages.map((s) => story.getStage(db, s.id, nobody)).filter((s) => [...(s.dialogues || []), ...(s.afterDialogues || []), ...Object.values(s.scenes || {}).flat()].some(decides));
  expect(deciding.map((s) => s.id)).toEqual(['hn01_pokedex', 'hn04_go_goggles']);
  for (const s of deciding) {
    const rs = save({ variant: s.id === 'hn01_pokedex' ? null : 'ruby', stageId: s.id, completedStages: before(s.id), stageProgress: { ...FRESH, dialogueIdx: s.dialogues.findIndex(decides) } });
    expect(storyHoldReason(db, rs), s.id).toBe('need_choice');
    const was = plain([rs.variant, rs.hoenn]);
    const held = await go(rs);
    expect([held.reason, held.pointsSpent, plain([rs.variant, rs.hoenn])], s.id).toEqual(['need_choice', 0, was]);
  }
  // Answered by the player it goes on, and nobody asks again.
  for (const [i, variant] of SIDES.entries()) {
    const lines = story.getStage(db, 'hn01_pokedex', nobody).dialogues;
    const rs = save({ variant: null, stageId: 'hn01_pokedex', completedStages: before('hn01_pokedex'), stageProgress: { ...FRESH, dialogueIdx: lines.findIndex(decides) } });
    expect(story.settleChoice(db, rs, lines.find(decides).choices[i])).toBe(true);
    story.advanceStage(db, rs, null, { world });
    expect([rs.variant, storyHoldReason(db, rs)]).toEqual([variant, '']);
  }
  expect(w.left).toBe(50);
});

test('스피드 모드: 전설과 환상, 성호, 피아나와의 마지막 승부, 체육관 퍼즐 앞에서 포인트를 쓰지 않고 멈춘다', async () => {
  const at = (id, variant, more = {}) => save({
    variant, stageId: id, completedStages: chain.includes(id) ? before(id) : [...chain], championCleared: !before(CHAMPION).concat(CHAMPION).includes(id), ...ALL, stageProgress: { ...FRESH }, party: [mon('260', 100)], ...more,
  });
  const stop = async (rs) => { const w = purse(5); const { reason, pointsSpent } = await runSpeedMode(db, rs, w, { world }); return [reason, pointsSpent, w.left, rs.activeBattle]; };
  for (const variant of SIDES) {
    const legends = db.story.stages.map((s) => story.getStage(db, s.id, { variant })).filter((s) => s.wildBoss && (species[s.wildBoss.key].isLegendary || species[s.wildBoss.key].isMythical));
    expect([...new Set(legends.map((s) => s.wildBoss.key))].sort(), variant).toEqual(['377', '378', '379', '380', '381', '382', '383', '384', '385', '386'].filter((k) => k !== (variant === 'ruby' ? '381' : '380')));
    for (const s of legends) {
      const rs = at(s.id, variant);
      expect(speedHoldReason(db, rs, createBattle(db, { kind: 'wildBoss', stageId: s.id, wildMon: story.makeWildBoss(db, s, rs), catchable: true, regionState: rs })), `${variant} ${s.id}`).toBe('여기 포켓몬은 직접 만나 보세요');
      rs.activeBattle = null;
      expect(await stop(rs), `${variant} ${s.id}`).toEqual(['legendary', 0, 5, null]);
    }
    for (const id of [CHAMPION, 'hn_de_zinnia_final']) {
      const rs = at(id, variant);
      const { boss } = story.getStage(db, id, rs);
      expect(speedHoldReason(db, rs, createBattle(db, { kind: 'boss', stageId: id, enemyTrainer: boss, regionState: rs })), `${variant} ${id}`).toBe('이 승부는 직접 싸워 주세요');
      rs.activeBattle = null;
      expect(await stop(rs), `${variant} ${id}`).toEqual(['by_hand', 0, 5, null]);
    }
  }
  const gyms = Object.keys(db.gym_puzzles.gyms);
  expect(gyms).toHaveLength(8);
  for (const id of gyms) {
    const rs = at(id, 'ruby', { badges: ALL.badges.slice(0, gyms.indexOf(id)) });
    const held = await runSpeedMode(db, rs, purse(5), { world });
    expect([held.reason, held.holdKo, held.pointsSpent], id).toEqual(['by_hand', GYM_PUZZLE_KO, 0]);
  }
  // Anybody else is fought: the mode does stand still only where it has to.
  const rs = at('hn_rt104', 'ruby', { championCleared: false });
  expect(speedHoldReason(db, rs, createBattle(db, { kind: 'wild', stageId: 'hn_rt104', wildMon: mon('261', 5), catchable: true, regionState: rs }))).toBe('');
});

/* ------------------------------------------------------------------ on the screen */

/** Every region with a story of its own, also one that is not open to players yet. */
const openRegions = (page) => page.route(/\/data\/regions\.json$/, (route) => route.fulfill({ contentType: 'application/json', body: JSON.stringify(REGIONS.map((r) => (IDS.includes(r.id) ? { ...r, playable: true } : r))) }));
async function openAll(page, key) {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !m.location().url.endsWith('favicon.ico')) errors.push(`${m.text()} ${m.location().url}`); });
  await openRegions(page);
  await openGame(page, { key: `dc-game:pokemon:${key}` });
  return errors;
}
const put = (page, whole) => patchState(page, (now, next) => { Object.assign(now, next); }, whole);
const shot = async (page, name) => { if (process.env.PK_SHOTS_DIR) await page.screenshot({ path: `${process.env.PK_SHOTS_DIR}/hoenn-qa-${name}.png` }); };

test('화면: 신오 ↔ 성도 ↔ 관동 ↔ 호연을 열 번 오가도 돈·가방·PC·배지·연승·갈래가 그대로다', async ({ page }) => {
  test.setTimeout(150000);
  const errors = await openAll(page, 'hoenn-qa-trip');
  await put(page, fourRegions('sapphire'));
  const parts = async () => partsOf(await readState(page));
  const first = await parts();
  expect(IDS.map((id) => [first[id].money, first[id].own[0]])).toEqual(IDS.map((id) => [1001 * nth(id), id === 'hoenn' ? 'sapphire' : null]));
  const hub = page.locator('[data-pk-modal="region-hub"]');
  for (let i = 0; i < 10; i += 1) {
    for (const id of IDS) {
      await page.evaluate(() => window.__pkDebug.openMenu('regions'));
      await hub.locator('.pk-region-card', { hasText: DB[id].region.nameKo }).getByRole('button', { name: '모험 계속하기' }).click();
      await expect.poll(async () => (await readState(page)).currentRegion).toBe(id);
      await expect(hub).toHaveCount(0);
      if (i === 4) expect(await page.evaluate(() => window.__pkDebug.getDb().region.id)).toBe(id);
    }
    expect(await parts(), `${i + 1}번째`).toEqual(first);
  }
  await page.evaluate(() => window.__pkDebug.saveNow());
  await openGame(page, { key: 'dc-game:pokemon:hoenn-qa-trip' });
  expect(await parts()).toEqual(first);
  expect((await readState(page)).currentRegion).toBe(IDS.at(-1));
  expect(errors).toEqual([]);
});

test('화면: 옛·빈·깨진 호연 저장으로 게임을 열어도 오류 없이 뜬다', async ({ page }) => {
  test.setTimeout(90000);
  const errors = await openAll(page, 'hoenn-qa-odd');
  const { whole, list } = oddSaves();
  for (const [name, raw] of Object.entries(list)) {
    const key = `dc-game:pokemon:hoenn-qa-odd-${name}`;
    // As the server would hand it over, not one word of it put right before.
    await page.evaluate(([at, value]) => localStorage.setItem(`server:${at}`, JSON.stringify({ rev: 1, savedAt: 1, data: JSON.stringify({ format: 1, save: value }) })), [key, { ...plain(whole), regions: { ...plain(whole.regions), hoenn: raw } }]);
    await openGame(page, { key });
    await expect.poll(() => page.evaluate(() => Boolean(window.__pkDebug)), name).toBe(true);
    const now = await readState(page);
    expect(othersOf('hoenn').map((id) => now.regions[id].money), name).toEqual(othersOf('hoenn').map((id) => 1001 * nth(id)));
    await expect(page.locator('.pk-root'), name).toBeVisible();
    expect(await brokenImages(page), name).toEqual([]);
    expect(errors, name).toEqual([]);
  }
});

test('화면: 전국 PC는 성호를 이기기 전에 잠기고, 이긴 뒤에 열린다', async ({ page }) => {
  const errors = await openAll(page, 'hoenn-qa-bank');
  for (const champion of [false, true]) {
    const whole = fourRegions();
    whole.regions.hoenn.championCleared = champion;
    await put(page, whole);
    await page.evaluate(() => window.__pkDebug.openMenu('pc'));
    await page.locator('[data-pk-pc-mode="bank"]').click();
    const pc = page.locator('.pk-modal').last();
    if (champion) await expect(pc).toContainText('전국 PC가 비어 있어요');
    else {
      await expect(pc).toContainText('전국 PC는 아직 잠겨 있어요');
      await expect(pc).toContainText(world.config.bankLockKo);
    }
    await page.keyboard.press('Escape');
  }
  expect(errors).toEqual([]);
});

for (const [variant, starter, stone] of [['ruby', '254', 'sceptilite'], ['sapphire', '257', 'blazikenite']]) {
  test(`화면: 알을 든 채 성호를 이기고(${variant}) 전당에 올라도 깨진 그림이 없고, 전당과 저장에 메가 모습이 없다`, async ({ page }) => {
    test.setTimeout(90000);
    await page.setViewportSize({ width: 390, height: 844 });
    const errors = await openAll(page, `hoenn-qa-hall-${variant}`);
    const first = variant === 'ruby' ? '252' : '255';
    const rs = save({
      variant, starterKey: first, starterSlug: species[first].slug, stageId: CHAMPION, completedStages: before(CHAMPION), ...ALL, stageProgress: { dialogueIdx: 0 }, bag: { 'mega-bracelet': 1, [stone]: 1 },
      party: [mon(starter, 100, { heldItem: stone }), mon('321', 90), mon('306', 90)],
    });
    rs.party.push(makeGiftEgg(db, '360', '용암마을'));
    expect(rs.party.at(-1).isEgg).toBe(true);
    await patchState(page, (whole, mine) => { whole.currentRegion = 'hoenn'; whole.regions.hoenn = mine; }, plain(rs));
    // On to the battle, then down to one blow from the end.
    await playUntil(page, (now) => now.activeBattle?.enemyTrainer?.role === 'champion');
    const foe = (await readState(page)).regions.hoenn.activeBattle.enemySide.team;
    expect(foe.map((m) => m.key)).toEqual(story.getStage(db, CHAMPION).boss.party.map((m) => m.key));
    await patchState(page, (whole) => {
      const b = whole.regions.hoenn.activeBattle;
      b.enemyHealItems = [];
      b.enemySide.team.forEach((m, i) => { m.hp = i === b.enemySide.activeIdx ? 1 : 0; });
      Object.assign(b.enemySide.team[b.enemySide.activeIdx], { ability: null, heldItem: null });
      b.playerSide.team[0].moves[0] = { slug: 'surf', pp: 15, maxPp: 15 };
    });
    // The last blow is struck in the Mega form.
    await page.locator('.pk-cmd-fight').click();
    await page.locator('.pk-mega-btn').click();
    const hall = page.locator('[data-pk-modal="hall-of-fame"]');
    await expect(async () => {
      if (await hall.isVisible()) return;
      const next = page.locator('[data-pk-result-ok], .pk-modal-backdrop button:text-matches("^(확인|배우지 않는다|그만둔다|그만두다|아니오)$"), .pk-move-btn:enabled, .pk-cmd-fight:enabled, .pk-controls-slot [data-pk-action="next"]:enabled, .pk-ctrl-choices .pk-btn-choice');
      await (await next.count() ? next.first() : page.locator('.pk-dialogue')).click({ timeout: 800 }).catch(() => {});
      await expect(hall).toBeVisible({ timeout: 80 });
    }).toPass({ timeout: 45000, intervals: [40] });
    expect(await brokenImages(page)).toEqual([]);
    await expect(hall).toContainText('호연지방');
    await expectNoOverflow(page);
    await shot(page, `hall-${variant}`);
    const now = (await readState(page)).regions.hoenn;
    expect([now.championCleared, now.variant, now.party.some((m) => m.isEgg)]).toEqual([true, variant, true]);
    expect(now.hallOfFame.at(-1).party.map((m) => m.key)).toEqual([starter, '321', '306']);
    expect(now.hoenn.megaSeen).toContain(`${starter}-mega`);
    expect(formsIn({ party: now.party, boxes: now.boxes, hallOfFame: now.hallOfFame, bag: now.bag })).toEqual([]);
    expect(errors).toEqual([]);
  });
}

/** Floors of a Gym that between them show every mixture of four buttons its arrows can stand in. */
function rowsOf(region, id) {
  const def = DB[region].gym_puzzles.gyms[id];
  const beaten = new Set(def.trainers.map((t) => t.id));
  const keyOf = (b) => JSON.stringify({ ...b, n: 0, dir: '', seen: 0 });
  const queue = [newBoard(def)];
  const seen = new Set([keyOf(queue[0])]);
  const rows = new Map();
  for (const b of queue) {
    const near = reachableTargets(def, b, { beaten }).sort((p, q) => p.way.length - q.way.length).slice(0, 4).map((t) => `${t.kind}${t.arrow || ''}`).sort().join(' ');
    if (!rows.has(near)) rows.set(near, b);
    for (const dir of 'udlr') for (const use of [false, true]) {
      const c = structuredClone(b);
      if (use) c.dir = dir;
      const res = use ? actGym(def, c, { beaten }) : moveGym(def, c, dir, { beaten });
      if (res.leave || res.boss || seen.has(keyOf(c))) continue;
      seen.add(keyOf(c));
      queue.push(c);
    }
  }
  return { boards: [...rows.values()], beaten: [...beaten] };
}
for (const [region, id, only] of [['hoenn', 'hn_gym_mossdeep', ''], ['kanto', 'kt13_viridian_gym', '[data-pk-gym-kind="spin"]']]) {
  test(`화면: 320px 폰에서 ${story.getStage(DB[region], id).locationKo} 체육관의 화살표 단추는 글자가 6% 넓어도 두 줄을 넘지 않는다`, async ({ page }) => {
    test.setTimeout(120000);
    await page.setViewportSize({ width: 320, height: 640 });
    const errors = await openAll(page, `hoenn-qa-${id}`);
    const { boards, beaten } = rowsOf(region, id);
    expect(boards.length).toBeGreaterThan(5);
    const order = chainOf(DB[region]);
    const d = DB[region];
    const goals = page.locator(`.pk-gym-goals button${only}`);
    for (const [i, board] of boards.entries()) {
      const rs = normalizeRegionState(plain({
        ...createEmptyRegionState(region), started: true, ...(region === 'hoenn' && { variant: 'ruby' }), playerName: '재효재효', starterKey: d.region.starterIds[0], starterSlug: species[d.region.starterIds[0]].slug, stageId: id,
        completedStages: order.slice(0, order.indexOf(id)), badges: d.rules.badges.map((b) => b.id).slice(0, region === 'hoenn' ? 6 : 7), hms: d.rules.hms.map((h) => h.id), stageProgress: { dialogueIdx: 999, trainerIdx: 0 },
        party: [createMon(d, '149', 90, { shiny: false })], trainerWins: Object.fromEntries(beaten.map((t) => [t, 0])), gymPuzzle: { boards: { [id]: board }, solved: [], skipped: [] },
      }), region);
      await patchState(page, (whole, [at, mine]) => { whole.currentRegion = at; whole.regions[at] = mine; }, [region, plain(rs)]);
      await expect(page.locator('.pk-gym-canvas')).toHaveAttribute('data-pk-at', `${board.x},${board.z}`);
      for (const wide of [1, 1.06]) {
        const bad = await goals.evaluateAll((all, by) => all.flatMap((b) => {
          b.style.fontSize = '';
          if (by !== 1) b.style.fontSize = `${parseFloat(getComputedStyle(b).fontSize) * by}px`;
          const range = document.createRange();
          range.selectNodeContents(b);
          const tops = [];
          for (const r of range.getClientRects()) if (r.width && !tops.some((t) => Math.abs(t - r.top) < 4)) tops.push(r.top);
          const out = b.scrollWidth > b.clientWidth + 1 || b.scrollHeight > b.clientHeight + 1;
          b.style.fontSize = '';
          return tops.length > 2 || out ? [`${b.textContent} (${tops.length}줄${out ? ', 넘침' : ''})`] : [];
        }), wide);
        expect(bad, `${board.x},${board.z} ×${wide}`).toEqual([]);
      }
      // Short to the eye, whole to the ear.
      for (const b of await goals.all()) if (await b.getAttribute('data-pk-gym-kind') === 'spin') expect(await b.getAttribute('aria-label')).toMatch(/^(위|왼|아래|오른)쪽 화살표 밟기/);
      if (i === 0) { await expectNoOverflow(page); await shot(page, `arrows-320-${region}`); }
    }
    expect(errors).toEqual([]);
  });
}
