// Google's speech model: one request reads a whole passage and streams raw sound (24,000 samples a second, 16
// bit, mono).
export const RATE = 24000;
export const MODELS = ['gemini-3.8-flash-tts', 'gemini-3.8-flash-lite-tts'];
const URL_ = 'https://generativelanguage.googleapis.com/v1beta/interactions';

// Google's page of errors (ai.google.dev, api-errors): a refusal comes with an HTTP status or as an event in
// the stream, and its code is a word. A used-up day is "quota_exceeded" there; reported from use:
// "too_many_requests", with the day only in the text or in Retry-After
const LIMIT = /^(quota_exceeded|rate_limit_exceeded|too_many_requests)$/;
const NO =
    /^(safety|recitation|language|prohibited_content|spii|blocklist|content_blocked|invalid_request|failed_precondition|payment_required|parameter_unknown|not_found|model_not_found)$/;
export class SpeechError extends Error {
  constructor(status, message, code = '', wait = 0) {
    super(message);
    this.status = status;
    this.limit = status === 429 || LIMIT.test(code);
    this.badKey = status === 401 || status === 403 || code === 'authentication' ||
        code === 'permission_denied' || (status === 400 && /api key/i.test(message));
    this.named = wait > 3600 || /per ?day|daily (?:limit|quota|request)|retry in \d+h/i.test(message);
    this.day = this.limit &&
        (this.named ||
         code ===
             'quota_exceeded');  // the free readings of the day are used up, not only those of this minute.
                                 // named: the refusal itself speaks of the day; the code alone can also mean
                                 // too many at once (Google's page of limits, said there of its live voices)
    this.no = this.limit || NO.test(code) ||
        status >= 400 && status < 500;  // a clear no: asked again, this model would say the same
  }
}

// pieces: the paragraphs in order; they go out as one text with blank lines between them. onSound(Int16Array)
// is called as sound arrives. Resolves when the passage is finished. Gives up (error.slow) when no sound has
// come after `patience` ms, or none for 15 s after that: a network without internet, or a Google that does
// not answer, would otherwise leave them waiting for minutes. The first sound usually comes after 1.5 to 1.8
// s
export async function speak({signal, onSound, patience = 8000, ...o}) {
  const slow = new AbortController();
  let timer;
  const wait = ms => {
    clearTimeout(timer);
    timer = setTimeout(() => slow.abort(), ms);
  };
  wait(patience);
  try {
    return await ask({
      ...o,
      signal: AbortSignal.any([slow.signal, ...(signal ? [signal] : [])]),
      onSound: s => {
        wait(15000);
        onSound(s);
      }
    });
  } catch (e) {
    throw slow.signal.aborted && !signal?.aborted ?
        Object.assign(new SpeechError(504, 'no answer', 'deadline_exceeded'), {slow: true}) :
        e;
  } finally {
    clearTimeout(timer);
    slow.abort();
  }  // the line is hung up, also when the reader itself has had enough (onSound threw)
}
// Words these voices do not say right every time as they are written: "menses" was "MEN-siz", like "lenses",
// in 4 of 10 places of real readings. Such a word goes out as its sounds between slashes, the way Google's
// guide to these voices describes (aistudio.google.com, developer guide: "replace or follow the word with its
// International Phonetic Alphabet spelling inside /slashes/"). The page, the marking and what is kept have
// the page's own word. Only words that were heard wrong stand here
const SOUNDS = {
  menses: 'ˈmɛnsiːz',
  sequelae: 'sɪˈkwɛliː',
  embryonal: 'ɛmˈbraɪənəl',
  escherichia: 'ˌɛʃəˈrɪkiə',
  cotyledons: 'ˌkɑtəˈliːdənz',
  oocysts: 'ˈoʊəsɪsts',
  debrided: 'dɪˈbriːdɪd',
  gastroschisis: 'ɡæˈstrɑskəsɪs',
  pointes: 'pwɔnt'
};  // words these voices say wrong as written and right as sounds
export const sounded = t => t.replace(
    /(?<![\p{L}\p{N}\/'’-])\p{L}{4,}(?![\p{L}\p{N}\/'’-])/gu,
    w => Object.hasOwn(SOUNDS, w.toLowerCase()) ? `/${SOUNDS[w.toLowerCase()]}/` : w);
async function ask({key, model, voice, pieces, style = '', signal, onSound, onEvent}) {
  const note = style ? {annotations: [{type: 'speech_metadata', style}]} : {};
  const res = await fetch(URL_, {
    method: 'POST',
    signal,
    headers: {'x-goog-api-key': key, 'Content-Type': 'application/json'},
    body: JSON.stringify({
      model,
      stream: true,
      response_format: {type: 'audio'},
      generation_config: {speech_config: [{voice}]},
      input:
          [{type: 'user_input', content: [{type: 'text', text: pieces.map(sounded).join('\n\n'), ...note}]}]
    }),
  });
  if (!res.ok) {
    let m = await res.text(), code;
    try {
      ({message: m, code} = [].concat(JSON.parse(m))[0].error);
    } catch {
    }
    throw new SpeechError(res.status, m, String(code ?? ''), +res.headers.get('retry-after') || 0);
  }
  const reader = res.body.getReader(), dec = new TextDecoder();
  let buf = '', odd = null, samples = 0;
  for (;;) {
    const {done, value} = await reader.read();
    buf += done ? dec.decode() : dec.decode(value, {stream: true});
    const parts = buf.split(/\r?\n\r?\n/);
    buf = done ? '' : parts.pop();
    for (const p of parts) {
      const data = p.split(/\r?\n/).filter(l => l.startsWith('data:')).map(l => l.slice(5).trim()).join('');
      if (!data || data === '[DONE]') continue;
      let e;
      try {
        e = JSON.parse(data);
      } catch {
        continue;
      }
      if (e.error)
        throw new SpeechError(
            +e.error.code || 500, e.error.message || 'the voice stopped', String(e.error.code ?? ''));
      onEvent?.(e);
      if (e.delta?.type !== 'audio' || !e.delta.data) continue;
      let b = Uint8Array.from(atob(e.delta.data), c => c.charCodeAt(0));
      if (odd) {
        const j = new Uint8Array(odd.length + b.length);
        j.set(odd);
        j.set(b, odd.length);
        b = j;
        odd = null;
      }
      if (b.length % 2) {
        odd = b.slice(-1);
        b = b.slice(0, -1);
      }
      const s = new Int16Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length));
      samples += s.length;
      onSound(s);
    }
    if (done) break;
  }
  if (!samples) throw new SpeechError(500, 'no sound came back');
  return samples / RATE;
}

export function wav(chunks) {
  const n = chunks.reduce((a, c) => a + c.length, 0);
  const out = new Uint8Array(44 + n * 2);
  const d = new DataView(out.buffer);
  const w = (o, s) => [...s].forEach((c, i) => out[o + i] = c.charCodeAt(0));
  w(0, 'RIFF');
  d.setUint32(4, 36 + n * 2, true);
  w(8, 'WAVEfmt ');
  d.setUint32(16, 16, true);
  d.setUint16(20, 1, true);
  d.setUint16(22, 1, true);
  d.setUint32(24, RATE, true);
  d.setUint32(28, RATE * 2, true);
  d.setUint16(32, 2, true);
  d.setUint16(34, 16, true);
  w(36, 'data');
  d.setUint32(40, n * 2, true);
  let o = 44;
  for (const c of chunks) {
    out.set(new Uint8Array(c.buffer, c.byteOffset, c.length * 2), o);
    o += c.length * 2;
  }
  return out;
}
