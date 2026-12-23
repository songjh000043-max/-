/** Battle Zone roads: the Meister's house (Route 226), the ultimate-move house (Route 228), the white stone (Route 224) and the sandstorm on the stage (facility contract: `features` in main.mjs). */
import {
  checkMeisterTrade, checkUltimate, claimMeisterGift, MEISTER_TRADE, nextDexTargets, teachUltimate, tradeWithMeister,
} from '../engine/battlezone.mjs';
import { withJosa } from '../engine/josa.mjs';
import { getLegendLeads, getStage, travelToLead } from '../engine/story.mjs';
import { getTrainerSprite } from './assets.mjs';
import { habitatLines } from './habitats.mjs';
import { el, facilityPartyPicker, facilityShell, itemImg, monName, monSprite, renderMoveLearnModal } from './menus.mjs';

const HOUSES = {
  bz_route_226: { id: 'meister', label: '마이스터의 집', sub: '도감 이야기' },
  bz_route_228: { id: 'ultimate_tutor', label: '궁극기 전수자의 집', sub: '궁극 기술' },
  bz_route_224: { id: 'white_stone', label: '하얀 바위', sub: '살펴보기' },
};

function ensureStyles() {
  if (document.getElementById('pk-battlezone-style')) return;
  const root = '.game-host[data-game="pokemon"]';
  const style = document.createElement('style');
  style.id = 'pk-battlezone-style';
  style.textContent = `
${root} .pk-controls-slot .pk-gate-btn .pk-gate-sub { font-size: 11px; }
${root} .pk-controls-slot .pk-facility-grid .pk-facility-btn.is-feature { grid-column: 1 / -1; min-height: 56px; padding: 8px 14px; }
${root} .pk-facility-btn.is-feature strong { font-size: 15px; }
${root} .pk-facility-btn.is-feature small { font-size: 12px; color: inherit; opacity: .8; }
${root} .pk-road-strip .pk-facility-chip:is([data-pk-facility="meister"], [data-pk-facility="ultimate_tutor"], [data-pk-facility="white_stone"]) { min-height: 40px; padding: 4px 14px; font-size: 13px; }
${root} .pk-bz-block { display: flex; flex-direction: column; gap: 8px; min-width: 0; }
${root} .pk-bz-title { font-size: 13px; font-weight: 700; }
${root} .pk-bz-row { display: flex; align-items: center; gap: 10px; min-width: 0; padding: 8px 12px; border: 1px solid var(--line); border-radius: 14px; background: var(--surface); }
${root} .pk-bz-row > div { flex: 1 1 0; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
${root} .pk-bz-row strong { font-size: 13px; }
${root} .pk-bz-row span { font-size: 12px; line-height: 1.4; color: var(--muted); word-break: keep-all; overflow-wrap: anywhere; }
${root} .pk-bz-swap { display: grid; grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr); align-items: center; gap: 8px; padding: 12px; border-radius: 14px; background: var(--sub); text-align: center; }
${root} .pk-bz-swap > div { display: flex; flex-direction: column; align-items: center; gap: 2px; min-width: 0; font-size: 13px; }
${root} .pk-bz-swap span { font-size: 12px; color: var(--muted); }
${root} .pk-bz-actions { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
${root} .pk-bz-actions .pk-btn, ${root} .pk-bz-block > .pk-btn { min-height: 44px; }
${root} .pk-bz-sand { position: absolute; inset: 0; z-index: 6; overflow: hidden; pointer-events: none; background: rgba(214, 172, 100, .14); }
${root} .pk-bz-sand i { position: absolute; inset: 0 0 0 -256px; opacity: .75; background: var(--pk-bz-grain) 0 0 / 256px 128px; image-rendering: pixelated; will-change: transform; animation: pk-bz-sand 1.5s linear infinite; }
${root} .pk-bz-sand i + i { opacity: .45; background-position: 90px 60px; animation-duration: 2.6s; }
@keyframes pk-bz-sand { to { transform: translate3d(256px, 0, 0); } }
@media (prefers-reduced-motion: reduce) { ${root} .pk-bz-sand { display: none; } }
`;
  document.head.appendChild(style);
}

let grainUrl = '';
/** One 256×128 tile of wind-blown grains, drawn once (the layer only slides, so nothing is repainted). */
function sandGrain() {
  if (grainUrl) return grainUrl;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const x = c.getContext('2d');
  const colors = ['#fff2cf', '#e8c98a', '#d7ac62'];
  for (let i = 0; i < 90; i += 1) {
    x.fillStyle = colors[i % 3];
    x.fillRect((i * 97) % 244, (i * 53 + (i % 7) * 11) % 126, 2 + ((i * 5) % 9), i % 4 ? 1 : 2);
  }
  grainUrl = c.toDataURL('image/png');
  return grainUrl;
}

function stillMotion() {
  if (window.__pkFastAnim) return true;
  try {
    return Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches);
  } catch {
    return false;
  }
}

