// How each word of the text may sound, so that it can be found in the recording. Rough is enough: the text is
// known, only the moment is looked for. How long the word finder holds on to a way the words could lie in the
// sound. With its own narrow setting (1e-48) it lost its place at a word that sounds otherwise than expected
// (a number, a code, a foreign name) and never came back: the marks were wrong from there on, in 119 of 362
// sentences on 14 pages; with this one in 2 (tools/lost.mjs), as fast and with no more memory
export const WIDE = {
  beam: 1e-200,
  wbeam: 1e-200,
  pbeam: 1e-200
};
const RULES =
    `^pneu=N UW|^pn=N|^ps=S|^pt=T|^gn=N|^kn=N|^wr=R|^x=Z|^mn=N|tion$=SH AH N|tions$=SH AH N Z|sion$=ZH AH N|ssion$=SH AH N|tial=SH AH L|cial=SH AH L|cious=SH AH S|tious=SH AH S|geous=JH AH S|ous$=AH S|ture$=CH ER|emia$=IY M IY AH|aemia$=IY M IY AH|osis$=OW S IH S|oses$=OW S IY Z|itis$=AY T IH S|ism$=IH Z AH M|isms$=IH Z AH M Z|ology$=AA L AH JH IY|oma$=OW M AH|omas$=OW M AH Z|ectomy$=EH K T AH M IY|otomy$=AA T AH M IY|ity$=IH T IY|ine$=IY N|ines$=IY N Z|ase$=EY Z|ases$=EY Z IH Z|ate$=EY T|ated$=EY T IH D|ates$=EY T S|ic$=IH K|ical$=IH K AH L|al$=AH L|ium$=IY AH M|ia$=IY AH|ias$=IY AH Z|ae$=IY|es$=IY Z|ed$=D|le$=AH L|re$=ER|e$=|y$=IY|ies$=IY Z|hyper=HH AY P ER|hypo=HH AY P OW|thyr=TH AY R|neuro=N UH R OW|tachy=T AE K IH|brady=B R EY D IH|cyte=S AY T|chromo=K R OW M AH|eigh=EY|igh=AY|ough=AO|augh=AO|tch=CH|sch=SH|chr=K R|chl=K L|cch=K|ph=F|th=TH|sh=SH|ch=K|rrh=R|rh=R|gh=G|wh=W|qu=K W|ck=K|cc=K|sc=S K|sce=S EH|sci=S IH|ng=NG|nk=NG K|dg=JH|gg=G|ss=S|ll=L|tt=T|pp=P|bb=B|dd=D|ff=F|mm=M|nn=N|rr=R|zz=Z|ai=EY|ay=EY|au=AO|aw=AO|ea=IY|ee=IY|ei=IY|eu=UW|ew=UW|ey=IY|ie=IY|oa=OW|oe=IY|oi=OY|oy=OY|oo=UW|ou=UW|ow=OW|ue=UW|ui=UW|ae=IY|ia=IY AH|io=IY OW|iu=IY AH|ua=UW AH|uo=UW OW|ar=AA R|er=ER|ir=ER|or=AO R|ur=ER|yr=IH R|ce=S EH|ci=S IH|cy=S AY|ge=JH EH|gi=JH IH|gy=JH AY|a=AE|b=B|c=K|d=D|e=EH|f=F|g=G|h=HH|i=IH|j=JH|k=K|l=L|m=M|n=N|o=AA|p=P|q=K|r=R|s=S|t=T|u=AH|v=V|w=W|x=K S|y=IH|z=Z`
        .split('|')
        .map(x => {
          const [k, v] = x.split('=');
          return {first: k[0] === '^', last: k.endsWith('$'), k: k.replace(/[\^$]/g, ''), v};
        })
        .sort((a, b) => b.k.length - a.k.length || (b.last + b.first) - (a.last + a.first));
const LETTER = {
  a: 'EY',
  b: 'B IY',
  c: 'S IY',
  d: 'D IY',
  e: 'IY',
  f: 'EH F',
  g: 'JH IY',
  h: 'EY CH',
  i: 'AY',
  j: 'JH EY',
  k: 'K EY',
  l: 'EH L',
  m: 'EH M',
  n: 'EH N',
  o: 'OW',
  p: 'P IY',
  q: 'K Y UW',
  r: 'AA R',
  s: 'EH S',
  t: 'T IY',
  u: 'Y UW',
  v: 'V IY',
  w: 'D AH B AH L Y UW',
  x: 'EH K S',
  y: 'W AY',
  z: 'Z IY'
};
export function bySpelling(w) {
  const out = [];
  let i = 0;
  while (i < w.length) {
    const r = RULES.find(
        r => w.startsWith(r.k, i) && (!r.first || !i) && (!r.last || i > 0 && i + r.k.length === w.length));
    if (!r) {
      i++;
      continue;
    }
    if (r.v) out.push(r.v);
    i += r.k.length;
  }
  return out.join(' ');
}
const ONES =
    'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'
        .split(' ');
