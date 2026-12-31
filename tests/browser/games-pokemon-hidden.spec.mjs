/** Hidden abilities: whose they are, what each one does, and the Ability Capsule / Ability Patch that give them. */
import { test, expect } from '@playwright/test';
import { existsSync, readFileSync } from 'node:fs';
import { computeDamage, createBattle, stepBattle } from '../../public/v2/games/pokemon/engine/battle.mjs';
import { DAYCARE_EGG_INTERVAL, tickDaycareProgress } from '../../public/v2/games/pokemon/engine/daycare.mjs';
import { deptStock, itemSources } from '../../public/v2/games/pokemon/engine/item_sources.mjs';
import { BP_SHOP } from '../../public/v2/games/pokemon/engine/frontier.mjs';
import { createMon, evolveMon, isHiddenAbility } from '../../public/v2/games/pokemon/engine/pokemon.mjs';
import { settleBattleWin, useFieldItem } from '../../public/v2/games/pokemon/engine/story.mjs';
import { createEmptyRegionState, normalizeRegionState } from '../../public/v2/games/pokemon/engine/state.mjs';
import { LEAGUE_ROOMS } from '../../public/v2/games/pokemon/engine/trainers.mjs';

const ROOT = new URL('../../public/v2/games/pokemon/', import.meta.url);
const json = (name) => JSON.parse(readFileSync(new URL(`data/${name}.json`, ROOT)));
const db = {
  pokedex: json('pokedex'), moves: json('moves'), abilities: json('abilities'), items: json('items'), rules: json('rules'),
  story: json('sinnoh_story'), world: json('sinnoh_world'), rematches: json('sinnoh_rematches'),
};
const species = db.pokedex.species;

/** A plain Normal type (Porygon) with 100 in everything. */
const mon = (ability, moves = ['splash'], over = {}) => ({
  uid: `${ability}-${Math.random()}`, key: '137', nickname: '폴리곤', level: 50, ability, hp: 400, maxHp: 400, gender: 'genderless',
  stats: { hp: 400, atk: 100, def: 100, spa: 100, spd: 100, spe: 100 }, heldItem: null,
  moves: [moves].flat().map((slug) => ({ slug, pp: 10, maxPp: 10 })), ...over,
});

/** `play(roll)`: one turn of the first move with every chance fixed at `roll`. */
function duel(mine, foe, extra = {}) {
  const party = [mine].flat();
  const rs = { party, bag: {} };
  const battle = createBattle(db, { regionState: rs, wildMon: foe, ...extra });
  const said = [];
  const act = (action, roll = 0.5) => {
    const real = Math.random;
    Math.random = () => roll;
    try {
      const { events } = stepBattle(db, battle, action, rs);
      said.push(...events.map((e) => e.text).filter(Boolean));
    } finally { Math.random = real; }
  };
  return {
    battle, rs, said, act,
    play: (roll, moveIdx = 0) => act({ type: 'move', moveIdx }, roll),
    get A() { return battle.playerSide.team[battle.playerSide.activeIdx]; },
    get B() { return battle.enemySide.team[battle.enemySide.activeIdx]; },
    a: battle.playerSide, b: battle.enemySide,
  };
}
/** Damage of the move with these two abilities against none, to one decimal. */
function times(slug, { mine = 'run-away', foe = 'run-away', prepare = () => {} }) {
  const hit = (a, b) => {
    const d = duel(mon(a, slug), mon(b));
    prepare(d);
    return computeDamage(db, d.battle, 'player', db.moves[slug], { fixedRandom: 1 }).damage;
  };
  return Math.round((hit(mine, foe) / hit('run-away', 'run-away')) * 10) / 10;
}

