// Speed mode: the one screen of a battle that was skipped. A tap anywhere (or Enter) goes on.

import { expRange, trainerLabel } from '../engine/battle.mjs';
import { withJosa } from '../engine/josa.mjs';
import { el, fluidSprite, formatMoney, lvText, monName, monSprite } from './menu_kit.mjs';
import { getTrainerSprite } from './assets.mjs';
import { createPtModal, ptRound } from './pt_kit.mjs';

const HEADLINE = { win: '승리!', caught: '잡았다!', lose: '패배…', ran: '배틀 종료' };

/** One row per Pokémon: the EXP of every opponent added up, first level → last level (`bench`: it never fought). */
function sumGains(gains) {
  const rows = new Map();
  for (const g of gains) {
    const row = rows.get(g.uid);
    if (!row) rows.set(g.uid, { uid: g.uid, exp: g.expGained, from: g.oldLevel, to: g.newLevel, bench: g.bench === true });
    else {
      row.exp += g.expGained;
      row.bench &&= g.bench === true;
      row.to = g.newLevel;
    }
  }
  return [...rows.values()];
}

/** `result`: see `battleResult` in main.mjs; `party` = the region's party, for the EXP rows. */
export function renderBattleResult(db, result, { party = [], onClose } = {}) {
  const { outcome, trainer, foe, turns, points, money, gains, caught } = result;
  const foeName = trainer ? trainerLabel(trainer) : `야생 ${monName(db, foe)}`;
  const portrait = trainer?.sprite
    ? el('img', { className: 'pk-btr-foe', src: getTrainerSprite(trainer.sprite), alt: '' })
    : fluidSprite(monSprite(db, caught?.mon || foe, 'front', 96), 'pk-btr-foe');
  const fact = (id, label, value) => el('div', { dataset: { pkResult: id } }, [el('dt', { text: label }), el('dd', { text: value })]);
  const exp = sumGains(gains).map((row) => ({ ...row, mon: party.find((m) => m.uid === row.uid) })).filter((row) => row.mon);
  // The ones who only watched share one row, as they share one line in the battle.
  const watched = exp.filter((row) => row.bench && row.exp > 0);
  const own = watched.length > 1 ? exp.filter((row) => !row.bench) : exp;
  const grown = watched.filter((row) => row.to > row.from).map((row) => `${monName(db, row.mon)} Lv.${row.to}`);

  const { backdrop, panel, body, close } = createPtModal({
    name: 'battle-result',
    title: '배틀 결과',
    size: 'pk-modal-sm',
    cls: 'pk-btr',
    onClose,
    footChildren: [ptRound('확인', { dataset: { pkResultOk: '1' }, onClick: () => close() })],
  });
  body.classList.add('pk-pt-scroll');
  body.append(
    el('div', { className: 'pk-btr-top', dataset: { pkOutcome: outcome } }, [
      portrait,
      el('div', {}, [
        el('strong', { text: HEADLINE[outcome] || HEADLINE.ran }),
        el('span', { text: foeName }),
        outcome === 'win' && trainer?.outro ? el('q', { className: 'pk-btr-word', text: trainer.outro }) : null,
      ]),
    ]),
    el('dl', { className: 'pk-btr-facts' }, [
      fact('turns', '걸린 턴', `${turns}턴`),
      fact('points', '쓴 포인트', `${points} P`),
      money > 0 ? fact('money', '받은 상금', formatMoney(money)) : null,
      caught ? fact('caught', '잡은 포켓몬', `${monName(db, caught.mon)} ${lvText(caught.mon)}${caught.storedIn === 'pc' ? ' · PC 박스' : ''}`) : null,
    ]),
    ...(exp.length ? [el('ul', { className: 'pk-btr-exp', 'aria-label': '얻은 경험치' }, [
      ...own.map((row) => el('li', { dataset: { pkResultExp: row.uid } }, [
        fluidSprite(monSprite(db, row.mon, 'box', 32), 'pk-btr-icon'),
        el('strong', { text: monName(db, row.mon) }),
        el('span', { className: row.to > row.from ? 'is-up' : '', text: row.to > row.from ? `Lv.${row.from} → Lv.${row.to}` : `Lv.${row.to}` }),
        el('b', { text: `+${row.exp.toLocaleString('ko-KR')}` }),
      ])),
      watched.length > 1 ? el('li', { dataset: { pkResultExp: 'bench' } }, [
        el('strong', {}, [
          `나머지 포켓몬 ${watched.length}마리`,
          grown.length ? el('small', { text: `${withJosa(grown.join(', '), '으로', '로')} 올랐다!` }) : null,
        ]),
        el('b', { text: `+${expRange(watched.map((row) => row.exp))}` }),
      ]) : null,
    ])] : []),
  );
  // "Tap to go on": the whole window is the button (scrolling the list is not a click).
  panel.addEventListener('click', (ev) => { if (!ev.target.closest('button')) close(); });
  queueMicrotask(() => backdrop.querySelector('[data-pk-result-ok]')?.focus({ preventScroll: true }));
  return backdrop;
}
