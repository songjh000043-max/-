/** Part 5: 신오 210종 · 전국의 모든 종(다른 모습 포함)을 이 게임 안에서 스스로 모을 수 있는지(다른 지방에 사는 종은 빼고)(획득처 표시와 별개로) 다시 센다. */
import { test, expect } from '@playwright/test';
import { existsSync, readFileSync } from 'node:fs';
import { createEmptyRegionState } from '../../public/v2/games/pokemon/engine/state.mjs';
import { getDaycareCompatibility } from '../../public/v2/games/pokemon/engine/daycare.mjs';
import { ROTOM_FORMS } from '../../public/v2/games/pokemon/engine/gifts.mjs';
import * as story from '../../public/v2/games/pokemon/engine/story.mjs';
import { SAFARI_RARES, SAFARI_RARES_NATIONAL, SAFARI_WATER, SAFARI_ZONES } from '../../public/v2/games/pokemon/engine/safari.mjs';
import { HONEY_COMMON, HONEY_RARE, honeyTrees, MUNCHLAX_KEY } from '../../public/v2/games/pokemon/engine/honey.mjs';
import { TREASURES } from '../../public/v2/games/pokemon/engine/underground.mjs';
import { createMon, evolveMon, getLevelUpEvolutionCandidates, getUsableEvoTargets } from '../../public/v2/games/pokemon/engine/pokemon.mjs';
import { habitatLines } from '../../public/v2/games/pokemon/ui/habitats.mjs';
import { readCensus } from './games-kit.mjs';

const ROOT = new URL('../../public/v2/games/pokemon/', import.meta.url);
const json = (name) => JSON.parse(readFileSync(new URL(`data/${name}.json`, ROOT)));
const db = { pokedex: json('pokedex'), moves: json('moves'), items: json('items'), abilities: json('abilities'), rules: json('rules'), story: json('sinnoh_story'), world: json('sinnoh_world') };
const species = db.pokedex.species;
const stages = new Map(db.story.stages.map((s) => [s.id, s]));
const nameOf = (key) => species[key]?.nameKo || key;

/** Stages that can be stood on: the story chain, every gate, and the post-game leads. */
function reachableStages() {
  const seen = new Set();
  const queue = ['ch01_rowan_intro', ...db.world.leads.map((l) => l.stageId)];
  while (queue.length) {
    const id = queue.pop();
    if (!id || seen.has(id)) continue;
    expect(stages.has(id), `없는 스테이지 ${id}`).toBe(true);
    seen.add(id);
    queue.push(stages.get(id).nextStageId, ...(db.world.gates[id] || []).map((g) => g.to));
  }
  return seen;
}

/** key → how it is first met, without evolution or eggs. */
function seeds(open) {
  const got = new Map();
  const add = (key, how) => { if (species[key] && !got.has(String(key))) got.set(String(key), how); };
  Object.keys(story.STARTER_SLUGS).forEach((k) => add(k, '스타팅'));
  for (const id of open) {
    const s = stages.get(id);
    for (const e of s.encounters?.pool || []) if ([e.rate].flat().some((r) => r > 0)) add(e.key, `야생 ${id}`);
    for (const w of s.encounters?.swarms || []) add(w.key, `대량발생 ${id}`);
    for (const e of Object.values(s.encounters?.radar || {}).flat()) if (e.rate > 0) add(e.key, `포켓트레 ${id}`);
    if (s.wildBoss?.catchable) add(s.wildBoss.key, `보스 ${id}`);
    for (const r of story.roamersOf(s)) add(r.key, `떠돌이 ${id}`);
  }
  for (const t of db.world.towns.filter((x) => x.stageIds.some((id) => open.has(id)))) {
    for (const e of t.encounters?.pool || []) add(e.key, `야생 ${t.id}`);
  }
  const facilities = new Set(db.world.towns.filter((t) => t.stageIds.some((id) => open.has(id))).flatMap((t) => t.facilities));
  for (const g of db.world.gifts) if (g.stageId ? open.has(g.stageId) : facilities.has(g.facility)) add(g.key, `선물 ${g.id}`);
  if (facilities.has('safari')) for (const key of [...SAFARI_ZONES.flat().map(([k]) => k), ...Object.values(SAFARI_WATER).flat().map(([k]) => k), ...SAFARI_RARES, ...SAFARI_RARES_NATIONAL.map(([k]) => k)]) add(key, '사파리');
  if (honeyTrees(db).some((t) => open.has(t.stageId))) {
    for (const key of [...HONEY_COMMON, ...HONEY_RARE].map(([k]) => k).concat(MUNCHLAX_KEY)) add(key, '꿀나무');
  }
  if (facilities.has('underground_man') && facilities.has('fossil')) {
    for (const slug of Object.keys(TREASURES).filter((id) => db.items[id]?.fossilSpecies)) add(db.items[slug].fossilSpecies, `화석 ${slug}`);
  }
  return got;
}

