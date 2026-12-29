// How much faster than its sentence is an aside spoken? A voice hurries through what stands in parentheses,
// also when it gets commas instead (measured in Google's voice: up to a quarter faster). The player slows
// just those words down; their pitch stays. Pace as listeners judge it, from the syllables and the sounds in
// a second: 7.834 to 4.060 (H. Pfitzinger, Phonetische Analyse der Sprechgeschwindigkeit, 2001, page 148,
// model 1: r = .912 with what listeners said). Pauses are taken out
const SYLLABLE = 7.834, SOUND = 4.06, LEAST = 1.05,
      MOST = 1.25;  // LEAST: a smaller difference is not heard (about 5 in 100); MOST: more is rather a word
                    // that was found in the wrong place
// what a word is worth, from its sounds (phones.js). -1, so left out of the reckoning: signs, numbers and
// capitals, whose way of being said the text does not tell; the voice takes its time with them anyway (.77 of
// the pace of other words in samples/notations.wav)
export const effort = (word, ways) =>
    !/\p{L}/u.test(word) || /\d|\p{Lu}{2}/u.test(word) || !ways.length ? -1 : ways.reduce((a, w) => {
      const s = w[0].split(' ');
      return a + SOUND * s.length + SYLLABLE * s.filter(x => /^[AEIOU]/.test(x)).length;
    }, 0);
// a reading, cut from one word that was found to the next: said: its sentences, off: the number of the first
// word of each; at: the second at which each word begins, -1 where it was not found; asides: sentence ->
// [[first, last word], ...]; worth: word -> effort; end: as far as the moments are known
function cut({said, off, at, pauses}, asides, worth, end) {
  const words = said.flatMap(s => s.split(' '));
  const quiet = pauses.list();
  const inside = new Uint8Array(words.length);
  const bits = [];
  said.forEach((s, i) => asides.get(s)?.forEach(([a, z]) => inside.fill(1, off[i] + a, off[i] + z + 1)));
  for (let i = 0, j; i < words.length; i = j) {
    j = i + 1;
    if (at[i] < 0) continue;
    while (j < words.length && at[j] < 0) j++;
    const from = at[i], to = j < words.length ? at[j] : end;
    if (to > end || from >= end) break;
    let e = 0, is = 0;
    for (let n = i; n < j; n++) {
      const w = worth.get(words[n]) ?? -1;
      e = w < 0 || e < 0 ? -1 : e + w;
      is += inside[n];
    }
    bits.push({ i, j, e, is, time: to - from - quiet.reduce((a, q) => a + Math.max(0, Math.min(to, q.end) - Math.max(from, q.at)), 0) });
  }
  return {
    words: words.length,
    last: bits.at(-1)?.j ?? 0,
    sum: f => bits.reduce(
        (a, b) => b.e < 0 || b.time <= 0 || !f(b) ? a : [a[0] + b.e, a[1] + b.time, a[2] + b.j - b.i],
        [0, 0, 0])
  };
}
// the pace of all that stands in no parentheses, 0 when there is less than `least` seconds of it
const outside = (c, least) => {
  const [e, t] = c.sum(b => !b.is);
  return t < least ? 0 : e / t;
};
export const usual = (part, asides, worth, end) => part.at ? outside(cut(part, asides, worth, end), 8) : 0;
// For each aside of sentence k how many times as fast it is, 1 where nothing is to be done; null when too
// little is known yet. before: the pace of this voice in earlier readings: at the very beginning of a new one
// there is nothing else to compare with
export function hurried(part, k, asides, worth, end, before) {
  if (!part.at) return null;
  const c = cut(part, asides, worth, end);
  const a = part.off[k];
  const z = part.off[k + 1] ?? c.words;
  const all = outside(c, 4) || before;
  if (!all) return null;
  const own = c.sum(b => !b.is && b.i >= a && b.j <= z);
  const rest = (own[0] + 2 * all) /
      (own[1] + 2);  // the rest of its own sentence counts, and two seconds of the whole text for a short one
  const out = asides.get(part.said[k]).map(([f, l]) => {
    if (c.last <= a + l) return null;
    const [e, t, n] = c.sum(b => b.i >= a + f && b.j <= a + l + 1);
    const x = n < 3 || t < .6 ? 1 : e / t / rest;
    return x < LEAST ? 1 : Math.min(MOST, x);
  });
  return out.includes(null) ? null : out;
}
