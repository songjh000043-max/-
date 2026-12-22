export function createUndergroundFeature(ctx) {
  return {
    kind: 'underground',
    facilities: ['underground_man', 'underground'],
    open() { ctx.toast('준비 중이에요.'); },
  };
}
