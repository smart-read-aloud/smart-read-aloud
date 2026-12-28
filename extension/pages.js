// A PDF inside its own tab: the pages as Chrome shows them, and over them their text in reading order, so
// that the bar works here as on any page. Chrome hands the file over (mimeHandler); nothing is sent anywhere.
import * as pdfjs from './lib/pdf.min.mjs';
import {bits, layout} from './layout.js';
pdfjs.GlobalWorkerOptions.workerSrc = 'lib/pdf.worker.min.mjs';
const api = chrome.mimeHandler;
const main = document.querySelector('main');
const art = document.querySelector('article');
const info = await api.getStreamInfo();
const send = m => chrome.runtime.sendMessage(m).catch(() => {});
const page = () =>
    1 + Math.max(0, pages.findLastIndex(p => p.el.getBoundingClientRect().top < innerHeight / 2));
// back to Chrome's own viewer, at the page that is being looked at
async function back() {
  const n = pages.length ? page() : 1;
  if (n > 1 && /^https?:/.test(info.originalUrl)) {
    const url = info.originalUrl.split('#')[0] + '#page=' + n;
    if (await chrome.tabs.update(info.tabId, {url}).then(() => true, () => false)) {
      await new Promise(ok => setTimeout(ok, 200));
      return chrome.tabs.reload(info.tabId);
    }
  }
  api.abortAndFallbackToNativeHandler();
}
chrome.runtime.onMessage.addListener((m, _, answer) => {
  if (m.type === 'pdf?') answer(true);
});
await send({type: 'pdf', step: 'here'});
let doc;
try {
  doc = await pdfjs
            .getDocument({
              data: await (await fetch(info.streamUrl)).arrayBuffer(),
              wasmUrl: chrome.runtime.getURL('lib/wasm/'),
              useSystemFonts: true,
              verbosity: 0
            })
            .promise;
} catch (e) {
  await send({type: 'pdf', step: 'failed'});
  back();
  throw e;
}
document.title = decodeURIComponent(info.originalUrl.split(/[?#]/)[0].split('/').pop()) || 'PDF';
globalThis.ReadAloudClosed = back;
const css = document.createElement('style');
const plain = ReadAloudChoices.css.replace(/ color: #\w+; }/g, ' color: transparent; }');
const C = ReadAloudChoices;
const deep = (w, n) => `color-mix(in srgb, ${w} ${n}%, black)`;
css.textContent = plain + '\n' +
    Object.entries(C.colors)
        .map(
            ([c, [, w]]) => [['', 45], ['word', 85], ['here', 30]]
                                .map(
                                    ([p, n]) => `.dark *::highlight(${C.mark(c, p)}) { background-color: ${
                                        deep(w, n)}; color: transparent; }`)
                                .join('\n'))
        .join('\n');        /* on dark pages the mark lies behind letters that stay white */
document.head.append(css);  // on dark slides the marking lets the light letters through

// ---- the pages: drawn when they come near the window
const pen = new OffscreenCanvas(1, 1).getContext('2d');
const pages = [];
const first = await doc.getPage(1);
const W = first.getViewport({scale: 1}).width;
const S = Math.min(4 / 3, (innerWidth - 32) / W);
const place = v => ({width: v.width * S + 'px', height: v.height * S + 'px'});
for (let n = 1; n <= doc.numPages; n++) {
  const el = document.createElement('section');
  el.className = 'page';
  Object.assign(el.style, place(first.getViewport({scale: 1})));
  el.dataset.n = n;
  art.before(el);
  pages.push({el});
}
const dark = new Set();
const draw = async (n, el) => {
  const p = await doc.getPage(n);
  const v = p.getViewport({scale: S * Math.min(3, devicePixelRatio || 1)});
  const c = document.createElement('canvas');
  c.width = v.width;
  c.height = v.height;
  const g = c.getContext('2d');
  await p.render({canvasContext: g, canvas: c, viewport: v}).promise;
  el.replaceChildren(c);
  fit(n);
  {
    const d = g.getImageData(0, 0, c.width, c.height).data;
    let s = 0, k = 0;
    for (let i = 0; i < d.length; i += 4004) {
      s += d[i] + d[i + 1] + d[i + 2];
      k++;
    }
    if (s / k < 330) {
      dark.add(n);
      art.querySelectorAll(`[data-n="${n}"]`).forEach(e => e.classList.add('dark'));
    }
  }
};
// once a page is drawn its own fonts are there: with them, and the word spaces of its lines, every word of
// the text lies exactly on the drawn one
const onPage = new Map();
const fit = n => {
  for (const {s, b, size} of onPage.get(n) || []) {
    pen.font = `${size.toFixed(1)}px "${b.font}",Helvetica,sans-serif`;
    const gaps = b.s.split(' ').length - 1;
    const w = pen.measureText(b.s).width;
    const want = (b.x1 - b.x0) * S;
    const ws = gaps ? (want - w) / gaps : 0;
    s.style.font = pen.font;
    if (gaps && Math.abs(ws) < size * .6) {
      s.style.wordSpacing = ws.toFixed(2) + 'px';
      s.style.transform = '';
    } else
      s.style.transform = `scaleX(${(want / Math.max(1, w)).toFixed(3)})`;
  }
  onPage.delete(n);
};
const near = new IntersectionObserver(
    es => es.forEach(e => {
      const el = e.target;
      if (e.isIntersecting && !el.firstChild) {
        el.append('');
        draw(+el.dataset.n, el).catch(() => {});
      } else if (!e.isIntersecting && el.querySelector('canvas') && pages.length > 40)
        el.replaceChildren();
    }),
    {rootMargin: '1200px'});

// ---- letters of special fonts: some PDFs call a drawn β "b" and a μ "m". What is drawn decides: the
// letter's shape on the page is held against both
const GREEK = Object.fromEntries(
    [...'abgdezhqiklmnxprstufcywDGLPSFQYWX'].map((c, i) => [c, [...'αβγδεζηθικλμνξπρστυφχψωΔΓΛΠΣΦΘΨΩΞ'][i]]));
const shape = (g, w, h) => {
  const d = g.getImageData(0, 0, w, h).data;
  const on = (x, y) => d[(y * w + x) * 4 + 3] > 90 &&
      d[(y * w + x) * 4] + d[(y * w + x) * 4 + 1] + d[(y * w + x) * 4 + 2] < 420;
  let a = w, b = h, c = 0, e = 0;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++)
      if (on(x, y)) {
        a = Math.min(a, x);
        c = Math.max(c, x);
        b = Math.min(b, y);
        e = Math.max(e, y);
      }
  if (c <= a || e <= b) return null;
  const out = [];
  for (let j = 0; j < 24; j++)
    for (let i = 0; i < 18; i++)
      out.push(on(Math.round(a + (i + .5) / 18 * (c - a)), Math.round(b + (j + .5) / 24 * (e - b))));
  return {out, slim: (c - a) / (e - b)};
};
const like = (p, q) => {
  let both = 0, one = 0;
  p.out.forEach((x, i) => {
    if (x && q.out[i]) both++;
    if (x || q.out[i]) one++;
  });
  return both / one - .5 * Math.abs(p.slim - q.slim);
};
const drawn = ch => ['', 'italic ']
                        .flatMap(s => ['Times New Roman', 'Helvetica', 'Symbol'].map(f => {
                          const c = new OffscreenCanvas(160, 160), g = c.getContext('2d');
                          g.fillStyle = '#fff';
                          g.fillRect(0, 0, 160, 160);
                          g.fillStyle = '#000';
                          g.font = `${s}90px "${f}"`;
                          g.fillText(ch, 30, 105);
                          return shape(g, 160, 160);
                        }))
                        .filter(Boolean);
async function greek(all) {
  const by = new Map(), fix = {};
  let sum = 0;
  for (const p of all)
    for (const it of p.items)
      if (it.str?.trim()) {
        const f = by.get(it.fontName) || by.set(it.fontName, {n: 0, at: {}}).get(it.fontName);
        const s = it.str.trim();
        f.n += s.length;
        sum += s.length;
        if (s.length === 1 && GREEK[s])
          f.at[s] ||= {p: p.page, it};
        else
          f.long = true;
      }
  for (const [font, f] of by) {
    if (f.long && f.n > 40 || f.n > .02 * sum + 12) continue;
    for (const [ch, {p, it}] of Object.entries(f.at)) {
      const v = p.getViewport({scale: 1});
      const size = Math.hypot(it.transform[2], it.transform[3]);
      const k = 90 / size;
      const [x, y] = v.convertToViewportPoint(it.transform[4], it.transform[5]);
      const w = Math.ceil(it.width * k) + 4;
      const h = 150;
      const c = new OffscreenCanvas(w, h);
      const g = c.getContext('2d');
      g.fillStyle = '#fff';
      g.fillRect(0, 0, w, h);
      await p
          .render({
            canvasContext: g,
            viewport: p.getViewport({scale: k, offsetX: -x * k + 2, offsetY: -y * k + 105})
          })
          .promise;
      const s = shape(g, w, h);
      if (!s) continue;
      const best = c => Math.max(...drawn(c).map(q => like(s, q)));
      if (best(GREEK[ch]) > best(ch) + .04) (fix[font] ||= {})[ch] = GREEK[ch];
    }
  }
  return fix;
}

// ---- the text, laid over the pages in the order of reading
const px = n => n.toFixed(1) + 'px';
const box = (el, x0, y0, x1, y1) =>
    Object.assign(el.style, {left: px(x0), top: px(y0), width: px(x1 - x0), height: px(y1 - y0)});
const ends = ls =>
    [Math.min(...ls.map(l => l.x0)), Math.min(...ls.map(l => l.top)), Math.max(...ls.map(l => l.x1)),
     Math.max(...ls.map(l => l.bottom))];
function put(el, ls, at, ox, oy, n) {
  let said =
      '';  // the lines of a paragraph into it; a cut word is whole again, raised citations are not read
  ls.forEach((l, i) => l.b.forEach((b, k) => {
    const lone = k && (b.space || b.x0 - l.b[k - 1].x1 > .13 * b.size);
    if (lone) {
      el.append(' ');
      said += ' ';
    }
    const cite = b.up && !/\d\s*$|(^|[^\p{L}])[mckµμn]?m$/u.test(said) &&
        /^[\s,–-]*[\[(]?(\d{1,3}|[a-h]|[*†‡§¶])([\s,–-]+(\d{1,3}|[a-h]))*[\])]?[\s,–-]*$/.test(
            b.s);
    const s = document.createElement(b.up && !cite && /\d\s*$/.test(said) ? 'sup' : 'span');
    const size = b.size * 1.06 * S;
    let t = b.s;
    if (k === l.b.length - 1 && l.cut === 'drop') t = t.replace(/-$/, '');
    s.dataset.bit = '';
    if (cite) s.setAttribute('aria-hidden', 'true');
    s.textContent = t;
    s.style.font = `${size.toFixed(1)}px/1 Helvetica,sans-serif`;
    pen.font = `${size.toFixed(1)}px Helvetica,sans-serif`;
    s.style.left = px(at(l).x + b.x0 * S - ox);
    s.style.top = px(at(l).y + (b.y - .84 * b.size) * S - oy);
    s.style.transform = `scaleX(${((b.x1 - b.x0) * S / Math.max(1, pen.measureText(b.s).width)).toFixed(3)})`;
    el.append(s);
    (onPage.get(n) || onPage.set(n, []).get(n)).push({s, b, size});
    if (!cite) said += t;
    if (k === l.b.length - 1 && l.cut === ' ') {
      el.append(' ');
      said += ' ';
    }
  }));
}
function lay(blocks, from) {
  const mr = main.getBoundingClientRect();
  const spot = blocks.map(b => {
    const r = pages[b.page + from].el.getBoundingClientRect();
    return {x: r.left - mr.left, y: r.top - mr.top};
  });
  let open = null;
  blocks.forEach((b, i) => {
    const o = spot[i];
    const at = () => o;
    const n = b.page + from + 1;
    const frame = (el, ls) => {
      el.dataset.n = n;
      if (dark.has(n)) el.classList.add('dark');
      const [x0, y0, x1, y1] = ends(ls), x = o.x + x0 * S, y = o.y + y0 * S;
      box(el, x, y, x + (x1 - x0) * S, y + (y1 - y0) * S);
      return [x, y];
    };
    if (open && !b.cells)
      put(open.el, b.lines, at, ...open.o, n);
    else if (b.cells) {
      const t = b.table;
      if (!t)
        for (const r of b.rows) {
          const p = document.createElement('p'), q = frame(p, r);
          r.forEach((c, k) => {
            if (k) p.append(', ');
            put(p, [c], at, ...q, n);
          });
          art.append(p);
        }
      else {
        const el = document.createElement('table'), q = frame(el, b.rows.flat());
        t.forEach((row, r) => {
          const tr = document.createElement('tr'), all = row.flat();
          tr.style.cssText = 'left:0;top:0;width:100%;height:100%;pointer-events:none';
          row.forEach(ls => {
            const td = document.createElement(r ? 'td' : 'th');
            td.style.pointerEvents = 'auto';
            if (ls.length) {
              const [x, y] = frame(td, ls);
              td.style.left = px(x - q[0]);
              td.style.top = px(y - q[1]);
              put(td, ls, at, x, y, n);
            } else
              box(td, 0, 0, 3, 3);
            tr.append(td);
          });
          (r ? el.tBodies[0] || el.appendChild(document.createElement('tbody')) :
               el.appendChild(document.createElement('thead')))
              .append(tr);
        });
        art.append(el);
      }
    } else {
      const p = document.createElement('p'), q = frame(p, b.lines);
      put(p, b.lines, at, ...q, n);
      art.append(p);
      open = {el: p, o: q};
    }
    if (!b.more) open = null;
  });
}
const CHUNK = 60;
let begun = false;
for (let a = 0; a < doc.numPages; a += CHUNK) {
  const part = await Promise.all(pages.slice(a, a + CHUNK).map(async (_, i) => {
    const page = await doc.getPage(a + i + 1), v = page.getViewport({scale: 1});
    Object.assign(pages[a + i].el.style, place(v));
    return {page, v, items: (await page.getTextContent()).items};
  }));
  const fix = await greek(part).catch(() => ({}));
  lay(layout(part.map(({v, items}) => ({w: v.width, h: v.height, bits: bits(items, v.transform, fix)}))), a);
  if (!a) pages.forEach(p => near.observe(p.el));
  if (!begun) {
    begun = true;
    const to = +(info.originalUrl.match(/#page=(\d+)/)?.[1] || 1);
    if (to > 1) pages[to - 1]?.el.scrollIntoView();
    const {text} = await send({type: 'pdf', step: 'ready'}) || {};
    const found = text && select(text);
    send({
      type: 'pdf',
      step: 'begin',
      how: found ? 'selection' : 'button',
      empty: !art.firstChild && doc.numPages <= CHUNK
    });
  }
}
document.documentElement.dataset.done = '1';
// "Read this selection aloud" in Chrome's own viewer: the same words are looked up here
function select(text) {
  const letters = t => t.toLowerCase().replace(/[^\p{L}]/gu, '');
  const want = letters(text);
  const at = [];
  let all = '';
  const w = document.createTreeWalker(art, 4);
  for (let n; n = w.nextNode();)
    for (let i = 0; i < n.length; i++) {
      const c = letters(n.data[i]);
      if (c) {
        all += c;
        for (const _ of c) at.push([n, i]);
      }
    }
  const i = want ? all.indexOf(want) : -1;
  if (i < 0) return false;
  const r = new Range(), z = at[i + want.length - 1];
  r.setStart(...at[i]);
  r.setEnd(z[0], z[1] + 1);
  getSelection().removeAllRanges();
  getSelection().addRange(r);
  at[i][0].parentElement.scrollIntoView({block: 'center'});
  return true;
}
