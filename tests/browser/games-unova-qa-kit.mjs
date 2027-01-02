/**
 * What the specs of Unova before it opens share (`unova-qa`, `unova-play-black2`, `unova-play-white2`): the five regions, how the game is opened
 * with all of them, and the whole story of one side played by the buttons on the screen (`runUnovaPlaythrough`), a spec of its own for each side.
 */
import { expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { regionRule } from '../../public/v2/games/pokemon/engine/region.mjs';
import * as story from '../../public/v2/games/pokemon/engine/story.mjs';
import { brokenImages, flyOnMap, gameData, openGame, patchState, readState } from './games-kit.mjs';

const shared = Object.fromEntries(['pokedex', 'moves', 'abilities', 'items'].map((name) => [name, gameData(name)]));
export const REGIONS = gameData('regions');
export const IDS = ['sinnoh', 'johto', 'kanto', 'hoenn', 'unova'];
/** Which one it is, from 1: `rich` makes every number of a region from it. */
export const nth = (id) => IDS.indexOf(id) + 1;
const load = (id) => ({
  ...shared, region: REGIONS.find((r) => r.id === id), rules: { ...gameData('rules'), ...gameData(`${id}_rules`) }, story: gameData(`${id}_story`), world: gameData(`${id}_world`),
  rematches: gameData(`${id}_rematches`), mapInfo: gameData(`${id}_map_info`),
  ...Object.fromEntries((REGIONS.find((r) => r.id === id).files || []).filter((name) => name !== 'pwt').map((name) => [name, gameData(`${id}_${name}`)])),
});
export const DB = Object.fromEntries(IDS.map((id) => [id, load(id)]));
export const db = DB.unova;
export const plain = (x) => JSON.parse(JSON.stringify(x));
export const chainOf = (d) => { const out = []; for (let s = d.story.stages[0]; s; s = story.getStage(d, s.nextStageId)) out.push(s.id); return out; };
export const chain = chainOf(db);
export const SIDES = {
  black2: { city: 'un_tw_black_city', tower: 'un_black_tower', other: 'un_tw_white_forest', names: { gender: 'female', player: '나래', rival: '민준' } },
  white2: { city: 'un_tw_white_forest', tower: 'un_white_treehollow', other: 'un_tw_black_city', names: { gender: 'male', player: '산들', rival: '보라' } },
};
export const HUB = { dialogueIdx: 999, afterDialogueIdx: 999, trainerIdx: 999, bossDone: true, rivalDone: true, wildBossDone: true };

/* ------------------------------------------------------------------ on the screen: how it is opened */

/** Every region with a story of its own, also one that is not open to players yet. */
export async function openAll(page, key, points = 500) {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !m.location().url.endsWith('favicon.ico')) errors.push(`${m.text()} ${m.location().url}`); });
  await page.route(/\/data\/regions\.json$/, (route) => route.fulfill({ contentType: 'application/json', body: JSON.stringify(REGIONS.map((r) => (IDS.includes(r.id) ? { ...r, playable: true } : r))) }));
  await openGame(page, { key, points });
  return errors;
}
export const cardOf = (page, id) => page.locator('[data-pk-modal="region-hub"] .pk-region-card', { hasText: DB[id].region.nameKo });
export const shot = async (page, name) => { if (process.env.PK_SHOTS_DIR) await page.screenshot({ path: `${process.env.PK_SHOTS_DIR}/unova-qa-${name}.png` }); };

/* ------------------------------------------------------------------ from the first line to the last */

/** The shortest ways over the six floors, as `unova-gyms` proves them: one list for both. */
export const WAYS = (() => {
  const code = readFileSync(new URL('./games-pokemon-unova-gyms.spec.mjs', import.meta.url), 'utf8').match(/^const WAYS = (\{[\s\S]*?^\});/m)[1];
  return Object.fromEntries(Object.entries((0, eval)(`(${code})`)).map(([id, [short]]) => [id, short.split(' ').flatMap((w) => [...w[0].repeat(Number(w.slice(1)) || 1)]).join('')]));
})();

