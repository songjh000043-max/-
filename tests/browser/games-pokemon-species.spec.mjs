/** Release 406: 원작 신오 야생에 나오는데 게임에 없던 42종과 그 진화 계열 = 61종. 데이터·그림·진화·새 특성과 기술의 효과. */
import { test, expect } from '@playwright/test';
import { existsSync, readFileSync } from 'node:fs';
import { createBattle, computeDamage, stepBattle } from '../../public/v2/games/pokemon/engine/battle.mjs';
import { getDaycareCompatibility, tickDaycareProgress } from '../../public/v2/games/pokemon/engine/daycare.mjs';
import { arceusLock, createMon, getLevelUpEvolutionCandidates, getUsableEvoTargets } from '../../public/v2/games/pokemon/engine/pokemon.mjs';
import { useFieldItem } from '../../public/v2/games/pokemon/engine/story.mjs';
import { itemSources } from '../../public/v2/games/pokemon/engine/item_sources.mjs';

const ROOT = new URL('../../public/v2/games/pokemon/', import.meta.url);
const load = (name) => JSON.parse(readFileSync(new URL(`data/${name}.json`, ROOT)));
const db = Object.fromEntries(['pokedex', 'moves', 'abilities', 'items', 'rules'].map((name) => [name, load(name)]));
Object.assign(db, { story: load('sinnoh_story'), world: load('sinnoh_world') });
const metrics = load('sprite_metrics');
const species = db.pokedex.species;

const NEW = `구구 피죤 피죤투 꼬렛 레트라 깨비참 뚜벅쵸 냄새꼬 라플레시아 디그다 닥트리오 발챙이 슈륙챙이 강챙이 모다피 우츠동 우츠보트 쥬쥬 쥬레곤 셀러 파르셀
  또가스 쏘드라 시드라 별가사리 아쿠스타 루주라 라프라스 미뇽 신뇽 망나뇽 레디바 레디안 페이검 아리아도스 초라기 랜턴 아르코 왕구리 침바루 킹드라 뽀뽀라 비구술 비나방
  볼비트 네오비트 샤프니아 샤크니아 고래왕자 고래왕 선인왕 밤선인 가재군 가재장군 어둠대신 다크펫 대굴레오 씨레오 씨카이저 시라칸 사랑동이`.split(/\s+/);
const byName = Object.fromEntries(Object.values(species).map((sp) => [sp.nameKo, sp]));

test('61종 모두 데이터가 빠짐없고 기존 종과 같은 칸을 쓴다', () => {
  expect(NEW).toHaveLength(61);
  expect(NEW.filter((n) => !byName[n])).toEqual([]);
  expect(Object.keys(species)).toHaveLength(294);
  expect(db.pokedex.sinnohOrder).toHaveLength(210);
  const fields = Object.keys(species[25]);
  for (const name of NEW) {
    const sp = byName[name];
    expect(Object.keys(sp), name).toEqual(fields);
    expect(db.pokedex.trainerSpecies[sp.key], name).toBeUndefined();
    expect(sp.sinnohNo, name).toBeNull();
    for (const stat of ['hp', 'atk', 'def', 'spa', 'spd', 'spe']) expect(sp.baseStats[stat], name).toBeGreaterThan(0);
    for (const type of sp.types) expect(db.rules.typesKo[type], name).toBeTruthy();
    expect(db.rules.expTables[sp.growthRate], name).toBeTruthy();
    for (const f of ['baseExp', 'captureRate', 'heightM', 'weightKg']) expect(sp[f], `${name} ${f}`).toBeGreaterThan(0);
    expect(sp.genusKo, name).toMatch(/포켓몬$/);
    expect(sp.flavorKo.length, name).toBeGreaterThan(15);
    expect(sp.flavorKo, name).not.toMatch(/[\r\n]/);
    expect(sp.eggGroups.length, name).toBeGreaterThan(0);
    expect(sp.abilities.filter((a) => !db.abilities[a]), name).toEqual([]);
    expect(sp.abilities.length, name).toBeGreaterThan(0);
    expect(sp.levelUpMoves.some(([lv]) => lv <= 1), name).toBe(true);
    expect([...sp.levelUpMoves.map(([, m]) => m), ...sp.tmMoves].filter((m) => !db.moves[m]), name).toEqual([]);
    for (const side of ['front', 'back', 'box']) expect(existsSync(new URL(`assets/${sp.sprites[side]}`, ROOT)), `${name} ${side}`).toBe(true);
    for (const side of ['front', 'back']) expect(existsSync(new URL(`assets/pokemon/${side}/${sp.key}_shiny.png`, ROOT)), `${name} 이로치 ${side}`).toBe(true);
    expect(metrics.bottomTrim[sp.sprites.front], name).toBeGreaterThanOrEqual(0);
    expect(metrics.pose[sp.sprites.front], name).toMatchObject({ shadow: expect.stringMatching(/none|small|medium|large/) });
    for (const lv of [1, 30, 100]) {
      const mon = createMon(db, sp.key, lv);
      expect(mon.moves.length, `${name} Lv.${lv}`).toBeGreaterThan(0);
      expect(Object.values(mon.stats).every((v) => v > 0), name).toBe(true);
    }
  }
});

