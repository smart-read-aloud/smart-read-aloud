// Writes a text as the sounds Kokoro takes (misaki's signs), and says where in them every word begins. The
// rules are misaki's (github.com/hexgrad/misaki, en.py, Apache 2.0): the voice has learned from texts written
// this way. What misaki leaves to a word tagger is decided in ways.js; the words come from words.txt, a word
// that stands in no list from the guesser (kokoro.js)
import {count, nth, SIGN} from './phones.js';
import {way} from './ways.js';
const VOWEL = /[AIOQWYaiuæɑɒɔəɛɜɪʊʌᵻ]/;
const SOUND = /[AIOQWYaiuæɑɒɔəɛɜɪʊʌᵻbdfhjklmnpstvwzðŋɡɹɾʃʒʤʧθ;:,.!?—…]/;
const STOP = /[;:,.!?—…]/;
export const list = new Map(), built = new Map(),
             names = new Map();  // word -> its signs, or { DEFAULT, NOUN, None, ... }; names of several
                                 // words, which are said otherwise than each of them alone (French ones above
                                 // all): the first word -> [its words, the signs of each]
export function learn(text) {
  for (const l of text.split('\n')) {
    const i = l.indexOf('\t');
    if (i < 1) continue;
    const k = l.slice(0, i), s = l.slice(i + 1);
    if (!k.includes(' ')) {
      list.set(k, s);
      continue;
    }
    const w = k.split(' ');
    names.set(w[0], [...names.get(w[0]) || [], [w, s.split(' ')]]);
  }
}
const bare = t => t.normalize('NFKC')
                      .normalize('NFD')
                      .replace(/\p{M}/gu, '')
                      .replace(/[‘’ʼ]/g, "'")
                      .replace(/[‐‑–]/g, '-')
                      .toLowerCase()
                      .replace(/^[^a-z]+|[^a-z]+$/g, '');
// a word as it stands, or with its first letter the other way (misaki's grow_dictionary); several ways are
// taken apart when they are needed
const small = w => w === w.toLowerCase();
const get = w => {
  let v = list.get(w);
  if (v === undefined && w.length > 1) {
    const o = small(w) ? w[0].toUpperCase() + w.slice(1) : small(w.slice(1)) ? w.toLowerCase() : null;
    if (o) v = list.get(o);
  }
  return v?.includes('=') ? Object.fromEntries(v.split('|').map(x => x.split('='))) : v;
};
// misaki's apply_stress: k = -2 none, -1 or -.5 weaker, .5 at least a light one, 2 a strong one
export function stress(s, k) {
  if (!s || k == null) return s;
  const strong = s.includes('ˈ');
  const light = s.includes('ˌ');
  const put = m => VOWEL.test(s) ? s.replace(VOWEL, v => m + v) : s;
  if (k < -1) return s.replace(/[ˈˌ]/g, '');
  if (k === -1 || k <= 0 && strong) return s.replace(/ˌ/g, '').replace(/ˈ/g, 'ˌ');
  if (!strong && !light) return k < 0 ? s : put(k > 1 ? 'ˈ' : 'ˌ');
  return k >= 1 && !strong ? s.replace(/ˌ/g, 'ˈ') : s;
}
const pick = (v, end) => typeof v === 'string' ? v : end && v.None || v.DEFAULT;
const has = w => get(w) !== undefined;
export const letters = w => {
  const s = [...w].map(c => {
    const v = get(c.toUpperCase());
    return v && pick(v);
  });
  if (!s.length || s.some(x => !x)) return null;
  const t = stress(s.join(''), 0), i = t.lastIndexOf('ˌ');
  return i < 0 ? t : t.slice(0, i) + 'ˈ' + t.slice(i + 1);
};  // the last letter carries the stress
const S = s => s && s + (/[ptkfθ]$/.test(s) ? 's' : /[szʃʒʧʤ]$/.test(s) ? 'ᵻz' : 'z');
const SOFT = /[AIOWYiuæɑəɛɪɹʊʌ]t$/;
const ED = s => s &&
    (/[pkfθʃsʧ]$/.test(s) ? s + 't' :
         /d$/.test(s)        ? s + 'ᵻd' :
         !/t$/.test(s)       ? s + 'd' :
         SOFT.test(s)        ? s.slice(0, -1) + 'ɾᵻd' :
                               s + 'ᵻd');