test('종마다 9세대의 숨겨진 특성이 있고, 야생·선물·트레이너의 포켓몬은 갖고 나오지 않는다', () => {
  const hidden = Object.keys(species).filter((k) => species[k].hiddenAbility);
  expect(hidden).toHaveLength(448); // 411 + 성도 Wave 1의 25종(뮤·세레비·비브라바·플라이곤은 숨겨진 특성이 없다) + 호연 Wave 1의 12종(전설 7종은 없다)(L-121)
  for (const k of hidden) {
    const { hiddenAbility, abilities, nameKo } = species[k];
    expect(abilities, nameKo).not.toContain(hiddenAbility);
    const { nameKo: ko, descKo } = db.abilities[hiddenAbility];
    expect(Boolean(ko && descKo), nameKo).toBe(true);
  }
  // Spot checks against the games.
  const known = { 25: 'lightning-rod', 133: 'anticipation', 149: 'multiscale', 392: 'iron-fist', 448: 'justified', 132: 'imposter', '413-sandy': 'overcoat', 483: 'telepathy' };
  for (const [k, slug] of Object.entries(known)) expect(species[k].hiddenAbility, k).toBe(slug);
  for (const k of ['94', '143', '292', '479', '491', '493']) expect(Boolean(species[k]?.hiddenAbility), k).toBe(k === '143');
  for (const k of ['132', '149', '448']) for (let i = 0; i < 40; i++) expect(isHiddenAbility(db, createMon(db, k, 50))).toBe(false);
});

test('데미지가 달라지는 특성: 우격다짐·모래의힘·애널라이즈·열폭주·멀티스케일·틈새포착·메탈', () => {
  const sand = (d) => { d.battle.weather = 'sand'; };
  expect(times('body-slam', { mine: 'sheer-force' })).toBe(1.3);
  expect(times('tackle', { mine: 'sheer-force' })).toBe(1);
  expect(times('tri-attack', { mine: 'sheer-force' })).toBe(1.3);
  expect(times('rock-slide', { mine: 'sand-force', prepare: sand })).toBe(1.3);
  expect(times('rock-slide', { mine: 'sand-force' })).toBe(1);
  expect(times('surf', { mine: 'sand-force', prepare: sand })).toBe(1);
  expect(times('surf', { mine: 'analytic', prepare: (d) => { d.battle.turnState = { moved: { enemy: true } }; } })).toBe(1.3);
  expect(times('surf', { mine: 'analytic' })).toBe(1);
  expect(times('surf', { mine: 'flare-boost', prepare: (d) => { d.A.status = 'brn'; } })).toBe(1.5);
  expect(times('tackle', { mine: 'flare-boost', prepare: (d) => { d.A.status = 'brn'; } })).toBe(1);
  expect(times('surf', { foe: 'multiscale' })).toBe(0.5);
  expect(times('surf', { foe: 'multiscale', prepare: (d) => { d.B.hp -= 1; } })).toBe(1);
  expect(times('surf', { mine: 'mold-breaker', foe: 'multiscale' })).toBe(1);
  const wall = (d) => { d.b.screens.lightScreen = 5; };
  expect(times('surf', { mine: 'infiltrator', prepare: wall })).toBeCloseTo(2, 0);
  // Porygon weighs 36.5 kg: Grass Knot has 60, 40 or 80 power.
  expect(times('grass-knot', { foe: 'light-metal' })).toBeCloseTo(0.7, 1);
  expect(times('grass-knot', { foe: 'heavy-metal' })).toBeCloseTo(1.3, 1);
});

test('우격다짐은 추가 효과·생명의구슬 반동이 없고, 틈새포착은 대타와 신비의부적을 지나친다', () => {
  const slam = duel(mon('sheer-force', 'body-slam', { heldItem: 'life-orb' }), mon('run-away'));
  slam.play(0);
  expect([slam.B.status ?? null, slam.A.hp]).toEqual([null, 400]);
  const plain = duel(mon('run-away', 'body-slam', { heldItem: 'life-orb' }), mon('run-away'));
  plain.play(0.01);
  expect([plain.B.status, plain.A.hp]).toEqual(['par', 360]);
  const past = duel(mon('infiltrator', ['tackle', 'thunder-wave']), mon('run-away'));
  past.b.volatile.substituteHp = 100;
  past.b.screens.safeguard = 5;
  past.play();
  expect(past.B.hp).toBeLessThan(400);
  expect(past.b.volatile.substituteHp).toBe(100);
  past.play(0, 1);
  expect(past.B.status).toBe('par');
});