test('진화 전부: 원작 레벨과 돌, 통신교환 종은 다른 통신교환 종처럼 도구를 쓴다', () => {
  const LEVEL = `구구 18 피죤|피죤 36 피죤투|꼬렛 20 레트라|깨비참 20 깨비드릴조|뚜벅쵸 21 냄새꼬|디그다 26 닥트리오|발챙이 25 슈륙챙이|모다피 21 우츠동|쥬쥬 34 쥬레곤|또가스 35 또도가스|쏘드라 32 시드라
    |미뇽 30 신뇽|신뇽 55 망나뇽|레디바 18 레디안|페이검 22 아리아도스|초라기 27 랜턴|뽀뽀라 30 루주라|비구술 22 비나방|샤프니아 30 샤크니아|고래왕자 40 고래왕|선인왕 32 밤선인|가재군 30 가재장군
    |어둠대신 37 다크펫|대굴레오 32 씨레오|씨레오 44 씨카이저`.split('|').map((r) => r.trim().split(' '));
  const ITEM = `냄새꼬 leaf-stone 라플레시아|냄새꼬 sun-stone 아르코|슈륙챙이 water-stone 강챙이|슈륙챙이 kings-rock 왕구리|우츠동 leaf-stone 우츠보트|셀러 water-stone 파르셀|시드라 dragon-scale 킹드라
    |별가사리 water-stone 아쿠스타`.split('|').map((r) => r.trim().split(' '));
  let edges = 0;
  for (const name of [...NEW]) edges += new Set(byName[name].evolutions.map((e) => e.toKey)).size;
  expect(edges).toBe(LEVEL.length + ITEM.length);
  const goes = (key, level) => getLevelUpEvolutionCandidates(db, { key, level, moves: [] }, { hour: 12 }).map((x) => x.toKey);
  for (const [from, lv, to] of LEVEL) {
    expect(goes(byName[from].key, +lv), `${from} Lv.${lv}`).toEqual([byName[to].key]);
    expect(goes(byName[from].key, lv - 1), `${from} Lv.${lv - 1}`).toEqual([]);
  }
  for (const [from, slug, to] of ITEM) {
    const mon = createMon(db, byName[from].key, 40);
    expect(getUsableEvoTargets(db, mon, slug).map((t) => t.toKey), from).toEqual([byName[to].key]);
    const rs = { party: [mon], bag: { [slug]: 1 }, hour: 12, pokedexSeen: [], pokedexCaught: [] };
    expect(useFieldItem(db, rs, slug).ok, `${from} ${slug}`).toBe(true);
    expect([mon.key, rs.bag[slug] || 0], from).toEqual([byName[to].key, 0]);
    expect(itemSources(db, slug).join(), slug).toContain('장막 백화점 4F');
  }
});