/**
 * Runs in the page: presses the button a player would press next, until `until` is behind them (or the last place of `trip` is reached) or `ms`
 * are over. `trip`: the doors to take one after another, once the story asks for none. Nothing but the strength of the party is given.
 */
export const play = async ({ until = null, trip = [], variant, names, ways, ms }) => {
  const { getStageProgressSummary, nextStoryHop } = await import('/v2/games/pokemon/engine/story.mjs');
  const stop = performance.now() + ms;
  const log = (window.__qa ||= { presses: 0, stages: [], asked: [], bad: [], floors: {}, kinds: {} });
  const host = document.querySelector('.game-host');
  const tick = () => new Promise((done) => { setTimeout(done, 0); });
  const q = (sel) => [...host.querySelectorAll(sel)].find((n) => !n.disabled && n.getAttribute('aria-disabled') !== 'true' && n.offsetParent !== null);
  const rsNow = () => window.__pkDebug.getState().regions.unova;
  // The names of the two sides in the save and of the games, and a text nobody filled in.
  const BAD = /black ?2|white ?2|b2w2|bw2|블랙 ?2|화이트 ?2|(블랙|화이트) ?버전|\{[a-z]+\}|undefined|\bNaN\b|\[object/i;
  const look = () => {
    const words = [host.textContent, ...[...host.querySelectorAll('[aria-label],[title],[alt]')].flatMap((n) => [n.getAttribute('aria-label'), n.getAttribute('title'), n.getAttribute('alt')])];
    for (const w of words) {
      const hit = w?.match(BAD);
      if (hit && log.bad.length < 20) log.bad.push(w.slice(Math.max(0, hit.index - 20), hit.index + 30));
    }
  };
  const eye = new MutationObserver(look);
  eye.observe(host, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['aria-label', 'title', 'alt'] });
  const press = (node, kind) => { log.presses += 1; log.kinds[kind] = (log.kinds[kind] || 0) + 1; node.click(); return true; };
  let turn = 0;
  const step = async () => {
    const modal = [...host.querySelectorAll('.pk-modal-backdrop')].at(-1);
    if (modal) {
      const buttons = [...modal.querySelectorAll('button')].filter((n) => !n.disabled);
      const ok = modal.querySelector('[data-pk-result-ok]') || buttons.find((n) => /^(확인|배우지 않는다|그만둔다|그만두다|아니오|이 파트너와 모험 시작|하나 모험 시작)$/.test(n.textContent.trim()));
      if (ok) return press(ok, 'modal');
      const shut = buttons.find((n) => n.matches('[data-pk-close]'));
      return shut ? press(shut, 'close') : false;
    }
    let n;
    if ((n = q(`[data-pk-gender="${names.gender}"]`))) { log.asked.push('gender'); return press(n, 'ask'); }
    if ((n = q('[data-pk-action="answer"]'))) {
      const field = host.querySelector('.pk-intro-name');
      const mine = field.getAttribute('aria-label') === '내 이름';
      log.asked.push(mine ? 'playerName' : 'rivalName');
      field.value = mine ? names.player : names.rival;
      return press(n, 'ask');
    }
    // "Is that right?": no for the first time, and the name is asked for again. The dragon of this side, and the first answer to all else.
    const choices = [...host.querySelectorAll('.pk-btn-choice, .pk-intro button')].filter((c) => !c.disabled);
    const wanted = [log.asked.length === 2 ? '아니오' : '예', variant === 'black2' ? '검은 용' : '하얀 용'];
    if (choices.length) return press(choices.find((c) => c.textContent.trim() === wanted[0] || c.textContent.includes(wanted[1])) || choices[0], 'choice');
    const moves = [...host.querySelectorAll('.pk-move-btn')].filter((m) => !m.disabled);
    if (moves.length) { turn += 1; return press(moves[turn % moves.length], 'move'); }
    if ((n = q('.pk-ask-pad .pk-cmd-fight, .pk-cmd-pad .pk-cmd-fight'))) return press(n, 'fight');
    if ((n = [...host.querySelectorAll('button')].find((b) => b.textContent.trim() === '교체한다' && !b.disabled))) return press(n, 'switch');
    if (rsNow().activeBattle && (n = [...host.querySelectorAll('.pk-party-btn:not(.is-fainted)')].find((b) => !b.disabled))) return press(n, 'switch');
    const canvas = host.querySelector('.pk-gym-canvas');
    if (canvas && canvas.offsetParent && !rsNow().activeBattle && !q('[data-pk-action="next"]')) {
      if (canvas.dataset.pkWalk || canvas.dataset.pkPan) return true;
      const id = canvas.dataset.pkGymCanvas;
      const at = (log.floors[id] ??= 0);
      const way = ways[id];
      const dir = way[at] || 'u';
      const key = (code) => { document.body.dispatchEvent(new KeyboardEvent('keydown', { code, key: code === 'Space' ? ' ' : code, bubbles: true, cancelable: true })); };
      const board = () => { const { n: _, dir: __, seen, ...rest } = rsNow().gymPuzzle?.boards?.[id] || {}; return JSON.stringify(rest) + canvas.dataset.pkAt + canvas.dataset.pkRoom; };
      const was = board();
      log.floors[id] += 1; log.presses += 1;
      key({ u: 'ArrowUp', d: 'ArrowDown', l: 'ArrowLeft', r: 'ArrowRight' }[dir]);
      await tick();
      for (let i = 0; i < 400 && canvas.isConnected && (canvas.dataset.pkWalk || canvas.dataset.pkPan); i += 1) await tick();
      await tick();
      if (canvas.isConnected && !rsNow().activeBattle && was === board()) {
        // A wall, a button or a person who stands in the way: whoever is spoken to takes a moment to begin.
        key('Space');
        for (let i = 0; i < 40 && canvas.offsetParent && !rsNow().activeBattle && was === board(); i += 1) await tick();
      }
      return true;
    }
    const first = (list) => list.some(([sel, kind]) => { const node = q(sel); return node && press(node, kind); });
    const rs = rsNow();
    const db = window.__pkDebug.getDb();
    const leg = trip[log.leg];
    if (first([['[data-pk-action="advance"]', 'advance'], ['[data-pk-facility="visit"]', 'visit'], ['[data-pk-action="next"]', 'next']])) return true;
    if (!leg && first([['.pk-hub-menu .is-story-next', 'gate'], ['.is-story-next', 'gate']])) return true;
    // Nothing is marked: the door the goal at the top speaks of.
    const door = () => {
      const to = leg || nextStoryHop(db, db.world, rs)?.gate?.to;
      const node = to && (q(`.pk-hub-menu [data-pk-gate="${to}"]`) || q(`[data-pk-gate="${to}"][data-pk-gate-state="open"]`) || q(`[data-pk-hub-holds~="${to}"]`));
      return node && press(node, 'door');
    };
    if (!rs.activeBattle && getStageProgressSummary(db, rs).phase === 'complete' && door()) return true;
    if (first([['[data-pk-facility="gym"]:not(.is-locked)', 'gym'], ['[data-pk-action="more-trainers"]', 'street'], ['[data-pk-action="wild"]', 'wild']])) return true;
    if (!rs.activeBattle && door()) return true;
    if ((n = [...host.querySelectorAll('.pk-btn-primary')].find((b) => b.textContent.trim() === '파트너 선택하기'))) return press(n, 'starter');
    if ((n = q('.pk-dialogue'))) return press(n, 'line');
    return false;
  };
  const party = (rs) => !rs.party.length || rs.activeBattle || host.querySelector('.pk-modal-backdrop') || (rs.party[0].level === 100 && rs.party[0].hp >= rs.party[0].maxHp * 0.7);
  let still = 0;
  let last = '';
  log.leg ??= 0;
  const leave = (more) => { eye.disconnect(); return { ...more, ...log }; };
  while (performance.now() < stop) {
    const rs = rsNow();
    if (log.stages.at(-1) !== rs.stageId) log.stages.push(rs.stageId);
    if (until && rs.completedStages.includes(until)) return leave({ done: true });
    if (trip[log.leg] === rs.stageId) log.leg += 1;
    if (trip.length && log.leg === trip.length) return leave({ done: true });
    if (!party(rs)) return leave({ weak: true });
    await step();
    await tick();
    const now = `${rs.stageId}|${JSON.stringify(rs.stageProgress)}|${host.textContent}`;
    still = now === last ? still + 1 : 0;
    last = now;
    if (still > 250) return leave({ stuck: `${rs.stageId}: ${host.innerText.replace(/\n+/g, ' / ').slice(-400)}` });
  }
  return leave({});
};

