/** Unova, Wave 2-B: 187 stages of talk, the two sides of the story and the one question that picks between them. */
import { test, expect } from '@playwright/test';
import { existsSync } from 'node:fs';
import { gameData } from './games-kit.mjs';
import { openWalk } from './games-walk-kit.mjs';
import { useRegion } from '../../public/v2/games/pokemon/engine/region.mjs';
import { isFoundHere } from '../../public/v2/games/pokemon/engine/item_sources.mjs';
import { FOSSIL_SPECIES, restoreFossil } from '../../public/v2/games/pokemon/engine/story.mjs';

const story = gameData('unova_story');
const world = gameData('unova_world');
const { stages } = story;
const SIDES = ['black2', 'white2'];
const stage = (id) => stages.find((s) => s.id === id);
const size = (t) => t.replace(/\{\w+\}/g, '가나다').length;
const sidesOf = (s) => (s.variants?.by === 'variant' ? SIDES.map((v) => ({ ...s, ...s.variants.map[v], id: `${s.id}:${v}` })) : [s]);
const every = stages.flatMap(sidesOf);
const listsOf = (s) => [s.dialogues || [], ...Object.values(s.scenes || {}).filter(Array.isArray), s.afterDialogues || []];
const linesOf = (s) => listsOf(s).flat();
const foesOf = (s) => [...(s.trainers || []), s.boss, ...Object.values(s.starterRival || {})].filter(Boolean);
/** Every sentence a screen can show. */
const saidOf = (s) => [
  ...['nameKo', 'locationKo', 'descKo', 'goalKo', 'winKo'].map((k) => s[k]), ...linesOf(s).flatMap((l) => [l.nameKo, l.text, ...(l.choices || []).map((c) => c.label)]),
  ...foesOf(s).flatMap((f) => [f.nameKo, f.titleKo, f.intro, f.outro, f.rematchLineKo]), s.wildBoss?.nameKo, s.wildBoss?.intro,
].filter(Boolean);

const SPLIT = `un01_bianca_starter un_rt004 un03_colress_meet un_reversal_mountain un07_reversal_bianca un07_lacunosa_tale un_tw_opelucid un08_opelucid_frozen un08_kyurem_story un09_n_waterfall
  un_pg_ns_castle un_pg_dragonspiral un_tw_black_city un_black_tower un_tw_white_forest un_white_treehollow un_pg_mirror_dragon un_pg_city_key`.split(/\s+/);
const chain = [];
for (let s = stages[0]; s && !chain.includes(s.id); s = stage(s.nextStageId)) chain.push(s.id);

// `openWalk` plays in Unova: whatever runs next in this worker starts from the first region again.
test.afterAll(() => useRegion(null));

test('187스테이지: 이야기 105곳이 한 줄로 이어지고 모두 꼭 해야 하며, 곁길 82곳은 사슬 밖에 있다', () => {
  expect([stages.length, new Set(stages.map((s) => s.id)).size]).toEqual([187, 187]);
  expect([chain.length, chain[0], chain.at(-1)]).toEqual([105, 'un01_aspertia_home', 'un_pg_dragonspiral']);
  expect(stages.filter((s) => s.mustPlay === true).map((s) => s.id)).toEqual(stages.filter((s) => chain.includes(s.id)).map((s) => s.id));
  expect(stages.filter((s) => 'mustPlay' in s && s.mustPlay !== true).map((s) => s.id)).toEqual([]);
  expect(stages.filter((s) => s.after && !stage(s.after)).map((s) => s.id)).toEqual([]);
  expect(stages.filter((s) => !world.stageToMapId[s.id]).map((s) => s.id)).toEqual([]);
});

