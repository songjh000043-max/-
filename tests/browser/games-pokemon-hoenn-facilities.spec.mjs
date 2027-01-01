/** Hoenn: the store, the houses and the tutors, the glass workshop and its ash, the flight with the flute and its 32 Mirage spots, the berry pail, the call of the Pokédex navigator, the free fossil. */
import { test, expect } from '@playwright/test';
import { berryPail, water } from '../../public/v2/games/pokemon/engine/berries.mjs';
import { createMon } from '../../public/v2/games/pokemon/engine/pokemon.mjs';
import { payThenDo } from '../../public/v2/games/pokemon/engine/points.mjs';
import { ownOf, registerRegions } from '../../public/v2/games/pokemon/engine/region.mjs';
import { createEmptyRegionState, normalizeRegionState } from '../../public/v2/games/pokemon/engine/state.mjs';
import { getStage, getStageGates, getStageProgressSummary, restoreFossil, settleChoice, skipCurrentDialogues, travelThroughGate } from '../../public/v2/games/pokemon/engine/story.mjs';
import { gateOpen, giveItem, heldOf, learnFromTutor, tutorBlock, tutorsAt } from '../../public/v2/games/pokemon/engine/town_services.mjs';
import { itemSources } from '../../public/v2/games/pokemon/engine/item_sources.mjs';
import { meetGiver, peopleAt } from '../../public/v2/games/pokemon/engine/people.mjs';
import { callWild, wildSpots } from '../../public/v2/games/pokemon/engine/wild.mjs';
import { expectNoOverflow, gameData } from './games-kit.mjs';

const shared = Object.fromEntries(['pokedex', 'moves', 'abilities', 'items', 'rules', 'regions'].map((name) => [name, gameData(name)]));
registerRegions(shared.regions);
const region = (id) => shared.regions.find((r) => r.id === id);
const open = (id) => ({ ...shared, region: region(id), story: gameData(`${id}_story`), world: gameData(`${id}_world`), rules: { ...shared.rules, ...gameData(`${id}_rules`) } });
const db = { ...open('hoenn'), facilities: gameData('hoenn_facilities') };
const data = db.facilities;
const stageIds = db.story.stages.map((s) => s.id);
const towns = db.world.towns.map((t) => t.id);
const save = (over = {}) => normalizeRegionState(Object.assign(createEmptyRegionState('hoenn'), {
  started: true, variant: 'ruby', badges: db.rules.badges.map((b) => b.id), hms: db.rules.hms.map((h) => h.id), completedStages: stageIds.filter((id) => !/^hn_(de|pg|mi|regi|soaring)/.test(id)), party: [createMon(db, '252', 40)], bag: {},
}, over), 'hoenn');
const reopen = (rs) => normalizeRegionState(JSON.parse(JSON.stringify(rs)), 'hoenn');
const joined = () => region('hoenn').features.includes('soaring'); // the feature is switched on in regions.json

/* ------------------------------------------------------------------ data */

test('자료: 열쇠·집·가르침·퍼즐의 자리가 모두 실제로 있고, 파는 도구와 기술도 있다. 낱말은 이 지방의 것뿐이다', () => {
  for (const stage of Object.values(data.gates)) expect(stageIds, stage).toContain(stage);
  for (const h of data.houses) {
    expect(towns, h.id).toContain(h.town);
    if (h.at) expect(stageIds, h.id).toContain(h.at);
    for (const slug of h.items || []) expect(shared.items[slug]?.buyPrice > 0 || h.prices?.[slug] > 0, `${h.id} ${slug}`).toBe(true);
  }
  for (const t of data.tutors) {
    expect([...towns, ...stageIds], t.id).toContain(t.at);
    expect(shared.moves[t.move], t.move).toBeTruthy();
    expect(t.cost ?? 0, t.id).toBe(0);
  }
  for (const stage of [data.trickHouse.stage, data.sootGlass.at, ...data.regiSeal.seal.rooms, ...data.regiSeal.ruins.map((r) => r.stage), data.soaring.sky, ...data.soaring.kinds.map((k) => k.stage)]) expect(stageIds, stage).toContain(stage);
  const text = JSON.stringify([data, gameData('hoenn_frontier')]);
  expect(text.match(/콘테스트|배틀프런티어|트릭하우스|유리공방|게임코너|요일마다|내일 다시|루비 버전|사파이어 버전/g)).toBeNull();
});

