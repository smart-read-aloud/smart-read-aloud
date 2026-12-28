// Evens out the loudness: a voice drops inside parentheses and toward the end of a sentence; here every
// stretch of speech comes out about as loud as the rest. Pauses are left as they are.
const F = 480, WIDE = 14, MOST = 2.6, LEAST = .6;  // frames of 20 ms; a stretch is about 0.6 s; never more
                                                   // than 2.6 times louder or 0.6 times softer
export class Level {
  constructor() {
    this.sum = 0;
    this.n = 0;
  }
  even(s) {  // s: Int16Array of one piece, cut at pauses. Gives a new Int16Array
    const m = Math.floor(s.length / F);
    if (m < 5) return s;
    const q = new Float64Array(m);
    for (let i = 0; i < m; i++) {
      let a = 0;
      for (let j = i * F; j < (i + 1) * F; j++) a += s[j] * s[j];
      q[i] = a / F;
    }
    const top = Float64Array.from(q).sort()[Math.floor(m * .8)];
    const loud = q.map(x => x > top * .01 ? 1 : 0);
    for (let i = 0; i < m; i++)
      if (loud[i]) {
        this.sum += q[i];
        this.n++;
      }
    const goal = this.sum / this.n;
    if (!goal) return s;
    const g = new Float64Array(m);
    for (let i = 0; i < m; i++) {
      let a = 0, w = 0;
      for (let k = Math.max(0, i - WIDE); k <= Math.min(m - 1, i + WIDE); k++)
        if (loud[k]) {
          const h = 1 - Math.abs(k - i) / (WIDE + 1);
          a += q[k] * h;
          w += h;
        }
      g[i] = w > 1 ? Math.min(MOST, Math.max(LEAST, Math.sqrt(goal / (a / w)))) : 0;
    }
    for (let i = 1; i < m; i++)
      if (!g[i]) g[i] = g[i - 1];
    for (let i = m - 2; i >= 0; i--)
      if (!g[i]) g[i] = g[i + 1];
    if (!g[0]) return s;
    const out = new Int16Array(s.length);
    let peak = 1;
    for (let j = 0; j < s.length; j++) {
      const x = j / F - .5;
      const i = Math.max(0, Math.min(m - 1, Math.floor(x)));
      const z = Math.min(m - 1, i + 1);
      const f = Math.max(0, Math.min(1, x - i));
      const v = s[j] * (g[i] * (1 - f) + g[z] * f);
      peak = Math.max(peak, Math.abs(v));
      out[j] = Math.max(-32767, Math.min(32767, v));
    }
    if (peak > 32000)
      for (let j = 0; j < s.length; j++) {
        const x = j / F - .5;
        const i = Math.max(0, Math.min(m - 1, Math.floor(x)));
        const z = Math.min(m - 1, i + 1);
        const f = Math.max(0, Math.min(1, x - i));
        out[j] = s[j] * (g[i] * (1 - f) + g[z] * f) * 32000 / peak;
      }
    return out;
  }
}
