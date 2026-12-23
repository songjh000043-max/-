import { test, expect } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.goto(`http://127.0.0.1:${process.env.PK_PORT || '4173'}/v2/games/pokemon/data/rules.json`);
  await page.evaluate(async () => {
    const { createBattle, stepBattle, computeDamage } = await import('../engine/battle.mjs');
    const { createMon } = await import('../engine/pokemon.mjs');
    const db = Object.fromEntries(await Promise.all(['moves', 'rules', 'pokedex', 'items', 'abilities'].map(async k =>
      [k, await (await fetch(k + '.json')).json()])));
    Math.random = () => 0.5;
    window.fight = (moves, foe = 'splash', key = '133', enemyKey = '143') => {
      const make = (key, moves) => createMon(db, key, 50, { moves, ability: null, shiny: false });
      const rs = { party: [make(key, moves), make('390', ['tackle'])], bag: { 'master-ball': 1 } };
      const b = createBattle(db, { kind: 'wild', wildMon: make(enemyKey, [foe]), regionState: rs });
      const p = b.playerSide, e = b.enemySide;
      const a = p.team[0], d = e.team[0];
      a.stats.spe = 200;
      d.stats.spe = 50;
      const act = action => stepBattle(db, b, action, rs);
      const move = (moveIdx = 0) => act({ type: 'move', moveIdx });
      const damage = slug => computeDamage(db, b, 'player', db.moves[slug], { fixedRandom: 1 }).damage;
      return { b, a, d, p, e, rs, act, move, damage };
    };
  });
});

test('Battle fields: duration, turn order, grounded effects, Gravity and stat swaps', async ({ page }) => {
  const checks = await page.evaluate(() => {
    const f = fight(['trick-room', 'tackle', 'wonder-room', 'power-trick']);
    const order = result => result.events.find(ev => ev.type === 'move').side;
    f.move();
    const reversed = order(f.move(1));
    f.move();
    const normal = order(f.move(1));
    f.a.stats.atk = 40; f.a.stats.def = 120;
    f.d.stats.def = 100; f.d.stats.spd = 50;
    const base = f.damage('tackle');
    f.move(2);
    const room = f.damage('tackle');
    f.move(3);
    const swapped = f.damage('tackle');
    f.move(3);
    const restored = f.damage('tackle');
    const g = fight(['gravity', 'fly', 'tackle'], 'growl', '133', '398');
    g.d.ability = 'levitate';
    const airborne = g.damage('earthquake');
    g.move();
    const grounded = g.damage('earthquake');
    const blocked = g.move(1);
    const t = fight(['grassy-terrain', 'growl'], 'splash');
    t.a.hp -= 60;
    const start = t.a.hp, quake = t.damage('earthquake'), grass = t.damage('razor-leaf');
    t.move();
    const grassBoost = t.damage('razor-leaf') > grass && t.damage('earthquake') < quake;
    for (let n = 0; n < 4; n++) t.move(1);
    const healed = t.a.hp - start === 5 * Math.floor(t.a.maxHp / 16);
    const m = fight(['misty-terrain'], 'toxic');
    const dragon = m.damage('dragon-pulse');
    m.move();
    const l = fight(['electric-terrain'], 'hypnosis');
    const electric = l.damage('thunderbolt');
    l.move();
    return {
      reversed, normal, swaps: base < room && room < swapped && restored === room,
      gravity: airborne === 0 && grounded > 0 && blocked.turnCost === 0 && blocked.events[0].invalid,
      grassBoost, healed, expired: !t.b.terrain && t.damage('earthquake') === quake,
      mist: !m.a.status && m.damage('dragon-pulse') < dragon,
      electric: !l.a.status && l.damage('thunderbolt') > electric,
    };
  });
  expect(checks).toEqual({ reversed: 'enemy', normal: 'player', swaps: true, gravity: true,
    grassBoost: true, healed: true, expired: true, mist: true, electric: true });
});

