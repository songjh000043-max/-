/** 이름이 다른 장소는 저마다 제 자리다: 209번도로와 로스트타워처럼 한데 묶여 있던 곳을 나눈 뒤(rev 13, 212번도로와 방 셋은 rev 14)의 자리·저장·부적. */
import { test, expect } from '@playwright/test';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import * as story from '../../public/v2/games/pokemon/engine/story.mjs';
import { STORY_REV, createEmptyRegionState, normalizeRegionState } from '../../public/v2/games/pokemon/engine/state.mjs';
import { createMon } from '../../public/v2/games/pokemon/engine/pokemon.mjs';
import { createBattle } from '../../public/v2/games/pokemon/engine/battle.mjs';
import { journeyGuide } from '../../public/v2/games/pokemon/engine/guide.mjs';
import * as P from '../../public/v2/games/pokemon/engine/people.mjs';
import { mustCount, recordTrainerWin } from '../../public/v2/games/pokemon/engine/trainers.mjs';

const json = (name) => JSON.parse(readFileSync(new URL(`../../public/v2/games/pokemon/data/${name}.json`, import.meta.url)));
const db = { pokedex: json('pokedex'), moves: json('moves'), abilities: json('abilities'), items: json('items'), rules: json('rules'), story: json('sinnoh_story') };
const w = db.world = json('sinnoh_world');
const stage = (id) => story.getStage(db, id);
const chain = [];
for (let s = db.story.stages[0]; s; s = stage(s.nextStageId)) chain.push(s.id);
const NEW = ['ch03_route_204_south', 'ch06_solaceon_ruins', 'ch07_route_214', 'ch11_route_216']; // the halves of rev 13 on the way of the story
const before = (id) => chain.slice(0, chain.indexOf(id));
const now = (rs) => story.getStageProgressSummary(db, rs);
const copy = (x) => JSON.parse(JSON.stringify(x));
const HUB = { dialogueIdx: 100, afterDialogueIdx: 100, trainerIdx: 100, bossDone: true, rivalDone: true, wildBossDone: true, rewardClaimed: true, wildWins: 9, wildSteps: 0 };

/** Every way of the story up to `next` behind it; stands in `id`. */
function save(next, id, extra = {}) {
  const done = before(next);
  const got = (key) => done.map((x) => stage(x)[key]).filter(Boolean);
  return Object.assign(createEmptyRegionState('sinnoh'), {
    started: true, starterSlug: 'turtwig', starterKey: '387', playerName: '빛나', party: [createMon(db, '387', 80)], completedStages: done, stageId: id,
    stageProgress: done.includes(id) ? { ...HUB } : { dialogueIdx: 0, trainerIdx: 0, afterDialogueIdx: 0, wildSteps: 0 }, hms: got('unlockHm'),
    badges: got('unlockBadge').map((n) => db.rules.badges[n - 1].id), visitedFlyIds: ['TWINLEAF_TOWN', ...got('unlockFly')], ...extra,
  });
}

/* ------------------------------------------------ ① 자리 */

/** 장소: [이야기 트레이너, 길에서 만나는 트레이너, 떨어진 도구 수, 숨은 도구 수, 걸어서 만나는 종] */
const PLACES = {
  ch02_route_203: ['youngster_michael youngster_dallas lass_kaitlin youngster_sebastian lass_madeline', '', 3, 0, '41 63 204 270 273 396 399 401 403'],
  rt_oreburgh_gate: ['', 'camper_curtis picnicker_diana veteran_grant', 5, 0, '41 42 54 74'],
  ch02_oreburgh_mine: ['worker_colin worker_mason', '', 3, 0, '41 74 95'],
  ch03_route_204_south: ['lass_samantha youngster_tyler lass_sarah', '', 3, 0, '10 13 41 204 265 270 273 396 399 401 403 406'],
  rt_ravaged_path: ['', '', 4, 0, '41 54'],
  ch03_route_204: ['bug_catcher_brandon aroma_lady_taylor', 'twins_liv_and_liz', 2, 0, '10 13 41 204 265 270 273 396 399 401 403 406'],
  rt_route_205: ['hiker_daniel aroma_lady_elizabeth picnicker_siena battle_girl_kelsey', 'camper_jacob hiker_nicholas picnicker_karina camper_zackary', 4, 1, '399 417 418 422'],
  rt_route_205_north: ['', 'fisherman_joseph fisherman_andrew fisherman_zachary', 1, 1, '163 265 266 267 268 269 270 399 401 406'],
  rt_fuego_ironworks: ['', 'worker_dillan worker_holden worker_conrad', 8, 4, '81 126 419 423'],
  rt_route_206: ['', 'hiker_theodore', 3, 2, '41 66 74 77 207 402 434'],
  ch05_route_206_207: ['hiker_kevin hiker_justin picnicker_lauren', 'camper_anthony youngster_austin battle_girl_helen', 5, 5, '41 66 74 77 401'],
  ch06_route_209: ['poke_kid_danielle breeder_albert breeder_jennifer', 'cowgirl_shelley jogger_richard jogger_raul twins_emma_and_lil young_couple_ty_and_sue', 6, 4, '37 41 113 280 315 355 397 400'],
  side_lost_tower: ['youngster_oliver pokefan_leonard roughneck_kirby pokefan_rebekah young_couple_mike_and_nat belle_and_pa_beth_and_bob', '', 2, 2, '41 42 92 355'],
  ch06_solaceon_ruins: ['ruin_maniac_karl', '', 3, 3, '201'],
  rt_route_210: ['', 'ninja_boy_fabian ninja_boy_brennan twins_teri_and_tia ninja_boy_bruce jogger_wyatt breeder_kahlil breeder_amber belle_and_pa_ava_and_matt rancher_marco', 4, 5, '74 77 113 123 163 164 204 273 274 315 397'],
  rt_cafe_cabin: ['', 'collector_fernando collector_edwin waitress_kati', 0, 0, ''],
  rt_route_210_north: ['', 'ace_trainer_ernest ace_trainer_alyssa ninja_boy_joel ninja_boy_nathan ninja_boy_davido dragon_tamer_patrick bird_keeper_brianna double_team_zac_and_jen veteran_brian black_belt_adam', 5, 2, '66 67 123 163 164 307 333 335 336 400'],
  ch06_route_210_215: ['black_belt_nathaniel ruin_maniac_calvin black_belt_gregory jogger_craig jogger_scott ace_trainer_dennis', 'black_belt_derek ace_trainer_maya', 5, 3, '63 64 108 123 183 397'],
  rt_route_212_north: ['gentleman_jeremy policeman_caleb', 'rich_boy_jason lady_melissa socialite_reina policeman_bobby policeman_alex policeman_dylan', 5, 2, '183 280 281 315 397'],
  rt_route_212: ['ranger_taylor fisherman_josh', 'fisherman_juan fisherman_travis ranger_allison ranger_jeffrey policeman_danny scientist_stefano collector_dean scientist_shaun parasol_lady_alexa parasol_lady_sabrina', 8, 8, '23 195 270 271 418 422 453'],
  ch07_route_214: ['ruin_maniac_bryan collector_douglas psychic_mitchell ruin_maniac_ronald', 'pi_carlos collector_brady collector_jamal beauty_devon psychic_abigail', 5, 3, '37 41 74 75 111 228'],
  rt_maniac_tunnel: ['', '', 1, 0, '74 201 449'],
  rt_valor_lakefront: ['', '', 3, 4, '203 228 397 400 402'],
  rt_restaurant: ['', 'artist_ismael rich_boy_roman gentleman_leonardo collector_eugene school_kid_esteban veteran_emanuel cameraman_darryl pi_kendrick scientist_emilio', 0, 0, ''],
  ch07_route_214_213: ['fisherman_kenneth swimmer_sheltin', 'swimmer_evan swimmer_mary swimmer_haley tuber_jared tuber_chelsea beauty_cyndy sailor_paul', 7, 13, '278 418 422 441'],
  rt_pokemon_mansion: ['', 'maid_belinda maid_sophie maid_emily maid_elena maid_clare rich_boy_liam lady_celeste', 2, 1, ''],
  rt_trophy_garden: ['', '', 0, 0, '25 35 39 52 113 132 133 172 173 174 183 298 311 312 315 351 397 402 438 439 440'],
  ch11_route_216: ['skier_bradley skier_kaitlyn ace_trainer_blake', 'ace_trainer_laura black_belt_philip ace_trainer_garrett ace_trainer_maria skier_edward skier_andrea', 6, 1, '41 75 215 217 307 361 459'],
  ch11_route_216_217: ['skier_bjorn black_belt_luke ace_trainer_dalton', 'skier_shawn skier_lexie skier_madison ninja_boy_matthew ninja_boy_ethan ace_trainer_olivia', 4, 10, '215 217 220 361 459'],
  rt_acuity_lakefront: ['', '', 2, 0, '215 217 220 361 459'],
  rt_sendoff_spring: ['', '', 0, 0, '42 75 337 338 356 397 400 433'],
};

