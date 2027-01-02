/**
 * Pokémon (story of the region chosen + Gen 9 mechanics + Option A DS pixel art)
 * Entry module for Daily Cards v2 Game Mode (BRIDGE v1).
 */

import {
  createEmptyRegionState,
  depositManyToBank,
  depositToCrossRegionBank,
  devAddMon,
  devJumpToStage,
  disableDevMode,
  enableDevMode,
  getStoreKey,
  keepDevBackup,
  heldSave,
  holdSave,
  loadSave,
  normalizePendingAsk,
  readSave,
  recoverHere,
  repairHatchlings,
  refillDevBag,
  reorderMoves,
  reorderParty,
  resetAllGameSave,
  resetRegionSave,
  saveState,
  withdrawFromCrossRegionBank,
  withdrawManyFromBank,
} from './engine/state.mjs';
import {
  createMon,
  evolveMon,
  evolutionContext,
  getLevelUpEvolutionCandidates,
  getTypeEffectiveness,
  healParty,
  learnOrReplaceMove,
} from './engine/pokemon.mjs';
import { journeyGuide } from './engine/guide.mjs';
import { ferryWays, openFerryMenu, playFerry } from './ui/ferry.mjs';
import { teachMachine } from './engine/machines.mjs';
import { createBattle, devWinBattle, stepBattle, trainerLabel, regiveItem } from './engine/battle.mjs';
import {
  advanceStage,
  answerStoryAsk,
  arriveHome,
  enterVisit,
  getWalkingPartner,
  landHere,
  resumeGym,
  applyRepel,
  pauseRepel,
  resumeRepel,
  buyItem,
  canUsePokemonCenter,
  flyTo,
  getDevFlyLocation,
  formatStoryText,
  getAskDefault,
  getBossBattle,
  getMartStock,
  getTownMints,
  getOwnedRepels,
  getStage,
  getLegendLeads,
  mustCatch,
  findPlace,
  getStageGates,
  hiddenPlaceFrom,
  isPlaceFound,
  getWaysOut,
  getStageNextAction,
  getStageProgressSummary, pageOf,
  flyHubStage,
  getStageRevisitSpeaker,
  inLeagueChallenge,
  getTownForStage,
  getTownStageForFly,
  getTrainerBattle,
  healAtMom,
  momLine,
  pickStarter,
  resolveStorySprite,
  findWild,
  isRoadStage,
  wildBlocked,
  passWild,
  settleBattleWin,
  settleLoss,
  getLossMoney,
  whiteoutToCenter,
  withNamesSaid,
  makeWildBoss,
  settleChoice,
  settleRoamerTurn,
  sellItem,
  skipCurrentDialogues,
  startTrainerRematch,
  stepBackStory,
  travelThroughGate,
  useFieldItem,
  quickHeal,
  useFieldItems,
  usePokemonCenter,
  travelToLead,
  travelToVisitedStage,
  withJosa,
  exploreHintKo,
  isLegendSpecies,
  leadLock,
  settleRuleStages,
  syncRivalName,
} from './engine/story.mjs';
import {
  assetOf, canEnterRegion, configOf, hasFeature, loadMapInfo, loadRegion, loadShared, playerArt, professorKo, regionById, regionIdOf, regionShortKo, seasonNow, textOf,
  useRegion,
  pageOf as mapPageOf,
} from './engine/region.mjs';
import { tickDaycareProgress } from './engine/daycare.mjs';
import { nurseFindsPokerus, passPokerusDays } from './engine/pokerus.mjs';
import { noteBagOrder } from './engine/bag_order.mjs';
import { createServerSave, readServer } from './engine/cloud.mjs';
import { deviceId, keepTrial } from './engine/device_save.mjs';
import { canPay, gateCost, itemUseCost, needPointsKo, payPoints, payThenDo } from './engine/points.mjs';
import { searchSpots, swarmToday, VIA_KO, wildBattleOpts, wildIntroKo, wildPool } from './engine/wild.mjs';
import { POKE_RADAR } from './engine/radar.mjs';
import { countFinds, dowsingAt } from './engine/finds.mjs';
import { createBridgeScene } from './ui/bridge_scene.mjs';
import { createRoadScene } from './ui/road_scene.mjs';
import { settleFusion } from './engine/form_change.mjs';
import { claimStageGifts, endSkyForme, giftOffer } from './engine/gifts.mjs';
import { dayPart, setClockHour, skyOf } from './engine/clock.mjs';
import { askSwitchLine, battleItemPlan, openingEvents } from './engine/battle.mjs';
import { meetOptions } from './engine/trainers.mjs';
import { nextMeeting } from './engine/adventure.mjs';
import { payTurn, runSpeedMode } from './engine/speed.mjs';
import { boostKo, boostLeft } from './engine/exchange.mjs';
import { createStageUI } from './ui/stage.mjs';
import { closeSave, openSaveGate, openTrial } from './ui/save_gate.mjs';
import { createExchangeFeature } from './ui/exchange.mjs';
import { pickFlyMon } from './ui/pt_fly.mjs';
import { pickMoveMon, SCENES as MOVE_SCENES } from './ui/pt_move.mjs';
import { createSafariFeature } from './ui/safari.mjs';
import { createStoryReviewFeature } from './ui/story_review.mjs';
import { createGymPuzzleFeature } from './ui/gym_puzzle.mjs';
import { createDungeonPuzzleFeature } from './ui/dungeon_puzzle.mjs';
import { createTrainerTowerFeature } from './ui/trainer_tower.mjs';
import { createSootGlassFeature } from './ui/soot_glass.mjs';
import { createRegiSealFeature } from './ui/regi_seal.mjs';
import { createSoaringFeature } from './ui/soaring.mjs';
import { createSeasonsFeature } from './ui/seasons.mjs';
import { createFormChangeFeature } from './ui/form_change.mjs';
import { createHollowFeature } from './ui/hollow.mjs';
import { createPwtFeature } from './ui/pwt.mjs';
import { createInfinityTowerFeature } from './ui/infinity_tower.mjs';
import { createAvenueFeature } from './ui/avenue.mjs';
import { createMedalsFeature } from './ui/medals.mjs';
import { createHoneyFeature } from './ui/honey.mjs';
import { createBerriesFeature } from './ui/berries.mjs';
import { createUndergroundFeature } from './ui/underground.mjs';
import { createFrontierFeature } from './ui/frontier.mjs';
import { createBattlezoneFeature } from './ui/battlezone.mjs';
import { createBattlegroundFeature } from './ui/battleground.mjs';
import { createResortFeature } from './ui/resort.mjs';
import { createGiftsFeature } from './ui/gifts.mjs';
import { createTrainersFeature } from './ui/trainers.mjs';
import { createWildFeature, emptyNowKo, hasFighter, NO_FIGHTER_KO, noWildKo, REST_FIRST_KO } from './ui/wild.mjs';
import { createRadarFeature } from './ui/radar.mjs';
import { createAmityFeature } from './ui/amity.mjs';
import { createFindsFeature } from './ui/finds.mjs';
import { createGameCornerFeature } from './ui/game_corner.mjs';
import { createPeopleFeature } from './ui/people.mjs';
import { createPoffinFeature } from './ui/poffin.mjs';
import { createTownServicesFeature } from './ui/town_services.mjs';
import { createRocketTrapFeature } from './ui/rocket_trap.mjs';
import { createBugContestFeature } from './ui/bug_contest.mjs';
import { createAlphRuinsFeature } from './ui/alph_ruins.mjs';
import { createApricornFeature } from './ui/apricorn.mjs';
import { createFieldToolsFeature } from './ui/field_tools.mjs';
import { createPokeathlonFeature } from './ui/pokeathlon.mjs';
import { itemNameKo } from './engine/item_sources.mjs';
import { catchMon, turnSeason } from './engine/looks.mjs';
import { getBadgeIcon, getItemIcon, loadSpriteMetrics } from './ui/assets.mjs';
import { discIcon, itemBrief } from './ui/pt_bag.mjs';
import { createPtModal, ptSay } from './ui/pt_kit.mjs';
import { keepScroll, renderControls } from './ui/battle_controls.mjs';
import {
  ensureMenuStyles,
  renderBag,
  renderDaycareModal,
  renderDeptStoreModal,
  renderDevPanel,
  renderEvolutionModal,
  renderEvolutionChoice,
  renderFlowerShopModal,
  renderFossilModal,
  renderGiftModal,
  renderHallOfFameModal,
  renderHerbShopModal,
  renderLabEvalModal,
  renderMassageModal,
  renderMoveLearnModal,
  renderBattleDetail,
  renderParty,
  renderPCBox,
  renderPokedex,
  renderPokemonCenter,
  renderRegionHub,
  renderRotomRoomModal,
  renderArrivalChoices,
  renderJourneyLog,
  renderSaveChoiceModal,
  renderShop,
  renderSprayExpireModal,
  renderSprayPickerModal,
  renderStarterPicker,
  renderTownMap,
  renderTrainerCard,
} from './ui/menus.mjs';

/** Feature modules by their name in `features` of `regions.json`, in the order their buttons stand. `trainers` and the story review of developer mode are always on. */
const FEATURES = [
  ['wild', createWildFeature], ['radar', createRadarFeature], ['safari', createSafariFeature], ['honey', createHoneyFeature],
  ['underground', createUndergroundFeature], ['frontier', createFrontierFeature], ['battlezone', createBattlezoneFeature],
  ['battleground', createBattlegroundFeature], ['resort', createResortFeature], ['amity', createAmityFeature], ['berries', createBerriesFeature],
  ['finds', createFindsFeature], ['townServices', createTownServicesFeature], ['rocketTrap', createRocketTrapFeature], ['bugContest', createBugContestFeature],
  ['alphRuins', createAlphRuinsFeature], ['apricorn', createApricornFeature], ['fieldTools', createFieldToolsFeature],
  ['pokeathlon', createPokeathlonFeature], ['rematch', createBattlegroundFeature], ['people', createPeopleFeature], ['gameCorner', createGameCornerFeature], ['poffin', createPoffinFeature],
  ['dungeonPuzzle', createDungeonPuzzleFeature], ['trainerTower', createTrainerTowerFeature], ['gymPuzzle', createGymPuzzleFeature],
  ['sootGlass', createSootGlassFeature], ['regiSeal', createRegiSealFeature], ['soaring', createSoaringFeature],
  ['seasons', createSeasonsFeature], ['formChange', createFormChangeFeature], ['hiddenGrotto', createHollowFeature],
  ['pwt', createPwtFeature], ['infinityTower', createInfinityTowerFeature], ['joinAvenue', createAvenueFeature], ['medalRally', createMedalsFeature],
];

/**
 * The town map of `db`, kept in `db.mapInfo`. Every reader gets the same object (`loadMapInfo`): names are written into its texts.
 */
async function loadMapOf(db) {
  db.mapInfo ??= await loadMapInfo(db.region.id);
  return db.mapInfo;
}

function ensureStylesheet() {
  if (!document.getElementById('pk-game-style')) {
    const link = document.createElement('link');
    link.id = 'pk-game-style';
    link.rel = 'stylesheet';
    link.href = new URL('./style.css', import.meta.url).href;
    document.head.appendChild(link);
  }
  ensureMenuStyles();
}

function clone(v) {
  if (v === undefined) return undefined;
  if (typeof structuredClone === 'function') return structuredClone(v);
  return JSON.parse(JSON.stringify(v));
}

const DEV_SKIP_PHASES = new Set(['wild', 'trainer', 'boss', 'wildBoss']);
const DEV_HISTORY_MAX = 30;
const SPEED_MAX_TURNS = 200;
const SPEED_RETRY_MS = 250;
const SPEED_EVO_MS = 1600; // an evolution of a speed run closes by itself: the next card's points must not wait for a tap
const SPEED_WATCH_MAX = 3; // turns behind the cards: with more points waiting they are played out unseen
const SPEED_NEWS_MAX = 3;
const SPEED_ON_MSG = '스피드 모드를 켰어요. 카드로 포인트를 얻을 때마다 모험이 저절로 나아가요.';
/** Why speed mode waits. The points stay in the wallet; it goes on with the next ones earned. */
const SPEED_HOLD = Object.freeze({
  errand: '여기서 할 일을 마치면 이어서 나아가요',
  need_starter: '파트너 포켓몬을 골라 주세요',
  need_answer: '{professor}의 질문에 답해 주세요',
  need_choice: '이 선택은 직접 해 주세요',
  legendary: '여기 포켓몬은 직접 만나 보세요',
  no_party: '싸울 수 있는 포켓몬이 없어요',
  side_place: '이야기는 게이트 밖에서 이어져요',
  story_complete: '이야기를 모두 마쳤어요',
});
const LEAVE_AGAIN_MS = 3000;
const GOT_LINE_MAX = 44; // characters in two lines of the event box at 320px
const LOW_POINTS_MSG = '학습 포인트가 모자라요. 카드 학습으로 포인트를 모으면 바로 이어서 싸울 수 있어요!';
const STALE_LOAD_FAILED_MSG = '서버에 연결하지 못했어요. 잠시 뒤에 다시 눌러 주세요.';
const OFFLINE_MSG = '연결이 끊겼어요. 계속해도 괜찮아요. 연결되면 그동안의 모험도 저장돼요.';
const ONLINE_MSG = '다시 연결됐어요. 그동안의 모험을 모두 저장했어요.';
const TRIAL_MSG = '체험 중이에요. 로그인하면 지금 모험을 저장할 수 있어요.';
const OFFLINE_SHOW_MS = 10000; // a dropout shorter than this is nothing to worry anybody with
/** Why nothing is saved right now: the pill of the header, and the window behind it. */
const UNSAVED_KO = Object.freeze({
  trial: "로그인하지 않아서 저장되지 않아요. 창을 닫으면 이 모험은 사라져요. 사이트의 'Google 로그인'을 누르면 지금 모험을 저장하고 이어 할 수 있어요.",
  offline: '서버에 연결하지 못해서 저장되지 않고 있어요. 계속해도 괜찮아요. 연결되면 그동안의 모험도 함께 저장돼요. 그 전에 창을 닫으면 그만큼은 사라져요.',
  refused: '서버가 지금은 저장을 받지 않고 있어요. 계속해도 괜찮아요. 몇 분마다 다시 보내고, 저장되면 알려 드려요. 그 전에 창을 닫으면 그만큼은 사라져요.',
  closed: '지금은 서버에 저장할 수 없어요. 창을 닫으면 이 모험은 사라져요.',
});

const PAGE = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
/** The tab this page is in: a page that was reloaded is not another window. */
const TAB = (() => {
  let tab = PAGE;
  try {
    tab = sessionStorage.getItem('dc-game-pokemon-tab') || PAGE;
    sessionStorage.setItem('dc-game-pokemon-tab', tab);
  } catch {} // then it is only this page
  return tab;
})();
/** What this is played on, for the question which of two adventures goes on. */
const ON = globalThis.matchMedia?.('(pointer: coarse)').matches ? '휴대폰·태블릿' : '컴퓨터';
let games = 0;

function isLocalHost() {
  const h = globalThis.location?.hostname || '';
  return h === 'localhost' || h === '127.0.0.1';
}

/**
 * With an account the game begins once the newest save of the server is here (`openSaveGate`); without one it is played unsaved. The handle is
 * there as soon as the game stands or has to wait for the player. `early` = what `api.cloud.load()` answers, asked for beforehand.
 */
export async function mount(host, api, { early = null } = {}) {
  ensureStylesheet();
  const files = Promise.all([loadShared(), loadSpriteMetrics()]); // fetched while the save is read
  files.catch(() => {});
  if (!api?.cloud) {
    await openTrial(api);
    return startGame(host, api, null);
  }
  let game = null;
  let paused = false;
  let gone = false;
  const session = { id: `${PAGE}-${games += 1}`, tab: TAB, device: deviceId(), on: ON };
  const gate = openSaveGate(host, api, session, async (server) => {
    game = await startGame(host, api, { ...server, session });
    if (gone) game.unmount();
    else if (paused) game.pause();
  }, early);
  await gate.first;
  return {
    pause() {
      paused = true;
      game?.pause();
    },
    resume() {
      paused = false;
      game?.resume();
    },
    unmount() {
      gone = true;
      gate.close();
      return game?.unmount();
    },
  };
}

