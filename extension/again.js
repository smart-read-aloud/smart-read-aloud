// Does a reading begin again from its beginning? Google's voice sometimes breaks off in the middle of a
// sentence and starts over with the first word of the text, inside one and the same answer and without a sign
// in the stream (seen in a real reading; Google's page on streaming knows none). The same voice says the same
// words nearly the same way: the first seconds of the sound are looked for in all that comes after them, at
// up to twice or half the pace (dynamic time warping). Four minutes of sound take 0.2 to 0.6 s, a second of
// it as it comes some ms
const RATE = 24000;
const HOP = 480;
const SIZE = 512;
const BANDS = 24;
const KEEP = 12;
const STEP = HOP / RATE;  // a picture of the sound every 20 ms, of 43 ms of it at half the rate; KEEP: what
                          // is left of it, the shape of the spectrum without its loudness
export const SAME = .37;  // 0: the same sound. Measured with test/sync-measure.mjs: begun again at most 0.32,
                          // never begun again at least 0.41 (Google's voice: 0.45)
const words = s => s.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);
// what is looked for: [how many seconds from the first word on, up to which second of the sound]. About 6
// seconds, at least 8 words. Where the text itself says nearly the same words again further on, those only up
// to well before that place, and for all of the sound so many more that it does not say them twice, if 48
// words are enough for that (the last lines of an explanation may say its beginning once more, word for
// word). None: a word or two, it cannot be told
export function stretch(said) {
  const text = words(said.join(' '));
  const all = Uint16Array.from(text, (w => x => w.get(x) ?? (w.set(x, w.size), w.size - 1))(new Map()));
  const time = n => text.slice(0, n).reduce((a, w) => a + .0635 * (w.length + 1), 0);
  let n = 8;
  while (n < all.length && time(n) < 6) n++;
  if (n >= all.length) return time(n) < 2 ? [] : [[time(n) * .8, Infinity]];
  const next = n => Math.min(twice(all, n), twice(all, Math.ceil(n * .6)));
  const until = time(next(n)) * .6;
  const out = [];
  if (next(n) === Infinity) return [[time(n), Infinity]];
  if (until > 2 * time(n)) out.push([time(n), until]);  // 0.6: a slow voice says fewer words in that time
  for (let m = n + 1; m <= 48 && m < all.length; m++)
    if (next(m) === Infinity) {
      out.push([time(m), Infinity]);
      break;
    }
  return out;
}
// at which word of the text does half of its first n words stand together once more, in the same order and at
// most 2 words shifted?
function twice(all, n) {
  const most = new Uint8Array(n + 1);
  for (let o = 3; o < all.length; o++) {
    most.fill(0);
    for (let x = 1; x < n + 3 && o + x <= all.length; x++) {
      const hi = Math.min(n, x + 2), lo = Math.max(1, x - 2);
      if (lo > n) break;
      if (hi === x + 2) most[hi] = most[hi - 1];
      let was = most[lo - 1];
      for (let i = lo; i <= hi; i++) {
        const up = most[i];
        most[i] = Math.max(up, most[i - 1], all[o + x - 1] === all[i - 1] ? was + 1 : 0);
        was = up;
      }
    }
    if (Math.max(...most) >= n / 2) return o;
  }
  return Infinity;
}

const list = (n, f) => Float32Array.from({length: n}, (_, i) => f(i));
const HANN = list(SIZE, i => .5 - .5 * Math.cos(2 * Math.PI * i / SIZE));
const COS = list(SIZE / 2, i => Math.cos(2 * Math.PI * i / SIZE));
const SIN = list(SIZE / 2, i => -Math.sin(2 * Math.PI * i / SIZE));
const BACK = Uint16Array.from(
    {length: SIZE}, (_, i) => parseInt([...i.toString(2).padStart(9, '0')].reverse().join(''), 2));
const mel = f => 2595 * Math.log10(1 + f / 700);
const EDGE = list(
    BANDS + 2,
    i =>
        700 * (10 ** ((mel(120) + (mel(5600) - mel(120)) * i / (BANDS + 1)) / 2595) - 1) / (RATE / 2 / SIZE));
const WAVES = Array.from(
    {length: KEEP},
    (_, k) => list(BANDS, b => (1 + .3 * k) * Math.cos(Math.PI * (k + 1) * (b + .5) / BANDS)));
const re = new Float32Array(SIZE);
const im = new Float32Array(SIZE);
const sum = a => a.reduce((x, y) => x + y, 0);
function bands(s, o) {  // the energy in each band of the piece of sound that begins at sample o
  for (let i = 0; i < SIZE; i++) {
    re[BACK[i]] = (s[o + 2 * i] + s[o + 2 * i + 1]) * HANN[i];
    im[i] = 0;
  }
  for (let n = 2; n <= SIZE; n *= 2) {
    const h = n / 2, k = SIZE / n;
    for (let a = 0; a < SIZE; a += n)
      for (let j = 0; j < h; j++) {
        const c = COS[j * k];
        const d = SIN[j * k];
        const x = a + j;
        const y = x + h;
        const r = re[y] * c - im[y] * d;
        const q = re[y] * d + im[y] * c;
        re[y] = re[x] - r;
        im[y] = im[x] - q;
        re[x] += r;
        im[x] += q;
      }
  }
  const e = new Float32Array(BANDS);
  for (let b = 0; b < BANDS; b++) {
    const lo = EDGE[b], mid = EDGE[b + 1], hi = EDGE[b + 2];
    for (let f = Math.ceil(lo); f < hi; f++)
      e[b] += (re[f] * re[f] + im[f] * im[f]) * (f < mid ? (f - lo) / (mid - lo) : (hi - f) / (hi - mid));
  }
  return e;
}

