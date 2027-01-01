/** Johto's story as data: the road through its 108 places, every line on screen, the people of the region and its rumours. */
import { existsSync } from 'node:fs';
import { test, expect } from '@playwright/test';
import { claimStageGifts } from '../../public/v2/games/pokemon/engine/gifts.mjs';
import { machineCatalog } from '../../public/v2/games/pokemon/engine/machines.mjs';
import { createMon } from '../../public/v2/games/pokemon/engine/pokemon.mjs';
import { createEmptyRegionState } from '../../public/v2/games/pokemon/engine/state.mjs';
import { gameData } from './games-kit.mjs';

const { stages } = gameData('johto_story');
const world = gameData('johto_world');
const items = gameData('items');
const moves = gameData('moves');
const { species } = gameData('pokedex');
const byId = Object.fromEntries(stages.map((s) => [s.id, s]));
const TOWNS = ['new_bark', 'cherrygrove', 'violet', 'azalea', 'goldenrod', 'ecruteak', 'olivine', 'cianwood', 'mahogany', 'blackthorn', 'route32_center', 'safari_gate', 'frontier', 'mt_silver', 'league'];
/** No line of these is in the original: caves nobody speaks in, and roads where only the Trainers do. */
const SILENT = ['jh03_union_cave', 'jh06_route_41', 'jpg_mt_silver_cave', 'jrt_dark_cave_west', 'jrt_tohjo_falls', 'jrt_cliff_edge_gate', 'jrt_cliff_cave', 'jrt_bellchime_trail', 'jrt_mt_mortar'];

const tms = new Set(Object.values(machineCatalog({ moves, items, pokedex: gameData('pokedex') }, { machines: {} })).map((m) => m?.slug));
const isItem = (slug) => Boolean(items[slug]) || (slug.startsWith('tm-') && Boolean(moves[slug.slice(3)])) || tms.has(slug);
const png = (path) => existsSync(new URL(`../../public/v2/games/pokemon/assets/${path}`, import.meta.url)) || existsSync(new URL(`../../public/v2/games/pokemon/${path}`, import.meta.url));
const size = (t) => [...t.replace(/\{\w+\}/g, '가가가')].length;

/** Every spoken line of a place, answers included, with where it stands. */
function linesOf(stage) {
  const out = [];
  const add = (list, at) => (list || []).forEach((line, i) => {
    out.push({ line, at: `${stage.id} ${at}[${i}]` });
    (line.choices || []).forEach((c, k) => add(c.reply, `${at}[${i}].${k}`));
  });
  add(stage.dialogues, 'dialogues');
  add(stage.afterDialogues, 'after');
  for (const [id, list] of Object.entries(stage.scenes || {})) add(list, id);
  return out;
}
const said = stages.flatMap(linesOf);

test('108곳: 본 이야기 79곳은 한 줄로 이어져 레드에서 끝나고, 나머지 29곳은 곁길이다', () => {
  expect([stages.length, Object.keys(byId).length]).toEqual([108, 108]);
  const road = [];
  for (let s = byId.jh01_home_intro; s; s = byId[s.nextStageId]) {
    expect(road, '제자리걸음').not.toContain(s.id);
    road.push(s.id);
  }
  expect([road.length, road.at(-1)]).toEqual([79, 'jpg_red']);
});

test('화면에 나오는 모든 문장: 56자 이내, 출처·말하는 사람·그림이 있고 모르는 낱말표나 금칙어가 없다', () => {
  expect(said.length).toBeGreaterThan(1500);
  // One list of what is wrong, not an `expect` for every line: there are thousands.
  const wrong = [];
  for (const { line, at } of said) {
    const check = (ok, what) => { if (!ok) wrong.push(`${at} ${what}: ${line.text}`); };
    check(line.text, '빈 줄');
    check(size(line.text) <= 56, '56자 초과');
    check(/^(ko:\d+(·(ko:)?\d+)*|authored_\w+)/.test(line.source), '출처');
    check([...line.text.matchAll(/\{(\w+)\}/g)].every((m) => ['player', 'assistant', 'starter', 'rivalStarter', 'rival'].includes(m[1])), '낱말표');
    check(!(/\p{Emoji_Presentation}|\u{FE0F}|제? ?\d+장\b|금선|심향|Wi-?Fi|게임보이|A 버튼|이\(가\)|은\(는\)|을\(를\)|와\(과\)/u).test(line.text), '금칙어');
    check(typeof line.nameKo === 'string' && (line.nameKo || line.speaker === 'narrator'), '말하는 사람');
    check(!line.sprite || line.sprite.startsWith('{') || png(line.sprite) === true, `그림 ${line.sprite}`);
    check(!line.bg || [line.bg, line.enemyGround, line.playerGround].every((p) => png(p)), '배경');
  }
  expect(wrong).toEqual([]);
  expect(stages.filter((s) => !linesOf(s).length).map((s) => s.id).sort()).toEqual([...SILENT].sort());
});