/** `server` = `{ rev, unsent, moved, session }` of the save that lies ready (`openSaveGate`), null = nothing is saved. */
async function startGame(host, api, server) {
  const isAdmin = api?.user?.isAdmin === true;
  // Sprite metrics (enemy foot alignment) load next to the game data; they never block on failure.
  await Promise.all([loadShared(), loadSpriteMetrics()]);
  const storyOf = async (id) => (await loadRegion(id)).story;
  // Read once more after a failure, then the host shows its error: an empty save here would be written over the real one.
  loadRegion(regionIdOf(heldSave(api))).catch(() => {});
  let save = await loadSave(api, storyOf).catch(() => loadSave(api, storyOf));
  if (!canEnterRegion(regionById(regionIdOf(save)), isAdmin && save.devMode === true)) save.currentRegion = null;
  /** Data of the region being played; another region is another object (`enterRegion`). */
  let db = await loadRegion(regionIdOf(save));
  useRegion(db);
  if (!save.regions) save.regions = {};
  if (!save.regions[db.region.id]) save.regions[db.region.id] = createEmptyRegionState(db.region.id);

  // Speed mode flag. state.mjs keeps only known top-level fields on save, so the flag is mirrored
  // into the region states (which keep extra fields) and read back from there.
  save.speedMode = Object.values(save.regions).some((r) => r?.speedMode === true);
  function mirrorSpeedFlag() {
    for (const r of Object.values(save.regions)) {
      if (save.speedMode === true) r.speedMode = true;
      else delete r.speedMode;
    }
  }

  // Developer mode is strictly for admin accounts. A dev save opened by anyone else is
  // rolled back to its pre-dev backup before anything is rendered.
  const rolledBack = !isAdmin && (save.devMode === true || Boolean(save.devBackup));
  if (rolledBack) {
    disableDevMode(save);
    mirrorSpeedFlag();
  }
  const makeMon = (key, level, opts) => createMon(db, key, level, opts);
  if (repairHatchlings(save, makeMon) > 0 || rolledBack) {
    await saveState(api, save);
  }
  const devOn = () => isAdmin && save.devMode === true;
  if (devOn() && save.regions[db.region.id].currentFlyId) await loadMapOf(db).catch(() => {});
  const tmState = { normal: {}, dev: {} };

  /** The map's texts name the rival too: they are filled in as soon as the file is there. */
  const readMap = () => loadMapOf(db).then(() => syncRivalName(db, getRegionState())).catch(() => {});
  readMap();
  /** The picture the place `mapId` lies on (`pages` of the map info), else the only one. */
  const mapImage = (mapId = '') => mapPageOf(db.mapInfo, mapId)?.image?.src || assetOf(db, 'map') || '';

  let disposed = false;
  let busy = false;
  let loadingRegion = false; // the files of another region are being read (`busy` as well)
  let paused = false;
  /** A battle is decided and its scene plays: the catch, the prize and the levels are in, the story is not. Nothing is saved or shared until both are. */
  let settling = false;
  let speedRunning = false;
  let pendingSpeedBudget = 0;
  let speedTimer = null;
  let speedIdleReason = '';
  const speedNews = []; // event lines of the run going on
  let battleSubView = 'root'; // root | moves | bag | item (use `battleItem` or not) | party | target (who gets `battleItem`)
  let battleItem = '';
  let bagTab = 'balls';
  let lowPointsMsg = '';
  /** Mom's house and the Pokémon Center. */
  const INDOORS = { bg: 'bg/indoors_1_day.png', enemyGround: 'grounds/indoors_enemy_all.png', playerGround: 'grounds/indoors_player_all.png' };
  let whiteoutMode = false;
  let whiteoutLines = []; // told in the dark, one by one
  let whiteoutPlace = '';
  let whiteoutHome = false;
  let nurseSays = ''; // the nurse's line after a defeat, said once
  let momSays = ''; // Mom's greeting for this stay at home (not persisted)
  let landing = false; // the bird is still coming down: the town map stays until it lands
  let activeModal = null;
  let lastBattleText = '';
  let modalOpen = false;
  let skipCutOnce = false; // "건너뛰기" lands on the next scene without its caption cut
  let advancing = false; // a line advance is being saved: a second tap must not move on twice
  /** What follows a battle or an item, one window after the other: `{ kind: 'move' | 'evo' | 'evolved', mon, … }`. `later` puts it in. */
  const pendingPostBattleQueue = [];
  let asking = null; // the question on screen, out of that queue
  const waitingAsks = []; // questions of the save (`rs.pendingAsk`): asked as soon as nothing else is going on
  // Story dialogue session state (not persisted)
  const healedKeys = new Set(); // lines that have healed since the last battle: drawn again they do not heal again
  let choiceReplyQueue = null; // { key, lines, idx, retry }
  // Dev mode "← 직전으로": progress snapshots taken right before each progress change (not persisted).
  const devHistory = [];

  const isEmbedded = () => {
    try {
      return api?.isEmbedded?.() === true;
    } catch {
      return false;
    }
  };

  /** Where the player stands right now: a line about something belongs to the place it happened at. */
  const placeKey = () => {
    const rs = getRegionState();
    return [save.currentRegion, rs.currentFlyId || rs.stageId, rs.currentFlyId ? '' : rs.stageProgress?.enteredAt ?? ''].join('|');
  };

  // Short alerts stay inside the game (top of the stage, or of an open game modal): the site toast
  // sits at the bottom of the screen and covered the buttons on phones.
  const toast = (msg) => {
    if (!msg || disposed) return;
    try {
      stageUI.notify(String(msg), { place: placeKey(), container: modalOpen && activeModal?.isConnected ? activeModal : null });
    } catch {
      if (api?.toast) api.toast(String(msg));
    }
  };
  // Event lines (item found, badge, heal, evolution…) go to the dialogue box; a tap / key moves on.
  // Speed mode plays by itself: there they are told together when the run is over (`tellSpeedRun`).
  const announce = (text, { item = '', icon = '', stay = false } = {}) => {
    if (!text || disposed) return;
    if (speedRunning) {
      speedNews.push(String(text));
      return;
    }
    try {
      const disc = item.startsWith('tm-') && db.moves[item.slice(3)];
      const src = icon || (disc ? discIcon(disc.type) : item ? getItemIcon(db.items?.[item] || item) : '');
      stageUI.announce(String(text), { icon: src || '', stay, place: placeKey() });
    } catch {
      toast(text);
    }
  };
  /** `○○을 / ○○를 손에 넣었다!` (with `N개를` for more than one). */
  const gotItemLine = (nameKo, qty = 1, prefix = '') => gotLine([qty > 1 ? `${nameKo} ${qty}개` : nameKo], prefix);
  /** `발전소키와 달콤한꿀 10개를 손에 넣었다!` */
  const gotLine = (names, prefix = '') => {
    const last = withJosa(names.at(-1), '을', '를');
    const rest = names.slice(0, -1).map((n, i, all) => (i === all.length - 1 ? withJosa(n, '과', '와') : `${n},`));
    return `${prefix}${[...rest, last].join(' ')} 손에 넣었다!`;
  };
  /** Everything received at once in one line; a new one starts where two lines of the smallest box are full. */
  function announceItems(items, prefix = '') {
    const nameOf = (it) => (it.qty > 1 ? `${it.nameKo} ${it.qty}개` : it.nameKo);
    const groups = [];
    for (const it of items) {
      const group = groups.at(-1);
      if (group && gotLine([...group, it].map(nameOf), prefix).length <= GOT_LINE_MAX) group.push(it);
      else groups.push([it]);
    }
    for (const group of groups) {
      announce(gotLine(group.map(nameOf), prefix), { item: (group.find((it) => db.items?.[it.slug]?.icon) || group[0]).slug });
    }
  }

  const world = () => db.world || null;
  let townMessageOnce = ''; // one-off line for the next town scene (Mom's heal …)
  let below = ''; // the stage whose water the player dived into last: its picture is the one from below until something is done above again (not persisted)
  // "○○ 클리어!" belongs to the visit that cleared the road; leaving and coming back is a plain revisit.
  let roadVisit = { key: '', clearedOnArrival: false };

  /** Town of a Fly destination (`currentFlyId` = a map id such as `JUBILIFE_CITY`). */
  function townForFly(flyId) {
    const w = world();
    if (!flyId || !w?.stageToMapId) return null;
    if (devOn()) {
      const entry = getDevFlyLocation(db.mapInfo, flyId);
      if (entry) return w.towns.find((town) => town.mapId === flyId)
        || { mapId: flyId, nameKo: entry.nameKo, mapImage: mapImage(flyId), facilities: [], hasCenter: false };
    }
    for (const [stageId, mapId] of Object.entries(w.stageToMapId)) {
      if (mapId !== flyId) continue;
      const town = getTownForStage(w, stageId);
      if (town) return town;
    }
    return null;
  }

  /** Day Care + party eggs: `ticks` units of play. Hatches and new eggs are announced. */
  function tickDaycare(rs, ticks = 1) {
    if (devOn() || !rs) return null;
    let res = null;
    try {
      res = tickDaycareProgress(db, rs, makeMon, Math.max(1, Math.floor(ticks) || 1));
    } catch (err) {
      console.error('pokemon daycare tick error', err);
      return null;
    }
    for (const mon of res?.hatched || []) {
      const nameKo = db.pokedex.species[mon.key]?.nameKo || mon.nickname || '포켓몬';
      announce(`축하합니다! 알이 부화해서 ${withJosa(nameKo, '이', '가')} 태어났다!`);
    }
    if (res?.eggCreated) announce('키우미집 할아버지: 맡긴 포켓몬이 알을 가지고 있었단다!');
    return res;
  }

  /** Road item pickups returned by advanceStage. */
  function showRoadFinds(adv) {
    const items = adv?.roadItems || [];
    for (const where of new Set(items.map((it) => it.labelKo))) announceItems(items.filter((it) => it.labelKo === where), where ? `${where}에서 ` : '');
    if (adv?.hiddenItem) {
      const hid = adv.hiddenItem;
      announce(gotItemLine(hid.nameKo, hid.qty, hid.quest ? '숨은 도구 ' : '다우징 반응! 숨은 도구 '), { item: hid.slug });
    }
  }

  const clearedCount = () => Object.values(save.regions).reduce((n, r) => n + (r?.completedStages?.length || 0), 0);
  let sharedCleared = clearedCount();
  let viewReady = false;

  let stale = false; // another window went on with this save: nothing of this one is saved or paid for until one of the two is chosen
  /** Keeps the save on this page; `server` takes it from there (`persist`). */
  const writeSave = () => saveState(api, save);

  let toldOffline = false;
  let offlineTimer = null;
  /** Why the game is not being saved, '' = it is. */
  const unsavedKind = () => (!api?.cloud ? 'trial' : toldOffline && sync.status() !== 'saved' ? 'offline' : '');
  function showSaveStatus() {
    if (!disposed) stageUI.updateHeader({ unsaved: unsavedKind() });
  }
  function openSaveInfo() {
    const kind = sync.refused() ? 'refused' : unsavedKind();
    if (!kind || busy || modalOpen) return;
    stageUI.hideNotice?.();
    openModal(createPtModal({
      name: 'save-info', title: '저장 안 됨', size: 'pk-modal-sm', cls: 'pk-win', onClose: closeModal, bodyChildren: [ptSay(UNSAVED_KO[kind === 'trial' && api?.user?.email ? 'closed' : kind])],
    }).backdrop);
  }

  const sync = createServerSave({
    cloud: api?.cloud,
    session: server?.session,
    ours: (other) => String(other?.id).startsWith(`${PAGE}-`),
    spentOf: (kept) => Object.values(kept?.regions || {}).reduce((n, rs) => n + (Number(rs?.pointsSpent) || 0), 0),
    getSave: () => heldSave(api), // as it was last kept: never half way through something
    blocked: () => stale || devOn() || Boolean(save.devBackup) || heldSave(api)?.devMode === true || Boolean(heldSave(api)?.devBackup),
    inBattle: () => Boolean(save.currentRegion && getRegionState().activeBattle && !getRegionState().activeBattle.outcome),
    onStatus: (now) => {
      if (disposed || !viewReady) return;
      if (now === 'offline' && !toldOffline) {
        offlineTimer ??= setTimeout(() => {
          offlineTimer = null;
          if (disposed || sync.status() === 'saved' || stale) return;
          toldOffline = true;
          showSaveStatus();
          toast(sync.refused() ? UNSAVED_KO.refused : OFFLINE_MSG);
        }, OFFLINE_SHOW_MS);
      }
      if (now === 'saved' || now === 'elsewhere') {
        clearTimeout(offlineTimer);
        offlineTimer = null;
        if (now === 'saved' && toldOffline) toast(ONLINE_MSG);
        toldOffline = false;
      }
      showSaveStatus();
    },
    onSaved: () => {
      const moved = server?.moved;
      if (moved) server.moved = null;
      Promise.resolve(moved?.()).catch((err) => console.warn('pokemon save', err)); // still there: it is looked at again next time
    },
    onElsewhere: (remote) => {
      if (disposed) return;
      stale = true;
      stopSpeedTimer();
      askWhichSave(remote);
    },
  });

  let staleModal = null; // stays until one of the two is chosen: no other window takes its place (`openModal`, `closeModal`)
  /** Two windows played on the same save. Tells it as soon as nothing plays any more; this one is not saved until one of them is chosen. */
  async function askWhichSave(remote) {
    while (!disposed && (!viewReady || busy || speedRunning)) await new Promise((done) => { setTimeout(done, 100); });
    if (disposed) return;
    let theirs = null;
    for (let i = 0; !theirs && !disposed; i += 1) { // an old save asks for a file of its region
      if (i % 3) await new Promise((done) => { setTimeout(done, 1500); });
      theirs = await readSave(remote.save, storyOf).catch(() => null);
      // Without the other one there is nothing to choose from, and this one would be written over what nobody has seen.
      if (!theirs && i % 3 === 2 && !disposed) await new Promise((again) => {
        staleModal = null;
        openModal(renderSaveChoiceModal(db, [], { sayKo: '다른 곳에서도 이 모험을 했는데, 그 모험을 불러오지 못했어요. 연결을 확인하고 다시 시도해 주세요.', onRetry: again }));
        staleModal = activeModal;
      });
    }
    if (disposed) return;
    const pick = async (id) => {
      for (const b of modal.querySelectorAll('button')) b.disabled = true;
      const done = id === 'here' ? await keepThis(remote.rev) : await takeOther();
      if (disposed || done) return;
      for (const b of modal.querySelectorAll('button')) b.disabled = false;
      toast(STALE_LOAD_FAILED_MSG);
    };
    const modal = renderSaveChoiceModal(db, [
      { id: 'here', titleKo: '이 창의 모험', save, at: save.updatedAt, on: ON },
      { id: 'there', titleKo: '다른 곳의 모험', save: theirs, at: remote.savedAt, on: remote.session?.on },
    ], { sayKo: '다른 곳에서도 이 모험을 해서, 이 창은 저장되지 않고 있어요. 어느 쪽으로 계속할까요?', onPick: pick });
    staleModal = null;
    openModal(modal);
    staleModal = modal;
    const at = document.activeElement;
    const card = modal.querySelector('.pk-modal');
    card.tabIndex = -1;
    if (!at || at === document.body || host.contains(at)) card.focus({ preventScroll: true });
  }
  /** True when it is settled one way or the other: also when the other window saved once more and the question stands anew. */
  async function keepThis(rev) {
    stale = false;
    const res = await sync.takeOver(rev);
    if (res === 'elsewhere') return true;
    if (res !== 'saved') {
      stale = true;
      return false;
    }
    goOn();
    return true;
  }
  async function takeOther() {
    const remote = await readServer(api.cloud).catch(() => null);
    if (!remote || disposed || !(await adopt(remote))) return false;
    sync.begin({ rev: remote.rev, unsent: true }); // the other window learns that it goes on here
    return true;
  }
  function goOn() {
    stale = false;
    staleModal = null;
    // The choice took the place of what was being asked: that is asked again.
    waitingAsks.unshift(...[asking, ...pendingPostBattleQueue.splice(0)].filter(Boolean));
    asking = null;
    closeModal();
    showSaveStatus();
    renderCurrentView({ instant: true });
    if (!save.currentRegion) openRegionHubModal(false);
    scheduleSpeedRun(0);
  }
  /** The server's save takes the place of the one on screen. False when its files cannot be read: everything stays as it is. */
  async function adopt(remote) {
    const was = heldSave(api);
    busy = true;
    try {
      const next = await readSave(remote.save, storyOf);
      if (!canEnterRegion(regionById(regionIdOf(next)), false)) next.currentRegion = null;
      await enterRegion(regionIdOf(next));
      if (disposed) return true;
      save = next;
    } catch (err) {
      console.error('pokemon save error', err);
      holdSave(api, was);
      return false;
    } finally {
      busy = false;
    }
    save.speedMode = Object.values(save.regions).some((r) => r?.speedMode === true);
    if (save.speedMode !== true) pendingSpeedBudget = 0;
    repairHatchlings(save, makeMon); // the other device may not have opened this version yet
    writeSave();
    sharedCleared = clearedCount();
    devHistory.length = 0;
    resetTransientView();
    restoreAsks();
    goOn();
    return true;
  }
  /** Back in front of the player: what was played elsewhere meanwhile. In the middle of something the next save finds out, and asks. */
  async function catchUp() {
    const remote = canAdopt() ? await sync.news() : null;
    if (remote && !disposed && !paused && canAdopt()) await follow(remote);
  }
  async function follow(remote) {
    if (sync.note().dirty || !(await adopt(remote))) return;
    sync.begin({ rev: remote.rev });
    announce('다른 곳에서 하던 데부터 이어서 해요!');
  }
  const canAdopt = () => viewReady && !stale && !busy && !speedRunning && !settling && !paying && !advancing && !devOn() && (!modalOpen || activeModal?.dataset?.pkModal === 'region-hub');

  /**
   * Facility features (safari, honey trees, Underground…). Every member is optional:
   *   kind              `battle.special.kind` of its battles
   *   facilities, open(id)        town / quick button ids and what they open
   *   opens(id)         same, for ids made by `quick`
   *   quick(rs)         extra buttons `[{ id, label, sub }]` for the town / road on screen
   *   ownsView(rs), renderView({ instant })   true while the feature owns the whole screen; draws it, returns true
   *   locationKo(rs)    header place name while it owns the screen
   *   guideKo(rs)       header guide line while it owns the screen or its battle is on (empty = the story's)
   *   battleState(rs)   region-like object its battles run on (default: the region itself)
   *   step(battle, action)        replaces stepBattle (same result shape)
   *   battleControls(battle, { busy, act })   node instead of the usual command pad (null = usual)
   *   ownsLoss          true = a loss goes to afterBattle instead of the whiteout
   *   afterBattle(outcome, battle, res)       outcome: win | caught | ran | lose — state changes only
   *   resumeView(outcome, battle)  after the EXP / evolution modals; return true if it drew the screen
   *   tick(rs, turns)   play turns / earned study points went by
   *   onView(rs)        after every redraw of the header (each view, battle turn): keep an own layer on the stage in step
   *   battleEnd(rs, n)  n battles were fought to the end (won, lost or caught; running away does not count)
   *   blocksSpeed(rs)   reason text while speed mode must not run
   *   onKey(ev)         a key while the feature owns the screen, true = it was used; the lines of the story wait meanwhile
   *   onAdvance(ev)     a tap on the line, or Enter / Space, while the feature owns the screen and tells its own lines; true = it was used
   *   visitGym(gym)     goes into a Gym already won; true = it has the screen (else its leader only says a word)
   *   onForfeit()       the command pad's `도망` becomes `기권` (battles with `special.noBag`)
   */
  const features = [];
  let exchange = null; // the feature behind the points of the header
  let trainers = null; // the feature of chosen trainers, rematches and the League
  /** Data, screens and feature modules of region `id`; the save is changed by the caller. Rejects when its files cannot be read. */
  async function enterRegion(id) {
    const next = await loadRegion(id);
    if (next === db || disposed) return;
    for (const f of features) f.leave?.(); // what it put on the picture itself
    db = next;
    useRegion(db);
    readMap();
    createFeatures();
  }
  const featureOf = (battle) => (battle?.special ? features.find((f) => f.kind === battle.special.kind) : null) || null;
  const viewOwner = () => features.find((f) => f.ownsView?.(getRegionState())) || null;
  const countBattles = (n = 1) => { for (const f of features) f.battleEnd?.(getRegionState(), n); };
  const tickFeatures = (turns) => {
    const n = Math.max(0, Math.floor(Number(turns) || 0));
    if (n > 0) for (const f of features) f.tick?.(getRegionState(), n);
  };

  function getRegionState() {
    const rid = regionIdOf(save);
    if (!save.regions[rid]) save.regions[rid] = createEmptyRegionState(rid);
    return save.regions[rid];
  }

  /** Saves the game (`writeSave`: it never rejects). */
  function persist() {
    if (settling) return Promise.resolve(null); // goes along with the save of the settled battle (`persistSettled`)
    // Dev mode: every item stays at 999 no matter what was just used, given or sold.
    if (devOn()) refillDevBag(db, getRegionState());
    else noteBagOrder(getRegionState());
    noteShinySeen(getRegionState());
    noteAsks();
    mirrorSpeedFlag();
    const saved = writeSave();
    sync.changed();
    const cleared = clearedCount();
    if (cleared > sharedCleared) sync.flush();
    sharedCleared = cleared;
    return saved;
  }

  const later = (...tasks) => { for (const task of tasks) pendingPostBattleQueue.push({ ...task, region: regionIdOf(save) }); };
  /** The questions still open go along with every save, so that closing the game never answers one. One place writes them: an answer only takes its own away. */
  function noteAsks() {
    if (!save.currentRegion) return;
    const rs = getRegionState();
    const here = regionIdOf(save);
    const tasks = [asking, ...pendingPostBattleQueue, ...waitingAsks].filter((task) => task?.region === here);
    // Every level won is looked at for an evolution once its new moves are settled; most of them have none to ask about.
    const isAsked = ({ kind, mon, context }) => {
      const live = kind === 'evo' && !tasks.some((t) => t.kind === 'move' && t.mon.uid === mon.uid) && rs.party.find((m) => m.uid === mon.uid);
      return !live || getLevelUpEvolutionCandidates(db, live, context).length > 0;
    };
    const open = normalizePendingAsk(tasks.filter(isAsked)
      .map(({ kind, mon, moveSlug, toKey, context }) => ({ kind, uid: mon.uid, moveSlug, toKey: toKey == null ? '' : String(toKey), context })));
    if (open) rs.pendingAsk = open;
    else delete rs.pendingAsk;
  }
  /** Another save or region is on screen now: its open questions take the place of the ones so far. */
  function restoreAsks() {
    asking = null;
    pendingPostBattleQueue.length = 0;
    waitingAsks.length = 0;
    if (!save.currentRegion) return;
    const rs = getRegionState();
    for (const { uid, context, ...ask } of normalizePendingAsk(rs.pendingAsk) || []) {
      waitingAsks.push({ ...ask, mon: { uid }, region: regionIdOf(save), ...(ask.kind === 'evo' ? { context: evolutionContext({ stageId: rs.stageId, ...context, party: rs.party }) } : {}) });
    }
  }
  /** After each redraw: asks what was left open. Never beside a battle, whose copies of the party would not learn of the answer. */
  function askWaiting() {
    if (!waitingAsks.length) return;
    setTimeout(() => {
      const rs = getRegionState();
      if (!waitingAsks.length || disposed || paused || stale || !viewReady || busy || speedRunning || advancing || paying || modalOpen || whiteoutMode
        || !save.currentRegion || (rs.activeBattle && !rs.activeBattle.outcome)) return;
      pendingPostBattleQueue.push(...waitingAsks.splice(0));
      processPostBattleQueue(() => renderCurrentView({ instant: true }));
    }, 0);
  }

  /** The battle and everything that follows from it are in the save. A game out of sight could not send it before, so it does now. */
  async function persistSettled() {
    settling = false;
    const saved = await persist();
    if (document.hidden || paused || disposed) sync.flush({ leaving: true });
    return saved;
  }

  /** Saves without making the player wait: the copy is taken at once, so the next command may already change the game. */
  function saveBehind() {
    persist();
  }

  /** The Pokédex offers its shiny preview for species that were met as shiny. */
  function noteShinySeen(rs) {
    for (const mon of [...(rs.party || []), ...(rs.activeBattle?.disguise ? [] : rs.activeBattle?.enemySide?.team || [])]) {
      if (mon?.shiny !== true) continue;
      if (!Array.isArray(rs.shinySeen)) rs.shinySeen = [];
      if (!rs.shinySeen.includes(String(mon.key))) rs.shinySeen.push(String(mon.key));
    }
  }

  /** Price of a deed by its key in `pointCosts`; developer mode is free. */
  const priceOf = (key) => (devOn() ? 0 : db.rules?.pointCosts?.[key] ?? 0);
  let paying = false;
  /** Tried, paid, done (`payThenDo`), one deed at a time: null = this tap came while another one is being paid. */
  async function payFor(deed) {
    if (paying || stale) return null;
    paying = true;
    try {
      return await payThenDo(getRegionState(), api, { ...deed, devMode: devOn() });
    } finally {
      paying = false;
    }
  }

  const ITEM_WHAT = '이 도구를 쓰려면';
  /** Uses an item outside a battle: `run(rs)` does it, the important ones cost a point each (`itemUseCost`; `used` of what it returns = how many). */
  async function payItem(slug, run) {
    const cost = itemUseCost(db, slug);
    const res = await payFor({ cost: cost && ((tried) => cost * (tried.used ?? 1)), reasonKo: `포켓몬 도구 ${itemNameKo(db, slug)}`, whatKo: ITEM_WHAT, run });
    if (cost && res?.ok && !disposed) updateHeader();
    return res;
  }

  /** The stage a walk starts from: the exits of the town flown to, else the stage itself. */
  const walkFrom = (rs) => flyHubStage(db, world(), rs)?.id || rs.stageId;
  const GATE_WORDS = { reasonKo: '포켓몬 이동', whatKo: '다른 곳으로 가려면' };

  /** The study points of a new nickname (PC / party). */
  async function payRename() {
    const res = await payPoints(getRegionState(), api, db.rules?.pointCosts?.rename ?? 0, {
      reasonKo: '포켓몬 별명 바꾸기', whatKo: '별명을 바꾸려면', devMode: devOn(),
    });
    if (res.cost && res.ok) updateHeader();
    return res;
  }

  /** Saves a change made in the PC / party menus and brings the screen behind the modal up to date. */
  function afterRosterChange(rs, oldLead) {
    const live = rs.activeBattle && !rs.activeBattle.outcome ? rs.activeBattle : null;
    // A battle in progress works on its own copy of the party; without this the next turn would
    // write the old held items back over the new ones.
    let movesChanged = false;
    for (const copy of live?.playerSide?.team || []) {
      const mon = rs.party.find((m) => m.uid === copy.uid);
      if (!mon) continue;
      regiveItem(live, copy, mon.heldItem ?? null);
      if (syncMoveOrder(copy, mon)) movesChanged = true;
    }
    const saved = persist();
    if (!live && !busy && !speedRunning && rs.party[0]?.uid !== oldLead) renderCurrentView({ instant: true });
    if (live && movesChanged && !busy) renderControlsForCurrent('battle');
    return saved;
  }

  /**
   * Re-orders a battle copy's moves to the saved Pokémon's order (a move reordered in the PC / party menu).
   * The copy keeps its own move objects, so PP spent in this battle is never reset. True when the order changed.
   */
  function syncMoveOrder(copy, mon) {
    if (!Array.isArray(copy.moves) || !Array.isArray(mon.moves) || copy.moves.length !== mon.moves.length) return false;
    const slugOf = (m) => (typeof m === 'string' ? m : m?.slug);
    const pool = [...copy.moves];
    const ordered = mon.moves.map((m) => {
      const i = pool.findIndex((c) => slugOf(c) === slugOf(m));
      return i >= 0 ? pool.splice(i, 1)[0] : null;
    });
    if (ordered.some((m) => !m) || ordered.every((m, i) => m === copy.moves[i])) return false;
    copy.moves = ordered;
    return true;
  }

  /** Dev mode: remembers the current progress so `← 직전으로` can return to it. */
  function pushDevHistory(label = '') {
    if (!devOn()) return;
    const rs = getRegionState();
    const snap = {
      stageId: rs.stageId, currentFlyId: rs.currentFlyId, stageProgress: clone(rs.stageProgress), label,
      completed: rs.completedStages?.includes(rs.stageId),
    };
    const last = devHistory[devHistory.length - 1];
    if (last && last.stageId === snap.stageId && last.currentFlyId === snap.currentFlyId
      && JSON.stringify(last.stageProgress) === JSON.stringify(snap.stageProgress)) return;
    devHistory.push(snap);
    if (devHistory.length > DEV_HISTORY_MAX) devHistory.splice(0, devHistory.length - DEV_HISTORY_MAX);
  }

  async function handleDevBack() {
    if (!devOn() || disposed || devHistory.length === 0) return;
    const snap = devHistory.pop();
    const rs = getRegionState();
    resetTransientView();
    rs.stageId = snap.stageId;
    if (snap.currentFlyId) rs.currentFlyId = snap.currentFlyId;
    else delete rs.currentFlyId;
    rs.stageProgress = clone(snap.stageProgress);
    rs.activeBattle = null;
    if (Array.isArray(rs.completedStages)) {
      // Going back into a town must show its hub again.
      if (!snap.completed) rs.completedStages = rs.completedStages.filter((id) => id !== snap.stageId);
      else if (!rs.completedStages.includes(snap.stageId)) rs.completedStages.push(snap.stageId);
    }
    const wasDevPanel = modalOpen && activeModal?.dataset?.pkModal === 'dev';
    closeModal();
    await persist();
    renderCurrentView({ instant: true });
    if (wasDevPanel) openMenu('dev');
  }

  /** Drops per-session view state that belongs to the progress being replaced (dev ON/OFF, stage jump). `keepAsks`: the save's own open questions stay. */
  function resetTransientView({ keepAsks = false } = {}) {
    stageUI.cancelPendingOverlays();
    stageUI.cancelAnimations();
    whiteoutMode = false;
    whiteoutLines = [];
    momSays = '';
    lowPointsMsg = '';
    lastBattleText = '';
    battleSubView = 'root';
    choiceReplyQueue = null;
    healedKeys.clear();
    asking = null;
    pendingPostBattleQueue.length = 0;
    if (!keepAsks) waitingAsks.length = 0;
    busy = false;
  }

  // Scroll containers inside a modal; re-rendering the same modal keeps their positions.
  const MODAL_SCROLLERS = '.pk-modal, .pk-modal-card, .pk-modal-body, .pk-bag-list, .pk-bagx-list, .pk-dexx-list, '
    + '.pk-pcx-grid, .pk-pcx-scroll, .pk-pcx-party, .pk-pcx-cardslot, .pk-pcx-bag, .pk-pcx-layer-card';
  let modalScrollMemo = null;

  function captureModalScroll(node) {
    const type = node?.dataset?.pkModal;
    if (!type) return null;
    const tops = [];
    const boxes = [node, ...node.querySelectorAll(MODAL_SCROLLERS)];
    boxes.forEach((box, i) => {
      if (box.scrollTop || box.scrollLeft) tops.push([i, box.scrollTop, box.scrollLeft]);
    });
    return { type, count: boxes.length, tops, at: Date.now() };
  }

  /** True when the window came back as it was left. */
  function restoreModalScroll(node, memo) {
    if (!memo || memo.type !== node?.dataset?.pkModal || Date.now() - memo.at > 1500) return false;
    const boxes = [node, ...node.querySelectorAll(MODAL_SCROLLERS)];
    // A different layout (another tab, another inner layer) has other scrollers: start from the top.
    if (boxes.length !== memo.count) return false;
    for (const [i, top, left] of memo.tops) {
      boxes[i].scrollTop = top;
      boxes[i].scrollLeft = left;
    }
    return true;
  }

  // Opening / closing a menu fades (a re-render or a swap to the next menu does not).
  let leavingModal = null;
  function quickModalAnim() {
    if (window.__pkFastAnim) return true;
    try {
      return Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches);
    } catch {
      return false;
    }
  }

  function dropLeavingModal() {
    leavingModal?.remove();
    leavingModal = null;
  }

  function removeModal({ fade = false } = {}) {
    if (!activeModal) return;
    modalScrollMemo = captureModalScroll(activeModal);
    // Blur first: removing a focused control makes iOS Safari jump to the top of the page.
    const active = document.activeElement;
    if (active && activeModal.contains(active)) active.blur?.();
    const node = activeModal;
    stageUI.placeAlert();
    activeModal = null;
    modalOpen = false;
    if (!fade || quickModalAnim() || typeof node.animate !== 'function') {
      node.remove();
      return;
    }
    // The closing menu is no longer the menu: no clicks, no `data-pk-modal`, gone after its fade.
    dropLeavingModal();
    leavingModal = node;
    node.removeAttribute('data-pk-modal');
    node.setAttribute('inert', '');
    node.style.pointerEvents = 'none';
    node.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 120, easing: 'ease-in', fill: 'forwards' })
      .finished.catch(() => {}).then(() => {
        if (leavingModal === node) leavingModal = null;
        node.remove();
      });
  }

  /** The windows of the menu, and the counters: from one of them a press on the menu button beside it goes straight to the menu. */
  const LINE_WINDOWS = new Set(['pokedex', 'party', 'bag', 'pc-box', 'trainer-card', 'region-hub', 'center', 'shop', 'dept-store', 'exchange']);
  /** Is the menu button under the pointer, whatever lies over it? */
  const onMenuButton = ({ clientX, clientY }) => document.elementsFromPoint(clientX, clientY).some((n) => n.matches('.pk-menu-btn') && host.contains(n));

  // As in the original, a window opened from the menu leads back to it by its own way out (×, Escape), and to nothing when it is left for
  // something it did (a flight). There the menu does not open in a battle or a talk: here it does, but it does not come back over them.
  // The frame waits on the command used last.
  let lastPick = '';
  let fromMenu = false;
  let leavingByClose = false;
  function openStart() {
    if (disposed || staleModal || activeModal) return;
    const rs = save.currentRegion ? getRegionState() : null;
    stageUI.openStart({
      nameKo: rs?.playerName || '',
      at: lastPick,
      onPick: (id) => {
        lastPick = id;
        openMenu(id);
        fromMenu = Boolean(activeModal);
      },
    });
  }

  /** Nobody is talking or fighting: the player just stands there. */
  function atEase() {
    if (busy || whiteoutMode || !save.currentRegion) return false;
    const rs = getRegionState();
    if (rs.activeBattle && !rs.activeBattle.outcome) return false;
    return Boolean(rs.currentFlyId) || !getDialogueContext(rs, getStageProgressSummary(db, rs));
  }

  function closeModal() {
    if (!leavingByClose) fromMenu = false;
    if (!activeModal || activeModal === staleModal) return;
    keepScroll(host, () => removeModal({ fade: true }));
    if (!fromMenu) return;
    fromMenu = false;
    if (atEase()) openStart();
  }

  function openModal(node) {
    if (staleModal && !disposed) return;
    if (!node || disposed) {
      closeModal();
      return;
    }
    const fresh = !activeModal && !leavingModal;
    stageUI.closeStart();
    keepScroll(host, () => {
      removeModal();
      dropLeavingModal();
      activeModal = node;
      modalOpen = true;
      host.appendChild(node);
      stageUI.placeAlert(node);
      // Another window was in between (a move, an evolution): the bag shows the row that is still chosen.
      if (!restoreModalScroll(node, modalScrollMemo)) node.pkShowChosen?.();
    });
    modalScrollMemo = null;
    if (fresh && !quickModalAnim() && typeof node.animate === 'function') {
      node.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 140, easing: 'ease-out' });
      const card = node.querySelector('.pk-modal');
      card?.animate?.([{ transform: 'translateY(6px)' }, { transform: 'none' }], { duration: 160, easing: 'ease-out' });
    }
    node.addEventListener('click', (ev) => {
      if (!ev.target.closest?.('[data-pk-close]')) return;
      leavingByClose = true;
      setTimeout(() => { leavingByClose = false; }, 0);
    }, true);
    node.addEventListener('click', (ev) => {
      // The modal's own close handler may already have opened the next modal — never close that one.
      if (activeModal === node && ev.target.closest?.('[data-pk-close]')) closeModal();
      // A press beside a window does nothing, but the menu button still shows there: it goes straight to the menu,
      // by the window's own way out (every inner step, then ×).
      const beside = ev.target === node || ev.target.matches?.('.pk-pkd-layer');
      if (!beside || activeModal !== node || busy || !LINE_WINDOWS.has(node.dataset.pkModal)) return;
      if (!onMenuButton(ev)) return;
      fromMenu = false; // once is enough
      for (let i = 0; i < 8 && node.pkEscape?.(); i += 1);
      node.querySelector('.pk-close-btn[data-pk-close]')?.click();
      if (!activeModal) openStart();
    });
  }

  /** True while the player is still on the road they just cleared (false once they leave and return). */
  function freshRoadClear(rs, summary) {
    const key = `${regionIdOf(save)}|${rs.stageId}|${rs.currentFlyId || ''}`;
    const done = Boolean(summary.road) && !summary.stage?.side && (rs.completedStages || []).includes(rs.stageId);
    if (roadVisit.key !== key) roadVisit = { key, clearedOnArrival: done };
    return done && summary.phase === 'complete' && !roadVisit.clearedOnArrival;
  }

  function flyDestination(rs) {
    if (!rs.currentFlyId) return null;
    const marker = devOn() && getDevFlyLocation(db.mapInfo, rs.currentFlyId);
    if (marker) return { locationKo: marker.nameKo, type: 'town' };
    const stage = getTownStageForFly(db, rs.currentFlyId);
    const location = db.rules?.flyLocations?.find(({ id }) => id === rs.currentFlyId);
    if (!location && !stage) return null;
    const locationKo = location?.nameKo || stage.locationKo;
    return {
      ...stage,
      locationKo,
      type: rs.currentFlyId === db.region.startFlyId || rs.currentFlyId.startsWith('ROUTE_')
        ? 'story'
        : 'town',
    };
  }

  function updateHeader() {
    const rs = getRegionState();
    const summary = getStageProgressSummary(db, rs);
    freshRoadClear(rs, summary); // every screen marks the visit, so leaving a road ends its 'just cleared'
    const stage = summary.stage;
    keepScroll(host, () => {
      stageUI.updateHeader({
        regionName: db.region.nameKo,
        locationKo: viewOwner()?.locationKo?.(rs) || flyDestination(rs)?.locationKo || stage?.locationKo || stage?.nameKo || db.region.nameKo,
        points: api?.points?.balance?.() ?? 0,
        money: rs.money || 0,
        badgesCount: Array.isArray(rs.badges) ? rs.badges.length : 0,
        repelRemaining: rs.repelRemaining || 0,
        repelActiveType: rs.repelActiveType,
        shinyBoost: boostLeft(rs),
        shinyBoostKo: boostKo(rs),
        devMode: devOn(),
        speedMode: save.speedMode === true,
        unsaved: unsavedKind(),
        devNoWild: devOn() && rs.devNoWild === true,
        guideOn: rs.guideOn === true,
        guide: whiteoutMode ? '지친 포켓몬들을 쉬게 해 주세요' : (featureOf(rs.activeBattle) || viewOwner())?.guideKo?.(rs) || journeyGuide(db, rs, summary),
      });
    });
    for (const f of features) f.onView?.(rs);
  }

  /** Command prompt of the player's turn: `불꽃숭이는 무엇을 할까?` (a forced switch asks for the next one). */
  function battlePromptText(b) {
    if (!b || b.outcome) return '';
    if (b.forcedSwitch) return '다음에 내보낼 포켓몬을 골라 주세요!';
    if (battleSubView === 'party') return '포켓몬을 골라 주세요.';
    if (b.askSwitch) return askSwitchLine(b);
    if (battleSubView === 'bag') return '어떤 도구를 쓸까요?';
    if (battleSubView === 'item') return itemBrief(db.items[battleItem]);
    if (battleSubView === 'target') return `${withJosa(db.items[battleItem]?.nameKo || '도구', '을', '를')} 누구에게 쓸까요?`;
    const mon = b.playerSide?.team?.[b.playerSide?.activeIdx ?? 0];
    const name = mon?.nickname || db?.pokedex?.species?.[mon?.key]?.nameKo || '포켓몬';
    return `${withJosa(name, '은', '는')} 무엇을 할까?`;
  }

  /** A line about the choice at hand (why it is refused, what is asked): the dialogue box is the only message window. */
  function sayInBattle(text) {
    lastBattleText = text;
    // What a tool does is news, not the question the buttons ask anyway: a phone shows it too.
    stageUI.showBattlePrompt(text, battleSubView !== 'item' && text === battlePromptText(getRegionState().activeBattle));
  }

  /** Player's turn starts: the last turn's lines make way for the prompt (also kept for re-renders). */
  function promptBattleTurn(b) {
    const text = battlePromptText(b);
    if (text) sayInBattle(text);
  }

  function toViewBattle(b) {
    if (!b) return null;
    const pParty = (b.playerSide?.team || []).map((m, idx) =>
      idx === b.playerSide.activeIdx ? { ...m, stages: b.playerSide.stages } : m,
    );
    const eParty = (b.enemySide?.team || []).map((m, idx) =>
      idx === b.enemySide.activeIdx ? { ...m, stages: b.enemySide.stages } : m,
    );
    const pIdx = b.playerSide?.activeIdx ?? 0;
    const eIdx = b.enemySide?.activeIdx ?? 0;
    const lastLog = lastBattleText || (Array.isArray(b.log) && b.log.length ? b.log[b.log.length - 1] : '');
    return {
      ...b,
      isWild: b.kind === 'wild' || b.kind === 'wildBoss',
      wildCaught: b.outcome === 'caught',
      playerParty: pParty,
      playerIndex: pIdx,
      playerMon: pParty[pIdx] || null,
      enemyParty: eParty,
      enemyIndex: eIdx,
      enemyMon: eParty[eIdx] || null,
      text: lastLog,
    };
  }

  function showTownNpc(stage) {
    const npc = (world()?.towns || []).find((t) => t.npc && t.npc.stageId === stage?.id)?.npc;
    if (npc) return { sprite: npc.sprite, nameKo: npc.nameKo, text: npc.textKo };
    return {
      sprite: 'trainers/pokemoncenterlady.png',
      nameKo: '간호순',
      text: `${stage?.locationKo || '마을'}에 잘 오셨어요!`,
    };
  }

  function isDialoguePhase(phase) {
    return phase === 'dialogue' || phase === 'afterDialogue';
  }

  /** Current story line context for the `dialogue` / `afterDialogue` phases (null otherwise). */
  function getDialogueContext(rs, summary) {
    const stage = summary?.stage;
    if (!stage || !isDialoguePhase(summary.phase)) return null;
    const list = summary.lines || [];
    const idx = summary.current || 0;
    const line = list[idx] || null;
    const key = `${stage.id}|${summary.scene || summary.phase}|${idx}`;
    if (choiceReplyQueue && choiceReplyQueue.key !== key) choiceReplyQueue = null;
    const choices = Array.isArray(line?.choices) && line.choices.length > 0 ? line.choices : null;
    return {
      stage,
      phase: summary.phase,
      list,
      idx,
      line,
      key,
      choices,
      reply: choiceReplyQueue,
      choosing: Boolean(choices) && !choiceReplyQueue,
      ask: line?.ask || '',
    };
  }

  function speakerPropsFromLine(line, stage, rs) {
    const d = typeof line === 'string' ? { text: line } : (line || {});
    return {
      sprite: resolveStorySprite(d.sprite || '', rs) || '',
      nameKo: formatStoryText(d.nameKo || '', rs, db),
      text: formatStoryText(d.text || '', rs, db),
      bg: d.bg || stage?.bg || 'bg/plain_day.png',
      enemyGround: d.enemyGround || stage?.enemyGround || 'grounds/grass_enemy_day.png',
      playerGround: d.playerGround || stage?.playerGround || 'grounds/grass_player_day.png',
      fx: d.fx,
    };
  }

  function announceHeal(by, stay = false) {
    announce(by ? `${withJosa(by, '이', '가')} 포켓몬들을 모두 회복시켜 주었다!` : '포켓몬들이 모두 건강해졌다!', { stay });
  }

  function applyDialogueHeal(line, key, rs) {
    if (!rs.party.length || line?.healParty !== true || healedKeys.has(key)) return;
    healedKeys.add(key);
    healParty(rs);
    announceHeal(line.healBy, true);
    persist();
  }

  function showHallOfFame(rs) {
    openModal(
      renderHallOfFameModal(db, rs, {
        onContinue: () => {
          closeModal();
          renderCurrentView();
        },
        onOpenRegions: () => {
          closeModal();
          openMenu('regions');
        },
      }),
    );
  }

  function showUnlockedToasts(unlocked) {
    if (!unlocked) return;
    // Items first (handed over in the scene), then the badge and what it opens.
    if (Array.isArray(unlocked.rewards)) {
      announceItems(unlocked.rewards.filter((r) => r?.slug)
        .map((r) => ({ slug: r.slug, nameKo: itemNameKo(db, r.slug), qty: Math.max(1, Math.floor(Number(r.qty) || 1)) })));
    }
    for (const gift of unlocked.gifts || []) announce(gift.msg);
    if (unlocked.badge) {
      const b = unlocked.badge;
      announce(`${withJosa(b.nameKo || '배지', '을', '를')} 받았다!`, { icon: b.index ? getBadgeIcon(b) : '' });
    }
    if (unlocked.hm) {
      const hm = unlocked.hm.nameKo;
      announce(`비전기술 「${hm}」${withJosa(hm, '을', '를').slice(hm.length)} 쓸 수 있게 되었다!`);
    }
    if (unlocked.fly) {
      const fl = (db.rules.flyLocations || []).find((f) => f.id === unlocked.fly);
      if (fl) announce(`${withJosa(fl.nameKo, '이', '가')} 타운맵에 새로 적혔다!`);
    }
  }

  function processPostBattleQueue(onDone) {
    if (asking) waitingAsks.unshift(asking); // never answered: another window took its place
    asking = null;
    if (pendingPostBattleQueue.length === 0) {
      if (getRegionState().pendingAsk && !waitingAsks.length) persist(); // the last ones had nothing left to ask: not kept for the next visit
      onDone();
      return;
    }
    const task = pendingPostBattleQueue.shift();
    if (task.region !== regionIdOf(save)) return processPostBattleQueue(onDone);
    const current = getRegionState().party.find((m) => m.uid === task.mon.uid);
    if (!current) return processPostBattleQueue(onDone);
    if (task.kind === 'move') {
      if (current.isEgg || !db.moves[task.moveSlug] || current.moves.some((m) => m.slug === task.moveSlug)) return processPostBattleQueue(onDone);
      asking = task;
      openModal(
        renderMoveLearnModal(db, current, task.moveSlug, {
          onReplace: async (slotIdx) => {
            const rs = getRegionState();
            const liveMon = rs.party.find((m) => m.uid === task.mon.uid);
            asking = null;
            if (liveMon) {
              learnOrReplaceMove(db, liveMon, task.moveSlug, slotIdx);
              await persist();
            }
            closeModal();
            processPostBattleQueue(onDone);
          },
          onSkip: () => {
            asking = null;
            persist(); // a question turned down does not come back
            closeModal();
            processPostBattleQueue(onDone);
          },
        }),
      );
      return;
    }
    // Already evolved and saved (an item, a speed run): the same scene only shows it.
    if (task.kind === 'evolved') {
      openModal(renderEvolutionModal(db, task.mon, task.toKey, {
        applied: true,
        autoMs: task.autoMs,
        onConfirm: () => {
          closeModal();
          processPostBattleQueue(onDone);
        },
      }));
      return;
    }
    if (task.kind === 'evo') {
      const candidates = getLevelUpEvolutionCandidates(db, current, task.context);
      if (!candidates.length) return processPostBattleQueue(onDone);
      task.toKey = candidates.find((c) => String(c.toKey) === String(task.toKey))?.toKey;
      asking = task;
      if (!task.toKey && candidates.length > 1) {
        openModal(renderEvolutionChoice(db, current, candidates, (toKey) => {
          asking = null;
          pendingPostBattleQueue.unshift({ ...task, toKey });
          processPostBattleQueue(onDone);
        }, () => {
          asking = null;
          persist();
          closeModal();
          processPostBattleQueue(onDone);
        }));
        return;
      }
      task.toKey ??= candidates[0].toKey;
      openModal(
        renderEvolutionModal(db, current, task.toKey, {
          onConfirm: async () => {
            const rs = getRegionState();
            const liveMon = rs.party.find((m) => m.uid === task.mon.uid);
            let shed = null;
            asking = null;
            if (liveMon) {
              const evo = evolveMon(db, liveMon, task.toKey, { regionState: rs });
              catchMon(db, rs, liveMon);
              shed = evo.shed;
              if (shed) catchMon(db, rs, shed);
              pendingPostBattleQueue.unshift(...evo.pendingMoves.map((moveSlug) => ({ kind: 'move', mon: liveMon, moveSlug, region: task.region })));
              await persist();
            }
            closeModal();
            if (shed) announce(`몬스터볼 안에 ${withJosa(shed.nickname, '이', '가')} 들어 있었다!`);
            processPostBattleQueue(onDone);
          },
          onCancel: () => {
            asking = null;
            persist();
            closeModal();
            processPostBattleQueue(onDone);
          },
        }),
      );
      return;
    }
    processPostBattleQueue(onDone);
  }

  /** A harbour with several ways over the water (`world.ferries`) has one button for each ship: it asks where to (ui/ferry.mjs). */
  function shipsTogether(gates, onTravelGate) {
    const { nameKo, ways, rest, ships = [{ nameKo, ways }] } = ferryWays(world().ferries, gates);
    const boats = ships.filter((boat) => boat.ways.length).map((boat, i) => {
      const open = boat.ways.filter((way) => way.unlocked);
      const lead = open.find((way) => way.gate.isStoryNext) || open[0] || boat.ways[0];
      const gate = { ...lead.gate, to: i ? `ferries-${i}` : 'ferries', labelKo: boat.nameKo, subKo: '', cleared: false, visited: false, direction: 'forward' };
      return { ...boat, gate };
    });
    if (!boats.length) return { gates: rest };
    let menu = null;
    return {
      gates: [...rest, ...boats.map((boat) => boat.gate)],
      onTravelGate: (id) => {
        const boat = boats.find((x) => x.gate.to === id);
        if (!boat) { onTravelGate(id); return; }
        if (busy || advancing || menu) return;
        const anchor = stageUI.controlsSlot.querySelector(`[data-pk-gate="${id}"]`);
        menu = openFerryMenu({ host: stageUI.controlsSlot.closest('.pk-root'), anchor, nameKo: boat.nameKo, ways: boat.ways, onPick: (gate) => onTravelGate(gate.to), onClose: () => { menu = null; } });
      },
    };
  }

  let repaintControls = null; // the board on screen once more, and nothing else
  /** `playing`: lines run by themselves, so the `다음 ▶` plate lies over the buttons until the next panel is drawn. */
  function renderControlsForCurrent(mode, { playing = mode === 'battle' && busy, ...extra } = {}) {
    const asked = { playing, ...extra };
    repaintControls = () => renderControlsForCurrent(mode, asked);
    const rs = getRegionState();
    const summary = getStageProgressSummary(db, rs);
    const stage = summary.stage;
    const viewBattle = rs.activeBattle ? toViewBattle(rs.activeBattle) : null;
    if (extra.gates && !devOn()) extra.gates = extra.gates.map((g) => ({ ...g, cost: gateCost(db, world(), walkFrom(rs), g.to) }));
    if (extra.gates) Object.assign(extra, shipsTogether(extra.gates, extra.onTravelGate));
    const held = mapView?.panel.contains(document.activeElement) ? document.activeElement : null;
    renderControls(stageUI.controlsSlot, {
      mode,
      db,
      battle: viewBattle,
      subView: battleSubView,
      bagTab,
      bag: rs.bag,
      recentItem: rs.recentBattleItem,
      lastBall: rs.lastBall,
      battleItem,
      onSay: (text) => sayInBattle(text || battlePromptText(rs.activeBattle)),
      onToggleMega: () => {
        if (busy || !rs.activeBattle || rs.activeBattle.outcome) return;
        rs.activeBattle.megaQueued = rs.activeBattle.megaQueued !== true;
        saveBehind();
        repaintControls();
      },
      party: viewBattle?.playerParty || rs.party,
      activeIndex: viewBattle?.playerIndex ?? 0,
      forcedSwitch: Boolean(rs.activeBattle?.forcedSwitch),
      lowPointsMsg,
      busy,
      canCenter: canUsePokemonCenter(db, rs, world()),
      noWild: Boolean(stage) && !wildPool(stage).length,
      noSpray: !isRoadStage(stage) && !(rs.repelRemaining > 0), // one that is on can be switched off anywhere
      canSearch: canSearchWild(rs, summary),
      searchNoteKo: searchNoteKo(rs, stage),
      dayKo: dayPart().nameKo,
      searchBlocked: wildBlocked(rs),
      repelRemaining: rs.repelRemaining || 0,
      repelHeld: rs.repelHeld?.left || 0,
      routeCleared: summary.phase === 'complete',
      routeJustCleared: freshRoadClear(rs, summary),
      nextAction: getStageNextAction(db, rs),
      canAdvance: summary.phase === 'complete' || summary.phase === 'boss' || summary.phase === 'wildBoss',
      devMode: devOn(),
      guideOn: rs.guideOn === true,
      moreTrainers: ['town', 'route', 'postgame'].includes(mode) || (mode === 'story' && !busy) ? trainers.more(rs) : null,
      onMoreTrainers: trainers.meetNext,
      onWhy: toast,
      extraFacilities: ['town', 'route', 'postgame'].includes(mode) ? features.flatMap((f) => f.quick?.(rs) || []) : [],
      battleNode: viewBattle && !viewBattle.outcome
        ? featureOf(rs.activeBattle)?.battleControls?.(rs.activeBattle, { busy, act: handleBattleAction }) || null : null,
      devNoWild: devOn() && rs.devNoWild === true,
      devCanSkipBattle: devOn() && !rs.currentFlyId && rs.party?.length > 0 && !whiteoutMode
        && (Boolean(viewBattle && !viewBattle.outcome) || DEV_SKIP_PHASES.has(summary.phase)),
      devCanGoBack: devOn() && devHistory.length > 0,
      onDevSkipBattle: handleDevSkipBattle,
      onDevBack: handleDevBack,
      getEffectiveness: (moveType, targetTypes) => getTypeEffectiveness(moveType, targetTypes, db.rules),
      // Only inside the gym: the street scenes before its door have nothing to walk out of.
      onLeaveGym: stage?.type === 'gym' && !rs.currentFlyId && !rs.stageProgress?.bossDone
        && (rs.stageProgress?.dialogueIdx || 0) >= (stage.visits?.find(v => v.gym)?.at || 0)
        && ['dialogue', 'trainer', 'boss'].includes(summary.phase) ? leaveGym : null,
      onNext: handleNext,
      onAdvance: handleDialogueAdvance,
      onOpenFacility: handleOpenFacility,
      onOpenStarter: openStarterPicker,
      onExplore: () => handleExplore(),
      onSearch: () => handleExplore({ search: true }),
      onToggleSpray: handleSpraySwitch,
      onCenter: () => openCenter('heal'),
      onOpenMap: () => openMenu('map'),
      onBattleAction: handleBattleAction,
      onShowMon: (mon) => openModal(renderBattleDetail(db, rs, mon, { onClose: closeModal })),
      onForfeit: featureOf(rs.activeBattle)?.onForfeit,
      askSwitchOn: rs.askSwitchOff !== true,
      onToggleAskSwitch: () => {
        if (rs.askSwitchOff === true) delete rs.askSwitchOff;
        else rs.askSwitchOff = true;
        persist();
        renderControlsForCurrent('battle');
      },
      onSetSubView: (sv, slug) => {
        battleSubView = sv;
        if (slug) battleItem = slug;
        promptBattleTurn(rs.activeBattle);
        renderControlsForCurrent('battle');
      },
      onSetBagTab: (tab) => {
        bagTab = tab;
        renderControlsForCurrent('battle');
      },
      onOpenMenu: openMenu,
      onWhiteoutRecover: handleWhiteoutRecover,
      ...extra,
    });
    // The stage makes room for the new buttons in this very frame, or the page jumps for one.
    putMapBoard();
    if (held?.isConnected) held.focus({ preventScroll: true }); // the board was drawn again under a hand on its keys
    stageUI.setPlaying(playing);
  }

  /** After dark a Sky Forme Shaymin turns back, outside battles and with a word about it. Pokérus counts its days, the seasons change coats. */
  function syncNight(rs) {
    if (rs.activeBattle && !rs.activeBattle.outcome) return;
    passPokerusDays(rs);
    const lines = [...settleFusion(db, rs), ...endSkyForme(db, rs)];
    const turned = turnSeason(db, rs, seasonNow(db, rs));
    if (!lines.length && !turned) return;
    for (const line of lines) announce(line);
    persist();
  }

  function renderCurrentView(opts) {
    if (disposed) return;
    atPlace = false;
    const quiet = Boolean(townMessageOnce); // told once: the words of the map wait
    drawCurrentView(opts);
    syncMap({ quiet });
  }

  function drawCurrentView({ instant = false } = {}) {
    const rs = getRegionState();
    if (!devOn()) noteBagOrder(rs); // a save just read: the counts the next gain is measured by
    stageUI.dropEventsElsewhere(placeKey());
    updateHeader();
    scheduleSpeedRun(SPEED_RETRY_MS); // points kept while a story was read
    askWaiting();
    if (rs.currentFlyId || rs.stageId !== below) below = '';

    if (whiteoutMode) {
      stageUI.showSpeaker({ text: whiteoutLines[0] || '눈앞이 깜깜해졌다!', dark: true, advanceHint: true });
      renderControlsForCurrent('whiteout');
      return;
    }

    if (rs.activeBattle && !rs.activeBattle.outcome) {
      // Back on a battle (reload, closed menu, …): it is the player's turn, so the prompt, not an old line.
      if (!busy) lastBattleText = battlePromptText(rs.activeBattle) || lastBattleText;
      const vb = toViewBattle(rs.activeBattle);
      stageUI.showBattle(db, vb, rs.playerGender || 'male');
      renderControlsForCurrent('battle');
      return;
    }

    syncNight(rs);
    if (viewOwner()?.renderView({ instant })) return;

    const destination = flyDestination(rs);
    const flyTown = destination ? townForFly(rs.currentFlyId) : null;
    if (destination && flyTown) {
      // The place's own exits: walking on from here is a real departure. Dev adds the scenes of this spot below.
      const hub = !inLeagueChallenge(db, rs) && flyHubStage(db, world(), rs);
      const exits = hub ? getStageGates(db, world(), rs, hub.id, devOn()) : [];
      const scenes = devOn() ? db.story.stages
        .filter((s) => world().stageToMapId[s.id] === rs.currentFlyId && !exits.some((g) => g.to === s.id))
        .map((s) => ({ to: s.id, labelKo: s.nameKo, subKo: '장면 처음부터' })) : [];
      const gates = [...exits, ...scenes];
      showTown(flyTown, {
        message: townMessageOnce || (devOn()
          ? `${flyTown.nameKo}에 도착했다!`
          : `${flyTown.nameKo}에 도착했다!`),
        gates,
        onTravelGate: (id) => (exits.some((g) => g.to === id) ? handleTravelGate(id) : handleDevJump(id)),
        // A League challenge is not walked away from: only there the way back is a button of its own.
        showNext: !gates.some((g) => g.unlocked !== false),
        nextLabel: `${withJosa(String(getStage(db, rs.stageId)?.locationKo || '').split(' · ')[0], '으로', '로')} 돌아가기`,
      });
      return;
    }
    if (destination) {
      stageUI.setBackdrop({
        bg: destination.bg,
        enemyGround: destination.enemyGround,
        playerGround: destination.playerGround,
      });
      showPlace(destination.locationKo, rs.currentFlyId, `${destination.locationKo}에 도착했다!`);
      renderControlsForCurrent('town');
      return;
    }

    const summary = getStageProgressSummary(db, rs);
    const stage = summary.stage;
    if (!stage) {
      stageUI.showSpeaker({
        sprite: assetOf(db, 'champion') || '',
        nameKo: db.region.nameKo,
        text: '모든 이야기를 마쳤다!',
        instant,
      });
      renderControlsForCurrent('postgame');
      return;
    }

    // Story lines, starter choice, boss intros: no met-trainer list (a road screen shows it again below).
    stageUI.setRoadTrainers([], { visible: false });

    if (isDialoguePhase(summary.phase)) {
      // The backdrop is swapped by showSpeaker (under the scene-cut cover when the place changes).
      const dc = getDialogueContext(rs, summary);
      // The story lines of a road or a battle place never trap the player: its open gates (back to the last town / road) stay
      // under the text, and walking away keeps the dialogue index for the next visit.
      const roadGates = getWaysOut(db, world(), rs, devOn());
      const gateCtx = roadGates.length ? { gates: roadGates, onTravelGate: handleTravelGate } : {};
      const progressText = pageOf(dc.list, dc.idx, rs).join(' / ');
      const sceneCut = typeof dc.line?.sceneCut === 'string' ? formatStoryText(dc.line.sceneCut, rs, db) : '';

      if (dc.reply) {
        // Reply lines to a chosen option; a reply without its own speaker keeps the asker on screen.
        const raw = dc.reply.lines[dc.reply.idx];
        const asker = { sprite: dc.line?.sprite, nameKo: dc.line?.nameKo };
        const replyLine = typeof raw === 'string'
          ? { ...asker, text: raw }
          : (raw?.sprite != null || raw?.nameKo != null ? { ...raw } : { ...asker, ...(raw || {}) });
        const replyBase = {
          bg: dc.line?.bg,
          enemyGround: dc.line?.enemyGround,
          playerGround: dc.line?.playerGround,
          ...replyLine,
        };
        stageUI.showSpeaker({
          ...speakerPropsFromLine(replyBase, stage, rs),
          instant,
          progressText,
          advanceHint: true,
          sceneKey: `${dc.key}|reply|${dc.reply.choiceIdx}|${dc.reply.idx}`,
        });
        applyDialogueHeal(replyLine, `${dc.key}|reply|${dc.reply.choiceIdx}|${dc.reply.idx}`, rs);
        renderControlsForCurrent('dialogue', gateCtx);
        return;
      }

      const props = speakerPropsFromLine(dc.line, stage, rs);
      if (!props.text) props.text = stage.descKo || '';
      stageUI.showSpeaker({
        ...props,
        instant,
        progressText,
        advanceHint: !dc.choosing && !dc.ask,
        onSkip: dc.choosing || dc.ask ? null : handleSkip,
        sceneKey: dc.key,
        sceneCut,
        skipCut: skipCutOnce,
      });
      applyDialogueHeal(dc.line, dc.key, rs);

      if (dc.ask) {
        renderControlsForCurrent('ask', {
          ask: { kind: dc.ask, value: dc.ask === 'gender' ? '' : getAskDefault(rs, dc.ask, db) },
          onAnswer: handleAnswer,
        });
        return;
      }
      if (dc.choosing) {
        renderControlsForCurrent(dc.choices.some((c) => c?.back) ? 'ask' : 'choice', {
          choices: dc.choices.map((c) => {
            const label = typeof c === 'string' ? c : (c?.label ?? c?.text ?? c?.labelKo ?? '');
            return formatStoryText(label, rs, db);
          }),
          onChoice: handleChoice,
        });
        return;
      }

      renderControlsForCurrent('dialogue', gateCtx);
      return;
    }

    stageUI.setBackdrop({
      bg: stage.bg,
      enemyGround: stage.enemyGround,
      playerGround: stage.playerGround,
    });

    if (summary.phase === 'starter') {
      stageUI.showSpeaker({
        sprite: assetOf(db, 'professor') || '',
        nameKo: professorKo(db),
        text: textOf(db, 'starterAskKo'),
        instant,
      });
      renderControlsForCurrent('starter');
      return;
    }

    const town = getTownForStage(world(), stage.id);
    if (town && summary.phase === 'visit') {
      showTown(town, { message: summary.visit.hint, stage, showNext: false });
      return;
    }
    if (summary.phase === 'visit') {
      // Not in a town (ruins, a forest): the next spot of this very place is one button, on the scene of the line before it.
      const { bg, enemyGround, playerGround } = stage.dialogues?.[summary.visit.at - 1] || {};
      stageUI.showSpeaker({
        ...speakerPropsFromLine({ sprite: '', nameKo: stage.locationKo || stage.nameKo, text: summary.visit.hint, bg, enemyGround, playerGround }, stage, rs),
        instant,
      });
      renderControlsForCurrent('story', { nextLabel: summary.visit.label, gates: getWaysOut(db, world(), rs, devOn()), onTravelGate: handleTravelGate });
      return;
    }
    if (town && (summary.phase === 'town' || (summary.phase === 'complete' && !summary.road))) {
      const npc = summary.phase === 'town'
        ? (stage.townNpc
          ? formatStoryText(stage.townNpc.text || stage.descKo || '', rs, db)
          : showTownNpc(stage).text)
        : rumourHere(rs) || (getLegendLeads(db, world(), rs, devOn()).some((l) => l.state === 'open' && l.kind !== 'story')
          ? textOf(db, 'rumourHintKo')
          : `${town.subtitleKo}, ${withJosa(town.nameKo, '이에요', '예요')}.`);
      showTown(town, { message: townMessageOnce || npc, stage });
      return;
    }

    if (onRoad(stage) && (summary.phase === 'wild' || summary.phase === 'trainer' || summary.phase === 'complete')) {
      renderRoadView(stage, summary, rs, instant);
      return;
    }

    if (summary.phase === 'town') {
      const npc = stage.townNpc
        ? {
          sprite: resolveStorySprite(stage.townNpc.sprite || '', rs) || '',
          nameKo: formatStoryText(stage.townNpc.nameKo || '', rs, db),
          text: formatStoryText(stage.townNpc.text || stage.descKo || '', rs, db),
        }
        : showTownNpc(stage);
      stageUI.showSpeaker({ ...npc, instant });
      renderControlsForCurrent('town');
      return;
    }

    if (summary.phase === 'wild' || summary.phase === 'trainer') {
      const nextAct = getStageNextAction(db, rs);
      const { trainer = null } = summary;
      const text = trainer ? trainerLine(trainer)
        : exploreHintKo(stage);
      stageUI.showSpeaker({
        sprite: trainer?.sprite || '',
        nameKo: trainer ? (nextAct.trainer?.fullNameKo || summary.labelKo) : stage.locationKo,
        text,
        instant,
      });
      const ways = getWaysOut(db, world(), rs, devOn());
      renderControlsForCurrent(stage.postgame && !ways.length ? 'postgame' : 'route', ways.length ? { gates: ways, onTravelGate: handleTravelGate } : {});
      return;
    }

    if (summary.phase === 'boss') {
      const trainer = withNamesSaid(db, rs, getBossBattle(rs, summary)?.enemyTrainer);
      stageUI.showSpeaker({
        sprite: trainer?.sprite || '',
        nameKo: trainerLabel(trainer, stage.nameKo),
        text: trainer?.intro || `${stage.nameKo} 승부가 시작된다!`,
        instant,
      });
      renderControlsForCurrent('story', {
        nextLabel: summary.rivalBattle ? '라이벌과 승부' : stage.type === 'gym' ? '관장에게 도전' : `${withJosa(trainer?.nameKo || '상대', '과', '와')} 승부`,
        nextOpens: 'boss',
        gates: getWaysOut(db, world(), rs, devOn()),
        onTravelGate: handleTravelGate,
      });
      return;
    }

    if (summary.phase === 'wildBoss') {
      const wb = stage.wildBoss;
      const lock = leadLock(db, world(), rs, stage.id);
      if (lock) {
        stageUI.showSpeaker({ sprite: '', nameKo: stage.locationKo || stage.nameKo, text: lock, instant });
        renderControlsForCurrent('town', { gates: getStageGates(db, world(), rs, stage.id, devOn()),
          showNext: false, onOpenFacility: handleOpenFacility, onTravelGate: handleTravelGate });
        return;
      }
      const sp = db.pokedex.species[wb?.key];
      stageUI.showSpeaker({
        sprite: sp?.sprites?.front || '',
        nameKo: '',
        text: wb?.intro || `${withJosa(wb?.nameKo || '전설의 포켓몬', '이', '가')} 모습을 드러냈다!`,
        instant,
      });
      renderControlsForCurrent('story', {
        nextLabel: isLegendSpecies(sp) ? '전설의 포켓몬과 배틀' : '배틀 시작',
        nextSub: wb?.nameKo || sp?.nameKo || '',
        nextOpens: 'wildBoss',
        gates: mustCatch(stage, rs) ? getStageGates(db, world(), rs, stage.id, devOn()) : getWaysOut(db, world(), rs, devOn()),
        onTravelGate: handleTravelGate,
      });
      return;
    }

    // Cleared story stage shown again (gate / fly back): the stage's own revisit speaker, or nobody —
    // never a stand-in character (this used to put Cynthia on Lake Verity instead of Cyrus).
    const revisit = getStageRevisitSpeaker(db, rs, stage.id);
    if (revisit.sprite) stageUI.showSpeaker({ ...revisit, instant });
    else showPlace(revisit.nameKo, world().stageToMapId[stage.id], rumourHere(rs) || revisit.text);
    const doneGates = getStageGates(db, world(), rs, stage.id, devOn());
    // A finished place with nothing to catch offers its exits, not a wild search that finds nothing.
    if (doneGates.length && !wildPool(stage).length) {
      renderControlsForCurrent('town', { gates: doneGates, showNext: false, onOpenFacility: handleOpenFacility, onTravelGate: handleTravelGate });
      return;
    }
    if (doneGates.length && (!stage.postgame || !isRoadStage(stage))) {
      renderControlsForCurrent('route', {
        gates: doneGates,
        routeCleared: true,
        onTravelGate: handleTravelGate,
        onOpenFacility: handleOpenFacility,
      });
      return;
    }
    renderControlsForCurrent(stage.postgame ? 'postgame' : 'story', { nextLabel: '다음 장소로' });
  }

  /** Town hub: the town's art on the stage, facilities + gates below. */
  async function leaveGym() {
    const rs = getRegionState();
    if (busy || disposed || modalOpen || rs.activeBattle || getStage(db, rs.stageId)?.type !== 'gym') return;
    pushDevHistory('체육관 나가기');
    rs.stageProgress.outsideGym = true;
    choiceReplyQueue = null;
    stageUI.cancelPendingOverlays();
    await persist();
    renderCurrentView();
  }

  function townVisits(town, rs, gates) {
    const visits = [];
    const visit = !rs.currentFlyId && getStageProgressSummary(db, rs).visit;
    const gym = db.story.stages.find(s => s.type === 'gym' && world().stageToTownId[s.id] === town.id);
    const go = async fn => {
      if (busy || disposed || modalOpen) return;
      pushDevHistory('방문');
      if (!fn()) return;
      await persist();
      renderCurrentView();
    };
    if (visit && !visit.gym) visits.push({ ...visit, action: () => go(() => enterVisit(db, rs)) });
    if (!gym) return visits;
    const done = rs.completedStages.includes(gym.id);
    const gymGate = gates.find(g => g.to === gym.id);
    const gate = gymGate?.unlocked ? gymGate : null;
    const flyResume = rs.currentFlyId && (rs.stageId === gym.id || rs.stageProgressMemo?.[gym.id]);
    const locked = !done && !visit?.gym && !gate && !flyResume;
    const leader = gym.boss.nameKo;
    visits.push({
      label: '체육관', gym: true, done, locked,
      subtitle: locked ? (gymGate?.lockReasonKo || '마을 이야기를 마치면 열려요') : '관장 ' + leader,
      action: () => {
        if (done) {
          if (busy || disposed || modalOpen || rs.activeBattle || stageUI.dismissOverlay()) return;
          if (!features.some((f) => f.visitGym?.(gym))) greetIn(gym);
        } else if (visit?.gym) go(() => enterVisit(db, rs));
        else if (flyResume) go(() => resumeGym(db, rs, gym.id));
        else if (gate) handleTravelGate(gym.id, true);
      },
    });
    return visits;
  }

  /** Fly ids reached so far, for the map on the stage: the other towns stand grey on it, as on the town map. Null = every place is open. */
  const placesSeen = () => (devOn() ? null : new Set(getRegionState().visitedFlyIds || []));

  /** Dived, and the place has something to show down there (`scenery.underPicture`). */
  const underWater = (stage) => Boolean(stage?.scenery?.underPicture) && below === stage.id;

  /**
   * The recipe of the picture of a place by its name: the stage's own, that of a road of the same name, or the one of the town or place
   * (`world.pictures`). A place looks the same whatever happens there.
   */
  function pictureOf(nameKo) {
    const here = getStage(db, getRegionState().stageId);
    const drawn = (stage) => stage?.locationKo === nameKo && stage.scenery?.picture;
    if (drawn(here) && underWater(here)) return here.scenery.underPicture;
    // The place in the coat of the season (`seasonPictures`), where the region has seasons and the place more than one look.
    const season = seasonNow(db, getRegionState());
    if (season) {
      const turned = (stage) => stage?.locationKo === nameKo && stage.scenery?.seasonPictures?.[season];
      const picture = turned(here) || turned(db.story.stages.find(turned)) || world()?.seasonPictures?.[nameKo]?.[season];
      if (picture) return picture;
    }
    return drawn(here) || drawn(db.story.stages.find(drawn)) || world()?.pictures?.[nameKo] || '';
  }
  const roadScene = createRoadScene();

  /** A town, road, cave or lake with nobody to talk to: its picture. A place without one shows the region map with the player on it. */
  function showPlace(nameKo, mapId, message, { subtitleKo = '' } = {}) {
    atPlace = true;
    const picture = pictureOf(nameKo);
    if (picture) stageUI.showTownScene({ nameKo, subtitleKo, mapId: mapId || '', message, view: roadScene(picture, skyOf(), nameKo) });
    else stageUI.showTownScene({
      nameKo,
      subtitleKo,
      mapImage: mapImage(mapId),
      mapId: mapId || '',
      visited: placesSeen(),
      playerGender: getRegionState().playerGender || 'male',
      message,
      onAction: () => openMenu('map'),
    });
  }

  function showTown(town, { message = '', stage = null, gates, showNext, nextLabel, onTravelGate = handleTravelGate } = {}) {
    const rs = getRegionState();
    townMessageOnce = '';
    if (town.facilities?.includes('mom') && !landing) {
      // Home: Mom herself is there instead of the region map.
      stageUI.showSpeaker({
        sprite: 'trainers/johanna.png',
        nameKo: '엄마',
        text: momSays || momLine(rs),
        ...INDOORS,
      });
    } else if (nurseSays) showNurse();
    else showPlace(town.nameKo || stage?.locationKo || '', town.mapId, message, { subtitleKo: town.subtitleKo });
    // Rotom's room only matters (and only shows) once a Rotom has been caught.
    const facilities = (town.facilities || []).filter((id) => id !== 'rotom_room' || devOn() || rs.pokedexCaught?.includes('479'));
    const exits = gates || getStageGates(db, world(), rs, rs.stageId, devOn());
    const visits = townVisits(town, rs, exits);
    const extra = {
      town: { ...town, facilities }, visits,
      // The gym button above stands for the way into this town's own gym.
      gates: exits.filter(g => !(!g.cleared && getStage(db, g.to)?.type === 'gym' && world().stageToTownId[g.to] === town.id)),
      onOpenFacility: handleOpenFacility,
      onTravelGate,
    };
    if (showNext !== undefined) extra.showNext = showNext;
    else if (visits.length || exits.length) extra.showNext = false;
    if (nextLabel) extra.nextLabel = nextLabel;
    renderControlsForCurrent('town', extra);
  }

  /** The town the player stands in: flown to, or the one of the current stage. */
  const townHere = (rs) => (rs.currentFlyId ? townForFly(rs.currentFlyId) : getTownForStage(world(), rs.stageId));

  /** The story waits in the very town flown to: the player lands in the middle of it, not beside it. */
  function landOnStory(rs, flyId) {
    const at = (id) => world().stageToMapId[id] === flyId && !rs.completedStages.includes(id) && getTownForStage(world(), id);
    if (devOn()) return false;
    if (at(rs.stageId)) {
      landHere(db, rs);
      return true;
    }
    const left = Object.keys(rs.stageProgressMemo || {}).find(at);
    return Boolean(left) && travelToVisitedStage(db, world(), rs, left).ok;
  }

  /** Coming into a town: at home Mom looks after the party right away (a scene waiting there does it itself). */
  function greetAtHome(rs) {
    momSays = !rs.currentFlyId && getStageProgressSummary(db, rs).lines ? '' : arriveHome(db, world(), rs, townHere(rs));
  }

  /** Trainers of this road who want another battle (Vs. Seeker), for the row beside the stage. */
  const roadTrainerList = () => trainers.ready(getRegionState()).map(({ trainer: t, trainerIdx }) => ({
    ...(trainerIdx == null ? { trainerId: t.id } : { trainerIdx }), nameKo: t.nameKo, titleKo: t.titleKo, sprite: t.sprite, defeated: true, rematchable: true,
  }));

  /** What a trainer standing on the stage says: their own challenge line, never a system notice. */
  function trainerLine(trainer) {
    return formatStoryText(trainer.intro || '눈이 마주쳤으니 승부다!', getRegionState(), db);
  }

  /** A place walked with `모험하기`: the roads, and the Cycling Road, which has trainers but no wild Pokémon. */
  const onRoad = (stage) => isRoadStage(stage) || stage?.trainersStay === true;

  /** Road / dungeon screen: wild search, spray, collected items, nearby facilities, gates, met trainers. */
  function renderRoadView(stage, summary, rs, instant) {
    const cleared = summary.phase === 'complete';
    const partner = getWalkingPartner(stage, rs);
    atPlace = true;
    let text;
    if (wildBlocked(rs) && wildPool(stage).length && !summary.must.left && !trainers.more(rs)) {
      // Nobody at all would come: say why before `모험하기` is pressed in vain.
      text = devOn() ? '야생 포켓몬 차단이 켜져 있어요! 만날 트레이너가 더 없어요.' : '스프레이의 효과로 야생 포켓몬이 나오지 않는다!';
    } else if (!summary.road) {
      text = cleared ? stage.revisitNpc?.text || '' : '내리막길이 길게 뻗어 있다.';
    } else if (cleared && emptyNowKo(db, stage, rs)) {
      text = emptyNowKo(db, stage, rs);
    } else if (cleared && freshRoadClear(rs, summary)) {
      text = `${withJosa(stage.locationKo || stage.nameKo, '을', '를')} 끝까지 지나왔다!`;
    } else if (cleared && stage.weather) {
      text = `${stage.locationKo} — ${exploreHintKo(stage)}`;
    } else if (cleared) {
      text = roadTrainerList().length
        ? '다시 겨루고 싶어 하는 트레이너가 있다!'
        : exploreHintKo(stage);
    } else {
      text = exploreHintKo(stage);
    }
    if (partner) stageUI.showSpeaker({ ...speakerPropsFromLine(partner, stage, rs), instant });
    else if (stage.scenery?.bridge) showBridge(stage, rs, text);
    else showPlace(stage.locationKo || stage.nameKo, world().stageToMapId[stage.id], underWater(stage) ? '물빛이 어른거리는 바닷속이다.' : text);
    const gates = getStageGates(db, world(), rs, stage.id, devOn());
    const mode = stage.postgame && !gates.length ? 'postgame' : 'route';
    renderControlsForCurrent(mode, {
      gates,
      collectibles: countFinds(world(), rs, stage.id, db),
      town: getTownForStage(world(), stage.id),
      routeCleared: cleared,
      onTravelGate: handleTravelGate,
      onOpenFacility: handleOpenFacility,
    });
    stageUI.setRoadTrainers(roadTrainerList(), { onRematch: handleRematch, visible: true });
  }

  /** What a look around under the Cycling Road says; `shade` is the cave. */
  const BRIDGE_KO = {
    road: '머리 위로 자전거가 쌩쌩 지나간다. 사이클링로드의 다리다.',
    pillar: '다리를 받치는 커다란 기둥이다. 뒤쪽은 그늘이 져서 잘 안 보인다.',
    wall: '기둥 사이로 바위벽이 보인다. 특별한 것은 없다.',
    grass: '풀숲이 바스락거린다. 포켓몬이 숨어 있을지도 모른다.',
  };
  const STOOP_KO = '몸을 숙여 다리 그늘 안쪽을 들여다보니……';
  /** Hints of a hidden cave, one after another as the player walks here. */
  const SHADE_KO = ['', '어디선가 서늘한 바람이 불어온다……', '', '다리 그늘 쪽에서 낙엽이 굴러 나왔다.', '다리 위에서는 안 보이는 곳이 있을 것 같다……'];
  let bridgeScene = null;

  /** Route 206 from below the Cycling Road: the picture can be touched, and the cave in it is the player's to find. */
  function showBridge(stage, rs, text, said = '') {
    const cave = hiddenPlaceFrom(db, world(), stage.id);
    const found = isPlaceFound(rs, cave.id);
    const { wildWins = 0, trainerIdx = 0 } = rs.stageProgress || {};
    const dowsing = dowsingAt(world(), rs, stage.id);
    const hint = found ? '' : dowsing ? '다우징머신의 바늘이 다리 그늘을 가리키며 떨린다!' : SHADE_KO[(wildWins + trainerIdx) % SHADE_KO.length];
    bridgeScene ||= createBridgeScene({ onPoke: pokeBridge });
    bridgeScene.update({ found, sky: skyOf(), sign: dowsing || (rs.completedStages || []).includes(stage.id) });
    stageUI.showTownScene({
      nameKo: stage.locationKo, mapId: world().stageToMapId[stage.id], message: said || bridgeLineOnce || hint || text, view: bridgeScene.el,
    });
    bridgeLineOnce = '';
  }
  let bridgeLineOnce = '';

  /** Under the bridge into the cave: it comes to light every time the player goes in, not only when it is found. */
  async function stoopUnder({ from, to }) {
    const road = getStage(db, from);
    if (!road?.scenery?.bridge || hiddenPlaceFrom(db, world(), from)?.id !== to) return;
    stageUI.setPlaying(true);
    showBridge(road, getRegionState(), '', STOOP_KO);
    await bridgeScene.reveal(skyOf(), quickModalAnim() ? 0 : undefined);
  }

  async function pokeBridge(part) {
    if (busy || disposed || modalOpen) return;
    if (stageUI.dismissOverlay()) return;
    const rs = getRegionState();
    const stage = getStage(db, rs.stageId);
    const cave = hiddenPlaceFrom(db, world(), stage.id);
    if (part !== 'shade') {
      showBridge(stage, rs, '', BRIDGE_KO[part]);
      return;
    }
    if (isPlaceFound(rs, cave.id)) {
      await handleTravelGate(cave.id);
      return;
    }
    busy = true;
    stageUI.setPlaying(true);
    showBridge(stage, rs, '', STOOP_KO);
    try {
      await bridgeScene.reveal(skyOf(), quickModalAnim() ? 0 : undefined);
      findPlace(rs, cave.id);
      await persist();
    } finally {
      busy = false;
    }
    if (disposed) return;
    bridgeLineOnce = `바위 그늘에 동굴 입구가 숨어 있었다! ${withJosa(`「${cave.locationKo}」`, '을', '를')} 찾았다!`;
    renderCurrentView();
  }

  /** The line of a town with a rumour of its own: names the button below that follows it. */
  function rumourHere(rs) {
    const lead = getStageGates(db, world(), rs, rs.stageId, devOn()).find((g) => g.lead && g.unlocked);
    if (!lead) return '';
    const spot = lead.kind === 'ferry' ? '항구' : lead.labelKo;
    return `「${spot}」 쪽에서 소문이 들려온다.`;
  }

  // The town map lies over the picture while its switch is on, and its words in the talk window; the buttons stay. It steps back from whoever
  // speaks and from a battle: back at a place it is there again, unless it was asked for over a talk, which then waits until it is put away.
  let mapOn = false;
  let atPlace = false; // the screen just drawn is a place and nobody's turn to speak
  let mapView = null;
  let mapSign = '';
  let mapAskedAt = '';
  const screenKey = () => {
    const rs = getRegionState();
    return [save.currentRegion, rs.stageId, rs.currentFlyId, rs.stageProgress?.dialogueIdx, rs.stageProgress?.bossDone].join('|');
  };
  const mapFits = () => !whiteoutMode && !(getRegionState().activeBattle && !getRegionState().activeBattle.outcome);

  function turnMap(on) {
    if (on && (!mapFits() || busy || disposed)) {
      stageUI.showMap(mapView?.node.isConnected ? mapView.node : null); // the switch goes back to what is there
      return;
    }
    mapOn = on;
    mapAskedAt = on ? screenKey() : '';
    if (!on) mapView = null; // opened again, it starts from where the player stands
    syncMap();
  }

  /** After a screen is drawn: the map over it, or not. */
  function syncMap({ quiet = false } = {}) {
    if (mapAskedAt && mapAskedAt !== screenKey()) mapAskedAt = '';
    if (!mapOn || !mapFits() || !(atPlace || mapAskedAt)) {
      stageUI.showMap();
      putMapBoard();
      return;
    }
    const rs = getRegionState();
    const facts = {
      devMode: devOn(),
      currentMapId: rs.currentFlyId || db.world?.stageToMapId?.[rs.stageId] || null,
      playerGender: rs.playerGender || 'male',
      leads: getLegendLeads(db, world(), rs, devOn()),
      swarm: swarmNews(rs),
    };
    const sign = JSON.stringify([save.currentRegion, rs.stageId, rs.currentFlyId, rs.visitedFlyIds, rs.badges, Object.keys(rs.bag || {}).join(), rs.completedStages?.length, facts]);
    if (!mapView || sign !== mapSign) {
      mapSign = sign;
      mapView = renderTownMap(db, rs, {
        ...facts,
        seasons: features.find((f) => f.kind === 'seasons')?.strip() || null,
        onLead: followRumour,
        onFly: flyFromMap,
        onWords: (words) => stageUI.sayOfMap(words),
      });
    }
    stageUI.showMap(mapView.node);
    if (!quiet) stageUI.sayOfMap(mapView.words());
    putMapBoard();
  }

  /** What belongs to the map stands with the buttons: its pages and the seasons over them, the rumours below. */
  function putMapBoard() {
    const slot = stageUI.controlsSlot;
    const on = Boolean(mapView?.node.isConnected);
    for (const node of slot.querySelectorAll(':scope > :is(.pk-tmap-panel, .pk-tmap-leads)')) if (!on || ![mapView.panel, mapView.rumours].includes(node)) node.remove();
    if (on) {
      if (slot.firstChild !== mapView.panel) slot.prepend(mapView.panel);
      if (mapView.rumours && slot.lastChild !== mapView.rumours) slot.append(mapView.rumours);
    }
    stageUI.setMapUsable(mapFits());
    stageUI.fitNow();
  }

  async function flyFromMap(locId) {
    const rs = getRegionState();
    if (busy || !mapFits()) return;
    const res = await payFor({
      cost: priceOf('fly'), reasonKo: '포켓몬 공중날기', whatKo: '공중날기로 이동하려면',
      run: (r) => {
        const to = flyTo(db, r, locId, devOn() ? db.mapInfo : null);
        if (!to.ok) return to;
        pushDevHistory('공중날기');
        // Pal Park has no town: the player lands on the road in front of it.
        const road = !townForFly(to.flyId) && flyHubStage(db, world(), { ...r, currentFlyId: to.flyId });
        const landed = road && travelToVisitedStage(db, world(), r, road.id);
        if (landed && !landed.ok) return landed;
        if (!road && !landOnStory(r, to.flyId)) r.currentFlyId = to.flyId;
        return { ...to, road };
      },
    });
    if (!res || disposed) return;
    if (!res.ok) {
      toast(res.reason || '갈 수 없어요.');
      return;
    }
    const { road } = res;
    const arrivedKo = withJosa(road ? road.nameKo : res.locationKo, '으로', '로');
    stageUI.dropEventsElsewhere(placeKey());
    greetAtHome(rs);
    closeModal();
    turnMap(false); // it has done its work: the flight and the place flown to are to be seen
    busy = true;
    landing = true;
    try {
      await persist();
      if (disposed) return;
      await stageUI.playFlySequence({
        ...pickFlyMon(db, rs),
        destNameKo: arrivedKo,
        head: playerArt(db, rs.playerGender, 'head'),
        onDark: () => {
          busy = false;
          renderCurrentView();
          busy = true;
        },
      });
    } finally {
      busy = false;
      landing = false;
    }
    if (disposed || rs !== getRegionState()) return;
    if (townHere(rs)?.facilities?.includes('mom')) renderCurrentView();
    toast(`${arrivedKo} 이동했어요!`);
  }

  /** `?` pressed on the town map: straight to its scene, or a choice when there are several or the town can be flown to. */
  async function followRumour(mapId, flyThere) {
    const rs = getRegionState();
    const leads = getLegendLeads(db, world(), rs, devOn()).filter(l => l.mapId === mapId && l.state === 'open');
    if (!leads.length) return;
    const enter = async stageId => {
      if (busy || disposed || rs !== getRegionState()) return;
      pushDevHistory('이동');
      const from = walkFrom(rs);
      const res = await payFor({ ...GATE_WORDS, cost: (went) => gateCost(db, world(), from, went.to), run: (r) => travelToLead(db, world(), r, stageId, devOn()) });
      if (!res || disposed) return;
      if (!res.ok) return toast(res.reason);
      closeModal();
      mapOn = false;
      choiceReplyQueue = null;
      await persist();
      renderCurrentView();
    };
    if (leads.length === 1 && !flyThere) return enter(leads[0].stageId);
    const town = townForFly(mapId);
    openModal(renderArrivalChoices(leads, { onPick: enter, onClose: closeModal, subtitle: priceOf('gate') ? `이동 ${priceOf('gate')} P` : '',
      ...(flyThere ? { stayLabel: `${withJosa(town.nameKo, '으로', '로')} 공중날기`, onStay: flyThere } : {}) }));
  }

  async function handleTravelGate(targetId, enterGym = false) {
    if (busy || disposed || modalOpen) return;
    if (stageUI.dismissOverlay()) return;
    const rs = getRegionState();
    pushDevHistory('이동');
    busy = true; // nothing else starts while the way is being paid
    let res;
    try {
      res = await payFor({ ...GATE_WORDS, cost: (went) => gateCost(db, world(), went.from, went.to), run: (r) => travelThroughGate(db, world(), r, targetId, devOn()) });
    } finally {
      busy = false;
    }
    if (!res || disposed) return;
    if (!res.ok) {
      toast(res.reason || '지금은 갈 수 없어요.');
      return;
    }
    below = res.move?.hm === 'dive' ? res.to : ''; // out of a cave below the water: still under it
    if (enterGym && getStageProgressSummary(db, rs).visit?.gym) enterVisit(db, rs);
    stageUI.dropEventsElsewhere(placeKey());
    greetAtHome(rs);
    tickDaycare(rs, 1);
    busy = true;
    try {
      await Promise.all([persist(), res.gate.kind === 'ferry' && playFerry(stageUI.stageEl,
        Boolean(configOf(db).sailOut?.includes(res.to)), `${withJosa(getStage(db, res.to).locationKo, '으로', '로')} 가는 배`), stoopUnder(res)]);
    } finally {
      busy = false;
    }
    if (disposed) return;
    if (res.unlocked?.hallOfFame) {
      showUnlockedToasts(res.unlocked);
      showHallOfFame(rs);
      return;
    }
    const move = res.move && (res.move.first || MOVE_SCENES[res.move.hm]?.cross) ? res.move : null;
    if (move) await showFieldMove(move.hm, { bg: getStage(db, res.from)?.bg, back: res.gate.direction === 'back', door: move.door, brief: !move.first, onDark: renderCurrentView });
    else renderCurrentView();
    if (disposed) return;
    showUnlockedToasts(res.unlocked); // after the scene change: the old picture fades out first
    if (res.hmPass) announce(res.hmPass.textKo);
  }

  /** A field move on the stage, by whoever knows it (`playFieldMove`). `onDark` draws what comes after it. */
  async function showFieldMove(hm, { onDark, ...opts }) {
    const rs = getRegionState();
    busy = true;
    try {
      await stageUI.playMoveSequence({
        ...pickMoveMon(db, rs, hm), hm, moveKo: (db.rules.hms || []).find((h) => h.id === hm)?.nameKo || '', ride: playerArt(db, rs.playerGender, 'ride'), ...opts,
        onDark: () => {
          busy = false;
          onDark?.();
          busy = true;
        },
      });
    } finally {
      busy = false;
    }
  }

  /** Rematch from the met-trainer list: an index of the road's own trainers, or the id of one met by choice. */
  function handleRematch(ref) {
    const rs = getRegionState();
    const stage = getStage(db, rs.stageId);
    const trainer = stage?.trainers?.[ref];
    const found = trainer ? { trainer, trainerIdx: ref } : trainers.find(rs, ref);
    return found && faceTrainer(found, { again: true });
  }

  /** A trainer steps up and says their line; the battle comes right after. False when the game was closed meanwhile. */
  async function stepUp(tr, line, backdrop = null) {
    busy = true;
    try {
      stageUI.setRoadTrainers([], { visible: false });
      if (backdrop) stageUI.setBackdrop(backdrop);
      stageUI.showSpeaker({ sprite: tr.sprite || '', nameKo: trainerLabel(tr), text: line });
      stageUI.setPlaying(true);
      return await stageUI.holdForReading(line) && !disposed;
    } finally {
      busy = false;
    }
  }
  /** A Gym already won without a puzzle: its leader has a word, then the town is back. */
  async function greetIn(gym) {
    const rs = getRegionState();
    if (await stepUp(gym.boss, formatStoryText(gym.boss.talkKo, rs, db), meetOptions(db, rs, gym.boss, gym))) renderCurrentView({ instant: true });
  }
  /** The first line of a battle whose trainer has already spoken. */
  const challengeKo = (tr) => `${withJosa(trainerLabel(tr), '이', '가')} 승부를 걸어왔다!`;

  /** The player asked for this trainer: their line first, then the battle. */
  async function faceTrainer({ trainer: tr, place, trainerIdx = null }, { again = false } = {}) {
    if (busy || disposed || modalOpen) return;
    if (stageUI.dismissOverlay()) return;
    const rs = getRegionState();
    if (!(rs.party || []).some((m) => m && !m.isEgg && m.hp > 0)) {
      toast(REST_FIRST_KO);
      return;
    }
    const line = formatStoryText((again && tr.rematchLineKo) || tr.intro || '한 번 더 승부다!', rs, db);
    const meeting = trainerIdx == null ? meetOptions(db, rs, tr, place, { again }) : null;
    if (!(await stepUp(tr, line, meeting))) return;
    if (meeting) {
      await startBattle(meeting, null, null, challengeKo(tr));
      return;
    }
    const res = startTrainerRematch(db, rs, rs.stageId, trainerIdx);
    if (!res.ok) {
      toast(res.reason || '지금은 재대결할 수 없어요.');
      renderCurrentView({ instant: true });
      return;
    }
    await startBattle({ kind: 'trainer', enemyTrainer: res.trainer, stageId: rs.stageId }, null, res.battle, challengeKo(tr));
  }

  /** Town / road facility buttons (`world.towns[].facilities`). */
  function handleOpenFacility(id) {
    if (busy || disposed) return;
    const rs = getRegionState();
    if (rs.activeBattle && !rs.activeBattle.outcome) return;
    const changed = () => {
      const saved = persist();
      updateHeader();
      return saved;
    };
    const base = { onChange: changed, onClose: closeModal };
    const feature = features.find((f) => f.facilities?.includes(id) || f.opens?.(id));
    if (feature) {
      feature.open(id);
      return;
    }
    switch (id) {
      case 'center':
        openCenter('heal');
        return;
      case 'shop':
        openCenter('shop');
        return;
      case 'map':
        openMenu('map');
        return;
      case 'mom': {
        const res = healAtMom(rs);
        // A heal shows up as Mom's line in the town scene; only a refusal needs an alert.
        if (!res.ok) {
          toast(res.reason || res.msg);
          return;
        }
        // The same words again would look like a dead button.
        if (momSays === res.msg) toast('포켓몬들이 모두 건강해졌어요!');
        momSays = res.msg;
        changed().then(() => {
          if (!disposed && !modalOpen && !busy) renderCurrentView({ instant: true });
        });
        return;
      }
      case 'lab':
        openModal(renderLabEvalModal(db, rs, { onClose: closeModal }));
        return;
      case 'fossil':
        openModal(renderFossilModal(db, rs, { ...base, cost: db.facilities?.fossil?.cost ?? priceOf('field'), pay: payFor }));
        return;
      case 'flower':
        openModal(renderFlowerShopModal(db, rs, { ...base, ctx: featureCtx }));
        return;
      case 'bebe':
      case 'porygon_house':
        openModal(renderGiftModal(db, rs, giftOffer(db, world(), rs, id), base));
        return;
      case 'rotom_room':
        openModal(renderRotomRoomModal(db, rs, base));
        return;
      case 'herb':
        openModal(renderHerbShopModal(db, rs, base));
        return;
      case 'daycare':
        openModal(renderDaycareModal(db, rs, { ...base, devMode: devOn() }));
        return;
      case 'daycare_solo':
        openModal(renderDaycareModal(db, rs, { ...base, devMode: devOn(), mode: 'raise' }));
        return;
      case 'daycare_second':
        openModal(renderDaycareModal(db, rs, { ...base, devMode: devOn(), mode: 'second' }));
        return;
      case 'dept_store':
        openModal(renderDeptStoreModal(db, rs, base));
        return;
      case 'massage':
        openModal(renderMassageModal(db, rs, base));
        return;
      default:
        toast('아직 준비 중인 시설이에요.');
    }
  }

  /** After a road trainer: the spray ran out. One kind left in the bag → ask 예/아니오, more kinds → choose one, none left → toast. */
  function showRepelExpired(found, onDone) {
    if (!found) {
      onDone?.();
      return;
    }
    // The bag is read now: road items picked up after the same trainer may have added more.
    const owned = devOn() ? [] : getOwnedRepels(db, getRegionState());
    if (!owned.length) {
      announce(`스프레이의 효과가 떨어졌다! ${withJosa(found.nameKo, '을', '를')} 다 썼다.`);
      onDone?.();
      return;
    }
    let answered = false;
    const finish = async (slug) => {
      if (answered) return;
      answered = true;
      closeModal();
      if (slug) {
        const rs = getRegionState();
        const res = applyRepel(db, rs, slug);
        toast(res.msg);
        if (res.ok) await persist();
      }
      onDone?.();
    };
    const [first] = owned;
    openModal(owned.length > 1
      ? renderSprayPickerModal(db, owned, { sayKo: '스프레이의 효과가 떨어졌다!\n어느 것을 또 쓰시겠습니까?', onPick: finish, onNo: () => finish(null), onClose: () => finish(null) })
      : renderSprayExpireModal(db, { ...first, remainingInBag: first.qty }, { onYes: () => finish(first.slug), onNo: () => finish(null) }));
  }

  /** `prebuilt`: a battle already created by the engine (trainer rematch); `introText` overrides its first line. */
  async function startBattle(opts, vsMeta = null, prebuilt = null, introText = '') {
    if (busy || disposed) return;
    stageUI.setRoadTrainers([], { visible: false });
    // A notice of the road must not lie over the opponent's HP box.
    stageUI.hideNotice();
    healedKeys.clear(); // whoever walks along says the same words again after a later battle, and means them
    const rs = getRegionState();
    busy = true;
    battleSubView = 'root';
    lowPointsMsg = '';
    lastBattleText = '';
    try {
      // Special trainers (gym leaders, rival, commanders, Cyrus, Elite Four, champion) and bosses get
      // the VS cut-in, which waits for a click. The flag may sit on the battle or on the trainer.
      const tr = opts.enemyTrainer;
      const vsWanted = !prebuilt && Boolean(tr) && (opts.isSpecialTrainer === true || opts.isBoss === true
        || tr.isSpecialTrainer === true || tr.isBoss === true || opts.kind === 'boss');
      const vs = vsWanted
        ? { nameKo: tr.nameKo, titleKo: tr.titleKo || '', sprite: tr.sprite, ...(vsMeta || {}) }
        : null;
      if (vs?.nameKo && vs?.sprite) {
        // `다음 ▶` answers the cut-in, which waits for a click.
        stageUI.setPlaying(true);
        const go = await stageUI.playVsBanner(vs);
        // Cancelled (dev jump, reset, pause…): whoever cancelled has already redrawn the screen.
        if (!go || disposed) return;
      }
      const battle = prebuilt || createBattle(db, {
        ...opts,
        enemyTrainer: withNamesSaid(db, rs, opts.enemyTrainer),
        regionState: rs,
        devMode: devOn(),
      });
      if (opts.meet) battle.meet = opts.meet;
      if (opts.gymPuzzle) battle.gymPuzzle = opts.gymPuzzle;
      saveBehind(); // before the scene plays: whoever was met is still there after a reload
      // A trainer's own words were heard on the road / in the gym already: the battle opens with the challenge.
      const introLine = introText
        || (opts.kind === 'wildBoss'
          ? `${withJosa(opts.wildMon?.nickname || '전설의 포켓몬', '이', '가')} 나타났다!`
          : opts.kind === 'wild'
            ? `앗! 야생 ${withJosa(opts.wildMon?.nickname || '포켓몬', '이', '가')} 나타났다!`
            : `${withJosa(trainerLabel(opts.enemyTrainer, '트레이너'), '이', '가')} 승부를 걸어왔다!`);
      lastBattleText = introLine;
      const vb = toViewBattle(battle);
      // The trainers stand on the field first; the encounter / challenge line gets its reading time.
      stageUI.showBattle(db, { ...vb, showEnemyTrainer: Boolean(battle.enemyTrainer), showPlayerTrainer: true }, rs.playerGender || 'male');
      // The battle's own buttons (dimmed until the intro lines end) replace the road's at once.
      renderControlsForCurrent('battle');
      let alive = await stageUI.holdForReading(introLine);
      if (alive) {
        alive = await stageUI.playBattleEvents(db, vb, [...openingEvents(battle), ...(battle.introEvents || [])], {
          onText: (t) => { lastBattleText = t; },
        });
      }
      if (alive && !disposed && rs.activeBattle === battle) promptBattleTurn(battle);
    } finally {
      busy = false;
    }
    updateHeader();
    renderControlsForCurrent('battle');
  }

  async function handleNext() {
    if (disposed) return;
    // A focused button pressed with Enter while a cut is waiting: the press belongs to the cut.
    if (stageUI.dismissOverlay()) return;
    if (busy || advancing) return;
    const rs = getRegionState();
    if (rs.currentFlyId) {
      landHere(db, rs);
      advancing = true;
      try {
        await persist();
      } finally {
        advancing = false;
      }
      renderCurrentView();
      return;
    }
    const summary = getStageProgressSummary(db, rs);
    const stage = summary.stage;
    if (!stage) return;

    if (isDialoguePhase(summary.phase)) {
      const dc = getDialogueContext(rs, summary);
      if (dc.reply) {
        dc.reply.idx += 1;
        if (dc.reply.idx < dc.reply.lines.length) {
          renderCurrentView();
          return;
        }
        const retry = dc.reply.retry;
        choiceReplyQueue = null;
        if (retry) {
          // Back to the original question.
          renderCurrentView();
          return;
        }
      } else if (dc.choosing || dc.ask) {
        return; // must pick one of the choices / answer
      }
    }

    if (isDialoguePhase(summary.phase) || summary.phase === 'town' || summary.phase === 'complete') {
      pushDevHistory(isDialoguePhase(summary.phase) ? '대사' : '다음');
      const res = advanceStage(db, rs, null, { world: world() });
      showUnlockedToasts(res.unlocked || { rewards: res.earlyRewards });
      advancing = true;
      try {
        await persist();
      } finally {
        advancing = false;
      }
      if (res.unlocked?.hallOfFame) {
        showHallOfFame(rs);
        return;
      }
      await showNextStep(rs, summary);
      return;
    }

    if (summary.phase === 'visit') {
      pushDevHistory('방문');
      if (!enterVisit(db, rs)) return;
      advancing = true;
      try {
        await persist();
      } finally {
        advancing = false;
      }
      renderCurrentView();
      return;
    }

    if (summary.phase === 'starter') {
      openStarterPicker();
      return;
    }

    if (summary.phase === 'boss') {
      const opts = getBossBattle(rs, summary);
      if (!opts || await nobodyFights(rs, summary)) return;
      const trainer = opts.enemyTrainer;
      await startBattle(
        opts,
        {
          nameKo: trainer.nameKo,
          titleKo: trainer.titleKo || (summary.rivalBattle ? '라이벌' : '보스'),
          sprite: trainer.sprite,
        },
      );
      return;
    }

    if (summary.phase === 'wildBoss') {
      const wb = stage.wildBoss;
      if (!wb || leadLock(db, world(), rs, stage.id) || await nobodyFights(rs, summary)) return;
      const mon = makeWildBoss(db, stage, rs);
      if (!rs.pokedexSeen.includes(wb.key)) rs.pokedexSeen.push(wb.key);
      await startBattle({
        kind: 'wildBoss',
        wildMon: mon,
        catchable: Boolean(wb.catchable),
        bg: stage.bg,
        enemyGround: stage.enemyGround,
        playerGround: stage.playerGround,
        stageId: stage.id,
      });
      return;
    }

    await handleExplore();
  }

  /** After a line: the rival's last word before a battle leads straight into it, anything else is just shown. */
  async function showNextStep(rs, from) {
    renderCurrentView();
    if (from.scene !== 'rival' || disposed || speedRunning) return;
    const now = getStageProgressSummary(db, rs);
    if (now.rivalBattle && !now.lines && rs.party.some((m) => !m.isEgg && m.hp > 0)) await handleNext();
  }

  /** An answer to one of Rowan's questions (`ask` lines). */
  async function handleAnswer(value) {
    if (busy || disposed || modalOpen) return;
    if (stageUI.dismissOverlay()) return;
    const rs = getRegionState();
    pushDevHistory('대답');
    if (!answerStoryAsk(db, rs, value).ok) return;
    await persist();
    if (!disposed) renderCurrentView();
  }

  async function handleChoice(choiceIdx) {
    if (busy || disposed || advancing) return;
    if (stageUI.dismissOverlay()) return;
    const rs = getRegionState();
    const dc = getDialogueContext(rs, getStageProgressSummary(db, rs));
    if (!dc?.choosing) return;
    const choice = dc.choices[choiceIdx];
    if (choice == null) return;
    if (choice.back) {
      pushDevHistory('다시 정하기');
      stepBackStory(db, rs, choice.back);
      await persist();
      renderCurrentView();
      return;
    }
    settleChoice(db, rs, choice);
    const rawReply = typeof choice === 'object' ? choice.reply : null;
    const lines = (Array.isArray(rawReply) ? rawReply : rawReply != null ? [rawReply] : [])
      .filter((l) => (typeof l === 'string' ? l : l?.text));
    const retry = typeof choice === 'object' && choice.retry === true;
    if (lines.length > 0) {
      choiceReplyQueue = { key: dc.key, lines, idx: 0, retry, choiceIdx };
      renderCurrentView();
      return;
    }
    if (retry) return;
    pushDevHistory('선택지');
    const res = advanceStage(db, rs, null, { world: world() });
    showUnlockedToasts(res.unlocked || { rewards: res.earlyRewards });
    advancing = true;
    try {
      await persist();
    } finally {
      advancing = false;
    }
    if (res.unlocked?.hallOfFame) {
      showHallOfFame(rs);
      return;
    }
    renderCurrentView();
  }

  async function handleSkip() {
    if (busy || disposed || advancing) return;
    const rs = getRegionState();
    const dc = getDialogueContext(rs, getStageProgressSummary(db, rs));
    if (!dc || dc.reply || dc.choosing || dc.ask) return;
    const from = getStageProgressSummary(db, rs);
    pushDevHistory('건너뛰기');
    const res = skipCurrentDialogues(db, rs);
    if (!res.ok) return;
    if (res.healed) announceHeal(res.healBy);
    showUnlockedToasts(res.unlocked || { rewards: res.earlyRewards });
    advancing = true;
    try {
      await persist();
    } finally {
      advancing = false;
    }
    if (res.unlocked?.hallOfFame) {
      showHallOfFame(rs);
      return;
    }
    skipCutOnce = true;
    const next = showNextStep(rs, from);
    skipCutOnce = false;
    await next;
  }

  /** Enter / Space / dialogue-box click: finish typing first, otherwise go to the next line. */
  function handleDialogueAdvance(ev) {
    if (disposed || modalOpen) return false;
    stageUI.clearSelection();
    // An event line (item found, badge…) takes the input first.
    if (stageUI.advanceEvent()) return true;
    // A waiting scene cut / VS cut-in takes the key first (also while a battle is being set up).
    if (stageUI.dismissOverlay()) return true;
    // The map lies over a talk: the talk goes on once it is away, from the line it stood at.
    if (mapAskedAt && !atPlace && mapView?.node.isConnected && !busy) {
      turnMap(false);
      return true;
    }
    // A battle line on screen: finish its typing, then skip its reading hold.
    if (busy && stageUI.isTyping()) {
      stageUI.finishTyping();
      return true;
    }
    if (stageUI.skipReadHold()) return true;
    if (advancing) return true; // the next line is on its way: this tap is used up
    if (busy) return false;
    if (whiteoutMode) {
      if (stageUI.isTyping()) stageUI.finishTyping();
      else handleWhiteoutRecover();
      return true;
    }
    const rs = getRegionState();
    if (viewOwner()?.onAdvance) {
      if (stageUI.isTyping()) stageUI.finishTyping();
      else return viewOwner().onAdvance(ev);
      return true;
    }
    if (rs.currentFlyId || (rs.activeBattle && !rs.activeBattle.outcome) || viewOwner()?.onKey) return false;
    const dc = getDialogueContext(rs, getStageProgressSummary(db, rs));
    if (!dc) return false;
    if (stageUI.isTyping()) {
      stageUI.finishTyping();
      return true;
    }
    if (dc.choosing || dc.ask) return false;
    handleNext();
    return true;
  }

  /** Under `모험하기`: the outbreak it leads to (one in the water stands at `파도타기` or `낚시`, ui/wild.mjs). */
  function searchNoteKo(rs, stage) {
    const swarm = stage && swarmToday(db, rs);
    if (!swarm || swarm.stage.id !== stage.id || !searchSpots(db, stage, rs).some((s) => s.id === swarm.spot)) return '';
    return `${db.pokedex.species[swarm.key].nameKo} 대량발생!`;
  }

  /** Today's mass outbreak for the rumours of the town map. */
  function swarmNews(rs) {
    const at = swarmToday(db, rs);
    return at && {
      key: at.key,
      mapId: world().stageToMapId?.[at.stage.id] || '',
      here: !rs.currentFlyId && rs.stageId === at.stage.id,
      textKo: `${at.placeKo}에 ${withJosa(db.pokedex.species[at.key].nameKo, '이', '가')} 잔뜩 나타났다고 한다.`,
    };
  }

  /** The rest of the way can wait: wild Pokémon are also met while a trainer, a rival or a boss stands ahead. */
  function canSearchWild(rs, { stage, phase }) {
    if (!wildPool(stage).length || rs.currentFlyId) return false;
    return phase === 'trainer' ? isRoadStage(stage)
      : phase === 'boss' ? isRoadStage(stage) && !stage.rivalFirst : phase === 'wildBoss';
  }

  /** A wild battle at this place, or a thing found where something stirred; false when nothing came. */
  async function meetWild(rs, stage) {
    const found = findWild(db, stage, rs, { items: true });
    if (found?.item) {
      rs.bag[found.item] = Math.min(999, (Number(rs.bag[found.item]) || 0) + 1);
      announceItems([{ slug: found.item, nameKo: db.items[found.item].nameKo, qty: 1 }], `${VIA_KO[found.via]} `);
      persist();
      renderCurrentView();
    } else if (found) await startBattle(wildBattleOpts(found, stage.id), null, null, wildIntroKo(found));
    return Boolean(found);
  }

  /** The trainer whose turn it is on this stage. */
  async function meetStoryTrainer(rs, summary) {
    const { stage, trainer: tr, trainerIdx } = summary;
    if (!tr) return;
    if (trainerIdx != null) rs.stageProgress.faced = trainerIdx;
    // On a road nobody stood there before; in a gym the trainer is on the stage already.
    const road = onRoad(stage);
    const opts = getTrainerBattle(db, rs, summary);
    if (road && !(await stepUp(tr, trainerLine(tr), opts))) return;
    await startBattle(opts, null, null, road ? challengeKo(tr) : '');
  }

  /**
   * `모험하기`: a wild Pokémon, the next trainer who has to be beaten or one met by choice (`engine/adventure.mjs`).
   * `search`: a rival or a legend ahead can wait.
   */
  async function handleExplore({ search = false } = {}) {
    if (busy || disposed) return;
    const rs = getRegionState();
    const summary = getStageProgressSummary(db, rs);
    const { stage, phase } = summary;
    if (!stage) return;

    if (!search && !['wild', 'trainer', 'complete'].includes(phase)) {
      await handleNext();
      return;
    }
    if (await nobodyFights(rs, summary)) return;
    below = '';

    const next = nextMeeting({
      phase: search ? 'complete' : phase,
      faced: phase === 'trainer' && rs.stageProgress?.faced === summary.trainerIdx,
      beside: phase === 'trainer' && summary.trainerIdx == null,
      extras: onRoad(stage) || search ? trainers.waiting(rs) : [],
      // A place can stand empty for a season: then the next trainer comes at once, as behind a spray.
      hasWild: onRoad(stage) || search ? searchSpots(db, stage, rs).length > 0 : phase !== 'trainer',
      wildOff: wildBlocked(rs),
    });
    if (next.kind === 'extra') {
      await faceTrainer(next.extra);
      return;
    }
    if (next.kind === 'wild' && await meetWild(rs, stage)) return;
    if (search || phase === 'complete') {
      toast(noWildKo(rs, devOn(), stage));
      return;
    }
    if (phase === 'wild') {
      // The spray (or the switch of the dev tools, or a season without any) skips the wild Pokémon before the next trainer.
      pushDevHistory('야생 건너뛰기');
      passWild(db, rs);
      await persist();
      if (getStageProgressSummary(db, rs).phase !== 'trainer') {
        renderCurrentView();
        return;
      }
    }
    await meetStoryTrainer(rs, getStageProgressSummary(db, rs));
  }

  async function useRepel(slug) {
    const rs = getRegionState();
    const res = applyRepel(db, rs, slug);
    if (res.ok) await persist();
    if (res.ok && !disposed && !modalOpen && !busy) renderCurrentView({ instant: true });
    // A short alert, not a dialogue line: the trainer who steps up now speaks for themselves.
    toast(res.msg);
  }

  /**
   * The `스프레이` switch. Off → on goes on with the paused spray, else opens a can (two or more kinds: choose one).
   * On → off keeps what is left. Dev mode switches the wild block instead.
   */
  async function handleSpraySwitch() {
    if (busy || disposed) return;
    if (devOn()) {
      await handleDevToggleWild();
      return;
    }
    const rs = getRegionState();
    if (pauseRepel(rs) || resumeRepel(rs)) {
      await persist();
      if (!disposed && !modalOpen && !busy) renderCurrentView({ instant: true });
      return;
    }
    const owned = getOwnedRepels(db, rs);
    if (!owned.length) {
      toast('스프레이가 없어요! 프렌들리숍에서 살 수 있어요.');
      return;
    }
    if (owned.length === 1) {
      await useRepel(owned[0].slug);
      return;
    }
    openModal(renderSprayPickerModal(db, owned, {
      onPick: async (slug) => {
        closeModal();
        await useRepel(slug);
      },
      onClose: closeModal,
    }));
  }

  /** Unified Pokémon Center (towns, cities and the Pokémon League only): heal tab + Friendly Shop tab. */
  function openCenter(tab = 'heal') {
    if (busy || disposed) return;
    const rs = getRegionState();
    const stage = flyDestination(rs) || getStage(db, rs.stageId);
    if (!canUsePokemonCenter(db, rs, world()) || (rs.activeBattle && !rs.activeBattle.outcome)) {
      toast('포켓몬센터는 마을·시티와 포켓몬리그에서만 들를 수 있어요.');
      return;
    }
    openModal(
      renderPokemonCenter(db, rs, [...getMartStock(db, rs),
        ...getTownMints(db, rs.currentFlyId ? townForFly(rs.currentFlyId) : getTownForStage(world(), rs.stageId))], {
        tab,
        locationKo: (rs.currentFlyId ? townForFly(rs.currentFlyId) : getTownForStage(world(), rs.stageId))?.nameKo
          || stage?.locationKo || stage?.nameKo || '',
        healCost: devOn() ? 0 : (db.rules?.pointCosts?.pokemonCenter ?? 1),
        devMode: devOn(),
        getPoints: () => api?.points?.balance?.() ?? 0,
        onHeal: async () => {
          const res = await usePokemonCenter(db, rs, api, { devMode: devOn() });
          toast(res.msg);
          if (res.ok) {
            res.pokerus = nurseFindsPokerus(rs);
            await persist();
            updateHeader();
          }
          return res;
        },
        onBuy: async (slug, qty) => {
          const res = buyItem(db, rs, slug, qty);
          toast(res.msg);
          if (res.ok) {
            await persist();
            updateHeader();
          }
          return res;
        },
        onSell: async (slug, qty) => {
          const res = sellItem(db, rs, slug, qty);
          toast(res.msg);
          if (res.ok) {
            await persist();
            updateHeader();
          }
          return res;
        },
        onClose: closeModal,
      }),
    );
  }

  function showNurse() {
    stageUI.showSpeaker({ sprite: 'trainers/pokemoncenterlady.png', nameKo: '간호순', text: nurseSays, ...INDOORS });
    nurseSays = '';
  }

  /** A loss in a town flown to, settled at its own Pokémon Center: answers as `settleLoss`, null anywhere else. */
  function lostInTown(rs, battle) {
    const town = rs.currentFlyId && canUsePokemonCenter(db, rs, world()) ? townForFly(rs.currentFlyId) : null;
    if (!town || town.hasCenter === false) return null;
    const paid = getLossMoney(rs, battle);
    recoverHere(rs, paid);
    return {
      ok: true, moved: false, hasCenter: true, home: false, placeKo: town.nameKo, goesOn: false, paid,
      paidKo: paid ? `${trainerLabel(battle.enemyTrainer, '트레이너')}에게 ${paid.toLocaleString('ko-KR')}원을 건넸다…` : '',
    };
  }

  /** The dark screen after `whiteoutToCenter` / `settleLoss`: `firstKo`, then where everybody was taken. */
  function rushedTo(wo, firstKo) {
    whiteoutMode = true;
    whiteoutHome = wo.home;
    whiteoutPlace = wo.hasCenter ? wo.placeKo : '';
    whiteoutLines = [firstKo, `지친 포켓몬들을 안고 ${wo.hasCenter ? `${wo.placeKo} 포켓몬센터로` : '집으로'} 달려갔다……`].filter(Boolean);
  }

  /**
   * Asked before a battle of the road or the story, ahead of its words and its points: true = nobody can fight, so there is none.
   * Where neither a door, a road nor a Pokémon Center is open, the party is taken to the last Center for free, or nobody would get out.
   */
  async function nobodyFights(rs, { stage, phase }) {
    if (hasFighter(rs)) return false;
    const ways = phase === 'complete' ? getStageGates(db, world(), rs, stage.id, devOn()) : getWaysOut(db, world(), rs, devOn());
    if (!rs.party?.some((m) => m && !m.isEgg) || stage.type === 'gym' || canUsePokemonCenter(db, rs, world()) || ways.some((g) => g.unlocked)) {
      toast(NO_FIGHTER_KO);
      return true;
    }
    rushedTo(whiteoutToCenter(db, rs, world()), NO_FIGHTER_KO);
    await persist();
    renderCurrentView();
    return true;
  }

  async function handleWhiteoutRecover() {
    if (!whiteoutMode) return; // pressed again while the first press is being saved
    const rs = getRegionState();
    if (whiteoutLines.length > 1) {
      whiteoutLines.shift();
      renderCurrentView();
      return;
    }
    // The battle loss already healed the party for free and moved the player (settleLoss).
    const place = whiteoutPlace;
    const home = whiteoutHome;
    whiteoutMode = false;
    whiteoutPlace = '';
    whiteoutHome = false;
    rs.activeBattle = null;
    momSays = home ? '정신이 드니? 다친 포켓몬들을 안고 뛰어왔더구나. 엄마가 모두 돌봐 주었으니 이제 괜찮아. 건강해졌단다!' : '';
    nurseSays = home ? '' : `${place} 포켓몬센터입니다. 맡겨 주신 포켓몬은 모두 건강해졌습니다! 또 이용해 주세요!`;
    await persist();
    renderCurrentView();
    if (nurseSays) showNurse();
  }

  /** Move-learn and evolution questions that follow a battle's EXP. */
  function queueExpFollowUps(res, rs) {
    // Enqueue pending move-learn & evolution modals from EXP gains
    for (const gain of res.battle.expGains || []) {
      const liveMon = rs.party.find((m) => m.uid === gain.uid);
      if (!liveMon) continue;
      for (const mv of gain.pendingMoves || []) {
        later({ kind: 'move', mon: clone(liveMon), moveSlug: mv });
      }
    }
    // Capture the battle location before advancing, but check moves after learning.
    const leveled = new Set(res.battle.expGains?.filter((g) => g.leveledUp).map((g) => g.uid));
    for (const mon of rs.party) {
      if (leveled.has(mon.uid)) later({ kind: 'evo', mon, context: evolutionContext(rs) });
    }
  }

  /** End of a facility battle: the feature takes the result, the story never hears of it. */
  async function concludeFeatureBattle(feature, res, rs, battle) {
    queueExpFollowUps(res, rs);
    rs.activeBattle = null;
    battleSubView = 'root';
    feature.afterBattle?.(res.outcome, battle, res);
    const settled = settleRuleStages(db, rs, world());
    if (settled) showUnlockedToasts(settled);
    tickDaycare(rs, battle.turn || 1);
    tickFeatures(battle.turn || 1);
    await persistSettled();
    updateHeader();
    busy = false;
    processPostBattleQueue(() => {
      if (!feature.resumeView?.(res.outcome, battle)) renderCurrentView();
    });
  }

  /** Shared victory tail: EXP follow-ups (move learn / evolution), story advance, rewards. */
  async function concludeBattleWin(res, rs, turns = 1) {
    queueExpFollowUps(res, rs);
    rs.activeBattle = null;
    battleSubView = 'root';
    pushDevHistory('배틀');
    const adv = settleBattleWin(db, rs, res.battle, { world: world() });
    showUnlockedToasts(adv.unlocked);
    if (adv.wildBossRetry) announce('쓰러졌던 포켓몬이 다시 몸을 일으켰다! 마음을 가다듬고 다시 도전하자.');
    showRoadFinds(adv);
    tickDaycare(rs, turns);
    tickFeatures(turns);
    await persistSettled();
    updateHeader();
    busy = false;
    processPostBattleQueue(() => {
      if (adv.unlocked?.hallOfFame) {
        showHallOfFame(rs);
        return;
      }
      renderCurrentView();
      showRepelExpired(adv.repelExpired, () => {
        if (!disposed && !modalOpen && !busy) renderCurrentView({ instant: true });
      });
    });
  }

  /** Dev mode: wins the battle in progress — or the one waiting on this screen — instantly, for 0 P. */
  async function handleDevSkipBattle() {
    if (!devOn() || disposed) return;
    if (stageUI.hasPendingOverlay()) {
      // A VS cut-in is waiting for a click: drop it and let its startBattle() unwind first.
      stageUI.cancelPendingOverlays();
      await new Promise((resolve) => { setTimeout(resolve, 0); });
    }
    if (busy || disposed || whiteoutMode) return;
    const rs = getRegionState();
    if (!rs.party?.length) {
      toast('파티에 포켓몬이 없어요.');
      return;
    }
    let battle = rs.activeBattle && !rs.activeBattle.outcome ? rs.activeBattle : null;
    busy = true;
    try {
      if (!battle) {
        const summary = getStageProgressSummary(db, rs);
        const stage = summary.stage;
        if (!stage || !DEV_SKIP_PHASES.has(summary.phase)) {
          busy = false;
          return;
        }
        const base = {
          regionState: rs,
          devMode: true,
          bg: stage.bg,
          enemyGround: stage.enemyGround,
          playerGround: stage.playerGround,
          stageId: stage.id,
        };
        if (summary.phase === 'wild') {
          const found = findWild(db, stage, rs);
          if (!found) {
            // Wild block (or a repel) is on, or nothing lives here this season: there is no wild battle to win, go straight past them.
            pushDevHistory('야생 건너뛰기');
            passWild(db, rs);
            await persist();
            busy = false;
            renderCurrentView();
            return;
          }
          battle = createBattle(db, { ...base, ...wildBattleOpts(found, stage.id) });
        } else if (summary.phase === 'trainer') {
          const opts = getTrainerBattle(db, rs, summary);
          battle = createBattle(db, { ...base, ...opts });
          if (opts.meet) battle.meet = opts.meet;
        } else if (summary.phase === 'boss') {
          const opts = getBossBattle(rs, summary);
          if (opts) battle = createBattle(db, { ...base, ...opts });
        } else if (summary.phase === 'wildBoss' && stage.wildBoss) {
          const wb = stage.wildBoss;
          const mon = makeWildBoss(db, stage, rs);
          battle = createBattle(db, { ...base, kind: 'wildBoss', wildMon: mon, catchable: Boolean(wb.catchable) });
        }
        if (!battle) {
          busy = false;
          return;
        }
      }
      stageUI.cancelAnimations();
      lowPointsMsg = '';
      lastBattleText = '';
      pushDevHistory('배틀 건너뛰기');
      const feature = featureOf(battle);
      if (feature?.step) {
        busy = false;
        toast('이 배틀은 건너뛸 수 없어요.');
        renderCurrentView({ instant: true });
        return;
      }
      const res = devWinBattle(db, battle, feature?.battleState?.(rs) || rs);
      countBattles();
      if (feature) {
        await concludeFeatureBattle(feature, { ...res, outcome: 'win' }, rs, battle);
        return;
      }
      toast(res.reward?.money > 0
        ? `배틀을 건너뛰었어요. 상금 ${res.reward.money.toLocaleString('ko-KR')}원을 받았어요.`
        : '배틀을 건너뛰었어요.');
      await concludeBattleWin(res, rs);
    } catch (err) {
      busy = false;
      console.error('pokemon dev skip error', err);
      toast('배틀을 건너뛰지 못했어요. 다시 해 봐요.');
      renderCurrentView({ instant: true });
    }
  }

  /** Dev mode: wild-encounter block ON/OFF (no repel is consumed). Returns the new value. */
  async function handleDevToggleWild() {
    if (!devOn() || disposed) return undefined;
    const rs = getRegionState();
    rs.devNoWild = rs.devNoWild !== true;
    await persist();
    updateHeader();
    if (!busy && !(rs.activeBattle && !rs.activeBattle.outcome)) renderCurrentView({ instant: true });
    return rs.devNoWild;
  }

  /** Dev mode: stay at an hour of the day, `null` = the real clock. Never saved. */
  function handleDevHour(hour) {
    if (!devOn() || disposed) return;
    setClockHour(hour);
    if (!busy && !(getRegionState().activeBattle && !getRegionState().activeBattle.outcome)) renderCurrentView({ instant: true });
    openMenu('dev');
  }

  async function handleDevToggle(next, { reopenPanel = true } = {}) {
    if (!isAdmin || disposed) return;
    if (Boolean(next) === devOn()) {
      updateHeader();
      return;
    }
    // The adventure is put aside as it is: never in the middle of a turn, whose prize would stay without the win.
    const playing = () => next && (busy || speedRunning || settling);
    const wait = () => {
      toast('지금 하던 일이 끝난 뒤에 켤 수 있어요.');
      updateHeader();
    };
    if (playing()) { wait(); return; }
    const rid = regionIdOf(save);
    // What is done from here on is not saved, so what was done before has to be.
    if (next && await sync.flush() === 'offline') {
      toast('서버에 저장하지 못하고 있어서 지금은 개발자 모드를 켤 수 없어요.');
      updateHeader();
      return;
    }
    if (disposed || Boolean(next) === devOn()) return;
    if (playing()) { wait(); return; }
    resetTransientView();
    devHistory.length = 0;
    if (next) {
      enableDevMode(db, save, rid, (key, level, opts) => createMon(db, key, level, opts));
    } else {
      setClockHour(null);
      disableDevMode(save);
      repairHatchlings(save, makeMon); // the copy kept from before may hold one
      // A region still being built is closed again.
      if (!canEnterRegion(db.region, false)) {
        save.currentRegion = null;
        await enterRegion(regionIdOf(save));
      }
      restoreAsks();
    }
    await persist();
    toast(next
      ? '개발자 모드를 켰어요. 여기서 한 일은 저장되지 않아요.'
      : '개발자 모드를 껐어요. 켜기 전 모험으로 돌아왔어요.');
    closeModal();
    renderCurrentView({ instant: true });
    if (!save.currentRegion) openRegionHubModal(false);
    else if (reopenPanel) openMenu('dev');
  }

  async function handleDevJump(stageId) {
    if (!devOn() || disposed) return;
    const rs = getRegionState();
    const stage = getStage(db, stageId);
    if (!stage) return;
    pushDevHistory('이야기 이동');
    resetTransientView();
    devJumpToStage(rs, stageId);
    closeModal();
    await persist();
    toast(`${withJosa(stage.nameKo || stageId, '으로', '로')} 이동했어요.`);
    renderCurrentView({ instant: true });
  }

  async function handleDevCreateMon({ key, level, shiny, dest }) {
    if (!devOn() || disposed) return;
    const rs = getRegionState();
    let mon;
    try {
      mon = createMon(db, key, level, { shiny: Boolean(shiny), metLocation: '개발자 모드', metLevel: level });
    } catch {
      toast('그 포켓몬은 만들 수 없어요.');
      return;
    }
    const res = devAddMon(rs, mon, dest === 'pc' ? 'pc' : 'party');
    if (!res.ok) {
      toast(res.reason);
      return;
    }
    await persist();
    toast(`${shiny ? '색이 다른 ' : ''}${mon.nickname} ${withJosa(`Lv.${mon.level}`, '을', '를')} ${dest === 'pc' ? 'PC 박스' : '파티'}에 넣었어요.`);
  }

  /** Dev mode TM pocket: teach any move at once (4 moves already → pick the one to replace). */
  async function handleTeachMove(moveSlug, partyIdx) {
    if (disposed) return;
    const rs = getRegionState();
    const mon = rs.party?.[partyIdx];
    if (!mon) return;
    const reopen = () => openMenu('bag', { tab: 'tms' });
    const machine = `tm-${moveSlug}`;
    let teaching = false;
    const teach = async (slotIdx) => {
      if (teaching || disposed || rs !== getRegionState()) return;
      const res = await payItem(machine, (r) => teachMachine(db, r, r.party[partyIdx], moveSlug, slotIdx, devOn()));
      if (!res || disposed) return;
      if (!res.ok) {
        toast(res.reason);
        return;
      }
      teaching = true;
      // A battle in progress works on its own copy of the party.
      const live = rs.activeBattle && !rs.activeBattle.outcome
        ? rs.activeBattle.playerSide?.team?.find((m) => m.uid === mon.uid)
        : null;
      if (live) live.moves = clone(mon.moves);
      // Four moves already: the "1, 2, 3… 짠!" scene has told it.
      if (slotIdx == null) toast(`${withJosa(mon.nickname || '포켓몬', '은', '는')} 새로 ${withJosa(db.moves[moveSlug]?.nameKo || moveSlug, '을', '를')} 배웠다!`);
      await persist();
      if (live && !busy) renderControlsForCurrent('battle');
      return true;
    };
    if ((mon.moves || []).length < 4) {
      if (await teach(null)) reopenIfOpen('bag', reopen);
      return;
    }
    // Choosing plays the scene of the new move at once, so a point that is missing is told first.
    const cost = devOn() ? 0 : itemUseCost(db, machine);
    if (!canPay(api, cost)) {
      toast(needPointsKo(ITEM_WHAT, cost));
      return;
    }
    openModal(
      renderMoveLearnModal(db, mon, moveSlug, {
        onReplace: async (slotIdx) => {
          await teach(slotIdx);
          reopenIfOpen('move-learn', reopen); // refused too: this window has had its one answer
        },
        onSkip: () => {
          closeModal();
          reopen();
        },
      }),
    );
  }

  /** The scene of a turn broke off. What a battle that is over brought is not lost with it: it is settled as if it had been seen. */
  function sceneLost(err, res) {
    if (!res.outcome) throw err;
    console.error('pokemon battle scene error', err);
    stageUI.cancelAnimations();
    return false;
  }

  async function handleBattleAction(uiAction) {
    if (busy || disposed || stale) return;
    const rs = getRegionState();
    const battle = rs.activeBattle;
    if (!battle || battle.outcome) return;

    // Map battle_controls.mjs action shape -> battle.mjs stepBattle action shape
    let engineAction;
    if (uiAction.type === 'move') {
      engineAction = { type: 'move', moveIdx: uiAction.index ?? uiAction.moveIdx ?? 0, ...(battle.megaQueued ? { mega: true } : {}) };
    } else if (uiAction.type === 'switch') {
      engineAction = { type: 'switch', partyIdx: uiAction.index ?? uiAction.partyIdx ?? 0 };
    } else if (uiAction.type === 'item') {
      const slug = uiAction.itemSlug || uiAction.slug;
      const def = db.items[slug];
      if (def?.pocket === 'balls') {
        engineAction = { type: 'ball', itemSlug: slug };
      } else {
        engineAction = { type: 'item', itemSlug: slug, partyIdx: uiAction.partyIdx, moveIdx: uiAction.moveIdx };
        if (uiAction.partyIdx == null) {
          const plan = battleItemPlan(db, battle, slug);
          if (plan.why) {
            if (battleSubView === 'item') { // not this one: the list again, and the reason
              battleSubView = 'bag';
              renderControlsForCurrent('battle');
            }
            sayInBattle(plan.why);
            return;
          }
          if (plan.ask) {
            battleItem = slug;
            battleSubView = 'target';
            promptBattleTurn(battle);
            renderControlsForCurrent('battle');
            return;
          }
          engineAction.partyIdx = plan.partyIdx ?? undefined;
        }
      }
    } else if (uiAction.type === 'run') {
      engineAction = { type: 'run' };
    } else {
      engineAction = uiAction;
    }

    const costsPoint = !devOn() && !battle.disguise && engineAction.type !== 'run' && !battle.forcedSwitch && !battle.askSwitch;
    const bal = api?.points?.balance?.() ?? 0;
    if (costsPoint && bal < 1) {
      lowPointsMsg = LOW_POINTS_MSG;
      battleSubView = 'root';
      promptBattleTurn(battle);
      renderControlsForCurrent('battle');
      return;
    }

    busy = true;
    lowPointsMsg = '';
    // The bag, the moves and the party board close at once: the turn plays over the four commands.
    const chosenFrom = battleSubView === 'item' ? 'bag' : battleSubView;
    battleSubView = 'root';
    renderControlsForCurrent('battle');

    try {
      const feature = featureOf(battle);
      const res = feature?.step
        ? feature.step(battle, engineAction)
        : stepBattle(db, battle, engineAction, feature?.battleState?.(rs) || rs, { devMode: devOn(), askSwitch: rs.askSwitchOff !== true });
      if (feature) rs.activeBattle = res.outcome ? null : battle;
      const invalid = Boolean(res.events?.[0]?.invalid);
      if (!invalid && uiAction.type === 'item') rs.recentBattleItem = engineAction.itemSlug;
      // The one-tap ball of the commands. The Master Ball is never thrown by a single tap.
      if (!invalid && uiAction.type === 'item' && engineAction.type === 'ball' && engineAction.itemSlug !== 'master-ball') rs.lastBall = engineAction.itemSlug;
      const fled = feature ? null : settleRoamerTurn(rs, battle, { invalid });
      if (fled) {
        res.events.push(fled);
        res.outcome = 'ran';
      }
      if (invalid) {
        // Refused: the choice stays open and the dialogue box says why.
        battleSubView = battle.forcedSwitch ? 'party' : chosenFrom;
        busy = false;
        renderControlsForCurrent('battle');
        sayInBattle(res.events[0].text);
        return;
      }
      if (res.outcome) settling = true;

      if (!invalid && res.turnCost > 0) {
        // A battle that is over is settled whatever the wallet says: its prize and EXP are in the save already.
        if (!payTurn(rs, api, res.turnCost, { over: Boolean(res.outcome) }) && !res.outcome) {
          lowPointsMsg = LOW_POINTS_MSG;
          busy = false;
          renderControlsForCurrent('battle');
          return;
        }
      }
      // Paid: the turn is kept before it plays, so a reload never takes the point and gives the turn back. One that ends
      // the battle is saved with its rewards below.
      if (!res.outcome) saveBehind();

      const played = await stageUI.playBattleEvents(db, toViewBattle(battle), res.events || [], {
        onText: (t) => { lastBattleText = t; },
      }).catch((err) => sceneLost(err, res));

      if (res.outcome && res.outcome !== 'ran') countBattles();
      if (feature && res.outcome && (res.outcome !== 'lose' || feature.ownsLoss)) {
        await concludeFeatureBattle(feature, res, rs, battle);
        return;
      }

      if (res.outcome === 'win' || res.outcome === 'caught') {
        await concludeBattleWin(res, rs, battle.turn || 1);
        return;
      }

      if (res.outcome === 'ran') {
        // battle.mjs already counted the escape as a road wild step (the next trainer may now appear).
        rs.activeBattle = null;
        battleSubView = 'root';
        tickDaycare(rs, battle.turn || 1);
        tickFeatures(battle.turn || 1);
        await persistSettled();
        busy = false;
        renderCurrentView();
        return;
      }

      if (res.outcome === 'lose') {
        rs.activeBattle = null;
        battleSubView = 'root';
        // Levels won before the loss stay: their moves and evolutions are asked for too, where the battle was.
        queueExpFollowUps(res, rs);
        // Whiteout: free full heal at the last visited Pokémon Center (no study points); the road keeps its progress.
        feature?.afterBattle?.('lose', battle, res);
        const wo = lostInTown(rs, battle) || settleLoss(db, rs, battle, world());
        if (wo.goesOn) {
          // The first rival battle: the rival speaks and the story goes on.
          pushDevHistory('배틀');
          await persistSettled();
          busy = false;
          processPostBattleQueue(() => renderCurrentView());
          return;
        }
        rushedTo(wo, wo.paidKo);
        await persistSettled();
        busy = false;
        processPostBattleQueue(() => renderCurrentView());
        return;
      }

      battleSubView = battle.forcedSwitch ? 'party' : 'root';
      if (played !== false && !disposed) promptBattleTurn(battle);
      updateHeader();
      busy = false;
      renderControlsForCurrent('battle');
    } catch (err) {
      busy = false;
      console.error('pokemon battle error', err);
      toast('배틀에서 문제가 생겼어요. 다시 해 봐요.');
      renderControlsForCurrent('battle');
    } finally {
      settling = false;
    }
  }

  function openStarterPicker() {
    openModal(
      renderStarterPicker(db, {
        onPick: async ({ starterKey }) => {
          const rs = getRegionState();
          pushDevHistory('파트너');
          const res = pickStarter(db, rs, starterKey);
          if (!res.ok) {
            toast(res.reason);
            return;
          }
          closeModal();
          await persist();
          toast(`${withJosa(res.mon.nickname, '과', '와')} ${regionShortKo(db)} 모험을 시작해요!`);
          renderCurrentView();
        },
        onClose: closeModal,
      }),
    );
  }

  function reopenIfOpen(modalKey, fn) {
    if (modalOpen && activeModal?.dataset?.pkModal === modalKey) fn();
  }

  function openShop() {
    const rs = getRegionState();
    const stock = getMartStock(db, rs);
    openModal(
      renderShop(db, rs, stock, {
        onBuy: async (slug, qty) => {
          const res = buyItem(db, rs, slug, qty);
          toast(res.msg);
          if (res.ok) {
            await persist();
            updateHeader();
          }
          return res;
        },
        onSell: async (slug, qty) => {
          const res = sellItem(db, rs, slug, qty);
          toast(res.msg);
          if (res.ok) {
            await persist();
            updateHeader();
          }
          return res;
        },
        onClose: closeModal,
      }),
    );
  }

  function openRegionHubModal(allowClose = true) {
    // A turn still playing belongs to the region on screen: its result is written there when it ends.
    const refuseBusy = () => {
      if (!busy && !speedRunning && !loadingRegion) return false;
      toast(loadingRegion ? '지방을 불러오고 있어요. 잠시만 기다려 주세요.' : '지금은 바꿀 수 없어요. 배틀이 멈추면 다시 눌러 주세요.');
      return true;
    };
    openModal(
      renderRegionHub(db.regions, save, {
        allowClose,
        onSelectRegion: async (regionId) => {
          if (refuseBusy()) return;
          const reg = (db.regions || []).find((r) => r.id === regionId);
          if (!canEnterRegion(reg, devOn())) {
            toast('아직 준비 중인 지방이에요!');
            return;
          }
          let entered = false;
          busy = true; // no battle starts while the other region's files are read
          loadingRegion = true;
          try {
            await enterRegion(regionId);
            entered = true;
          } catch (err) {
            console.error('pokemon region error', err);
            toast('지방을 불러오지 못했어요. 인터넷 연결을 확인하고 다시 골라 주세요.');
          } finally {
            busy = false;
            loadingRegion = false;
          }
          if (disposed) return;
          if (!entered) {
            // Drawn again while the files were read (the game was left and opened), the buttons are still grey.
            if (!paused && !modalOpen) renderCurrentView({ instant: true });
            return;
          }
          stageUI.cancelPendingOverlays();
          save.currentRegion = regionId;
          if (!save.regions[regionId]) save.regions[regionId] = createEmptyRegionState(regionId);
          if (devOn()) keepDevBackup(save, regionId);
          whiteoutMode = false;
          devHistory.length = 0;
          restoreAsks(); // those of the region left behind stay in its save
          closeModal();
          await persist();
          renderCurrentView();
          if (!api?.cloud) toast(TRIAL_MSG);
        },
        currentRegionId: save.currentRegion || null,
        onResetRegion: async (regionId) => {
          if (refuseBusy()) return;
          const reg = (db.regions || []).find((r) => r.id === regionId);
          if (!reg || !save.regions?.[regionId]) return;
          resetTransientView();
          devHistory.length = 0;
          resetRegionSave(save, regionId);
          restoreAsks(); // those of a region that was not the one reset
          await persist();
          toast(`${reg.nameKo || '지방'} 모험을 처음으로 되돌렸어요.`);
          renderCurrentView({ instant: true });
          openRegionHubModal(Boolean(save.currentRegion));
        },
        onResetAll: async () => {
          if (refuseBusy()) return;
          resetTransientView();
          devHistory.length = 0;
          resetAllGameSave(save);
          await persist();
          toast('모든 모험을 처음으로 되돌렸어요. 학습 기록과 포인트는 그대로예요.');
          renderCurrentView({ instant: true });
          openRegionHubModal(Boolean(save.currentRegion));
        },
        onClose: closeModal,
      }),
    );
  }

  /** The window of the form tools, where there are any. It takes the place of the menu it was asked for in; during a battle it only says why not. */
  const formChange = () => features.find((f) => f.kind === 'formChange');

  function openMenu(menuId, menuOpts = {}) {
    if (save.currentRegion) syncNight(getRegionState());
    if (menuId === 'dev') {
      if (!isAdmin) return;
      const rsDev = getRegionState();
      const hasBattle = Boolean(rsDev.activeBattle && !rsDev.activeBattle.outcome);
      openModal(
        renderDevPanel(db, rsDev, {
          devMode: devOn(),
          canSkipBattle: devOn() && rsDev.party?.length > 0 && !whiteoutMode
            && (hasBattle || DEV_SKIP_PHASES.has(getStageProgressSummary(db, rsDev).phase)),
          canGoBack: devOn() && devHistory.length > 0,
          backLabel: devHistory.length > 0 ? (devHistory[devHistory.length - 1].label || '') : '',
          onBack: handleDevBack,
          onToggleDev: handleDevToggle,
          onJump: handleDevJump,
          onReview: () => features.find((f) => f.kind === 'storyReview').open(),
          onToggleWild: handleDevToggleWild,
          onSetHour: handleDevHour,
          onSkipBattle: () => {
            closeModal();
            handleDevSkipBattle();
          },
          onOpenTMs: () => openMenu('bag', { tab: 'tms' }),
          onCreateMon: handleDevCreateMon,
          onClose: closeModal,
        }),
      );
      return;
    }

    if (menuId === 'study') {
      closeModal();
      const homeNav = document.querySelector('[data-nav="home"]');
      if (homeNav) homeNav.click();
      return;
    }

    if (menuId === 'points') {
      if (save.currentRegion) exchange.open();
      return;
    }

    const rs = getRegionState();

    if (menuId === 'regions') {
      openRegionHubModal(Boolean(save.currentRegion));
      return;
    }

    if (menuId === 'map') {
      closeModal();
      turnMap(true);
      return;
    }

    if (menuId === 'bag') {
      openModal(
        renderBag(db, rs, {
          recentOpen: menuOpts.recentOpen === true,
          getPoints: () => (devOn() ? Infinity : api?.points?.balance?.() ?? 0),
          onChange: () => afterRosterChange(rs, rs.party[0]?.uid),
          onSort: () => persist(),
          onUseItem: async (slug, monIdx, _mon, { moveIdx = null, stat = null, qty = 1 } = {}) => {
            if (rs.leagueRun && ['explorer-kit', POKE_RADAR].includes(slug)) {
              toast('포켓몬리그 도전 중에는 쓸 수 없어요.');
              return;
            }
            if (slug === 'explorer-kit') {
              closeModal();
              features.find((f) => f.facilities?.includes('underground'))?.open('underground');
              return;
            }
            if (slug === 'town-map') {
              openMenu('map');
              return;
            }
            if (slug === 'vs-seeker') {
              closeModal();
              trainers.openSeeker();
              return;
            }
            if (slug === 'poffin-case') {
              closeModal();
              features.find((f) => f.kind === 'poffin')?.open('poffin_case');
              return;
            }
            if (slug === 'apricorn-box') {
              closeModal();
              features.find((f) => f.kind === 'apricorn')?.open('apricorn_box');
              return;
            }
            if (formChange()?.takes(slug)) {
              formChange().open(slug, { back: 'bag' });
              return;
            }
            if (slug === POKE_RADAR) {
              closeModal();
              features.find((f) => f.kind === 'radar')?.open();
              return;
            }
            // The bag comes back with the same choice open while the item can be used again (`recentOpen`).
            const bagAgain = () => openMenu('bag', { recentOpen: monIdx != null });
            const before = clone(rs.party[monIdx ?? 0] ?? null);
            const res = await payItem(slug, (r) => (qty > 1 ? useFieldItems(db, r, slug, monIdx, qty) : useFieldItem(db, r, slug, monIdx ?? 0, moveIdx ?? stat)));
            if (!res || disposed) return;
            // An evolution item: the item and the change are saved together first, so the scene can be left at any moment.
            // It takes the bag's place at once: a second tap finds nothing to press.
            if (res.ok && res.evolution) {
              rs.recentItem = slug;
              later({ kind: 'evolved', mon: before, toKey: res.evolution.newKey },
                ...res.pendingMoves.map((moveSlug) => ({ kind: 'move', mon: before, moveSlug })));
              const saved = persist();
              updateHeader();
              processPostBattleQueue(bagAgain);
              await saved;
              return;
            }
            toast(res.msg);
            if (res.ok) {
              rs.recentItem = slug;
              if (res.pendingMoves?.length && rs.party[monIdx ?? 0]) {
                for (const mv of res.pendingMoves) later({ kind: 'move', mon: clone(rs.party[monIdx ?? 0]), moveSlug: mv });
              }
              if (Array.isArray(res.evolutions)) later({ kind: 'evo', mon: rs.party[monIdx ?? 0], context: evolutionContext(rs) });
              await persist(); // with the questions the item brought
              updateHeader();
              reopenIfOpen('bag', bagAgain);
              if (pendingPostBattleQueue.length > 0 && modalOpen && activeModal?.dataset?.pkModal === 'bag') {
                closeModal();
                processPostBattleQueue(bagAgain);
              }
            }
          },
          devMode: devOn(),
          initialTab: menuOpts.tab,
          tmState: devOn() ? tmState.dev : tmState.normal,
          onTeachMove: handleTeachMove,
          onClose: closeModal,
        }),
      );
      return;
    }

    if (menuId === 'party') {
      openModal(
        renderParty(db, rs, {
          onReorder: (from, to) => {
            const oldLead = rs.party[0]?.uid;
            const res = reorderParty(rs, from, to);
            if (res.ok) afterRosterChange(rs, oldLead);
            return res;
          },
          onReorderMoves: (idx, from, to) => {
            const res = reorderMoves(rs, { area: 'party', idx }, from, to);
            if (res.ok) afterRosterChange(rs, rs.party[0]?.uid);
            return res;
          },
          onChange: () => afterRosterChange(rs, rs.party[0]?.uid),
          onQuickHeal: (idxs) => {
            const res = quickHeal(db, rs, idxs);
            if (res.ok) persist();
            return res;
          },
          onForm: formChange() ? (slug, mon) => formChange().open(slug, { uid: mon.uid, back: 'party' }) : undefined,
          payRename,
          payItem,
          devMode: devOn(),
          onClose: closeModal,
        }),
      );
      return;
    }

    if (menuId === 'pc') {
      const rid = regionIdOf(save);
      let lead = rs.party[0]?.uid;
      const changed = () => {
        const oldLead = lead;
        lead = rs.party[0]?.uid;
        return afterRosterChange(rs, oldLead);
      };
      const bankAction = async (run) => {
        if (devOn()) {
          return { ok: false, reason: '원래 모험을 지키려고 개발자 모드에서는 전국 PC를 쓸 수 없어요.' };
        }
        const res = run();
        if (res.ok) await changed();
        return res;
      };
      openModal(
        renderPCBox(db, rs, save, {
          devMode: devOn(),
          onChange: changed,
          payRename,
          payItem,
          onDepositBank: (arg) => bankAction(() => (arg?.source === 'box'
            ? depositToCrossRegionBank(save, rid, 'box', arg.boxIdx, arg.slotIdx)
            : depositToCrossRegionBank(save, rid, 'party', arg))),
          onWithdrawBank: (bankIdx) => bankAction(() => withdrawFromCrossRegionBank(save, rid, bankIdx)),
          onDepositMany: (locs) => bankAction(() => depositManyToBank(save, rid, locs)),
          onWithdrawMany: (idxs, boxIdx) => bankAction(() => withdrawManyFromBank(save, rid, idxs, boxIdx)),
          onClose: closeModal,
        }),
      );
      return;
    }

    if (menuId === 'pokedex') {
      openModal(renderPokedex(db, rs, { devMode: devOn(), onClose: closeModal }));
      return;
    }

    if (menuId === 'journey') {
      if (!busy) openModal(renderJourneyLog(db, rs, journeyGuide(db, rs, getStageProgressSummary(db, rs)),
        { onClose: closeModal }));
      return;
    }
    if (menuId === 'cards') {
      openModal(renderTrainerCard(db, rs, { onClose: closeModal }));
      return;
    }

    if (menuId === 'center') {
      openCenter(menuOpts.tab === 'shop' ? 'shop' : 'heal');
      return;
    }

    if (menuId === 'shop') {
      openShop();
    }
  }

  /** Speed mode: points just earned become the next turns, as soon as nothing else is going on. What was saved up stays. */
  function queueSpeedRun(points) {
    pendingSpeedBudget += points;
    if (speedRunning) stageUI.cancelAnimations(); // the turn on screen makes way for the next one
    // Deferred by a tick: on an account switch the wallet changes just before this game is unmounted.
    scheduleSpeedRun(0);
  }

  function scheduleSpeedRun(delay) {
    if (speedTimer || disposed || paused || stale || pendingSpeedBudget <= 0) return;
    speedTimer = setTimeout(() => {
      speedTimer = null;
      drainSpeedQueue();
    }, delay);
  }

  function stopSpeedTimer() {
    clearTimeout(speedTimer);
    speedTimer = null;
  }

  /** The reason is told once, not after every card. The points wait with the player. */
  function speedWaits(why) {
    if (speedIdleReason !== why) toast(`스피드 모드가 기다리고 있어요 · ${why}`);
    speedIdleReason = why;
  }

  async function drainSpeedQueue() {
    if (disposed || paused || stale || pendingSpeedBudget <= 0) return;
    if (save.speedMode !== true || !save.currentRegion) {
      pendingSpeedBudget = 0;
      return;
    }
    if (busy || paying || advancing || speedRunning || modalOpen) {
      scheduleSpeedRun(SPEED_RETRY_MS);
      return;
    }
    const rs = getRegionState();
    const live = rs.activeBattle && !rs.activeBattle.outcome ? rs.activeBattle : null;
    // A facility with turns of its own is finished by hand; the points earned meanwhile stay in the wallet.
    const held = (featureOf(live)?.step || featureOf(live)?.ownsLoss ? '지금 배틀은 직접 마쳐 주세요' : '')
      || features.map((f) => f.blocksSpeed?.(rs)).find(Boolean) || (!live && viewOwner() ? '하던 일을 마치면 이어서 나아가요' : '');
    if (held) {
      pendingSpeedBudget = 0;
      speedWaits(held);
      return;
    }
    speedRunning = true; // nothing else starts while the server is looked at (once a minute at most)
    const remote = await sync.news();
    if (remote || disposed || paused || stale || save.speedMode !== true || busy || paying || advancing || modalOpen || rs !== getRegionState()) {
      speedRunning = false;
      if (remote && !disposed && !paused && canAdopt()) await follow(remote); // no point is spent on an adventure that went on elsewhere
      scheduleSpeedRun(SPEED_RETRY_MS);
      return;
    }
    const budget = pendingSpeedBudget;
    pendingSpeedBudget = 0;
    let result = null;
    try {
      pushDevHistory('스피드');
      resetTransientView({ keepAsks: true });
      busy = true;
      landHere(db, rs);
      // The turns of the battle on screen are watched; whatever comes after it is only there when the run ends.
      let watched = budget <= SPEED_WATCH_MAX ? live : null;
      result = await runSpeedMode(db, rs, api, {
        budget,
        devMode: devOn(),
        world: world(),
        maxTurns: Math.max(SPEED_MAX_TURNS, budget),
        goesOn: () => !disposed && !stale && save.speedMode === true && rs === getRegionState(),
        onTurn: async (battle, res) => {
          settling = Boolean(res.outcome); // also for a battle nobody watches: the run settles it after this
          if (battle !== watched || disposed || paused || document.hidden) return; // nobody looks: the run goes to its end and is saved there
          if (!settling) saveBehind(); // the point is spent: what it bought is kept, whatever happens to this screen
          try {
            updateHeader();
            renderControlsForCurrent('battle');
            const seen = await stageUI.playBattleEvents(db, toViewBattle(battle), res.events || [], { onText: (t) => { lastBattleText = t; } });
            if (!seen) watched = null;
          } catch (err) {
            sceneLost(err, res);
            watched = null;
          }
        },
        onSpecialEnd: (battle, res) => {
          featureOf(battle)?.afterBattle?.(res.outcome, battle, res);
          showUnlockedToasts(settleRuleStages(db, rs, world()));
        },
      });
      countBattles(result.wins + result.losses);
    } catch (err) {
      console.error('pokemon speed mode error', err);
      toast('스피드 모드에서 문제가 생겨 멈췄어요.');
    }
    try {
      for (const evo of result?.evolved || []) later({ kind: 'evolved', mon: evo.before, toKey: evo.toKey, autoMs: SPEED_EVO_MS });
      for (const { uid, context } of result?.evolutionChoices || []) {
        const mon = getRegionState().party.find(m => m.uid === uid);
        if (mon) later({ kind: 'evo', mon, context });
      }
      if (result) tellSpeedRun(result);
    } catch (err) {
      console.error('pokemon speed news error', err); // the news is lost, the turns are not
    }
    try {
      await persistSettled();
    } finally {
      speedRunning = false;
      busy = false;
    }
    if (disposed) return;
    battleSubView = getRegionState().activeBattle?.forcedSwitch ? 'party' : 'root';
    lastBattleText = '';
    if (!paused) renderCurrentView({ instant: true });
    const goOn = () => {
      if (result?.hallOfFame) showHallOfFame(getRegionState());
      else scheduleSpeedRun(0);
    };
    if (pendingPostBattleQueue.length) {
      processPostBattleQueue(() => {
        renderCurrentView({ instant: true });
        goOn();
      });
    } else goOn();
  }

  /** What happened between two cards, in one alert: nothing of it waits for a tap. */
  function tellSpeedRun(res) {
    if (res.pointsSpent || res.turns) speedIdleReason = '';
    const nameOf = (uid) => getRegionState().party.find((m) => m.uid === uid)?.nickname || '포켓몬';
    for (const got of res.unlocks) showUnlockedToasts({ ...got, fly: null });
    const news = [
      res.losses ? `모두 쓰러져 포켓몬센터에서 쉬고 왔어요.${res.paidKo ? ` ${res.paidKo}` : ''}` : res.heals ? '포켓몬센터에 들러 모두 건강해졌어요!' : '',
      ...speedNews.splice(0),
      ...res.learned.map(({ uid, slug }) => `${withJosa(nameOf(uid), '은', '는')} 새로 ${withJosa(db.moves[slug]?.nameKo || slug, '을', '를')} 배웠다!`),
      ...res.hatched.map(({ nameKo }) => `알이 부화해서 ${withJosa(nameKo, '이', '가')} 태어났다!`),
      res.trainKo ? `${res.trainKo}에서 단련한 뒤 다시 도전해요.` : '',
    ].filter(Boolean).slice(0, SPEED_NEWS_MAX);
    const why = res.holdKo || (SPEED_HOLD[res.reason] || '').replace('{professor}', professorKo(db));
    if (why && speedIdleReason !== why) news.push(`스피드 모드가 기다리고 있어요 · ${why}`);
    if (why) speedIdleReason = why;
    if (news.length) toast(news.join(' '));
  }

  async function setSpeedMode(on) {
    save.speedMode = on;
    speedIdleReason = '';
    if (!on) {
      pendingSpeedBudget = 0;
      stopSpeedTimer();
    }
    updateHeader();
    await persist();
  }

  /** Header switch. `want` is the switch position the player asked for (undefined = flip). Points already saved up are never touched. */
  async function handleToggleSpeed(want) {
    if (disposed) return;
    const next = typeof want === 'boolean' ? want : save.speedMode !== true;
    if (next === (save.speedMode === true)) {
      updateHeader();
      return;
    }
    await setSpeedMode(next);
    toast(next ? SPEED_ON_MSG : '스피드 모드를 껐어요.');
  }

  const stageUI = createStageUI(host, {
    showDev: isAdmin,
    onToggleSpeed: (next) => { handleToggleSpeed(next); },
    onToggleDev: (next) => { handleDevToggle(next, { reopenPanel: false }); },
    onOpenMenu: (id) => openMenu(id),
    onStartMenu: openStart,
    onUnsaved: openSaveInfo,
    onToggleGuide: () => {
      const rs = getRegionState();
      if (rs.guideOn) delete rs.guideOn;
      else rs.guideOn = true;
      delete rs.guideHidden; // the fold of older saves
      updateHeader();
      saveBehind();
      // Only a way out is drawn differently with the guide on: the picture and the line being said stay as they are.
      if (!busy && !modalOpen && stageUI.controlsSlot.querySelector('.pk-gate-btn')) repaintControls?.();
    },
    onDialogueAdvance: () => { handleDialogueAdvance(); },
    onToggleMap: turnMap,
    onMapFly: () => mapView?.fly(),
  });

  const featureCtx = {
    api,
    world,
    rs: getRegionState,
    townHere,
    devOn,
    isBusy: () => busy || disposed,
    /** Something else has the screen (a safari, a contest, waking up after a loss): no battle can begin beside it. */
    screenTaken: () => whiteoutMode || Boolean(viewOwner()),
    /** What `showSpeaker` needs of a story line, as the save `state` hears it. */
    speakerProps: speakerPropsFromLine,
    devJump: handleDevJump,
    persist,
    /** The dark screen of a loss, after `whiteoutToCenter`: `(wo, firstKo)`. */
    rushedTo,
    toast,
    announce,
    gotItemLine,
    openModal,
    closeModal,
    /** Re-opens a modal only while it is still the one on screen (`reopenIfOpen`). */
    reopenIfOpen,
    openMenu,
    openFacility: (id) => handleOpenFacility(id),
    /** Out of the Gym's door, into its town. */
    leaveGym,
    updateHeader,
    /** Price of a deed (`pointCosts` key), 0 in developer mode; `payFor({ cost, reasonKo, whatKo, run })` and `payItem(slug, run)` take it. Both give null for a tap that came too soon. */
    priceOf,
    payFor,
    payItem,
    renderCurrentView,
    renderControls: renderControlsForCurrent,
    stageUI,
    makeMon,
    /** A field move without its cut-in, before what it leads to (`showFieldMove`). Speed mode goes straight there. */
    crossWith: async (hm, bg) => {
      below = hm === 'dive' ? getRegionState().stageId : '';
      if (save.speedMode !== true) await showFieldMove(hm, { bg, brief: true });
    },
    /** Back over the water without a word (`crossWith('dive')` went below it). */
    comeUp: () => { below = ''; },
    /** `opts` as createBattle (add `special: { kind }`), or `prebuilt` = a battle already created. */
    /** `{ trainer, place, trainerIdx? }` steps up: a word, then the battle. `again` = a rematch. */
    faceTrainer,
    /** `word`: what the trainer says first, standing where the battle will be (nobody said it in the window). */
    startBattle: async (opts, { vs = null, prebuilt = null, introText = '', word = '' } = {}) => {
      if (word && (busy || disposed || !(await stepUp(opts.enemyTrainer, word, prebuilt || opts)))) return undefined;
      return startBattle(opts, vs, prebuilt, introText);
    },
  };
  /** The modules of the region being played: everything they keep on screen or in memory starts anew with it. */
  function createFeatures() {
    const ctx = { ...featureCtx, db };
    trainers = createTrainersFeature(ctx);
    exchange = createExchangeFeature(ctx);
    features.splice(0, features.length, trainers, exchange, createGiftsFeature(ctx), createStoryReviewFeature(ctx), ...FEATURES.filter(([id]) => hasFeature(db, id)).map(([, create]) => create(ctx)));
  }
  createFeatures();

  let prevBal = api?.points?.balance?.() ?? 0;
  const offPoints = api?.points?.onChange
    ? api.points.onChange((bal) => {
      if (disposed) return;
      // Always track the balance, so points spent by the game itself never look like new points.
      const gained = bal - prevBal;
      prevBal = bal;
      if (gained > 0 && viewReady && save.currentRegion) tickFeatures(gained);
      if (gained > 0 && save.speedMode === true) queueSpeedRun(gained);
      if (speedRunning) return; // only the final state is shown
      updateHeader();
      const rs = getRegionState();
      if (rs.activeBattle && !rs.activeBattle.outcome && lowPointsMsg && bal >= 1) {
        lowPointsMsg = '';
        renderControlsForCurrent('battle');
      }
    })
    : () => {};

  // Keys that scroll a page by default. While the game is on screen they never move the page.
  const SCROLL_KEYS = new Set([' ', 'Spacebar', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'PageUp', 'PageDown', 'Home', 'End']);
  /** True when a box between `node` and `limit` can still scroll the way `key` goes (a modal list). */
  const canScrollInside = (node, limit, key, shift) => {
    const side = key === 'ArrowLeft' || key === 'ArrowRight';
    const back = key === 'ArrowUp' || key === 'ArrowLeft' || key === 'PageUp' || key === 'Home' || (shift && (key === ' ' || key === 'Spacebar'));
    for (let p = node; p && p.nodeType === 1 && limit.contains(p); p = p.parentElement) {
      const cs = globalThis.getComputedStyle?.(p);
      if (!cs || !/(auto|scroll)/.test(side ? cs.overflowX : cs.overflowY)) continue;
      const pos = side ? p.scrollLeft : p.scrollTop;
      const max = side ? p.scrollWidth - p.clientWidth : p.scrollHeight - p.clientHeight;
      if (back ? pos > 0 : pos < max - 1) return true;
    }
    return false;
  };
  // A button focused by a click is not a keyboard target: the next key belongs to the dialogue again
  // (no focus ring left on it, and Space never presses it a second time).
  let pointerFocus = false;
  const onPointerDown = () => { pointerFocus = true; };
  host.addEventListener('pointerdown', onPointerDown, true);

  /** One step out of the open window. False: it needs an answer. */
  function escapeModal() {
    // A modal with inner layers (PC confirmations, a drag in progress) steps back through them first.
    if (activeModal?.pkEscape?.()) return true;
    // Go through the modal's own close button so its close handler runs (e.g. evolution, move learn).
    // Without one the modal needs an answer (the first region choice) and stays open.
    const close = activeModal?.querySelector?.('.pk-close-btn[data-pk-close]');
    close?.click();
    return Boolean(close);
  }

  /** The back of a phone (its button, a swipe from the edge of the screen) goes one step back in the game. False: there is none. */
  function stepBack() {
    if (modalOpen) return escapeModal();
    if (stageUI.closeStart()) return true;
    const battle = save.currentRegion ? getRegionState().activeBattle : null;
    if (!battle || battle.outcome || battle.forcedSwitch || busy || battleSubView === 'root') return false;
    battleSubView = battleSubView === 'item' || battleSubView === 'target' ? 'bag' : 'root';
    promptBattleTurn(battle);
    renderControlsForCurrent('battle');
    return true;
  }
  /**
   * The site answers its visitor's back by pressing the button of the page that leads back (`BACK_BUTTONS` in app.mjs), and without one it
   * goes to its first page: a swipe in the bag or in a battle threw the player out of the game. This is that button, for nobody to see. Pressed,
   * it goes one step back in the game. With none left it says so and is out of order for a moment: another back in that time leaves.
   */
  const backBtn = document.createElement('button');
  backBtn.type = 'button';
  backBtn.style.display = 'none';
  /** Beside the study screen the back is the study's. */
  const placeBack = () => {
    if (isEmbedded()) delete backBtn.dataset.action;
    else backBtn.dataset.action = 'home';
  };
  placeBack();
  let leaveTimer = null;
  const backInOrder = () => {
    clearTimeout(leaveTimer);
    backBtn.disabled = false;
  };
  backBtn.addEventListener('click', (ev) => {
    ev.stopPropagation();
    if (disposed || stepBack()) return;
    toast('한 번 더 뒤로 가면 게임에서 나가요.');
    backBtn.disabled = true;
    leaveTimer = setTimeout(backInOrder, LEAVE_AGAIN_MS);
  });
  host.addEventListener('pointerdown', backInOrder, true); // playing on
  host.appendChild(backBtn);

  const onKeyDown = (ev) => {
    if (disposed) return;
    const key = ev.key || '';
    if (key === 'Tab') pointerFocus = false;
    const tag = ev.target?.tagName?.toLowerCase() || '';
    const isToggle = tag === 'input' && /^(checkbox|radio)$/.test(ev.target.type);
    // Focus on the study screen (or in one of the site's dialogs): the key is theirs. What holds the game
    // (the page, `#main`) is not the study screen: a click on an empty part of a window puts the focus there.
    const away = !ev.target?.contains?.(host) && !host.contains(ev.target);
    if (key === 'Escape' && away && (isEmbedded() || ev.target?.closest?.('dialog[open]'))) return;
    // Escape in a box of a window is the window's, but not while a Korean letter is being composed,
    // nor with text in a search box (the browser empties that first).
    const leaveInput = key === 'Escape' && modalOpen && tag === 'input' && !isToggle && !ev.isComposing && ev.keyCode !== 229
      && !(ev.target.type === 'search' && ev.target.value);
    if (leaveInput) ev.target.blur();
    if ((tag === 'input' && !isToggle && !leaveInput) || tag === 'textarea' || tag === 'select' || ev.target?.isContentEditable) return;
    if (key === 'Escape' && modalOpen) {
      ev.preventDefault();
      escapeModal();
      return;
    }
    if (isToggle) return;
    // Any key moves a line on, like a tap: Enter, Space, arrows, letters, digits… Modifier keys alone,
    // browser shortcuts (Ctrl/Cmd/Alt + key), Tab, Escape and function keys are left alone.
    const isEnterSpace = key === 'Enter' || key === ' ' || key === 'Spacebar';
    const advanceKey = isEnterSpace || /^Arrow(Up|Down|Left|Right)$/.test(key) || Array.from(key).length === 1;
    const scrollKey = SCROLL_KEYS.has(key);
    if (key === 'Escape' && !away && mapOn && mapView?.node.isConnected) {
      ev.preventDefault();
      turnMap(false);
      return;
    }
    if ((!advanceKey && !scrollKey) || ev.isComposing || ev.altKey || ev.ctrlKey || ev.metaKey) return;
    if (paused) return;
    // Only while the game itself is on screen.
    if (!host.isConnected || !host.getClientRects().length || document.visibilityState === 'hidden') return;
    // Embedded next to the study screen: never take keys away from the card shortcuts
    // unless the focus is inside the game.
    if (isEmbedded() && !host.contains(document.activeElement)) return;
    const onControl = tag === 'button' || tag === 'a' || tag === 'summary';
    if (modalOpen) {
      // A menu list scrolls by itself; anything else would move the page behind the menu.
      if (!scrollKey || (isEnterSpace && onControl)) return;
      if (!activeModal?.contains(ev.target) || !canScrollInside(ev.target, activeModal, key, ev.shiftKey)) ev.preventDefault();
      return;
    }
    let focusedControl = onControl;
    if (focusedControl && pointerFocus && host.contains(ev.target)) {
      stageUI.focusDialogue();
      focusedControl = false;
    }
    // A button reached with Tab handles its own Enter/Space (avoids advancing twice).
    if (isEnterSpace && focusedControl) return;
    // From here the key is the game's, whether or not a line moves on (typing, busy, held key, cut…).
    if (scrollKey) ev.preventDefault();
    if (!advanceKey) return;
    if (!ev.repeat && handleDialogueAdvance(ev)) ev.preventDefault();
    else if (!busy && viewOwner()?.onKey?.(ev)) ev.preventDefault();
    else if (ev.repeat) return;
    else if (ev.code === 'KeyX') openStart();
  };
  document.addEventListener('keydown', onKeyDown);

  // Wheel / touch over an open menu never moves the page behind it; a list inside scrolls by itself.
  const onMenuScroll = (ev) => {
    if (!modalOpen || !ev.cancelable || ev.ctrlKey || !activeModal?.contains(ev.target)) return;
    if (/^(input|textarea|select)$/i.test(ev.target?.tagName || '')) return;
    for (let p = ev.target; p && p.nodeType === 1 && activeModal.contains(p); p = p.parentElement) {
      const cs = globalThis.getComputedStyle?.(p);
      if (!cs) break;
      if ((/(auto|scroll)/.test(cs.overflowY) && p.scrollHeight > p.clientHeight + 1)
        || (/(auto|scroll)/.test(cs.overflowX) && p.scrollWidth > p.clientWidth + 1)) return;
    }
    ev.preventDefault();
  };
  host.addEventListener('wheel', onMenuScroll, { passive: false });
  host.addEventListener('touchmove', onMenuScroll, { passive: false });

  if (isLocalHost()) {
    globalThis.__pkDebug = {
      getState: () => clone(save),
      getDb: () => db,
      setState: async (next) => {
        const to = clone(next);
        await enterRegion(regionIdOf(to));
        save = to;
        devHistory.length = 0;
        whiteoutMode = false;
        lowPointsMsg = '';
        asking = null; // a save put in by a test starts without open questions
        waitingAsks.length = 0;
        await persist();
        closeModal();
        renderCurrentView({ instant: true });
      },
      /** `{ rev, dirty }` of the server's save. */
      saved: () => sync.note(),
      /** Everything is on the server when it settles (without an account: on this page). */
      saveNow: async () => {
        await persist();
        await sync.flush({ leaving: true });
      },
      /** The same with what the game kept by itself. */
      sendNow: () => sync.flush({ leaving: true }),
      openMenu: (id) => openMenu(id),
    };
  }

  viewReady = true;
  sync.begin(server || {});
  if (server && !server.unsent) Promise.resolve(server.moved?.()).catch((err) => console.warn('pokemon save', err)); // the server has it all
  if (server && !server.unsent) server.moved = null;
  const keepUnsaved = () => { if (!api?.cloud) keepTrial(getStoreKey(api), heldSave(api)); };
  globalThis.addEventListener('pagehide', keepUnsaved);
  const onVisibility = () => {
    if (!document.hidden) {
      if (!paused) catchUp();
      return;
    }
    // Nobody watches the scene that ends a battle any more: it is cut short, so that the outcome is settled and sent (`persistSettled`)
    // while the page still can.
    if (settling) stageUI.cancelAnimations();
    sync.flush({ leaving: true });
  };
  const onFocus = () => { if (!paused && !document.hidden) catchUp(); };
  /** The browser asks before a page is closed whose adventure could not be sent. */
  const onLeavePage = (ev) => { if (sync.status() === 'offline') ev.preventDefault(); };
  document.addEventListener('visibilitychange', onVisibility);
  globalThis.addEventListener('focus', onFocus);
  globalThis.addEventListener('beforeunload', onLeavePage);
  showSaveStatus();

  restoreAsks(); // before the first save of this visit

  // Eggs promised in the story before gifts existed (old saves).
  if (save.currentRegion && !devOn()) {
    const missed = claimStageGifts(db, world(), getRegionState());
    if (missed.length) persist();
    for (const gift of missed) announce(gift.msg);
  }

  renderCurrentView({ instant: true });
  if (!save.currentRegion) openRegionHubModal(false);
  else if (!api?.cloud) toast(TRIAL_MSG);

  return {
    pause() {
      paused = true;
      stopSpeedTimer();
      document.removeEventListener('keydown', onKeyDown);
      stageUI.cancelPendingOverlays();
      stageUI.cancelAnimations();
      sync.flush({ leaving: true });
    },
    resume() {
      if (disposed) return;
      const back = paused;
      paused = false;
      placeBack();
      backInOrder();
      if (back) catchUp();
      document.addEventListener('keydown', onKeyDown);
      const bal = api?.points?.balance?.() ?? 0;
      if (lowPointsMsg && bal >= 1) lowPointsMsg = '';
      updateHeader();
      if (!modalOpen && !speedRunning) renderCurrentView({ instant: true });
      scheduleSpeedRun(0);
    },
    unmount() {
      disposed = true;
      clearTimeout(offlineTimer);
      setClockHour(null);
      const sent = api?.cloud ? closeSave(api, sync) : keepUnsaved();
      globalThis.removeEventListener('pagehide', keepUnsaved);
      document.removeEventListener('visibilitychange', onVisibility);
      globalThis.removeEventListener('focus', onFocus);
      globalThis.removeEventListener('beforeunload', onLeavePage);
      stopSpeedTimer();
      if (typeof offPoints === 'function') offPoints();
      document.removeEventListener('keydown', onKeyDown);
      host.removeEventListener('pointerdown', backInOrder, true);
      clearTimeout(leaveTimer);
      host.removeEventListener('pointerdown', onPointerDown, true);
      host.removeEventListener('wheel', onMenuScroll);
      host.removeEventListener('touchmove', onMenuScroll);
      staleModal = null;
      closeModal();
      stageUI.cancelPendingOverlays();
      stageUI.destroy();
      host.replaceChildren();
      if (isLocalHost() && globalThis.__pkDebug) {
        delete globalThis.__pkDebug;
      }
      return sent; // settles when the last of it is on the server, or could not be sent
    },
  };
}
