/** The medal rally: the counter of the office and the book of medals. Rules live in engine/medals.mjs. */
import { bumpMedal, claimMedals, medalCount, medalData, medalRank, medalRows, watchMedals } from '../engine/medals.mjs';
import { el } from './menus.mjs';
import { tapOnce } from './menu_kit.mjs';
import { facCounter, facGot, ptCoin, ptTabs } from './pt_fac.mjs';
import { ptButton } from './pt_kit.mjs';
import { facilityData, facilityPage, pageActs, pageNote } from './town_services.mjs';

const KIND = 'medalRally';
const TITLE = '메달랠리';
/** More names than this in one line of news would push the book out of the window. */
const NAMES_MAX = 4;
const R = '.game-host[data-game="pokemon"]';
const CSS = `
${R} .pk-medal-list { display: grid; grid-template-columns: minmax(0, 1fr); gap: 4px; margin: 0; padding: 0; list-style: none; }
${R} .pk-medal-row { display: grid; grid-template-columns: 28px minmax(0, 1fr) auto; align-items: center; gap: 8px; min-height: 44px; padding: 5px 8px; border: 2px solid #acbdc5; background: #fff; color: #283038; word-break: keep-all; }
${R} .pk-medal-row.is-open { background: #e4ecf0; }
${R} .pk-medal-row.is-ready { border-color: #f05800; background: #fff0c8; }
${R} .pk-medal-row strong { display: block; font-size: 14px; line-height: 1.35; }
${R} .pk-medal-row small { display: block; color: #506070; font-size: 12px; line-height: 1.4; }
${R} .pk-medal-row > em { color: #506070; font-size: 12px; font-style: normal; font-weight: 700; white-space: nowrap; font-variant-numeric: tabular-nums; }
${R} .pk-medal-pic { display: block; position: relative; width: 28px; height: 28px; }
${R} .pk-medal-pic::before { content: ""; position: absolute; top: 0; left: 8px; width: 12px; height: 12px; background: linear-gradient(90deg, #c83838 0 33%, #f8f8f8 33% 67%, #3868c0 67%); }
${R} .pk-medal-pic::after { content: ""; position: absolute; bottom: 0; left: 4px; box-sizing: border-box; width: 20px; height: 20px; border: 2px solid #7a5208; border-radius: 50%; background: linear-gradient(135deg, #fff0a0 45%, #e0a820 45%); }
${R} .is-open > .pk-medal-pic::before { background: #b4c0c8; }
${R} .is-open > .pk-medal-pic::after { border-color: #8494a0; background: #ccd6dc; }
@container pk-modal (min-width: 620px) { ${R} .pk-medal-list { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
`;
function ensureStyles() {
  if (document.getElementById('pk-medal-style')) return;
  document.head.appendChild(el('style', { id: 'pk-medal-style', text: CSS }));
}
const STATE_KO = { got: '받음', ready: '받을 수 있음' };

export function createMedalsFeature(ctx) {
  ensureStyles();
  const { db } = ctx;
  let seen = null; // what the last look at the save was, for the medals of things that just happened
  const isHere = (rs) => !rs.currentFlyId && rs.stageId === medalData(db)?.stage;
  const isOpenTo = (rs) => ctx.devOn() || rs.completedStages?.includes(medalData(db)?.openAfter);

  function openBook() {
    if (ctx.isBusy() || !facilityData(ctx)) return;
    const data = medalData(db);
    let group = 0;
    let news = null;
    const page = facilityPage(ctx, { name: 'medals', title: TITLE, view });

    function view() {
      const rs = ctx.rs();
      const { got, total, ready } = medalCount(db, rs);
      const [sprite, name] = data.who;
      const line = news ? (got === total ? data.say.all : data.say.got) : ready ? [...data.say.hello, `받을 수 있는 메달이 ${ready}개 있습니다!`] : [...data.say.hello, ...data.say.none];
      const rows = medalRows(db, rs).filter((row) => row.group === group);
      return [`group:${group}`, [
        facCounter({ sprite, name, line: line.join(' '), coins: [ptCoin(`${total}개 가운데 ${got}개`, { dataset: { pkMedalCount: String(got) } })] }).node,
        news ? facGot([el('i', { className: 'pk-medal-pic' })], `${news.slice(0, NAMES_MAX).map((row) => row.nameKo).join(', ')}${news.length > NAMES_MAX ? ` 외 ${news.length - NAMES_MAX}개` : ''} 메달을 받았다!`, { dataset: { pkMedalGot: String(news.length) } }) : null,
        pageNote(`메달 등급 · ${medalRank(db, rs)}`),
        pageActs(ptButton(ready ? `메달 ${ready}개를 받는다` : '받을 메달이 없어요', { tone: 'main', disabled: !ready, dataset: { pkMedalClaim: '1' }, onClick: tapOnce(() => {
          const rowsGot = claimMedals(db, ctx.rs());
          if (!rowsGot.length) return;
          ctx.persist(); // kept before it is told
          news = rowsGot;
          page.paint();
        }) })),
        ptTabs('메달 갈래', data.groups.map((ko, i) => [String(i), ko]), String(group), (id) => { group = Number(id); page.paint(); }, { data: 'pkMedalTab' }).node,
        el('ul', { className: 'pk-medal-list', 'aria-label': data.groups[group] }, rows.map((row) => el('li', { className: `pk-medal-row is-${row.state}`, dataset: { pkMedal: String(row.id), pkMedalState: row.state } }, [
          el('i', { className: 'pk-medal-pic', 'aria-hidden': 'true' }),
          el('span', {}, [el('strong', { text: row.nameKo }), el('small', { text: row.descKo })]),
          el('em', { text: STATE_KO[row.state] || (row.need > 1 ? `${Math.min(row.have, row.need).toLocaleString('ko-KR')}/${row.need.toLocaleString('ko-KR')}` : '') }),
        ]))),
      ]];
    }
    page.open();
  }

  return {
    kind: KIND,
    opens: (id) => id === KIND && Boolean(facilityData(ctx)),
    open: openBook,
    quick(rs) {
      if (!facilityData(ctx) || !isHere(rs) || !isOpenTo(rs)) return [];
      const { got, total, ready } = medalCount(db, rs);
      return [{ id: KIND, label: TITLE, sub: ready ? `받을 메달 ${ready}개` : `${total}개 가운데 ${got}개` }];
    },
    onView(rs) {
      if (medalData(db)) seen = watchMedals(db, rs, seen);
    },
    battleEnd(rs, n) {
      if (medalData(db)) bumpMedal(db, rs, 'battle', n);
    },
  };
}
