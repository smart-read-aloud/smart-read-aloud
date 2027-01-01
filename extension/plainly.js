import {spelled} from './spelled.js';
// What a small voice cannot read by itself is written out in words before it gets the text: Roman numerals,
// units, fractions, codes. General rules; the page and the marking keep the page's own words.
const ROMAN =
    Object.fromEntries('I II III IV V VI VII VIII IX X XI XII XIII'.split(' ').map((r, i) => [r, i + 1]));
const R = '(?:XI{0,3}|IX|IV|VI{0,3}|I{1,3}|X)';
const AFTER =
    '(?:types?|stages?|class(?:es)?|grades?|factors?|nerves?|phases?|leads?|categor(?:y|ies)|levels?|zones?|parts?|groups?|trials?|chapters?|tables?|figures?|volumes?)';
const UNIT = {
  m: 'meter',
  g: 'gram',
  L: 'liter',
  l: 'liter',
  mol: 'mole',
  Eq: 'equivalent',
  U: 'unit',
  IU: 'international unit',
  Osm: 'osmole',
  osm: 'osmole',
  Hz: 'hertz',
  Pa: 'pascal',
  V: 'volt',
  cal: 'calorie',
  s: 'second',
  sec: 'second',
  min: 'minute',
  h: 'hour',
  hr: 'hour',
  d: 'day',
  day: 'day',
  week: 'week',
  month: 'month',
  year: 'year',
  dose: 'dose',
  beats: 'beat',
  breaths: 'breath',
  cells: 'cell',
  cell: 'cell',
  gm: 'gram',
  ug: 'microgram',
  uL: 'microliter',
  ul: 'microliter',
  cc: 'cc',
  lb: 'pound',
  lbs: 'pound',
  oz: 'ounce',
  ft: 'foot'
};
const PRE = {
  mc: 'micro',
  m: 'milli',
  µ: 'micro',
  μ: 'micro',
  n: 'nano',
  p: 'pico',
  f: 'femto',
  k: 'kilo',
  c: 'centi',
  d: 'deci',
  M: 'mega'
};
const WHOLE = /^(?:day|week|month|year|dose|beats|breaths|cells?)$/;  // the page's own words stay as they
                                                                      // are: a 5 day course
const ALONE = /^(?:V|Pa|Osm|osm|s)$/;  // too short or too rare to stand for a unit right behind a number: 3
                                       // V, the 1980s
function unit(u, many) {
  const e = u.match(/^(.+?)([23²³])$/), b = e ? e[1] : u;
  let w = UNIT[b];
  if (!w)
    for (const p in PRE)
      if (b.length > p.length && b.startsWith(p) && UNIT[b.slice(p.length)] &&
          !/^(?:min|h|hr|d|day|week|month|year|dose|beats|breaths|cells?|gm|ug|u[lL]|cc|lbs?|oz|ft)$/.test(
              b.slice(p.length))) {
        const x = UNIT[b.slice(p.length)];
        w = PRE[p] + (/unit|equiv/.test(x) ? '-' : '') + x;
        break;
      }  // "milli-units" with a break: run together it sounds like "million units"
  return w &&
      (e ? (/[2²]/.test(e[2]) ? 'square ' : 'cubic ') : '') +
      (many && w === 'foot' ? 'feet' : w + (many && !/hertz$|^cc$/.test(w) ? 's' : ''));
}
// tied to its number by a hyphen a measure describes what follows, and people say it in the singular: a 5-cm
// mass, an 8-kg (18-lb) weight loss, a 3-cm (1.2-in) wound, a 24-h recording
const TIED = {
  in : 'inch',
  yr: 'year',
  wk: 'week',
  mo: 'month'
};
const TIE =
    /(?<![\w.,/]|[\w]-)(?:(\d{1,3}(?:\.\d+)?)-)?(\d[\d.,]*)-((?:[cmkdnµμu]?m|[mkµμunp]?g|gm|mcg|[mdµμu]?[lL]|cc|lbs?|oz|in|ft|hr?|min|sec|yr|wk|mo|m?mol|mEq|mOsm|kcal|IU|U|[kM]?Hz)(?:\/[a-zA-Zµμ]+[23²³]?){0,2})(?![A-Za-z\d/²³+]|-\d)/g;