const ING = s => s && (SOFT.test(s) ? s.slice(0, -1) + 'ɾɪŋ' : s + 'ɪŋ');
// parts that words of medicine and science are made of: they stand before a word the list knows (hepato +
// splenomegaly)
const PART = Object.fromEntries(
    'mc mək|non nˌɑn|pre pɹˌi|post pˌOst|anti ˌænti|hyper hˌIpəɹ|hypo hˌIpO|intra ˌɪntɹə|inter ˌɪntəɹ|supra sˌupɹə|infra ˌɪnfɹə|sub sˌʌb|peri pˌɛɹi|para pˌæɹə|trans tɹˌænz|micro mˌIkɹO|macro mˌækɹO|multi mˌʌlti|poly pˌɑli|hemi hˌɛmi|semi sˌɛmi|bi bˌI|tri tɹˌI|tetra tˌɛtɹə|un ˌʌn|re ɹˌi|over ˌOvəɹ|under ˌʌndəɹ|co kˌO|auto ˌɔɾO|immuno ˌɪmjənO|cardio kˌɑɹdiO|gastro ɡˌæstɹO|neuro nˌʊɹO|hepato hˌɛpəɾO|nephro nˌɛfɹO|thoraco θˌɔɹəkO|costo kˌɑstO|cerebro səɹˌibɹO|cranio kɹˌAniO|musculo mˌʌskjəlO|osteo ˌɑstiO|chondro kˌɑndɹO|fibro fˌIbɹO|broncho bɹˌɑŋkO|pneumo nˌumO|vaso vˌAzO|veno vˌinO|arterio ɑɹtˌɪɹiO|atrio ˌAtɹiO|ventriculo vɛntɹˌɪkjəlO|glomerulo ɡləmˌɛɹjəlO|tubulo tˌubjəlO|entero ˌɛntəɹO|ileo ˌɪliO|colo kˌOlO|recto ɹˌɛktO|ano ˌAnO|vesico vˌɛsəkO|uretero jəɹˌiɾəɹO|utero jˌuɾəɹO|cysto sˌɪstO|cholecysto kˌOləsˌɪstO|pancreatico pˌæŋkɹiˌæɾəkO|esophago əsˌɑfəɡO|laryngo ləɹˌɪŋɡO|pharyngo fəɹˌɪŋɡO|naso nˌAzO|oro ˌɔɹO|dermato dˌɜɹməɾO|lympho lˌɪmfO|thrombo θɹˌɑmbO|erythro əɹˌɪθɹO|leuko lˌukO|myelo mˌIəlO|myo mˌIO|angio ˌænʤiO|phospho fˌɑsfO|lipo lˌɪpO|glyco ɡlˌIkO|gluco ɡlˌukO|electro əlˌɛktɹO|radio ɹˌAdiO|ultra ˌʌltɹə|super sˌupəɹ|photo fˌOɾO|psycho sˌIkO|socio sˌOsiO|bio bˌIO|thermo θˌɜɹmO|hydro hˌIdɹO|pseudo sˌudO|retro ɹˌɛtɹO|endo ˌɛndO|epi ˌɛpə|exo ˌɛksO|iso ˌIsO|mono mˌɑnO|dys dˌɪs|mal mˌæl|tachy tˌækə|brady bɹˌAdə|meta mˌɛɾə|spondylo spˌɑndəlO|temporo tˌɛmpəɹO|occipito ɑksˌɪpəɾO|fronto fɹˌʌntO|parieto pəɹˌIəɾO|maxillo mæksˌɪlO|sterno stˌɜɹnO|sacro sˌækɹO|ilio ˌɪliO|lumbo lˌʌmbO|ischio ˌɪskiO|femoro fˌɛməɹO|tibio tˌɪbiO|genito ʤˌɛnəɾO|abdomino æbdˌɑmənO|cervico sˌɜɹvəkO|corticо kˌɔɹɾəkO'
        .split('|')
        .map(x => x.split(' ')));