/** Evolution items sold on the department store's 4F (bought for real, so a missing price fails). */
function canBuy(slug) {
  const rs = Object.assign(createEmptyRegionState('sinnoh'), { money: 999999 });
  return db.items[slug]?.evoItem === true && story.buyFacilityItem(db, rs, slug, 1).ok && rs.bag[slug] === 1;
}

/** Level at which `sp` can know `move`: level-up list, else a machine it can use. */
const canKnow = (sp, move) => sp.levelUpMoves.some(([lv, m]) => lv <= 100 && m === move) || (sp.tmMoves || []).includes(move);

/** Meets every condition of `rule` and asks the engine itself. '' = the evolution works, otherwise why not. */
function evolveProblem(key, rule, got, open) {
  const sp = species[key];
  const item = rule.heldItem ?? rule.item;
  if (item && !canBuy(item)) return `도구 ${item}`;
  if (rule.knownMove && !canKnow(sp, rule.knownMove)) return `기술 ${rule.knownMove}`;
  if (rule.partyKey && !got.has(String(rule.partyKey))) return `동행 ${rule.partyKey}`;
  if (rule.stageId && !open.has(rule.stageId)) return `장소 ${rule.stageId}`;
  if (rule.gender && (sp.genderRate < 0 || sp.genderRate === (rule.gender === 'female' ? 0 : 8))) return `성별 ${rule.gender}`;
  const mon = createMon(db, key, Math.max(rule.minLevel || 1, 50));
  mon.happiness = 255;
  if (rule.atkDef) Object.assign(mon.stats, { atk: { '>': 60, '<': 40, '=': 50 }[rule.atkDef], def: 50 });
  if (rule.trigger === 'shed') {
    const res = evolveMon(db, mon, sp.evolutions.find((e) => e.trigger === 'level-up').toKey, { regionState: { party: [mon], bag: { 'poke-ball': 1 } } });
    return res.shed?.key === String(rule.toKey) ? '' : '껍질이 남지 않음';
  }
  if (rule.gender) mon.gender = rule.gender === 'female' ? 'f' : 'm';
  if (rule.knownMove) mon.moves[0] = { slug: rule.knownMove, pp: 5, maxPp: 5 };
  const ctx = { stageId: rule.stageId, party: rule.partyKey ? [mon, createMon(db, rule.partyKey, 20)] : [mon], hour: rule.timeOfDay === 'night' ? 23 : 12 };
  const works = rule.trigger === 'use-item'
    ? getUsableEvoTargets(db, mon, rule.item, ctx)
    : getLevelUpEvolutionCandidates(db, Object.assign(mon, { heldItem: item ?? null }), ctx);
  return works.some((t) => t.toKey === String(rule.toKey)) ? '' : `엔진이 거절 ${JSON.stringify(rule)}`;
}

function collectAll() {
  const open = reachableStages();
  const got = seeds(open);
  const problems = new Map();
  const daycare = db.world.towns.some((t) => t.facilities.includes('daycare') && t.stageIds.some((id) => open.has(id)));
  for (let size = -1; size !== got.size;) {
    size = got.size;
    for (const key of [...got.keys()]) {
      for (const rule of species[key].evolutions || []) {
        // 통신교환·아름다움은 이 게임에 없다: 같은 종으로 가는 다른 규칙이 있어야 한다.
        if (rule.trigger === 'trade' || rule.minBeauty || !species[rule.toKey]) continue;
        const why = evolveProblem(key, rule, got, open);
        if (why) problems.set(`${nameOf(key)}→${nameOf(rule.toKey)} (${rule.trigger})`, why);
        else if (!got.has(String(rule.toKey))) got.set(String(rule.toKey), `진화 ${nameOf(key)}`);
      }
    }
    if (!daycare) continue;
    const males = [...got.keys()].filter((k) => species[k].genderRate >= 0 && species[k].genderRate < 8);
    for (const key of [...got.keys()].filter((k) => species[k].genderRate > 0)) {
      for (const male of males) {
        const slots = [{ mon: { key, gender: 'f' } }, { mon: { key: male, gender: 'm' } }];
        const egg = getDaycareCompatibility(db, { daycare: { slots } }).eggSpeciesKey;
        if (!egg) continue;
        if (!got.has(String(egg))) got.set(String(egg), `알 ${nameOf(key)}`);
        break;
      }
    }
  }
  // 도롱마담은 도롱충이가 두르고 있던 도롱이 그대로 진화한다.
  if (got.has('412')) for (const look of ['sandy', 'trash']) {
    const mon = Object.assign(createMon(db, '412', 20), { gender: 'f', look });
    for (const { toKey } of getLevelUpEvolutionCandidates(db, mon, { party: [mon] })) got.set(String(toKey), '진화 도롱충이');
  }
  // 모습 바꾸기: 로토무의 방(영원시티), 그라시데아꽃(플라워숍).
  if (got.has('479')) ROTOM_FORMS.forEach((f) => got.set(f.key, got.get(f.key) || '폼 체인지'));
  if (got.has('492')) got.set('shaymin-sky', '폼 체인지');
  return { got, problems, open };
}

