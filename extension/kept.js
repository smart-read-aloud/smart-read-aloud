// What Google has read once is kept on this computer and can be heard again from any of its sentences without
// a new reading.
import {RATE} from './gemini.js';
import {again} from './again.js';
const MOST = 500e6, GAP = .12;  // about 50 readings of three minutes; GAP: a sentence is cut out so long
                                // before its first word, inside the pause
// s: the sound and the moment of every word. t: what was said and where each sentence begins; small, so all
// of it is at hand (index) before a reading starts
const db = globalThis.indexedDB ? new Promise((ok, no) => {
  const q = indexedDB.open('sound', 2);
  q.onupgradeneeded = () => {
    for (const n of 'st')
      if (!q.result.objectStoreNames.contains(n)) q.result.createObjectStore(n);
  };
  q.onsuccess = () => ok(q.result);
  q.onerror = () => no(q.error);
  q.onblocked = () => no(new Error('the store is held open elsewhere'));
}) :
                                  null;
db?.catch(() => {});  // without the store nothing is kept, and the reader reads all the same
const store = async (n, mode, f) => {
  const x = (await db).transaction(n, mode), q = f(x.objectStore(n));
  return new Promise((ok, no) => {
    if (mode === 'readwrite')
      x.oncomplete = () => ok(q.result);
    else
      q.onsuccess = () => ok(q.result);
    q.onerror = x.onabort = () => no(q.error || x.error);
  });
};  // a write is over when all of it is stored: a large sound takes longer than the answer to its request,
    // and this page may be closed right after
let index = [];
const note = async e => {
  index = [...index.filter(x => x.id !== e.id), e];
  await store('t', 'readwrite', t => t.put(e, e.id));
};
let older = [];
export const ready = db ?
    (async () => {
      const ids = await store('s', 'readonly', s => s.getAllKeys());
      index = (await store('t', 'readonly', t => t.getAll())).filter(x => ids.includes(x.id));
      older = ids.filter(id => !index.some(x => x.id === id));
    })().catch(e => console.warn('kept:', e)) :
    Promise.resolve();
ready
    .then(async () => {
      for (const id of older) {
        const v = await get(id);
        if (v) await note({id, at: v.at, size: v.sound.byteLength});
      }
    })
    .catch(() => {});  // readings kept by an earlier version, without their text: they are heard again only
                       // from the same start. Nobody waits for this
export const name =
    async (voice, said) => [...new Uint8Array(await crypto.subtle.digest(
                                'SHA-256', new TextEncoder().encode(voice + '\n' + said.join('\n'))))]
                               .map(b => b.toString(16).padStart(2, '0'))
                               .join('');
export const all = () => index;
export const drop = async id => {
  try {
    index = index.filter(x => x.id !== id);
    for (const n of 'st') await store(n, 'readwrite', x => x.delete(id));
  } catch (e) {
    console.warn('kept:', e);
  }
};
export const get = id => store('s', 'readonly', s => s.get(id)).catch(() => null);
// Readings kept by a version before 0.6.6 can have two faults. The voice may begin again in their middle
// (again.js), and every sentence after that place sounds as another one: those are thrown away. And the
// moments of their words may be wrong from some place on (the ear's narrow setting, phones.js), and with them
// the places where they are cut: these are looked for anew. Each is looked through once, when it is next
// wanted (some 5 s for an explanation), and noted as fine; what is kept since then was looked through while
// it came. hear(sound, said): the ear; it answers the moments, or null
export async function fine(id, said, hear) {
  const e = index.find(x => x.id === id);
  if (e?.fine) return true;
  const v = await get(id);
  if (!v) {
    if (e) await drop(id);
    return false;
  }
  const text = e?.said || said, sound = new Int16Array(v.sound);
  if (again(sound, text) >= 0) {
    console.warn('kept: a reading that begins again is thrown away');
    await drop(id);
    return false;
  }
  const at = v.words && await hear(sound, text) || undefined;
  try {
    if (v.words) await store('s', 'readwrite', s => s.put({...v, words: at}, id));
    await note({
      id,
      at: v.at,
      size: v.sound.byteLength,
      ...e,
      starts: at && e?.said ? begins(text, at) : undefined,
      fine: true
    });
  } catch (x) {
    console.warn('kept:', x);
  }
  return true;
}
const count = s => s.split(' ').length;
const begins = (said, at) => {
  let n = 0;
  return said.map(s => {
    const t = at[n];
    n += count(s);
    return t;
  });
};