test('해안백화점: 볼 열두 종이 한 층에 모두 있고, 옥상의 특별 판매는 요일을 보지 않는다', () => {
  const { floors, town } = data.departmentStore;
  expect(town).toBe('lilycove');
  const balls = floors.find((f) => f.id === '2F').items.filter((slug) => slug.endsWith('-ball'));
  expect(balls).toHaveLength(12);
  for (const f of floors) for (const slug of [...(f.items || []), ...(f.later?.items || [])]) expect(shared.items[slug]?.buyPrice, slug).toBeGreaterThan(0);
  for (const slug of floors.flatMap((f) => f.tms || [])) expect(shared.moves[slug.slice(3)], slug).toBeTruthy();
  const roof = floors.at(-1);
  expect(roof.id).toBe('옥상');
  expect(roof.items).toEqual(expect.arrayContaining(['fresh-water', 'soda-pop', 'lemonade', 'x-attack']));
  expect(JSON.stringify(roof)).not.toMatch(/요일|오늘|하루/);
});

test('화룡점정: 유성의 폭포의 할머니가 에피소드 뒤에 레쿠쟈에게 무료로 가르친다', () => {
  const tutor = data.tutors.find((t) => t.move === 'dragon-ascent');
  const rs = save({ party: [createMon(db, '384', 70), createMon(db, '252', 20)] });
  expect(gateOpen(data, rs, tutor.gate)).toBe(false);
  rs.completedStages.push(data.gates.epilogue);
  expect(tutorsAt(data, rs, [tutor.at]).map((t) => t.id)).toContain(tutor.id);
  expect(tutorBlock(db, rs, tutor, rs.party[1])).toBeTruthy();
  expect(learnFromTutor(db, data, rs, tutor.id, 0, 0).ok).toBe(true);
  expect(rs.party[0].moves.map((m) => m.slug)).toContain('dragon-ascent');
});

test('사막의 화석: 하나만 캐고, 남은 하나는 114번도로의 화석마니아가 준다. 어느 쪽이든 둘을 다 얻는다', () => {
  const at = 'hn04_go_goggles';
  const asked = getStage(db, at).dialogues.flatMap((l) => l.choices || []).filter((c) => c.set);
  expect(asked.map((c) => c.set.value)).toEqual(['345', '347']);
  for (const [i, mine, other] of [[0, 'root-fossil', 'claw-fossil'], [1, 'claw-fossil', 'root-fossil']]) {
    let rs = save({ stageId: at, completedStages: stageIds.slice(0, stageIds.indexOf(at)) });
    // Nothing chosen: the maniac keeps quiet, and going past the lines does not choose for the player.
    expect(peopleAt(db, rs, 'hn_rt114').filter((p) => p.id.includes('fossil')), mine).toEqual([]);
    expect(settleChoice(db, rs, asked[i])).toBe(true);
    expect(settleChoice(db, rs, asked[1 - i])).toBe(false); // the other one is gone in the sand
    rs = reopen(rs);
    expect(getStageProgressSummary(db, rs).stage.rewardItems.map((r) => r.slug)).toEqual(['go-goggles', mine]);
    expect(skipCurrentDialogues(db, rs).stoppedAtChoice).toBe(true); // a question is never skipped
    rs.stageProgress.dialogueIdx = getStage(db, at).dialogues.findLastIndex((l) => l.choices) + 1;
    skipCurrentDialogues(db, rs);
    expect([rs.bag['go-goggles'], rs.bag[mine], rs.bag[other] || 0, rs.completedStages.includes(at)]).toEqual([1, 1, 0, true]);
    const [maniac, ...more] = peopleAt(db, rs, 'hn_rt114').filter((p) => p.id.includes('fossil'));
    expect(more).toEqual([]);
    meetGiver(rs, maniac, { db });
    meetGiver(rs, maniac, { db });
    expect([rs.bag[mine], rs.bag[other]]).toEqual([1, 1]);
  }
  for (const slug of ['root-fossil', 'claw-fossil']) expect(itemSources(db, slug), slug).toHaveLength(2);
  expect(itemSources(db, 'go-goggles')).toHaveLength(1);
});

