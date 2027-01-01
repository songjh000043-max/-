/** Nobody walks in unannounced: people say who they are the first time, the scenes sit where the story needs them, old saves go on from the same line. */
import { test, expect } from '@playwright/test';
import { readFileSync, readdirSync } from 'node:fs';
import * as story from '../../public/v2/games/pokemon/engine/story.mjs';
import { PARTNERS } from '../../public/v2/games/pokemon/engine/frontier.mjs';
import { mustExtras, recordTrainerWin } from '../../public/v2/games/pokemon/engine/trainers.mjs';
import { journeyGuide } from '../../public/v2/games/pokemon/engine/guide.mjs';
import { createEmptyRegionState, normalizeRegionState, STORY_REV } from '../../public/v2/games/pokemon/engine/state.mjs';
import { createMon } from '../../public/v2/games/pokemon/engine/pokemon.mjs';

const ROOT = new URL('../../public/v2/games/pokemon/', import.meta.url);
const json = (name) => JSON.parse(readFileSync(new URL(`data/${name}.json`, ROOT)));
const db = { pokedex: json('pokedex'), moves: json('moves'), abilities: json('abilities'), items: json('items'), rules: json('rules'),
  story: json('sinnoh_story'), world: json('sinnoh_world'), mapInfo: json('sinnoh_map_info') };
const w = db.world;
const stage = (id) => story.getStage(db, id);
const chain = [];
for (let s = db.story.stages[0]; s; s = stage(s.nextStageId)) chain.push(s.id);
const ALL = { dialogueIdx: 100, afterDialogueIdx: 100, trainerIdx: 100, wildSteps: 100, bossDone: true, rivalDone: true, wildBossDone: true, rewardClaimed: true };

/** A save that finished everything up to `last` and stands on `stageId`. */
function save(last, stageId = last, over = {}) {
  const completedStages = chain.slice(0, chain.indexOf(last) + 1);
  const stages = completedStages.map(stage);
  return Object.assign(createEmptyRegionState('sinnoh'), {
    started: true, playerName: '재효', starterKey: '390', starterSlug: 'chimchar', party: [createMon(db, '392', 100)], stageId, completedStages,
    stageProgress: completedStages.includes(stageId) ? { ...ALL } : { dialogueIdx: 0 },
    badges: stages.filter((s) => s.unlockBadge != null).map((s) => String(s.unlockBadge)), hms: stages.map((s) => s.unlockHm).filter(Boolean),
    visitedFlyIds: [...new Set(['TWINLEAF_TOWN', ...stages.map((s) => s.unlockFly).filter(Boolean)])],
    championCleared: completedStages.includes('ch17_champion_cynthia'), ...over,
  });
}
const now = (rs) => story.getStageProgressSummary(db, rs);
const gates = (rs, from) => story.getStageGates(db, w, rs, from);
const gate = (rs, to, from) => gates(rs, from).find((g) => g.to === to);
const go = (rs, to) => story.travelThroughGate(db, w, rs, to);
const guide = (rs) => journeyGuide(db, rs, now(rs));
function read(rs) {
  const said = [];
  for (let s = now(rs); s.phase === 'dialogue' || s.phase === 'afterDialogue'; s = now(rs)) {
    said.push(`${s.lines[s.current].nameKo}: ${s.lines[s.current].text}`);
    story.advanceStage(db, rs, null, { world: w });
  }
  return said;
}

/** Everything said on a stage, in the order it is heard. */
function heard(s) {
  const out = [...s.dialogues];
  const scene = (id) => out.push(...(s.scenes?.[id] || []));
  ['names', 'rival', 'rivalWon', 'rivalLost'].forEach(scene);
  (s.trainers || []).forEach((_, i) => {
    scene(`trainer:${i}`);
    const p = s.partner;
    if (p && i >= p.fromTrainer && i <= p.toTrainer) out.push(...p.lines[i - p.fromTrainer].map((text) => ({ nameKo: p.nameKo, text })));
  });
  ['boss', 'wildBoss'].forEach(scene);
  return [...out, ...(s.afterDialogues || [])];
}

