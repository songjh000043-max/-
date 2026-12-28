// Styles: the 공중날기 sequence on the stage (see pt_fly.mjs). Moves are played with the Web Animations API.
export const PT_FLY_CSS = String.raw`
.game-host[data-game="pokemon"] .pk-fly { position: absolute; inset: 0; z-index: 50; overflow: hidden; cursor: pointer; touch-action: manipulation; }
.game-host[data-game="pokemon"] .pk-fly [hidden] { display: none !important; }
.game-host[data-game="pokemon"] .pk-fly-cover { position: absolute; inset: 0; background: #000; opacity: 0; }
.game-host[data-game="pokemon"] .pk-stage:has(> .pk-fly:is([data-pk-fly-phase="rise"], [data-pk-fly-phase="dark"], [data-pk-fly-phase="land"])) .pk-town-player { visibility: hidden; }

.game-host[data-game="pokemon"] .pk-fly-band {
  position: absolute;
  left: 0;
  right: 0;
  top: 50%;
  height: min(58%, 150px);
  transform: translateY(-50%);
  overflow: hidden;
  border-block: 3px solid #f8f8f8;
  box-shadow: 0 0 0 2px #58b8e8;
  background: linear-gradient(#0d2338 0 10%, #143a5c 10% 22%, #1f5888 22% 36%, #3888b8 36% 44%, #58b8e8 44% 56%, #3888b8 56% 64%, #1f5888 64% 78%, #143a5c 78% 90%, #0d2338 90%);
}
.game-host[data-game="pokemon"] .pk-fly-lines { position: absolute; inset: 0; background-repeat: repeat; animation: pk-fly-lines 260ms linear infinite; }
.game-host[data-game="pokemon"] .pk-fly-lines.is-far {
  background-size: 180px 34px, 180px 46px, 180px 62px;
  background-image: linear-gradient(90deg, transparent 20px, #a8e0f8 20px 72px, transparent 72px), linear-gradient(90deg, transparent 96px, #78c8f0 96px 170px, transparent 170px), linear-gradient(90deg, transparent 50px, #58b8e8 50px 130px, transparent 130px);
  -webkit-mask: repeating-linear-gradient(transparent 0 9px, #000 9px 11px, transparent 11px 23px);
  mask: repeating-linear-gradient(transparent 0 9px, #000 9px 11px, transparent 11px 23px);
}
.game-host[data-game="pokemon"] .pk-fly-lines.is-near {
  background-image: linear-gradient(90deg, transparent 30px, #f8f8f8 30px 120px, transparent 120px);
  background-size: 180px 100%;
  -webkit-mask: repeating-linear-gradient(transparent 0 26px, #000 26px 29px, transparent 29px 57px);
  mask: repeating-linear-gradient(transparent 0 26px, #000 26px 29px, transparent 29px 57px);
  animation-duration: 150ms;
}
@keyframes pk-fly-lines { to { background-position-x: 180px; } }
.game-host[data-game="pokemon"] .pk-fly-mon { position: absolute; left: 50%; top: 50%; width: auto; height: 160px; max-width: none; transform: translate(-50%, -50%); }
.game-host[data-game="pokemon"] .pk-fly-glint {
  position: absolute;
  left: calc(50% + 34px);
  top: 32%;
  width: 40px;
  height: 40px;
  opacity: 0;
  background: linear-gradient(#fff 0 0) center / 4px 100% no-repeat, linear-gradient(#fff 0 0) center / 100% 4px no-repeat, linear-gradient(#fff 0 0) center / 12px 12px no-repeat;
}
.game-host[data-game="pokemon"] .pk-fly-caption {
  position: absolute;
  left: 50%;
  bottom: 5%;
  width: max-content;
  max-width: calc(100% - 24px);
  margin-inline: auto;
  translate: -50% 0;
  padding: 6px 14px;
  border: 2px solid #203440;
  border-radius: 6px;
  background: #f8f8f8;
  box-shadow: inset 0 0 0 2px #f8f8f8, inset 0 0 0 3px #7890a0;
  color: #283038;
  font-size: 14px;
  font-weight: 700;
  line-height: 1.3;
  text-align: center;
  word-break: keep-all;
}

/* A field move (pt_move.mjs): its scene fills the stage. */
.game-host[data-game="pokemon"] .pk-move-scene { position: absolute; inset: 0; width: 100%; height: 100%; image-rendering: pixelated; }

/* --fly-x, --fly-y: centre of the player's head. The bird holds them from above. */
.game-host[data-game="pokemon"] .pk-fly-air { position: absolute; inset: 0; }
.game-host[data-game="pokemon"] .pk-fly-air > * { position: absolute; }
.game-host[data-game="pokemon"] .pk-fly-player { left: calc(var(--fly-x) - var(--fly-head) / 2); top: calc(var(--fly-y) - var(--fly-head) / 2); width: var(--fly-head); height: var(--fly-head); }
.game-host[data-game="pokemon"] .pk-fly-flyer { left: calc(var(--fly-x) - 64px); top: calc(var(--fly-y) - 48px); width: 128px; height: 96px; }
.game-host[data-game="pokemon"] .pk-fly-bird { display: block; width: 128px; height: 96px; background-size: 384px 96px; background-repeat: no-repeat; image-rendering: pixelated; animation: pk-fly-flap 200ms steps(1) infinite; }
@keyframes pk-fly-flap { 0% { background-position-x: 0; } 25% { background-position-x: -128px; } 50% { background-position-x: -256px; } 75% { background-position-x: -128px; } }
.game-host[data-game="pokemon"] .pk-fly-shadow { left: calc(var(--fly-x) - 26px); top: calc(var(--fly-y) + 8px); width: 52px; height: 16px; border-radius: 50%; background: #101820; }
.game-host[data-game="pokemon"] .pk-fly-ring { left: calc(var(--fly-x) - 36px); top: calc(var(--fly-y) + 3px); width: 72px; height: 26px; border: 3px solid #f8f8f8; border-radius: 50%; box-shadow: 0 0 0 2px rgba(88, 184, 232, 0.8), inset 0 0 0 2px rgba(88, 184, 232, 0.6); opacity: 0; }
.game-host[data-game="pokemon"] .pk-fly-wind { inset: 0; opacity: 0; }
.game-host[data-game="pokemon"] .pk-fly-wind > i { position: absolute; width: 3px; background: linear-gradient(transparent, #f8f8f8 30% 70%, transparent); }
`;
