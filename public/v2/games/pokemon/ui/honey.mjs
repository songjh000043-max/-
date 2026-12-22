export function createHoneyFeature(ctx) {
  return {
    kind: 'honey',
    facilities: ['honey_shop', 'honey_trees'],
    open() { ctx.toast('준비 중이에요.'); },
  };
}