test('고르는 자리: 되묻는 답은 할 말이 있고, 되돌아가는 답은 앞줄에 닿으며, 막다른 질문이 없다', () => {
  for (const { line, at } of said.filter(({ line: l }) => l.choices)) {
    expect(line.choices.every((c) => c.label), at).toBe(true);
    expect(line.choices.some((c) => !c.retry && !c.back), at).toBe(true);
    for (const c of line.choices) {
      if (c.retry) expect(c.reply?.length, at).toBeGreaterThan(0);
      if (c.back) expect(c.back, at).toBeLessThanOrEqual(Number(at.match(/\[(\d+)\]$/)[1]));
      if (c.set) expect(c.set, at).toEqual(c.retry ? { path: 'johto.elderMiss', value: true } : { path: 'johto.cover', value: expect.stringMatching(/^(250|249)$/) });
    }
  }
  for (const s of stages) for (const v of s.visits || []) expect([v.at <= s.dialogues.length, Boolean(v.label), Boolean(v.hint)], s.id).toEqual([true, true, true]);
});

test('장소마다 할 일과 소개가 있고, 배경·발판·보상 도구가 실제로 있다', () => {
  for (const s of stages) {
    expect(s.goalKo, s.id).toMatch(/세요$/);
    expect(s.descKo, s.id).toMatch(/요\.$/);
    expect(Math.max(size(s.goalKo), size(s.descKo), size(s.winKo || '')), s.id).toBeLessThanOrEqual(56);
    expect([s.bg, s.enemyGround, s.playerGround].filter((p) => !png(p)), s.id).toEqual([]);
    const over = Object.values(s.variants?.map || {});
    for (const { slug, qty } of [s, ...over].flatMap((x) => [...(x.rewardItems || []), ...(x.consumeItems || [])])) expect([isItem(slug), qty > 0], `${s.id} ${slug}`).toEqual([true, true]);
    for (const v of over.filter((x) => x.placeStageId)) expect(byId[v.placeStageId], s.id).toBeTruthy();
  }
  // What the story takes back was handed over before.
  const gave = [];
  for (let s = byId.jh01_home_intro; s; s = byId[s.nextStageId]) {
    for (const { slug } of s.consumeItems || []) expect(gave, s.id).toContain(slug);
    gave.push(...(s.rewardItems || []).map((r) => r.slug));
  }
});

test('사람들: 자리·그림·도구·문장이 맞고, 요일 남매 일곱과 교환 다섯, 도감을 보는 한 명이 있다', () => {
  const { people } = world;
  expect(new Set(people.map((p) => p.id)).size).toBe(people.length);
  for (const p of people) {
    expect(TOWNS.includes(p.at) || Boolean(byId[p.at]), p.id).toBe(true);
    if (p.after) expect(byId[p.after], p.id).toBeTruthy();
    expect([png(p.sprite), Boolean(p.placeKo), Boolean(p.nameKo)], p.id).toEqual([true, true, true]);
    if (!['gift', 'trade'].includes(p.kind)) continue;
    for (const k of ['lineKo', 'afterKo']) expect([p[k].length > 0, size(p[k]) <= 56], `${p.id} ${k}`).toEqual([true, true]);
    if (p.need) expect(p.waitKo, p.id).toBeTruthy();
    for (const { slug } of p.items || []) expect(isItem(slug), `${p.id} ${slug}`).toBe(true);
  }
  expect(people.filter((p) => p.id.startsWith('sibling_')).map((p) => [p.nameKo, p.items[0].slug])).toEqual([
    ['월희', 'sharp-beak'], ['화홍', 'twisted-spoon'], ['수방', 'black-belt'], ['목인', 'hard-stone'], ['금순', 'poison-barb'], ['토영', 'soft-sand'], ['일식', 'magnet']]);
  // RG-03: the game director of Celadon came to Goldenrod, and hands out both charms. The second dex needs Pokémon of other regions.
  const [director, ...others] = people.filter((p) => p.kind === 'dex');
  expect([others.length, director.id, director.at, director.after, director.steps.map((s) => `${s.dex}:${s.slug}`)]).toEqual([0, 'game_director', 'goldenrod', 'jh08_radio_tower_top', ['johto:oval-charm', 'national:shiny-charm']]);
  const said = [director.afterKo, world.config.dexCompleteKo, ...director.steps.flatMap((s) => [s.waitKo, s.lineKo])];
  expect(said.filter((t) => !t || size(t) > 56)).toEqual([]);
  expect(director.steps[1].waitKo).toContain('전국 PC');
  expect(world.config.dexCompleteKo).toContain(director.placeKo);
  const trades = people.filter((p) => p.kind === 'trade');
  expect(trades.map((p) => [p.want, p.give.key, p.give.nickname])).toEqual([['69', '95', '덜덜이'], ['96', '66', '근육'], ['98', '100', '찌릭'], ['148', '85', '동동이'], [undefined, '208', '철톤']]);
  for (const { id, want, give } of trades) expect([want === undefined || Boolean(species[want]), Boolean(species[give.key].abilities[give.abilitySlot]), Boolean(items[give.heldItem])], id).toEqual([true, true, true]);
});

