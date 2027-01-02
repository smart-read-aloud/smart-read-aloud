// Kokoro, a voice on this computer that is given sounds instead of letters (hexgrad/Kokoro-82M, Apache 2.0):
// so it says every word the way a dictionary does. A worker of its own, on the graphics chip. Every file
// comes from the extension itself, nothing goes to the network. In: { id, what: 'wake', test }: test: how
// fast is this chip? Answers each, the ms a sign takes to be made; { id, what: 'make', said: [{ t, end }],
// voice, soon, speed }: sentences, end where a paragraph ends, soon: the first of it is wanted at once; {
// drop: id }. Out: { id, ok } or { id, no: why }; while it makes, piece by piece { id, sound, at }, at = the
// second in this sound at which each word of all the sentences begins, -1 for words of other pieces; { lost:
// why } when the graphics chip is taken away
import {sounds, learn, list} from './sounds.js';
import {piece, room, MOST} from './cut.js';
import {guesser} from './guess.js';
const at = f => new URL('lib/kokoro/' + f, import.meta.url).href;
const get = async (f, as) => {
  const r = await fetch(at(f));
  if (!r.ok) throw new Error('missing: ' + f);
  return r[as]();
};
const RATE = 24000;
const FRAME = 600;  // the model counts in steps of 600 samples
const WARM = 'hˈaɪ ðˈɛɹ.';
const TEST = 'ðə vˈYs ɪz mˈAd hˈɪɹ, ænd nˈWɛɹ ˈɛls.';
const LONGEST = 510;
let ort, session, waking, signs, turn = 0, guess;
const voices = {};