test('신오도감 210종과, 다른 지방에 사는 종을 뺀 전국도감의 모든 종을 스스로 얻을 수 있다', () => {
  const { got, problems } = collectAll();
  expect(db.pokedex.sinnohOrder).toHaveLength(210);
  expect(Object.keys(species)).toHaveLength(readCensus().species);
  expect(db.pokedex.sinnohOrder.filter((k) => !got.has(String(k))).map(nameOf), '얻을 수 없는 신오도감 종').toEqual([]);
  expect(Object.keys(species).filter((k) => !got.has(k)).map(nameOf), '얻을 수 없는 전국도감 종').toEqual(Object.keys(db.pokedex.otherRegionKo).map(nameOf));
  expect(Object.values(db.pokedex.otherRegionKo).reduce((n, ko) => ({ ...n, [ko]: (n[ko] || 0) + 1 }), {})).toEqual(readCensus().otherRegionKoByRegion);
  expect(Object.fromEntries(problems), '조건을 채울 수 없는 진화').toEqual({});
});

test('획득처 안내: 빈 곳이 없고, 적힌 장소가 모두 실제로 있다', () => {
  const places = new Set([...db.story.stages.flatMap((s) => [s.locationKo, s.nameKo]), ...db.world.towns.map((t) => t.nameKo),
    ...db.story.stages.flatMap((s) => s.encounters?.spots || []).map((s) => s.nameKo), '할 수 있는 모든 곳']);
  const bad = [];
  for (const key of Object.keys(species)) {
    if (db.pokedex.otherRegionKo[key]) continue; // 신오에는 장소가 없다
    for (const line of habitatLines(db, {}, key)) {
      if (/미발견|undefined|null/.test(line)) bad.push(`${nameOf(key)}: ${line}`);
      const [kind, rest = ''] = line.split(' · ');
      if (['진화', '폼 체인지'].includes(kind) || kind.startsWith('달콤한꿀')) continue;
      if (![...places].some((p) => p && line.includes(p))) bad.push(`${nameOf(key)}: 모르는 장소 — ${kind} · ${rest}`);
    }
  }
  expect(bad).toEqual([]);
  expect(honeyTrees(db)).toHaveLength(21);
  for (const t of honeyTrees(db)) expect(stages.has(t.stageId), t.id).toBe(true);
});

