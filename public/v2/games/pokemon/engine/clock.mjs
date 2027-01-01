/**
 * The time of day, by the player's own clock: morning 06–10, day 10–18, night 18–06.
 * Everything that changes with the hour (wild Pokémon, evolution, backdrops, Dusk Balls) asks here. Pure ES module, no DOM.
 */
export const DAY_PARTS = Object.freeze([
  { id: 'morning', nameKo: '아침', from: 6, to: 10 },
  { id: 'day', nameKo: '낮', from: 10, to: 18 },
  { id: 'night', nameKo: '밤', from: 18, to: 6 },
]);
export const DAYTIME_KO = '06~18시';
export const NIGHT_KO = '18~06시';

let forced = null;
/** Developer mode and tests: stay at this hour; null = the real clock again. */
export function setClockHour(hour) {
  forced = Number.isInteger(hour) ? hour : null;
}
export const clockHour = () => forced;
export const hourNow = () => forced ?? new Date().getHours();

/** The seasons, a month each: January is spring, April winter, May spring again. */
export const SEASONS = Object.freeze(['spring', 'summer', 'autumn', 'winter']);
export const SEASON_KO = Object.freeze({ spring: '봄', summer: '여름', autumn: '가을', winter: '겨울' });

let forcedSeason = null;
/** Developer mode and tests: stay in this season; null (or '') = the calendar again. The calendar turns on the first of every month, so a test that sees a season sets one. */
export function setSeason(season) {
  if (season != null && season !== '' && !SEASONS.includes(season)) throw new RangeError(`setSeason: 모르는 계절 ${String(season)} (${SEASONS.join(', ')})`);
  forcedSeason = season || null;
}
/** `preferred` = the season picked by hand, where a region lets the player pick one (`seasonNow`, region.mjs). Without one it is the calendar's. */
export const getSeason = (now = new Date(), preferred = null) => forcedSeason ?? (SEASONS.includes(preferred) ? preferred : SEASONS[now.getMonth() % 4]);
export const seasonKo = (season = getSeason()) => SEASON_KO[season];

/** Whole days, turning at local midnight. */
export const dayNumber = (now = Date.now()) => Math.floor((now - new Date(now).getTimezoneOffset() * 60000) / 86400000);

export const isNight = (hour = hourNow()) => hour >= 18 || hour < 6;
/** Index in `DAY_PARTS`: 0 morning, 1 day, 2 night. */
export const dayPartIndex = (hour = hourNow()) => (isNight(hour) ? 2 : hour < 10 ? 0 : 1);
export const dayPart = (hour = hourNow()) => DAY_PARTS[dayPartIndex(hour)];

/** 17:00–18:00: the sky turns red as in Platinum. Only the pictures change; the wild Pokémon are still the day's. */
const DUSK_HOUR = 17;
const TIMED_BG = /^(bg\/(?:plain|city|forest|mountain|snow|water|desert))_(day|evening|night)\.png$/;
const TIMED_GROUND = /^(grounds\/(?:grass|ice|mud|path|path_puddles|rocky|sand|snow|water)_(?:enemy|player))_(?:day|evening|night)\.png$/;

/** `day` / `evening` / `night`: the light of the hour. */
export const skyOf = (hour = hourNow()) => (isNight(hour) ? 'night' : hour === DUSK_HOUR ? 'evening' : 'day');

/** The picture of `hour` for an outdoor `…_day.png`. A scene written as evening / night, a cave or a room stays as it is. */
export function timedArt(rel, hour = hourNow()) {
  const [, name, sky] = TIMED_BG.exec(rel || '') || [];
  if (sky === 'day') return `${name}_${skyOf(hour)}.png`;
  return TIMED_GROUND.test(rel || '') ? rel.replace(/_day\.png$/, `_${skyOf(hour)}.png`) : rel;
}

/** Backdrop and pads together: the pads take the light of the backdrop (no night pad in a lit cave, no day pad in a night scene). */
export function timedScene({ bg, enemyGround, playerGround }, hour = hourNow()) {
  const shown = timedArt(bg, hour);
  const sky = TIMED_BG.exec(shown || '')?.[2] || 'day';
  const pad = (rel) => (rel || '').replace(TIMED_GROUND, `$1_${sky}.png`);
  return { bg: shown, enemyGround: pad(enemyGround), playerGround: pad(playerGround) };
}

/** Dusk Ball ×3: caves, the Distortion World, a night scene, and anywhere outdoors in a battle that began at night. */
export const isDarkBattle = (battle) => /cave|distortion|_night/.test(battle?.bg || '')
  || (battle?.night === true && TIMED_BG.test(battle.bg || ''));