const TENS = '  twenty thirty forty fifty sixty seventy eighty ninety'.split(' ');
const below = n => n < 20 ? ONES[n] :
    n < 100               ? TENS[Math.floor(n / 10)] + (n % 10 ? ' ' + ONES[n % 10] : '') :
                            ONES[Math.floor(n / 100)] + ' hundred' + (n % 100 ? ' ' + below(n % 100) : '');
export const count = n => n < 1000 ? below(n) :
    n < 1e6 ? below(Math.floor(n / 1000)) + ' thousand' + (n % 1000 ? ' ' + below(n % 1000) : '') :
    n < 1e9 ? count(Math.floor(n / 1e6)) + ' million' + (n % 1e6 ? ' ' + count(n % 1e6) : '') :
              [...String(n)].map(c => ONES[c]).join(' ');
function number(t) {  // '120' may be said 'one hundred twenty' or 'one twenty'
  const [a, b] = t.replace(/,/g, '').split('.');
  const n = +a;
  const one = [...a].map(c => ONES[c]).join(' ');
  if (b != null) {
    const d = [...b].map(c => ONES[c]).join(' ');
    return [
      `${count(n)} point ${d}`, ...(n ? [] : [`point ${d}`]),
      ...(b.length === 2 ? [`${count(n)} ${below(+b)}`] : [])
    ];
  }
  if (a.length > 1 && a[0] === '0' || a.length > 9) return [one];
  const out = [count(n)];
  if (n > 100 && n < 1000 && n % 100)
    out.push(
        `${ONES[Math.floor(n / 100)]} ${n % 100 < 10 ? 'oh ' + ONES[n % 100] : below(n % 100)}`,
        count(n).replace('hundred ', 'hundred and '));
  if (n >= 1100 && n < 10000 && a.length === 4 && n % 1000 >= 10)
    out.push(`${below(Math.floor(n / 100))} ${
        n % 100 ? (n % 100 < 10 ? 'oh ' : '') + below(n % 100) : 'hundred'}`);
  if (a.length < 5 && a.length > 1) out.push(one);
  return out;
}
const NTH = {
  one: 'first',
  two: 'second',
  three: 'third',
  five: 'fifth',
  eight: 'eighth',
  nine: 'ninth',
  twelve: 'twelfth'
};
export const nth = t =>
    t.replace(/\S+$/, w => NTH[w] || (w.endsWith('y') ? w.slice(0, -1) + 'ieth' : w + 'th'));
export const SIGN = {
  '&': 'and',
  '+': 'plus|positive',
  '=': 'equals|is',
  '%': 'percent',
  '×': 'times|by',
  '÷': 'divided by',
  '<': 'less than|under',
  '>': 'greater than|more than|over',
  '≈': 'about|approximately',
  '~': 'about|approximately',
  '°': 'degrees|degree',
  '$': 'dollars|dollar',
  '€': 'euros|euro',
  '£': 'pounds|pound',
  '@': 'at',
  '#': 'number',
  '−': 'minus|negative',
  α: 'alpha',
  β: 'beta',
  γ: 'gamma',
  δ: 'delta',
  Δ: 'delta',
  κ: 'kappa',
  λ: 'lambda',
  μ: 'mu|micro',
  µ: 'mu|micro',
  ω: 'omega',
  σ: 'sigma',
  π: 'pi'
};
const UNIT = {
  mg: 'milligrams|milligram',
  g: 'grams|gram|g',
  kg: 'kilograms|kilogram',
  mcg: 'micrograms|microgram',
  μg: 'micrograms|microgram',
  µg: 'micrograms|microgram',
  ng: 'nanograms',
  pg: 'picograms',
  l: 'liters|liter|l',
  ml: 'milliliters|milliliter',
  dl: 'deciliter|deciliters',
  mm: 'millimeters|millimeter',
  cm: 'centimeters|centimeter',
  m: 'meters|meter|m',
  km: 'kilometers',
  hg: 'of mercury|mercury',
  mmhg: 'millimeters of mercury',
  meq: 'milliequivalents',
  mmol: 'millimoles',
  mol: 'moles',
  h: 'hours|hour|h',
  hr: 'hours|hour',
  hrs: 'hours',
  min: 'minutes|minute',
  sec: 'seconds|second',
  s: 'seconds|s',
  wk: 'weeks',
  yr: 'years|year',
  c: 'celsius|c',
  f: 'fahrenheit|f'
};
const SHORT = {
  etc: 'et cetera',
  dr: 'doctor',
  mr: 'mister',
  mrs: 'missus',
  ms: 'miz',
  prof: 'professor',
  st: 'saint|street',
  no: 'number|no',
  fig: 'figure',
  approx: 'approximately',
  vs: 'versus',
  al: 'al'
};