test('나눈 장소마다 제 트레이너·도구·야생이 있고, 나누면서 없어지거나 둘이 된 것이 없다', () => {
  const WATER = ['surf', 'old', 'good', 'super'];
  const ids = (list) => (list || []).map((t) => t.id);
  const words = (text) => text.split(' ').filter(Boolean);
  for (const [id, [mine, met, lying, hidden, wild]] of Object.entries(PLACES)) {
    const s = stage(id);
    // Who holds the way and who is met by choice may change; that they stand here and nowhere else may not.
    expect([...ids(s.trainers), ...ids(s.extraTrainers)].sort(), id).toEqual([...words(mine), ...words(met)].sort());
    expect([w.routeItems[id]?.field.length || 0, w.routeItems[id]?.hidden.length || 0], id).toEqual([lying, hidden]);
    expect([...new Set((s.encounters?.pool || []).filter((e) => !WATER.includes(e.spot)).map((e) => e.key))].sort((a, b) => a - b).join(' '), id).toBe(wild);
    expect(w.stageToMapId[id] && s.nameKo && s.locationKo, id).toBeTruthy();
  }
  // Two places never share a name on the signpost, and each has a way out that comes back in.
  const names = Object.keys(PLACES).map((id) => stage(id).locationKo);
  expect(new Set(names).size).toBe(names.length);
  for (const id of Object.keys(PLACES)) for (const g of w.gates[id].filter((x) => !x.after && !x.until)) {
    expect(w.gates[g.to].some((x) => x.to === id || w.sceneOf[x.to] === id), `${id} ↔ ${g.to}`).toBe(true);
  }
  // The whole of Sinnoh, counted before the split: the very same people with the very same teams, items, soils and gifts.
  const print = (list) => createHash('sha256').update([...list].sort().join('\n')).digest('hex').slice(0, 16);
  const all = [...db.story.stages, ...w.towns].flatMap((p) => [...(p.trainers || []), ...(p.extraTrainers || [])]);
  expect([all.length, print(all.map((t) => `${t.id} ${t.party.map((p) => `${p.key}@${p.level}`).join(',')}`))]).toEqual([461, 'ddaf49c2b7d3dee3']);
  const items = Object.values(w.routeItems).flatMap((r) => [...r.field, ...r.hidden]);
  expect([items.length, print(items.map((e) => `${e.id} ${e.item} ${e.qty}`))]).toEqual([559, '423e74f1cdaa1c13']);
  expect(new Set(items.map((e) => e.id)).size).toBe(559);
  expect(print(w.berryFields.flatMap((f) => f.soils.map((s) => s.join())))).toBe('cfaba14829617a90');
  expect([w.people.length, print(w.people.map((p) => p.id))]).toEqual([53, '0fec94514187a617']);
  expect(print(db.story.stages.flatMap((s) => [s.unlockHm && `hm ${s.unlockHm}`, s.unlockFly && `fly ${s.unlockFly}`, ...(s.rewardItems || []).map((i) => `${i.slug} ${i.qty}`)]).filter(Boolean))).toBe('c94cb89b7d35ed1d');
});

/**
 * 원작에서 장소 이름마다 있는 것: 이름 | 그 이름이 뜨는 맵(도구 id의 앞머리) | 트레이너 | 야생 종.
 * 한 장소는 원작 이름 하나만 갖는다. 길 하나가 두 맵으로 갈리면 이름에 북쪽·남쪽을 붙여 두 장소로 친다.
 */