/** Who → where they are first met, and what is said within their first three lines (or right before). */
const FIRST = {
  마박사: ['ch01_rowan_intro', /내 이름은 마박사/], '{assistant}': ['ch01_starter_pick', /마박사님! .*가방/], 핸섬: ['ch02_jubilife', /국제경찰/],
  강석: ['ch02_oreburgh_mine', /관장/], 마스: ['ch03_valley_windworks', /갤럭시단 .*간부/], 플루토: ['ch03_valley_windworks', /나 플루토/], 모미: ['ch04_eterna_forest', /저는 모미/],
  유채: ['ch04_eterna_forest', /영원시티 체육관 관장/], 난천: ['ch04_eterna_gym', /나는 난천/], 쥬피터: ['ch04_galactic_eterna', /나 쥬피터/], 미루: ['ch05_wayward_cave', /길을 잃/],
  '클럽 회원 민채': ['ch05_hearthome_intro', /클럽 회원 민채/], 멜리사: ['ch05_hearthome_intro', /체육관 관장 멜리사/], 맥실러: ['ch06_route_210_215', /들판체육관의 맥실러/], 자두: ['ch06_veilstone_gym', /관장 자두/],
  '봉신마을 장로': ['ch08_celestic_town', /봉신마을 장로/], 동관: ['ch09_canalave_gym', /내 아들 강석/], 현이: ['ch09_iron_island', /나는 현이/], 새턴: ['ch10_lake_valor', /간부 「새턴」/],
  무청: ['ch11_snowpoint_gym', /무청/], 대엽: ['ch15_sunyshore_gym', /사천왕 중 한 명/], 전진: ['ch15_sunyshore_gym', /관장/], 규리: ['ch15_sunyshore_gym', /제 이름은 규리/],
  충호: ['ch17_e4_aaron', /사천왕 첫 번째, 충호/], 들국화: ['ch17_e4_bertha', /나는 들국화/], 오엽: ['ch17_e4_lucian', /사천왕, 오엽/], 오박사: ['pg_rowan_lab', /오박사라네/],
  종수: ['pg_fight_area', /아빠/], 맥: ['pg_fight_area', /난 맥이야/], 미정: ['pg_victory_road_marley', /나는 미정/],
};

test('이야기의 모든 인물은 처음 나오는 자리에서 누구인지 밝힌다', () => {
  // A side road met on the way counts where it sits; what opens after the ending comes after everything else.
  const order = [...db.story.stages].sort((a, b) => Number(a.id === 'pg_shaymin') - Number(b.id === 'pg_shaymin'));
  const met = {};
  for (const s of order) {
    const lines = heard(s);
    lines.forEach((l, i) => { if (l.nameKo) met[l.nameKo] ??= { id: s.id, near: lines.slice(Math.max(0, i - 1), i + 4).map((x) => `${x.nameKo}: ${x.text}`).join(' ') }; });
  }
  for (const [name, [id, says]] of Object.entries(FIRST)) {
    expect(met[name]?.id, name).toBe(id);
    expect(met[name].near, name).toMatch(says);
  }
  // A named face nobody listed above would walk in unannounced.
  const faces = /trainers\/(trainer_|leader_|elite_four_|commander_|champion_|galactic_boss|charon|looker|palmer|jasmine|oak|rowan)/;
  const all = new Set(db.story.stages.flatMap((s) => heard(s)).filter((l) => faces.test(l.sprite || '')).map((l) => l.nameKo));
  for (const name of all) expect(name === '태홍' || name.startsWith('수수께끼의') || name in FIRST, name).toBe(true);
});

