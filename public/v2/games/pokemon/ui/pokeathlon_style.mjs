// Styles of the Pokéathlon Dome (ui/pokeathlon.mjs).
export const POKEATHLON_CSS = String.raw`
.game-host[data-game="pokemon"] .pk-modal.pk-ath { width: min(940px, 100%); }
.game-host[data-game="pokemon"] .pk-ath .pk-pt-tab { flex: 1 1 auto; padding-inline: 6px; }
.game-host[data-game="pokemon"] .pk-ath-body { display: flex; flex-direction: column; gap: 8px; min-width: 0; }
.game-host[data-game="pokemon"] .pk-ath-body p { margin: 0; line-height: 1.45; word-break: keep-all; }
.game-host[data-game="pokemon"] .pk-ath-bar { display: flex; align-items: center; justify-content: space-between; gap: 8px; min-width: 0; color: #fff; text-shadow: 1px 1px 0 #292929; }
.game-host[data-game="pokemon"] .pk-ath-bar > strong { font-size: 15px; min-width: 0; word-break: keep-all; }
.game-host[data-game="pokemon"] .pk-ath-bar > .pk-fx-coin { flex: none; }
.game-host[data-game="pokemon"] .pk-ath-note { color: #fff; text-shadow: 1px 1px 0 #292929; font-size: 13px; line-height: 1.4; word-break: keep-all; }
.game-host[data-game="pokemon"] .pk-ath-win { padding: 8px 10px; min-width: 0; font-size: 13px; line-height: 1.45; word-break: keep-all; }
.game-host[data-game="pokemon"] .pk-ath-cols { display: grid; gap: 8px; min-width: 0; }
.game-host[data-game="pokemon"] .pk-ath-cols > div { display: flex; flex-direction: column; gap: 8px; min-width: 0; }

/* Desk */
.game-host[data-game="pokemon"] .pk-ath-courses { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 6px; }
.game-host[data-game="pokemon"] .pk-ath-course { flex-direction: column; gap: 1px; min-height: 48px; }
.game-host[data-game="pokemon"] .pk-ath-course small { font-size: 12px; font-weight: 600; }
.game-host[data-game="pokemon"] .pk-ath-team { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 6px; }
.game-host[data-game="pokemon"] .pk-ath-slot { flex-direction: column; gap: 2px; min-height: 84px; padding: 4px; overflow: hidden; }
.game-host[data-game="pokemon"] .pk-ath-slot strong { max-width: 100%; font-size: 13px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.game-host[data-game="pokemon"] .pk-ath-slot small { font-size: 12px; font-weight: 600; }
.game-host[data-game="pokemon"] .pk-ath-stars { display: grid; grid-template-columns: auto repeat(5, minmax(0, 1fr)); gap: 3px 6px; align-items: center; font-size: 12px; }
.game-host[data-game="pokemon"] .pk-ath-stars > span { min-width: 0; text-align: center; white-space: nowrap; }
.game-host[data-game="pokemon"] .pk-ath-stars > b { max-width: 84px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.game-host[data-game="pokemon"] .pk-ath-stars .is-key { font-weight: 700; color: #a03818; }
.game-host[data-game="pokemon"] .pk-ath-acts { display: flex; flex-wrap: wrap; gap: 6px; }
.game-host[data-game="pokemon"] .pk-ath-acts > .pk-pt-btn { flex: 1 1 96px; min-height: 44px; }
.game-host[data-game="pokemon"] .pk-ath-acts > .is-main { flex-grow: 2; }
.game-host[data-game="pokemon"] .pk-ath-pick { display: grid; grid-template-columns: repeat(auto-fill, minmax(132px, 1fr)); gap: 6px; }
.game-host[data-game="pokemon"] .pk-ath-cand { justify-content: flex-start; min-height: 48px; padding: 2px 6px; text-align: left; }
.game-host[data-game="pokemon"] .pk-ath-cand > span { display: flex; flex-direction: column; min-width: 0; }
.game-host[data-game="pokemon"] .pk-ath-cand strong { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 13px; }
.game-host[data-game="pokemon"] .pk-ath-cand small { font-size: 12px; font-weight: 600; }
.game-host[data-game="pokemon"] .pk-ath-pager { display: flex; align-items: center; justify-content: center; gap: 10px; color: #fff; }

/* Event */
.game-host[data-game="pokemon"] .pk-ath-board { display: grid; gap: 3px; padding: 6px 8px; }
.game-host[data-game="pokemon"] .pk-ath-row { display: grid; grid-template-columns: minmax(0, 88px) minmax(0, 1fr) 42px; align-items: center; gap: 8px; min-height: 20px; font-size: 13px; }
.game-host[data-game="pokemon"] .pk-ath-row > strong { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.game-host[data-game="pokemon"] .pk-ath-row > b { text-align: right; font-variant-numeric: tabular-nums; }
.game-host[data-game="pokemon"] .pk-ath-row.is-me > strong { color: #a03818; }
.game-host[data-game="pokemon"] .pk-ath-meter { display: block; height: 10px; border: 2px solid #314a62; background: #d5dee6; overflow: hidden; }
.game-host[data-game="pokemon"] .pk-ath-meter > i { display: block; height: 100%; background: #3a7ba5; transition: width .18s linear; }
.game-host[data-game="pokemon"] .pk-ath-row.is-me i { background: #e67352; }
.game-host[data-game="pokemon"] .pk-ath-now { min-height: 56px; }
.game-host[data-game="pokemon"] .pk-ath-mon { flex-direction: column; gap: 0; min-height: 92px; padding: 2px 4px 4px; }
.game-host[data-game="pokemon"] .pk-ath-mon strong { max-width: 100%; font-size: 13px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.game-host[data-game="pokemon"] .pk-ath-mon small { font-size: 12px; font-weight: 600; white-space: nowrap; }
.game-host[data-game="pokemon"] .pk-ath-mon .pk-ath-meter { width: 100%; height: 8px; margin-top: 2px; box-sizing: border-box; }
.game-host[data-game="pokemon"] .pk-ath-mon .pk-ath-meter > i { background: #5acd52; }
.game-host[data-game="pokemon"] .pk-ath-tactics { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 6px; }
.game-host[data-game="pokemon"] .pk-ath-tactic { flex-direction: column; gap: 1px; min-height: 68px; padding: 4px 2px; }
.game-host[data-game="pokemon"] .pk-ath-tactic strong { font-size: 15px; }
.game-host[data-game="pokemon"] .pk-ath-tactic small { font-size: 12px; font-weight: 600; }
.game-host[data-game="pokemon"] .pk-ath-end { align-self: flex-end; }

/* Results, museum, cards */
.game-host[data-game="pokemon"] .pk-ath-table { width: 100%; border-collapse: collapse; font-size: 13px; font-variant-numeric: tabular-nums; }
.game-host[data-game="pokemon"] .pk-ath-table :is(th, td) { padding: 3px 4px; border-bottom: 1px solid #acbdc5; text-align: right; }
.game-host[data-game="pokemon"] .pk-ath-table :is(th, td):first-child { text-align: left; word-break: keep-all; }
.game-host[data-game="pokemon"] .pk-ath-table .is-me { color: #a03818; font-weight: 700; }
.game-host[data-game="pokemon"] .pk-ath-rooms { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 280px), 1fr)); align-items: start; gap: 8px; }
.game-host[data-game="pokemon"] .pk-ath-room > strong { display: flex; justify-content: space-between; gap: 8px; font-size: 14px; }
.game-host[data-game="pokemon"] .pk-ath-room.is-shut { background: #d5dee6; }
.game-host[data-game="pokemon"] .pk-ath-cups { display: grid; margin: 6px 0 0; padding: 0; list-style: none; gap: 2px; }
.game-host[data-game="pokemon"] .pk-ath-cups > li { display: grid; grid-template-columns: 34px minmax(0, 1fr) auto; gap: 6px; align-items: baseline; font-size: 13px; }
.game-host[data-game="pokemon"] .pk-ath-cups > li > b { color: #687888; font-size: 12px; }
.game-host[data-game="pokemon"] .pk-ath-cups > li.is-on > b { color: #a03818; }
.game-host[data-game="pokemon"] .pk-ath-cards { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 250px), 1fr)); gap: 6px; }
.game-host[data-game="pokemon"] .pk-ath-card { display: flex; align-items: center; justify-content: space-between; gap: 8px; min-height: 44px; }
.game-host[data-game="pokemon"] .pk-ath-card > .pk-pt-btn { flex: none; }
.game-host[data-game="pokemon"] .pk-ath-cardname { display: flex; align-items: center; gap: 6px; min-width: 0; }
.game-host[data-game="pokemon"] .pk-ath-cardname img { flex: none; }
@container pk-modal (max-width: 420px) {
  .game-host[data-game="pokemon"] .pk-ath-body { gap: 6px; }
  .game-host[data-game="pokemon"] .pk-ath-bar > strong { font-size: 14px; }
}
@container pk-modal (min-width: 820px) {
  .game-host[data-game="pokemon"] .pk-ath-cols { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 12px; }
}
@media (prefers-reduced-motion: reduce) {
  .game-host[data-game="pokemon"] .pk-ath-meter > i { transition: none; }
}
`;
