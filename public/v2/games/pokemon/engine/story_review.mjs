/**
 * Every scene of a region's story, in the order it is told, for reading it through in developer mode (ui/story_review.mjs). Only reads the
 * data: the save is never touched. What is told differently (the hero, the first partner, a choice) is read through a made-up save, `reviewState`.
 */
import { trainerLabel } from './battle.mjs';
import { itemNameKo } from './item_sources.mjs';
import { withJosa } from './josa.mjs';
import { fitsWhen, savedAt } from './people.mjs';
import { assetOf, professorKo, regionOf, textOf } from './region.mjs';
import { getStage, getStageRival, starterSlugs, syncRivalName, trainerScene } from './story.mjs';
import { bossFor } from './trainers.mjs';

const HERO = 'playerGender';
const PARTNER = 'starterKey';
const list = (v) => (Array.isArray(v) ? v : v == null || v === '' ? [] : [v]);

function walk(node, visit) {
  if (!node || typeof node !== 'object') return;
  visit(node);
  for (const v of Object.values(node)) walk(v, visit);
}

const axesOf = new WeakMap();
/** What a story is told by: `[{ path, labelKo, options: [{ value, textKo }] }]`. The hero and the partner first, then the region's own choices. */
export function reviewAxes(db) {
  if (axesOf.has(db.story)) return axesOf.get(db.story);
  const found = new Map();
  const named = new Map();
  const add = (path, value) => found.set(path, (found.get(path) || new Set()).add(String(value)));
  walk([db.story.stages, db.world.people, db.world.gifts], (node) => {
    if (node.when?.path) add(node.when.path, node.when.equals ?? node.when.not);
    if (node.variants?.by) Object.keys(node.variants.map || {}).filter((v) => v !== 'default').forEach((v) => add(node.variants.by, v));
    if (node.set?.path) named.set(`${node.set.path}=${node.set.value}`, node.label);
  });
  const nameOf = (key) => db.pokedex.species[key]?.nameKo || key;
  const own = [...found].filter(([path]) => path !== HERO && path !== 'starterSlug').map(([path, seen]) => {
    for (const at of named.keys()) if (at.startsWith(`${path}=`)) seen.add(at.slice(path.length + 1));
    return { path, labelKo: '고른 대답', options: [...seen].map((value) => ({ value, textKo: named.get(`${path}=${value}`) || nameOf(value) })) };
  });
  const axes = [
    { path: HERO, labelKo: '주인공', options: [{ value: 'male', textKo: '남자' }, { value: 'female', textKo: '여자' }] },
    { path: PARTNER, labelKo: '첫 파트너', options: regionOf(db).starterIds.map((value) => ({ value, textKo: nameOf(value) })) },
    ...own,
  ];
  axesOf.set(db.story, axes);
  return axes;
}

/** What the save has chosen so far; the first option where nothing was chosen yet. */
export const reviewPicks = (db, rs) => Object.fromEntries(reviewAxes(db).map(({ path, options }) => {
  const now = savedAt(rs, path);
  return [path, options.some((o) => o.value === now) ? now : options[0].value];
}));

/** The save as it would be with these `picks`: a copy, only to read by. */
export function reviewState(db, rs, picks) {
  const state = { ...rs, starterSlug: starterSlugs(db)[picks[PARTNER]] };
  if (picks[HERO] !== reviewPicks(db, rs)[HERO]) {
    // The names of the other hero, and of the rival who goes by it.
    delete state.playerName;
    delete state.rivalName;
  }
  for (const [path, value] of Object.entries(picks)) {
    const [head, key] = path.split('.');
    state[head] = key ? { ...state[head], [key]: value } : value;
  }
  return state;
}

/** One line after another, with what is answered to each choice right behind the question. */
function told(lines, state, more = {}) {
  const out = [];
  for (const raw of lines) {
    const line = typeof raw === 'string' ? { text: raw } : raw;
    if (!line || !fitsWhen(line.when, state)) continue;
    const { bg, enemyGround, playerGround } = line;
    const choices = list(line.choices);
    const labelOf = (c) => (typeof c === 'string' ? c : c?.label ?? c?.text ?? c?.labelKo ?? '');
    out.push({ ...more, ...line, tagKo: [more.tagKo, line.ask && '대답을 적는 곳', choices.length && `고르는 말: ${choices.map(labelOf).join(' / ')}`].filter(Boolean).join(' · ') });
    for (const choice of choices) {
      for (const reply of list(choice?.reply)) {
        const said = typeof reply === 'string' ? { text: reply } : reply;
        const speaker = said.sprite != null || said.nameKo != null ? {} : { sprite: line.sprite, nameKo: line.nameKo };
        out.push({ ...more, bg, enemyGround, playerGround, ...speaker, ...said, tagKo: `「${labelOf(choice)}」 대답을 골랐을 때` });
      }
    }
  }
  return out;
}

const teamKo = (db, party) => list(party).map((m) => `${m.nameKo || db.pokedex.species[m.key]?.nameKo || m.key} Lv.${m.level}`).join(' · ');

