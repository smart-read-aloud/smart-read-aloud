// Finds when each word is spoken, by listening to the sound itself (lib/: SoundSwallower). The text is known,
// only the moments are looked for. It runs on this computer and sends nothing anywhere.
import createModule from './lib/soundswallower.web.js';
import {speller, WIDE} from './phones.js';
import {effort} from './pace.js';
const RATE = 24000, jobs = [];
let ear, spell, busy = false, now = null,
                names = new Map();  // now: the job the ear is on; it can follow only one sound at a time
const ready = (async () => {
  const m =
      await createModule({modelBase: new URL('lib/model/', import.meta.url).href, print() {}, printErr() {}});
  ear = new m.Decoder({samprate: RATE, loglevel: 'FATAL', ...WIDE});
  await ear.initialize();
  spell = speller(w => ear.lookup_word(w));
})();
const name = ways => {
  const k = ways.join('|');
  if (!names.has(k)) {
    const n = 'w' + names.size;
    ways.forEach((w, i) => ear.add_words([i ? `${n}(${i + 1})` : n, w]));
    names.set(k, n);
  }
  return names.get(k);
};
function open(j) {
  if (now) {
    ear.stop();
    now.i = 0;
  }
  now = j;
  j.list = [];
  j.words.forEach((w, n) => spell(w).forEach((ways, k) => j.list.push({n, k, name: name(ways)})));
  ear.set_align_text(j.list.map(x => x.name).join(' ') || 'the');
  ear.start();
  j.heard = 0;
}
function tell(j, done) {  // at[n]: the second at which word n begins, -1 while it is not known
  const at = new Float32Array(j.words.length).fill(-1);
  let k = 0;
  try {
    for (const x of ear.get_alignment().w || [])
      if (/^w\d/.test(x.t)) {
        const l = j.list[k++];
        if (l && !l.k) at[l.n] = x.b;
      }
  } catch {
  }
  if (done && k < j.list.length * .97) {
    if (j.last) return postMessage({id: j.id, at: j.last, heard: j.heard, done, lost: true});
  }
  j.last = at;
  postMessage({id: j.id, at, heard: j.heard, done});
}
onmessage = ({data: m}) => {
  if (m.worth)
    return void ready.then(() => postMessage({worth: m.worth.map(w => [w, effort(w, spell(w))])}))
        .catch(() => {});  // how long these words should take (pace.js)
  if (m.words) jobs.push({id: m.id, words: m.words, sound: [], i: 0});
  const j = jobs.find(j => j.id === m.id);
  if (j) {
    if (m.sound)
      for (let o = 0; o < m.sound.length; o += RATE) j.sound.push(m.sound.subarray(o, o + RATE));
    if (m.end) j.ended = true;
    if (m.drop) j.dropped = true;
    if ('later' in m) j.later = m.later;
  }
  run();
};
// later: a reading that was stopped and goes on unheard. Its job gets the ear only while no other needs it;
// when one comes, it is set aside and done from its beginning afterwards (a whole explanation takes the ear 4
// to 6 s)
const {port1, port2} = new MessageChannel();
const breath = () => new Promise(ok => {
  port1.onmessage = ok;
  port2.postMessage(0);
});  // lets new orders in between two steps. No timer: Chrome slows those down in a hidden page that makes no
     // sound
async function run() {
  if (busy) return;
  busy = true;
  try {
    await ready;
    for (let j; j = jobs.find(j => j.dropped) || jobs.find(j => !j.later) || jobs[0];) {
      if (j.dropped) {
        if (j === now) {
          ear.stop();
          now = null;
        }
        jobs.splice(jobs.indexOf(j), 1);
        continue;
      }
      if (j !== now) open(j);
      const s = j.sound[j.i];
      if (s) {
        j.i++;
        ear.process_audio(Float32Array.from(s, x => x / 32768), false, false);
        j.heard += s.length / RATE;
        if (j.i === j.sound.length || j.heard % 4 < 1) tell(j);
      } else if (j.ended) {
        ear.stop();
        now = null;
        tell(j, true);
        jobs.splice(jobs.indexOf(j), 1);
      } else
        break;
      await breath();
    }
  } catch (e) {
    postMessage({fault: String(e?.message || e)});
    jobs.length = 0;
    now = null;
  } finally {
    busy = false;
  }
}