test('맞거나 능력이 떨어지면: 오기·주눅·정의의마음·깨어진갑옷·부풀린가슴·심술꾸러기·초식·독수·나쁜손버릇', () => {
  const after = (mine, foeAbility, foeOver = {}) => {
    const d = duel(mine, mon(foeAbility, 'splash', foeOver));
    d.play();
    return d;
  };
  expect(after(mon('run-away', 'growl'), 'defiant').b.stages.atk).toBe(1);
  expect(after(mon('run-away', 'growl'), 'contrary').b.stages.atk).toBe(1);
  const leer = after(mon('run-away', 'leer'), 'big-pecks');
  expect(leer.b.stages.def).toBe(0);
  expect(leer.said.join()).toContain('부풀린가슴');
  expect(after(mon('mold-breaker', 'leer'), 'big-pecks').b.stages.def).toBe(-1);
  expect(after(mon('run-away', 'bite'), 'justified').b.stages.atk).toBe(1);
  expect(after(mon('run-away', 'bite'), 'rattled').b.stages.spe).toBe(1);
  expect(after(mon('run-away', 'tackle'), 'rattled').b.stages.spe).toBe(0);
  // Intimidate frightens a Rattled one into running faster.
  const scared = duel(mon('intimidate'), mon('rattled'));
  expect([scared.b.stages.atk, scared.b.stages.spe]).toEqual([-1, 1]);
  expect(after(mon('run-away', 'tackle'), 'weak-armor').b.stages).toMatchObject({ def: -1, spe: 2 });
  expect(after(mon('run-away', 'surf'), 'weak-armor').b.stages).toMatchObject({ def: 0, spe: 0 });
  const grass = after(mon('run-away', 'razor-leaf'), 'sap-sipper');
  expect([grass.B.hp, grass.b.stages.atk]).toEqual([400, 1]);
  const seed = after(mon('run-away', 'leech-seed'), 'sap-sipper');
  expect([Boolean(seed.b.volatile.leechSeed), seed.b.stages.atk]).toEqual([false, 1]);
  // Every ability that takes in a type takes in its status moves too; Mold Breaker goes through.
  for (const [ability, slug, gain] of [
    ['volt-absorb', 'thunder-wave', (d) => d.B.hp > 200], ['motor-drive', 'thunder-wave', (d) => d.b.stages.spe === 1],
    ['lightning-rod', 'thunder-wave', (d) => d.b.stages.spa === 1], ['flash-fire', 'will-o-wisp', (d) => d.b.volatile.flashFire === true],
    ['water-absorb', 'soak', (d) => d.B.hp > 200], ['dry-skin', 'soak', (d) => d.B.hp > 200], ['storm-drain', 'soak', (d) => d.b.stages.spa === 1],
  ]) {
    const hit = (mine) => { const d = duel(mon(mine, slug), mon(ability, 'splash', { hp: 200 })); d.play(0.5); return d; };
    const got = (d) => Boolean(d.B.status || d.b.volatile.typeOverride);
    const kept = hit('run-away');
    expect([got(kept), gain(kept)], `${ability} ${slug}`).toEqual([false, true]);
    const through = hit('mold-breaker');
    expect([got(through), gain(through)], `${ability} ${slug} 틀깨기`).toEqual([true, false]);
  }
  // What Leech Seed takes is told where it goes, with the HP the bar moves to.
  const leech = duel(mon('run-away', 'splash', { hp: 200 }), mon('run-away'));
  leech.b.volatile.leechSeed = true;
  const { events } = stepBattle(db, leech.battle, { type: 'move', moveIdx: 0 }, leech.rs);
  expect(events.find((e) => e.type === 'heal')).toMatchObject({ side: 'player', value: 50, hp: 250, maxHp: 400, text: '폴리곤은 씨뿌리기로 체력을 회복했다!' });
  const touch = duel(mon('poison-touch', 'tackle'), mon('run-away'));
  touch.play(0.2);
  expect(touch.B.status).toBe('psn');
  // The foe's sticky fingers: a trainer's Pokémon keeps the item only for the battle.
  const thief = duel(mon('run-away', 'tackle', { heldItem: 'oran-berry' }), mon('pickpocket'));
  thief.play();
  expect([thief.A.heldItem, thief.B.heldItem]).toEqual([null, 'oran-berry']);
  expect(after(mon('run-away', 'surf', { heldItem: 'oran-berry' }), 'pickpocket').B.heldItem).toBe(null);
});

