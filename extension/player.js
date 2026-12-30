// Fetches the voice, cuts the sound at its pauses, plays it, and says which word is being spoken.
import {speak, wav, RATE} from './gemini.js';
import {Pauses, align, weight} from './align.js';
import {Level} from './level.js';
import {Again} from './again.js';
import {hurried, usual} from './pace.js';
import './choices.js';
import * as kept from './kept.js';
const MORE = .3,
      LEAD = .05;  // the mark leaves for the page this much before the word, so that it arrives with it
const tell = (type, more) => chrome.runtime.sendMessage({to: 'page', type, ...more}).catch(() => {});
const audio = new Audio();
audio.preservesPitch = true;
const hush = new Audio(URL.createObjectURL(new Blob([wav([new Int16Array(RATE)])], {type: 'audio/wav'})));
hush.loop = true;  // silence: wakes the speakers or earbuds at the click, while Google is still answering, so
                   // the first word is neither late nor cut off
const mac = () => Promise.all([import('./mac.js'), import('./plainly.js'), import('./text.js')])
                      .then(([a, b]) => ({
                              ...a,
                              ...b
                            }));  // the voice on this computer: fetched only when it is needed, so an
                                  // ordinary start does not wait for it
let R = null;                     // the reading: { parts, p, seg, speed, want, playing, paused }

// ---- the ear: a worker that finds the moment of every word (words.js)
const parts = new Map();
const worth = new Map();
const paces = JSON.parse(localStorage.getItem('paces') || '{}');
let ear, count = 0;  // worth: how long a word should take; paces: how fast each voice usually reads (pace.js)
const listen = m => {
  if (!ear) {
    ear = new Worker('words.js', {type: 'module'});
    ear.onmessage = ({data: m}) => m.worth ? m.worth.forEach(([w, x]) => worth.set(w, x)) :
        m.fault                            ? deaf(m.fault) :
                                             parts.get(m.id)?.found(m);
    ear.onerror = e => deaf(e.message);
  }
  ear.postMessage(m, m.sound ? [m.sound.buffer] : []);
};
const deaf = why => {
  console.warn('words:', why);
  for (const p of [...parts.values()]) p.deaf?.();
  for (const p of live.values()) {
    p.to?.no(why);
    p.fin(p.done);
  }
};
const awake = (at, quiet) => {
  let q = 0;
  for (let i = 0; i < at.length; i++) {
    if (at[i] < 0) continue;
    while (q < quiet.length && quiet[q].end <= at[i]) q++;
    const p = quiet[q];
    if (p && at[i] > p.at - .02 && p.end - at[i] > .15) at[i] = p.end - .03;
  }
  return at;
};  // no word begins in silence
// the moments of every word in a reading that lies there whole (kept.fine), null when the ear cannot tell
const hear = (sound, said) => new Promise(ok => {
  const id = ++count;
  const over = at => {
    clearTimeout(late);
    parts.delete(id);
    ok(at);
  };
  const late = setTimeout(over, 60000, null);
  const p = new Pauses(RATE);
  p.add(sound);
  parts.set(id, {deaf: () => over(null), found: m => m.done && over(m.lost ? null : awake(m.at, p.list()))});
  listen({id, words: said.flatMap(s => s.split(' '))});
  listen({id, sound: sound.slice()});
  listen({id, end: true});
});
// ---- readings that were stopped early, by their name: Google has counted them, so they go on unheard until
// all of them is kept; a new reading of the same text takes its sound from them meanwhile
const live = new Map(), WAIT = 4;  // a place that will have come within so many seconds is waited for; a new
                                   // reading would take about 2