const strongest = s => s.includes('ˈ') ? s : stress(s, 2);
// a word in small letters: the list, then misaki's endings, then ours, then its parts. null: nobody knows it
function find(w, end, deep) {
  if (has(w)) return pick(get(w), end);
  let b;
  const at = (x, f) => x.length > 1 && has(x) ? f(pick(get(x))) : null;
  if (w.endsWith("s'") && has(w.slice(0, -1))) return pick(get(w.slice(0, -1)));
  if (w.endsWith("'")) return find(w.slice(0, -1), end, deep);
  if (w.endsWith('s') && w.length > 2 &&
      (b = !w.endsWith('ss') && at(w.slice(0, -1), S) ||
           (w.endsWith("'s") || w.length > 4 && /[^i]es$/.test(w)) && at(w.slice(0, -2), S) ||
           w.length > 4 && w.endsWith('ies') && at(w.slice(0, -3) + 'y', S)))
    return b;
  if (w.endsWith('d') && w.length > 3 &&
      (b = !w.endsWith('dd') && at(w.slice(0, -1), ED) ||
           w.length > 4 && /[^e]ed$/.test(w) && at(w.slice(0, -2), ED) ||
           w.length > 5 && w.endsWith('ied') && at(w.slice(0, -3) + 'y', ED) ||
           /([bcdgklmnprstvxz])\1ed$/.test(w) && at(w.slice(0, -3), ED)))
    return b;
  if (w.endsWith('ing') && w.length > 4 &&
      (b = w.length > 5 && at(w.slice(0, -3), ING) || at(w.slice(0, -3) + 'e', ING) ||
           /([bcdgklmnprstvxz])\1ing$|cking$/.test(w) && at(w.slice(0, -4), ING)))
    return b;
  if (w.length > 5 &&
      (b = w.endsWith('ly') &&
               (at(w.slice(0, -2),
                   s => s.replace(/ᵊ?l$/, m => m === 'ᵊl' ? 'əl' : m).replace(/l$/, '') + 'li') ||
                w.endsWith('ally') && at(w.slice(0, -4), s => s + 'li')) ||
           w.endsWith('ness') && at(w.slice(0, -4), s => s + 'nəs') ||
           w.endsWith('less') && at(w.slice(0, -4), s => s + 'ləs') ||
           w.endsWith('like') && at(w.slice(0, -4), s => s + 'lˌIk')))
    return b;
  if (!deep && (w.length > 6 || w.startsWith('mc')))
    for (const p of Object.keys(PART)
             .filter(p => w.startsWith(p) && w.length - p.length > 3)
             .sort((a, b) => b.length - a.length)) {
      const r = w.slice(p.length);
      const x =
          !/^(?:path(?:y|ies)|lys[ie]s|s?tom(?:y|ies)|scop(?:y|ies)|graph(?:y|ies)|metry|log(?:y|ies)|phagy|trophy|gam(?:y|ous)|gen(?:ous|y)|vor(?:e|ous))$/
               .test(r) &&
          find(r, end, true);
      if (x) {
        const y = PART[p] + strongest(x);
        built.set(w, y);
        return y;
      }
    }
  if (!deep && w.endsWith('s') && !/(?:ss|us|is)$/.test(w) && (b = find(w.slice(0, -1), end))) return S(b);
  return null;
}
// capitals: a short form is spelled ("ALT"), unless it is said as a word (these stand in the list with their
// capitals) or it is a word written large ("EXCEPT", a heading)
const LOUD =
    /^(?:not|except|least|most|first|last|next|and|or|best|only|no|yes|never|always|must|true|false|before|after|without|with|incorrect|correct|both|neither|if|in|the|to|of|is|are|then|note|see|stop|do|new)$/;