const ORIGIN = `
201번도로 | route_201 |  | 396 399 401
202번도로 | route_202 | youngster_tristan lass_natalie youngster_logan | 396 399 401 403
203번도로 | route_203 | youngster_michael youngster_dallas lass_kaitlin youngster_sebastian lass_madeline | 41 54 55 63 118 119 129 130 396 399 401 403
무쇠탄갱 | oreburgh_mine | worker_colin worker_mason | 41 74 95
무쇠시티 | oreburgh_city | youngster_jonathon youngster_darius |
축복시티 | jubilife_city | galactic_grunt_jubilife_city_1 galactic_grunt_jubilife_city_2 |
204번도로 남쪽 | route_204_south | lass_samantha youngster_tyler lass_sarah | 41 54 55 118 119 129 130 265 396 399 401 403 406
204번도로 북쪽 | route_204_north | bug_catcher_brandon aroma_lady_taylor twins_liv_and_liz | 41 54 55 118 119 129 130 265 396 399 401 403 406
골짜기발전소 앞 | valley_windworks | galactic_grunt_valley_windworks_1 | 72 73 90 129 130 403 417 418 422 423 456 457
꽃향기의 꽃밭 | floaroma_meadow | galactic_grunt_floaroma_meadow_1 galactic_grunt_floaroma_meadow_2 |
골짜기발전소 |  | galactic_grunt_valley_windworks_2 galactic_grunt_valley_windworks_3 |
205번도로 남쪽 | route_205_south | hiker_daniel aroma_lady_elizabeth picnicker_siena battle_girl_kelsey camper_jacob hiker_nicholas picnicker_karina camper_zackary | 72 73 90 129 130 399 417 418 422 423 456 457
영원의숲 | eterna_forest | bug_catcher_jack psychic_elijah lass_briana bug_catcher_phillip psychic_kody psychic_lindsey bug_catcher_donald psychic_rachael | 92 163 265 266 267 268 269 399 401 406 427
영원시티 | eterna_city | lass_caroline aroma_lady_jenna aroma_lady_angela beauty_lindsay | 54 55 129 130 339 340
영원시티 · 갤럭시단 영원빌딩 | team_galactic | galactic_grunt_team_galactic_eterna_building_1f_1 galactic_grunt_team_galactic_eterna_building_2f_1 galactic_grunt_team_galactic_eterna_building_1f_2 galactic_grunt_team_galactic_eterna_building_2f_2 galactic_grunt_team_galactic_eterna_building_3f scientist_travon |
사이클링로드 | route_206_f3 | cyclist_axel cyclist_megan cyclist_james cyclist_nicole cyclist_john cyclist_ryan cyclist_rachel cyclist_kayla |
미혹의동굴 | wayward_cave | lass_cassidy hiker_reginald picnicker_ana hiker_lorenzo camper_diego picnicker_tori youngster_wayne collector_terry camper_parker ruin_maniac_gerald | 41 74 95 436 443
207번도로 | route_207 | hiker_kevin hiker_justin picnicker_lauren camper_anthony youngster_austin battle_girl_helen | 41 66 74 77 401
연고시티 | hearthome_city | youngster_donny lass_molly ace_trainer_allen ace_trainer_catherine school_kid_chance school_kid_mackenzie |
209번도로 | route_209 | poke_kid_danielle breeder_albert breeder_jennifer cowgirl_shelley jogger_richard jogger_raul twins_emma_and_lil young_couple_ty_and_sue | 41 54 55 113 118 119 129 130 280 315 355 397 400
신수유적 | solaceon_ruins | ruin_maniac_karl | 201
215번도로 | route_215 | black_belt_nathaniel ruin_maniac_calvin black_belt_gregory jogger_craig jogger_scott ace_trainer_dennis black_belt_derek ace_trainer_maya | 63 64 108 123 183 397
장막시티 | veilstone_city | black_belt_darren black_belt_rafael black_belt_colby black_belt_jeffery galactic_grunt_veilstone_city_1 galactic_grunt_veilstone_city_2 |
214번도로 | route_214 | ruin_maniac_bryan collector_douglas psychic_mitchell ruin_maniac_ronald pi_carlos collector_brady collector_jamal beauty_devon psychic_abigail | 41 54 55 74 75 111 118 119 129 130 228
213번도로 | route_213 | fisherman_kenneth swimmer_sheltin swimmer_evan swimmer_mary swimmer_haley tuber_jared tuber_chelsea beauty_cyndy sailor_paul | 72 73 129 130 223 224 278 418 422 423 441
호텔 그랜드레이크 | grand_lake |  |
들판시티 | pastoria_city | sailor_damian fisherman_walter tuber_jacky tuber_caitlyn sailor_samson fisherman_erick | 72 73 129 130 223 224 278 422 423
입지호수 근처 | valor_lakefront | galactic_grunt_valor_lakefront | 203 228 397 400 402
봉신마을 | celestic_town | galactic_grunt_celestic_town | 54 55 118 119 129 130 341 342
218번도로 | route_218 | fisherman_miguel fisherman_luc sailor_skyler guitarist_tony | 72 73 122 129 130 419 422 423 441 456 457
운하시티 | canalave_city | worker_gerardo worker_gary black_belt_david worker_jackson black_belt_ricky ace_trainer_cesar ace_trainer_breanna | 72 73 120 129 130 422 423 456 457
강철섬 | iron_island | worker_noel hiker_damon worker_quentin black_belt_kendal galactic_grunt_iron_island_1 galactic_grunt_iron_island_2 camper_lawrence picnicker_summer worker_braden hiker_maurice battle_girl_tyler worker_brendon ace_trainer_jonah ace_trainer_brenda | 41 42 72 73 74 75 95 129 130 208 211 278 279 456 457
입지호수 | lake_valor | galactic_grunt_lake_valor_1 galactic_grunt_lake_valor_2 galactic_grunt_lake_valor_3 | 54 55 118 119 129 130 397 400
진실호수 | lake_verity | galactic_grunt_lake_verity_1 galactic_grunt_lake_verity_2 galactic_grunt_lake_verity_3 galactic_grunt_lake_verity_4 | 54 55 118 119 129 130 396 399
진실호수 근처 | verity_lakefront |  |
216번도로 | route_216 | skier_bradley skier_kaitlyn ace_trainer_blake ace_trainer_laura black_belt_philip ace_trainer_garrett ace_trainer_maria skier_edward skier_andrea | 41 75 215 307 361 459
217번도로 | route_217 | skier_bjorn black_belt_luke ace_trainer_dalton skier_shawn skier_lexie skier_madison ninja_boy_matthew ninja_boy_ethan ace_trainer_olivia | 215 220 361 459
선단시티 | snowpoint_city | ace_trainer_sergio ace_trainer_brenna ace_trainer_anton ace_trainer_savannah ace_trainer_alicia ace_trainer_isaiah |
예지호수 | lake_acuity |  | 54 55 118 119 129 130 215 361 400 459
장막시티 · 갤럭시단 본부 | galactic_hq | galactic_grunt_galactic_hq_1f galactic_grunt_galactic_hq_2f_1 galactic_grunt_galactic_hq_3f_1 scientist_fredrick galactic_grunt_galactic_hq_2f_2 galactic_grunt_galactic_hq_2f_3 scientist_darrius galactic_grunt_galactic_hq_3f_2 galactic_grunt_galactic_hq_3f_3 galactic_grunt_galactic_hq_3f_4 galactic_grunt_galactic_hq_b2f_1 galactic_grunt_galactic_hq_b2f_2 |
천관산 | mt_coronet_1f_tunnel mt_coronet_2f mt_coronet_3f mt_coronet_4f mt_coronet_5f mt_coronet_6f mt_coronet_outside | galactic_grunt_mt_coronet_tunnel_room_1 galactic_grunt_mt_coronet_tunnel_room_2 galactic_grunt_mt_coronet_tunnel_room_3 galactic_grunt_mt_coronet_4f_1 galactic_grunt_mt_coronet_5f_1 galactic_grunt_mt_coronet_6f galactic_grunt_mt_coronet_3f_2 galactic_grunt_mt_coronet_3f_1 galactic_grunt_mt_coronet_4f_2 galactic_grunt_mt_coronet_5f_2 | 35 41 42 67 75 129 130 147 148 164 299 308 339 340 358 359 433 437 459 460
천관산 정상 |  | galactic_grunt_spear_pillar_1 galactic_grunt_spear_pillar_2 commander_mars_spear_pillar |
222번도로 | route_222 | fisherman_george fisherman_brett fisherman_alec sailor_marc fisherman_cole policeman_thomas beauty_nicola tuber_conner rich_boy_trey sailor_luther tuber_holly poke_kid_janet | 72 73 81 82 125 129 130 223 224 278 279 404 419 441
물가시티 | sunyshore_city | guitarist_jerry ace_trainer_zachery school_kid_tiera school_kid_forrest poke_kid_meghan ace_trainer_destiny guitarist_preston guitarist_lonnie | 72 73 120 129 130 223 224 278 279
223번수로 | route_223 | swimmer_wesley swimmer_aubree swimmer_oscar swimmer_colton swimmer_crystal sailor_zachariah swimmer_ricardo swimmer_francisco swimmer_troy swimmer_miranda swimmer_paige swimmer_cassandra swimmer_gabrielle | 73 129 130 223 224 279 320 321 458
챔피언로드 | victory_road_1f victory_road_2f victory_road_b1f | psychic_bryce black_belt_miles bird_keeper_hana dragon_tamer_clinton ace_trainer_mariah veteran_edgar ace_trainer_omar veteran_clayton ace_trainer_sydney double_team_al_and_kay psychic_valencia ace_trainer_henry dragon_tamer_ondrej double_team_jo_and_pat | 42 75 82 95 111 112 129 130 184 208 419 444
파이트에리어 |  | leader_volkner_fight_area elite_four_flint_fight_area |
하드마운틴 | stark_mountain | dragon_tamer_darien dragon_tamer_drake dragon_tamer_kenny ace_trainer_keenan veteran_harlan commander_mars_stark_mountain commander_jupiter_stark_mountain ace_trainer_kassandra ace_trainer_skylar ace_trainer_natasha psychic_chelsey psychic_sterling bird_keeper_krystal black_belt_ray ace_trainer_stefan ace_trainer_jasmin black_belt_jarrett ace_trainer_abel ace_trainer_monique | 22 42 75 109 110 111 112 218 219 227 322 323
선단신전 | snowpoint_temple |  | 42 124 215 238
귀혼동굴 | turnback_cave |  | 42 92 93 355 356 358 433 436 437
대습초원 | great_marsh |  |
로스트타워 | route_209_lost | youngster_oliver pokefan_leonard roughneck_kirby pokefan_rebekah young_couple_mike_and_nat belle_and_pa_beth_and_bob | 41 42 92 355
숲의양옥집 | old_chateau |  | 92
225번도로 | route_225 | bird_keeper_audrey ace_trainer_rodolfo ranger_ashlee psychic_daisy dragon_tamer_geoffrey ace_trainer_deanna ranger_dwayne ace_trainer_quinn | 19 20 21 22 54 55 67 75 129 130 339 340 354
226번수로 | route_226 | swimmer_wade swimmer_lydia bird_keeper_geneva dragon_tamer_stanley ace_trainer_graham | 19 20 22 67 73 75 116 117 129 130 278 279 354 369
227번도로 | route_227 | ranger_felicia black_belt_griffin ace_trainer_mikayla ace_trainer_saul | 22 42 60 61 75 110 111 112 129 130 227 322 323 339 340
228번도로 | route_228 | psychic_corbin ranger_krista ace_trainer_jose dragon_tamer_keegan ace_trainer_moira ranger_kyler ace_trainer_meagan black_belt_davon | 50 51 60 61 112 129 130 331 332 339 340 450
229번도로 | route_229 | ace_trainer_sandra ranger_deshawn ace_trainer_felix ace_trainer_dana | 16 118 119 129 130 166 168 267 269 283 284 313 314 315
230번수로 | route_230 | swimmer_joanna swimmer_mallory swimmer_kurt swimmer_glenn swimmer_sophia swimmer_sam | 43 44 69 70 73 129 130 223 224 278 279 315 320 321 364 419
챔피언로드 안쪽 | victory_road_1f_room | veteran_terrell dragon_tamer_joe ace_trainer_micah ace_trainer_brandi psychic_landon black_belt_eddie ace_trainer_arthur ace_trainer_clarice psychic_deandre psychic_kendra bird_keeper_autumn veteran_brenden | 42 75 87 95 129 130 131 184 208 419 444
224번도로 | route_224 | veteran_armando ace_trainer_ruben psychic_brittney black_belt_carl psychic_maxwell ace_trainer_jamie ruin_maniac_larry dragon_tamer_hayden | 43 44 69 70 73 129 130 223 224 267 269 279 315 370 419 423
천관산 1층 | mt_coronet_1f_north mt_coronet_1f_south mt_coronet_b1f |  | 35 41 42 66 67 74 75 129 130 173 299 307 339 340 433 436
208번도로 | route_208 | hiker_robert black_belt_kyle aroma_lady_hannah hiker_alexander hiker_jonathan fisherman_cody artist_william | 41 54 55 118 119 129 130 280 315 399 400 406
211번도로 서쪽 | route_211_west | bird_keeper_alexandra hiker_louis ninja_boy_zach | 41 66 163 307 399 433 436
211번도로 동쪽 | route_211_east | ruin_maniac_harry black_belt_sean bird_keeper_katherine ninja_boy_nick | 41 67 75 164 307 433 436
212번도로 북쪽 | route_212_north | gentleman_jeremy policeman_caleb rich_boy_jason lady_melissa socialite_reina policeman_bobby policeman_alex policeman_dylan | 54 55 118 119 129 130 183 280 281 315 397
212번도로 남쪽 | route_212_south | ranger_taylor fisherman_josh fisherman_juan fisherman_travis ranger_allison ranger_jeffrey policeman_danny scientist_stefano collector_dean scientist_shaun parasol_lady_alexa parasol_lady_sabrina | 72 73 129 130 195 223 224 418 422 423 453
219번도로 | route_219 | tuber_trenton tuber_mariel | 72 73 129 130 278 279 456 457
220번수로 | route_220 | swimmer_erica swimmer_jessica swimmer_adrian swimmer_vincent swimmer_katelyn swimmer_claire swimmer_erik | 72 73 129 130 170 278 279 456 457
221번도로 | route_221 | swimmer_dillon swimmer_vanessa fisherman_cory ace_trainer_shannon collector_ivan ace_trainer_jake | 72 73 129 130 185 203 278 279 315 419 456 457
무쇠게이트 | oreburgh_gate | camper_curtis picnicker_diana veteran_grant | 41 42 54 55 74 129 130 339 340
험한 샛길 | ravaged_path |  | 41 42 54 55 129 130 339 340
골풀무제철소 | fuego_ironworks | worker_dillan worker_holden worker_conrad | 72 73 81 90 126 129 130 419 422 423 456 457
205번도로 북쪽 | route_205_north | fisherman_joseph fisherman_andrew fisherman_zachary | 54 55 129 130 163 265 266 267 268 269 339 340 399 401 406
206번도로 | route_206 | hiker_theodore | 41 66 74 77 207 402
210번도로 남쪽 | route_210_south | ninja_boy_fabian ninja_boy_brennan twins_teri_and_tia ninja_boy_bruce jogger_wyatt breeder_kahlil breeder_amber belle_and_pa_ava_and_matt rancher_marco | 74 77 113 123 163 164 315 397
카페 산장 |  | collector_fernando collector_edwin waitress_kati |
210번도로 북쪽 | route_210_north | ace_trainer_ernest ace_trainer_alyssa ninja_boy_joel ninja_boy_nathan ninja_boy_davido dragon_tamer_patrick bird_keeper_brianna double_team_zac_and_jen veteran_brian black_belt_adam | 54 55 66 67 123 129 130 163 164 307 333 339 340 400
레스토랑 |  | artist_ismael rich_boy_roman gentleman_leonardo collector_eugene school_kid_esteban veteran_emanuel cameraman_darryl pi_kendrick scientist_emilio |
매니아 터널 | maniac_tunnel ruin_maniac |  | 74 449
포켓몬저택 | pokemon_mansion | maid_belinda maid_sophie maid_emily maid_elena maid_clare rich_boy_liam lady_celeste |
포켓몬저택 뒤뜰 | trophy_garden |  | 25 172 315 397 402
예지호수 근처 | acuity_lakefront |  | 215 220 361 459
송별의 샘 | sendoff_spring |  | 42 55 75 118 119 129 130 356 397 400 433
떡잎마을 | twinleaf_town |  | 54 55 118 119 129 130
트레이너즈스쿨 | trainers_school | school_kid_harrison school_kid_christine |
신수마을 | solaceon_town |  |
포켓몬리그 | pokemon_league |  | 73 129 130 223 224 278 279 370
서바이벌에리어 | survival_area |  |
리조트에리어 | resort_area |  |
`.trim().split('\n').map((line) => {
  const [name, maps, people, kinds] = `${line} `.split('|').map((x) => x.trim().split(' ').filter(Boolean));
  return { name: name.join(' '), maps, people, kinds };
});
/** 다른 이름이 한 장소에 남아 있어도 되는 곳과 까닭. 새로 넣으려면 먼저 나눌 수 없는지 본다. */
const SAME_PLACE = [
  // [장소, 그 안에 있는 이름, 거기 있는 것, 까닭]
  ['축복시티', '트레이너즈스쿨', ['school_kid_harrison', 'school_kid_christine', 'trainers_school_f1'], '도시 안의 건물 한 채. 체육관·포켓몬센터처럼 도시의 단추로 들어간다'],
  ['213번도로', '호텔 그랜드레이크', ['grand_lake_route_213_northeast_house_h1'], '213번도로로만 문이 난 방 하나에 숨은 도구 하나뿐'],
  ['진실호수', '진실호수 근처', ['verity_lakefront_h1'], '호수 앞 빈터. 사람도 야생도 없이 숨은 도구 하나뿐'],
  ['들판시티', '입지호수 근처', ['galactic_grunt_valor_lakefront'], '들판시티에서 달아나는 단원을 쫓아가는 한 장면의 마지막 승부'],
];
/** 원작 맵에 없는 우리 사람, 원작 표에 없는 우리 야생(꿀·이벤트로 나오는 종을 풀숲에 넣은 것 등) */
const OUR_PEOPLE = 'black_belt_kosu psychic_hami reporter_kinsey cameraman_tevin idol_grace poke_kid_ariel interviewers_roxy_and_oli clown_lee guitarist_arturo'.split(' ');
const OUR_KINDS = { '꽃향기의 꽃밭': '190 214 412 415 420 446', 영원의숲: '198 200', '218번도로': '431', '222번도로': '262', 하드마운틴: '89', '천관산 1층': '349', '206번도로': '434', '매니아 터널': '201' };

