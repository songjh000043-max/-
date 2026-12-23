import { test, expect } from '@playwright/test';

test('장막 4F 일반 구매와 가방 직접 사용, 지닌 도구 레벨업', async ({ page }) => {
  await page.goto(`http://127.0.0.1:${process.env.PK_PORT || '4173'}/v2/games/pokemon/data/items.json`);
  const result = await page.evaluate(async () => {
    const { renderDeptStoreModal, renderBag } = await import('/v2/games/pokemon/ui/menus.mjs');
    const { getLevelUpEvolutionCandidates } = await import('/v2/games/pokemon/engine/pokemon.mjs');
    const db = {};
    for (const key of ['items', 'pokedex']) {
      db[key] = await (await fetch('/v2/games/pokemon/data/' + key + '.json')).json();
    }
    const rs = { money: 200000, bag: {}, party: [], hour: 22 };
    const store = renderDeptStoreModal(db, rs);
    store.querySelector('[data-pk-floor="4F"]').click();
    const required = new Set(Object.values(db.pokedex.species)
      .flatMap(sp => sp.evolutions || []).flatMap(ev => [ev.item, ev.heldItem]).filter(Boolean));
    for (const slug of required) {
      store.querySelector(`[data-pk-fac-item="${slug}"]`).click(); // choose the row, then the one buy button
      store.querySelector(`[data-pk-fac-buy="${slug}"]`).click();
    }
    const used = [];
    const held = [];
    for (const [slug, key, hour] of [
      ['linking-cord', '64', 12], ['up-grade', '137', 12], ['dubious-disc', '233', 12],
      ['prism-scale', '349', 12], ['oval-stone', '440', 12],
      ['razor-fang', '207', 22], ['razor-claw', '215', 22],
    ]) {
      const mon = { key, level: 30, hp: 50, maxHp: 50 };
      rs.party = [mon];
      rs.hour = hour;
      const bag = renderBag(db, rs, { initialTab: 'held', onUseItem: id => used.push(id) });
      bag.querySelector(`[data-pk-bag-peek="item:${slug}"]`).click();
      bag.querySelector('[data-pk-bag-act="use"]').click();
      bag.querySelector('.pk-target-card').click();
      mon.heldItem = slug;
      if (getLevelUpEvolutionCandidates(db, mon, rs).some(ev => ev.item === slug)) held.push(slug);
    }
    return { purchased: [...required].every(slug => rs.bag[slug] === 1), used, held };
  });
  expect(result.purchased).toBe(true);
  expect(result.used).toEqual(['linking-cord', 'up-grade', 'dubious-disc', 'prism-scale', 'oval-stone', 'razor-fang', 'razor-claw']);
  expect(result.held).toEqual(['oval-stone', 'razor-fang', 'razor-claw']);
});
