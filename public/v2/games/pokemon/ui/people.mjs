/** The people of a town or road (`world.people`): choose whom to talk to, one window for each (engine/people.mjs). */
import {
  checkTrade, drawLottery, giveJuliaRibbon, guessHand, LOTTERY_PRIZES, measure, meetGiver, meetLevelMan, meetPress, peopleAt, peopleStamp,
  personState, placeNameOf, guardsLeft, priceAt, readFootstep, showDex, sizeRecord, takeCoins, tradeFor, tradeOptions, tradeShards, tradeWantKo, tradeWith, trainerNo,
} from '../engine/people.mjs';
import { coinsOf } from '../engine/game_corner.mjs';
import { meetGift } from '../engine/gifts.mjs';
import { bondStep } from '../engine/poffin.mjs';
import { itemNameKo } from '../engine/item_sources.mjs';
import { withJosa } from '../engine/josa.mjs';
import { regionOf } from '../engine/region.mjs';
import { formatStoryText, getStage, getTownForStage, isRoadStage, isStageCleared } from '../engine/story.mjs';
import { RIBBONS } from '../engine/resort.mjs';
import { ripeBoard } from './berries.mjs';
import { el, facilityPartyPicker, facilityShell, facilityStockList, getItem, getSpecies, itemImg, monName, monSprite } from './menus.mjs';
import { getPlayerGender, getPlayerName, tapOnce } from './menu_kit.mjs';
import { presentButton } from './present.mjs';
import { discIcon } from './pt_bag.mjs';
import { facGot, facPeople } from './pt_fac.mjs';
import { ptButton } from './pt_kit.mjs';

const ID = 'people';
const STATE_KO = { new: '새 이야기', wait: '부탁', done: '', shop: '상점', talk: '' };
const WEEKDAY = ['일', '월', '화', '수', '목', '금', '토'];
const JULIA_KO = [
  '오늘은 일요일이네! 웃음이 절로 나는 이야기를 들려주지 않을래?', '오늘은 월요일! 새로운 한 주를 시작하게 정신이 번쩍 드는 이야기 없을까?',
  '오늘은 화요일이야. 남편과 처음 만난 날도 화요일이었지. 가슴이 철렁하는 이야기를 듣고 싶어!', '오늘은 수요일… 비라도 올 것 같아. 조금 쓸쓸한 이야기를 들려줄래?',
  '오늘은 목요일이지? 나도 참, 자꾸 깜빡한다니까. 엉뚱한 실수를 한 이야기 없니?', '오늘은 금요일! 일주일 피로가 싹 풀리는 이야기가 있으면 좋겠어.',
  '오늘은 토요일이네. 잠이 솔솔 오는 느긋한 이야기를 들려줘.',
];
/** What Dr. Footstep reads out, from a stranger (0) to the best of friends (4). */
const BOND_KO = [
  '「나하고는 놀아 주지 않는 거야? 조금 심심한데…」', '「아직은 잘 모르겠어. 그래도 같이 걷는 건 싫지 않아.」', '「여기저기 함께 다니니까 즐거워! 처음 보는 것도 많고!」',
  '「우리는 꽤 잘 맞는 것 같아. 내 마음을 잘 알아주거든.」', '「함께라면 어디든 갈 수 있어. 세상에서 가장 좋은 친구야!」',
];

/** The Beauty of the Fan Club about the first Pokémon, by `bondStep`. */
const FOND_KO = [
  '이런, 너한테 마음을 꼭 닫고 있어. 천천히 다가가 봐.', '너를 조금 어려워하는 것 같아.', '아직은 좋지도 싫지도 않은가 봐.', '이제 너한테 마음을 열기 시작했네!',
  '너와 꽤 친하구나! 보기 좋아.', '너를 무척 좋아해! 정말 잘 돌봐 줬구나.', '너를 세상에서 제일 좋아해! 더 친해질 수 없을 만큼!',
];