test('한 장소에는 원작 이름이 하나뿐이다: 모든 트레이너·도구·야생이 제 이름의 장소에 있다', () => {
  const towns = Object.fromEntries(w.towns.map((t) => [t.id, t.nameKo]));
  const own = (p) => towns[w.stageToTownId[p.id]] || towns[p.id] || p.locationKo || p.nameKo;
  const at = (id) => own([...db.story.stages, ...w.towns].find((p) => p.id === id));
  const row = Object.fromEntries(ORIGIN.map((o) => [o.name, o]));
  expect(Object.keys(row)).toHaveLength(ORIGIN.length);
  const nameOf = { person: Object.fromEntries(ORIGIN.flatMap((o) => o.people.map((id) => [id, o.name]))) };
  const maps = ORIGIN.flatMap((o) => o.maps.map((m) => [m, o.name])).sort((a, b) => b[0].length - a[0].length);
  nameOf.item = (id) => maps.find(([m]) => id === m || id.startsWith(`${m}_`))?.[1];
  const wrong = [];
  const used = new Set();
  const check = (here, name, id, what) => {
    if (name === here) return;
    const i = SAME_PLACE.findIndex(([place, inside, ids]) => place === here && inside === name && ids.includes(id));
    if (i >= 0) used.add(`${i} ${id}`);
    else wrong.push(`${here}에 ${name || '모르는 곳'}의 ${what} ${id}`);
  };
  let count = 0;
  for (const p of [...db.story.stages, ...w.towns]) {
    const here = own(p);
    for (const t of [...(p.trainers || []), ...(p.extraTrainers || [])]) {
      count += 1;
      if (!OUR_PEOPLE.includes(t.id)) check(here, nameOf.person[t.id], t.id, '트레이너');
    }
    for (const x of [...(w.routeItems[p.id]?.field || []), ...(w.routeItems[p.id]?.hidden || [])]) {
      count += 1;
      check(here, nameOf.item(x.id), x.id, '도구');
    }
    const ours = (OUR_KINDS[here] || '').split(' ');
    for (const e of p.encounters?.pool || []) {
      if (e.guest || e.championOnly || e.daily || ours.includes(e.key)) continue; // our own guests are not on the tables of the original
      count += 1;
      if (!row[here]?.kinds.includes(e.key)) wrong.push(`${here}의 표에 없는 야생 ${e.key}`);
    }
  }
  expect(wrong).toEqual([]);
  expect(count).toBeGreaterThan(1500);
  expect(used.size, '쓰지 않는 예외는 지운다').toBe(SAME_PLACE.reduce((n, [, , ids]) => n + ids.length, 0));
  // What is written on things names the place they are in, never another one (the longest name in the words counts).
  const names = [...new Set([...ORIGIN.map((o) => o.name), ...db.story.stages.map(own)])].sort((a, b) => b.length - a.length);
  const says = (here, text, what) => {
    const named = names.find((n) => (text || '').includes(n));
    if (named && !here.startsWith(named) && !named.startsWith(here) && !SAME_PLACE.some(([place, inside]) => place === here && inside === named)) wrong.push(`${here}의 ${what}: ${text}`);
    else if (/(북|남|동|서)쪽$/.test(here) && named && here !== named) wrong.push(`${here}의 ${what}가 어느 쪽인지 말하지 않는다: ${text}`);
  };
  for (const p of [...db.story.stages, ...w.towns]) {
    for (const x of [...(w.routeItems[p.id]?.field || []), ...(w.routeItems[p.id]?.hidden || [])]) says(own(p), x.labelKo, '도구');
    for (const x of p.encounters?.spots || []) says(own(p), x.nameKo, '풀숲');
  }
  for (const x of w.honeyTrees) says(at(x.stageId), x.nameKo, '꿀나무');
  for (const x of w.people.filter((y) => y.at || y.stageId)) says(at(x.at || x.stageId), x.placeKo, '주민');
  for (const x of w.berryFields.filter((y) => y.at || y.stageId)) says(at(x.at || x.stageId), x.placeKo, '흙');
  expect(wrong).toEqual([]);
});

