/**
 * What a person hands over costs a point (`pointCosts.gift`); talking to them is free. Every window with such a present takes it here.
 * `take: false` = the story itself hands it over (a key item, a ticket): nothing is paid.
 */
import { costTag } from '../engine/points.mjs';
import { tapOnce } from './menu_kit.mjs';
import { ptButton } from './pt_kit.mjs';

const priceOf = (ctx, take) => (take === false ? 0 : ctx.priceOf('gift'));

export const presentLabel = (ctx, label = '받는다', { take } = {}) => `${label}${costTag(priceOf(ctx, take))}`;

/** Pays, takes and saves: what `run(rs)` returned (`{ ok, … }`), null = nothing was taken (`notice(text, bad)` has said why). */
export async function takePresent(ctx, { run, notice, take }) {
  const res = await ctx.payFor({ cost: priceOf(ctx, take), reasonKo: '포켓몬 도구 받기', whatKo: '도구를 받으려면', run });
  if (!res) return null;
  if (!res.ok) {
    notice(res.reason || '지금은 받을 수 없어요. 다시 말을 걸어 주세요.', true); // the day may have changed behind an open window
    return null;
  }
  ctx.persist();
  ctx.updateHeader();
  return res;
}

/** The button of a present; `got(res)` shows what came. */
export const presentButton = (ctx, { label, run, notice, got, take, ...props }) => ptButton(presentLabel(ctx, label, { take }), {
  tone: 'main',
  ...props,
  onClick: tapOnce(async () => {
    const res = await takePresent(ctx, { run, notice, take });
    if (res) got(res);
  }),
});