// ---- the engine
// the weights lie in files of up to 16 MB, in the order in which the engine (onnxruntime-web 1.31.1) asks for
// them. It takes them in one go, without a pause in which anything could be read, so all are read before; but
// it needs only byteLength and subarray, and asks once for each block of numbers: a file that was asked for
// completely is given back at the next question. In another order everything is still right, only the memory
// goes back later
class Weights extends Uint8Array {
  constructor(bytes) {
    super(0);
    this.bytes = bytes;
    this.left = bytes.length;
  }
  get byteLength() {
    return this.bytes.length;
  }
  subarray(a, b) {
    over?.buffer.transfer(0);
    over = null;
    this.left -= Math.ceil((b - a) / 64) * 64;
    const x = this.bytes.subarray(a, b);
    if (this.left <= 0) {
      over = this.bytes;
      this.bytes = new Uint8Array(0);
    }
    return x;
  }
}
let over = null;
async function start() {
  const t0 = performance.now();
  const words = list.size ? null : get('words.txt', 'text').then(learn);
  ort ||= await import(
      './lib/kokoro/ort/ort.webgpu.min.mjs?' +
      ++turn);  // a new number is a new engine: after a lost chip the old one stays dead
  ort.env.wasm.wasmPaths = at('ort/');
  ort.env.wasm.numThreads = 1;
  ort.env.logLevel = 'error';
  signs ||= (await get('tokenizer.json', 'json')).model.vocab;
  const sizes = await get('model/sizes.json', 'json');
  const weights = [];
  const files = [...sizes.keys()];
  await Promise.all([1, 2, 3, 4].map(async () => {
    for (let i; (i = files.shift()) !== undefined;) {
      const path = `w${String(i + 1).padStart(2, '0')}.bin`;
      weights[i] = {path, data: new Weights(new Uint8Array(await get('model/' + path, 'arrayBuffer')))};
    }
  }));
  // one step at a time to the chip instead of 16 in a bundle: as fast, and a long sentence takes a third of
  // the graphics memory at its highest. logSeverityLevel 3, only errors: a session has a level of its own
  // beside the engine's, and Chrome lists even a harmless warning under "Errors" on its page of extensions
  const mine =
      await ort.InferenceSession.create(new Uint8Array(await get('model/graph.onnx', 'arrayBuffer')), {
        logSeverityLevel: 3,
        executionProviders: [{name: 'webgpu', storageBufferCacheMode: 'lazyRelease'}],
        externalData: weights,
        extra: {ep: {webgpuexecutionprovider: {maxNumPendingDispatches: '1'}}}
      });
  over = null;
  weights.length = 0;
  session = mine;
  const chip = await ort.env.webgpu.device;
  chip.lost.then(x => {
    if (session === mine) {
      session = waking = ort = guess = null;
      postMessage({lost: x.message || x.reason || 'no reason given'});
    }
  });
  const t1 = performance.now();
  const side = await ahead(() => say(WARM, 'af_heart')).catch(async e => {
    console.warn('not side by side:', e);
    await say(WARM, 'af_heart');
    return 0;
  });
  await words;
  return {
    load: Math.round(t1 - t0),
    warm: Math.round(performance.now() - t1),
    side
  };  // side 0: it had to be done the old way, one after the other
}
// The first run has Chrome build a program for every kind of step, some 3 s of work the first time on a
// computer. The engine waits for each program before it asks for the next, because it hands over one step at
// a time (for the memory, see start). So for this one run it gets a stand-in for each at once, what it wants
// done waits in line until the program is there, and Chrome builds them side by side. The sound is the same.
// Answers how many were being built at the same time
const begin = GPUComputePassEncoder.prototype.setPipeline;
GPUComputePassEncoder.prototype.setPipeline = function(p) {
  return begin.call(this, p.real || p);
};
async function ahead(run) {
  const D = GPUDevice.prototype;
  const Q = GPUQueue.prototype;
  const B = GPUBuffer.prototype;
  const was = [
    [D, 'createComputePipelineAsync'], [D, 'createCommandEncoder'], [Q, 'submit'], [Q, 'writeBuffer'],
    [B, 'mapAsync'], [B, 'destroy']
  ].map(([o, k]) => [o, k, o[k]]);
  const own = Object.fromEntries(was.map(([, k, f]) => [k, f]));
  let line = Promise.resolve(), ours = false, open = 0, side = 0;
  const turn = f => {
    line = line.then(f);
    line.catch(() => {});
  };
  D.createComputePipelineAsync = async function(d) {
    if (!ours) return own.createComputePipelineAsync.call(this, d);
    const p = {};
    side = Math.max(
        side,
        ++open);  // the engine may still have a real encoder open from before, which takes only real programs
    p.soon = own.createComputePipelineAsync.call(this, d).then(x => {
      p.real = x;
      open--;
    });
    p.soon.catch(() => {});
    return p;
  };
  D.createCommandEncoder = function(d) {
    ours = true;
    const device = this;
    const steps = [];
    const needs = [];
    const later = (o, ...names) =>
        Object.fromEntries(names.map(k => [k, (...a) => { steps.push(() => o()[k](...a)); }]));
    let real, pass;
    return {
      ...later(() => real, 'copyBufferToBuffer', 'clearBuffer'),
      beginComputePass: x => {
        steps.push(() => pass = real.beginComputePass(x));
        return {
          ...later(() => pass, 'dispatchWorkgroups', 'dispatchWorkgroupsIndirect', 'end'),
          setPipeline: p => {
            needs.push(p.soon);
            steps.push(() => pass.setPipeline(p));
          },
          setBindGroup: (i, g, all, from, n) => {
            const more = all ? [[...all.subarray(from, from + n)]] : [];
            steps.push(() => pass.setBindGroup(i, g, ...more));
          }
        };
      },  // all: the engine's own memory, so its numbers are taken down now
      finish: () => ({
        needs,
        play: () => {
          real = own.createCommandEncoder.call(device, d);
          steps.forEach(f => f());
          return real.finish();
        }
      })
    };
  };
  Q.submit = function(l) {
    const list = [...l];
    turn(async () => {
      for (const c of list) await Promise.all(c.needs || []);
      own.submit.call(this, list.map(c => c.play ? c.play() : c));
    });
  };
  Q.writeBuffer = function(b, at, data, from = 0, n = data.length - from) {
    const copy = data.slice(from, from + n);
    turn(() => own.writeBuffer.call(this, b, at, copy));
  };
  B.mapAsync = function(...a) {
    return line.then(() => own.mapAsync.apply(this, a));
  };
  B.destroy = function() {
    turn(() => own.destroy.call(this));
  };
  try {
    await run();
    await line;
    return side;
  } finally {
    for (const [o, k, f] of was) o[k] = f;
  }
}
const wake = () => waking ||= start().catch(e => {
  waking = session = ort = null;
  throw e;
});
// signs → { wav, at }: at = the second at which each sign begins, and last the end of the last one
async function say(text, voice, speed = 1) {
  const known = [...text].map(c => signs[c]);
  const ids = known.filter(x => x !== undefined);
  const n = ids.length;
  if (!n || n > LONGEST) throw new Error(`${n} signs: 1 to ${LONGEST} can be said at once`);
  const {Tensor: T} = ort;
  const v = voices[voice] ||= new Float32Array(await get(`voices/${voice}.bin`, 'arrayBuffer'));
  const r = Math.min(n, v.length / 256 - 1);
  const out = await session.run({
    input_ids: new T('int64', BigInt64Array.from([0, ...ids, 0], BigInt), [1, n + 2]),
    style: new T('float32', v.slice(r * 256, r * 256 + 256), [1, 256]),
    speed: new T('float32', Float32Array.of(speed), [1])
  });
  const d = Array.from(out.durations.data, Number);
  const begins = new Float32Array(known.length + 1);
  let t = Math.max(0, d[0] - 3), k = 1;
  known.forEach((x, i) => {
    begins[i] = t * FRAME / RATE;
    if (x !== undefined) t += d[k++];
  });
  begins[known.length] =
      t * FRAME / RATE;  // as its makers count (hexgrad/kokoro, pipeline.py, join_timestamps): from 3 steps
                         // before the end of the first silence on. Without that every word came 0.1 s late
                         // against the word finder. A sign the model does not know takes no time
  return {wav: out.waveform.data, at: begins};
}

