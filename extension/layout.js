// A PDF only says where each bit of text stands. This finds what a reader sees: lines, columns, paragraphs,
// tables; words cut at a line's end are whole again; running heads and page numbers are set aside. Knows no
// particular document.
const median = a => a.length ? [...a].sort((x, y) => x - y)[a.length >> 1] : 0;
const words = t => (t.match(/[\p{L}\p{N}][\p{L}\p{N}'’.-]*/gu) || []).length;
const sum = (a, f) => a.reduce((n, x) => n + f(x), 0);
const most = (a, w = () => 1, step = .5) => {
  const m = new Map();
  for (const [v, x] of a.map(x => [x.v ?? x.size, x])) {
    const k = Math.round(v / step) * step;
    m.set(k, (m.get(k) || 0) + w(x));
  }
  return [...m].sort((x, y) => y[1] - x[1])[0]?.[0] ?? 0;
};

// the bits of one page, y downward: { s, x0, x1, y, size, font, gap }. Turned text (a stamp in the margin) is
// left out
export function bits(items, matrix, fix = {}) {
  const [a, b, c, d, e, f] = matrix, out = [];
  let space = false;
  for (const it of items) {
    if (it.str === undefined) continue;
    const t = it.transform;
    const m = [
      a * t[0] + c * t[1], b * t[0] + d * t[1], a * t[2] + c * t[3], b * t[2] + d * t[3],
      a * t[4] + c * t[5] + e, b * t[4] + d * t[5] + f
    ];
    if (!it.str.trim()) {
      space = true;
      continue;
    }
    const size = Math.hypot(m[2], m[3]);
    if (Math.abs(m[1]) > Math.abs(m[0]) * .1 || m[0] < 0 || size < 1) continue;
    const s = (fix[it.fontName] ? it.str.replace(/./g, c => fix[it.fontName][c] || c) : it.str)
                  .replace(/[\u00ad]/g, '-')
                  .replace(/[\u00a0\u2002-\u200a]/g, ' ')
                  .normalize('NFC')
                  .replace(/[\ufb00-\ufb06]/g, l => l.normalize('NFKC'));
    const lead = s.length - s.trimStart().length;
    const w = it.width / Math.max(1, s.length);
    out.push({
      s: s.trim(),
      x0: m[4] + lead * w,
      x1: m[4] + it.width - (s.length - s.trimEnd().length) * w,
      y: m[5],
      size,
      font: it.fontName,
      space: space || lead > 0
    });
    space = s !== s.trimEnd();
  }
  return out;
}

// a number or bullet of a list, alone before its text
const MARK = /^(\(?\d{1,3}[.)]|\[\d{1,3}\]|\(?[a-z][.)]|[•●○◦▪■□▸►‣⁃∙·–—-])$/;
// bits side by side on one height are a line; a gap wider than a word space ends it (the next column, the
// next cell)
export function lines(bs) {
  const size = most(bs, b => b.s.length);
  const big = bs.filter(b => b.size >= size * .8);
  const small = bs.filter(b => b.size < size * .8);
  const rows = [];
  const out = [];
  for (const b of big.sort((p, q) => p.y - q.y)) {
    const r =
        rows.findLast((r, i) => i > rows.length - 4 && Math.abs(r.y - b.y) < .28 * Math.min(r.size, b.size));
    r ? r.b.push(b) : rows.push({y: b.y, size: b.size, b: [b]});
  }
  const between = (l, b) => sum(
      small.filter(
          s => s.x0 > l.x1 - 2 && s.x1 < b.x0 + 2 && s.y > b.y - .75 * b.size && s.y < b.y + .35 * b.size),
      s => s.x1 - s.x0);  // a raised citation fills its place in the line
  const cut = r => {
    r.b.sort((p, q) => p.x0 - q.x0);
    let l = null;
    for (const b of r.b) {
      if (l &&
          (b.x0 - l.x1 < 1.1 * Math.max(b.size, l.size) || b.x0 - l.x1 - between(l, b) < .9 * b.size ||
           l.b.length === 1 && MARK.test(l.b[0].s) && b.x0 - l.x1 < 4 * b.size) &&
          b.x0 > l.x0 - 1) {
        l.b.push(b);
        l.x1 = Math.max(l.x1, b.x1);
      } else
        out.push(l = {b: [b], x0: b.x0, x1: b.x1, y: b.y, size: b.size});
    }
  };
  rows.forEach(cut);
  const alone = [];
  for (const b of small) {  // a raised or lowered mark belongs to the line it touches
    const l = out.find(
        l => b.y > l.y - .75 * l.size && b.y < l.y + .35 * l.size && b.x0 < l.x1 + .6 * l.size &&
            b.x1 > l.x0 - .6 * l.size && b.size < l.size * .85);
    if (!l) {
      alone.push(b);
      continue;
    }
    b.up = b.y < l.y - .12 * l.size;
    b.low = b.y > l.y + .06 * l.size;
    l.b.push(b);
    l.x0 = Math.min(l.x0, b.x0);
    l.x1 = Math.max(l.x1, b.x1);
  }
  const rest = [];
  for (const b of alone.sort((p, q) => p.y - q.y)) {
    const r = rest.findLast(r => Math.abs(r.y - b.y) < .3 * b.size);
    r ? r.b.push(b) : rest.push({y: b.y, b: [b]});
  }
  rest.forEach(cut);
  for (const l of out) {
    l.b.sort((p, q) => p.x0 - q.x0);
    l.size = most(l.b, b => b.s.length, .1);
    l.font = [...l.b].sort((p, q) => q.s.length - p.s.length)[0].font;
    l.top = l.y - .8 * l.size;
    l.bottom = l.y + .22 * l.size;
    l.text = join(l.b);
    const one = [];
    for (const b of l.b) {
      const a = one.at(-1);
      if (a && !a.up && !b.up && !a.low && !b.low && Math.abs(a.size - b.size) < .1 && !b.space &&
          b.x0 - a.x1 < .13 * b.size) {
        if (b.s.length > a.n) {
          a.font = b.font;
          a.n = b.s.length;
        }
        a.s += b.s;
        a.x1 = Math.max(a.x1, b.x1);
      } else
        one.push({...b, n: b.s.length});
    }
    l.b = one;
  }  // pieces of one word are one piece
  return out;
}
const join = bs =>
    bs.reduce((t, b, i) => t + (i && (b.space || b.x0 - bs[i - 1].x1 > .13 * b.size) ? ' ' : '') + b.s, '');

// the order of reading: a white lane down the page with text on both sides parts two columns; a line across
// the lane parts what is above from what is below
export function columns(ls, deep = 0) {
  const byY = [...ls].sort((p, q) => p.y - q.y || p.x0 - q.x0);
  if (ls.length < 4 || deep > 3) return [byY];
  const x0 = Math.min(...ls.map(l => l.x0));
  const x1 = Math.max(...ls.map(l => l.x1));
  const size = most(ls, l => l.text.length);
  let best = null;
  for (let x = x0 + (x1 - x0) * .15; x < x1 - (x1 - x0) * .15; x += 2) {
    const L = [], R = [];
    let across = 0;
    for (const l of ls) l.x1 <= x ? L.push(l) : l.x0 >= x ? R.push(l) : across++;
    if (Math.min(L.length, R.length) < 2 || across > .85 * ls.length) continue;
    const a = Math.max(...L.map(l => l.x1));
    const b = Math.min(...R.map(l => l.x0));
    const strong = (s, w) => {
      const n = s.filter(l => words(l.text) > 3 && l.x1 - l.x0 > .6 * w).length;
      return n > 7 || n > 2 && n >= .5 * s.length || s.filter(l => BULLET.test(l.text)).length > 1;
    };
    const wl = a - Math.min(...L.map(l => l.x0));
    const wr = Math.max(...R.map(l => l.x1)) - b;
    if (b - a < .5 * size || Math.min(wl, wr) < 9 * size) continue;
    if (!strong(L, wl) || !strong(R, wr)) continue;  // short pieces side by side are a table, not columns
    const score = Math.min(L.length, R.length) - 1.5 * across + (b - a) / size;
    if (!best || score > best.score) best = {x: (a + b) / 2, score};
  }
  if (!best) {  // no lane down the whole of it: perhaps below or above the widest gap (a table over two
                // columns of text)
    let end = -1e9, wide = 0, at = 0;
    byY.forEach((l, i) => {
      if (i > 2 && i < byY.length - 2 && l.top - end > wide) {
        wide = l.top - end;
        at = i;
      }
      end = Math.max(end, l.bottom);
    });
    if (wide < .55 * size) return [byY];
    const a = columns(byY.slice(0, at), deep + .34);
    const b = columns(byY.slice(at), deep + .34);
    return a.length + b.length > 2 ? [...a, ...b] : [byY];
  }
  const out = [];
  let L = [], R = [], A = [];
  const flush = () => {
    if (L.length) out.push(...columns(L, deep + 1));
    if (R.length) out.push(...columns(R, deep + 1));
    L = [];
    R = [];
  };
  const across = () => {
    if (A.length) out.push(...columns(A, deep + 1));
    A = [];
  };
  // rows of short cells on both sides of the lane, several below each other, are one wide table
  const rows = rowsOf(byY);
  const short = c => words(c.text) < 6 && c.x1 - c.x0 < .3 * (x1 - x0);
  const wideRow = r => r.c.length > 2 && r.c.some(c => c.x1 <= best.x) && r.c.some(c => c.x0 >= best.x) &&
      r.c.filter(short).length >= .7 * r.c.length;
  const spread = new Set();
  let run = [];
  for (const r of [...rows, null]) {
    if (r && wideRow(r)) {
      run.push(r);
      continue;
    }
    if (run.length > 2) run.forEach(x => x.c.forEach(c => spread.add(c)));
    run = [];
  }
  for (const l of byY)
    if (!spread.has(l) && (l.x1 <= best.x || l.x0 >= best.x)) {
      across();
      (l.x1 <= best.x ? L : R).push(l);
    } else {
      flush();
      A.push(l);
    }
  flush();
  across();
  return out;
}

const BULLET =
    /^[•●○◦▪■□▸►‣⁃∙·*–—-](\s|$)|^(\(?\d{1,3}[.)]|\[\d{1,3}\]|\(?[a-z]\))\s/;
const ENDS = /[.!?:;]["”’')\]\d,\s–-]*$/;
const CAPTION = /^(fig(ure|\.)?|table|box|chart|scheme|plate|algorithm)s?\s*\.?\s*[A-Z]?\d+/i;
// lines that share a height, with wide gaps between: a row of cells
const rowsOf = ls => {
  const rows = [];
  for (const l of ls) {
    const r = rows.at(-1);
    r && Math.abs(r.y - l.y) < .3 * l.size ? r.c.push(l) : rows.push({y: l.y, c: [l]});
  }
  rows.forEach(r => r.c.sort((p, q) => p.x0 - q.x0));
  return rows;
};

// one column into paragraphs. A paragraph ends where the first word of the next line would still have fitted,
// at a wider gap, another size, an indent or a bullet
function paragraphs(col, page, slide) {
  const rows = rowsOf(col);
  const single = rows.filter(r => r.c.length === 1).map(r => r.c[0]);
  const base = single.length ? single : col;
  const right = [...base].map(l => l.x1).sort((p, q) => p - q)[Math.floor(base.length * .95)] ?? 0;
  const left = most(base.map(l => ({v: l.x0})), () => 1, 1);
  const steps = {};
  const out = [];
  // a line of text with a wide gap in it, between whole lines, is no row of a table
  rows.forEach((r, i) => {
    const a = r.c[0];
    const z = r.c.at(-1);
    const whole = n => !n || n.c.length === 1 && n.c[0].x1 - n.c[0].x0 > .6 * (right - left);
    if (r.c.length > 1 && r.c.length < 4 && a.x0 < left + 2.5 * a.size && z.x1 > right - 2 * a.size &&
        (rows[i - 1] || rows[i + 1]) && whole(rows[i - 1]) && whole(rows[i + 1]) &&
        r.c.every((c, k) => !k || c.x0 - r.c[k - 1].x1 < 4 * a.size)) {
      const b = r.c.flatMap(c => c.b);
      r.c = [{
        ...a,
        b,
        x1: z.x1,
        top: Math.min(...r.c.map(c => c.top)),
        bottom: Math.max(...r.c.map(c => c.bottom)),
        text: join(b)
      }];
    }
  });
  for (let i = 1; i < rows.length; i++) {
    const a = rows[i - 1].c[0], b = rows[i].c[0];
    if (Math.abs(a.size - b.size) < .6) (steps[Math.round(b.size)] ||= []).push(b.y - a.y);
  }
  let p = null;
  rows.forEach((r, i) => {
    const l = r.c[0], q = rows[i - 1]?.c, prev = q?.at(-1);
    if (r.c.length > 1) {
      const cells = r.c.map(c => c.text);
      if (p?.cells)
        p.rows.push(r.c);
      else
        out.push(p = {page, cells: true, rows: [r.c], lines: [], size: l.size});
      return void cells;
    }
    if (p?.cells) {
      const t = p.rows.at(-1);
      const near = l.y - t[0].y < 1.9 * l.size && (l.x1 - l.x0) < .6 * (right - Math.min(left, l.x0)) &&
          rows.slice(i + 1, i + 4).some(n => n.c.length > 1);
      if (near) {
        p.rows.push([l]);
        return;
      }
    }
    const step = median(steps[Math.round(l.size)] || [l.size * 1.2]);
    const first = l.text.split(' ')[0].length / Math.max(1, l.text.length) * (l.x1 - l.x0);
    const fits = prev && right - prev.x1 > first + 1.1 * l.size && !/[\p{L}]-$/u.test(prev.text);
    const starts = !p || p.cells || l.y - prev.y > 1.4 * step ||
        Math.abs(l.size - prev.size) > .07 * l.size && !(l.text.length < 4) || fits ||
        slide && /^\p{Lu}/u.test(l.text) && right - prev.x1 > 1.5 * l.size ||
        BULLET.test(l.text) && (fits || /^[^\w(\[–—*-]/.test(l.text) || ENDS.test(prev.text)) ||
        ENDS.test(prev.text) &&
            (l.x0 > prev.x0 + .7 * l.size && !BULLET.test(p.lines[0].text) ||
             l.x0 < prev.x0 - .7 * l.size && p.lines.length > 1) ||
        l.font !== prev.font && (right - prev.x1 > 3 * l.size);
    if (starts)
      out.push(p = {page, lines: [l], size: l.size});
    else
      p.lines.push(l);
  });
  for (const p of out)
    if (!p.cells) {
      p.full = right - p.lines.at(-1).x1 < 1.5 * p.size;
      p.indent = p.lines[0].x0 > (p.lines[1]?.x0 ?? left) + .7 * p.size;
    }
  return out;
}

// pages: [{ w, h, bits }] → blocks in reading order: { page, lines, text, kind: text | caption | cells, more:
// goes on in the next block }
export function layout(pages) {
  const all = pages.map(p => ({...p, ls: lines(p.bits)}));
  const body = most(all.flatMap(p => p.ls), l => l.text.length);
  const key = l => l.text.replace(/\d+/g, '#').toLowerCase();
  const seen = new Map();
  for (const [n, p] of all.entries())
    for (const l of p.ls)
      if (l.y < p.h * .13 || l.y > p.h * .88) {
        const k = key(l) + '|' + Math.round(l.y / 6);
        for (const j of [k, key(l) + '|' + (Math.round(l.y / 6) + 1)])
          (seen.get(j) || seen.set(j, new Set()).get(j)).add(n);
      }
  const aside = (l, p) => (l.y < p.h * .13 || l.y > p.h * .88) &&
      ((seen.get(key(l) + '|' + Math.round(l.y / 6))?.size || 0) > 1 ||
       /^\W*(page\s*)?(\d{1,4}|[ivx]{1,5})(\s*(of|\/)\s*\d+)?\W*$/i.test(l.text));
  const vocabulary =
      new Set(all.flatMap(p => p.ls.flatMap(l => l.text.toLowerCase().match(/[\p{L}-]+/gu) || [])));
  const blocks = [];
  for (const [n, p] of all.entries())
    for (const col of columns(p.ls.filter(l => !aside(l, p)))) blocks.push(...paragraphs(col, n, p.w > p.h));
  // side by side is not yet a table: three columns, a caption "Table", or numbers in the second column say
  // so. Two texts side by side are read one after the other; anything else row by row, as it stands. A wrong
  // tie between two things is worse than none
  for (let i = 0; i < blocks.length; i++) {
    const b = blocks[i];
    if (!b.cells) continue;
    const wide = Math.max(...b.rows.map(r => r.length));
    const two = b.rows.filter(r => r.length === 2);
    const named = blocks.slice(Math.max(0, i - 2), i)
                      .some(x => x.page === b.page && !x.cells && /^table\b/i.test(x.lines[0].text));
    const numbers = two.filter(r => /\d/.test(r[1].text)).length >= .5 * two.length;
    if (wide > 2 || named || numbers) {
      b.table = cells(b.rows);
      continue;
    }
    const lane = median(two.map(r => r[1].x0)) - 2;
    const L = b.rows.flat().filter(c => c.x0 < lane);
    const R = b.rows.flat().filter(c => c.x0 >= lane);
    if (two.length && median(two.map(r => words(r[0].text))) > 2 &&
        median(two.map(r => words(r[1].text))) > 2 && L.every(c => c.x1 <= lane + 2)) {
      const slide = all[b.page].w > all[b.page].h;
      const got = [...paragraphs(L, b.page, slide), ...(R.length ? paragraphs(R, b.page, slide) : [])];
      blocks.splice(i, 1, ...got);
      i += got.length - 1;
    }
  }
  for (const b of blocks) {
    b.kind = b.cells ? 'cells' : CAPTION.test(b.lines[0].text) ? 'caption' : 'text';
    if (!b.cells) b.text = glue(b.lines, vocabulary);
  }
  // small labels inside a drawing are part of the drawing
  const out = blocks.filter(
      b => b.kind !== 'text' ||
          !(b.size < body * .93 && words(b.text) < 5 && !ENDS.test(b.text) && !BULLET.test(b.text)));
  // a paragraph that goes on in the next column or on the next page; what stands between (a caption, a note)
  // is read after it
  for (let i = 0; i < out.length; i++) {
    const b = out[i];
    if (b.kind !== 'text' || b.lines.length < 2 && !b.more && !out[i - 1]?.more ||
        !b.full && !/-$/.test(b.lines.at(-1).text) || ENDS.test(b.lines.at(-1).text))
      continue;
    let j = i + 1;
    while (j < out.length && j < i + 40 && (out[j].kind !== 'text' || Math.abs(out[j].size - b.size) > .6))
      j++;
    const n = out[j];
    if (!n || n.page > b.page + 2 ||
        n.page === b.page && n.lines[0].y > b.lines.at(-1).y &&
            Math.abs(n.lines[0].x0 - b.lines.at(-1).x0) < 40 && j === i + 1 ||
        n.indent || BULLET.test(n.lines[0].text) || /^\p{Lu}[\p{Lu}\d .-]+$/u.test(n.text))
      continue;
    out.splice(j, 1);
    out.splice(i + 1, 0, n);
    b.more = true;
    b.lines.at(-1).cut = tie(b.lines.at(-1), n.lines[0], vocabulary);
  }
  return out;
}
// between two lines: a space, or nothing where a word was cut. The hyphen goes when the document knows the
// whole word, stays when it knows the word with it
function tie(a, b, vocabulary) {
  const l = a.text.match(/([\p{L}]+)-$/u)?.[1];
  const r = b.text.match(/^[\p{L}]+/u)?.[0];
  if (!l) return /[\p{L}\d][-–—/]$/u.test(a.text) ? 'keep' : ' ';
  if (!r || /^\p{Lu}/u.test(r) && !/^\p{Lu}+$/u.test(l)) return 'keep';
  const w = (l + r).toLowerCase(), h = (l + '-' + r).toLowerCase();
  return vocabulary.has(w) ? 'drop' : vocabulary.has(h) ? 'keep' : 'drop';
}
function glue(ls, vocabulary) {
  let t = '';
  ls.forEach((l, i) => {
    const n = ls[i + 1];
    l.cut = n ? tie(l, n, vocabulary) : '';
    t += l.cut === 'drop' ? l.text.slice(0, -1) : l.text + (l.cut === ' ' ? ' ' : '');
  });
  return t;
}

// rows of cells → a table [[lines of a cell]], but only when every piece stands in exactly one column and no
// row leaves a doubt; otherwise null, and the rows are read as they stand
export function cells(rows) {
  const n = most(rows.filter(r => r.length > 1).map(r => ({v: r.length})), () => 1, 1);
  const whole = rows.filter(r => r.length === n);
  if (n < 2 || whole.length < 2 || whole.length < .5 * rows.length) return null;
  const col = Array.from(
      {length: n}, (_, k) => [Math.min(...whole.map(r => r[k].x0)), Math.max(...whole.map(r => r[k].x1))]);
  if (col.some((c, k) => k && c[0] < col[k - 1][1] + 2)) return null;
  const out = [];
  for (const r of rows) {
    const row = Array.from({length: n}, () => []);
    for (const c of r) {
      const k = col.map((x, i) => c.x0 < x[1] && c.x1 > x[0] ? i : -1).filter(i => i >= 0);
      if (k.length !== 1) return null;
      row[k[0]].push(c);
    }
    if (row[0].length || !out.length) {
      if (out.length && row.slice(1).every(c => !c.length)) return null;
      out.push(row);
    } else if (r[0].y - Math.max(...out.at(-1).flat().map(l => l.y)) < 1.6 * r[0].size)
      row.forEach((c, k) => out.at(-1)[k].push(...c));
    else
      return null;
  }  // only a first cell: a second line of the name above, or a heading? not certain
  // lines without a name of their own belong to the row above only when rows clearly stand further apart than
  // the lines within them (a name in the middle of its row would tie them to the wrong one)
  const into = [], next = [];
  rows.forEach((r, i) => {
    if (!i) return;
    const d = r[0].y - rows[i - 1][0].y;
    (r[0].x0 < col[0][1] ? next : into).push(d);
  });
  if (into.length && Math.max(...into) > Math.min(...next) - .5) return null;
  return out.length > 1 ? out : null;
}