test('화석: 값은 0 P이고, 뿌리화석은 릴링, 발톱화석은 아노딥스가 된다', async () => {
  expect(data.fossil).toEqual({ cost: 0 });
  for (const [slug, key] of [['root-fossil', '345'], ['claw-fossil', '347']]) {
    const rs = save({ bag: { [slug]: 1 } });
    let spent = 0;
    const res = await payThenDo(rs, { points: { balance: () => 0, spend: () => { spent += 1; return true; } } }, { cost: data.fossil.cost, run: (r) => restoreFossil(db, r, slug), reasonKo: '', whatKo: '' });
    expect([res.ok, spent, heldOf(rs, slug)], slug).toEqual([true, 0, 0]);
    expect([...rs.party, ...rs.boxes.flat()].filter(Boolean).map((m) => String(m.key))).toContain(key);
  }
});

/* ------------------------------------------------------------------ ash and glass */

test('화산재: 재주머니를 받은 뒤 113번도로에서 이긴 배틀마다 모이고, 9,999g에서 멈춘다', () => {
  const { onBattleEnd, soot } = ownOf(db);
  const rs = save();
  const fight = (over = {}, outcome = 'win') => onBattleEnd(db, rs, { stageId: 'hn_rt113', ...over }, outcome);
  expect([fight(), soot.held(rs)]).toEqual(['', 0]); // no sack yet
  rs.bag['soot-sack'] = 1;
  expect([fight({ stageId: 'hn_rt111' }), fight({}, 'lose'), fight({ noGain: true }), soot.held(rs)]).toEqual(['', '', '', 0]);
  expect(fight()).toMatch(/^화산재를 \d+g/);
  expect(soot.held(rs)).toBeGreaterThanOrEqual(35);
  rs.hoenn.soot = 9990;
  fight();
  fight();
  expect(soot.held(rs)).toBe(soot.max);
});

test('유리 세공: 다섯 비드로는 250·500·500·1,000·1,000g이고, 재가 모자라면 아무것도 줄지 않는다', () => {
  const { soot } = ownOf(db);
  expect(data.sootGlass.goods.map((g) => [g.slug, g.grams])).toEqual([['blue-flute', 250], ['yellow-flute', 500], ['red-flute', 500], ['white-flute', 1000], ['black-flute', 1000]]);
  let rs = save({ hoenn: { soot: 3250 } });
  for (const good of data.sootGlass.goods) {
    expect(soot.spend(rs, good.grams) && giveItem(rs, good.slug), good.slug).toBe(true);
    rs = reopen(rs);
  }
  expect(soot.held(rs)).toBe(0);
  expect([soot.spend(rs, 1), soot.spend(rs, 0), soot.spend(rs, -5), soot.held(rs)]).toEqual([false, false, false, 0]);
});

/* ------------------------------------------------------------------ the sky */

test('환상의 장소 서른두 자리: 지도 안에서 서로 떨어져 있고, 저마다 만날 포켓몬과 도구가 있다. 전설은 없다', () => {
  const [vx, vy, vw, vh] = gameData('hoenn_map_info').image.view;
  const legends = new Set(['144', '145', '146', '150', '151', '243', '244', '245', '249', '250', '251', '377', '378', '379', '380', '381', '382', '383', '384', '385', '386']);
  for (const kind of data.soaring.kinds) {
    expect(kind.at, kind.id).toHaveLength(8);
    const { pool } = getStage(db, kind.stage).encounters;
    const { field, hidden } = db.world.routeItems[kind.stage];
    kind.at.forEach(([x, y], i) => {
      const id = `s${i + 1}`;
      expect(x > vx && x < vx + vw && y > vy && y < vy + vh, `${kind.id} ${id}`).toBe(true);
      for (const other of kind.at.slice(0, i)) expect(Math.hypot(other[0] - x, other[1] - y), `${kind.id} ${id}`).toBeGreaterThanOrEqual(16);
      expect(pool.filter((e) => e.spot === id).length, `${kind.id} ${id}`).toBeGreaterThan(0);
      expect([...field, ...hidden].filter((e) => e.spot === id).length, `${kind.id} ${id}`).toBeGreaterThan(0);
    });
    expect(pool.filter((e) => legends.has(String(e.key)))).toEqual([]);
  }
});