function ensureStyle() {
  if (document.getElementById('pk-people-style')) return;
  const R = '.game-host[data-game="pokemon"]';
  const style = document.createElement('style');
  style.id = 'pk-people-style';
  style.textContent = `
${R} .pk-ppl { display: grid; gap: 8px; min-width: 0; }
${R} .pk-ppl-row { display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: 8px 16px; padding: 10px 14px; min-width: 0; }
${R} .pk-ppl-row > div { display: grid; justify-items: center; gap: 2px; text-align: center; min-width: 0; }
${R} .pk-ppl-got:has(> .pk-ppl-row) { display: grid; justify-items: center; gap: 2px; padding-bottom: 8px; }
${R} .pk-ppl-got > .pk-ppl-row { padding: 4px 0; }
${R} .pk-ppl-row small { font-size: 13px; }
${R} .pk-ppl-row img, ${R} .pk-ppl-row canvas { image-rendering: pixelated; }
${R} .pk-ppl-no { font-size: 28px; font-weight: 800; line-height: 1.25; letter-spacing: 8px; padding-left: 8px; font-variant-numeric: tabular-nums; }
${R} .pk-ppl-no.is-mine { color: #506070; }
${R} .pk-ppl-act { display: flex; flex-wrap: wrap; justify-content: center; gap: 8px; }
${R} .pk-ppl-act > .pk-pt-btn { min-width: 112px; }
${R} .pk-ppl .pk-ribbon { width: 48px; height: 48px; background-size: ${48 * RIBBONS.length}px 48px; image-rendering: pixelated; }
/* A trade on the smallest phone stands there without scrolling */
@container pk-modal (max-width: 350px) {
  ${R} .pk-ppl-row { gap: 4px 10px; padding: 4px 8px; }
  ${R} .pk-ppl-row > div > :is(img, canvas) { width: 64px !important; height: 64px !important; }
}
`;
  document.head.append(style);
}