export async function keep(id, voice, said, sound, words) {
  try {
    const at = Date.now();
    await store('s', 'readwrite', s => s.put({at, sound, words}, id));
    await note(
        {id, at, size: sound.byteLength, voice, said, starts: words && begins(said, words), fine: true});
    let sum = 0;
    for (const e of [...index].sort((a, b) => b.at - a.at))
      if ((sum += e.size) > MOST) await drop(e.id);
  } catch (e) {
    console.warn('kept:', e);
  }
}
// the moment of every word, found a little later than the sound: from then on it can be heard from any
// sentence
export async function words(id, at) {
  try {
    const v = await get(id), e = index.find(x => x.id === id);
    if (!v || v.words) return;
    await store('s', 'readwrite', s => s.put({...v, words: at}, id));
    if (e?.said) await note({...e, starts: begins(e.said, at)});
  } catch (e) {
    console.warn('kept:', e);
  }
}
// n sentences of a kept reading from its sentence j on, as a reading of their own
export async function piece([id, j, n]) {
  const e = index.find(x => x.id === id), v = e?.starts && await get(id);
  if (!v?.words) return null;
  const s = new Int16Array(v.sound);
  const first = k => e.said.slice(0, k).reduce((a, t) => a + count(t), 0);
  const lo = j ? Math.max(0, Math.round((e.starts[j] - GAP) * RATE)) : 0;
  const hi = j + n < e.said.length ? Math.round((e.starts[j + n] - GAP) * RATE) : s.length;
  return {
    sound: s.slice(lo, hi).buffer,
    words:
        Float32Array.from(v.words.slice(first(j), first(j + n)), t => t < 0 ? t : Math.max(0, t - lo / RATE))
  };
}

// The page cuts a text into parts, each one reading of Google: parts [[[sentence, ...] paragraph, ...] part,
// ...]. Here they are cut anew, so that what is kept is not asked for again: [{ paras, from }], from: [id,
// first sentence, how many] of a kept reading, or of one that still comes (live): of that only up to its end,
// since nobody knows yet where a sentence in it will end. Never more readings than the page's own cut would
// take
export function recut(parts, voice, list = index) {
  const plain = parts.map(paras => ({paras}));
  const own = list.filter(r => r.voice === voice && r.starts);
  const all = [];
  const where = new Map();
  if (!own.length) return plain;
  for (const p of parts.flat()) {
    const w = p.reduce((a, s) => a + count(s), 0);
    p.forEach((text, k) => all.push({text, w: count(text), para: k ? 0 : w}));
  }
  for (const r of own)
    r.said.forEach((t, j) => {
      if (!j || r.starts[j] >= 0) where.set(t, [...(where.get(t) || []), [r, j]]);
    });
  const runs = [];
  for (let i = 0; i < all.length;) {
    let best = {i, n: 1}, most = 0;  // from here on: the kept reading that goes on longest with the same
                                     // sentences, up to a place where it can be cut
    for (const [r, j] of where.get(all[i].text) || [])
      for (let n = 1, good = 0;; n++) {
        const end = j + n === r.said.length;
        if (end || !r.live && r.starts[j + n] >= 0) good = n;
        if (good > most) best = {i, n: most = good, from: [r.id, j, good]};
        if (end || i + n === all.length || r.said[j + n] !== all[i + n].text) break;
      }
    runs.push(best);
    i += best.n;
  }
  const size = u => all.slice(u.i, u.i + u.n).reduce((a, s) => a + s.w, 0);
  for (let x = runs.length - 2; x >= 0; x--)
    if (runs[x].from && !runs[x + 1].from && size(runs[x]) < 100)
      delete runs[x].from;  // a short kept piece before something that must be asked for goes with it: alone
                            // it would be over before Google has answered
  const out = [];
  let open = null, n = 0;
  for (const u of runs) {
    if (u.from) out.push(open = {from: u.from, paras: []});
    for (const s of all.slice(u.i, u.i + u.n)) {
      if (!u.from && (!open || open.from || s.para && n + s.para > 500)) {
        out.push(open = {paras: []});
        n = 0;
      }
      if (s.para || !open.paras.length) open.paras.push([]);
      open.paras.at(-1).push(s.text);
      n += s.w;
    }
  }
  const same = (a, b) => a.length === b.length && a.every((t, k) => t === b[k]);
  const asks = out.filter(p => !p.from).length;
  const before = parts.filter(p => !own.some(r => same(r.said, p.flat()))).length;
  return asks < before || asks === before && asks && out[0].from ? out : plain;
}