/* ------------------------------------------------ ② 로스트타워 */

const [ROAD, TOWER] = ['ch06_route_209', 'side_lost_tower'];
const GRANNIES = ['tower_spell', 'tower_cleanse'];
const seen = (rs, at) => P.peopleAt(db, rs, at).map((p) => p.id);

test('로스트타워: 여섯 명을 이기고 꼭대기까지 올라야 두 할머니를 만나고, 안개제거가 있어야 부적을 받는다', () => {
  const rs = save('ch06_solaceon_town', ROAD);
  expect(rs.hms).not.toContain('defog');
  for (const id of GRANNIES) expect(P.peopleAt(db, rs, ROAD).map((p) => p.id), id).not.toContain(id);
  expect(story.getStageGates(db, w, rs).find((g) => g.to === TOWER)).toMatchObject({ labelKo: '로스트타워', unlocked: true, isStoryNext: false });
  expect(story.travelThroughGate(db, w, rs, TOWER).ok).toBe(true);
  // Nobody has to climb: the way out is open on every floor, and what was won stays won.
  let fights = 0;
  for (let i = 0; i < 99 && !rs.completedStages.includes(TOWER); i += 1) {
    expect(seen(rs, TOWER), `${fights}명`).toEqual([]);
    expect(story.getStageGates(db, w, rs).find((g) => g.to === ROAD).unlocked).toBe(true);
    if (now(rs).phase === 'trainer') {
      fights += 1;
      if (fights === 4) {
        expect(story.travelThroughGate(db, w, rs, ROAD).ok).toBe(true);
        expect(seen(rs, ROAD).filter((id) => GRANNIES.includes(id))).toEqual([]);
        expect(story.travelThroughGate(db, w, rs, TOWER).ok).toBe(true);
        expect(now(rs)).toMatchObject({ phase: 'trainer', trainerIdx: 3 });
      }
    }
    expect(story.advanceStage(db, rs, now(rs).phase === 'wild' ? 'trainer' : null, { world: w }).ok).toBe(true);
  }
  expect(fights).toBeGreaterThanOrEqual(6);
  expect(rs.completedStages).toContain(TOWER);
  expect(seen(rs, TOWER)).toEqual(GRANNIES);
  // At the top without Defog they only wait; once it is there each charm is given once.
  for (const id of GRANNIES) {
    const granny = w.people.find((p) => p.id === id);
    expect(P.personState(rs, granny), id).toBe('wait');
    expect(P.meetGiver(rs, granny), id).toMatchObject({ ok: false, items: [], lineKo: granny.waitKo });
  }
  expect([rs.bag['spell-tag'], rs.bag['cleanse-tag']]).toEqual([undefined, undefined]);
  rs.hms.push('defog');
  for (const [id, slug] of [['tower_spell', 'spell-tag'], ['tower_cleanse', 'cleanse-tag']]) {
    const granny = w.people.find((p) => p.id === id);
    expect(P.meetGiver(rs, granny), id).toMatchObject({ ok: true, items: [{ slug, qty: 1 }] });
    expect(P.meetGiver(rs, granny).ok, id).toBe(false);
    expect(rs.bag[slug]).toBe(1);
  }
});