const spell = t => [...t.toUpperCase()].join(' ');
// own: for a voice that gets sounds (Kokoro): no other spellings, and a hyphen stays, because sounds.js says
// what it means
export function plainly(t, own) {
  t = t.replace(/[‐‑]/g, '-')
          .replace(
              /(?<=\/\s?[cmµμ]?m|\d\s?[cmkµμ]?m)\^([23])(?!\d)/g, '$1');  // mm^3 is typed for a raised 3
  t = t.replace(
      /(?<=\d(?:\s?[cm]m)?)\s?[x×]\s?(?=\d[\d.]*(?:(?:\s?[cm]m)?\s?[x×]\s?\d[\d.]*)?(?:\s|-)?[cm]m\b)/g,
      ' by ');  // a 2 x 3 cm mass
  t = t.replace(
      new RegExp(
          `\\b(${AFTER}\\s+)(${
              R})([abAB])?\\b((?:(?:\\s*,\\s*(?:and|or)\\s+|\\s+(?:and|or|to|through)\\s+|\\s*[-–/]\\s*)${
              R}[abAB]?\\b|\\s*,\\s*${R}[abAB]?\\b(?=\\s*(?:[,;.:)]|$|and\\b|or\\b)))*)`,
          'gi'),
      (m, a, r, s, more) => ROMAN[r] ? a + ROMAN[r] + (s ? ' ' + s : '') +
              more.replace(
                  new RegExp(`\\b(${R})([abAB])?\\b`, 'g'), (_, x, y) => ROMAN[x] + (y ? ' ' + y : '')) :
                                       m);
  t = t.replace(
      /\b(VI{1,3}|I{2,3}|IX|XI{1,3})([abAB])?\b(?!-)/g,
      (_, r, s) =>
          ROMAN[r] + (s ? ' ' + s : ''));  // these can be nothing else; IV alone may be intravenous and stays
  t = t.replace(TIE, (m, from, n, u) => {
    const [a, ...per] = u.split('/').map(x => TIED[x] || unit(x));
    return !a || per.some(x => !x) ?
        m :
        `${from ? from + (+from < +n ? ' to ' : '-') : ''}${n}-${a}${per.map(x => '-per-' + x).join('')}`;
  });
  t = t.replace(/\bmm\s?\/?\s?Hg\b/g, 'millimeters of mercury')
          .replace(/(\d%?)\s?[–‒]\s?(?=\d)/g, '$1 to ')
          .replace(
              /(?<![\d.,/-])(\d{1,3}(?:\.\d+)?)-(\d{1,3}(?:\.\d+)?)(?![\d.,]*[-/\d])/g,
              (m, a, b) => +a < +b ? a + ' to ' + b : m)
          .replace(
              /(?<![\d.,/-])(\d{1,3}(?:,\d{3})*)(\s?)-\2([$€£]?)(\d{1,3}(?:,\d{3})+)(?![\d-]|[.,]\d)/g,
              (m, a, _, c, b) => +a.replace(/,/g, '') < +b.replace(/,/g, '') ? `${a} to ${c}${b}` : m)
          .replace(/(^|[\s(:,;=])−\s?(?=\d)/g, '$1minus ');
  t = t.replace(
      /(?<![A-Za-z\d.,]|[A-Za-z]-)(\d[\d.,]*)\s?((?:[a-zA-Zµμ]+[23²³]?)?(?:\/[a-zA-Zµμ]+[23²³]?){0,2})(?![\w/²³])/g,
      (m, n, u, at, all) => {
        if (!u || !m.includes(' ') && !u.includes('/') && ALONE.test(u) || ALONE.test(u) && u !== 's')
          return m;
        const [a, ...per] = u.split('/');
        const alone = /\ban? (?:\d[\d.]*(?: ?[cm]m| centimeters?| millimeters?)? ?(?:x|×|by) ?)*$/i.test(
                          all.slice(Math.max(0, at - 40), at)) &&
            /^,? (?!of\b)[a-z]/.test(all.slice(at + m.length));
        const one = !a ? '' : WHOLE.test(a) ? a : unit(a, n !== '1' && !alone);
        const rest = per.map(p => unit(p));
        return a && !one || rest.some(x => !x) ?
            m :
            `${n} ${one}${rest.map(x => ' per ' + x).join('')}`.replace(/\s+/g, ' ');
      });
  t = t.replace(/\bN\/A\b/gi, 'not applicable')
          .replace(/\b([A-Z][a-z]?):([A-Z][a-z]?)\b/g, (_, a, b) => spell(a) + ' to ' + spell(b));
  t = t.replace(
           /(?<![\d/.])(\d{1,3})\/(\d{1,3})(?![\d/.]*[\d/])/g,
           (_, a, b) => a + (+a > 39 && +b > 19 && +a > +b ? ' over ' : ' slash ') + b)
          .replace(/\b([A-Z][A-Za-z]*\d*)\/(?=[A-Z][A-Za-z]*\d*\b)/g, '$1 slash ');
  t = t.replace(
           /\b(?=[A-Za-z]*[A-Z])([A-Za-z]{2,6})-?(\d{1,4})([a-z]?)(\d{0,2})\b(\+?)/g,
           (m, a, n, c, k, plus) =>
               /^(?:[A-Z][a-z]{2,}|[a-z]+)$/.test(a) || a.length > 4 && /[AEIOU]/i.test(a) ? m :
                                                                                             spell(a) + ' ' +
                   n + (c ? ' ' + c.toUpperCase() : '') + (k ? ' ' + k : '') + (plus ? ' positive ' : ''))
          .replace(/ positive (?=[\s,.;:)]|$)/g, ' positive');
  t = t.replace(/\b(?!ITS\b|ILL\b)([B-DF-HJ-NP-TV-XZI][B-DF-HJ-NP-TV-XZ]{2})\b/g, m => spell(m));
  t = t.replace(/\b([A-Z][a-z]?)(?:\+{1,2}|⁺)(?=[\s,.;]|$)/g, '$1 plus')
          .replace(/\s?%/g, ' percent')
          .replace(
              /([$€£]\s?)?(\d[\d,]*)\.(\d+)/g,
              (m, money, a, b) => money ? m : `${a} point ${[...b].join(' ')}`);
  return own ? t.replace(/\s+/g, ' ').trim() :
               spelled(t.replace(/(?<=[\p{L}\d])[-‐‑](?=\p{L})|(?<=\p{L})[-‐‑](?=\d)/gu, ' ')
                           .replace(/(?<=\p{L}{2})[-‐‑](?=\s)/gu, '')
                           .replace(/\s+/g, ' ')
                           .trim());  // it says a hyphen between two words now and then: "glucagon dash
                                      // secreting" (heard, and 0.31 s of "dash" found in the sound)
}