test('변화기술: 짓궂은마음·매직미러·미라클스킨·방진', () => {
  const quick = duel(mon('prankster', 'thunder-wave', { stats: { ...mon('x').stats, spe: 1 } }), mon('run-away', 'tackle'));
  quick.play(0);
  expect(quick.said.findIndex((t) => t.includes('전기자석파'))).toBeLessThan(quick.said.findIndex((t) => t.includes('몸통박치기') || t.includes('저려')));
  // Umbreon is a Dark type.
  const dark = duel(mon('prankster', 'thunder-wave'), mon('run-away', 'splash', { key: '197' }));
  dark.play(0);
  expect(dark.B.status ?? null).toBe(null);
  const slow = duel(mon('run-away', 'thunder-wave'), mon('run-away', 'splash', { key: '197' }));
  slow.play(0);
  expect(slow.B.status).toBe('par');
  const mirror = duel(mon('run-away', 'thunder-wave'), mon('magic-bounce'));
  mirror.play(0);
  expect([mirror.A.status, mirror.B.status ?? null]).toEqual(['par', null]);
  const rocks = duel(mon('run-away', 'stealth-rock'), mon('magic-bounce'));
  rocks.play();
  expect([rocks.a.hazards.stealthRock, rocks.b.hazards.stealthRock]).toEqual([true, false]);
  // Two mirrors do not play ping-pong.
  const both = duel(mon('magic-bounce', 'growl'), mon('magic-bounce'));
  both.play();
  expect([both.a.stages.atk, both.b.stages.atk]).toEqual([-1, 0]);
  for (const [roll, status] of [[0.6, null], [0.4, 'par']]) {
    const skin = duel(mon('run-away', 'thunder-wave'), mon('wonder-skin'));
    skin.play(roll);
    expect(skin.B.status ?? null).toBe(status);
  }
  const coat = duel(mon('run-away', 'spore'), mon('overcoat'), { weather: 'sand' });
  coat.battle.weather = 'sand';
  coat.battle.weatherTurns = 5;
  coat.play();
  expect([coat.B.status ?? null, coat.B.hp, coat.A.hp]).toEqual([null, 400, 375]);
});

test('우리 편에게 쓰는 변화기술(생명의물방울·멀리짖기)은 상대의 특성에 흡수되거나 막히지 않고 나에게 듣는다', () => {
  for (const foe of ['water-absorb', 'dry-skin', 'storm-drain']) {
    const d = duel(mon('pickup', ['life-dew'], { hp: 100 }), mon(foe, ['splash'], { hp: 200 }));
    d.play();
    expect([foe, d.A.hp, d.B.hp, d.b.stages.spa || 0]).toEqual([foe, 200, 200, 0]);
  }
  for (const foe of ['soundproof', 'pickup']) {
    const d = duel(mon('pickup', ['howl']), mon(foe));
    d.play();
    expect([foe, d.a.stages.atk || 0, d.b.stages.atk || 0]).toEqual([foe, 1, 0]);
  }
  // Prankster in front of a Dark type: only a move aimed at the foe fails.
  const prank = duel(mon('prankster', ['life-dew'], { hp: 100 }), mon('pickup', ['splash'], { key: '197' }));
  prank.play();
  expect(prank.A.hp).toBe(200);
  // The other side uses them on itself too.
  const theirs = duel(mon('water-absorb', ['splash'], { hp: 100 }), mon('pickup', ['life-dew'], { hp: 100 }));
  theirs.play();
  expect([theirs.A.hp, theirs.B.hp]).toEqual([100, 200]);
});