test('Battle support: sacrificial healing, item reuse, curing, boosts and reflection', async ({ page }) => {
  const checks = await page.evaluate(() => {
    const wishes = ['healing-wish', 'lunar-dance'].map(slug => {
      const f = fight([slug]);
      const sub = f.p.team[1];
      sub.hp = 1; sub.status = 'brn'; sub.moves[0].pp = 1;
      const cost = f.move().turnCost;
      const forced = f.b.forcedSwitch;
      const switched = f.act({ type: 'switch', partyIdx: 1 });
      return cost === 1 && forced && switched.turnCost === 0 && sub.hp === sub.maxHp && !sub.status
        && sub.moves[0].pp === (slug === 'lunar-dance' ? sub.moves[0].maxPp : 1);
    });
    const f = fight(['take-heart', 'lunar-blessing', 'flower-shield', 'magnetic-flux'], 'splash', '387');
    f.a.status = 'psn';
    f.move();
    const heart = !f.a.status && f.p.stages.spa === 1 && f.p.stages.spd === 1;
    f.a.status = 'brn'; f.a.hp = 10;
    f.move(1);
    const blessing = !f.a.status && f.a.hp === 10 + Math.round(f.a.maxHp / 4);
    f.move(2);
    f.a.ability = 'plus';
    f.move(3);
    const r = fight(['growl', 'recycle'], 'tackle');
    r.d.stats.atk = 10;
    r.a.heldItem = 'sitrus-berry'; r.a.hp = Math.floor(r.a.maxHp / 2);
    r.move();
    const consumed = !r.a.heldItem;
    r.d.moves[0].slug = 'splash';
    r.move(1);
    const c = fight(['magic-coat', 'splash'], 'growl');
    c.move(); c.move(1);
    const i = fight(['imprison', 'growl'], 'growl');
    i.move();
    return { wishes, heart, blessing, boosts: [f.p.stages.def, f.p.stages.spd],
      recycle: consumed && r.a.heldItem === 'sitrus-berry',
      reflect: [c.p.stages.atk, c.e.stages.atk], sealed: i.p.stages.atk };
  });
  expect(checks).toEqual({ wishes: [true, true], heart: true, blessing: true, boosts: [2, 2],
    recycle: true, reflect: [-1, -1], sealed: 0 });
});

test('Battle-only moves, types and abilities never leak into the party or capture', async ({ page }) => {
  const checks = await page.evaluate(() => {
    const f = fight(['mimic', 'conversion-2', 'role-play', 'growl'], 'tackle');
    f.d.ability = 'technician';
    f.move(3); f.move(); f.move(1); f.move(2);
    const changed = f.a.moves[0].slug === 'tackle' && f.a.ability === 'technician'
      && ['rock', 'steel', 'ghost'].includes(f.p.volatile.typeOverride?.[0]);
    const saved = f.rs.party[0].moves[0].slug === 'mimic' && !f.rs.party[0].ability;
    f.act({ type: 'switch', partyIdx: 1 });
    const restored = !f.a.ability && f.a.moves[0].slug === 'mimic' && !f.p.volatile.typeOverride;
    const g = fight(['entrainment', 'worry-seed']);
    g.a.ability = 'huge-power'; g.d.ability = 'thick-fat';
    g.move();
    const copied = g.d.ability === 'huge-power';
    g.move(1);
    const insomnia = g.d.ability === 'insomnia';
    g.act({ type: 'ball', itemSlug: 'master-ball' });
    return { changed, saved, restored, copied, insomnia, caught: g.rs.party.at(-1).ability };
  });
  expect(checks).toEqual({ changed: true, saved: true, restored: true, copied: true,
    insomnia: true, caught: 'thick-fat' });
});

test('All bundled status moves are handled, and temporary ability effects stay inside the battle', async ({ page }) => {
  const results = await page.evaluate(async () => {
    const { createBattle, stepBattle, monTypes, resolveMoveType } = await import('../engine/battle.mjs');
    const db = Object.fromEntries(await Promise.all(['moves', 'rules', 'pokedex', 'items', 'abilities'].map(async k =>
      [k, await (await fetch(k + '.json')).json()])));
    const unhandled = [];
    for (const m of Object.values(db.moves)) {
      if (m.category !== 'status' || m.slug === 'splash') continue;
      const f = fight([m.slug], 'tackle');
      if (f.move().events.some(e => e.side === 'player' && e.text?.includes('아무 일도 일어나지 않았다'))) unhandled.push(m.slug);
    }
    const g = fight(['tackle']);
    g.rs.party[0].ability = 'huge-power';
    g.d.ability = 'neutralizing-gas';
    const b = createBattle(db, { regionState: g.rs, wildMon: g.d });
    const suppressed = !b.playerSide.team[0].ability;
    stepBattle(db, b, { type: 'switch', partyIdx: 1 }, g.rs);
    const restored = b.playerSide.team[0].ability === 'huge-power';
    const r = fight(['tackle'], 'splash');
    r.a.ability = 'pickup'; r.d.heldItem = 'oran-berry'; r.d.hp = Math.floor(r.d.maxHp / 2);
    r.move();
    const plate = fight(['judgment'], 'splash', '493');
    plate.a.ability = 'multitype'; plate.a.heldItem = 'flame-plate';
    const h = fight(['tackle']);
    h.rs.party[0].ability = 'honey-gather'; h.d.hp = 1;
    Math.random = () => 0;
    h.move();
    return { unhandled, suppressed, restored, pickup: r.a.heldItem, honey: h.rs.party[0].heldItem,
      arceus: monTypes(db, plate.b, 'player'), judgment: resolveMoveType(plate.b, db.moves.judgment, db) };
  });
  expect(results).toEqual({ unhandled: [], suppressed: true, restored: true, pickup: 'oran-berry',
    honey: 'honey', arceus: ['fire'], judgment: 'fire' });
});