test('함께 걷는 사람과 새 장면의 대사는 두 줄 안에 들어오고, 예전 이름은 어디에도 없다', () => {
  for (const s of db.story.stages.filter((x) => x.partner || ['ch14_home_lab', 'pg_home', 'pg_galactic_saturn'].includes(x.id))) {
    for (const l of heard(s)) for (const t of [l.text, ...(l.choices || []).flatMap((c) => c.reply.map((r) => r.text))]) expect(t.length, `${s.id}: ${t}`).toBeLessThanOrEqual(56);
  }
  const files = ['main.mjs', ...['engine', 'ui', 'data'].flatMap((d) => readdirSync(new URL(`${d}/`, ROOT)).filter((f) => /\.(mjs|json)$/.test(f)).map((f) => `${d}/${f}`))];
  // Lola of the Blackthorn Gym is really called 마리: a name of her own, not the old one of a partner.
  const LOLA = '"id":"ace_trainer_f_lola","nameKo":"마리"';
  // So is the Psychic of Green Path on Six Island (Jaclyn).
  const JACLYN = '"id":"psychic_jaclyn","nameKo":"마리"';
  // And the Lass of the Aspertia Gym (Serena). L-121: one exact exception with its reason, the check itself stays as strict.
  const SERENA = '"id":"lass_serena","nameKo":"마리"';
  // And Mummy is the real name of an ability.
  const MUMMY = '"slug":"mummy","nameKo":"미라"';
  for (const f of files) expect(readFileSync(new URL(f, ROOT), 'utf8').replace(LOLA, '').replace(JACLYN, '').replace(SERENA, '').replace(MUMMY, '').match(/.{0,20}(?:nameKo["']?: ?["']마리["']|「마리」|["'`「]미라["'`」]|["'`「\s]미라[!,:은는이가을를의와])/)?.[0], f).toBeUndefined();
  expect(Object.values(PARTNERS).map((p) => p.nameKo)).toEqual(['모미', '미루', '현이', '미정', '맥']);
  for (const p of Object.values(PARTNERS)) expect(stage(p.metStage).partner.nameKo).toBe(p.nameKo);
});

/** Wins every battle of the stage the save stands on, hearing everybody out. */
function win(rs) {
  const id = rs.stageId;
  for (let i = 0; i < 200 && !rs.completedStages.includes(id); i += 1) {
    if (read(rs).length) continue;
    const { phase, trainerIdx } = now(rs);
    rs.stageProgress.lastBattle = { kind: phase, outcome: 'win', stageId: id, trainerIdx };
    story.advanceStage(db, rs, null, { world: w });
  }
  expect(rs.completedStages).toContain(id);
}
const play = (rs, id) => {
  expect(go(rs, id), id).toMatchObject({ ok: true });
  win(rs);
};

/** Whoever stands on a road in between is beaten. */
const beatHere = (rs) => mustExtras(stage(rs.stageId)).forEach((t) => recordTrainerWin(rs, t));

test('미혹의동굴: 소문만 듣고 지나쳐도 천관산으로 갈 수 있고, 찾아 들어가면 미루를 만난다', () => {
  const told = stage('ch04_galactic_eterna').afterDialogues.map((l) => l.text).join(' ');
  expect(told).toMatch(/사이클링로드 아래에는.*동굴이 하나 숨어 있다네.*아이 목소리/);
  expect(told).not.toContain('미혹의동굴');
  const rs = save('ch04_galactic_eterna');
  expect(go(rs, 'ch04_eterna_gym').ok).toBe(true);
  play(rs, 'ch05_cycling_road');
  expect(go(rs, 'rt_route_206').ok).toBe(true);
  // Nothing names the cave until it is found, and the story does not wait for it.
  expect(guide(rs)).not.toMatch(/동굴|아이/);
  expect(gate(rs, 'ch05_wayward_cave')).toBeUndefined();
  const early = structuredClone(rs);
  beatHere(early);
  expect(go(early, 'ch05_route_206_207').ok).toBe(true);
  win(early);
  expect(early.completedStages).toContain('ch05_route_206_207');
  expect(gate(early, 'rt_mt_coronet_1f')).toMatchObject({ unlocked: true, isStoryNext: true });
  expect(story.findPlace(rs, 'ch05_wayward_cave')).toBe(true);
  // Found or not: the road holds the player as any other until its trainers are beaten.
  for (const to of ['ch05_wayward_cave', 'ch05_route_206_207']) expect(gate(rs, to), to).toMatchObject({ unlocked: false, lockReasonKo: '트레이너를 모두 이기면 열려요' });
  beatHere(rs);
  expect(gate(rs, 'ch05_wayward_cave')).toMatchObject({ labelKo: '미혹의동굴', unlocked: true, isStoryNext: false });
  expect(go(rs, 'ch05_wayward_cave').ok).toBe(true);
  expect(read(rs).slice(0, 3).join()).toMatch(/거기 누구 없어요.*미루:/);
  win(rs);
  expect(go(rs, 'rt_route_206').ok).toBe(true);
  // The cave stays there to be visited, and Route 207 beyond holds the player as any other road.
  expect(gate(rs, 'ch05_wayward_cave')).toMatchObject({ labelKo: '미혹의동굴', unlocked: true });
  expect(go(rs, 'ch05_route_206_207').ok).toBe(true);
  expect(gate(rs, 'rt_mt_coronet_1f')).toMatchObject({ unlocked: false, lockReasonKo: '트레이너를 모두 이기면 열려요' });
  win(rs);
  expect(rs.bag).toMatchObject({ 'vs-seeker': 1, 'dowsing-machine': 1 });
  expect(gate(rs, 'rt_mt_coronet_1f')).toMatchObject({ unlocked: true, isStoryNext: true });
});

test('천관산 1층: 태홍의 말을 듣기 전에는 208번도로로 나갈 수 없다', () => {
  const rs = save('ch05_route_206_207');
  expect(go(rs, 'rt_mt_coronet_1f').ok).toBe(true);
  const heardSoFar = [];
  while (now(rs).phase === 'dialogue') {
    expect(gate(rs, 'rt_route_208')).toMatchObject({ unlocked: false, lockReasonKo: '이곳 이야기를 들으면 열려요' });
    expect(go(rs, 'rt_route_208').ok).toBe(false);
    heardSoFar.push(now(rs).lines[now(rs).current].nameKo);
    story.advanceStage(db, rs, null, { world: w });
  }
  expect(heardSoFar.filter((n) => n === '태홍').length).toBeGreaterThanOrEqual(5);
  expect(gate(rs, 'rt_route_208')).toMatchObject({ unlocked: true, isStoryNext: true });
  // Walking out half-way and back, or flying off, does not skip it.
  const half = save('ch05_route_206_207');
  go(half, 'rt_mt_coronet_1f');
  story.advanceStage(db, half, null, { world: w });
  expect(go(half, 'ch05_route_206_207').ok).toBe(true);
  expect(go(half, 'rt_mt_coronet_1f').ok).toBe(true);
  expect(now(half)).toMatchObject({ phase: 'dialogue', current: 1 });
  expect(go(half, 'rt_route_208').ok).toBe(false);
  // Nothing else leads to Route 208 or Hearthome before the story got there.
  const reached = new Set();
  const free = save('ch05_route_206_207');
  const queue = ['ch05_route_206_207', ...free.visitedFlyIds.map((id) => story.flyHubStage(db, w, { ...free, currentFlyId: id })?.id).filter(Boolean)];
  for (const id of queue) {
    if (reached.has(id) || id === 'rt_mt_coronet_1f') continue;
    reached.add(id);
    queue.push(...gates({ ...free, stageId: id, stageProgress: { dialogueIdx: 0 } }, id).filter((g) => g.unlocked).map((g) => g.to));
  }
  expect([...reached].filter((id) => ['rt_route_208', 'ch05_hearthome_intro', 'ch05_hearthome_gym'].includes(id))).toEqual([]);
});

test('깨어진세계에서 돌아오면 잔모래마을 연구소에 들러야 222번도로가 열린다', () => {
  const rs = save('ch14_distortion_giratina');
  expect(stage('ch14_distortion_giratina').afterDialogues.at(-2).text).toMatch(/잔모래마을 연구소/);
  expect(rs.stageId).toBe('ch14_distortion_giratina');
  expect(guide(rs)).toMatch(/잔모래마을/);
  expect(gate(rs, 'ch15_route_222', 'rt_valor_lakefront')).toMatchObject({ unlocked: false, lockReasonKo: '잔모래마을 연구소에 다녀오면 열려요' });
  rs.stageId = 'ch01_sandgem_lab';
  expect(go(rs, 'ch14_home_lab').ok).toBe(true);
  const said = read(rs);
  for (const name of ['{assistant}', '엄마', '마박사']) expect(said.some((l) => l.startsWith(`${name}:`)), name).toBe(true);
  while (!rs.completedStages.includes('ch14_home_lab')) story.advanceStage(db, rs, null, { world: w });
  expect(gate(rs, 'ch15_route_222', 'rt_valor_lakefront')).toMatchObject({ unlocked: true });
  expect(gate(rs, 'ch14_home_lab', 'ch01_sandgem_lab')).toBeUndefined();
});

test('엔딩 뒤: 집에서 엄마를 만나고, 연구소로 간다', () => {
  expect(chain.slice(chain.indexOf('ch17_champion_cynthia'), chain.indexOf('pg_rowan_lab') + 1)).toEqual(['ch17_champion_cynthia', 'pg_home', 'pg_rowan_lab']);
  const rs = save('ch17_champion_cynthia', 'ch01_sandgem_lab');
  expect(gate(rs, 'pg_rowan_lab')).toBeUndefined();
  expect(gates(rs, 'ch01_starter_pick').filter((g) => g.labelKo === '떡잎마을').map((g) => g.to)).toEqual(['pg_home']);
  const home = save('pg_home', 'ch01_sandgem_lab');
  expect(gate(home, 'pg_rowan_lab')).toMatchObject({ unlocked: true, isStoryNext: true });
  expect(gates(home, 'ch01_starter_pick').filter((g) => g.labelKo === '떡잎마을').map((g) => g.to)).toEqual(['ch01_rowan_intro']);
});

test('갤럭시단 본부의 새턴: 하드마운틴을 마친 뒤 장막시티와 타운맵에서 찾아갈 수 있다', () => {
  const before = save('pg_fight_area', 'ch06_veilstone_gym');
  expect(gate(before, 'pg_galactic_saturn')).toBeUndefined();
  const rs = save('pg_stark_mountain', 'ch06_veilstone_gym');
  expect(gate(rs, 'pg_galactic_saturn')).toMatchObject({ labelKo: '갤럭시단 본부 · 새턴의 방', unlocked: true, lead: true });
  expect(story.getLegendLeads(db, w, rs).find((l) => l.stageId === 'pg_galactic_saturn')).toMatchObject({ state: 'open', mapId: 'VEILSTONE_CITY' });
  const flown = save('pg_stark_mountain', 'ch02_jubilife', { currentFlyId: 'VEILSTONE_CITY' });
  expect(go(flown, 'pg_galactic_saturn').ok).toBe(true);
  expect(read(flown).join()).toMatch(/새턴: .*갈 곳 없는 단원들/);
  expect(gates(flown).filter((g) => g.unlocked).map((g) => g.labelKo)).toContain('214번도로');
});

test('224번도로는 챔피언로드 안쪽을 미정과 함께 지나서 나온다', () => {
  const inner = 'pg_victory_road_marley';
  const rs = save('ch17_champion_cynthia', 'ch16_victory_road');
  for (const from of ['ch16_victory_road', 'ch17_e4_aaron', 'ch17_champion_cynthia']) {
    expect(gate(rs, 'bz_route_224', from), from).toBeUndefined();
    expect(gate(rs, inner, from), from).toMatchObject({ labelKo: '챔피언로드 안쪽', unlocked: true });
    expect(gate({ ...rs, completedStages: [...rs.completedStages, inner] }, 'bz_route_224', from), from).toMatchObject({ unlocked: true });
  }
  expect(gate(save('ch16_victory_road'), inner)).toMatchObject({ unlocked: false, lockReasonKo: '챔피언이 되면 열려요' });
  expect(go(rs, inner).ok).toBe(true);
  expect(gate(rs, 'bz_route_224')).toMatchObject({ unlocked: false });
  expect(read(rs).join()).toMatch(/나는 미정.*비석/);
});

test('하드마운틴 소문은 맥이 기다리는 227번도로로 먼저 이끈다', () => {
  const rs = save('pg_fight_area', 'ch02_jubilife');
  expect(story.travelToLead(db, w, rs, 'pg_stark_mountain')).toMatchObject({ ok: true, to: 'bz_route_227' });
  expect(read(rs).join()).toMatch(/맥: .*하드마운틴/);
  expect(go(rs, 'ch02_jubilife').ok).toBe(false);
  rs.stageProgressMemo.bz_route_227 = { dialogueIdx: 100 };
  rs.stageId = 'ch02_jubilife';
  expect(story.travelToLead(db, w, rs, 'pg_stark_mountain')).toMatchObject({ ok: true, to: 'pg_stark_mountain' });
});

const rev7 = (stageId, stageProgress, over = {}) => normalizeRegionState({ ...save(chain[Math.max(0, chain.indexOf(stageId) - 1)] || 'pg_cynthia_rematch', stageId, over), storyRev: 7, stageProgress });

test('예전 저장: 읽던 줄에서 그대로 이어지고, 다 들은 이야기는 다시 나오지 않는다', () => {
  // [place, list, line it stood on, how that line starts]
  for (const [id, key, idx, starts] of [
    ['ch04_eterna_gym', 'dialogueIdx', 7, '난천'], ['ch05_hearthome_intro', 'dialogueIdx', 3, ''], ['ch08_celestic_town', 'dialogueIdx', 5, ''],
    ['pg_fight_area', 'dialogueIdx', 1, '용식'], ['ch04_galactic_eterna', 'afterDialogueIdx', 8, '난천'], ['ch15_sunyshore_gym', 'afterDialogueIdx', 9, ''],
  ]) {
    const list = key === 'dialogueIdx' ? 'dialogues' : 'afterDialogues';
    const old = rev7(id, { ...(key === 'dialogueIdx' ? {} : ALL), [key]: idx });
    expect(old.storyRev).toBe(STORY_REV);
    const line = stage(id)[list][old.stageProgress[key]];
    expect(line, `${id} ${idx}`).toBeTruthy();
    if (starts) expect(story.formatStoryText(line.nameKo, old, db), `${id} ${idx}`).toBe(starts);
    expect(old.stageProgress[key], id).toBeGreaterThanOrEqual(idx);
    // Loading it again changes nothing.
    expect(normalizeRegionState(old).stageProgress[key]).toBe(old.stageProgress[key]);
  }
  // The gym already entered stays entered.
  const inside = rev7('ch04_eterna_gym', { dialogueIdx: 12, enteredAt: 10, trainerIdx: 0 });
  expect(inside.stageProgress).toMatchObject({ dialogueIdx: 16, enteredAt: 14 });
  expect(now(inside).phase).not.toBe('visit');
  // Everything heard, a battle ahead: the longer talk does not come back.
  for (const [id, len] of [['ch04_eterna_forest', 8], ['ch09_iron_island', 6], ['bz_route_227', 4], ['rt_mt_coronet_1f', 1]]) {
    const rs = rev7(id, { dialogueIdx: len, trainerIdx: 1 }, { completedStages: chain.slice(0, chain.indexOf('ch05_route_206_207') + 1).filter((x) => x !== id) });
    expect(now(rs).lines === stage(id).dialogues, id).toBe(false);
  }
});

test('예전 저장(rev 7·8): 함께 걷던 곳에서 배틀 중이었다면 그 배틀이 그대로이고, 이기면 그 사람이 말을 건다', () => {
  for (const s of db.story.stages.filter((x) => x.partner && !['ch05_wayward_cave', 'pg_victory_road_marley'].includes(x.id))) {
    for (const rev of [7, 8]) {
      for (let idx = 0; idx < s.partner.toTrainer; idx += 1) {
        const raw = { ...rev7(s.id, {}), storyRev: rev, stageProgress: { dialogueIdx: 8, trainerIdx: idx, wildSteps: 99, scenes: { 'trainer:4': 4 } } };
        raw.activeBattle = { kind: 'trainer', stageId: s.id, trainerIdx: idx, outcome: null };
        const rs = normalizeRegionState(raw);
        const name = `${s.id} rev${rev} ${idx}`;
        expect(rs, name).toMatchObject({ storyRev: STORY_REV, stageId: s.id, activeBattle: raw.activeBattle, stageProgress: { trainerIdx: idx } });
        rs.activeBattle = null;
        rs.stageProgress.lastBattle = { kind: 'trainer', outcome: 'win', stageId: s.id, trainerIdx: idx };
        story.advanceStage(db, rs, null, { world: w });
        expect(now(rs), name).toMatchObject({ phase: 'dialogue', scene: `partner:${idx + 1}` });
      }
    }
  }
});

test('지금 저장: 어느 곳 어느 줄에서 저장해도 불러온 뒤 그 줄 그대로다', () => {
  for (const [i, id] of chain.entries()) {
    const s = stage(id);
    for (const [list, at] of [['dialogues', (n) => ({ dialogueIdx: n })], ['afterDialogues', (n) => ({ ...ALL, afterDialogueIdx: n })]]) {
      for (let n = 0; n <= (s[list] || []).length; n += 1) {
        const rs = { ...save(chain[i - 1] || id, id), storyRev: STORY_REV };
        rs.completedStages = rs.completedStages.filter((x) => x !== id);
        rs.stageProgress = { ...createEmptyRegionState('sinnoh').stageProgress, ...rs.stageProgress, ...at(n) };
        const back = normalizeRegionState(rs);
        expect([back.stageId, back.stageProgress, back.stageProgressMemo, back.completedStages], `${id} ${list} ${n}`)
          .toEqual([rs.stageId, rs.stageProgress, rs.stageProgressMemo, rs.completedStages]);
      }
    }
  }
});

test('예전 저장: 새로 생긴 곳을 이미 지났다면 지나온 것으로 치고, 어디에도 갇히지 않는다', () => {
  const none = (rs, drop) => ({ ...rs, storyRev: 7, completedStages: rs.completedStages.filter((id) => !drop.includes(id)) });
  const NEW = ['ch05_cycling_road', 'ch05_wayward_cave', 'ch14_home_lab', 'pg_home', 'pg_victory_road_marley'];
  for (const id of chain.slice(5)) {
    const rs = normalizeRegionState(none(save(id), NEW));
    // Past a joined place: it counts as done. Right in front of it: it is the next stop.
    for (const [place, next] of [['ch05_cycling_road', 'ch05_route_206_207'], ['ch14_home_lab', 'ch15_route_222'], ['pg_home', 'pg_rowan_lab']]) {
      if (rs.completedStages.includes(next)) expect(rs.completedStages, `${id} ${place}`).toContain(place);
    }
    if (stage(id).type === 'league' || chain.indexOf(id) >= chain.indexOf('pg_fight_area') || NEW.includes(id)) continue;
    expect(gates(rs).some((g) => g.unlocked), id).toBe(true);
    expect(gates(rs).some((g) => g.isStoryNext), id).toBe(true);
  }
  const beyond = normalizeRegionState(none(save('pg_fight_area', 'bz_route_224', { stageProgress: { dialogueIdx: 1 } }), NEW));
  expect(beyond.completedStages).toContain('pg_victory_road_marley');
  const coast = normalizeRegionState(none(save('pg_fight_area', 'ch16_victory_road'), NEW));
  expect(coast.completedStages).not.toContain('pg_victory_road_marley');
});

const SCENES = [
  ['mira', 'ch05_wayward_cave', { dialogueIdx: 4 }, '같이 가 주면'], ['cyrus', 'rt_mt_coronet_1f', { dialogueIdx: 2 }, '새로 태어난 세계'], ['reunion', 'ch14_home_lab', { dialogueIdx: 1 }, '가만있을 수가'],
  ['home', 'pg_home', { dialogueIdx: 0 }, '챔피언이라니'], ['saturn', 'pg_galactic_saturn', { dialogueIdx: 2 }, '갈 곳 없는'], ['marley', 'pg_victory_road_marley', { dialogueIdx: 1 }, '나는 미정'],
];
for (const [label, size] of [['1280', { width: 1280, height: 800 }], ['420', { width: 420, height: 800 }], ['390', { width: 390, height: 844 }], ['320', { width: 320, height: 640 }]]) {
  test(`화면(${label}): 새 장면이 넘치지 않고 말하는 사람이 보인다`, async ({ page }) => {
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    page.on('response', (r) => { if (r.status() >= 400 && !r.url().endsWith('favicon.ico')) errors.push(`${r.status()} ${r.url()}`); });
    await page.setViewportSize(size);
    await page.goto(`http://127.0.0.1:${process.env.PK_PORT || '4173'}/v2/games/pokemon/data/regions.json`);
    await page.addStyleTag({ url: '/v2/style.css' });
    await page.evaluate(async () => {
      window.__pkFastAnim = true;
      document.body.innerHTML = '<div class="game-host"></div><div id="toast" hidden></div>';
      const { mount } = await import('/v2/games/pokemon/main.mjs');
      await mount(document.querySelector('.game-host'), { isAdmin: false, toast() {}, points: { balance: () => 0, spend: () => false, onChange: () => () => {} } });
    });
    const host = page.locator('.game-host');
    for (const [name, id, stageProgress, text] of SCENES) {
      const rs = save(id.startsWith('pg_') ? 'pg_stark_mountain' : 'ch05_route_206_207', id, { stageProgress });
      rs.completedStages = rs.completedStages.filter((x) => x !== id);
      await page.evaluate(async (over) => {
        const s = window.__pkDebug.getState();
        s.currentRegion = 'sinnoh';
        s.regions.sinnoh = over;
        await window.__pkDebug.setState(s);
      }, rs);
      await expect(host, name).toContainText(text);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), name).toBe(true);
      if (process.env.PK_SHOTS_DIR) await page.screenshot({ path: `${process.env.PK_SHOTS_DIR}/meet-${name}-${label}.png` });
    }
    // No honey tree grows inside the cave, though it is under Route 206.
    const cave = save('ch05_hearthome_intro', 'ch05_wayward_cave', { stageProgress: { dialogueIdx: 99, trainerIdx: 1, scenes: { 'partner:1': 9 }, wildNeed: 3, wildSteps: 0 } });
    cave.completedStages = cave.completedStages.filter((x) => x !== 'ch05_wayward_cave');
    await page.evaluate(async (over) => {
      const s = window.__pkDebug.getState();
      s.regions.sinnoh = over;
      await window.__pkDebug.setState(s);
    }, cave);
    await expect(host.getByRole('button', { name: /모험하기/ })).toBeVisible();
    await expect(host).not.toContainText('꿀나무');
    expect(errors).toEqual([]);
  });
}