test('알: 새 종은 자기 계열의 첫 모습으로 태어나고 네오비트는 두 종을 반반 낳는다', () => {
  const pair = (mother, father = mother) => ({ slots: [{ mon: createMon(db, mother, 30, { gender: 'f' }) }, { mon: createMon(db, father, 30, { gender: 'm' }) }], egg: null, stepCounter: 0 });
  for (const [from, egg] of [['피죤투', '구구'], ['아르코', '뚜벅쵸'], ['왕구리', '발챙이'], ['킹드라', '쏘드라'], ['망나뇽', '미뇽'], ['씨카이저', '대굴레오'], ['깨비드릴조', '깨비참'], ['또도가스', '또가스'], ['시라칸', '시라칸']]) {
    expect(getDaycareCompatibility(db, { daycare: pair(byName[from].key) }).eggSpeciesKey, from).toBe(byName[egg].key);
  }
  expect(getDaycareCompatibility(db, { daycare: pair(byName['뽀뽀라'].key) }).compatible).toBe(false);
  const kinds = [0.1, 0.45].map((roll) => {
    const rs = { party: [], daycare: pair(byName['네오비트'].key, byName['볼비트'].key) };
    rs.daycare.slots[0].mon.otId = 'someone';
    let first = true;
    tickDaycareProgress(db, rs, null, 4, { rng: () => { if (first) { first = false; return 0; } return roll === 0.1 ? 0.1 : 0.9; } });
    return rs.daycare.egg?.speciesKey;
  });
  expect(kinds).toEqual([byName['볼비트'].key, byName['네오비트'].key]);
});

test('시작의방은 새 종을 세지 않아 이미 열린 저장이 그대로 열려 있다', () => {
  const later = new Set(db.pokedex.arceusExempt);
  expect(new Set(NEW.map((n) => byName[n].key))).toEqual(later);
  const before = Object.keys(species).filter((k) => !later.has(k) && k !== '493');
  expect(arceusLock(db, { pokedexCaught: before })).toBe('');
  expect(arceusLock(db, { pokedexCaught: [...later] })).toContain('(0/225종)');
  expect(arceusLock(db, { pokedexCaught: before.filter((k) => k !== '25') })).toContain('(224/225종)');
});

/* ---- 배틀: 새 특성·기술·도구의 효과 ---- */

const fighter = (over = {}) => ({
  uid: over.uid || 'a', key: '399', nickname: over.nickname || '비버니', level: 50, ability: 'none', gender: 'm', hp: 400, maxHp: 400, status: null, heldItem: null,
  stats: { hp: 400, atk: 100, def: 100, spa: 100, spd: 100, spe: 100 }, ...over,
  moves: (over.moves || ['splash']).map((slug) => ({ slug, pp: 20, maxPp: 20 })),
});
/** One battle with a fixed dice roll. Player is faster unless said otherwise. */
function duel(me, foe, roll = 0.5) {
  const real = Math.random;
  const rs = { party: [fighter({ uid: 'me', stats: { hp: 400, atk: 100, def: 100, spa: 100, spd: 100, spe: 120 }, ...me })], bag: {} };
  Math.random = () => roll;
  const log = [];
  try {
    const battle = createBattle(db, { kind: 'wild', regionState: rs, wildMon: fighter({ uid: 'foe', nickname: '상대편', ...foe }) });
    const act = (action, r = roll) => {
      Math.random = () => r;
      try {
        const res = stepBattle(db, battle, action, rs);
        log.push(...res.events.map((e) => e.text).filter(Boolean));
        return res;
      } finally { Math.random = real; }
    };
    const intro = JSON.stringify(battle);
    return { rs, battle, log, intro, act, use: (i = 0, r) => act({ type: 'move', moveIdx: i }, r), me: battle.playerSide, foe: battle.enemySide, A: battle.playerSide.team[0], B: battle.enemySide.team[0] };
  } finally { Math.random = real; }
}

