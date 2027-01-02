// The voices on this computer, for when Google's free readings are used up, Google cannot be reached, or one
// of them was chosen. They run in workers of their own, on the graphics chip, and send nothing anywhere.
import {PhononTTS} from './lib/phonon/index.js';
import {RATE} from './gemini.js';
import './choices.js';
const C = ReadAloudChoices;
const at = f => new URL('lib/phonon/model/' + f, import.meta.url).href;
const PAUSE = .55;  // PAUSE: the silence between two paragraphs, in seconds
// test: how fast is this chip? (it was never measured here). Where Kokoro cannot start, the voice that reads
// instead is awake already
export const wake = (v, test) => C.signs[v] ? wakeKokoro(test).catch(e => {
  wakePhonon().catch(() => {});
  throw e;
}) :
                                              wakePhonon();
// ---- Preston and Zoey: Phonon (lib/phonon, by Gradium, Apache 2.0). They are given letters, and make their
// sound some 25 times as fast as it is heard
let ready;
const wakePhonon = () => ready ||=
    PhononTTS
        .load({
          lang: 'en',
          device: 'auto',
          cache: false,
          model: {
            weights: {q8: at('model.q8.gguf')},
            tokenizer: at('tokenizer.json'),
            config: at('config.json'),
            voices: Object.fromEntries(
                Object.keys(C.mac).filter(v => !C.signs[v]).map(v => [v, at(v + '.safetensors')])),
            defaultVoice: 'Preston'
          }
        })
        .catch(e => {
          ready = null;
          throw e;
        });
export async function speakHere({voice, pieces, signal, onSound}) {
  const mine = wakePhonon(), tts = await mine;
  try {
    for (const [i, p] of pieces.entries()) {
      if (signal.aborted) return;
      if (i) onSound(new Int16Array(RATE * PAUSE));
      for await (const c of tts.stream(p.replace(/\u00a0/g, ' '), {voice, signal})) {
        if (signal.aborted) return;
        onSound(Int16Array.from(c, x => Math.max(-1, Math.min(1, x)) * 32767));
      }
    }
  } catch (e) {
    if (ready === mine) {
      ready = null;
      tts.dispose();
    }
    throw e;
  }  // a voice that failed stays silent for good (its graphics device is gone, say): the next call wakes a
     // new one
}
// ---- Kokoro (kokoro.js): it is given sounds, says every word a dictionary knows, and makes its sound
// some 3.6 times as fast as it is heard
let worker, woken, n = 0;
const wait = new Map();
const ask = (m, onSound) => new Promise((ok, no) => {
  const id = ++n;
  wait.set(id, {ok, no, onSound});
  worker.postMessage({...m, id});
  return id;
});
export const awake = () => !!woken;
let risen = false, ms = 18;
export const up = () => risen;
export const each = () =>
    ms;  // awake: it was called; up: it has come. each: how many ms a sound takes to be made on this
         // computer, as last seen; NONE: there is no graphics chip that could do it
export const NONE = 'no graphics chip';
export function sleep(why = 'asleep') {
  worker?.terminate();
  worker = woken = null;
  risen = false;
  const all = [...wait.values()];
  wait.clear();
  all.forEach(w => w.no(new Error(why)));
}  // gives all its memory back; the next call wakes it again, in some 3 s
const wakeKokoro = test => woken ||= (async () => {
                                       const chip = await navigator.gpu?.requestAdapter();
                                       if (!chip || chip.info?.isFallbackAdapter) throw new Error(NONE);
                                       worker = new Worker('kokoro.js', {type: 'module'});
                                       worker.onerror = e => sleep(e.message || 'the voice failed');
                                       worker.onmessage = ({data: m}) => {
                                         if (m.lost) return sleep(m.lost);
                                         const w = wait.get(m.id);
                                         if (!w) return;
                                         if (m.sound) {
                                           ms = m.each;
                                           return w.onSound(m.sound, m.at);
                                         }
                                         wait.delete(m.id);
                                         m.no ? w.no(new Error(m.no)) : w.ok(m.ok);
                                       };
                                       const r = await ask({what: 'wake', test});
                                       if (r.each) ms = r.each;
                                       risen = true;
                                       return r;
                                     })().catch(e => {
  sleep();
  throw e;
});
// said: [{ t: a sentence, end: a paragraph ends with it }]; onSound(Int16Array, the second in it at which
// each word of all the sentences begins, or -1). soon: nothing is heard yet, so the first of it is wanted at
// once
export async function make({voice, said, soon, speed, left, signal, onSound}) {
  await wakeKokoro();
  if (signal.aborted) return;
  const done =
      ask({what: 'make', said, voice: C.signs[voice], soon, speed, left},
          (s, at) => signal.aborted || onSound(s, at));
  const id = n;
  const drop = () => worker?.postMessage({drop: id});
  signal.addEventListener('abort', drop, {once: true});
  try {
    return await done;
  } finally {
    signal.removeEventListener('abort', drop);
  }
}
