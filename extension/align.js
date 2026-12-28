// Finds where each sentence starts in the sound: by its expected length and by the pauses.
export class Pauses {
  constructor(rate) {
    this.F = Math.round(rate / 50);
    this.rest = [];
    this.level = [];
  }
  add(s) {
    let k = 0;
    const all = this.rest.length ? Int16Array.from([...this.rest, ...s]) : s;
    for (; k + this.F <= all.length; k += this.F) {
      let q = 0;
      for (let i = k; i < k + this.F; i++) q += all[i] * all[i];
      this.level.push(Math.sqrt(q / this.F));
    }
    this.rest = Array.from(all.subarray(k));
  }
  get length() {
    return this.level.length * .02;
  }
  list(min = .14) {
    const e = this.level;
    if (!e.length) return [];
    const th = [...e].sort((a, b) => a - b)[Math.floor(e.length * .8)] * .06;
    const out = [];
    let st = -1;
    for (let i = 0; i < e.length; i++) {
      if (e[i] < th) {
        if (st < 0) st = i;
      } else if (st >= 0) {
        if ((i - st) * .02 >= min && st > 0) out.push({at: st * .02, end: i * .02, len: (i - st) * .02});
        st = -1;
      }
    }
    return out;
  }
}
export const weight = t => (t.match(/\p{L}/gu) || []).length + 4 * (t.match(/\p{N}/gu) || []).length +
    3 * (t.match(/[,(–—]/g) || []).length + 6 * (t.match(/[;:.!?]/g) || []).length + 4;
export function align(w, pauses, end, finished, pace = .0635) {
  const n = w.length;
  let starts = [0];
  for (let round = 0; round < 3; round++) {
    if (finished) pace = end / w.reduce((a, b) => a + b, 0);
    const cost = (d, i) => {
      const x = Math.log(Math.max(d, .05) / (w[i] * pace));
      return 9 * x * x * Math.min(3, Math.sqrt(w[i] / 40));
    };
    const gain = p => 1.6 * Math.min(p.len, 1);
    let row = [{c: 0, t: 0, from: null}], best = null;
    const tail = (s, i) => {
      const d = end - s.t;
      return finished ? (i === n - 1 ? cost(d, i) : 1e6) : d > w[i] * pace * 1.25 ? cost(d, i) : 0;
    };
    for (let i = 0; i < n && row.length; i++) {
      for (const s of row) {
        const c = s.c + tail(s, i);
        if (!best || c < best.c) best = {c, s};
      }
      const next = [];
      for (const p of pauses) {
        let b = null;
        for (const s of row) {
          const d = p.at - s.t;
          if (d <= 0 || d < .3 * w[i] * pace || d > 3 * w[i] * pace) continue;
          const c = s.c + cost(d, i) - gain(p);
          if (!b || c < b.c) b = {c, t: p.end, from: s};
        }
        if (b) next.push(b);
      }
      row = next;
    }
    starts = [];
    for (let s = best?.s; s; s = s.from) starts.unshift(s.t);
    if (finished || starts.length < 3) break;
    pace = starts.at(-1) / w.slice(0, starts.length - 1).reduce((a, b) => a + b, 0);
  }
  return starts;
}