test('개미지옥: 땅에 있는 상대는 도망도 교체도 못 하고, 비행·부유·고스트·도주는 빠져나간다', () => {
  const run = (me) => {
    const d = duel(me, { ability: 'arena-trap' });
    d.act({ type: 'run' });
    return d.battle.outcome || 'stay';
  };
  expect(run({})).toBe('stay');
  expect(run({ key: '16' })).toBe('ran');
  expect(run({ key: '92' })).toBe('ran');
  expect(run({ ability: 'levitate' })).toBe('ran');
  expect(run({ ability: 'run-away' })).toBe('ran');
});

test('발광: 명중률이 떨어지지 않고 상대의 회피율을 무시한다', () => {
  const d = duel({ ability: 'illuminate' }, { moves: ['sand-attack'] });
  d.use();
  expect(d.me.stages.acc).toBe(0);
  expect(d.log.join()).toContain('발광으로 능력이 떨어지지 않았다');
  const plain = duel({}, { moves: ['sand-attack'] });
  plain.use();
  expect(plain.me.stages.acc).toBe(-1);
  for (const [ability, hit] of [['illuminate', true], ['none', false]]) {
    const e = duel({ ability, moves: ['tackle'] }, {});
    e.foe.stages.eva = 6;
    e.use(0, 0.9);
    expect(e.B.hp < 400, ability).toBe(hit);
  }
});

test('예지몽과 통찰: 나올 때 가장 센 기술과 지닌 도구를 알려 준다', () => {
  const fore = duel({ ability: 'forewarn' }, { moves: ['tackle', 'hyper-beam', 'growl'] });
  expect(fore.intro).toContain('파괴광선을 간파했다!');
  expect(duel({ ability: 'forewarn' }, { moves: ['hyper-beam', 'guillotine'] }).intro).toMatch(/간파했다!/);
  expect(duel({ ability: 'frisk' }, { heldItem: 'leftovers' }).intro).toContain('먹다남은음식을 통찰했다!');
  expect(duel({ ability: 'frisk' }, {}).intro).not.toContain('통찰했다');
});

test('조가비갑옷은 급소를 막고, 스킬링크는 다섯 번, 까칠한피부는 닿은 상대의 8분의 1', () => {
  for (const [ability, crit] of [['shell-armor', false], ['none', true]]) {
    const d = duel({ moves: ['tackle'] }, { ability });
    d.use(0, 0);
    expect(d.log.join().includes('급소에 맞았다'), ability).toBe(crit);
  }
  for (const [ability, hits] of [['skill-link', 5], ['none', 2]]) {
    const d = duel({ ability, moves: ['icicle-spear'] }, {});
    d.use(0, 0.1);
    expect(d.log.join(), ability).toContain(`${hits}번 맞았다`);
  }
  const rough = duel({ moves: ['tackle', 'water-gun'] }, { ability: 'rough-skin' });
  rough.use(1);
  expect(rough.A.hp).toBe(400);
  rough.use(0);
  expect(rough.A.hp).toBe(350);
});

test('예민해지기: 다음 턴의 공격만 급소에 맞는다', () => {
  const d = duel({ moves: ['laser-focus', 'tackle'] }, {});
  d.use(0, 0.9);
  d.log.length = 0;
  d.use(1, 0.9);
  expect(d.log.join()).toContain('급소에 맞았다');
  d.log.length = 0;
  d.use(1, 0.9);
  expect(d.log.join()).not.toContain('급소에 맞았다');
});

test('위액: 특성이 사라지고, 물러나면 돌아온다', () => {
  const d = duel({ moves: ['gastro-acid', 'mud-shot'] }, { ability: 'levitate' });
  d.use(1);
  expect(d.B.hp).toBe(400);
  d.use(0);
  expect(d.B.ability).toBeNull();
  d.use(1);
  expect(d.B.hp).toBeLessThan(400);
  expect(d.B.originalMoveAbility).toBe('levitate');
  const arceus = duel({ moves: ['gastro-acid'] }, { key: '493', ability: 'multitype' });
  arceus.use();
  expect(arceus.B.ability).toBe('multitype');
});