test('로스트타워의 옛 저장: 이긴 사람과는 다시 싸우지 않고, 받은 부적은 그대로다', () => {
  const people = stage(TOWER).trainers.map((t) => t.id);
  const old = (won, done, k = 100) => normalizeRegionState({ ...save('ch15_route_222', ROAD), storyRev: 12, completedStages: before('ch15_route_222').filter((id) => !NEW.includes(id) && (k > 5 || id !== ROAD)),
    stageProgress: { ...HUB, trainerIdx: k }, trainerWins: Object.fromEntries(won.map((id) => [id, 1])), people: { done } });
  // The two who stood in the story of Route 209 are beaten with it; the other four count by name.
  const fresh = old([], []);
  expect(fresh.completedStages).not.toContain(TOWER);
  expect(seen(fresh, TOWER)).toEqual([]);
  expect(fresh.trainerWins).toMatchObject({ [people[0]]: 0, [people[1]]: 0 });
  for (const won of [[], [people[3]], [people[2], people[5]], people.slice(2, 5)]) {
    const rs = old(won, []);
    expect(story.travelThroughGate(db, w, rs, TOWER).ok).toBe(true);
    const met = [];
    for (let i = 0; i < 99 && !rs.completedStages.includes(TOWER); i += 1) {
      expect(seen(rs, TOWER)).toEqual([]);
      if (now(rs).phase === 'trainer') met.push(people[rs.stageProgress.trainerIdx]);
      story.advanceStage(db, rs, now(rs).phase === 'wild' ? 'trainer' : null, { world: w });
    }
    expect([...new Set(met)], won.join()).toEqual(people.slice(2).filter((id) => !won.includes(id)));
    expect(seen(rs, TOWER)).toEqual(GRANNIES);
  }
  expect(old(people.slice(2), []).completedStages).toContain(TOWER); // all six beaten: the top was reached
  const given = old([], GRANNIES);
  expect(given.completedStages).toContain(TOWER);
  for (const id of GRANNIES) expect(P.meetGiver(given, w.people.find((p) => p.id === id)), id).toMatchObject({ ok: false, items: [] });
});

/* ------------------------------------------------ ③ 저장 옮기기 */

/** 나누기 전: [처음 말, 마지막 말, 이야기 트레이너 차례대로] */
const OLD = {
  ch02_route_203: [0, 1, 'youngster_michael youngster_dallas lass_kaitlin youngster_sebastian lass_madeline'],
  ch02_oreburgh_mine: [6, 4, 'worker_colin worker_mason picnicker_diana'],
  ch03_route_204: [4, 1, 'lass_samantha youngster_tyler lass_sarah bug_catcher_brandon aroma_lady_taylor'],
  rt_route_205: [3, 1, 'hiker_daniel aroma_lady_elizabeth picnicker_siena battle_girl_kelsey fisherman_joseph'],
  ch05_route_206_207: [1, 4, 'hiker_kevin hiker_justin picnicker_lauren'],
  ch06_route_209: [4, 2, 'poke_kid_danielle breeder_albert breeder_jennifer youngster_oliver pokefan_leonard'],
  ch06_solaceon_town: [10, 0, ''],
  ch06_route_210_215: [8, 5, 'black_belt_nathaniel ruin_maniac_calvin black_belt_gregory jogger_craig jogger_scott ace_trainer_dennis'],
  ch07_route_214_213: [4, 3, 'ruin_maniac_bryan collector_douglas psychic_mitchell ruin_maniac_ronald fisherman_kenneth swimmer_sheltin'],
  ch11_route_216_217: [5, 4, 'skier_bradley skier_kaitlyn ace_trainer_blake skier_bjorn black_belt_luke ace_trainer_dalton'],
};
const crew = (id) => OLD[id][2].split(' ').filter(Boolean);
/** A save of rev 12 standing in `id`, still whole. */
const whole = (id, progress, extra = {}) => ({ ...save(id, id), storyRev: 12, completedStages: before(id).filter((x) => !NEW.includes(x)),
  stageProgress: { dialogueIdx: 0, trainerIdx: 0, afterDialogueIdx: 0, wildSteps: 9, wildNeed: 0, wildWins: 0, rivalDone: Boolean(progress.trainerIdx || progress.afterDialogueIdx), bossDone: false, ...progress }, ...extra });
/** Is this trainer behind the player: by name, or by the count of the place they stand in? */
const beaten = (rs, id) => rs.trainerWins[id] != null || db.story.stages.some((s) => {
  const i = (s.trainers || []).findIndex((t) => t.id === id);
  const at = rs.stageId === s.id ? rs.stageProgress : rs.stageProgressMemo[s.id];
  return i >= 0 && (rs.completedStages.includes(s.id) || (at?.trainerIdx || 0) > i);
});
/** Plays on until `goal` is done; returns the story trainers fought on the way. */
function playOn(rs, goal, name) {
  const fought = [];
  for (let i = 0; i < 900 && !rs.completedStages.includes(goal); i += 1) {
    const s = now(rs);
    const through = rs.completedStages.includes(rs.stageId) || (story.isWayThrough(db, rs, s.stage) && s.phase !== 'dialogue' && !s.must.left);
    if (through) {
      const next = story.getStageGates(db, w, rs).find((g) => g.isStoryNext);
      expect(next?.unlocked, `${name}: ${rs.stageId} → ${next?.to} ${next?.lockReasonKo}`).toBe(true);
      expect(story.travelThroughGate(db, w, rs, next.to).ok, name).toBe(true);
    } else if (s.phase === 'visit') story.enterVisit(db, rs);
    else if (!story.answerStoryAsk(db, rs, '').ok) {
      if (s.phase === 'trainer') fought.push(s.trainer.id);
      if (s.phase === 'trainer' && s.trainerIdx == null) recordTrainerWin(rs, s.trainer);
      else expect(story.advanceStage(db, rs, null, { world: w }).ok, `${name}: ${rs.stageId} ${s.phase}`).toBe(true);
    }
  }
  expect(rs.completedStages, name).toContain(goal);
  return fought;
}

