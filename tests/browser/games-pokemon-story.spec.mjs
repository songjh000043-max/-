/** Platinum story layout: order of the Team Galactic scenes, teams, gates, and saves from the layout before it. */
import { test, expect } from '@playwright/test';
import { existsSync, readFileSync } from 'node:fs';
import * as story from '../../public/v2/games/pokemon/engine/story.mjs';
import { STORY_REV, normalizeRegionState } from '../../public/v2/games/pokemon/engine/state.mjs';
import { createMon } from '../../public/v2/games/pokemon/engine/pokemon.mjs';
import { createBattle } from '../../public/v2/games/pokemon/engine/battle.mjs';
import { machineCatalog } from '../../public/v2/games/pokemon/engine/machines.mjs';

const ROOT = new URL('../../public/v2/games/pokemon/', import.meta.url);
const json = (name) => JSON.parse(readFileSync(new URL(`data/${name}.json`, ROOT)));
const db = { pokedex: json('pokedex'), moves: json('moves'), abilities: json('abilities'), items: json('items'), rules: json('rules'), story: json('sinnoh_story') };
const w = db.world = json('sinnoh_world');
const stage = (id) => story.getStage(db, id);
const chain = [];
for (let s = db.story.stages[0]; s; s = stage(s.nextStageId)) chain.push(s.id);
const upTo = (id) => chain.slice(0, chain.indexOf(id) + 1);
const party = (key = '392', level = 60) => [createMon(db, key, level)];
/** A save from before (rev 3), standing in `stageId` with everything before it done. */
const old = (stageId, stageProgress = {}, extra = {}) => normalizeRegionState({
  started: true, storyRev: 3, starterSlug: 'chimchar', stageId, stageProgress, party: party(),
  completedStages: chain.slice(0, chain.indexOf(stageId)).filter((id) => !NEW.includes(id)), ...extra,
});
const HOME = ['ch01_home_rest', 'ch01_home_farewell']; // rev 5
const NEW = [...HOME, 'ch03_jubilife_galactic', 'ch06_veilstone_galactic', 'ch07_pastoria_galactic', 'ch08_celestic_town', 'pg_survival_rival'];
const team = (t) => t.party.map((p) => `${p.key}@${p.level}`).join(' ');
const gate = (rs, to, from) => story.getStageGates(db, w, rs, from).find((g) => g.to === to);
/** Plays a stage to its end without fighting: every step is a win. */
const play = (rs) => {
  const id = rs.stageId;
  for (let i = 0; i < 200 && !rs.completedStages.includes(id); i += 1) {
    if (story.getStageProgressSummary(db, rs).phase === 'visit') rs.stageProgress.enteredAt = rs.stageProgress.dialogueIdx;
    delete rs.stageProgress.outsideGym;
    if (story.answerStoryAsk(db, rs, '').ok) continue;
    story.advanceStage(db, rs, null, { world: w });
  }
};

test('이야기 순서: 갤럭시단 장면이 원작 자리에 있고 예전 단계 이름은 모두 남아 있다', () => {
  expect(chain.slice(7, 14)).toEqual(['ch02_jubilife', 'ch02_route_203', 'ch02_oreburgh_city', 'ch02_oreburgh_mine', 'ch02_oreburgh_gym', 'ch03_jubilife_galactic', 'ch03_route_204']);
  for (const [a, b] of [['ch06_veilstone_gym', 'ch06_veilstone_galactic'], ['ch07_pastoria_gym', 'ch07_pastoria_galactic'], ['ch07_pastoria_galactic', 'ch08_celestic_town'],
    ['ch08_celestic_town', 'ch08_celestic_ruins'], ['pg_stark_mountain', 'pg_survival_rival'], ['pg_survival_rival', 'pg_cynthia_rematch']]) expect(stage(a).nextStageId, a).toBe(b);
  for (const id of NEW) {
    expect(w.stageToMapId[id], id).toBeTruthy();
    expect(existsSync(new URL(`assets/${stage(id).bg}`, ROOT)), id).toBe(true);
  }
  expect(db.story.stages).toHaveLength(92 + NEW.length + 3 + 5 + 3 + 4 + 1); // 오박사의 숙소와 레지 유적 세 곳 + 219·220·221번도로 + 꽃향기마을, 신수마을 (rev 7), 골짜기발전소 앞 (rev 8), 미혹의동굴 등 다섯 곳 (rev 9), 사이클링로드 (rev 10)
  const city = stage('ch02_jubilife');
  expect(JSON.stringify(city)).not.toContain('갤럭시단');
  expect(city.trainers).toEqual([]);
  expect(city.rewardItems).toEqual([{ slug: 'potion', qty: 5 }, { slug: 'poke-ball', qty: 10 }, { slug: 'town-map', qty: 1 }, { slug: 'old-rod', qty: 1 }]);
});