test('독실과 목화포자, 괴전파, 부르짖기, 악마의키스', () => {
  const after = (slug, foe = {}) => { const d = duel({ moves: [slug] }, foe, 0.5); d.use(); return [d.B.status, d.foe.stages.spe, d.foe.stages.atk, d.foe.stages.spa]; };
  expect(after('toxic-thread')).toEqual(['psn', -1, 0, 0]);
  expect(after('toxic-thread', { key: '81' })).toEqual([null, -1, 0, 0]);
  expect(after('toxic-thread', { status: 'par' })).toEqual(['par', -1, 0, 0]);
  expect(after('cotton-spore')).toEqual([null, -2, 0, 0]);
  expect(after('cotton-spore', { key: '43' })).toEqual([null, 0, 0, 0]);
  expect(after('sleep-powder', { key: '43' })[0]).toBeNull();
  expect(after('eerie-impulse')).toEqual([null, 0, 0, -2]);
  expect(after('noble-roar')).toEqual([null, 0, -1, -1]);
  expect(after('noble-roar', { ability: 'soundproof' })).toEqual([null, 0, 0, 0]);
  expect(after('lovely-kiss')[0]).toBe('slp');
});

test('고속스핀은 함정을 걷고 스피드를 올리며, 니트로차지도 같은 규칙으로 오른다', () => {
  const d = duel({ moves: ['rapid-spin'] }, {});
  Object.assign(d.me.hazards, { stealthRock: true, spikes: 2 });
  d.me.volatile.leechSeed = true;
  d.use();
  expect([d.me.hazards.stealthRock, d.me.hazards.spikes, d.me.volatile.leechSeed, d.me.stages.spe]).toEqual([false, 0, false, 1]);
  const flame = duel({ moves: ['flame-charge'] }, {});
  flame.use();
  expect(flame.me.stages.spe).toBe(1);
  for (const [roll, up] of [[0.05, 1], [0.5, 0]]) {
    const claw = duel({ moves: ['metal-claw'] }, {}, roll);
    claw.use();
    expect(claw.me.stages.atk, String(roll)).toBe(up);
  }
});

test('명중률·회피율 기술이 실제로 단계를 바꾼다', () => {
  const step = (slug, side, stat) => { const d = duel({ moves: [slug] }, {}); d.use(); expect(d.log.join()).not.toMatch(/accuracy|evasion/); return d[side].stages[stat]; };
  expect([step('sand-attack', 'foe', 'acc'), step('smokescreen', 'foe', 'acc'), step('double-team', 'me', 'eva'), step('hone-claws', 'me', 'acc')]).toEqual([-1, -1, 1, 1]);
});

test('니들가드: 막아 내고 닿은 상대만 다친다', () => {
  for (const [slug, left] of [['tackle', 350], ['water-gun', 400]]) {
    const d = duel({ moves: ['spiky-shield'] }, { moves: [slug] });
    d.use();
    expect([d.A.hp, d.B.hp], slug).toEqual([400, left]);
    expect(d.me.volatile.protect || d.me.volatile.spikyShield).toBe(false);
  }
});

