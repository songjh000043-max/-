/**
 * Changing the form of a Pokémon with a tool of the bag (`formChange` in `features`): the mirror, the splicers and the four drives. One window:
 * as it is now beside what it will be, and what that does to its numbers. Rules live in engine/form_change.mjs.
 */
import { canFuse, canUnfuse, dragonIn, formTargets, formToolOf, formsOf, fuse, partnerFor, statsAs, unfuse, useRevealGlass } from '../engine/form_change.mjs';
import { withJosa } from '../engine/josa.mjs';
import { PARTY_CAPACITY, giveHeldItem } from '../engine/state.mjs';
import { STAT_FULL_KO, STAT_META, el, getItem, getSpecies, itemImg, monName, monSprite, tapOnce } from './menu_kit.mjs';
import { ptButton, ptSay, ptType } from './pt_kit.mjs';
import { facilityPage, pageActs } from './town_services.mjs';

const TITLE = '모습 바꾸기';
const R = '.game-host[data-game="pokemon"]';
const CSS = `
${R} .pk-form-picks { display: flex; flex-wrap: wrap; gap: 6px; }
${R} .pk-form-picks > .pk-pt-btn { flex: 1 1 108px; display: flex; align-items: center; justify-content: center; gap: 4px; min-width: 0; min-height: 44px; padding: 2px 6px; font-size: 13px; word-break: keep-all; }
${R} .pk-form-picks img { flex: none; image-rendering: pixelated; }
${R} .pk-form-picks > [aria-pressed="true"] { outline: 2px solid #f8d030; outline-offset: -4px; }
${R} .pk-form-body { display: grid; gap: 8px; min-width: 0; }
${R} .pk-form-pair { display: grid; grid-template-columns: 1fr 20px 1fr; align-items: center; margin: 0; padding: 6px 4px; border: 2px solid #acbdc5; background: #fff; color: #283038; }
${R} .pk-form-pair > i { font-style: normal; text-align: center; }
${R} .pk-form-pic { display: grid; justify-items: center; gap: 3px; min-width: 0; margin: 0; font-size: 13px; text-align: center; word-break: keep-all; }
${R} .pk-form-pic img { width: 96px; height: 96px; image-rendering: pixelated; }
${R} .pk-form-pic > span { display: flex; flex-wrap: wrap; justify-content: center; gap: 3px; min-height: 18px; }
${R} .pk-form-stats { display: grid; align-content: center; padding: 4px 10px; border: 2px solid #acbdc5; background: #fff; color: #283038; font-size: 13px; }
${R} .pk-form-stats > div { display: grid; grid-template-columns: 1fr 34px 16px 34px 48px; align-items: center; min-height: 22px; text-align: right; font-variant-numeric: tabular-nums; }
${R} .pk-form-stats span:first-child { text-align: left; }
${R} .pk-form-stats b { font-weight: 700; }
${R} .pk-form-stats .is-up { color: #b3261e; }
${R} .pk-form-stats .is-down { color: #1f5fbf; }
@container pk-modal (min-width: 560px) { ${R} .pk-form-body { grid-template-columns: 1fr 1fr; } }
`;
function ensureStyles() {
  if (document.getElementById('pk-form-style')) return;
  document.head.appendChild(el('style', { id: 'pk-form-style', text: CSS }));
}

const IN_BATTLE = '배틀이 끝난 뒤에 할 수 있어요.';

