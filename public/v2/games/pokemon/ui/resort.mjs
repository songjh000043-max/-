/** Resort Area: villa, Ribbon Syndicate and the fishing pond (facility contract: `features` in main.mjs). */
export function createResortFeature(ctx) {
  return {
    kind: 'resort',
    facilities: ['villa', 'ribbon_syndicate', 'resort_pond'],
    open(id) { ctx.toast(id); },
  };
}
