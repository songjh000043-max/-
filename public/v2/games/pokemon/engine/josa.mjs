/**
 * Korean particles (조사) chosen by the last sound of the word before them.
 * Pure ES module, shared by the story and battle engines and the UI.
 */

// How a trailing Latin letter / digit is read aloud: 'b' = ends in a 받침, 'r' = ends in ㄹ, '' = vowel.
const LATIN_FINAL = Object.freeze({
  A: '', B: '', C: '', D: '', E: '', F: '', G: '', H: '', I: '', J: '', K: '', L: 'r', M: 'b',
  N: 'b', O: '', P: '', Q: '', R: 'r', S: '', T: '', U: '', V: '', W: '', X: '', Y: '', Z: '',
});
const DIGIT_FINAL = Object.freeze(['b', 'r', '', 'b', '', '', 'b', 'r', 'r', '']);

/**
 * Last sound of `word`: `'b'` (받침), `'r'` (ㄹ 받침) or `''` (no 받침). Trailing spaces, brackets,
 * punctuation and symbols (♂, ♀, …) are skipped; Hangul, Latin letters (A/B/C…) and digits are read.
 */
export function finalSound(word) {
  const chars = [...String(word ?? '')];
  for (let i = chars.length - 1; i >= 0; i -= 1) {
    const ch = chars[i];
    const code = ch.codePointAt(0);
    if (code >= 0xac00 && code <= 0xd7a3) {
      const jong = (code - 0xac00) % 28;
      if (jong === 0) return '';
      return jong === 8 ? 'r' : 'b';
    }
    if (/[A-Za-z]/.test(ch)) return LATIN_FINAL[ch.toUpperCase()];
    if (/[0-9]/.test(ch)) return DIGIT_FINAL[Number(ch)];
  }
  return '';
}

/**
 * `word` + the particle that fits its last sound: `withJosa('반바지꼬마 용태', '이', '가')` → `'반바지꼬마 용태가'`,
 * `withJosa('태홍', '이', '가')` → `'태홍이'`. For `'으로' / '로'` a ㄹ 받침 takes `'로'` (`'레벨 7로'`).
 */
export function withJosa(word, batchim, noBatchim) {
  const w = String(word ?? '');
  const fin = finalSound(w);
  const useBatchim = fin === 'b' || (fin === 'r' && batchim !== '으로');
  return w + (useBatchim ? batchim : noBatchim);
}

// Bracketed particle forms written in source text → [after a 받침, after a vowel]. `(으)로` follows the
// ㄹ rule in withJosa (`레벨 7로`).
const BRACKET_JOSA = [
  ['이(가)', '이', '가'],
  ['은(는)', '은', '는'],
  ['을(를)', '을', '를'],
  ['과(와)', '과', '와'],
  ['와(과)', '과', '와'],
  ['(으)로', '으로', '로'],
  ['(이)', '이', ''],
];
const BRACKET_RE = /(이\(가\)|은\(는\)|을\(를\)|과\(와\)|와\(과\)|\(으\)로|\(이\))/g;

/**
 * Replaces every bracketed particle in `text` with the form that fits the word right before it:
 * `'방어이(가) 올라갔다'` → `'방어가 올라갔다'`, `'불꽃숭이은(는)'` → `'불꽃숭이는'`.
 */
export function fixJosa(text) {
  const s = String(text ?? '');
  if (!s.includes('(')) return s;
  return s.replace(BRACKET_RE, (m, _g, offset) => {
    const row = BRACKET_JOSA.find((r) => r[0] === m);
    const prev = s.slice(0, offset);
    return withJosa(prev, row[1], row[2]).slice(prev.length);
  });
}
