/** Battle Zone roads: the Meister's house (Route 226) and the ultimate-move house (Route 228) (facility contract: `features` in main.mjs). */
export function createBattlezoneFeature(ctx) {
  return {
    kind: 'battlezone',
    facilities: ['meister', 'ultimate_tutor'],
    open(id) { ctx.toast(id); },
  };
}