export function createPeopleFeature(ctx) {
  const { db } = ctx;

  /** Id of the place on screen in `world.people` (`at`): the town, else the road stood on. */
  function placeHere(rs) {
    const town = rs.currentFlyId ? ctx.world().towns.find((t) => t.mapId === rs.currentFlyId) : getTownForStage(ctx.world(), rs.stageId);
    if (town) return { id: town.id, nameKo: town.nameKo, town: true };
    const stage = getStage(db, rs.stageId);
    if (!stage || !(isRoadStage(stage) || isStageCleared(db, rs, stage.id))) return null;
    return { id: stage.id, nameKo: stage.locationKo || stage.nameKo, town: false };
  }

  const stateNow = (rs, p) => personState(rs, p, peopleStamp(), db);

  /** What is new on the button may have changed in here. */
  const leave = () => { ctx.closeModal(); ctx.renderCurrentView({ instant: true }); };

  const icon = (slug, size = 40) => (slug.startsWith('tm-') ? discIcon(db.moves[slug.slice(3)].type) : itemImg(getItem(db, slug), size));
  const qtyKo = ({ slug, qty }) => `${itemNameKo(db, slug)}${qty > 1 ? ` ${qty}개` : ''}`;
  /** The plate of what was just handed over; read out by itself, so no message window covers the speech. */
  const gotPlate = (dataset, pictures, text) => facGot(pictures, text, { className: 'pk-ppl-got', dataset });
  /** With whole Pokémon on it: they stand above the line. */
  const monPlate = (dataset, boxes, text) => gotPlate(dataset, [el('div', { className: 'pk-ppl-row' }, boxes)], text);
  const itemRow = (items) => gotPlate({ pkPeople: 'items' }, items.map(({ slug }) => icon(slug)), `${withJosa(items.map(qtyKo).join(', '), '을', '를')} 받았다!`);
  const monBox = (mon, name, sub) => el('div', {}, [monSprite(db, mon, 'front', 80), el('strong', { text: name }), sub ? el('small', { text: sub }) : null]);
  /** `받는다 · 1 P`: `run(rs, how)` is the talk again, this time for good. A row with `take: false` hands over what the story gives: no point. */
  const takeIt = (w, run, got, p = null) => el('div', { className: 'pk-ppl-act' }, [presentButton(ctx, { run, got, take: p?.take, notice: w.notice, dataset: { pkPeople: 'take' } })]);
  /** The same inside a window that keeps the rest of what it shows: the plate comes where the button was. */
  const handOver = (w, run) => {
    const box = takeIt(w, run, ({ items }) => box.replaceWith(itemRow(items)));
    return box;
  };
  const LOOK = { take: false };
  const note = (text) => el('p', { className: 'pk-fac-note pk-fx-note', style: { margin: '0' }, text });

  /** The window is named after the person in it; beside the name stands where they are. */
  function window_(rs, p, line, { money = false } = {}) {
    const near = placeNameOf(db, p);
    const shell = facilityShell(rs, {
      name: ID, title: p.nameKo, subtitle: p.placeKo.startsWith(near) ? p.placeKo : `${near} ${p.placeKo}`, who: [p.sprite, p.nameKo], line: formatStoryText(line, rs, db), money, onClose: leave,
    });
    shell.panel.dataset.pkPerson = p.id;
    const body = el('div', { className: 'pk-ppl' });
    shell.content.append(body);
    return {
      ...shell,
      show: (...nodes) => body.replaceChildren(...nodes.filter(Boolean)),
    };
  }

  /* ------------------------------------------------------------------ one window for each kind */

  const KINDS = {
    gift(rs, p) {
      const res = meetGiver(rs, p, { ...LOOK, db });
      const w = window_(rs, p, res.lineKo);
      const app = () => (p.appKo ? ripeBoard(db, rs) : null);
      if (res.ok) w.show(takeIt(w, (r) => meetGiver(r, p, { db }), ({ items }) => w.show(items.length ? itemRow(items) : gotPlate({ pkPeople: 'app' }, [], `${withJosa(p.appKo, '을', '를')} 받았다!`), app()), p));
      else if (personState(rs, p) === 'done') w.show(app());
      return w;
    },

    mon(rs, p) {
      const res = meetGift(db, ctx.world(), rs, p);
      const w = window_(rs, p, res.lineKo);
      if (res.ok) w.show(monPlate({ pkPeople: 'mon' }, [monBox(res.mon, res.mon.isEgg ? '포켓몬의 알' : monName(db, res.mon))], res.msg));
      return { ...w, saves: res.ok };
    },

    dex(rs, p) {
      const res = showDex(db, rs, p, LOOK);
      const w = window_(rs, p, res.lineKo);
      const paint = ({ ok, items, step }) => w.show(items.length ? itemRow(items) : ok ? takeIt(w, (r) => showDex(db, r, p), paint) : null, step && el('div', { className: 'pk-ppl-row pk-pt-win', dataset: { pkPeople: `dex-${step.dex}` } }, [
        el('div', {}, [el('small', { text: `${step.dex === 'national' ? '전국도감' : regionOf(db).dexNameKo}에서 만난 포켓몬` }), el('strong', { text: `${step.seen} / ${step.total}` })]),
      ]), step?.dex === 'national' ? note('환상의 포켓몬은 세지 않아요.') : null,
      items.length ? note(`부적은 가방에 넣어 두기만 하면 돼요. ${regionOf(db).nameKo}에서만 효과가 있어요.`) : null);
      paint(res);
      return w;
    },

    hand(rs, p) {
      const done = personState(rs, p) === 'done';
      const w = window_(rs, p, done ? p.afterKo : p.lineKo);
      const ask = () => w.show(el('div', { className: 'pk-ppl-act' }, ['오른손', '왼손'].map((hand, i) => ptButton(hand, {
        tone: 'main', dataset: { pkPeople: i ? 'left' : 'right' }, onClick: () => {
          const res = guessHand(rs, p, LOOK);
          if (!res.ok) return;
          w.say(res.won ? p.wonKo : p.lostKo.replace('{hand}', i ? '오른손' : '왼손'));
          if (!res.won) return;
          // The coin is found: the prize is taken without another guess.
          w.show(takeIt(w, (r) => guessHand(r, p, { rng: () => 0.99 }), ({ items }) => w.show(itemRow(items))));
        },
      }))));
      if (!done) ask();
      return w;
    },

    coins(rs, p) {
      const res = takeCoins(rs, p, LOOK);
      const w = window_(rs, p, res.lineKo);
      if (res.ok) w.show(takeIt(w, (r) => takeCoins(r, p), () => w.show(gotPlate({ pkPeople: 'coins' }, [itemImg(getItem(db, 'coin-case'), 40)], `코인 ${p.coins}개를 받았다!`), note(`가진 코인 ${coinsOf(rs).toLocaleString('ko-KR')}개`))));
      return w;
    },

    shop(rs, p) {
      const w = window_(rs, p, p.lineKo, { money: true });
      w.show(facilityStockList(db, rs, p.stock, {
        notice: w.notice,
        priceOf: p.prices ? (slug) => priceAt(db, p, slug) : undefined,
        onBought: () => {
          w.syncMoney();
          ctx.persist();
          ctx.updateHeader();
        },
      }).listEl);
      return w;
    },

    shards(rs, p) {
      const w = window_(rs, p, meetGiver(rs, p, LOOK).ok ? p.lineKo : guardsLeft(db, rs, p) ? p.waitKo : p.askKo);
      const paint = (got = null) => {
        const have = Number(rs.bag?.['star-piece']) || 0;
        const left = guardsLeft(db, rs, p);
        const swap = (n) => tapOnce(() => {
          const out = tradeShards(rs, n, { db, p });
          if (!out.ok) return;
          w.say(p.askKo);
          paint(out.items);
          ctx.persist();
        });
        w.show(got ? itemRow(got) : null, meetGiver(rs, p, LOOK).ok ? takeIt(w, (r) => meetGiver(r, p), ({ items }) => paint(items), p) : null,
          note(`별의조각 1개 ▶ 빨강·파랑·노랑·초록조각 1개씩 (가진 별의조각 ${have}개)`),
          left ? note(`이곳의 트레이너를 모두 이기면 바꿀 수 있어요 · 남은 트레이너 ${left}명`) : null, el('div', { className: 'pk-ppl-act' }, [
          ptButton('1개 바꾼다', { tone: 'main', disabled: !have || left > 0, dataset: { pkPeople: 'shard' }, onClick: swap(1) }),
          have > 1 && !left ? ptButton(`${have}개 모두 바꾼다`, { dataset: { pkPeople: 'shard-all' }, onClick: swap(have) }) : null,
        ]));
      };
      paint();
      return w;
    },

    trade(rs, p) {
      const done = personState(rs, p) === 'done';
      const w = window_(rs, p, done ? p.afterKo : p.lineKo);
      const paint = (pick = -1) => {
        const mon = rs.party[pick];
        const pair = (a, b) => el('div', { className: 'pk-ppl-row pk-pt-win' }, [a, el('strong', { 'aria-hidden': 'true', text: '▶' }), b]);
        if (!mon) {
          w.show(...tradeOptions(p).map((o) => {
            const want = tradeWantKo(db, p, [o]);
            return pair(o.want ? monBox({ key: o.want, level: 1 }, want, '보낼 포켓몬') : el('div', {}, [itemImg(getItem(db, 'poke-ball'), 40), el('strong', { text: want }), el('small', { text: '보낼 포켓몬' })]),
              monBox({ key: o.give.key, level: 1 }, getSpecies(db, o.give.key).nameKo, '받을 포켓몬'));
          }), facilityPartyPicker(db, rs, { check: (m, idx) => checkTrade(db, rs, p, idx), onPick: paint }));
          return;
        }
        const { give } = tradeFor(p, mon);
        w.show(pair(monBox(mon, monName(db, mon), `Lv.${mon.level}`), monBox({ key: give.key, level: mon.level }, `${give.nickname} (${getSpecies(db, give.key).nameKo})`, `Lv.${mon.level}`)),
          note('교환은 한 번뿐이고, 보낸 포켓몬은 돌아오지 않아요.'),
          el('div', { className: 'pk-ppl-act' }, [
            ptButton('그만두다', { tone: 'quiet', dataset: { pkPeople: 'cancel' }, onClick: () => paint() }),
            ptButton('교환한다', { tone: 'main', dataset: { pkPeople: 'trade' }, onClick: tapOnce(() => {
              const res = tradeWith(db, rs, p, pick);
              if (!res.ok) { w.notice(res.reason, true); return; }
              w.say(p.afterKo);
              w.show(monPlate({ pkPeople: 'traded' }, [monBox(res.mon, res.mon.nickname, `Lv.${res.mon.level}`)], `${withJosa(monName(db, res.gave), '을', '를')} 보내고 ${withJosa(res.mon.nickname, '을', '를')} 받았다!`),
                note(`교환한 포켓몬은 경험치를 1.5배로 받아요.${res.mon.heldItem ? ` ${withJosa(itemNameKo(db, res.mon.heldItem), '을', '를')} 지니고 왔어요.` : ''}`));
              ctx.persist();
            }) }),
          ]));
      };
      if (!done) paint();
      return w;
    },

    press(rs, p) {
      const res = meetPress(db, rs, LOOK);
      const name = res.key ? getSpecies(db, res.key).nameKo : '';
      const w = window_(rs, p, {
        asked: `마침 잘 왔어요! 기사에 쓸 사진이 필요해요. 오늘 안에 ${withJosa(name, '을', '를')} 데려와 줄래요?`,
        wait: `아직이군요. 오늘 안에 ${withJosa(name, '을', '를')} 데려와 주세요. 기다리고 있을게요!`,
        paid: `그래요, 바로 ${name}! 고마워요, 멋진 기사가 되겠어요! 약속한 사례예요.`,
        done: '덕분에 좋은 기사를 썼어요! 내일도 부탁할게요.',
      }[res.state]);
      if (res.key) w.show(el('div', { className: 'pk-ppl-row pk-pt-win', dataset: { pkPeople: 'wanted', pkKey: res.key } }, [monBox({ key: res.key, level: 1 }, name, res.state === 'paid' ? '고마워요!' : '오늘 찾는 포켓몬')]),
        res.ok ? handOver(w, (r) => meetPress(db, r)) : null);
      return { ...w, saves: true };
    },

    level(rs, p) {
      const res = meetLevelMan(rs, p, LOOK);
      const w = window_(rs, p, {
        wait: `오늘은 레벨 ${res.level}의 포켓몬이 보고 싶구나! 딱 그 레벨이어야 한단다. 데려오면 좋은 것을 주마.`,
        paid: `오오, 레벨 ${withJosa(`${res.level}`, '이', '가')} 틀림없구나! 훌륭하다! 약속대로 이걸 주마.`,
        done: '오늘은 아주 만족스러웠단다. 내일은 다른 레벨이 보고 싶어질 게야!',
      }[res.state]);
      if (res.state === 'paid') w.show(el('div', { className: 'pk-ppl-row pk-pt-win' }, [monBox(res.mon, monName(db, res.mon), `Lv.${res.mon.level}`)]), handOver(w, (r) => meetLevelMan(r, p)));
      return { ...w, saves: true };
    },

    lottery(rs, p) {
      const mine = trainerNo(getPlayerName(rs), getPlayerGender(rs));
      const res = drawLottery(rs, mine, LOOK);
      const theirs = res.state === 'won' ? res.mon?.ot?.no : null;
      const w = window_(rs, p, {
        won: `축하합니다! ${res.inBox ? 'PC에 있는' : '함께 있는'} ${monName(db, res.mon || {})}의 번호와 끝 ${res.digits}자리가 맞았어요!`,
        lost: '아쉽지만 맞는 번호가 없었어요. 내일 또 도전해 주세요!',
        done: '복권은 하루에 한 번뿐이에요. 내일 또 도전해 주세요!',
      }[res.state]);
      w.show(el('div', { className: 'pk-ppl-row pk-pt-win' }, [el('div', {}, [el('small', { text: '오늘의 당첨 번호' }), el('strong', { className: 'pk-ppl-no', dataset: { pkPeople: 'lottery' }, text: res.number })]),
        // A Pokémon from a trade carries the number of whoever caught it.
        el('div', {}, [el('small', { text: theirs ? `${monName(db, res.mon)}의 번호` : '내 트레이너 번호' }), el('strong', { className: 'pk-ppl-no is-mine', dataset: { pkPeople: 'mine' }, text: String(theirs || mine).padStart(5, '0') })])]),
        res.ok ? handOver(w, (r) => drawLottery(r, mine)) : note(`끝자리부터 맞은 수 · ${LOTTERY_PRIZES.slice(1).map((slug, i) => `${i + 1}자리\u00a0${itemNameKo(db, slug)}`).join('\u00a0/ ')}`));
      return { ...w, saves: true };
    },

    size(rs, p) {
      const cm = (mm) => `${(mm / 10).toFixed(1)}cm`;
      const name = getSpecies(db, p.key).nameKo;
      const w = window_(rs, p, p.lineKo || `어젯밤 아주 커다란 ${withJosa(name, '을', '를')} 보는 꿈을 꿨어! 꿈에서 본 것보다 큰 ${withJosa(name, '을', '를')} 보여 주지 않을래?`);
      const saidKo = (state, size) => (p.sizeKo?.[state]?.replace('{size}', size) || { bigger: `${size}! 꿈에서 본 것보다 커! 정말 굉장해! 고마움의 표시야!`, same: `${size}… 가장 큰 ${withJosa(name, '과', '와')} 똑같네! 아깝다!`, smaller: `${size}… 흐음, 전에 본 ${withJosa(name, '이', '가')} 더 컸어.` }[state]);
      const paint = (last = null) => w.show(
        last ? el('div', { className: 'pk-ppl-row pk-pt-win', dataset: { pkPeople: `size-${last.state}` } }, [monBox(last.mon, monName(db, last.mon), cm(last.mm))]) : null,
        last?.take || null,
        note(`지금까지 가장 큰 ${name} · ${cm(sizeRecord(rs, p))}`),
        facilityPartyPicker(db, rs, {
          check: (m) => (!m.isEgg && String(m.key) === p.key ? { ok: true, label: '보여 준다' } : { ok: false, label: m.isEgg ? '알이에요' : `${withJosa(name, '이', '가')} 아니에요` }),
          onPick: (idx) => {
            const res = measure(rs, p, idx, LOOK);
            if (!res.ok) { w.notice(res.reason, true); return; }
            w.say(saidKo(res.state, cm(res.mm)));
            paint({ ...res, take: res.state === 'bigger' ? takeIt(w, (r) => measure(r, p, idx), (won) => paint({ ...won, take: itemRow(won.items) })) : null });
          },
        }),
      );
      paint();
      return w;
    },

    julia(rs, p) {
      const today = new Date();
      const done = personState(rs, p, peopleStamp(today)) === 'done';
      const w = window_(rs, p, done ? '오늘 이야기 정말 재미있었어! 내일도 들려줄 거지?' : `남편은 먼바다에 나간 뱃사람이라 하루가 참 길어. ${JULIA_KO[today.getDay()]}`);
      const paint = () => w.show(note(`${WEEKDAY[today.getDay()]}요일의 이야기를 함께 들려줄 포켓몬을 골라 주세요.`), facilityPartyPicker(db, rs, {
        check: (m) => (m.isEgg ? { ok: false, label: '알이에요' } : { ok: true, label: '이야기한다' }),
        onPick: (idx) => {
          const res = giveJuliaRibbon(rs, p, idx, { now: today });
          if (!res.ok) { w.notice(res.reason, true); return; }
          w.say('정말 멋진 이야기야! 고마워. 이걸 그 포켓몬에게 달아 줘!');
          showRibbon(w, res.mon, res.ribbon);
        },
      }));
      if (!done) paint();
      return w;
    },

    footstep(rs, p) {
      const w = window_(rs, p, '나는 발자국을 보면 포켓몬의 마음을 알 수 있다네! 어디, 자네 포켓몬을 한 마리 걷게 해 보게.');
      const paint = () => w.show(facilityPartyPicker(db, rs, {
        check: (m) => (m.isEgg ? { ok: false, label: '알이에요' } : { ok: true, label: '걷게 한다' }),
        onPick: (idx) => {
          const res = readFootstep(rs, idx);
          if (!res.ok) { w.notice(res.reason, true); return; }
          const name = monName(db, res.mon);
          w.say(res.ribbon ? `${name}의 발자국에서 깊은 믿음이 느껴지는군! 이런 발자국은 처음 보네. 이 리본을 달아 주게!` : `흠흠… ${withJosa(name, '은', '는')} 이렇게 말하고 있다네.`);
          if (res.ribbon) showRibbon(w, res.mon, res.ribbon);
          else {
            w.show(el('div', { className: 'pk-ppl-row pk-pt-win', dataset: { pkPeople: `bond-${res.bond}` } }, [monBox(res.mon, name), el('strong', { text: BOND_KO[res.bond] })]),
              el('div', { className: 'pk-ppl-act' }, [ptButton('다른 포켓몬', { dataset: { pkPeople: 'again' }, onClick: paint })]));
          }
        },
      }));
      paint();
      return w;
    },
  };
  KINDS.bond = (rs, p) => {
    const mon = rs.party.find((m) => m && !m.isEgg);
    const name = mon ? monName(db, mon) : '';
    const step = bondStep(mon);
    const w = window_(rs, p, mon ? `어머, 맨 앞에 있는 ${name}! 어디 보자… ${FOND_KO[step]}` : '포켓몬과 함께 다시 와 줘!');
    if (mon) w.show(el('div', { className: 'pk-ppl-row pk-pt-win', dataset: { pkPeople: `fond-${step}` } }, [monBox(mon, name, `Lv.${mon.level}`)]));
    return w;
  };
  KINDS.daily = KINDS.gift;

  function showRibbon(w, mon, ribbon) {
    w.show(monPlate({ pkPeople: 'ribbon', pkRibbon: ribbon.id }, [
      monBox(mon, monName(db, mon)),
      el('div', {}, [el('i', { className: 'pk-ribbon', 'aria-hidden': 'true', style: { backgroundPosition: `${-48 * RIBBONS.findIndex((r) => r.id === ribbon.id)}px 0` } }), el('strong', { text: ribbon.nameKo })]),
    ], `${withJosa(monName(db, mon), '은', '는')} ${withJosa(ribbon.nameKo, '을', '를')} 받았다!`));
    ctx.persist();
  }

  /* ------------------------------------------------------------------ choosing whom */

  function talk(p) {
    ensureStyle();
    const w = KINDS[p.kind](ctx.rs(), p);
    ctx.openModal(w.backdrop);
    if (w.saves) ctx.persist();
  }

  return {
    kind: ID,
    facilities: [ID],
    quick(rs) {
      const here = placeHere(rs);
      const people = here ? peopleAt(db, rs, here.id) : [];
      if (!people.length || !(rs.party || []).length) return [];
      const fresh = people.filter((p) => stateNow(rs, p) === 'new').length;
      return [{ id: ID, label: `${here.town ? '주민 만나기' : '사람 만나기'}${fresh ? ` · 새 이야기 ${fresh}` : ''}`, sub: people.map((p) => p.nameKo).join(' · ') }];
    },
    open() {
      if (ctx.isBusy()) return;
      const rs = ctx.rs();
      const here = placeHere(rs);
      const people = here ? peopleAt(db, rs, here.id) : [];
      if (!people.length) return;
      ctx.openModal(facPeople(people.map((p) => {
        const state = stateNow(rs, p);
        return { id: p.id, sprite: p.sprite, nameKo: p.nameKo, placeKo: p.placeKo, noteKo: STATE_KO[state], fresh: state === 'new' };
      }), {
        title: '누구를 만날까요?',
        onClose: ctx.closeModal,
        onPick: (id) => {
          ctx.closeModal();
          talk(people.find((p) => p.id === id));
        },
      }));
    },
  };
}
