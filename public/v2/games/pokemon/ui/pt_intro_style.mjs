// Styles: Rowan's questions (see pt_intro.mjs).
const R = '.game-host[data-game="pokemon"]';

export const INTRO_CSS = String.raw`
${R} .pk-intro { display: grid; justify-items: center; gap: 10px; }
${R} .pk-intro > .pk-ptp-menu { width: min(100%, 320px); }
${R} .pk-intro .pk-ptp-cmd { min-height: 44px; }
${R} .pk-intro > .pk-dev-row { width: 100%; }
${R} .pk-intro-form { display: flex; align-items: flex-end; gap: 10px; width: min(100%, 420px); padding: 2px 4px; color-scheme: light; }
${R} .pk-intro-field { display: grid; flex: 1 1 0; gap: 4px; min-width: 0; font-size: 14px; font-weight: 700; }
${R} .pk-intro-name {
  box-sizing: border-box;
  width: 100%;
  min-width: 0;
  height: 44px;
  margin: 0;
  padding: 0 10px;
  border: 2px solid #4a627b;
  border-radius: 0;
  background: #fff;
  color: #283038;
  font: inherit;
  font-size: 18px;
  font-weight: 700;
}
${R} .pk-intro-name:focus-visible { outline: 2px solid #c82838; outline-offset: -4px; }
${R} .pk-intro-form .pk-ptp-end { flex: none; width: 88px; min-height: 48px; }
`;