// find(word) gives the sounds of a word of the list, or null. The answer: for each piece of a token (split at
// hyphens and slashes) the ways it may be said
export function speller(find) {
  const known = new Map();
  const word = w => {
    const a = find(w);
    if (!a) return [];
    const out = [a];
    for (let i = 2; i < 6; i++) {
      const b = find(`${w}(${i})`);
      if (b)
        out.push(b);
      else
        break;
    }
    return out;
  };
  const one = w => {
    const a = word(w);
    if (a.length) return a[0];
    const s = w.match(/^(.+)'s$/);
    if (s) return one(s[1]) + ' Z';
    if (/s$/.test(w) && find(w.slice(0, -1)))
      return find(w.slice(0, -1)) + (/[ptkf]s$/.test(w) ? ' S' : ' Z');
    return bySpelling(w.replace(/[^a-z]/g, ''));
  };
  const phrase = t => t.split(' ').map(one).filter(Boolean).join(' ');
  const ways = t => t.split('|').map(phrase);
  function piece(p, before) {  // p: letters, digits and signs without a space; before: the sign that joined
                               // it to the piece in front
    const raw = p.normalize('NFKC').replace(/’/g, "'"), low = raw.toLowerCase();
    let out = [], m;
    if ((m = low.match(/^([$€£]?)(\d[\d,]*(?:\.\d+)?)(st|nd|rd|th|s)?(%|°)?([a-zμµ]{0,5})$/))) {
      const [, cur, n, end, sign, unit] = m;
      let list = number(n);
      if (end === 's')
        list = list.map(x => x.replace(/y$/, 'ie') + 's');
      else if (end)
        list = list.map(nth);
      if (cur) list = list.flatMap(x => SIGN[cur].split('|').map(s => `${x} ${s}`));
      if (sign) list = list.flatMap(x => SIGN[sign].split('|').map(s => `${x} ${s}`));
      if (unit) list = list.flatMap(x => (UNIT[unit] || unit).split('|').map(s => `${x} ${s}`));
      out = list.map(phrase);
    } else if (!/[\p{L}\p{N}]/u.test(raw))
      out = [...raw].flatMap(c => SIGN[c] ? ways(SIGN[c]) : []);
    else {
      const plain = low.replace(/[^\p{L}\p{N}']/gu, '');
      out = SHORT[low.replace(/\.$/, '')] ? ways(SHORT[low.replace(/\.$/, '')]) : [];
      if (UNIT[plain] && plain.length < 5) out.push(...ways(UNIT[plain]));
      const had = /^[a-z']+$/.test(plain) ? word(plain) : [];
      out.push(...had);
      if (/^(?:[A-Z]\.?){2,6}s?$/.test(raw) || /^[A-Z]$/.test(raw))
        out.push(
            [...plain.replace(/s$/, x => /s$/.test(raw) ? '' : x)]
                .map(c => LETTER[c])
                .filter(Boolean)
                .join(' ') +
            (/s$/.test(raw) ? ' Z' : ''));
      else if (/\d/.test(plain) || /[^a-z']/.test(plain))
        out.push([...raw.matchAll(/\d+|[A-Z]+(?![a-z])|[A-Za-z']+|[^\s\w]/g)]
                     .flatMap(
                         ([x]) => /\d/.test(x) ? phrase(number(x)[0]) :
                             SIGN[x]           ? phrase(SIGN[x].split('|')[0]) :
                             /^[A-Z]{1,4}$/.test(x) || x.length < 4 && !find(x.toLowerCase()) ?
                                       [...x.toLowerCase()].map(c => LETTER[c] || '').join(' ') :
                                       one(x.toLowerCase()))
                     .filter(Boolean)
                     .join(' '));
      if (!out.length) out.push(one(plain));
    }
    if (before === '/')
      out = out.flatMap(x => [x, phrase('per') + ' ' + x, phrase('over') + ' ' + x, phrase('or') + ' ' + x]);
    if (/^[-–—]$/.test(before) && /^\d/.test(raw)) out = out.flatMap(x => [x, phrase('to') + ' ' + x]);
    return [...new Set(out.filter(Boolean))].slice(0, 12);
  }
  return token => {
    if (known.has(token)) return known.get(token);
    const out = [], parts = token.split(/([-–—/])/);
    let before = '';
    for (const x of parts) {
      if (/^[-–—/]$/.test(x)) {
        before = x;
        continue;
      }
      const p = /[\p{L}\p{N}]/u.test(x) ?
          x.replace(/^[^\p{L}\p{N}$€£&+=%×<>≈~°@#−]+|[^\p{L}\p{N}%°+]+$/gu, '') :
          x;
      if (p) {
        const w = piece(p, before);
        if (w.length) out.push(w);
      }
      before = '';
    }
    known.set(token, out);
    return out;
  };
}
