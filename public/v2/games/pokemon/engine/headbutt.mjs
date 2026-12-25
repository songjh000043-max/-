/**
 * Headbutt trees: five at every place whose wild Pokémon have a `headbutt` spot, a sixth where there is a `headbutt-secret` one (open
 * after the Hall of Fame). Three are common, one is rare, one never answers; which is which hangs on the trainer's number and never changes.
 * The move is taught once (`rs.fieldMoves`) and needs nobody in the party who knows it, as with the hidden moves.
 * What did not answer is remembered in `rs.headbutt[placeId] = [tree, …]`. Pure ES module, no DOM.
 */
import { trainerNo } from './people.mjs';
import { drawWild, FIELD_MOVE, spotsOf, TREE_SPOTS } from './wild.mjs';

export const TREES = 5;
export const NOTHING_KO = '아무 일도 일어나지 않았다';
const DEAL = Object.freeze(['common', 'common', 'common', 'rare', 'none']);
const SPOT = Object.freeze({ common: TREE_SPOTS[0], rare: TREE_SPOTS[1], secret: TREE_SPOTS[2] });

export const knowsHeadbutt = (rs) => rs?.devMode === true || Boolean(rs?.fieldMoves?.includes(FIELD_MOVE));

/** The old man in the woods teaches it for good. False = the player had it already. */
export function learnHeadbutt(rs) {
  if (rs.fieldMoves?.includes(FIELD_MOVE)) return false;
  rs.fieldMoves = [...(rs.fieldMoves || []), FIELD_MOVE];
  return true;
}

function hash(text) {
  let h = 2166136261;
  for (const ch of text) h = Math.imul(h ^ ch.codePointAt(0), 16777619) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 2246822507) >>> 0;
  return (h ^ (h >>> 13)) >>> 0;
}

/** `'common' | 'rare' | 'none'` of tree `n` (0–4): the five kinds dealt out anew for each trainer and place. */
export function treeKind(trainerId, placeId, n) {
  const order = DEAL.map((kind, i) => [hash(`${trainerId}|${placeId}|${i}`), i, kind]).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  return order[n]?.[2] || 'none';
}

/** The trees of a place: `[{ n, kind, open, dull, lockKo }]`, `dull` = known not to answer. Empty = none here. */
export function treesOf(rs, place) {
  const spots = new Set(spotsOf(place).map((s) => s.id));
  if (!spots.has(SPOT.common)) return [];
  const known = knowsHeadbutt(rs);
  const no = trainerNo(rs.playerName, rs.playerGender);
  const still = rs.headbutt?.[place.id] || [];
  const trees = Array.from({ length: TREES }, (_, n) => ({ n, kind: treeKind(no, place.id, n), open: known, dull: still.includes(n) }));
  if (spots.has(SPOT.secret)) trees.push({ n: TREES, kind: 'secret', open: known && (rs.championCleared === true || rs.devMode === true), dull: false });
  return trees.map((t) => ({ ...t, lockKo: t.open ? '' : known ? '전당 등록을 하면 흔들 수 있어요' : '박치기를 배우면 열려요' }));
}

/** Runs into tree `n`: `{ ok, found: { mon, spot } | null, textKo }`. Every tree but the still one always lets something fall. Free of points. */
export function shakeTree(db, place, rs, n, rng = Math.random) {
  const tree = treesOf(rs, place).find((t) => t.n === n);
  if (!tree) return { ok: false, found: null, textKo: '흔들 나무가 없어요.' };
  if (!tree.open) return { ok: false, found: null, textKo: tree.lockKo };
  const found = tree.kind === 'none' ? null : drawWild(db, place, rs, { spotId: SPOT[tree.kind], rng });
  if (found) return { ok: true, found, textKo: '' };
  if (!tree.dull) rs.headbutt = { ...rs.headbutt, [place.id]: [...(rs.headbutt?.[place.id] || []), n] };
  return { ok: true, found: null, textKo: NOTHING_KO };
}

/** Some tree of this place that answers: what the search button does while the trees are the chosen spot. */
export function shakeAny(db, place, rs, rng = Math.random) {
  const trees = treesOf(rs, place).filter((t) => t.open && t.kind !== 'none');
  return trees.length ? shakeTree(db, place, rs, trees[Math.min(trees.length - 1, Math.floor(rng() * trees.length))].n, rng).found : null;
}