test('말은 한 줄 56자 안이고, 비었거나 채우지 못한 칸이 없고, 어디서 온 말인지 적혀 있다', () => {
  const known = ['player', 'rival', 'starter', 'rivalStarter'];
  const bad = every.flatMap((s) => saidOf(s).filter((t) => !t.trim() || size(t) > 56 || [...t.matchAll(/\{([^}]*)\}/g)].some((m) => !known.includes(m[1]))).map((t) => `${s.id}: ${t}`));
  expect(bad).toEqual([]);
  expect(every.flatMap((s) => linesOf(s).filter((l) => !/^b2w2_ko:/.test(l.source || '') && l.adapted !== true).map((l) => `${s.id}: ${l.text}`))).toEqual([]);
  expect(JSON.stringify(story)).not.toMatch(/\{(?:item|move|term):|은\(는\)|이\(가\)|을\(를\)|\(으\)로|와\(과\)/);
  for (const s of stages) for (const k of ['goalKo', 'winKo', 'descKo']) expect(s[k]?.trim(), `${s.id} ${k}`).toBeTruthy();
  // L-121: none left. Route 21 was the only place where nobody speaks, until Wave 2-C put its seven people there.
  expect(every.filter((s) => !linesOf(s).length && !foesOf(s).length && !s.wildBoss).map((s) => s.id)).toEqual([]);
});

test('전편의 낱말, 버전 이름, 다른 방식의 배틀과 통신 기능의 이름이 화면의 글에 없다', () => {
  const FORBIDDEN = new RegExp(['인섹트배지', '시즈이', '반지로', '선회마을', '메모리 ?링크', '플라즈마단', '시키미', '담쟁이', '비틀 배지', '큐렘', '케루디오', '게노섹트', 'DNA ?스플라이서', '유전자의 쐐기', '비추는 거울',
    '엑스트랜시버', '엔트리링크', '숨겨진 ?구멍', '히든그로토', '화이트트리홀로', '블랙타워', '포켓스타', '17번도로', '21번도로', '\\b(?:BW2?|B2W2)\\b', '블랙 ?2', '화이트 ?2', '(?:블랙|화이트) ?버전',
    '(?:더블|트리플|로테이션) ?배틀', '요일마다', '내일 다시', '하일링크', '페스티벌 ?미션', 'C ?기어', '포켓몬 ?뮤지컬', '로켓단', '갤럭시단', '마그마단', '아쿠아단', '동료 ?배지', '트라이배지', '프리즈배지',
    '10번도로', '수행의 ?바위동굴', '시련의 ?석굴', '마음의 ?공동', '땅밑유적', '유나이티드타워', '시프트팩토리'].join('|'));
  // Two of the routes are water: nobody calls 17 and 21 a road.
  expect(every.flatMap((s) => saidOf(s).filter((t) => FORBIDDEN.test(t)).map((t) => `${s.id}: ${t}`))).toEqual([]);
  // The rival has the name the player gave.
  expect(every.flatMap((s) => saidOf(s).filter((t) => t.includes('휴이')).map((t) => `${s.id}: ${t}`))).toEqual([]);
  const KEYS = ['double', 'triple', 'rotation', 'tag', 'partnerParty'];
  const odd = [];
  const walk = (v, at) => { if (v && typeof v === 'object') for (const k of Object.keys(v)) { if (KEYS.includes(k)) odd.push(`${at}.${k}`); walk(v[k], `${at}.${k}`); } };
  walk(stages, 'stages');
  expect(odd).toEqual([]);
});

test('전편의 관장들은 이제 관장이 아니다: 관장으로 싸우는 사람은 여덟뿐이다', () => {
  const leaders = every.flatMap((s) => foesOf(s).filter((f) => f.role === 'leader').map((f) => [s.id, f.nameKo]));
  expect(new Set(leaders.map(([, name]) => name))).toEqual(new Set(['체렌', '보미카', '아티', '카밀레', '야콘', '풍란', '사간', '시즈']));
  for (const name of ['덴트', '콘', '팟']) expect(every.filter((s) => foesOf(s).some((f) => f.nameKo === name)).map((s) => s.id), name).toEqual(['un_pg_striaton_trio']);
  for (const name of ['알로에', '담죽']) expect(every.filter((s) => foesOf(s).some((f) => f.nameKo === name)).map((s) => s.id), name).toEqual([]);
  for (const name of ['알로에', '덴트', '콘', '팟']) for (const s of every.filter((x) => linesOf(x).some((l) => l.nameKo === name))) expect(chain, `${name} ${s.id}`).not.toContain(s.id);
});