test('창공: 무한의피리가 있어야 마을에서 오르고, 환상의 장소에서 하늘을 지나 떠난 마을로 돌아온다', () => {
  const { mirage, spotShut } = ownOf(db);
  let rs = save({ stageId: 'hn_tw_mossdeep' });
  const way = () => getStageGates(db, db.world, rs, rs.stageId).find((g) => g.to === data.soaring.sky);
  expect(way()?.unlocked ?? false).toBe(false);
  rs.bag['eon-flute'] = 1;
  expect(way().unlocked).toBe(true);
  expect(travelThroughGate(db, db.world, rs, data.soaring.sky).ok).toBe(true);
  expect(travelThroughGate(db, db.world, rs, 'hn_mi_cave').ok).toBe(true);
  mirage.land(rs, { kind: 'cave', spot: 's4' });
  rs = reopen(rs); // closed and opened again up there
  expect(mirage.at(rs)).toEqual({ kind: 'cave', spot: 's4' });
  expect(['s4', 's5', 'rock-smash', undefined].map((s) => spotShut(rs, 'hn_mi_cave', s))).toEqual([false, true, false, false]);
  expect([spotShut(rs, 'hn_mi_forest', 's5'), spotShut(rs, 'hn_rt113', 's5')]).toEqual([false, false]);
  expect(travelThroughGate(db, db.world, rs, data.soaring.sky).ok).toBe(true);
  const back = getStageGates(db, db.world, rs, rs.stageId).filter((g) => g.direction === 'back');
  expect(back.map((g) => [g.to, g.unlocked])).toEqual([['hn_tw_mossdeep', true]]);
});

test('내려선 자리의 포켓몬만 만난다', () => {
  test.skip(!joined(), '창공을 켠 뒤');
  const rs = save({ stageId: 'hn_mi_cave', hoenn: { mirage: { kind: 'cave', spot: 's4' } } });
  expect(wildSpots(db, getStage(db, 'hn_mi_cave'), rs).map((s) => s.id).filter((id) => /^s\d$/.test(id))).toEqual(['s4']);
});

/* ------------------------------------------------------------------ berries and the call */

test('물뿌리개는 지방마다 제 것: 호연은 고래왕자물뿌리개, 다른 지방은 꼬부기물뿌리개 그대로', () => {
  expect(berryPail(db)).toBe('wailmer-pail');
  expect(['sinnoh', 'johto', 'kanto'].map((id) => berryPail(open(id)))).toEqual(['sprayduck', 'sprayduck', 'sprayduck']);
  expect(shared.items[berryPail(db)].nameKo).toBeTruthy();
  const field = { ...db, world: { ...db.world, berryFields: [{ at: 'hn_rt104', placeKo: '104번도로', soils: [[0, 'oran-berry', 2]] }] } };
  const at = 1.8e12;
  const rs = save({ stageId: 'hn_rt104', bag: { sprayduck: 1 } });
  expect(water(field, rs, [0], at)).toBe(0); // the pail of another region pours nothing here
});

test('도감내비: 잡아 본 종은 그 자리의 가장 높은 레벨보다 셋 위, 유전기술 하나를 알고 온다', () => {
  const place = getStage(db, 'hn_rt113');
  const row = { key: '327', place, spot: wildSpots(db, place, save())[0], entries: place.encounters.pool.filter((e) => e.key === '327') };
  const met = (over) => callWild(db, save(over), row, () => 0.4).mon;
  expect(met({ pokedexCaught: ['327'] }).level).toBe(21);
  expect(met({ pokedexCaught: [] }).level).toBeLessThanOrEqual(18);
  expect(met({}).moves.some((m) => shared.pokedex.species['327'].eggMoves.includes(m.slug))).toBe(true);
});

/* ------------------------------------------------------------------ windows: the modules on their own, with a small stand-in for the game around them */