class Look {
  constructor([long, until]) {
    this.n = Math.round(long / STEP);
    this.until = until;
    this.rest = new Int16Array(0);
    this.first = [];
    this.t = 0;
    this.at = -1;
    this.best = 9;
  }
  add(s) {
    if (this.at >= 0) return this.at;
    const all = new Int16Array(this.rest.length + s.length);
    all.set(this.rest);
    all.set(s, this.rest.length);
    let o = 0;
    for (; o + 2 * SIZE <= all.length && this.at < 0 && this.t * STEP < this.until; o += HOP, this.t++)
      this.ref ? this.look(this.shape(bands(all, o))) : this.begin(bands(all, o));
    this.rest = this.t * STEP < this.until ? all.slice(o) : new Int16Array(0);
    return this.at;
  }
  get over() {
    return this.t * STEP >= this.until;
  }
  // up to here it is good, as far as can be told by now: 2 s less than has come, and less still where the
  // last seconds may be the first ones once more
  get sure() {
    if (this.at >= 0) return this.at;
    if (!this.ref) return 0;
    const {c, s} = this.rows[1];
    let to = this.t - 100, all = 0;
    for (let i = 0; i < this.n; i++) {
      all += this.w[i];
      if (i > 74 && c[i] / all < SAME + .08) to = Math.min(to, s[i]);
    }
    return Math.max(0, to) * STEP;
  }
  begin(e) {  // the first seconds, from the first tone on: what is looked for afterwards
    const {first, n} = this;
    if (!first.length && sum(e) < 1e9) return;
    first.push(e);
    if (first.length < n) return;
    const loud = sum(first.map(sum)) / n;
    this.floor = loud / BANDS * 1e-3;
    const c = first.map(x => this.shape(x));
    this.mean = c[0].map((_, k) => sum(c.map(x => x[k])) / n);
    this.ref = c.map(x => this.even(x));
    this.w = first.map(x => sum(x) < loud * .003 ? .25 : 1);
    this.all = sum(this.w);
    this.rows = [0, 1, 2].map(
        () => ({d: new Float32Array(n).fill(1e9), c: new Float32Array(n).fill(1e9), s: new Int32Array(n)}));
    this.first = null;
  }  // w: silence is like any other silence, so it says little
  shape(e) {
    const l = e.map(x => Math.log(x + this.floor)), c = new Float32Array(KEEP);
    for (let k = 0; k < KEEP; k++)
      for (let b = 0; b < BANDS; b++) c[k] += WAVES[k][b] * l[b];
    return this.ref ? this.even(c) : c;
  }
  even(c) {
    let q = 1e-6;
    for (let k = 0; k < KEEP; k++) {
      c[k] -= this.mean[k];
      q += c[k] * c[k];
    }
    q = 1 / Math.sqrt(q);
    for (let k = 0; k < KEEP; k++) c[k] *= q;
    return c;
  }
  // one step of the comparison, for the picture x. d[i]: how far it is from picture i of the beginning; c[i]:
  // the sum of that over the first i pictures, on the best way that ends now; s[i]: where that way begins
  look(x) {
    const {ref, w, n} = this, [a, b, now] = this.rows, {d, c, s} = now;
    this.rows = [b, now, a];
    for (let i = 0; i < n; i++) {
      const r = ref[i];
      let q = 1;
      for (let k = 0; k < KEEP; k++) q -= r[k] * x[k];
      d[i] = q *= w[i];
      if (!i) {
        c[0] = q;
        s[0] = this.t;
        continue;
      }
      let m = b.c[i - 1] + q, from = b.s[i - 1];
      const slow = a.c[i - 1] + (b.d[i] + q) / 2;
      const fast = i > 1 ? b.c[i - 2] + d[i - 1] + q : 1e9;
      if (slow < m) {
        m = slow;
        from = a.s[i - 1];
      }
      if (fast < m) {
        m = fast;
        from = b.s[i - 2];
      }
      c[i] = m;
      s[i] = from;
    }
    const far = c[n - 1] / this.all;
    if (far < this.best) {
      this.best = far;
      this.where = s[n - 1] * STEP;
    }
    if (far < SAME) this.at = this.where;
  }
}
export class Again {
  constructor(said) {
    this.looks = stretch(said).map(x => new Look(x));
  }
  // more of the sound; answers the second at which it begins again, -1 as long as it does not
  add(s) {
    for (const l of this.looks)
      if (l.add(s) >= 0) return l.at;
    return -1;
  }
  // the second up to which the sound is good for certain
  get sure() {
    return this.looks.at(-1)?.over ?? true ? Infinity : Math.max(...this.looks.map(l => l.sure));
  }
}
export const again = (sound, said) => new Again(said).add(sound);