/** What a trainer says around the battle. */
function battleLines(db, trainer, scene) {
  const who = { ...scene, sprite: trainer.sprite, nameKo: trainerLabel(trainer) };
  const team = teamKo(db, trainer.party);
  return [
    [trainer.intro, `배틀을 시작할 때${team ? ` · ${team}` : ''}`],
    [trainer.outro, '배틀에서 이겼을 때'],
    [trainer.talkKo, '이긴 뒤 말을 걸 때'],
    [trainer.rematchLineKo, '다시 겨룰 때'],
  ].filter(([text]) => text).map(([text, tagKo]) => ({ ...who, text, tagKo }));
}

function stageEvents(db, state, id) {
  const stage = getStage(db, id, state);
  const scene = trainerScene(stage);
  const events = [];
  const add = (key, titleKo, lines) => lines.length && events.push({ id: `${id}:${key}`, titleKo, lines: lines.map((line) => ({ ...scene, ...line })) });
  const sceneLines = (key) => told(list(stage.scenes?.[key]), state);
  const partner = stage.partner;
  const walking = (texts, tagKo) => list(texts).map((text) => ({ sprite: partner.sprite, nameKo: partner.nameKo, text, tagKo }));

  const dialogues = list(stage.dialogues);
  const visits = list(stage.visits);
  const hintsAt = (i) => visits.filter((v) => v.at === i && v.hint).map((v) => ({ nameKo: stage.locationKo, text: v.hint, tagKo: `${v.label} 앞` }));
  add('dialogues', '이야기', [...dialogues.flatMap((line, i) => [...hintsAt(i), ...told([line], state)]), ...hintsAt(dialogues.length)]);

  const rival = () => {
    const foe = getStageRival(stage, state);
    if (!foe) return;
    add('rival', `배틀 · ${trainerLabel(foe)}`, [...sceneLines('rival'), ...battleLines(db, foe, scene)]);
    add('rivalWon', '라이벌에게 이긴 뒤', sceneLines('rivalWon'));
    add('rivalLost', '라이벌에게 진 뒤', sceneLines('rivalLost'));
  };
  const rivalFirst = stage.type === 'starter' || stage.rivalFirst;
  if (stage.type === 'starter') {
    add('starter', '첫 파트너 고르기', [...sceneLines('names'), { sprite: assetOf(db, 'professor') || '', nameKo: professorKo(db), text: textOf(db, 'starterAskKo'), tagKo: '파트너를 고르는 곳' }]);
  }
  if (rivalFirst) rival();
  list(stage.trainers).forEach((trainer, i) => {
    const says = partner && i >= partner.fromTrainer && i <= partner.toTrainer ? walking(partner.lines[i - partner.fromTrainer], `${partner.nameKo} 동행`) : [];
    add(`trainer${i}`, `배틀 · ${trainerLabel(trainer)}`, [...says, ...sceneLines(`trainer:${i}`), ...battleLines(db, trainer, trainerScene(stage, trainer))]);
  });
  if (partner) {
    add('partner', `동행 · ${partner.nameKo}`, [
      ...list(partner.lines).slice(partner.toTrainer - partner.fromTrainer + 1).flatMap((texts) => walking(texts, '헤어지기 전')),
      ...walking(partner.backKo, '자리를 비웠다 돌아왔을 때'),
    ]);
  }
  if (!rivalFirst) rival();
  const boss = bossFor(stage.boss, state);
  if (boss) add('boss', `배틀 · ${trainerLabel(boss)}`, [...sceneLines('boss'), ...battleLines(db, boss, scene)]);
  if (stage.wildBoss) {
    const { key, level, nameKo, intro } = stage.wildBoss;
    const sprite = db.pokedex.species[key]?.sprites?.front || '';
    add('wildBoss', `만남 · ${nameKo || db.pokedex.species[key]?.nameKo}`, [...sceneLines('wildBoss'), ...(intro ? [{ sprite, text: intro, tagKo: `배틀을 시작할 때 · Lv.${level}` }] : [])]);
  }
  add('after', '마무리 이야기', told(list(stage.afterDialogues), state));

  const badge = stage.unlockBadge != null && list(db.rules.badges).find((b) => b.index === stage.unlockBadge || b.id === stage.unlockBadge);
  const gifts = [...list(stage.rewardItems), ...list(stage.clearRewards)];
  add('reward', '받는 것', [
    ...(badge ? [`${withJosa(badge.nameKo, '을', '를')} 받았다!`] : []),
    ...gifts.map((r) => `${withJosa(itemNameKo(db, r.slug), '을', '를')} ${Number(r.qty) > 1 ? `${r.qty}개 ` : ''}받았다!`),
  ].map((text) => ({ text })));
  list(stage.extraTrainers).forEach((trainer, i) => add(`extra${i}`, `곁길 배틀 · ${trainerLabel(trainer)}`, battleLines(db, trainer, trainerScene(stage, trainer))));
  add('npc', '다시 들렀을 때', [
    ...list(stage.townNpc), ...list(stage.revisitNpc),
    ...db.world.towns.filter((t) => t.npc?.stageId === id).map(({ npc }) => ({ ...npc, text: npc.textKo })),
  ].map(({ sprite, nameKo, text }) => ({ sprite, nameKo, text })));
  return { id, stageId: id, nameKo: stage.nameKo, noteKo: stage.descKo || '', events };
}

