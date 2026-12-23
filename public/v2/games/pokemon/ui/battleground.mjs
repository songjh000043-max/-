/** Survival Area: the Battleground café and the advanced move tutor (facility contract: `features` in main.mjs). */
export function createBattlegroundFeature(ctx) {
  return {
    kind: 'battleground',
    facilities: ['battleground', 'survival_tutor'],
    open(id) { ctx.toast(id); },
  };
}
