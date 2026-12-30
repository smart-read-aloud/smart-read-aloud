// Where a text is cut into the pieces that Kokoro makes one after the other. A piece is heard only when all
// of it is made, the graphics memory grows with its length, and its makers say it sounds best between 100 and
// 200 signs. So a cut lies where a speaker pauses anyway: after a sentence, a semicolon, a colon, a dash, a
// comma
export const MOST = 200;
const LEAST = 28, END = /[.!?…”]/, HALF = /[;:—]/,
      PAUSE = /[.!?…”;:—,]/;  // signs. LEAST: shorter pieces sound poor
// little words that open a new part of a sentence, as misaki writes them: only where no pause comes for long
const OPENS =
    /^(?:ænd|ɔɹ|bˌ?ʌt|bəkˈʌz|ðæt|wˌ?ɪʧ|hˌ?u|wˌ?ɪ[θð]|ˈ?ɪn|fɔɹ|fɹʌm|bI|ˌ?ɔn|æt|ˈæftəɹ|bəfˈɔɹ|dˈʊɹɪŋ|wˌ?ɛn|wˌ?Il|ˌ?ɪf|t[əʊ]|ʌv|ɪz|wʌz|ɑɹ|hæ[zdv])$/;
// s: the signs, a: where the piece begins, room: how many signs there is time for, soon: something is to be
// heard as early as possible. Answers where it ends
export function piece(s, a, room = MOST, soon = false) {
  const left = s.length - a;
  room = Math.min(room, MOST);
  if (left <= room) return s.length;
  const at = [];
  for (let i = s.indexOf(' ', a + LEAST); i > 0 && i <= a + MOST && s.length - i > LEAST;
       i = s.indexOf(' ', i + 1))
    at.push(i + 1);
  const pause = at.filter(i => PAUSE.test(s[i - 2]));
  const fits = pause.filter(i => i - a <= room + 1);
  if (fits.length) {
    if (soon) return fits[0];
    const far = fits.filter(i => i - a > room / 2);
    return far.findLast(i => END.test(s[i - 2])) ?? far.findLast(i => HALF.test(s[i - 2])) ?? fits.at(-1);
  }
  // the next pause lies far beyond what there is time for (134 signs where 51 had time: 7 s to the first
  // word, or a stop after it): between two words, where that can be before a little word that opens a part.
  // The very first piece ends as early as it may, a later one as late as there is time for
  if ((pause[0] ?? s.length) - a > room * 1.3) {
    const words = at.filter(i => soon ? i - a > 34 && i - a <= Math.max(60, room * .7) : i - a <= room);
    const opens = i => OPENS.test(s.slice(i, s.indexOf(' ', i)));
    const cut = soon ? words.find(opens) ?? words[0] :
                       words.findLast(i => i - a > room / 2 && opens(i)) ?? words.at(-1) ?? at[0];
    if (cut) return cut;
  }
  if (pause.length) return pause[0];
  if (left <= MOST) return s.length;
  return at.findLast(i => OPENS.test(s.slice(i, s.indexOf(' ', i)))) ?? at.at(-1) ?? s.length;
}
// how many signs the next piece may have. ms: the time until the sound that is there is over, of which half
// is taken; null: nothing is heard yet. each: ms a sign takes to be made here. Every piece costs some 27
// signs on top (the start of the engine, and the two words that are thrown away, kokoro.js), so where each
// and the reading speed leave little over, a piece has to be longer, or the voice falls behind for good
export const room = (ms, each, speed) =>
    Math.max(each * speed > 36 ? 60 : 40, ms == null ? 1600 / each : ms / each / 2 - 27);