test('턴 끝·교체·쓰러뜨렸을 때: 수확·변덕쟁이·재생력·자기과신·긴장감·변환자재', () => {
  const eats = (roll, weather) => {
    const d = duel(mon('harvest', 'splash', { hp: 150, heldItem: 'sitrus-berry' }), mon('run-away'));
    if (weather) Object.assign(d.battle, { weather, weatherTurns: 5 });
    d.play(roll);
    return [d.A.hp, d.A.heldItem];
  };
  expect(eats(0.4)).toEqual([250, null]);
  expect(eats(0.6)).toEqual([250, 'sitrus-berry']);
  expect(eats(0.1, 'sun')).toEqual([250, 'sitrus-berry']);
  const moods = duel(mon('moody'), mon('run-away'));
  moods.play();
  const { atk, def, spa, spd, spe } = moods.a.stages;
  expect([atk, def, spa, spd, spe].sort((x, y) => x - y)).toEqual([-1, 0, 0, 0, 2]);
  const back = duel([mon('regenerator', 'splash', { hp: 100 }), mon('run-away')], mon('run-away'));
  back.act({ type: 'switch', partyIdx: 1 });
  expect(back.battle.playerSide.activeIdx).toBe(1);
  expect(back.battle.playerSide.team[0].hp).toBe(233);
  const proud = duel(mon('moxie', 'tackle'), null, {
    wildMon: null, kind: 'trainer',
    enemyTrainer: { id: 'x', nameKo: '검사', prizeMult: 1, party: [{ key: '129', level: 2 }, { key: '143', level: 60 }] },
  });
  proud.play();
  expect(proud.a.stages.atk).toBe(1);
  // Unnerve keeps the berry in its hands until it leaves.
  const nervous = duel(mon('unnerve'), mon('run-away', 'splash', { hp: 150, heldItem: 'sitrus-berry' }));
  expect(nervous.battle.introEvents.some((e) => e.text?.includes('긴장'))).toBe(true);
  nervous.play();
  expect([nervous.B.hp, nervous.B.heldItem]).toEqual([150, 'sitrus-berry']);
  // Protean: once each time it comes in.
  const changer = duel(mon('protean', ['surf', 'thunderbolt']), mon('run-away'));
  changer.play();
  expect(changer.a.volatile.typeOverride).toEqual(['water']);
  changer.play(0.5, 1);
  expect(changer.a.volatile.typeOverride).toEqual(['water']);
});

const start = (over = {}) => normalizeRegionState({ ...createEmptyRegionState('sinnoh'), started: true, ...over });

test('특성캡슐은 보통 특성 둘 사이를, 특성패치는 숨겨진 특성을 오간다', () => {
  // Bidoof has two usual abilities and a hidden one, Gastly neither, Pikachu one of each.
  const bidoof = createMon(db, '399', 20, { ability: species['399'].abilities[0] });
  const pikachu = createMon(db, '25', 20);
  const gastly = createMon(db, '92', 20);
  const rs = start({ party: [bidoof, pikachu, gastly], bag: { 'ability-capsule': 9, 'ability-patch': 9 } });
  const use = (slug, i) => { const { ok, msg } = useFieldItem(db, rs, slug, i); return [ok, rs.party[i].ability, msg]; };
  const [first, second] = species['399'].abilities;
  expect(use('ability-capsule', 0).slice(0, 2)).toEqual([true, second]);
  expect(use('ability-capsule', 0).slice(0, 2)).toEqual([true, first]);
  expect(use('ability-capsule', 1).slice(0, 2)).toEqual([false, 'static']);
  expect(use('ability-patch', 1)).toEqual([true, 'lightning-rod', '피카츄의 특성이 피뢰침으로 바뀌었다!']);
  expect(use('ability-patch', 0).slice(0, 2)).toEqual([true, species['399'].hiddenAbility]);
  // The Capsule does nothing for a hidden ability, the Patch takes it back.
  expect(use('ability-capsule', 0)[0]).toBe(false);
  expect(use('ability-patch', 0).slice(0, 2)).toEqual([true, first]);
  expect(use('ability-patch', 2)[0]).toBe(false);
  expect([rs.bag['ability-capsule'], rs.bag['ability-patch']]).toEqual([7, 6]);
  for (const slug of ['ability-capsule', 'ability-patch']) expect(existsSync(new URL(`assets/items/${slug}.png`, ROOT))).toBe(true);
});