test('선물 포켓몬: 관동의 첫 포켓몬은 레드를 이긴 뒤에만 받는다', () => {
  const { gifts } = world;
  expect(new Set(gifts.map((g) => g.id)).size).toBe(gifts.length);
  for (const g of gifts) {
    expect([Boolean(species[g.key]), g.egg === true || g.level > 0, Boolean(g.stageId) !== Boolean(g.facility)], g.id).toEqual([true, true, true]);
    if (g.stageId) expect(byId[g.stageId], g.id).toBeTruthy();
    else expect([g.titleKo, g.offerKo, g.thanksKo].every((t) => t && size(t) <= 56 && !t.includes('{')), g.id).toBe(true);
  }
  const kanto = gifts.filter((g) => Number(g.key) < 10);
  expect(kanto.map((g) => [g.key, g.level, g.after])).toEqual([['1', 5, 'jpg_red'], ['4', 5, 'jpg_red'], ['7', 5, 'jpg_red']]);
});

test('공박사는 전당 등록 뒤 고르지 않은 첫 포켓몬 두 마리만 한 번 준다', () => {
  const db = {
    ...Object.fromEntries(['pokedex', 'moves', 'abilities', 'items'].map((name) => [name, gameData(name)])),
    region: gameData('regions').find((r) => r.id === 'johto'), rules: { ...gameData('rules'), ...gameData('johto_rules') }, story: { stages }, world,
  };
  const rest = world.gifts.filter((g) => g.id.startsWith('starter_rest_'));
  for (const g of rest) {
    expect([g.placeKo, g.giverKo, g.stageId, png(g.sprite)], g.id).toEqual(['연두마을', '공박사', 'jpg_home', true]);
    expect([g.titleKo, g.offerKo, g.thanksKo].every((t) => t && size(t) <= 56), g.id).toBe(true);
  }
  // The way home comes right after the Hall of Fame: with all of the story up to the Champion over, nothing is given yet.
  expect([byId.jh12_champion_lance.isHallOfFame, byId.jh12_champion_lance.nextStageId]).toEqual([true, 'jpg_home']);
  const before = stages.filter((s) => !s.postgame).map((s) => s.id);
  const starters = { chikorita: '152', cyndaquil: '155', totodile: '158' };
  for (const [starterSlug, starterKey] of Object.entries(starters)) {
    const rs = { ...createEmptyRegionState('johto'), started: true, starterKey, starterSlug, party: [createMon(db, starterKey, 60)], completedStages: before };
    const given = () => claimStageGifts(db, { gifts: rest }, rs).map((r) => [r.mon.key, r.mon.level]);
    expect(given(), `${starterSlug} 집에 오기 전`).toEqual([]);
    rs.completedStages = [...before, 'jpg_home'];
    expect(given(), `${starterSlug} 집에 온 뒤`).toEqual(Object.values(starters).filter((key) => key !== starterKey).map((key) => [key, 5]));
    expect(given(), `${starterSlug} 두 번째`).toEqual([]);
  }
});

test('야돈우물에 맛있는꼬리 하나가 숨어 있다: 성도에서 얻는 단 한 곳', () => {
  const all = Object.entries(world.routeItems).flatMap(([place, e]) => ['field', 'hidden'].flatMap((kind) => e[kind].map((x) => [place, kind, x.item, x.qty])));
  expect(all.filter(([, , item]) => item === 'slowpoke-tail')).toEqual([['jh03_slowpoke_well', 'hidden', 'slowpoke-tail', 1]]);
});

test('소문: 열두 곳이 앞선 이야기를 기다리고, 지방 설정의 글과 표가 채워져 있다', () => {
  const { leads, config } = world;
  expect(leads.length).toBe(12);
  for (const l of leads) {
    expect([byId[l.stageId], byId[l.from]].every(Boolean), l.stageId).toBe(true);
    for (const id of l.need.stages || []) expect(byId[id], l.stageId).toBeTruthy();
    expect([l.titleKo, l.hintKo, l.placeKo].every(Boolean), l.stageId).toBe(true);
    if (!l.early) expect(l.lockReasonKo, l.stageId).toMatch(/열려요$/);
  }
  expect([config.text.starterAskKo, config.text.starterGuideKo, config.dexCompleteKo, config.gameCorner.caseHintKo].every(Boolean)).toBe(true);
  const seen = config.dexRating.map((r) => r.seen);
  expect(seen).toEqual([...seen].sort((a, b) => b - a));
  expect([seen[0], seen.at(-1)]).toEqual([251, 0]);
  for (const id of [...Object.keys(config.onClear), ...config.freeStages, ...Object.values(config.leftInTown).flat()]) expect(byId[id], id).toBeTruthy();
  expect(Object.values(config.onClear).filter((a) => a === 'suicuneSeen').length).toBe(5);
  expect(new Set(Object.values(config.onClear).filter((a) => a.startsWith('phoneNumber:'))).size).toBe(8);
});

test('`안 되다`는 띄어 쓴다', () => {
  expect(JSON.stringify(stages).match(/[^" ]*안되[^" ]*/g) || []).toEqual([]);
});