test('갈래 18곳은 두 쪽이 같은 부분을 갖고, 값이 없는 저장은 검은 쪽을 읽는다', () => {
  expect(stages.filter((s) => s.variants).map((s) => s.id).sort()).toEqual([...SPLIT].sort());
  for (const id of SPLIT) {
    const { by, map } = stage(id).variants;
    expect([by, Object.keys(map).sort()], id).toEqual(['variant', ['black2', 'default', 'white2']]);
    expect(map.default, id).toEqual(map.black2);
    expect(Object.keys(map.black2).sort(), id).toEqual(Object.keys(map.white2).sort());
    expect(Object.keys(map.black2).length, id).toBeGreaterThan(0);
    const full = (v) => Boolean(v) && (Array.isArray(v) ? v.length > 0 : Object.keys(v).length > 0);
    for (const k of Object.keys(map.black2)) expect(full(map.black2[k]), `${id} ${k}`).toBe(full(map.white2[k]));
  }
});

test('줄의 조건은 갈래와 성별, 박물관의 화석뿐이고, 한쪽만 아는 말이 없다', () => {
  const asked = every.flatMap((s) => linesOf(s).filter((l) => l.when).map((l) => [s.id, l.when]));
  expect(asked.length).toBeGreaterThan(0);
  for (const [id, when] of asked) {
    // L-121: `unova.fossil` since Wave 2-C, for the second question of the museum: it is skipped once the first fossil was taken.
    expect(['variant', 'playerGender', ...(id === 'un_tw_nacrene' ? ['unova.fossil'] : [])], id).toContain(when.path);
    expect({ variant: SIDES, playerGender: ['male', 'female'], 'unova.fossil': ['564', '566'] }[when.path], id).toContain(when.equals ?? when.not);
  }
  // Whatever is told to one of two is told to the other as well.
  for (const s of every) {
    for (const [path, pair] of [['variant', SIDES], ['playerGender', ['male', 'female']]]) {
      const has = pair.map((v) => linesOf(s).some((l) => l.when?.path === path && l.when.equals === v));
      expect(has[0], `${s.id} ${path}`).toBe(has[1]);
    }
  }
});

test('벨의 질문은 한 번뿐이고, 답하기 전에는 몇 번이든 용을 번갈아 볼 수 있다', async () => {
  const asks = every.flatMap((s) => linesOf(s).filter((l) => l.choices).map((l) => ({ id: s.id, line: l })));
  const setting = asks.flatMap(({ id, line }) => line.choices.filter((c) => c.set).map((c) => [id.split(':')[0], c.set.path, c.set.value]));
  // L-121: two more since Wave 2-C, the fossil of the museum (one of the two; the other is given in Twist Mountain).
  expect(new Set(setting.map(String))).toEqual(new Set([...SIDES.map((v) => `un01_bianca_starter,variant,${v}`), ...['564', '566'].map((v) => `un_tw_nacrene,unova.fossil,${v}`)]));
  for (const { line } of asks) for (const t of [line.text, ...line.choices.map((c) => c.label)]) expect(t).not.toMatch(/블랙|화이트|버전|black|white/i);

  const w = await openWalk('unova');
  const rs = w.newGame();
  // L-121: the professor asks for the two names first (Wave 4), each with a yes or no of its own.
  drive(w, rs, { until: (now) => rs.stageId === 'un01_bianca_starter' && now?.lines?.[now.current]?.choices, starter: '495' });
  const ask = () => { const now = w.summary(rs); return now.lines[now.current]; };
  expect([rs.stageId, rs.variant ?? null]).toEqual(['un01_bianca_starter', null]);
  const press = (i) => w.screenOf(rs).acts.find((a) => a.id === `choice:${i}`).run();
  const first = ask().text;
  press(1);
  expect(ask().text).not.toBe(first);
  press(1);
  expect(ask().text).toBe(first);
  // The window closed in the middle of it: the question is still there.
  const back = w.reload(rs);
  expect(w.summary(back).lines[w.summary(back).current].text).toBe(first);
  expect(back.variant ?? null).toBeNull();
  press(0);
  expect(rs.variant).toBe('black2');
  for (const value of ['white2', 'black2', 'red']) w.S.settleChoice(w.db, rs, { set: { path: 'variant', value } });
  expect(rs.variant).toBe('black2');
  expect(w.reload(rs).variant).toBe('black2');
});