class Part {
  constructor(said, first, level) {
    this.said = said;
    this.first = first;
    this.level = level;
    this.tried = 0;
    this.w = said.map(weight);
    this.off = [];
    let n = 0;
    for (const s of said) {
      this.off.push(n);
      n += s.split(' ').length;
    }
    this.words = n;
    this.reset();
  }
  reset() {
    if (this.id != null) this.forget();
    this.id = ++count;
    parts.set(this.id, this);
    this.sound = [];
    this.n = 0;
    this.pauses = new Pauses(RATE);
    this.segs = [];
    this.cut = 0;
    this.done = false;
    this.state = 'new';
    this.guess = [0];
    this.at = null;
    this.heard = this.since = 0;
    this.sure = this.asked = this.whole = false;
    this.slow = new Map();
    this.map = this.of = this.to = this.last = this.again = this.hold = null;
    this.by = '';
    this.over = new Promise(ok => this.fin = ok);
  }  // tried: how often its voice has begun again; asked: Google reads it or has read it; whole: all of it is
     // kept; of: it takes its sound from this unheard part; to: that one's side of it
  forget() {
    if (this.of?.to?.p === this) this.of.alone();
    listen({id: this.id, drop: true});
    parts.delete(this.id);
    this.segs?.forEach(s => URL.revokeObjectURL(s.url));
  }
  take(s) {
    this.sound.push(s);
    this.n += s.length;
    this.since ||= Date.now();
    if (!this.sure && !this.of) listen({id: this.id, sound: s.slice()});
    this.pauses.add(s);
    if (this.unheard) return this.pass();
    this.guess = align(this.w, this.pauses.list(), this.pauses.length, false);
    if (!this.done) pump();
  }
  bit(a = 0, z = this.n) {
    const out = new Int16Array(Math.max(0, z - a));
    let o = 0;
    for (const c of this.sound) {
      if (o + c.length > a && o < z)
        out.set(c.subarray(Math.max(0, a - o), Math.min(c.length, z - o)), Math.max(0, o - a));
      o += c.length;
    }
    return out;
  }  // the sound from sample a to sample z
  // cuts the next piece, as long as the sound that is there allows: at every seam between two pieces a pause
  // gets longer, so there are few. past: the piece must reach beyond this second
  more(past = 0) {
    const p = this.done ?
        null :
        this.pauses.list().findLast(p => p.at > Math.max(this.cut + (this.segs.length ? 1.5 : .7), past));
    const to = this.done ? this.n / RATE : p ? (p.at + p.end) / 2 : 0;
    if (to - this.cut < .05) return false;
    this.seg(to);
    return true;
  }
  seg(to) {
    const a = Math.round(this.cut * RATE);
    const z = Math.min(this.n, Math.round(to * RATE));
    this.segs.push({
      from: this.cut,
      to,
      url: URL.createObjectURL(new Blob([wav([this.level.even(this.bit(a, z))])], {type: 'audio/wav'}))
    });
    this.cut = to;
  }
  end() {
    this.done = true;
    this.state = 'ready';
    if (!this.sure && !this.of) listen({id: this.id, end: true});
    if (this.unheard) return this.pass();
    this.guess = align(this.w, this.pauses.list(), this.pauses.length, true);
    pump();
  }
  found({at, heard, done, lost}) {
    if (this.unheard && !done && heard < this.heard)
      return;  // the ear was needed elsewhere and began this one anew: what is known stays
    if (this.map) {
      const own = new Float32Array(this.words).fill(-1);
      this.map.forEach((w, i) => {
        if (w >= 0 && own[w] < 0) own[w] = at[i];
      });
      at = own;
    }  // the computer's voice got other words than the page has
    this.at = awake(at, this.pauses.list());
    this.heard = heard;
    if (this.last) {
      if (this.to) this.pass();
      return done && this.last();
    }
    if (done) {
      this.sure = true;
      const {fin} = this;
      Promise.resolve(!lost && this.key && kept.words(this.key, at)).then(() => {
        this.whole = this.fin === fin;
        fin(true);
      });
    }
    this.unheard ? this.pass() : pump();
  }
  // where sentence k begins: by its first word when that was found, before that by the pauses
  start(k) {
    const t = this.at?.[this.off[k]];
    return t >= 0 && (this.sure || t < this.heard - .4) ? {t, sure: true} : {
      t: this.guess[k],
      sure: this.done || this.guess[k] != null && this.pauses.length > this.guess[k] + 25
    };
  }
  // what is being spoken at second t: the sentence, and the word once it is known
  now(t) {
    if (this.at && (this.sure || t < this.heard - .3)) {
      let n = -1;
      for (let i = 0; i < this.at.length; i++) {
        if (this.at[i] < 0) continue;
        if (this.at[i] > t + LEAD) return this.place(n, this.at[i]);
        n = i;
      }
      return this.place(n, null);
    }
    return {k: Math.max(0, this.guess.findLastIndex(s => s <= t + .08)), w: -1, next: null};
  }
  // how many times slower word w of sentence k is played: an aside as fast as the rest of its sentence
  // (pace.js)
  pace(k, w) {
    const own = R.asides.get(this.said[k]);
    const i = own ? own.findIndex(([a, z]) => w >= a && w <= z) : -1;
    if (i < 0) return 1;
    const known = [this.sure, this.heard, worth.size].join();
    let e = this.slow.get(k);
    if (!e?.all && e?.known !== known)
      this.slow.set(k, e = {
        known,
        all: hurried(
            this, k, R.asides, worth, this.sure ? this.n / RATE : this.heard - .4, paces[this.by || R.voice])
      });
    return e.all?.[i] || 1;
  }
  // The voice on this computer reads ";" just like a comma, so in a list nobody hears where a parenthesis
  // ends ("pertussis toxin, AB toxin; ..."). In the middle of its silence there the player stops for MORE
  // seconds, once each time: answers whether that is now
  rest(k, w, t) {
    if (!this.by || !this.at || !this.said[k].split(' ')[w]?.endsWith(';')) {
      this.hold = null;
      return false;
    }
    const n = this.off[k] + w;
    if (!this.hold) {
      const z = this.at.find((x, i) => i > n && x >= 0);
      if (z == null) return false;
      this.hold = {q: this.pauses.list().findLast(p => p.at > this.at[n] && p.end < z + .1)};
    }
    const h = this.hold;
    if (!h.q || h.done || t < h.q.at + .04 || t > h.q.end - .06) return false;
    return h.done = true;
  }
  // its pace is noted once, for the beginning of the next readings with this voice
  note() {
    if (this.noted || !this.sure) return;
    const x = usual(this, R.asides, worth, this.n / RATE);
    if (!x) return;
    this.noted = true;
    paces[this.by || R.voice] = x;
    localStorage.setItem('paces', JSON.stringify(paces));
  }
  place(n, next) {
    const k = Math.max(0, this.off.findLastIndex(o => o <= n));
    return {k, w: n < 0 ? -1 : n - this.off[k], next};
  }
  // Google's readings of the day are used up, or Google cannot be reached, or this voice was chosen: the
  // voice on this computer reads, from the same sentence on. It gets short forms written out; each of its
  // words is led back to the page's word
  async here(r, again) {
    let m;
    try {
      m = await mac();
    } catch (e) {
      return fail(r, 'voice', e.message);
    }
    if (R !== r) return;
    const own = this.paras.map(p => p.map(m.plainly));
    const spoken = own.flat().map(s => s.split(' '));
    this.reset();
    this.state = 'loading';
    this.key = null;
    this.by = ReadAloudChoices.stand(r.voice);
    this.map = spoken.flatMap(
        (s, k) => ReadAloudText.pair(this.said[k].split(' '), s).map(i => i < 0 ? -1 : this.off[k] + i));
    listen({id: this.id, words: spoken.flat()});
    try {
      await m.speakHere({
        voice: this.by,
        pieces: own.map(p => p.join(' ')),
        signal: r.stop.signal,
        onSound: s => this.take(s)
      });
      if (!r.stop.signal.aborted) this.end();
    } catch (e) {
      if (r.stop.signal.aborted) return;
      if (again) return fail(r, 'voice', e.message);
      this.back(r);
      return this.here(r, true);
    }
  }  // Chrome has lost the graphics chip, say: once more with a new voice (mac.js), from the same sentence
  // what has come so far is dropped; the reading goes on from the sentence it is at
  back(r) {
    if (!this.n) return;
    const mine = r.parts[r.p] === this;
    const k = mine && r.want == null && this.segs[r.seg] ?
        this.now(this.segs[r.seg].from + audio.currentTime).k :
        r.want ?? 0;
    this.reset();
    this.state = 'loading';
    if (mine) {
      r.playing = false;
      audio.pause();
      r.seg = 0;
      r.want = k;
    }
  }
  // Its reading was stopped, but Google has counted it: it goes on unheard until all of it is kept. What has
  // come is kept at once, in case Chrome is closed before that
  async goOn(voice) {
    this.unheard = true;
    this.voice = voice;
    live.set(this.key, this);
    listen({id: this.id, later: true});
    this.segs.forEach(s => URL.revokeObjectURL(s.url));
    this.segs = [];
    const some = await this.save(voice);
    const all = await Promise.race([this.over, new Promise(ok => setTimeout(ok, 300000))]);
    const more = all ? null : await this.save(voice);
    if (some && (all || more && more !== some)) await kept.drop(some);
    if (live.get(this.key) === this) live.delete(this.key);
    this.forget();
    if (!live.size && !R) chrome.runtime.sendMessage({type: 'rested'}).catch(() => {});
  }
  known(k) {
    const t = this.at?.[this.off[k]];
    return t >= 0 && (this.sure || t < this.heard - .4);
  }
  // for kept.recut: a new reading can begin with a sentence whose beginning is known, or will be within WAIT
  // seconds as far as one can tell (from the length of the sentences: 0.4 s too early to 0.8 s too late,
  // measured on the recording)
  card() {
    const last = this.off.findLastIndex((_, k) => this.known(k));
    const before = k => this.w.slice(0, k).reduce((a, b) => a + b, 0);
    const pace = last > 0 ? this.at[this.off[last]] / before(last) : .0635;
    const has = this.n / RATE;
    const by = this.done ? Infinity : has + WAIT * has / Math.max(.5, (Date.now() - this.since) / 1000);
    return {
      id: this.key,
      voice: this.voice,
      said: this.said,
      live: true,
      starts: this.said.map(
          (_, k) => this.known(k)               ? this.at[this.off[k]] :
              k > last && before(k) * pace < by ? before(k) * pace :
                                                  -1)
    };
  }
  // p, a part of the reading that is heard now, is this text from sentence j on: it gets the sound from there
  // and the moments of its words as they come
  join(p, j) {
    listen({id: this.id, later: false});
    return new Promise((ok, no) => {
      this.to = {p, j, ok, no, from: j ? -1 : 0, given: 0};
      this.pass();
    });
  }
  alone() {
    this.to = null;
    listen({id: this.id, later: true});
  }
  pass() {
    const t = this.to;
    if (!t) return;
    if (t.from < 0) {
      if (!this.known(t.j)) {
        if (this.sure || this.off.some((_, k) => k > t.j && this.known(k)))
          t.no('its beginning was not found');
        return;
      }
      t.from = t.given = Math.max(0, Math.round((this.at[this.off[t.j]] - .12) * RATE));
    }
    if (this.n > t.given) {
      const s = this.bit(t.given);
      t.given = this.n;
      t.p.take(s);
    }
    if (this.at)
      t.p.found({
        at: this.at.slice(this.off[t.j]).map(x => x < 0 ? x : Math.max(0, x - t.from / RATE)),
        heard: this.heard - t.from / RATE,
        done: this.sure
      });
    if (this.done && !t.p.done) t.p.end();
    if (this.sure) {
      this.to = null;
      t.ok();
    }
  }
  // of a reading that did not come to its end: the sentences that have come whole, their end known, are kept
  async save(voice) {
    if (!this.key || this.sure || !this.at) return;
    const {at, off} = this;
    let m = this.said.length - 1;
    while (m > 0 && !(this.known(m) && at[off[m]] < (this.again?.sure ?? Infinity))) m--;
    if (m < 1) return;
    const said = this.said.slice(0, m);
    const all = this.bit(0, Math.round((at[off[m]] - .12) * RATE));
    const id = await kept.name(voice, said);
    await kept.keep(id, voice, said, all.buffer, at.slice(0, off[m]));
    return id;
  }
  // Google's voice has begun again from the first word at second z (again.js): what stands before that is
  // good. Answers how many sentences have come whole
  async upTo(z) {
    this.sound = [this.bit(0, Math.round(z * RATE))];
    this.n = this.sound[0].length;
    this.pauses = new Pauses(RATE);
    this.pauses.add(this.sound[0]);
    if (!this.of) {
      listen({id: this.id, end: true});
      await Promise.race([
        new Promise(ok => this.last = ok),
        new Promise(ok => setTimeout(ok, this.unheard && !this.to ? 60000 : 3000))
      ]);
      parts.delete(this.id);
    }  // the ear hears the rest of what it was given first: then it knows best where the last whole sentence
       // ends
    this.at = this.at?.map(t => t < z - .05 ? t : -1);
    let m = this.said.length - 1;
    while (m > 0 && !this.known(m)) m--;
    return m;
  }
  // only its first m sentences stay, and the rest becomes a part of its own, asked for when it is nearly
  // there; the reading goes on where it is
  split(r, m) {
    const i = r.parts.indexOf(this);
    const mine = r.p === i;
    const seg = this.segs[r.seg];
    const p = new Part(this.said.slice(m), this.first + m, this.level);
    const end = this.at[this.off[m]] - .12;
    const on = mine && r.want == null;
    const past = mine && (on ? (seg ? seg.from + audio.currentTime : this.cut) >= end : r.want >= m);
    let k = r.want ?? r.said - this.first, n = m;
    if (on && k <= m + 1)
      k = m;  // past: it is beyond the good part already. The mark may have gone one sentence on over the
              // wrong sound: what was not heard is heard now
    p.paras = this.paras
                  .map(x => {
                    const rest = x.slice(n);
                    n = Math.max(0, n - x.length);
                    return rest;
                  })
                  .filter(x => x.length);
    p.pieces = p.paras.map(x => x.join(' '));
    p.tried = this.tried + 1;
    r.parts.splice(i + 1, 0, p);
    if (r.p > i) r.p++;
    this.words = this.off[m];
    for (const f of ['said', 'w', 'off', 'guess']) this[f] = this[f].slice(0, m);
    this.at = this.at.slice(0, this.words);
    this.sound = [this.bit(0, Math.round(end * RATE))];
    this.n = this.sound[0].length;
    this.asked = false;
    this.done = this.sure = true;
    this.state = 'ready';
    while (this.segs.at(-1)?.to > end && !(on && !past && r.playing && this.segs.length - 1 === r.seg))
      URL.revokeObjectURL(this.segs.pop().url);
    this.cut = this.segs.at(-1)?.to || 0;
    if (this.cut > end)
      this.cut = this.segs.at(-1).to = this.segs.at(-1).stop =
          end;  // the piece that is being heard may be longer: follow() stops it there
    if (past) {
      r.p++;
      r.want = k - m;
      r.seg = 0;
      r.playing = false;
      audio.pause();
      p.load(r);
    }
    pump();
  }
  // answers whether the reading goes on with what was good. An unheard one keeps that, and asks for nothing
  // more
  async begunAgain(r, z) {
    console.warn('the voice began again at second', z.toFixed(1));
    const m = await this.upTo(z), t = this.to;
    this.to = null;
    if (t) {
      const {p, j} = t, i = m - j, from = t.from / RATE;
      if (i > 0 && t.from >= 0 && R?.parts.includes(p) && await p.upTo(z - from) >= i &&
          R?.parts.includes(p)) {
        p.split(R, i);
        t.ok();
      } else {
        p.tried++;
        t.no('the voice began again');
      }
    }
    if (r.stop.signal.aborted) {
      this.fin();
      return true;
    }
    if (m) {
      this.save(r.voice).catch(e => console.warn(e));
      this.split(r, m);
      return true;
    }
    this.tried++;
    this.back(r);
    if (this.tried > 1) {
      r.why = 'voice';
      await this.here(r);
      return true;
    }
    listen({id: this.id, words: this.said.flatMap(s => s.split(' '))});
    return false;
  }
  async load(r) {
    if (this.state !== 'new') return;
    this.state = 'loading';
    listen({worth: [...new Set(this.said.flatMap(s => s.split(' ')))].filter(w => !worth.has(w))});
    const own = await kept.name(r.voice, this.said);
    if (R !== r) return;
    let [id, j] = this.from || [], of = live.get(id);
    if (!of) {
      of = live.get(own);
      j = 0;
    }
    if (of && !of.to) try {
        this.of = of;
        return await of .join(this, j);
      } catch (e) {
        if (R !== r) return;
        console.warn('unheard:', e);
        this.back(r);
        this.of = null;
      }  // what it was to take its sound from has failed: a reading of its own
    let had = this.from && await kept.piece(this.from).catch(() => null);
    this.key = had ? null : own;
    had ||= await kept.fine(own, this.said, hear) && await kept.get(own);
    if (R !== r) return;
    if (had?.words?.length === this.words) {
      this.at = had.words;
      this.sure = true;
    } else
      listen({id: this.id, words: this.said.flatMap(s => s.split(' '))});
    if (!had && this.tried > 1) r.why = 'voice';
    if (!had && (!r.models.length || this.tried > 1)) return this.here(r);
    if (had) {
      this.done = true;
      this.take(new Int16Array(had.sound));
      return this.end();
    }
    let till = Date.now() + 8000;
    for (let tries = 0;;
         tries++) {  // till: no sound from Google by then, and the voice on this computer reads
      const model = r.models[0];
      if (r.stop.signal.aborted) return;
      if (!model) return this.here(r);
      try {
        chrome.runtime.sendMessage({type: 'spent', model}).catch(() => {});
        this.asked = true;
        this.again = new Again(this.said);
        await speak({
          key: r.key,
          model,
          voice: r.voice,
          pieces: this.pieces,
          patience: Math.max(2500, till - Date.now()),
          onSound: s => {
            const z = this.again.add(s);
            if (z >= 0) throw Object.assign(new Error('the voice began again'), {z});
            this.take(s);
          }
        });
        await kept.keep(own, r.voice, this.said, this.bit().buffer);
        return this.end();
      } catch (e) {
        if (e.z >= 0) {
          if (await this.begunAgain(r, e.z)) return;
          till = Date.now() + 8000;
          continue;
        }
        this.asked = false;
        if (r.stop.signal.aborted) {
          this.to?.no(e);
          return this.fin();
        }
        if (e.badKey) return fail(r, 'key');
        if (e.no) {
          r.models.shift();
          if (e.day && (e.named || ![...live.values()].some(p => !p.done)))
            chrome.runtime
                .sendMessage({
                  type: 'spent',
                  model,
                  out: true,
                  limit: +(e.message.match(/limit: (\d+)\b(?! tokens)/)?.[1] || 0)
                })
                .catch(() => {});
          else
            r.why = 'voice';
        }  // refused: the other model at once, and after it the voice on this computer; no waiting for the
           // next minute. While a stopped reading still comes, only a refusal that names the day writes the
           // model off for the day
        else if (
            tries > 3 || e.slow || !this.n && Date.now() > till ||
            e instanceof TypeError && (tries || !navigator.onLine)) {
          r.models = [];
          r.why = e instanceof TypeError ? 'offline' : 'voice';
        } else if (r.models.length > 1 && !(e instanceof TypeError))
          r.models.push(r.models.shift());  // one model is overloaded: the other one, at once
        else
          await new Promise(ok => setTimeout(ok, 1500));
        if (this.n) {
          till = Date.now() + 8000;
          this.back(r);
          listen({id: this.id, words: this.said.flatMap(s => s.split(' '))});
        }
      }
    }
  }
}
function fail(r, why, more) {
  if (R !== r) return;
  hush.pause();
  r.failed = why;
  tell('state', {state: 'error', why, more: String(more || '').slice(0, 200)});
}
function pump() {  // plays the next piece as soon as it is there
  const r = R;
  if (!r || r.paused || r.playing) return;
  const part = r.parts[r.p];
  if (r.want != null) {
    const s = part.start(r.want);
    if (r.want && !s.sure) return tell('state', {state: 'waiting'});
    const t = r.want ? s.t : 0;
    if (part.cut <= t + .01 && !part.more(t + .01)) return tell('state', {state: 'waiting'});
    r.seg = Math.max(0, part.segs.findLastIndex(x => x.from <= t + .01));
    r.skip = Math.max(0, t - part.segs[r.seg].from - .04);
    r.want = null;
  }
  if (!part.segs[r.seg]) part.more();
  const s = part.segs[r.seg];
  if (!s) {
    if (part.done) {
      if (r.p + 1 < r.parts.length) {
        r.p++;
        r.seg = 0;
        r.parts[r.p].load(r);
        return pump();
      }
      r.over = true;
      return tell('state', {state: 'done'});
    }
    return tell('state', {state: 'waiting'});
  }
  if (r.by !== part.by) {
    r.by = part.by;
    tell('voice', {by: r.by, why: r.why});
  }
  r.playing = true;
  r.pace = 1;
  since = Date.now();
  audio.src = s.url;
  audio.defaultPlaybackRate = audio.playbackRate = r.speed;
  audio.currentTime = r.skip || 0;
  r.skip = 0;
  audio.play().catch(e => {
    if (e.name !== 'AbortError') fail(r, 'voice', e.message);
  });
  tell('state', {state: 'playing'});
  follow();
}
audio.onpause = () => {
  const r = R;
  if (r?.playing && !r.paused && !r.rest && !audio.ended && audio.src && audio.readyState > 2 &&
      audio.paused) {
    r.paused = true;
    tell('state', {state: 'paused'});
  }
};  // the pause key of the keyboard, or an earbud taken out
audio.onplaying = () => {
  hush.pause();
  const r = R;
  if (r?.still != null) return go(r.still);
  if (r?.playing && r.paused && !audio.paused) {
    r.paused = false;
    since = Date.now();
    tell('state', {state: 'playing'});
    follow();
  }
};  // and its play key
audio.onended = () => {
  if (!R) return;
  R.parts[R.p]?.note();
  R.playing = false;
  R.seg++;
  pump();
};
let was = 0, since = 0, timer;
function follow() {  // marks the word that is spoken now, and comes back when the next one begins
  clearTimeout(timer);
  const r = R;
  if (!r || !r.playing || r.paused) return;
  const c = audio.currentTime;
  if (c !== was) {
    was = c;
    since = Date.now();
  } else if (Date.now() - since > 3000) {
    since = Date.now();
    console.warn('the sound stood still: started again');
    r.skip = c;
    r.playing = false;
    return pump();
  }  // never stuck in silence
  const part = r.parts[r.p], s = part.segs[r.seg], t = s.from + c;
  if (t >= s.stop) {
    audio.pause();
    r.playing = false;
    r.seg++;
    return pump();
  }
  const {k, w, next} = part.now(t), id = part.first + k;
  if (id !== r.said) {
    r.said = id;
    r.word = -1;
    tell('at', {id});
    part.note();
  }
  if (w >= 0 && w !== r.word) {
    r.word = w;
    tell('word', {id, w});
  }
  const f = w < 0 ? 1 : part.pace(k, w);
  if (f !== r.pace) {
    r.pace = f;
    audio.playbackRate = r.speed / f;
  }
  if (w >= 0 && part.rest(k, w, t)) {
    clearTimeout(r.rest);
    r.rest = setTimeout(() => {
      r.rest = 0;
      if (R === r && r.playing && !r.paused) audio.play().catch(() => {});
    }, MORE / r.speed * 1000);
    audio.pause();
  }
  if (part.done && part.n / RATE - t < 40 * r.speed && r.parts[r.p + 1]) r.parts[r.p + 1].load(r);
  if (s.to - t < r.speed && !part.segs[r.seg + 1] && !part.more() && part.done && r.parts[r.p + 1]?.n &&
      !r.parts[r.p + 1].segs.length)
    r.parts[r.p + 1].more();
  timer = setTimeout(
      follow,
      Math.max(
          10,
          Math.min(
              60,
              (Math.min(s.stop ?? Infinity, next == null ? Infinity : next - LEAD) - t) / audio.playbackRate *
                  1000)));
}
// still: it is paused and stays so, only the place moves (back, next); nothing is asked for until play is
// pressed
function go(id, still) {
  const r = R;
  if (!r) return;
  id = Math.max(0, Math.min(id, r.total - 1));
  r.playing = false;
  audio.pause();
  r.over = false;
  if (still) {
    r.still = id;
    return tell('state', {state: 'paused'});
  }
  r.still = null;
  r.p = r.parts.findLastIndex(p => p.first <= id);
  r.want = id - r.parts[r.p].first;
  r.said = -1;
  r.parts[r.p].load(r);
  r.paused = false;
  pump();
}
// Google's sample of a voice, at the speed they read with; a reading waits meanwhile
const taste = new Audio();
taste.preservesPitch = true;
let tasted = null;
const enough = failed => {
  taste.pause();
  tasted?.({failed: failed === true});
  tasted = null;
};
function sample({voice, speed}, over) {
  enough();
  if (!voice) return over({});
  const r = R;
  if (r && !r.paused && !r.over) {
    r.paused = true;
    hush.pause();
    audio.pause();
    tell('state', {state: 'paused'});
  }
  tasted = over;
  taste.src = ReadAloudChoices.sample(voice);
  taste.defaultPlaybackRate = taste.playbackRate = speed;
  taste.onended = () => enough();
  taste.onerror = () => enough(true);
  taste.play().catch(e => {
    if (e.name !== 'AbortError') enough(true);
  });
}
function stop() {
  enough();
  hush.pause();
  const r = R;
  R = null;
  if (!r) return;
  r.stop.abort();
  audio.pause();
  audio.removeAttribute('src');
  r.parts.forEach(p => p.asked && !p.whole ? p.goOn(r.voice) : p.forget());
}
let line = Promise.race([
  kept.ready, new Promise(ok => setTimeout(ok, 2000))
]);  // one order after the other, the first once it is known what is kept
chrome.runtime.onMessage.addListener((m, _, answer) => {
  if (m.to !== 'player') return;
  if (m.type === 'sample') {
    sample(m, answer);
    return true;
  }
  if (m.type === 'wake') return void mac().then(x => x.wake()).catch(() => {});
  const done = line = line.then(() => order(m)).catch(e => console.warn(e));
  if (m.what === 'stop') {
    done.then(() => answer(!live.size));
    return true;
  }
});  // stop answers whether this page may be closed; when something still comes, it says so later (rested)
async function order(m) {
  if (m.type === 'read') {
    stop();
    let first = 0;
    const level = new Level();
    const cut = () => {
      try {
        return kept.recut(m.parts, m.voice, [...kept.all(), ...[...live.values()].map(p => p.card())]);
      } catch (e) {
        console.warn(e);
        return m.parts.map(paras => ({paras}));
      }
    };
    const looked = async () => {
      for (;;) {
        const c = cut();
        const old = kept.all().filter(e => !e.fine && !live.has(e.id) && c.some(p => p.from?.[0] === e.id));
        if (!old.length) return c;
        for (const e of old) await kept.fine(e.id, e.said, hear);
      }
    };
    const list = (await looked()).map(({paras, from}) => {
      const p = new Part(paras.flat(), first, level);
      p.pieces = paras.map(x => x.join(' '));
      p.paras = paras;
      p.from = from;
      first += p.said.length;
      return p;
    });
    R = {
      parts: list,
      total: first,
      p: 0,
      seg: 0,
      said: -1,
      speed: m.speed,
      asides: new Map(m.asides || []),
      voice: m.voice,
      key: m.key,
      models: m.models,
      stop: new AbortController(),
      paused: false,
      playing: false,
      by: null,
      why: 'limit'
    };
    if (!m.models.length && !list[0].from) mac().then(x => x.wake()).catch(() => {});
    tell('state', {state: 'waiting'});
    hush.play().catch(() => {});
    go(m.at || 0);
    return;
  }
  const r = R;
  if (!r) return;
  if (m.what === 'pause') {
    r.paused = true;
    hush.pause();
    audio.pause();
    tell('state', {state: 'paused'});
  } else if (m.what === 'resume') {
    enough();
    r.paused = false;
    if (r.still != null)
      go(r.still);
    else if (r.over)
      go(0);
    else if (r.playing) {
      since = Date.now();
      audio.play().catch(() => {});
      tell('state', {state: 'playing'});
      follow();
    } else
      pump();
  } else if (m.what === 'speed') {
    r.speed = m.value;
    audio.playbackRate = m.value / (r.pace || 1);
  } else if (m.what === 'jump')
    go(m.value);
  else if (m.what === 'move')
    go(m.value, true);
  else if (m.what === 'stop')
    return stop();
}
listen({warm: true});  // the ear is ready before the first sound comes
