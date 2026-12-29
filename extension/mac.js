// The voice on this computer, for when Google's free readings are used up or Google cannot be reached: Phonon
// (lib/phonon, by Gradium, Apache 2.0). It runs in a worker of its own, on the graphics chip where there is
// one, and sends nothing anywhere.
import {PhononTTS} from './lib/phonon/index.js';
import {RATE} from './gemini.js';
import './choices.js';
const at = f => new URL('lib/phonon/model/' + f, import.meta.url).href;
const PAUSE = .55;
let ready;  // PAUSE: the silence between two paragraphs, in seconds
export const wake = () => ready ||=
    PhononTTS
        .load({
          lang: 'en',
          device: 'auto',
          cache: false,
          model: {
            weights: {q8: at('model.q8.gguf')},
            tokenizer: at('tokenizer.json'),
            config: at('config.json'),
            voices:
                Object.fromEntries(Object.keys(ReadAloudChoices.mac).map(v => [v, at(v + '.safetensors')])),
            defaultVoice: 'Preston'
          }
        })
        .catch(e => {
          ready = null;
          throw e;
        });
export async function speakHere({voice, pieces, signal, onSound}) {
  const mine = wake(), tts = await mine;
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