test('첫 PWT는 라이벌, 체렌, 아크로마 차례로 셋씩 Lv.25다', async () => {
  const s = stage('un05_pwt_first');
  expect(s.rivalFirst).toBe(true);
  const w = await openWalk('unova');
  for (const [slug, key] of [['snivy', '495'], ['tepig', '498'], ['oshawott', '501']]) {
    const rs = at(w, 'un05_pwt_first', { starterKey: key, starterSlug: slug });
    const met = [];
    drive(w, rs, { until: () => rs.stageId !== s.id, onFight: (foe) => met.push([foe.nameKo, foe.party.length, ...new Set(foe.party.map((m) => m.level))]) });
    expect(met, slug).toEqual([['휴이', 3, 25], ['체렌', 3, 25], ['아크로마', 3, 25]]);
  }
});

test('싸우는 상대는 모두 처음·마지막·다시 만났을 때의 말과 팀이 있고, 그림과 배경이 정말 있다', () => {
  for (const s of every) {
    for (const foe of foesOf(s)) {
      for (const k of ['intro', 'outro', 'rematchLineKo']) expect(foe[k]?.trim(), `${s.id} ${foe.id} ${k}`).toBeTruthy();
      expect(foe.party.length, foe.id).toBeGreaterThan(0);
      expect(foe.party.length, foe.id).toBeLessThanOrEqual(6);
    }
    for (const branch of [s.starterRival, s.boss?.partyByStarter]) if (branch) expect(Object.keys(branch).sort(), s.id).toEqual(['oshawott', 'snivy', 'tepig']);
  }
  const has = (p) => existsSync(new URL(`../../public/v2/games/pokemon/assets/${p}`, import.meta.url));
  const pictures = new Set(every.flatMap((s) => [...linesOf(s), ...foesOf(s)].map((x) => x.sprite)).filter((p) => p && !p.includes('{')));
  const places = new Set(every.flatMap((s) => [s, ...linesOf(s)].flatMap((x) => [x.bg, x.enemyGround, x.playerGround])).filter(Boolean));
  expect([...pictures].filter((p) => !has(p))).toEqual([]);
  expect([...places].filter((p) => !has(p))).toEqual([]);
});

test('배경이나 발판이 바뀌는 줄에는 장면 전환이 있고, 나았다는 말에는 회복이 따른다', () => {
  const bad = [];
  for (const s of every) {
    for (const list of listsOf(s)) {
      // After a battle with a scene of its own, the talk goes on where it was fought.
      const last = s.boss || s.wildBoss || s.trainers?.at(-1);
      let look = list === s.afterDialogues && last?.bg ? [last.bg, last.enemyGround, last.playerGround].join() : '';
      for (const l of list) {
        const now = [l.bg, l.enemyGround, l.playerGround].join();
        if (now !== look && now !== ',,' && !l.sceneCut) bad.push(`${s.id}: ${l.text}`);
        look = now;
        if (/모두 (?:건강|기운)해졌다/.test(l.text) && !l.healParty) bad.push(`${s.id}: ${l.text}`);
      }
    }
  }
  expect(bad).toEqual([]);
});

/* ------------------------------------------------------------------ the whole story, without the doors (Wave 2-A) */