test('셸블레이드·고드름떨구기·왕의징표석의 확률, 해수스파우팅·기어오르기의 위력, 가위자르기', () => {
  const hit = (me, roll) => { const d = duel(me, { stats: { hp: 400, atk: 100, def: 200, spa: 100, spd: 200, spe: 10 } }, 0.5); d.use(0, roll); return d; };
  expect(hit({ moves: ['razor-shell'] }, 0.4).foe.stages.def).toBe(-1);
  expect(hit({ moves: ['razor-shell'] }, 0.6).foe.stages.def).toBe(0);
  const flinched = (me, roll) => hit(me, roll).log.join().includes('풀');
  expect(flinched({ moves: ['icicle-crash'] }, 0.2)).toBe(true);
  expect(flinched({ moves: ['icicle-crash'] }, 0.4)).toBe(false);
  expect(flinched({ moves: ['tackle'], heldItem: 'kings-rock' }, 0.05)).toBe(true);
  expect(flinched({ moves: ['tackle'] }, 0.05)).toBe(false);
  const dmg = (d, slug) => computeDamage(db, d.battle, 'player', db.moves[slug], { fixedRandom: 1 }).damage;
  const d = duel({ moves: ['water-spout', 'power-trip'] }, {});
  const full = dmg(d, 'water-spout');
  d.A.hp = 100;
  expect(dmg(d, 'water-spout')).toBeLessThan(full / 3);
  const calm = dmg(d, 'power-trip');
  d.me.stages.spe = 4;
  expect(dmg(d, 'power-trip')).toBeGreaterThan(calm * 4);
  const cut = duel({ moves: ['guillotine'] }, {}, 0.1);
  cut.use();
  expect(cut.B.hp).toBe(0);
  const higher = duel({ moves: ['guillotine'] }, { level: 60 }, 0.1);
  higher.use();
  expect(higher.B.hp).toBe(400);
});

/* ---- 화면 ---- */

const PORT = process.env.PK_PORT || '4173';
const SHOTS = process.env.PK_SHOTS_DIR;

test('화면: 앞·뒤·아이콘 61종이 모두 그려지고 전국도감이 금방 열린다', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(`http://127.0.0.1:${PORT}/v2/games/pokemon/data/regions.json`);
  const keys = NEW.map((n) => byName[n].key);
  const out = await page.evaluate(async (list) => {
    const root = '/v2/games/pokemon/';
    const [{ getPokemonSprite }, dexUi, { createEmptyRegionState }, { ensureMenuStyles }] = await Promise.all([
      import(root + 'ui/assets.mjs'), import(root + 'ui/menus.mjs'), import(root + 'engine/state.mjs'), import(root + 'ui/menus.mjs')]);
    const get = (n) => fetch(`${root}data/${n}.json`).then((r) => r.json());
    const db = Object.fromEntries(await Promise.all(['pokedex', 'moves', 'abilities', 'items', 'rules'].map(async (n) => [n, await get(n)])));
    Object.assign(db, { story: await get('sinnoh_story'), world: await get('sinnoh_world') });
    const bad = [];
    await Promise.all(list.flatMap((key) => [['front', 80], ['back', 80], ['box', 32]].map(async ([side, size]) => {
      const img = new Image();
      img.src = getPokemonSprite(db.pokedex.species[key], side);
      await img.decode().catch(() => {});
      if (img.naturalWidth !== size || img.naturalHeight !== size) bad.push([key, side, img.naturalWidth]);
    })));
    ensureMenuStyles?.();
    const all = Object.keys(db.pokedex.species);
    const rs = Object.assign(createEmptyRegionState('sinnoh'), { nationalDex: true, championCleared: true, pokedexSeen: all, pokedexCaught: all });
    const host = document.createElement('div');
    host.className = 'game-host';
    host.dataset.game = 'pokemon';
    document.body.replaceChildren(host);
    const t = performance.now();
    host.append(dexUi.renderPokedex(db, rs, {}));
    host.querySelector('[data-pk-dex-mode="national"]').click();
    host.getBoundingClientRect();
    const ms = performance.now() - t;
    const rows = host.querySelectorAll('.pk-dexx-row').length;
    host.querySelector('[data-pk-dex-key="230"]').click();
    return { bad, rows, ms, name: host.querySelector('.pk-dexx-name').textContent, desc: host.querySelector('.pk-dexx-desc').textContent };
  }, keys);
  expect(out.bad).toEqual([]);
  expect(out.rows).toBe(294);
  expect(out.name).toBe('킹드라');
  expect(out.desc).toBe(species[230].flavorKo);
  expect(out.ms).toBeLessThan(1500);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/dex_kingdra.png` });
});