// ---- from sentences to sound
const STOP = /[;:,.!?—…]$/, TICK = RATE / 100;
// how long it is silent, in seconds. By itself the voice stops .64 at a full stop and .33 to .39 at a comma
// (measured in the sound, 24 pairs of exam sentences, both voices); where one piece of sound hands over to
// the next, the player adds about .1. A semicolon parts the points of a list, so its end has to be heard;
// MORE: on top of it where a paragraph ends
const PAUSE = {
  ',': .25,
  ';': .55,
  ':': .5,
  '—': .4,
  '…': .55,
  '.': .55,
  '!': .55,
  '?': .55
};
const MORE = .45;
async function text(
    said) {  // all sentences as one line of signs. at: for each word the place where its sounds begin, -1
             // when it has none; ends: the places of the signs that end a paragraph
  let T = said.map(s => sounds(s.t));
  const miss = new Set(T.flatMap(x => x.miss));
  if (miss.size) {
    guess ||= await guesser(ort, at);
    for (const w of miss) list.set(w, await guess(w) || '');
    T = said.map(s => sounds(s.t));
  }
  let all = '';
  const places = [], ends = new Set();
  T.forEach((x, k) => {
    const s = x.signs.trim();
    if (!s) return void places.push(...x.at.map(() => -1));
    const from = all.length + (all ? 1 : 0);
    all += (all ? ' ' : '') + s + (STOP.test(s.replace(/[”“]+$/, '')) ? '' : '.');
    places.push(...x.at.map(a => a < 0 ? -1 : from + a));
    if (said[k].end) ends.add(all.length - 1);
  });
  return {all, places, ends};
}
// the silent stretches of a sound, in ticks of 10 ms: below 6 in 100 of its loud parts
function quiet(w) {
  const e = [];
  for (let i = 0; i + TICK <= w.length; i += TICK) {
    let q = 0;
    for (let k = i; k < i + TICK; k++) q += w[k] * w[k];
    e.push(Math.sqrt(q / TICK));
  }
  const line = [...e].sort((a, b) => a - b)[Math.floor(e.length * .8)] * .06;
  const out = [];
  let st = -1;
  e.forEach((x, i) => {
    if (x < line) {
      if (st < 0) st = i;
    } else if (st >= 0) {
      out.push([st, i]);
      st = -1;
    }
  });
  if (st >= 0) out.push([st, e.length]);
  return {out, ticks: e.length};
}
// signs lo to hi of what was made, as they are played: silence before and behind is cut off, the pauses are
// made as long as they have to be, and the moments of the signs follow. Between two words the cut lies in the
// quietest hundredth of a second near the place the voice names
function shape(r, s, lo, hi, ends) {
  const q = quiet(r.wav);
  const n = s.length;
  const tick = i => r.at[Math.min(n, i)] * 100;
  const near = i => q.out.filter(x => x[1] > tick(i) - 6 && x[0] < tick(i + 2) + 6)
                        .sort((x, y) => y[1] - y[0] - x[1] + x[0])[0];
  const stop = i => PAUSE[s[i]] && (i === n - 1 || s[i + 1] === ' ');
  const low = i => {
    const m = Math.round(tick(i));
    let b = m, e = Infinity;
    for (let k = m - 5; k <= m + 3; k++) {
      let x = 0;
      for (let p = k * TICK; p < (k + 1) * TICK; p++) x += (r.wav[p] || 0) ** 2;
      if (x < e) {
        e = x;
        b = k;
      }
    }
    return b;
  };  // near: the silent stretch at the sign i
  const lead = q.out[0]?.[0] === 0 ? q.out[0][1] : 0;
  const tail = q.out.at(-1)?.[1] === q.ticks ? q.out.at(-1)[0] : q.ticks;
  const open = lo && stop(lo - 2) && near(lo - 2);
  const shut = hi < n && stop(hi - 2) && near(hi - 2);
  const from = Math.max(0, (!lo ? lead : open ? open[1] : low(lo) + 4) - 4) * TICK;
  const till = Math.max(
      from + TICK,
      Math.min(
          q.ticks,
          hi === n ? tail + 4 :
              shut ? Math.min(shut[1], shut[0] + 4) :
                     low(hi)) *
          TICK);
  const cuts = [];  // 40 ms stay on both sides
  for (let i = lo; i < hi - 2; i++) {
    if (!stop(i) || s[i] === ',') continue;
    const hit = near(i);
    const has = hit ? (hit[1] - hit[0]) / 100 : 0;
    const want = PAUSE[s[i]] + (ends.has(i) ? MORE : 0);
    if (hit && hit[0] > lead && want > has)
      cuts.push({at: Math.round((hit[0] + hit[1]) / 2) * TICK, more: Math.round((want - has) * RATE)});
  }
  const last = hi === n ? n - 1 : hi - 2;
  const end = stop(last) ? PAUSE[s[last]] + (ends.has(last) ? MORE : 0) - .08 : 0;
  const sound = new Int16Array(till - from + cuts.reduce((a, c) => a + c.more, 0) + Math.round(end * RATE));
  let o = 0, p = from;
  const put = z => {
    for (; p < z; p++) sound[o++] = Math.max(-1, Math.min(1, r.wav[p])) * 32767;
  };
  for (const c of cuts) {
    put(c.at);
    o += c.more;
  }
  put(till);
  for (let k = 0; k < 120; k++) {
    sound[k] *= k / 120;
    sound[o - 1 - k] *= k / 120;
  }  // 5 ms, so that no cut clicks
  return {
    sound,
    when: t => {
      const x = t * RATE;
      return Math.max(0, (x - from + cuts.reduce((a, c) => a + (c.at <= x ? c.more : 0), 0)) / RATE);
    }
  };
}
const dropped = new Set();
let each = 18;  // each: how many ms a sign takes to be made here, as last seen
// A piece that ends inside a sentence is made with two words more, which are thrown away: without them the
// voice comes to an end as at a full stop (the last word 1.84 times as long and 5 semitones lower than in the
// whole sentence; with two words more 1.05 times and 1 semitone; 24 exam sentences). One that begins inside a
// sentence is made with what stands before it, where there is time
async function make({
  id,
  said,
  voice,
  soon,
  speed = 1,
  left = 0
}) {  // left: so many seconds of sound are still to be heard before this
  const came = performance.now();
  await wake();
  if (dropped.has(id)) return false;
  const {all, places, ends} = await text(said);
  let a = 0, ready = soon ? 0 : left,
      first = soon ? 0 : came;  // ready: seconds of sound that were handed over
  while (a < all.length) {
    const own = a &&
        Math.max(0, ...[...all.slice(0, a).matchAll(/[.!?…][”“]* /g)].map(m => m.index + m[0].length));
    const time = room(soon && !a ? null : ready / speed * 1000 - (performance.now() - first), each, speed);
    const back = a > own && time - (a - own) > 40 && a - own < MOST / 2;
    const z = piece(all, a, Math.max(40, back ? Math.min(time, MOST) - (a - own) : time), soon && !a);
    let to = z;
    if (z < all.length && !/[.!?…][”“]* $/.test(all.slice(0, z)))
      for (let k = 0; k < 2 && to < all.length; k++) to = all.indexOf(' ', to) + 1 || all.length;
    const from = back ? own : a;
    const s = all.slice(from, to).trimEnd();
    const t0 = performance.now();
    const r = await say(s, voice);
    if (dropped.has(id)) return false;
    each = Math.max(8, (performance.now() - t0) / (s.length + 15));
    const {sound, when} =
        shape(r, s, a - from, Math.min(z - from, s.length), new Set([...ends].map(e => e - from)));
    const at = Float32Array.from(
        places,
        p => p >= a && p < z ?
            when(
                p > from && all[p - 1] === ' ' ? (r.at[p - from - 1] + r.at[p - from]) / 2 : r.at[p - from]) :
            -1);
    first ||= performance.now();
    ready += sound.length / RATE;
    postMessage({id, sound, at, each}, [sound.buffer, at.buffer]);
    a = z;
  }
  return true;
}

// the time for a sentence, after the engine has run once: the first run also builds what the chip needs
async function test() {
  const once = async () => {
    const t = performance.now();
    await say(TEST, 'af_heart');
    return Math.max(8, (performance.now() - t) / (TEST.length + 15));
  };
  each = await once();
  if (each > 36) each = Math.min(each, await once());
  return each;
}  // a chip that looks slow may only have been busy
const DO = {
  wake: async m => {
    const r = await wake();
    return m.test ? {...r, each: await test()} : r;
  },
  make,
  signs: async m => {
    await wake();
    return text(m.said);
  }
};                             // signs: for the tests
let line = Promise.resolve();  // one after the other: the engine does one thing at a time
onmessage = ({data: m}) => {
  if (m.drop) return void dropped.add(m.drop);
  line = line.then(async () => {
    try {
      postMessage({id: m.id, ok: await DO[m.what](m)});
    } catch (e) {
      postMessage({id: m.id, no: String(e?.message || e).slice(0, 600)});
    }
  });
};