/** The one who fights it all: the buttons are what is tried here, not whether a party of the right level would win. */
export const strengthen = (page) => patchState(page, async (save) => {
  const { createMon: make } = await import('/v2/games/pokemon/engine/pokemon.mjs');
  const { party } = save.regions.unova;
  party[0] = make(window.__pkDebug.getDb(), '150', 100, { shiny: false });
  party[0].moves = ['surf', 'earthquake', 'ice-beam', 'flamethrower'].map((slug) => ({ slug, pp: 99, maxPp: 99 }));
});

/** The whole story of one side (`SIDES`), from the choice of the region to the two cities after the ending. */
export async function runUnovaPlaythrough(page, variant) {
  const side = SIDES[variant];
  const key = `dc-game:pokemon:unova-qa-${variant}`;
  const errors = await openAll(page, key, 99999);
  await cardOf(page, 'unova').getByRole('button', { name: '하나 모험 시작' }).click();
  await expect.poll(async () => (await readState(page)).currentRegion).toBe('unova');
  /** Ten seconds at a time: a runner that hears nothing for longer takes the test for dead. */
  const go = async (goal) => {
    for (let i = 0; i < 40; i += 1) {
      const out = await page.evaluate(play, { ...goal, variant, names: side.names, ways: WAYS, ms: 10000 });
      if (out.done) return out;
      expect(out.stuck).toBeUndefined();
      console.log(`  ${variant} ${out.stages.length} ${out.stages.at(-1)}`);
      if (out.weak) await strengthen(page);
    }
    throw new Error(`끝나지 않음: ${JSON.stringify(goal)}`);
  };
  const end = await go({ until: 'un_pg_dragonspiral' });
  const rs = (await readState(page)).regions.unova;
  expect([rs.variant, rs.playerGender, rs.playerName, rs.rivalName]).toEqual([variant, side.names.gender, side.names.player, side.names.rival]);
  expect(end.asked).toEqual(['gender', 'playerName', 'playerName', 'rivalName']);
  expect(chain.filter((id) => !rs.completedStages.includes(id))).toEqual([]);
  expect(rs.badges).toEqual(db.rules.badges.map((b) => b.id));
  expect([rs.championCleared, Object.keys(end.floors).sort()]).toEqual([true, Object.keys(WAYS).sort()]);
  expect(rs.gymPuzzle.solved.toSorted()).toEqual(Object.keys(WAYS).sort());
  for (const id of ['un_ns_castle', 'un_dragonspiral_tower']) expect(end.stages).toContain(id);

  // The city of this side is open, the other one only with the second key.
  await flyOnMap(page, 'UNDELLA_TOWN');
  const open = async () => { const now = (await readState(page)).regions.unova; return ['blackCityOpen', 'whiteForestOpen'].map((rule) => regionRule(db, now, rule)); };
  expect(await open()).toEqual([variant === 'black2', variant === 'white2']);
  const far = await go({ trip: ['un_rt014', side.city, side.tower, side.city, 'un_rt014', 'un_pg_city_key', side.other] });
  expect(await open()).toEqual([true, true]);
  expect(far.bad).toEqual([]);
  expect(await brokenImages(page)).toEqual([]);
  expect(errors).toEqual([]);
}