test('옛 저장: 나눈 곳 어디까지 갔든 이긴 만큼 이어지고, 아무도 두 번 싸우지 않으며 갇히지 않는다', () => {
  test.setTimeout(180000);
  let count = 0;
  for (const [id, [D, A]] of Object.entries(OLD)) {
    const T = crew(id);
    const cases = [];
    for (let d = 0; d <= D; d += 1) cases.push({ dialogueIdx: d });
    for (let k = 1; k <= T.length; k += 1) cases.push({ dialogueIdx: 100, trainerIdx: k });
    for (let a = 1; a < A; a += 1) cases.push({ dialogueIdx: 100, trainerIdx: T.length, afterDialogueIdx: a });
    if (id === 'ch06_solaceon_town') for (let d = 3; d < D; d += 1) cases.push({ dialogueIdx: d, enteredAt: 3 });
    const goal = chain[chain.indexOf(id) + 2];
    for (const p of cases) for (const here of [true, false]) {
      const name = `${id} ${JSON.stringify(p)} ${here ? '서 있음' : '다른 곳에 있음'}`;
      const raw = whole(id, p);
      if (!here) Object.assign(raw, { stageId: 'ch01_sandgem_lab', stageProgressMemo: { [id]: raw.stageProgress }, stageProgress: { ...HUB }, visitedFlyIds: [...raw.visitedFlyIds, 'SANDGEM_TOWN'] });
      const rs = normalizeRegionState(copy(raw));
      count += 1;
      expect(rs.storyRev, name).toBe(STORY_REV);
      expect(copy(normalizeRegionState(copy(rs))), name).toEqual(copy(rs));
      expect(story.getStageGates(db, w, rs).some((g) => g.unlocked), name).toBe(true);
      const had = T.slice(0, p.trainerIdx || 0);
      expect(T.filter((t) => beaten(rs, t)), name).toEqual(had);
      expect(rs.party.length === 1 && rs.money === raw.money, name).toBe(true);
      const fought = playOn(rs, goal, name);
      expect(fought.filter((t) => had.includes(t)), name).toEqual([]);
      expect(new Set(fought).size, name).toBe(fought.length);
      expect(new Set(rs.hms).size, name).toBe(rs.hms.length);
      if (chain.indexOf(id) >= chain.indexOf('ch06_solaceon_town')) expect(rs.hms, name).toContain('defog');
    }
  }
  expect(count).toBeGreaterThan(150);
});

test('옛 저장: 지나온 묶음은 양쪽 다 지나온 곳이 되고, 어디에 서 있든 나갈 문이 있다', () => {
  // [지나온 옛 장소, 완료가 되는 곳, 가 본 곳이 되는 곳]
  for (const [id, done, been] of [['ch02_route_203', [], ['rt_oreburgh_gate']], ['ch03_route_204', ['ch03_route_204_south'], ['rt_ravaged_path']], ['ch05_route_206_207', [], ['rt_route_206']],
    ['ch06_solaceon_town', ['ch06_solaceon_ruins'], []], ['ch06_route_210_215', [], ['rt_route_210']], ['ch08_celestic_town', [], ['rt_route_210', 'rt_route_210_north']],
    ['ch07_route_214_213', ['ch07_route_214'], ['rt_valor_lakefront']], ['ch11_route_216_217', ['ch11_route_216'], ['rt_acuity_lakefront']]]) {
    const next = chain[chain.indexOf(id) + 1 + (NEW.includes(chain[chain.indexOf(id) + 1]) ? 1 : 0)];
    const rs = normalizeRegionState({ ...save(next, id), storyRev: 12, completedStages: before(next).filter((x) => !NEW.includes(x)) });
    expect(rs.completedStages, id).toEqual(expect.arrayContaining(done));
    for (const x of been) expect(story.isStageVisited(rs, x), `${id}: ${x}`).toBe(true);
    if (id === 'ch06_solaceon_town') expect(rs.hms.filter((x) => x === 'defog')).toHaveLength(1);
  }
  const over = 'pg_rowan_lab';
  const later = Object.keys(PLACES).filter((id) => id.startsWith('rt_') && !['rt_route_205', 'rt_route_212', 'rt_pokemon_mansion'].includes(id)); // not there in rev 12
  for (const s of db.story.stages.filter((x) => !x.postgame && x.type !== 'league' && ![...NEW, ...later].includes(x.id))) {
    const rs = normalizeRegionState({ ...save(over, s.id, { championCleared: true, stageProgress: { ...HUB } }), storyRev: 12, completedStages: before(over).filter((x) => !NEW.includes(x)) });
    expect(rs.stageId, s.id).toBe(s.id);
    expect(story.getStageGates(db, w, rs).some((g) => g.unlocked), s.id).toBe(true);
    expect(rs.completedStages, s.id).toEqual(expect.arrayContaining(NEW));
  }
});

test('옛 저장: 하던 배틀은 같은 상대와 새 자리에서 이어지고, 이기면 그 사람이 이긴 사람이 된다', () => {
  for (const id of Object.keys(OLD)) crew(id).forEach((who, k) => {
    const trainer = [...db.story.stages].flatMap((s) => [...(s.trainers || []), ...(s.extraTrainers || [])]).find((t) => t.id === who);
    const raw = whole(id, { dialogueIdx: 100, trainerIdx: k, rivalDone: true });
    createBattle(db, { kind: 'trainer', regionState: raw, enemyTrainer: trainer, trainerIdx: k, stageId: id });
    const rs = normalizeRegionState(copy(raw));
    const b = rs.activeBattle;
    expect(b?.enemyTrainer.id, `${id} ${who}`).toBe(who);
    expect(b.stageId, who).toBe(rs.stageId);
    const s = stage(rs.stageId);
    if (b.meet) expect([b.meet.id, b.trainerIdx], who).toEqual([who, null]); // moved to another place: the battle on screen goes on by name
    else expect(s.trainers[b.trainerIdx].id, who).toBe(who);
    rs.activeBattle = null;
    if (!b.meet) rs.stageProgress.lastBattle = { kind: 'trainer', outcome: 'win', stageId: b.stageId, trainerIdx: b.trainerIdx };
    expect(story.settleBattleWin(db, rs, b, { world: w }).ok, who).toBe(true);
    expect(beaten(rs, who), who).toBe(true);
  });
});

const [NORTH, SOUTH] = ['rt_route_212_north', 'rt_route_212'];