function capitals(w, near) {
  const l = w.toLowerCase(), v = get(w);
  if (v === '-') return letters(w);
  if (v && !(typeof v === 'object' && 'NOUN' in v && !v.NOUN)) return pick(v);
  const s = !near && w.length < 6 && !LOUD.test(l) || !find(l);
  return s ? letters(w) : LOUD.test(l) && near ? null : stress(find(l), 2);
}
// one word: letters and apostrophes. next: does a vowel follow (true), a consonant (false), or a pause (null)
function word(w, next, near, miss) {
  const l = w.toLowerCase(), end = next == null, big = w === l ? null : .5;
  if (l === 'the') return next ? 'ði' : 'ðə';
  if (l === 'to') return end ? 'tˈu' : next ? 'tʊ' : 'tə';
  if (l === 'an' && w !== 'AN') return 'ɐn';
  if (w === 'a' || w === 'A' && next != null && !near) return 'ɐ';
  if (w === 'I') return 'ˌI';
  if (l === 'in' && w !== 'IN') return end ? 'ˈɪn' : 'ɪn';
  if (l === 'am' && w !== 'AM') return end ? 'ˈæm' : 'ɐm';
  if (l === 'vs') return pick(get('versus'));
  if (w.length > 1 && w === w.toUpperCase() && /[A-Z]{2}|[A-Z]'S$/.test(w)) {
    const s = w.match(/^(.+)'S$/);
    const x = s ? S(capitals(s[1], near)) : capitals(w, near);
    if (x) return x;
    return word(l, next, false, miss);
  }
  const many = w.match(/^([A-Z]{2,})('?s)$/);
  if (many && !has(w)) return S(capitals(many[1], near));
  if (w.length === 1) return letters(w);
  if (get(w) === '-') return letters(w);
  if (/^[A-Z]?[a-z']*$/.test(w)) {
    const s = has(w) ? pick(get(w), end) : find(l, end);
    if (s) return stress(s, big);
    if (w.length < 3 || !/[aeiouy]/.test(l)) return letters(w.replace(/\W/g, ''));
    miss.add(l);
    return stress(find(l.replace(/'s$/, '')), big);
  }
  if (has(w)) return pick(get(w), end);
  if (w.length < 6)
    return letters(w.replace(/'?s$/, '')) &&
        (/[a-z]s$/.test(w)  ? letters(w) :
             /'?s$/.test(w) ? S(letters(w.replace(/'?s$/, ''))) :
                              letters(w));
  const s = find(l, end);
  if (!s) miss.add(l);
  return s;
}  // mRNA, IgE: by its letters
// a number as it is read out. unit: a measure follows, so it is no year
const UNITS =
    /^(?:(?:milli|micro|nano|pico|kilo|centi|deci|mega|femto)-?)?(?:grams?|liters?|meters?|moles?|units?|equivalents?|calories|osmoles?|hertz|pascals?|volts?|seconds?)$|^(?:minutes|hours|days|weeks|months|years|cells|patients|people|men|women|children|beats|breaths|percent|per|times|international|square|cubic)$/i;
export function number(t, unit) {
  const m = t.match(/^([$€£]?)([\d,]*\d|)(?:\.(\d+))?(st|nd|rd|th|'?s)?$/);
  if (!m) return null;
  const [, cur, a, b, tail] = m;
  const d = a.replace(/,/g, '');
  const n = +d;
  const one = [...d].map(c => count(+c)).join(' ');
  let s;
  if (d.length > 9 || d.length > 1 && d[0] === '0')
    s = one;
  else if (
      /^\d{4}$/.test(a) && !unit && b == null && n % 100 && n > 1099 && n < 2100 && !(n > 1999 && n < 2010) ||
      /^\d{4}$/.test(a) && b == null && n % 1000 && !(n % 100))
    s = `${count(Math.floor(n / 100))} ${n % 100 ? (n % 100 < 10 ? 'oh ' : '') + count(n % 100) : 'hundred'}`;
  else
    s = d ? count(n) : '';
  if (b != null) s = `${s} point ${[...b].map(c => count(+c)).join(' ')}`.trim();
  if (tail === 's' || tail === "'s")
    s = s.replace(/y$/, 'ie') + 's';
  else if (tail)
    s = nth(s);
  if (cur) s += ` ${{$: 'dollar', '€': 'euro', '£': 'pound'}[cur]}${s === 'one' ? '' : 's'}`;
  return s;
}
const CUT =
    /[A-Z][a-z]{1,4}[A-Z][a-z]{2,}(?:'s)?(?![A-Za-z])|[$€£]?\d[\d,]*(?:\.\d+)?(?:st|nd|rd|th|s)?(?![a-z\d])|\.?\d[\d,.]*|[A-Z]{2,}(?:'?s)?(?![a-z])|[A-Z]?[a-z]+(?:'[a-z]+)*'?|[A-Z](?:'[a-z]+)?|\p{L}|[-–—_/]+|[^\s\p{L}\d]/gu;
const SHORT = {
  'dr.': 'doctor',
  'mr.': 'mister',
  'mrs.': 'missus',
  'ms.': 'miz',
  'st.': 'saint',
  'vs.': 'versus',
  'no.': 'number',
  'fig.': 'figure',
  'approx.': 'approximately',
  'etc.': 'et cetera',
  'etc': 'et cetera',
  'e.g.': 'for example',
  'i.e.': 'that is',
  'al.': 'al',
  'prof.': 'professor',
  'w/': 'with',
  'w/o': 'without',
  lb: 'pounds',
  lbs: 'pounds',
  ft: 'feet',
  deg: 'degrees',
  gm: 'grams',
  ug: 'micrograms',
  pg: 'picograms',
  ng: 'nanograms',
  mg: 'milligrams',
  kg: 'kilograms',
  cm: 'centimeters',
  mm: 'millimeters',
  ml: 'milliliters',
  dl: 'deciliters',
  mcg: 'micrograms',
  hr: 'hour',
  hrs: 'hours',
  wk: 'week',
  wks: 'weeks',
  yr: 'year',
  yrs: 'years'
};
// a token of the text (no space in it): signs around it, and pieces said one after the other. glue: said
// without a gap, as misaki does with a hyphen between two words
const COIN = /^[$€£](?=\d)/;
const GREAT = /^(?:hundred|thousand|million|billion|trillion)\b/;
const coin = c => ({$: 'dollars', '€': 'euros', '£': 'pounds'})[c];
function parts(tok, next, before) {
  let t = tok.normalize('NFKC')
              .replace(/[‘’ʼ]/g, "'")
              .replace(/[‐‑]/g, '-')
              .normalize('NFD')
              .replace(/\p{M}/gu, '')
              .replace(/[æœø]/g, c => ({æ: 'ae', œ: 'oe', ø: 'o'})[c]);
  let lead = '';
  let tail = '';
  t = t.replace(/^["“”'(\[{<*•·]+(?=.)/, m => {
    if (/["“”]/.test(m)) lead = '“';
    return '';
  });
  for (let m; (m = t.match(/^(.*?)([.,;:!?…"“”)\]}*]|'(?!s$))$/s)) && m[1] &&
       !(SHORT[t.toLowerCase()] || /^(?:[A-Za-z]\.){2,}$/.test(t));
       t = m[1])
    if (/["“”]/.test(m[2]))
      tail = '”' + tail;
    else if (/[.,;:!?…]/.test(m[2]))
      tail = m[2] + tail;
    else if (/[)\]}]/.test(m[2]) && !tail)
      tail = '';
  if (/^[A-Z]$/.test(t) && tail === '.' && /^[a-z]/.test(next || '')) tail = '';  // E. coli
  const clock = t.match(/^(\d{1,2}):([0-5]\d)$/);
  const rate = t.match(/^(\d[\d,.]*):(\d[\d,.]*)$/);
  if (clock || rate) {
    const [, a, b] = clock || rate;
    const l = clock ?
        (b === '00' ? number(a, true) : `${number(a, true)} ${b[0] === '0' ? 'oh ' : ''}${count(+b)}`) :
        `${number(a, true)} to ${number(b, true)}`;
    return {lead, tail, list: l.split(' ').map((w, k) => ({w, raw: k ? '' : t}))};
  }
  if (/^[-–—]+$/.test(t)) return {lead, tail: '—' + tail, list: []};
  const s = Object.hasOwn(SHORT, t)            ? SHORT[t] :
      SHORT[t.toLowerCase()] && /[./]/.test(t) ? SHORT[t.toLowerCase()] :
                                                 null;
  if (s) return {lead, tail, list: s.split(' ').map(w => ({w}))};
  if (/^(?:[A-Za-z]\.){2,}$/.test(t))
    return {lead, tail, list: [{w: t.replace(/\./g, '').toUpperCase(), spell: true}]};
  const one = t.replace(/–/g, '-');
  if (/^[A-Za-z']+(?:-[A-Za-z']+)+$/.test(one) && (has(one) || has(one.toLowerCase())))
    return {
      lead,
      tail,
      list: [{w: one, whole: has(one) ? one : one.toLowerCase()}]
    };  // a name in two parts that stands in the list as one, also with the long dash between them
  const out = [], owed = GREAT.test(t) && before?.match(COIN);
  if (COIN.test(t) && GREAT.test(next || '')) t = t.slice(1);
  const space = /\d|\//.test(t);
  let dash = false;
  for (const [x] of t.matchAll(CUT)) {
    if (/^[A-Z][a-z]+[A-Z]/.test(x)) {
      const l = x.toLowerCase();
      const q = x.replace(/'s$/, '');
      const s = list.has(q) && pick(get(q));
      if (s) {
        out.push({w: x, said: q === x ? s : S(s), glue: !space && out.length > 0, dash});
        dash = false;
        continue;
      }
      (find(l) || /^mc/.test(l) ? [l] : x.match(/[A-Z][a-z]+(?:'s)?/g))
          .forEach((w, k) => out.push({w, glue: !space && out.length > 0, dash: dash && !k}));
      dash = false;
      continue;
    }  // a name with a capital inside is one word when the list knows it, and always behind Mc
    if (/^[-–—_]+$/.test(x)) {
      if (!out.length && /\d/.test(t)) out.push({w: 'minus'});
      dash = true;
      continue;
    }
    if (/\d/.test(x)) {
      const m = x.match(/^(.*?)([.,]*)$/), q = number(m[1], UNITS.test(next || ''));
      (q || [...x.replace(/\D/g, '')].map(c => count(+c)).join(' '))
          .split(' ')
          .forEach((w, k) => out.push({w, soft: w === 'point', raw: k ? '' : x, dash: dash && !k}));
    } else if (/^['\p{L}]/u.test(x) && x !== "'") {
      const g = SIGN[x] && !/[A-Za-z]/.test(x) ? SIGN[x].split('|')[0] : null;
      g ? g.split(' ').forEach(w => out.push({w})) : out.push({w: x, glue: !space && out.length > 0, dash});
    } else if (x !== '/' && SIGN[x])
      SIGN[x].split('|')[0].split(' ').forEach(w => out.push({w}));
    else if (STOP.test(x) && out.length)
      out.at(-1).stop = x;
    dash = false;
  }
  if (owed) out.push({w: coin(owed[0])});
  return {lead, tail, list: out};
}
// text → { signs, at: for each of its words (cut at the spaces) where its sounds begin, -1 when it has none;
// miss: words nobody knows (they are left out until learned) }
export function sounds(text) {
  const words = text.split(' ');
  const P = words.map((w, i) => parts(w, words[i + 1]?.replace(/[^\p{L}]/gu, ''), words[i - 1]));
  const flat = [];
  const miss = new Set();
  const B = words.map(bare);
  // a name of several words, with spaces or hyphens between them, and nothing else: each word gets its own
  // signs, so the mark still finds it
  B.forEach((b, i) => {
    for (const [W, X] of names.get(b.split('-')[0]) || []) {
      const got = [];
      let k = 0;
      for (let j = i; j < B.length && k < W.length; j++) {
        const q = B[j].split('-');
        if (j > i && (P[j - 1].tail || P[j].lead) ||
            q.some((x, n) => x !== W[k + n] && x !== W[k + n] + "'s"))
          break;
        got.push([j, q.map((x, n) => x === W[k + n] ? X[k + n] : S(X[k + n])).join(' ')]);
        k += q.length;
      }
      if (k === W.length) got.forEach(([j, said]) => P[j].list = [{w: words[j], said}]);
    }
  });
  P.forEach((p, n) => {
    if (p.lead) flat.push({sign: p.lead, n});
    p.list.forEach((x, k) => flat.push({...x, n, k}));
    for (const c of p.tail) flat.push({sign: c, n});
  });
  // for ways.js the words as the page has them: numbers in digits, a hyphen as a word of its own
  const page = [];
  const spot = flat.map(x => {
    if (x.dash) page.push('-');
    if (x.raw === '') return -1;
    page.push(x.sign ?? x.raw ?? x.w);
    const i = page.length - 1;
    if (x.stop) page.push(x.stop);
    return i;
  });
  const toks = flat.map(x => x.sign ?? x.w);
  const loud = i => /^[A-Z]{2,}$/.test(toks[i] || '');
  const near = i => (loud(i - 1) || loud(i + 1)) &&
      [i - 1, i, i + 1].some(k => loud(k) && toks[k].length > 5 && find(toks[k].toLowerCase()));
  let next = null;
  for (let i = flat.length - 1; i >= 0; i--) {
    const x = flat[i];
    if (x.sign) {
      if (STOP.test(x.sign)) next = null;
      continue;
    }
    if (x.stop) next = null;
    const w = /^[A-Za-z']+$/.test(x.w) ? !x.spell && spot[i] >= 0 && way(page, spot[i]) : undefined;
    x.s = x.said ? x.said :
        x.whole  ? pick(get(x.whole), next == null) :
        x.soft   ? stress(word(x.w, next, false, miss), -2) :
        w ? stress(w, x.w === x.w.toLowerCase() || x.w.length === 1 || /^(?:In|By)$/.test(x.w) ? null : .5) :
        x.spell ? letters(x.w) :
                  word(x.w, next, near(i), miss) || '';
    const c = x.s.match(SOUND);
    if (c) next = STOP.test(c[0]) ? null : VOWEL.test(c[0]);
  }
  P.forEach((p, n) => {
    const own = flat.filter(x => x.n === n && x.s && !x.sign);
    if (own.length < 2 || !own.slice(1).every(x => x.glue)) return;
    const h = own.map(x => ({
                        x,
                        strong: x.s.includes('ˈ'),
                        heavy: [...x.s].reduce((a, c) => a + (/[AIOQWYʤʧ]/.test(c) ? 2 : 1), 0)
                      }));
    if (h.length === 2 && own[0].w.length === 1)
      own[1].s = stress(own[1].s, -.5);
    else if (h.filter(y => y.strong).length > (h.length + 1) >> 1)
      h.sort((a, b) => a.strong - b.strong || a.heavy - b.heavy)
          .slice(0, h.length >> 1)
          .forEach(y => y.x.s = stress(y.x.s, -.5));
  });  // two words joined by a hyphen: one of them steps back
  // single letters in a row are one short form, S P O 2: only the last one is strong, and nothing parts them
  const lone = i => flat[i] && /^[A-Z]$/.test(flat[i].w || '') && !flat[i].spell;
  flat.forEach((x, i) => {
    if (!lone(i) || !lone(i + 1) && !lone(i - 1)) return;
    x.s = stress(letters(x.w), lone(i + 1) ? -.5 : null);
    if (lone(i - 1)) x.tied = true;
  });
  let signs = '';
  const at = new Array(words.length).fill(-1);
  flat.forEach((x, i) => {
    const s = x.sign ?? x.s;
    if (!s) return;
    const joined = x.sign ?
        x.sign !== '“' && x.sign !== '—' :
        x.tied || x.glue && flat[i - 1]?.n === x.n && !!flat[i - 1].s || signs.endsWith('“');
    if (signs && !joined && !signs.endsWith(' ')) signs += ' ';
    if (!x.sign && at[x.n] < 0) at[x.n] = signs.length;
    signs += s + (x.stop || '');
  });
  return {signs: signs.replace(/ɾ/g, 'T').replace(/ʔ/g, 't'), at, miss: [...miss]};
}
