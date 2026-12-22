export function createSafariFeature(ctx) {
  return {
    kind: 'safari',
    facilities: ['safari'],
    open() { ctx.toast('준비 중이에요.'); },
  };
}