test('장면의 자리: 이야기 도중에 배경이 말없이 바뀌지 않고, 한곳에 같은 사람이 둘 서 있지 않다', () => {
  const FIELDS = ['bg', 'enemyGround', 'playerGround'];
  const jumps = [];
  for (const s of db.story.stages) {
    const place = (line) => FIELDS.map((f) => line[f] || s[f]).join(' ');
    for (const [name, lines] of [['dialogues', s.dialogues], ['afterDialogues', s.afterDialogues], ...Object.entries(s.scenes || {})]) {
      if (!Array.isArray(lines)) continue;
      // A line without its own `bg` falls back to the stage's. A new place needs a scene card, or the narrator taking us there.
      lines.forEach((line, i) => { if (i && place(line) !== place(lines[i - 1]) && !line.sceneCut && line.nameKo) jumps.push(`${s.id} ${name} ${i}: ${line.nameKo}`); });
    }
    const names = [...(s.trainers || []), ...(s.extraTrainers || [])].filter((t) => t.titleKo).map((t) => `${t.titleKo} ${t.nameKo}`);
    expect(new Set(names).size, `${s.id} ${names}`).toBe(names.length);
  }
  expect(jumps).toEqual([]);
});

test('이야기 속 포켓몬: 관장은 먼저 내보낼 포켓몬만 부르고, 진화한 뒤의 파트너를 첫 모습 이름으로 부르지 않는다', () => {
  for (const s of db.story.stages.filter((x) => x.boss?.intro)) {
    const names = s.boss.party.map((p) => db.pokedex.species[p.key].nameKo);
    const called = names.find((name) => new RegExp(`${name}(?:!|, )`).test(s.boss.intro));
    if (called) expect(called, `${s.id}: ${s.boss.intro}`).toBe(names[0]);
  }
  const late = db.story.stages.slice(db.story.stages.findIndex((s) => s.id === 'ch04_eterna_gym'));
  expect(late.length).toBeGreaterThan(80);
  const lines = JSON.stringify(late).match(/"(?:text|label)":"[^"]*\{(?:starter|rivalStarter)\}[^"]*"/g) || [];
  expect(lines.filter((line) => !line.includes('201번도로'))).toEqual([]); // the day they first met may keep its name
});

test('원작 팀: 갤럭시단·체육관·라이벌·챔피언의 포켓몬과 레벨', () => {
  const teams = (id) => stage(id).trainers.map(team);
  expect(teams('ch03_jubilife_galactic')).toEqual(['434@11', '431@11']);
  expect(teams('ch06_veilstone_galactic')).toEqual(['41@24 434@26', '41@24 453@26']);
  expect(teams('ch07_pastoria_galactic')).toEqual(['453@31']);
  expect(teams('ch08_celestic_town')).toEqual(['228@32 42@30']);
  expect(teams('pg_fight_area')).toEqual(['405@56 135@56 466@58', '229@56 136@56 467@58']);
  expect(team(stage('pg_survival_rival').starterRival.turtwig)).toBe('398@61 419@59 214@61 407@59 143@63 392@65');
  expect(teams('ch13_spear_pillar').at(-1)).toBe('436@44 42@44 432@46');
  expect(stage('ch06_veilstone_gym').boss.party.map((p) => p.heldItem)).toEqual([undefined, undefined, undefined]);
  expect(stage('ch07_pastoria_gym').boss.party.at(-1).heldItem).toBe('sitrus-berry');
});

test('모든 트레이너와 배틀을 시작할 수 있고, 기술·도구·그림이 실제로 있다', () => {
  const known = { ...db.pokedex.trainerSpecies, ...db.pokedex.species };
  for (const s of db.story.stages) {
    for (const t of [...(s.trainers || []), ...(s.boss ? [s.boss] : []), ...Object.values(s.starterRival || {})]) {
      const at = `${s.id} ${t.id}`;
      expect(t.nameKo && t.prizeMult > 0, at).toBeTruthy();
      expect(existsSync(new URL(`assets/${t.sprite}`, ROOT)), at).toBe(true);
      for (const item of t.healItems || []) expect(db.items[item], `${at} ${item}`).toBeTruthy();
      for (const p of t.party) {
        expect(known[p.key], `${at} ${p.key}`).toBeTruthy();
        if (p.heldItem) expect(db.items[p.heldItem], `${at} ${p.heldItem}`).toBeTruthy();
        for (const m of p.moves || []) expect(db.moves[m]?.nameKo, `${at} ${m}`).toBeTruthy();
      }
      const battle = createBattle(db, { kind: 'trainer', regionState: { party: party() }, enemyTrainer: t });
      expect(battle.enemySide.team.map((m) => `${m.key}@${m.level}`).join(' '), at).toBe(team(t));
      for (const m of battle.enemySide.team) expect(m.moves.length, `${at} ${m.key}`).toBeGreaterThan(0);
    }
  }
  // Trainer-only species never join the Pokédex.
  for (const key of Object.keys(db.pokedex.trainerSpecies)) expect(db.pokedex.species[key], key).toBeUndefined();
});