test('옛 저장(rev 13): 212번도로에 서 있던 사람은 하던 데서 북쪽·남쪽으로 이어지고, 이긴 사람과 다시 싸우지 않는다', () => {
  const four = [...stage(NORTH).trainers, ...stage(SOUTH).trainers].map((t) => t.id);
  const home = [...stage(NORTH).trainers, ...stage(NORTH).extraTrainers].map((t) => t.id);
  const old = (k, extra = {}) => ({ ...save('pg_rowan_lab', SOUTH), storyRev: 13, stageProgress: { ...HUB, trainerIdx: k, wildSteps: 9, wildNeed: 0, wildBossDone: false, rewardClaimed: false }, ...extra });
  const load = (raw, name) => {
    const rs = normalizeRegionState(copy(raw));
    expect(rs.storyRev, name).toBe(STORY_REV);
    expect(copy(normalizeRegionState(copy(rs))), name).toEqual(copy(rs));
    // Only a place not seen yet waits, and only for the trainers still standing there.
    expect(story.getStageGates(db, w, rs).filter((g) => !g.unlocked && (story.isStageVisited(rs, g.to) || !mustCount(db, rs, stage(rs.stageId)).left)), name).toEqual([]);
    expect(story.getStageGates(db, w, rs).some((g) => g.unlocked), name).toBe(true);
    expect([rs.money, rs.party.length, rs.collectedItems], name).toEqual([raw.money, 1, raw.collectedItems]);
    return rs;
  };
  // The first two stood on the north half: who has not beaten both is still there, everyone else is in the south.
  for (let k = 0; k <= 4; k += 1) for (const done of k === 4 ? [false, true] : [false]) {
    const raw = old(k, done ? { completedStages: [...before('pg_rowan_lab'), SOUTH], stageProgress: { ...HUB } } : {});
    const rs = load(raw, `${k}명`);
    expect(rs.stageId, `${k}명`).toBe(k < 2 ? NORTH : SOUTH);
    expect(four.filter((id) => beaten(rs, id)), `${k}명`).toEqual(four.slice(0, k));
    if (done) expect(rs.completedStages).toEqual(expect.arrayContaining([NORTH, SOUTH]));
    for (const spot of ['north', 'south']) { // a radar chain says for certain where they stand
      const chained = load({ ...raw, radar: { stageId: SOUTH, spot, key: '315', level: 23, count: 3, hard: false, patches: [] } }, `${k}명 ${spot}`);
      expect([chained.stageId, chained.radar?.stageId, chained.radar?.spot, chained.radar?.count], `${k}명`).toEqual([spot === 'north' ? NORTH : SOUTH, chained.stageId, 'main', 3]);
      expect(four.filter((id) => beaten(chained, id)), `${k}명 ${spot}`).toEqual(four.slice(0, k));
    }
  }
  // A battle on the screen goes on where that person stands now, the three new rooms too.
  const crowd = (id) => [...stage(id).trainers, ...stage(id).extraTrainers];
  for (const [was, rooms] of [[SOUTH, [NORTH, SOUTH]], ['rt_valor_lakefront', ['rt_restaurant']], ['rt_route_210', ['rt_route_210', 'rt_cafe_cabin']], ['rt_pokemon_mansion', ['rt_pokemon_mansion']]]) {
    for (const room of rooms) for (const t of crowd(room)) {
      const k = was === SOUTH ? four.indexOf(t.id) : -1;
      const raw = old(k >= 0 ? k : 0, { stageId: was });
      createBattle(db, { kind: 'trainer', regionState: raw, enemyTrainer: t, trainerIdx: k >= 0 ? k : null, stageId: was });
      if (k < 0) raw.activeBattle.meet = { id: t.id, tier: 0, first: true };
      const rs = normalizeRegionState(copy(raw));
      const b = rs.activeBattle;
      expect([rs.stageId, b?.stageId, b?.enemyTrainer.id], t.id).toEqual([room, room, t.id]);
      if (k >= 0) expect(stage(room).trainers[b.trainerIdx].id).toBe(t.id);
      rs.activeBattle = null;
      if (k >= 0) rs.stageProgress.lastBattle = { kind: 'trainer', outcome: 'win', stageId: room, trainerIdx: b.trainerIdx };
      expect(story.settleBattleWin(db, rs, b, { world: w }).ok, t.id).toBe(true);
      expect(beaten(rs, t.id), t.id).toBe(true);
    }
  }
  expect(home).toHaveLength(8);
  // Whoever has been to a place knows the room it had inside it.
  for (const [was, room] of [['rt_valor_lakefront', 'rt_restaurant'], ['rt_route_210', 'rt_cafe_cabin'], ['rt_pokemon_mansion', 'rt_trophy_garden']]) {
    const rs = load(old(0, { stageId: was }), was);
    expect([rs.stageId, story.isStageVisited(rs, room)], was).toEqual([was, true]);
    expect(story.travelThroughGate(db, w, rs, room).ok && story.travelThroughGate(db, w, rs, was).ok, room).toBe(true);
  }
});

/* ------------------------------------------------ 화면 */

for (const [width, height] of [[1280, 800], [390, 664]]) {
  test(`화면: 209번도로에서 로스트타워로 들어가고, 나눈 곳마다 이름과 나가는 단추가 제대로 보인다 (${width})`, async ({ page }) => {
    test.setTimeout(120000);
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    await page.setViewportSize({ width, height });
    await page.goto(`http://127.0.0.1:${process.env.PK_PORT || '4173'}/v2/games/pokemon/data/regions.json`);
    await page.addStyleTag({ url: '/v2/style.css' });
    await page.evaluate(async () => {
      window.__pkFastAnim = true;
      document.body.innerHTML = '<div class="game-host"></div><div id="toast" hidden></div>';
      const { mount } = await import('/v2/games/pokemon/main.mjs');
      await mount(document.querySelector('.game-host'), { store: { key: 'dc-game:pokemon:split-test', set() {} }, points: { balance: () => 50, spend: () => true } });
    });
    const show = (rs) => page.evaluate(async (over) => {
      const state = window.__pkDebug.getState();
      state.currentRegion = 'sinnoh';
      Object.assign(state.regions.sinnoh, over);
      await window.__pkDebug.setState(state);
    }, rs);
    const region = () => page.evaluate(() => window.__pkDebug.getState().regions.sinnoh);
    const place = page.locator('.pk-town-name');
    const gate = (id) => page.locator(`[data-pk-gate="${id}"]`);
    const people = page.locator('[data-pk-facility="people"], [data-pk-hub-holds~="people"]');
    const shot = async (name) => { if (process.env.PK_SHOTS_DIR) { await page.waitForTimeout(300); await page.screenshot({ path: `${process.env.PK_SHOTS_DIR}/split-${name}-${width}.png` }); } };
    const read = Object.fromEntries(Object.keys(PLACES).map((id) => [id, { dialogueIdx: 100, trainerIdx: 0, wildSteps: 9 }]));

    await show(save('ch06_route_210_215', ROAD, { stageProgressMemo: { ...read, [ROAD]: undefined } }));
    await expect(place).toHaveText('209번도로');
    await expect(people).toHaveCount(0);
    await shot('209');
    await gate(TOWER).click();
    await expect.poll(async () => (await region()).stageId).toBe(TOWER);
    await expect(page.locator('.pk-header')).toContainText('로스트타워');
    await expect(people).toHaveCount(0);
    await expect(gate(ROAD)).toBeEnabled();
    await shot('tower');
    await show(save('ch06_route_210_215', TOWER, { completedStages: [...before('ch06_route_210_215'), TOWER], stageProgress: { ...HUB } }));
    await expect(people).toBeVisible();
    await people.first().click();
    for (const id of GRANNIES) await expect(page.locator(`[data-pk-destination="${id}"]`)).toBeVisible();
    await shot('tower-top');
    await page.keyboard.press('Escape');

    // The end of the story behind them, every place shows its own name and all its ways out inside the screen.
    for (const id of Object.keys(PLACES)) {
      await show(save('pg_rowan_lab', id, { championCleared: true, stageProgress: { ...HUB }, stageProgressMemo: { ...read, [id]: undefined } }));
      await expect(place, id).toHaveText(stage(id).locationKo);
      for (const g of w.gates[id].filter((x) => !x.hidden && !x.until && !x.after)) await expect(gate(g.to), `${id} → ${g.to}`).toBeVisible();
      const cut = await page.evaluate(() => [...document.querySelectorAll('.pk-controls-slot button')].filter((b) => {
        const r = b.getBoundingClientRect();
        return r.width && (r.left < 0 || r.right > innerWidth + 1 || b.scrollWidth > b.clientWidth + 1);
      }).map((b) => b.textContent));
      expect(cut, id).toEqual([]);
      await shot(`x-${id}`);
    }
    expect(errors).toEqual([]);
  });
}

test('새로 시작한 저장은 지금 판의 번호로 적힌다: regions.json의 storyRev가 옮기기와 같아야 다음에 열 때 다시 옮겨지지 않는다', () => {
  expect(json('regions').find((r) => r.id === 'sinnoh').storyRev).toBe(STORY_REV);
});

test('안내는 방향을 한 번만 말한다: `210번도로 남쪽`에서 동쪽은 `210번도로 동쪽 215번도로`', () => {
  for (const s of db.story.stages) {
    const rs = save('ch17_e4_aaron', s.id);
    const said = journeyGuide(db, rs, now(rs));
    expect(said, s.id).not.toMatch(/[동서남북]쪽 [동서남북]{1,2}쪽/);
  }
});