test('구하는 곳: 캡슐은 장막 백화점, 패치는 챔피언이 된 뒤에만', () => {
  expect(deptStock(db, '4F')).toContain('ability-capsule');
  expect(['1F', '2F', '3F', '4F', '5F', 'B1F'].flatMap((f) => deptStock(db, f))).not.toContain('ability-patch');
  expect(BP_SHOP.map(([slug]) => slug)).toContain('ability-patch');
  expect(itemSources(db, 'ability-capsule').join()).toContain('장막 백화점 4F');
  const lines = [...itemSources(db, 'ability-patch')];
  expect(lines).toHaveLength(3);
  expect(lines.join()).toContain('배틀프런티어');
  expect(lines.join()).toContain('포켓몬리그');
  expect(lines.at(-1)).toBe('포인트 상점에 가끔 나와요 · 챔피언이 된 뒤부터 · 50 P');
  // The first win makes a Champion and gives nothing; the League taken on again gives one each time.
  const rs = start({ party: [createMon(db, '389', 100)], championCleared: true, completedStages: [...LEAGUE_ROOMS], leagueRun: { step: 4 } });
  const settle = (league) => settleBattleWin(db, rs, { kind: 'boss', outcome: 'win', meet: { league }, enemyTrainer: {} }, { world: db.world });
  settle(3);
  expect(rs.bag['ability-patch'] || 0).toBe(0);
  expect(settle(4).unlocked.rewards).toEqual([{ slug: 'ability-patch', qty: 1 }]);
  expect(rs.bag['ability-patch']).toBe(1);
});

test('숨겨진 특성은 진화·폼 체인지·알로 이어진다', () => {
  const grown = (key, ...to) => {
    const m = createMon(db, key, 50, { ability: species[key].hiddenAbility });
    for (const next of to) evolveMon(db, m, next);
    return [m.ability, isHiddenAbility(db, m)];
  };
  expect(grown('447', '448')).toEqual(['justified', true]);
  // Pupitar has none to show for it, Tyranitar has.
  expect(grown('246', '247')).toEqual(['shed-skin', true]);
  expect(grown('246', '247', '248')).toEqual(['unnerve', true]);
  const usual = createMon(db, '246', 50);
  evolveMon(db, usual, '247');
  evolveMon(db, usual, '248');
  expect([usual.ability, isHiddenAbility(db, usual)]).toEqual(['sand-stream', false]);

  const born = (mother, father, roll) => {
    const rs = start({ party: [createMon(db, '389', 50)] });
    rs.daycare = { slots: [mother, father].map((m) => ({ mon: m, depositedLevel: 50, depositedExp: 0, depositedAt: 0 })), egg: null, stepCounter: 0 };
    tickDaycareProgress(db, rs, null, DAYCARE_EGG_INTERVAL, { rng: () => roll });
    expect(rs.daycare.egg).toBeTruthy();
    return rs.daycare.egg.abilitySlot;
  };
  const riolu = (gender, ability) => createMon(db, '448', 50, { gender, ability });
  expect(born(riolu('f', 'justified'), riolu('m', 'steadfast'), 0.1)).toBe('hidden');
  expect(born(riolu('f', 'steadfast'), riolu('m', 'justified'), 0.1)).toBe(0);
  expect(born(riolu('m', 'justified'), createMon(db, '132', 50), 0.1)).toBe('hidden');
});