/** A save in which everything before `id` is over. */
function at(w, id, over = {}) {
  const rs = w.newGame();
  const i = w.chain.indexOf(id);
  Object.assign(rs, { starterKey: '495', starterSlug: 'snivy', variant: 'black2', stageId: id, completedStages: i < 0 ? [...w.chain] : w.chain.slice(0, i), championCleared: i < 0, ...over });
  return rs;
}

/** Presses on through the story; a place without a story button is left through its marked door, one without doors by `advanceStage`. Returns how many presses it took. */
function drive(w, rs, { until, starter = '495', variant = 'black2', onFight = () => {}, onStep = null, limit = 20000 } = {}) {
  for (let i = 0; i < limit; i += 1) {
    const here = rs.leagueRun ? null : w.summary(rs);
    if (until?.(here)) return i;
    const { screen, acts, now } = w.screenOf(rs, { quick: true });
    const line = now?.lines?.[now.current];
    let act = acts.find((a) => a.story);
    if (screen === 'starter') act = acts.find((a) => a.id === `starter:${starter}`);
    else if (line?.choices) {
      const mine = line.choices.findIndex((c) => c.set?.value === variant);
      act = acts.find((a) => a.id === `choice:${mine < 0 ? line.choices.findIndex((c) => !c.set && !c.back) : mine}`);
    }
    if (screen === 'fight') {
      const foe = now.trainer || now.stage.trainers[rs.stageProgress.trainerIdx || 0];
      if (foe) onFight(w.S.withNamesSaid(w.db, rs, foe), now);
    } else if (act?.foe) onFight(w.S.withNamesSaid(w.db, rs, act.foe.enemyTrainer), now);
    if (act) act.run();
    else if (rs.stageId !== w.chain.at(-1) && !w.storyOver(rs)) w.guidedStep(rs);
    else w.S.advanceStage(w.db, rs, null, { world: w.world });
    onStep?.(rs, i);
  }
  throw new Error(`${rs.stageId}: ${limit}걸음 안에 끝나지 않음`);
}

for (const variant of SIDES) {
  test(`${variant}: 어느 스타팅으로 시작해도 막히지 않고 끝나, 배지 8개와 비전머신 5개와 받을 것을 모두 갖는다`, async () => {
    const w = await openWalk('unova');
    for (const starter of w.db.region.starterIds) {
      const rs = w.newGame({ gender: starter === '498' ? 'female' : 'male' });
      const said = [];
      drive(w, rs, { starter, variant, until: () => rs.completedStages.includes('un_pg_dragonspiral'), onFight: (foe) => said.push(foe.intro, foe.outro) });
      // L-121: 105 is the length of the chain. Three places on the way (un_relic_passage, un_twist_mountain, un_tw_icirrus) are over as well: 108 in all.
      expect([w.chain.filter((id) => rs.completedStages.includes(id)).length, rs.variant, rs.championCleared, rs.starterKey], starter).toEqual([105, variant, true, starter]);
      expect(rs.badges, starter).toEqual(w.db.rules.badges.map((b) => b.id));
      expect([...rs.hms].sort(), starter).toEqual(['cut', 'fly', 'strength', 'surf', 'waterfall']);
      expect(w.missing(rs), starter).toEqual([]);
      expect(said.filter((t) => t.includes('{rival}')), starter).toEqual([]);
    }
  });
}

test('곁길 82곳도 어느 쪽에서나 끝까지 볼 수 있고, 다이빙은 거기서 받는다', async () => {
  const w = await openWalk('unova');
  for (const variant of SIDES) {
    for (const { id } of stages.filter((s) => !chain.includes(s.id))) {
      const rs = at(w, id, { variant });
      drive(w, rs, { variant, until: () => rs.completedStages.includes(id), limit: 600 });
      if (id === 'un_pg_hugh_undella') expect(rs.hms).toContain('dive');
    }
  }
});