export function createBattlezoneFeature(ctx) {
  ensureStyles();
  const { db } = ctx;

  /** A facility modal with its own resident on the card. */
  function house(rs, opts, [sprite, nameKo]) {
    const shell = facilityShell(rs, { size: 'pk-modal-md', onClose: ctx.closeModal, ...opts });
    const img = shell.panel.querySelector('.pk-fac-npc-img');
    if (sprite) Object.assign(img, { src: getTrainerSprite(sprite), alt: nameKo });
    else img.remove();
    shell.panel.querySelector('.pk-fac-npc-text > span').textContent = nameKo;
    shell.panel.querySelector('.pk-fac-money').remove(); // nothing here costs money
    return shell;
  }

  function openMeister() {
    const rs = ctx.rs();
    const gift = claimMeisterGift(rs);
    const shell = house(rs, {
      name: 'meister',
      title: '마이스터의 집',
      subtitle: '226번수로',
      line: gift.length
        ? 'Willkommen! 먼 길을 왔으니 선물부터 받게나.'
        : 'Willkommen! 도감에 관해서라면 뭐든 물어보게.',
    }, ['trainers/gentleman.png', '마이스터']);
    let pick = -1;

    function paint() {
      const targets = nextDexTargets(db, rs, (key) => habitatLines(db, rs, key));
      const parts = [el('section', { className: 'pk-bz-block' }, [
        el('span', { className: 'pk-bz-title', text: '다음에 노려 볼 포켓몬' }),
        ...(targets.length ? targets.map((t) => el('div', { className: 'pk-bz-row', dataset: { pkBzTarget: t.key } }, [
          monSprite(db, { key: t.key, level: 1 }, 'box', 40),
          el('div', {}, [el('strong', { text: t.nameKo }), el('span', { text: t.line })]),
        ])) : [el('div', { className: 'pk-bz-row' }, [el('div', {}, [el('strong', { text: '도감을 모두 채웠군! 정말 훌륭하네.' })])])]),
      ])];

      const trade = el('section', { className: 'pk-bz-block' }, [el('span', { className: 'pk-bz-title', text: '포켓몬 교환' })]);
      const mon = rs.party[pick];
      const wants = MEISTER_TRADE.take.map((key) => db.pokedex.species[key].nameKo).join(' · ');
      if (rs.battlezone.meisterTrade) {
        trade.append(el('div', { className: 'pk-bz-row', dataset: { pkBz: 'traded' } }, [
          monSprite(db, { key: MEISTER_TRADE.give, level: 1 }, 'box', 40),
          el('div', {}, [el('strong', { text: '교환을 마쳤어요' }), el('span', { text: `${withJosa(MEISTER_TRADE.nickname, '을', '를')} 잘 부탁하네!` })]),
        ]));
      } else if (mon) {
        const side = (m, name) => el('div', {}, [monSprite(db, m, 'box', 48), el('strong', { text: name }), el('span', { text: `Lv.${mon.level}` })]);
        trade.append(
          el('div', { className: 'pk-bz-swap', dataset: { pkBz: 'confirm' } }, [
            side(mon, monName(db, mon)), el('strong', { text: '↔' }),
            side({ key: MEISTER_TRADE.give, level: mon.level }, `${MEISTER_TRADE.nickname} (잉어킹)`),
          ]),
          el('span', { className: 'pk-xs pk-muted', text: '교환은 한 번뿐이고, 보낸 포켓몬은 돌아오지 않아요.' }),
          el('div', { className: 'pk-bz-actions' }, [
            el('button', { type: 'button', className: 'pk-btn', dataset: { pkBz: 'cancel' }, text: '그만두기', onClick: () => { pick = -1; paint(); } }),
            el('button', { type: 'button', className: 'pk-btn pk-btn-primary', dataset: { pkBz: 'trade' }, text: '교환하기', onClick: doTrade }),
          ]),
        );
      } else {
        trade.append(
          el('span', { className: 'pk-xs pk-muted', text: `${wants} 중 한 마리를 특별한 잉어킹과 바꿔 줘요. (한 번만)` }),
          facilityPartyPicker(db, rs, {
            check: (m, idx) => checkMeisterTrade(rs, idx),
            onPick: (idx) => { pick = idx; paint(); },
          }),
        );
      }
      shell.content.replaceChildren(...parts, trade);
    }

    function doTrade() {
      const res = tradeWithMeister(db, rs, pick);
      pick = -1;
      if (!res.ok) shell.notice(res.reason, true);
      else {
        const line = `${withJosa(monName(db, res.gave), '을', '를')} 보내고 ${withJosa(res.mon.nickname, '을', '를')} 받았다!`;
        shell.say('이 아이는 내 고향에서 온 잉어킹이라네. 힘이 남다르지!');
        shell.notice(line);
        ctx.persist();
      }
      paint();
    }

    paint();
    ctx.openModal(shell.backdrop);
    if (gift.length) {
      shell.notice(`${withJosa(gift.map((g) => `${db.items[g.slug].nameKo} ${g.qty}개`).join(', '), '을', '를')} 받았다!`);
      ctx.persist();
    }
  }

  function openTutor(said = '') {
    const rs = ctx.rs();
    const shell = house(rs, {
      name: 'ultimate-tutor',
      title: '궁극기 전수자의 집',
      subtitle: '228번도로',
      line: said || '첫 파트너를 끝까지 키워 냈다면, 궁극의 기술을 그냥 가르쳐 주마.',
    }, ['trainers/veteran.png', '궁극기 전수자']);

    const teach = (idx, replaceIdx = null) => {
      const mon = ctx.rs().party[idx];
      const res = teachUltimate(db, mon, replaceIdx);
      if (res.needsReplace) {
        ctx.openModal(renderMoveLearnModal(db, mon, res.move, {
          onReplace: (slot) => teach(idx, slot),
          onSkip: () => openTutor('마음이 바뀌면 언제든 다시 오너라.'),
        }));
        return;
      }
      if (!res.ok) {
        shell.notice(res.reason, true);
        return;
      }
      ctx.persist();
      openTutor(res.msg);
    };

    const able = rs.party.some((m) => checkUltimate(db, m).ok);
    shell.content.append(
      el('span', { className: 'pk-xs pk-muted', text: '위력 150의 강력한 기술이지만, 쓴 다음 턴에는 움직일 수 없어요.' }),
      facilityPartyPicker(db, rs, { check: (m) => checkUltimate(db, m), onPick: (idx) => teach(idx) }),
    );
    if (!able) {
      shell.content.append(el('span', { className: 'pk-xs pk-muted', dataset: { pkBz: 'tutor-hint' }, text: '토대부기·초염몽·엠페르트를 파티에 넣어 오면 배울 수 있어요.' }));
    }
    ctx.openModal(shell.backdrop);
  }

  function openStone() {
    const rs = ctx.rs();
    const lead = getLegendLeads(db, ctx.world(), rs, ctx.devOn()).find((l) => l.stageId === 'pg_shaymin');
    const open = lead?.state === 'open';
    const line = open ? '하얀 바위가 은은하게 빛난다. 이름을 적을 수 있을 것 같다.'
      : lead ? '아무것도 적혀 있지 않은 하얀 바위가다.'
        : '하얀 바위 둘레에 작은 꽃이 피어 있다. 꽃의 낙원이 떠오른다.';
    const shell = house(rs, { name: 'white-stone', title: '하얀 바위', subtitle: '224번도로', line, size: 'pk-modal-sm' }, ['', '하얀 바위']);
    if (open) {
      const letter = db.items['oaks-letter'];
      shell.content.append(el('div', { className: 'pk-bz-block' }, [
        letter && rs.bag?.['oaks-letter'] > 0
          ? el('div', { className: 'pk-bz-row' }, [itemImg(letter, 32), el('div', {}, [el('strong', { text: letter.nameKo }), el('span', { text: '편지에 적힌 곳이 바로 여기예요.' })])]) : null,
        el('button', {
          type: 'button', className: 'pk-btn pk-btn-primary', dataset: { pkBz: 'stone-go' }, text: '이름 적어 보기',
          onClick: async () => {
            if (ctx.isBusy()) return;
            const res = travelToLead(db, ctx.world(), rs, 'pg_shaymin', ctx.devOn());
            if (!res.ok) {
              shell.notice(res.reason, true);
              return;
            }
            ctx.closeModal();
            await ctx.persist();
            ctx.renderCurrentView();
          },
        }),
      ].filter(Boolean)));
    } else if (lead) {
      shell.content.append(el('span', { className: 'pk-small pk-muted', dataset: { pkBz: 'stone-lock' }, text: lead.lockReasonKo }));
    }
    ctx.openModal(shell.backdrop);
  }

  return {
    kind: 'battlezone',
    facilities: ['meister', 'ultimate_tutor', 'white_stone'],
    quick(rs) {
      const house = rs.currentFlyId ? null : HOUSES[rs.stageId];
      return house ? [house] : [];
    },
    open(id) {
      if (ctx.isBusy()) return;
      if (id === 'meister') openMeister();
      else if (id === 'ultimate_tutor') openTutor();
      else openStone();
    },
    /** Every redraw: the desert road's sand blows over its scene, and over its battles while the sandstorm is on. */
    onView(rs) {
      const stage = ctx.stageUI.stageEl;
      const live = rs.activeBattle && !rs.activeBattle.outcome ? rs.activeBattle : null;
      const here = getStage(db, rs.stageId)?.weather === 'sandstorm' && !rs.currentFlyId;
      const on = here && (!live || live.weather === 'sand') && !stillMotion();
      const layer = stage.querySelector(':scope > .pk-bz-sand');
      if (!on) layer?.remove();
      else if (!layer) {
        const node = el('div', { className: 'pk-bz-sand', 'aria-hidden': 'true' }, [el('i'), el('i')]);
        node.style.setProperty('--pk-bz-grain', `url(${sandGrain()})`);
        stage.appendChild(node);
      }
    },
  };
}