test('게이트: 갤럭시단을 물리쳐야 다음 길이 열리고, 끝난 장면은 길에서 사라진다', () => {
  const at = (last, id) => normalizeRegionState({ started: true, storyRev: STORY_REV, stageId: id, party: party(), badges: db.rules.badges.slice(0, 4).map((b) => b.id),
    completedStages: upTo(last), stageProgress: { dialogueIdx: 999, afterDialogueIdx: 999, trainerIdx: 999, bossDone: true, rivalDone: true } });
  expect(gate(at('ch02_jubilife', 'ch02_jubilife'), 'ch03_jubilife_galactic')).toBeUndefined();
  const back = at('ch02_oreburgh_gym', 'ch02_jubilife');
  expect(gate(back, 'ch03_jubilife_galactic')).toMatchObject({ unlocked: true, isStoryNext: true });
  expect(gate(back, 'ch03_route_204')).toBeUndefined();
  const free = at('ch03_jubilife_galactic', 'ch02_jubilife');
  expect(gate(free, 'ch03_jubilife_galactic')).toBeUndefined();
  expect(gate(free, 'ch03_route_204')).toMatchObject({ unlocked: true });
  expect(gate(at('ch06_veilstone_gym', 'ch06_veilstone_gym'), 'ch07_route_214_213')).toMatchObject({ unlocked: false, lockReasonKo: '갤럭시단 창고에 다녀오면 열려요' });
  expect(gate(at('ch06_veilstone_galactic', 'ch06_veilstone_gym'), 'ch07_route_214_213')).toMatchObject({ unlocked: true });
  expect(gate(at('ch07_pastoria_rival', 'ch07_pastoria_rival'), 'ch07_pastoria_gym')).toMatchObject({ unlocked: true, isStoryNext: true });
  // Finished in the streets: the screen is the town's own, so its real exits stand there, not a door into the same town.
  for (const [id, town, exits] of [['ch03_jubilife_galactic', 'ch02_jubilife', ['ch03_route_204', 'ch02_route_203', 'ch01_route_202', 'ch09_route_218_canalave']],
    ['ch06_veilstone_galactic', 'ch06_veilstone_gym', ['ch07_route_214_213', 'ch12_galactic_cyrus', 'ch06_route_210_215']],
    ['ch07_pastoria_galactic', 'ch07_pastoria_gym', ['ch07_route_214_213', 'rt_route_212', 'side_great_marsh']]]) {
    const done = at(id, id);
    expect(story.getStageGates(db, w, done).map((g) => g.to), id).toEqual(exits);
    const last = story.getStageGates(db, w, done).filter((g) => g.unlocked).at(-1);
    expect(story.travelThroughGate(db, w, done, last.to).ok, id).toBe(true);
    expect(done.stageId).toBe(last.to);
    const busy = at(id, id);
    busy.completedStages = busy.completedStages.filter((x) => x !== id);
    busy.stageProgress = { dialogueIdx: 0, trainerIdx: 0 };
    expect(gate(busy, town), id).toMatchObject({ unlocked: true });
  }
  expect(gate(at('ch07_pastoria_gym', 'ch06_route_210_215'), 'ch08_celestic_town')).toMatchObject({ unlocked: false });
  expect(gate(at('pg_stark_mountain', 'bz_survival_area'), 'pg_survival_rival')).toMatchObject({ unlocked: true });
});

test('보상: 관장은 기술머신을, 갤럭시단 창고는 공중날기를 준다', () => {
  const rs = normalizeRegionState({ started: true, storyRev: STORY_REV, stageId: 'ch06_veilstone_gym', party: party(), completedStages: upTo('ch06_route_210_215') });
  play(rs);
  expect(rs.bag['tm-drain-punch']).toBe(1);
  expect(rs.hms).not.toContain('fly');
  expect(story.travelThroughGate(db, w, rs, 'ch06_veilstone_galactic').ok).toBe(true);
  play(rs);
  expect(rs.hms).toContain('fly');
  for (const id of chain.filter((x) => stage(x).type === 'gym')) {
    const tm = stage(id).rewardItems.find((r) => r.slug.startsWith('tm-'));
    expect(machineCatalog(db).has(tm.slug.slice(3)), id).toBe(true);
  }
});

