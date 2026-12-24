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

export const isNight = (hour = hourNow()) => hour >= 18 || hour < 6;
/** Index in `DAY_PARTS`: 0 morning, 1 day, 2 night. */
export const dayPartIndex = (hour = hourNow()) => (isNight(hour) ? 2 : hour < 10 ? 0 : 1);
export const dayPart = (hour = hourNow()) => DAY_PARTS[dayPartIndex(hour)];