/** The people of the towns and roads, the gifts, the houses and the rumours, place by place. */
function placeEvents(db, state) {
  const { towns, people = [], gifts = [], leads = [] } = db.world;
  const places = new Map();
  const at = (id, fallbackKo) => {
    const town = towns.find((t) => t.id === id);
    const stage = getStage(db, town ? town.stageIds?.[0] : id, state);
    const nameKo = town?.nameKo || stage?.locationKo || fallbackKo;
    if (!places.has(nameKo)) places.set(nameKo, { id: `place:${nameKo}`, stageId: '', nameKo, noteKo: '', events: [], scene: stage ? trainerScene(stage) : {} });
    return places.get(nameKo);
  };
  const add = (place, key, titleKo, who, texts) => {
    const lines = texts.filter(([text]) => text).map(([text, tagKo]) => ({
      ...place.scene, ...who, text: text.replace('{hand}', '오른손').replace('{size}', '30.0cm'), tagKo,
    }));
    if (lines.length) place.events.push({ id: `${place.id}:${key}`, titleKo, lines });
  };
  for (const t of towns) list(t.extraTrainers).forEach((trainer, i) => {
    const place = at(t.id, t.nameKo);
    place.events.push({ id: `${place.id}:${t.id}${i}`, titleKo: `배틀 · ${trainerLabel(trainer)}`, lines: battleLines(db, trainer, { ...place.scene, ...(trainer.bg ? trainerScene(null, trainer) : {}) }) });
  });
  for (const p of people.filter((x) => fitsWhen(x.when, state))) {
    add(at(p.at, p.placeKo), p.id, p.nameKo, { sprite: p.sprite, nameKo: p.nameKo }, [
      [p.waitKo, '아직 조건이 안 됐을 때'], [p.askKo, '부탁할 때'], [p.lineKo, p.placeKo],
      ...list(p.steps).flatMap((s) => [[s.waitKo, '아직 조건이 안 됐을 때'], [s.lineKo, '조건을 채웠을 때']]),
      [p.wonKo, '맞혔을 때'], [p.lostKo, '틀렸을 때'], ...Object.values(p.sizeKo || {}).map((text) => [text, '크기를 잴 때']),
      [p.afterKo, '끝난 뒤'],
    ]);
  }
  for (const g of gifts.filter((x) => fitsWhen(x.when, state))) {
    const town = towns.find((t) => g.placeKo?.startsWith(t.nameKo));
    const pet = db.pokedex.species[g.key]?.nameKo || '';
    add(at(g.stageId || town?.id, g.placeKo), `gift-${g.id}`, `선물 · ${g.egg ? `${pet}의 알` : pet}`, { sprite: g.sprite || '', nameKo: g.giverKo }, [
      [g.waitKo, '아직 조건이 안 됐을 때'], [g.askKo, '고르기 전'], [g.offerKo, '건네받기 전'], [g.thanksKo, '받은 뒤'],
    ]);
  }
  for (const h of list(db.facilities?.houses)) {
    const [sprite, nameKo] = h.who || [];
    add(at(h.at || h.town, h.title), `house-${h.id}`, h.title, { sprite, nameKo }, [
      ...list(h.lines).flatMap((l) => list(l.pages).map((text) => [text, h.label])),
      ...[...list(h.heal), ...list(h.books)].flatMap((b) => list(b.pages).map((text) => [text, b.labelKo])),
    ]);
  }
  for (const l of leads) add(at(l.stageId, l.placeKo), `lead-${l.stageId}`, `소문 · ${l.titleKo}`, { nameKo: '소문' }, [[l.hintKo, '타운맵의 소문']]);
  return [...places.values()].filter((p) => p.events.length);
}

/** `[{ id, titleKo, places: [{ id, stageId, nameKo, noteKo, events: [{ id, titleKo, lines }] }] }]`, for a save of these `picks`. */
export function storyReview(db, rs, picks) {
  const state = reviewState(db, rs, picks);
  syncRivalName(db, state); // the rival goes by the hero: written into the data for as long as it is read
  try {
    const chapters = db.story.chapters.map((c) => ({
      id: String(c.chapter), titleKo: `${c.chapter}장 · ${c.title}`,
      places: db.story.stages.filter((s) => s.chapter === c.chapter).map((s) => stageEvents(db, state, s.id)).filter((p) => p.events.length),
    }));
    chapters.push({ id: 'people', titleKo: '마을과 길에서 만나는 사람', places: placeEvents(db, state) });
    return chapters.filter((c) => c.places.length);
  } finally {
    syncRivalName(db, rs);
  }
}