test('예전 저장: 어느 장면에 서 있었든 끝까지 갈 수 있고, 지나온 장면을 다시 시키지 않는다', () => {
  // First Jubilife visit, already in the grunt scene: the visit ends, the grunts come later.
  const quiz = old('ch02_jubilife', { dialogueIdx: 22 }, { activeBattle: null });
  expect(quiz).toMatchObject({ stageId: 'ch02_jubilife', stageProgress: { dialogueIdx: 16, afterDialogueIdx: 0 } });
  play(quiz);
  expect(quiz.completedStages).toContain('ch02_jubilife');
  expect(quiz.bag).toMatchObject({ potion: 5, 'poke-ball': 10 });
  expect(old('ch02_jubilife', { dialogueIdx: 25 }, { activeBattle: { kind: 'trainer', stageId: 'ch02_jubilife' } }).activeBattle).toBeNull();
  // Between the first badge and Route 204: the scene is still ahead. On Route 204 or later: it is over.
  expect(old('ch02_oreburgh_gym').completedStages).not.toContain('ch03_jubilife_galactic');
  expect(old('ch03_route_204', { dialogueIdx: 1 }, { metTrainers: { ch02_jubilife: [0] } })).toMatchObject({ metTrainers: { ch03_jubilife_galactic: [0] } });
  for (const id of ['ch03_route_204', 'ch04_eterna_gym', 'ch10_lake_valor', 'ch17_champion_cynthia']) expect(old(id).completedStages, id).toContain('ch03_jubilife_galactic');
  // The second half of the two gym endings continues from the same line.
  const veil = old('ch06_veilstone_gym', { dialogueIdx: 8, trainerIdx: 2, bossDone: true, afterDialogueIdx: 15 });
  expect(veil).toMatchObject({ stageProgress: { afterDialogueIdx: 4 }, stageProgressMemo: { ch06_veilstone_galactic: { trainerIdx: 2, afterDialogueIdx: 2 } } });
  const past = old('ch07_pastoria_gym', { dialogueIdx: 8, trainerIdx: 2, bossDone: true, afterDialogueIdx: 21 });
  expect(past.stageProgressMemo.ch07_pastoria_galactic).toEqual({ dialogueIdx: 100, trainerIdx: 1, afterDialogueIdx: 2 }); // 100 = all heard (rev 9)
  play(past);
  expect(story.travelThroughGate(db, w, past, 'ch07_pastoria_galactic').ok).toBe(true);
  expect(past.stageProgress.afterDialogueIdx).toBe(2);
  // Celestic Town.
  expect(old('ch08_celestic_ruins', { dialogueIdx: 3 })).toMatchObject({ stageId: 'ch08_celestic_town', stageProgress: { dialogueIdx: 3 } });
  const wall = old('ch08_celestic_ruins', { dialogueIdx: 12, enteredAt: 11 });
  expect(wall).toMatchObject({ stageId: 'ch08_celestic_ruins', stageProgress: { dialogueIdx: 2, enteredAt: 1 } });
  expect(wall.completedStages).toContain('ch08_celestic_town');
  // More grunts in front of Mars, but not for someone who already beat her.
  expect(old('ch13_spear_pillar', { dialogueIdx: 10, trainerIdx: 1 }).stageProgress.trainerIdx).toBe(3);
  expect(old('ch12_galactic_cyrus', { dialogueIdx: 29, bossDone: true }).stageProgress.trainerIdx).toBe(3);
  expect(old('ch12_galactic_cyrus', { dialogueIdx: 29 }, { activeBattle: { kind: 'boss', stageId: 'ch12_galactic_cyrus' } }).stageProgress.trainerIdx).toBe(3);
  // Fight Area after the old rival battle.
  expect(old('pg_fight_area', { dialogueIdx: 12, trainerIdx: 1, rivalDone: true, afterDialogueIdx: 3 }).stageProgress).toMatchObject({ dialogueIdx: 100, trainerIdx: 2, afterDialogueIdx: 12 });
  // TMs of the badges already won, once.
  const late = old('ch10_lake_valor');
  expect(late.bag).toMatchObject({ 'tm-stealth-rock': 1, 'tm-flash-cannon': 1 });
  expect(normalizeRegionState(late).bag['tm-stealth-rock']).toBe(1);
  // From any old stage, wherever the save stood in it, the stage can be finished.
  for (const id of chain.filter((x) => !NEW.includes(x) && stage(x).type !== 'starter')) {
    for (const dialogueIdx of [0, 9, 99]) {
      const rs = old(id, { dialogueIdx });
      rs.repelRemaining = 99;
      const here = rs.stageId;
      play(rs);
      if (!stage(here).wildBoss) expect(rs.completedStages, `${id} ${dialogueIdx}`).toContain(here);
      if (chain.indexOf(id) >= chain.indexOf('ch02_jubilife') && id !== 'pg_cynthia_rematch' && stage(id).type !== 'league') {
        expect(story.getStageGates(db, w, rs).some((g) => g.unlocked), `${id} ${dialogueIdx}`).toBe(true);
      }
    }
  }
});