export function createFormChangeFeature(ctx) {
  ensureStyles();
  const { db } = ctx;
  const say = (text) => ptSay(text, { dataset: { pkFormSay: '1' }, 'aria-live': 'polite' });
  const formKo = (key) => getSpecies(db, key)?.formKo || getSpecies(db, key)?.nameKo || '';
  const holds = (slug) => ctx.devOn() || ctx.rs().bag?.[slug] > 0;

  /** `slug` = the tool, `uid` = the Pokémon it is for (none: the first one it works on), `back` = the menu the window was opened from. */
  function open(slug, { uid = null, back = '' } = {}) {
    const kind = formToolOf(db, slug);
    if (!kind || ctx.isBusy()) return;
    const live = ctx.rs().activeBattle;
    if (live && !live.outcome) {
      ctx.toast(IN_BATTLE);
      return;
    }
    let who = uid; // the Pokémon looked at
    let want = kind === 'drive' ? slug : ''; // the form or the drive looked at
    let asking = false; // the merging is asked about once more
    let told = '';
    let changed = false;
    const close = () => {
      ctx.closeModal();
      if (changed && !ctx.isBusy()) ctx.renderCurrentView({ instant: true });
    };
    const page = facilityPage(ctx, { name: 'form-change', title: TITLE, subtitle: getItem(db, slug)?.nameKo || '', size: 'pk-modal-md', view, onClose: close });
    const leave = () => ptButton(back ? '돌아간다' : '그만두다', { dataset: { pkFormGo: 'leave' }, onClick: () => (back ? ctx.openMenu(back) : close()) });

    function view() {
      const rs = ctx.rs();
      const all = formTargets(db, rs, slug);
      const mon = all.find((m) => m.uid === who) || all[0];
      if (!mon) return ['none', [say('이 도구를 쓸 포켓몬을 데리고 있지 않아요.'), el('p', { className: 'pk-fx-note', text: getItem(db, slug)?.effectKo || '' }), pageActs(leave())]];
      who = mon.uid;
      const plan = kind === 'drive' ? drivePlan(rs, mon) : formPlan(rs, mon);
      const line = asking ? plan.ask : told || plan.why || plan.line;
      return [`${kind}:${asking}`, [
        all.length > 1 ? picks('누구의 모습을 바꿀까요?', all.map((m) => [m.uid, monName(db, m), monSprite(db, { ...m, shiny: false }, 'box', 32), m === mon]), (id) => {
          who = id;
          if (kind !== 'drive') want = '';
        }) : null,
        plan.choices ? picks('어떤 모습으로 바꿀까요?', plan.choices, (id) => { want = id; }) : null,
        say(line),
        el('div', { className: 'pk-form-body' }, [
          el('div', { className: 'pk-form-pair' }, [picture(mon, plan.now), el('i', { 'aria-hidden': 'true', text: '▶' }), picture(plan.next, plan.then)]),
          plan.stats ? statRows(mon, plan.next.key) : el('p', { className: 'pk-form-stats', text: plan.noteKo }),
        ]),
        asking ? pageActs(
          ptButton('예', { tone: 'main', dataset: { pkFormGo: 'yes' }, onClick: tapOnce(() => turn(plan)) }),
          ptButton('아니요', { dataset: { pkFormGo: 'no' }, onClick: () => { asking = false; page.paint(); } }),
        ) : pageActs(
          // Never hidden: a press on what cannot be done says why.
          ptButton(plan.go, { tone: 'main', 'aria-disabled': plan.why ? 'true' : null, dataset: { pkFormGo: 'turn' }, onClick: tapOnce(() => (plan.why ? page.notice(plan.why, true) : plan.ask ? askFirst() : turn(plan))) }),
          leave(),
        ),
      ]];
    }

    function askFirst() {
      asking = true;
      told = '';
      page.paint();
    }

    const picks = (label, rows, onPick) => el('div', { className: 'pk-form-picks', role: 'group', 'aria-label': label }, rows.map(([id, text, icon, on, off]) => ptButton(text, {
      'aria-pressed': String(Boolean(on)),
      disabled: Boolean(off),
      dataset: { pkFormPick: id },
      onClick: () => {
        onPick(id);
        asking = false;
        told = '';
        page.paint();
        page.content.querySelector(`[data-pk-form-pick="${id}"]`)?.focus({ preventScroll: true });
      },
    }, [icon || null, el('span', { text })])));

    /** The mirror and the splicers: `next` is only drawn, nothing is changed by looking. */
    function formPlan(rs, mon) {
      const others = formsOf(db, mon).slice(1);
      const to = others.find((f) => f.key === want) || others.find((f) => partnerFor(rs, f.key)) || others[0];
      want = to.key;
      const plan = {
        next: { ...mon, key: to.key },
        now: [formKo(mon.key), getSpecies(db, mon.key).types],
        then: [formKo(to.key), getSpecies(db, to.key).types],
        stats: true,
        choices: others.length > 1 ? others.map((f) => [f.key, formKo(f.key), null, f === to]) : null,
        why: to.why,
        line: `${withJosa(monName(db, mon), '을', '를')} ${withJosa(formKo(to.key), '으로', '로')} 바꿀 수 있어요.`,
      };
      if (kind === 'mirror') return { ...plan, go: '모습을 바꾼다', run: () => useRevealGlass(db, rs, mon) };
      if (dragonIn(mon.key)) {
        return {
          ...plan,
          go: '나눈다',
          why: rs.party.length >= PARTY_CAPACITY ? '파티에 한 자리가 필요해요' : canUnfuse(db, rs, mon).why,
          line: `${withJosa(getSpecies(db, dragonIn(mon.key)).nameKo, '과', '와')} 나눌 수 있어요.`,
          run: () => unfuse(db, rs, mon),
        };
      }
      const partner = partnerFor(rs, to.key);
      const otherKo = partner ? monName(db, partner) : getSpecies(db, dragonIn(to.key)).nameKo;
      return {
        ...plan,
        go: '합친다',
        why: partner ? canFuse(db, rs, mon, partner).why : `${withJosa(otherKo, '을', '를')} 데리고 있어야 해요`,
        line: `${withJosa(otherKo, '과', '와')} 합칠 수 있어요.`,
        ask: `${withJosa(monName(db, mon), '과', '와')} ${withJosa(otherKo, '을', '를')} 합칠까요?`,
        run: () => fuse(db, rs, mon, partner),
      };
    }

    /** The drives: only the picture and the type of one move change. What was held goes back to the bag. */
    function drivePlan(rs, mon) {
      const typeOf = (id) => getItem(db, id)?.numbers?.techno_blast_type || 'normal';
      const drives = Object.values(db.items).filter((item) => formToolOf(db, item.slug) === 'drive');
      const held = getItem(db, mon.heldItem);
      const item = getItem(db, want);
      const worn = mon.heldItem === want;
      return {
        next: { ...mon, heldItem: want },
        now: [held?.nameKo || '지닌 도구 없음', [typeOf(mon.heldItem)]],
        then: [item.nameKo, [typeOf(want)]],
        noteKo: `테크노버스터의 타입이 함께 바뀌어요.${held && !worn ? ` 지니고 있는 ${withJosa(held.nameKo, '은', '는')} 가방으로 돌아가요.` : ''}`,
        choices: drives.map((d) => [d.slug, d.nameKo, itemImg(d, 24), d.slug === want, !holds(d.slug) && d.slug !== mon.heldItem]),
        why: worn ? '이미 지니고 있어요' : '',
        line: `${monName(db, mon)}에게 ${withJosa(item.nameKo, '을', '를')} 지니게 할 수 있어요.`,
        go: '지니게 한다',
        run: () => {
          const res = giveHeldItem(rs, { area: 'party', idx: rs.party.indexOf(mon) }, want, { devMode: ctx.devOn(), item });
          return res.ok ? { ok: true, msg: `${monName(db, mon)}에게 ${withJosa(item.nameKo, '을', '를')} 건네줬어요.` } : { ok: false, msg: res.reason };
        },
      };
    }

    async function turn(plan) {
      const res = plan.run();
      asking = false;
      if (!res.ok) {
        page.paint();
        page.notice(res.msg, true);
        return;
      }
      changed = true;
      told = res.msg;
      if (kind !== 'drive') want = '';
      ctx.rs().recentItem = kind === 'drive' ? want : slug;
      await ctx.persist(); // kept before it is told
      ctx.updateHeader();
      if (page.isOpen()) page.paint();
    }

    page.open();
  }

  const picture = (mon, [name, types]) => el('figure', { className: 'pk-form-pic' }, [
    monSprite(db, mon, 'front', 96), el('strong', { text: name }), el('span', {}, types.map((t) => ptType(db, t))),
  ]);

  const statRows = (mon, toKey) => {
    const [was, will] = [statsAs(db, mon, mon.key), statsAs(db, mon, toKey)];
    return el('div', { className: 'pk-form-stats' }, STAT_META.map(([key]) => {
      const more = will[key] - was[key];
      return el('div', { dataset: { pkFormStat: key } }, [
        el('span', { text: STAT_FULL_KO[key] }), el('span', { text: String(was[key]) }), el('span', { 'aria-hidden': 'true', text: '→' }), el('b', { text: String(will[key]) }),
        el('span', { className: more > 0 ? 'is-up' : more < 0 ? 'is-down' : '', text: more ? `${more > 0 ? '▲' : '▼'} ${Math.abs(more)}` : '그대로' }),
      ]);
    }));
  };

  return { kind: 'formChange', open, takes: (slug) => Boolean(formToolOf(db, slug)) };
}