test('깨진 참조 0건: 종·기술·도구·특성·스테이지·그림', () => {
  const bad = [];
  const need = (ok, what) => { if (!ok) bad.push(what); };
  const png = (rel) => existsSync(new URL(`assets/${rel}`, ROOT));
  const all = { ...db.pokedex.trainerSpecies, ...species };
  for (const [key, sp] of Object.entries(all)) {
    expect(Boolean(species[key] && db.pokedex.trainerSpecies[key]), key).toBe(false);
    for (const side of ['front', 'back', 'box']) need(png(sp.sprites[side]), `그림 ${sp.sprites[side]}`);
    for (const a of sp.abilities) need(db.abilities[a], `특성 ${a} (${key})`);
    for (const m of [...sp.levelUpMoves.map(([, slug]) => slug), ...(sp.tmMoves || [])]) need(db.moves[m], `기술 ${m} (${key})`);
    for (const e of sp.evolutions || []) {
      if (!species[e.toKey]) continue;
      for (const slug of [e.item, e.heldItem]) need(!slug || db.items[slug] || e.trigger === 'trade', `진화 도구 ${slug} (${key})`);
      need(!e.stageId || stages.has(e.stageId), `진화 장소 ${e.stageId} (${key})`);
    }
  }
  for (const [slug, item] of Object.entries(db.items)) {
    need(!item.icon || png(item.icon), `도구 그림 ${slug}`);
    need(!item.fossilSpecies || species[item.fossilSpecies], `화석 ${slug}`);
  }
  // 이야기·세계 데이터를 통째로 훑는다.
  const walk = (node, path) => {
    if (Array.isArray(node)) { node.forEach((v, i) => walk(v, `${path}[${i}]`)); return; }
    if (!node || typeof node !== 'object') return;
    for (const [k, v] of Object.entries(node)) {
      const at = `${path}.${k}`;
      if (typeof v === 'string' && /^(sprite|bg|enemyGround|playerGround|mapImage)$/.test(k) && v && !v.includes('{')) need(png(v), `${at} ${v}`);
      if (/^(stageId|nextStageId|requireStageCleared|from|via)$/.test(k)) [v].flat().forEach((id) => need(!id || stages.has(id), `${at} ${id}`));
      if (k === 'sceneOf') Object.entries(v).flat().forEach((id) => need(stages.has(id), `${at} ${id}`));
      if (k === 'key' && /pool|party|wildBoss|roamer|gifts/.test(path)) need((/party/.test(path) ? all : species)[v], `${at} ${v}`);
      if (k === 'heldItem' || (k === 'item' && /routeItems|questItems/.test(path)) || k === 'requireItem') need(!v || (/^tm-/.test(v) ? db.moves[v.slice(3)] : db.items[v]), `${at} ${v}`);
      if (k === 'moves' && Array.isArray(v)) v.forEach((m) => need(typeof m !== 'string' || db.moves[m], `${at} ${m}`));
      walk(v, at);
    }
  };
  walk(db.story.stages, 'story');
  walk(db.world, 'world');
  expect(bad).toEqual([]);
});

test('장막백화점 4층에 진화에 필요한 도구가 모두 진열된다', async ({ page }) => {
  await page.goto(`http://127.0.0.1:${process.env.PK_PORT || '4173'}/v2/games/pokemon/data/regions.json`);
  const sold = await page.evaluate(async () => {
    const root = '/v2/games/pokemon/';
    const [{ renderDeptStoreModal }, { createEmptyRegionState }] = await Promise.all([import(root + 'ui/menus.mjs'), import(root + 'engine/state.mjs')]);
    const load = (n) => fetch(`${root}data/${n}.json`).then((r) => r.json());
    const db = { items: await load('items'), pokedex: await load('pokedex'), moves: await load('moves'), rules: await load('rules') };
    const node = renderDeptStoreModal(db, Object.assign(createEmptyRegionState('sinnoh'), { money: 99999 }), {});
    document.body.append(node);
    [...node.querySelectorAll('button')].find((b) => b.textContent.includes('4F')).click();
    return [...node.querySelectorAll('[data-pk-fac-item]')].map((n) => n.dataset.pkFacItem);
  });
  const needed = new Set(Object.values(species).flatMap((sp) => (sp.evolutions || [])
    .filter((e) => e.trigger !== 'trade' && !e.minBeauty && species[e.toKey]).map((e) => e.heldItem ?? e.item).filter(Boolean)));
  expect(needed.size).toBeGreaterThan(15);
  expect([...needed].filter((slug) => !sold.includes(slug))).toEqual([]);
});