/** Opens `make` of `file` on a save made of `over`. `window.__w` = `{ rs, feature, log }`. */
async function bench(page, file, make, over) {
  await page.goto(`http://127.0.0.1:${process.env.PK_PORT || '4173'}/v2/games/pokemon/style.css`);
  await page.setContent('<!doctype html><div class="game-host" data-game="pokemon"><div class="pk-stage"></div></div>');
  await page.addStyleTag({ url: '/v2/games/pokemon/style.css' });
  await page.evaluate(async (o) => {
    const at = '/v2/games/pokemon/';
    const [regions, state, story, pokemon, points, module] = await Promise.all(['engine/region.mjs', 'engine/state.mjs', 'engine/story.mjs', 'engine/pokemon.mjs', 'engine/points.mjs', o.file].map((f) => import(at + f)));
    const db = await regions.loadRegion('hoenn');
    db.facilities ??= await (await fetch(`${at}data/hoenn_facilities.json`)).json();
    regions.useRegion(db);
    const host = document.querySelector('.game-host');
    const rs = state.normalizeRegionState(Object.assign(state.createEmptyRegionState('hoenn'), {
      started: true, variant: 'ruby', badges: db.rules.badges.map((b) => b.id), hms: db.rules.hms.map((h) => h.id), completedStages: db.story.stages.map((s) => s.id).filter((id) => !/^hn_(de|pg|mi|regi|soaring)/.test(id)), party: [pokemon.createMon(db, '252', 40)],
    }, o.over), 'hoenn');
    const log = { paid: 0, saved: 0, drawn: 0 };
    const api = { points: { balance: () => 50, spend: (n) => { log.paid += n; return true; } } };
    const closeModal = () => host.querySelector('.pk-modal-backdrop')?.remove();
    const ctx = {
      db, api, world: () => db.world, rs: () => rs, devOn: () => false, isBusy: () => false, screenTaken: () => false, persist: async () => { log.saved += 1; }, toast() {}, announce() {}, closeModal,
      openModal: (node) => { closeModal(); host.append(node); }, updateHeader() {}, renderCurrentView: () => { log.drawn += 1; }, stageUI: { stageEl: host.querySelector('.pk-stage') },
      priceOf: (key) => db.rules.pointCosts[key] ?? 0, payFor: (deed) => points.payThenDo(rs, api, deed), townHere: () => story.getTownForStage(db.world, rs.stageId),
    };
    const feature = module[o.make](ctx);
    window.__w = { rs, feature, log };
  }, { file, make, over });
}

test('화면: 유리 세공 가게는 모자란 재를 말해 주고, 만들면 바로 저장하며 포인트를 받지 않는다', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 780 });
  await bench(page, 'ui/soot_glass.mjs', 'createSootGlassFeature', { stageId: 'hn_rt113', bag: { 'soot-sack': 1 }, hoenn: { soot: 300 } });
  await page.evaluate(() => window.__w.feature.open());
  await expect(page.locator('.pk-soot-row')).toHaveCount(5);
  await page.locator('[data-pk-soot="red-flute"]').click();
  await expect(page.locator('[data-pk-fac-say]')).toContainText('200그램 있으면 빨강비드로를');
  await expect(page.locator('[data-pk-soot="yes"]')).toHaveCount(0);
  await page.locator('[data-pk-soot="blue-flute"]').click();
  await page.locator('[data-pk-soot="yes"]').click();
  await expect(page.locator('[data-pk-soot-got="blue-flute"]')).toHaveCount(1);
  await expect(page.locator('[data-pk-soot="blue-flute"]')).toHaveCount(0);
  expect(await page.evaluate(() => [window.__w.rs.bag['blue-flute'], window.__w.rs.hoenn.soot, window.__w.log.saved, window.__w.log.paid])).toEqual([1, 50, 1, 0]);
  await expectNoOverflow(page);
  await page.locator('[data-pk-close]').click();
  await expect(page.locator('.pk-modal')).toHaveCount(0);
});

test('화면: 창공은 첫 번 누르면 고르고 두 번째에 떠나며, 1 P 한 번으로 그 자리에 내린다', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 780 });
  await bench(page, 'ui/soaring.mjs', 'createSoaringFeature', { stageId: 'hn_tw_mossdeep', bag: { 'eon-flute': 1 } });
  expect(await page.evaluate(() => window.__w.feature.quick(window.__w.rs).map((b) => b.id))).toEqual(['soaring']);
  await page.evaluate(() => window.__w.feature.open());
  await expect(page.locator('.pk-sky-row')).toHaveCount(8);
  await page.locator('[data-pk-sky-kind="cave"]').click();
  await expect(page.locator('[data-pk-sky="go"]')).toBeDisabled();
  await page.locator('[data-pk-sky="s4"]').click();
  await expect(page.locator('[data-pk-sky="s4"]')).toHaveAttribute('aria-pressed', 'true');
  expect(await page.evaluate(() => [window.__w.rs.stageId, window.__w.log.paid])).toEqual(['hn_tw_mossdeep', 0]);
  await expectNoOverflow(page);
  await page.locator('[data-pk-sky="go"]').click();
  await expect(page.locator('.pk-modal')).toContainText('라티오스가 구름을 가르며 날아왔다!');
  expect(await page.evaluate(() => [window.__w.rs.stageId, window.__w.rs.hoenn.mirage, window.__w.log.paid, window.__w.log.saved])).toEqual(['hn_mi_cave', { kind: 'cave', spot: 's4' }, 1, 1]);
  await page.locator('[data-pk-sky="land"]').click();
  expect(await page.evaluate(() => window.__w.log.drawn)).toBe(1);
});