test('엔딩의 용: 잡아도, 쓰러뜨려도, 놓쳐도 이야기는 끝나고, 지면 다시 만난다', async () => {
  const w = await openWalk('unova');
  for (const [variant, key] of [['black2', '644'], ['white2', '643']]) {
    for (const outcome of ['caught', 'win', 'fled', 'loss']) {
      const rs = at(w, 'un_pg_dragonspiral', { variant, championCleared: true });
      drive(w, rs, { until: (now) => now?.phase === 'wildBoss' });
      if (outcome === 'loss') {
        w.lose(rs, 'wildBoss');
        expect(rs.completedStages, outcome).not.toContain('un_pg_dragonspiral');
        rs.stageId = 'un_pg_dragonspiral';
        drive(w, rs, { until: (now) => now?.phase === 'wildBoss' });
      }
      w.win(rs, 'wildBoss', { outcome: outcome === 'loss' ? 'caught' : outcome, key });
      drive(w, rs, { until: () => rs.completedStages.includes('un_pg_dragonspiral'), limit: 200 });
      expect(rs.pokedexCaught.includes(key), `${variant} ${outcome}`).toBe(['caught', 'loss'].includes(outcome));
      expect(w.S.mustCatch(w.stage('un_pg_dragonspiral', rs), rs)).toBe(true); // the one that got away stands there again
    }
  }
});

test('파티와 상자가 가득 차 있어도 받을 것을 받고, 전설을 잡으면 그 자리가 끝난다', async () => {
  const w = await openWalk('unova');
  const mon = (i) => ({ ...w.mon.createMon(w.db, '504', 5), uid: `full-${i}` });
  const rs = at(w, 'un_gym_aspertia');
  rs.party = Array.from({ length: 6 }, (_, i) => mon(i));
  rs.boxes = Array.from({ length: 30 }, (_, b) => Array.from({ length: 30 }, (__, i) => mon(`${b}-${i}`)));
  drive(w, rs, { until: () => rs.completedStages.includes('un_gym_aspertia') });
  for (const r of stage('un_gym_aspertia').rewardItems) expect(rs.bag[r.slug], r.slug).toBeGreaterThanOrEqual(r.qty);
  expect([rs.badges, rs.party.length]).toEqual([['basic'], 6]);
  rs.completedStages = [...w.chain];
  rs.championCleared = true;
  rs.stageId = 'un_cobalion';
  rs.stageProgress = w.newGame().stageProgress;
  drive(w, rs, { until: () => rs.completedStages.includes('un_cobalion'), limit: 50 });
  expect(rs.pokedexCaught).toContain('638');
});

test('이어 싸우는 자리에서 새로고침해도 이긴 상대가 되살아나지 않는다', async () => {
  const w = await openWalk('unova');
  for (const id of ['un_pg_n_seasons', 'un_pg_shadow_triad', 'un_pg_league_strong', 'un05_pwt_first']) {
    let rs = at(w, id);
    const met = [];
    for (let i = 0; i < 400 && !rs.completedStages.includes(id); i += 1) {
      const before = met.length;
      drive(w, rs, { until: () => met.length > before || rs.completedStages.includes(id), onFight: (foe) => met.push(foe.id), limit: 200 });
      rs = w.reload(rs);
    }
    const s = stage(id);
    expect(met.length, id).toBe(s.trainers.length + 1 + (s.starterRival ? 1 : 0));
    expect(new Set(met).size, id).toBe(met.length);
  }
});

test('화석은 하나에서 얻는 둘만 복원소에 나오고, 본가처럼 레벨 25로 되살아난다', async () => {
  const w = await openWalk('unova');
  expect(Object.keys(FOSSIL_SPECIES).filter((slug) => isFoundHere(w.db, slug))).toEqual(['cover-fossil', 'plume-fossil']);
  for (const [slug, key] of [['cover-fossil', '564'], ['plume-fossil', '566']]) {
    const rs = w.newGame();
    rs.bag[slug] = 1;
    const { ok, mon } = restoreFossil(w.db, rs, slug);
    expect([ok, mon?.key, mon?.level, rs.bag[slug] || 0]).toEqual([true, key, 25, 0]);
  }
});