test('전국도감은 전 지방을 합쳐 세고, 트레이너 카드에 전 지방 기록판이 있다', async ({ page }) => {
  await page.goto(`http://127.0.0.1:${process.env.PK_PORT || '4173'}/v2/games/pokemon/data/regions.json`);
  const out = await page.evaluate(async () => {
    const root = '/v2/games/pokemon/';
    const [{ loadRegion }, { createEmptyRegionState }, { renderPokedex }, { renderTrainerCard }] = await Promise.all(
      ['engine/region', 'engine/state', 'ui/pt_dex', 'ui/pt_card'].map((f) => import(`${root}${f}.mjs`)));
    const db = await loadRegion('sinnoh');
    const regions = db.regions;
    const save = (id, over) => Object.assign(createEmptyRegionState(id), { started: true }, over);
    const mine = save('sinnoh', { pokedexSeen: ['387', '399', '422'], pokedexCaught: ['387'], looksSeen: { 422: [''] } });
    // 전국도감을 받은 곳은 관동뿐이다.
    const allRegions = {
      sinnoh: mine,
      kanto: save('kanto', {
        nationalDex: true, championCleared: true, badges: ['1', '2', '3', '4', '5', '6', '7', '8'], shinySeen: ['399'], looksSeen: { 422: ['east'] },
        pokedexSeen: ['1', '4', '399', '422', '489'], pokedexCaught: ['1', '399', '489'],
      }),
    };

    const open = (opts) => {
      const node = renderPokedex(db, mine, opts);
      document.body.replaceChildren(node);
      return node;
    };
    let dex = open({});
    const alone = { lock: Boolean(dex.querySelector('[data-pk-dex-lock]')), national: Boolean(dex.querySelector('[data-pk-dex-mode="national"]')) };

    dex = open({ allRegions, regions });
    // 가운뎃점 둘레는 줄이 안 바뀌는 공백이다.
    const words = (n) => n?.textContent.replace(/\s/g, ' ') ?? null;
    const head = () => words(dex.querySelector('.pk-modal-sub'));
    const line = (attr) => words(dex.querySelector(`[${attr}]`));
    const entry = (key) => {
      dex.querySelector(`[data-pk-dex-key="${key}"]`).click();
      return {
        state: dex.querySelector('.pk-dexx-state').textContent,
        shiny: Boolean(dex.querySelector('[data-pk-dex="shiny"]')),
        looks: dex.querySelector('.is-looks .pk-dexx-bar span')?.textContent ?? null,
        caughtIn: line('data-pk-dex-caught-regions'),
        seenIn: line('data-pk-dex-seen-regions'),
        native: line('data-pk-dex-native-regions'),
      };
    };
    const toMode = (m) => dex.querySelector(`[data-pk-dex-mode="${m}"]`).click();
    const region = { head: head(), 399: entry('399'), 422: entry('422') };
    toMode('national');
    const national = { head: head(), 1: entry('1'), 4: entry('4'), 399: entry('399'), 422: entry('422'), 489: entry('489') };
    toMode('region');
    const back = { head: head(), 399: entry('399') };

    const card = (opts) => renderTrainerCard(db, mine, opts);
    const full = card({ allRegions, regions });
    const value = (sel) => words(full.querySelector(`${sel} strong`));
    return {
      alone, region, national, back,
      plain: card({}).querySelectorAll('[data-pk-all-regions]').length,
      boards: full.querySelectorAll('[data-pk-all-regions]').length,
      caught: value('[data-pk-all-caught]'),
      champ: value('[data-pk-all-champ]'),
      records: [...full.querySelectorAll('[data-pk-region-record]')].map((n) => [n.dataset.pkRegionRecord, words(n.querySelector('strong'))]),
      playable: regions.filter((r) => r.playable).map((r) => r.id),
    };
  });
  const { baseSpecies } = readCensus();
  expect(out.alone).toEqual({ lock: true, national: false });

  expect(out.region.head).toBe('발견 3 / 210 · 포획 1 / 210');
  expect(out.region[399]).toEqual({ state: '발견', shiny: false, looks: '1 / 2', caughtIn: null, seenIn: null, native: null });
  expect(out.region[422].looks).toBe('1 / 2');
  expect(out.back.head).toBe(out.region.head);
  expect(out.back[399]).toEqual(out.region[399]);

  expect(out.national.head).toBe(`발견 6 / ${baseSpecies} · 포획 4 / ${baseSpecies}`);
  expect(out.national[399]).toMatchObject({ state: '포획', shiny: true, caughtIn: '잡은 지방 · 관동지방', seenIn: null });
  expect(out.national[399].native).toContain('신오지방');
  expect(out.national[422].looks).toBe('2 / 2');
  expect(out.national[1].native).toContain('관동지방');
  expect(out.national[4]).toMatchObject({ state: '발견', caughtIn: null, seenIn: '만난 지방 · 관동지방' });
  // 어느 지방 도감에도 없는 종(피오네)은 첫 지방에서 나오는 것으로 적는다.
  expect(out.national[489]).toMatchObject({ state: '포획', caughtIn: '잡은 지방 · 관동지방', native: '나오는 지방 · 신오지방' });

  expect([out.plain, out.boards]).toEqual([0, 1]);
  expect(out.caught).toBe(`4 / ${baseSpecies}종`);
  expect(out.champ).toBe(`1 / ${out.playable.length}지방`);
  // 시작한 두 곳만 기록이 있고, 나머지 열린 지방은 모두 '아직 시작 전'.
  expect(out.records.map(([id]) => id)).toEqual(out.playable);
  const record = Object.fromEntries(out.records);
  expect(record.sinnoh).toBe('배지 0/8 · 도전자 · 도감 1종');
  expect(record.kanto).toBe('배지 8/8 · 챔피언 · 도감 3종');
  expect(Object.values(record).filter((v) => v === '아직 시작 전')).toHaveLength(out.playable.length - 2);
});
