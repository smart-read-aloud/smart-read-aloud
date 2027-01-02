// Finds what a person would read on a page: paragraphs word for word, tables as sentences. No site has rules
// of its own here.
globalThis.ReadAloudText ||= (() => {
  const SKIP =
      'script,style,noscript,template,svg,canvas,video,audio,iframe,object,button,input,select,textarea,nav,footer,[role=navigation],[role=toolbar],[role=menu],[role=menubar],[role=tablist],[role=button],[role=contentinfo],[role=search],[aria-hidden=true],[hidden],sup:has(>a[href^="#"]),read-aloud-bar';
  const RIGHTS = /©|\(c\) ?\d{4}|\bcopyright\b|all rights reserved/i;
  const words = t =>
      (t.replace(/ than or equal to /g, ' than ').match(/[\p{L}\p{N}][\p{L}\p{N}'’.-]*/gu) || []).length;
  const inline = el =>
      el.dataset?.bit !== undefined || /^(inline|contents|ruby)/.test(getComputedStyle(el).display);
  const seen = el => getComputedStyle(el).display === 'contents' ||
      el.checkVisibility({opacityProperty: true, visibilityProperty: true}) &&
          !(el.offsetWidth <= 1 && el.offsetHeight <= 1 && !inline(el));
  const tidy = t => t.replace(/[\s\u00a0\u200b]+/g, ' ').trim();

  // ---- symbols a voice would skip or misread. The four signs of comparison are said by their names, as they
  // are read off a page: "less than or equal to 5", never "at most 5"
  const SEX = {'♀': 'female', '♂': 'male'};
  const ALONE =
      /^(?:with|without|and|or|of|in|on|at|aged?|who|whose|that|than|greater|less|more|most|equal|equally|under|over|to|vs|versus|are|is|was|were|have|has|had|may|can|should|only|after|before|during|from|as|but|not|between|usually|often|typically|present|develop)$/i;
  const SAY = [
    [
      /([♀♂])[\uFE0E\uFE0F]?\s*(?::|\/(?=\s*[♀♂][\uFE0E\uFE0F]?\s+ratio))\s*([♀♂])[\uFE0E\uFE0F]?/gu,
      (_, a, b) => `${SEX[a]} to ${SEX[b]}`
    ],
    [
      /([♀♂])[\uFE0E\uFE0F]?(?:(\s*)(\p{L}+(?!\p{L})))?/gu,
      (_, a, gap = '', w = '') => SEX[a] + (w && !ALONE.test(w) ? ' ' : 's' + (w && ' ')) + w
    ],  // "female infants", "more common in males"
    [/(?<=[\p{L}\p{N})⁺⁻+%])(?=[↑⬆⇑↓⬇⇓])/gu, ' '],  // "BP↑" is two words
    [
      /(?<=[\p{L}\p{N})])(?<!\b(?:if|when|is|are|be|and|or|with|of|no|an?|the))\s*([↑⬆⇑↓⬇⇓])\uFE0F?\s+(?=(?:can|could|may|might|will|would|is|are|was|were|causes?|leads?|results?|occurs?|produces?|triggers?)\b)/giu,
      (_, a) => /[↑⬆⇑]/.test(a) ? ' increase ' : ' decrease '
    ],  // "BP ↑ may cause headache": a rise does something
    [/[↑⬆⇑]{2,}\uFE0F?\s*/g, 'greatly increased '],
    [/[↓⬇⇓]{2,}\uFE0F?\s*/g, 'greatly decreased '], [/[↑⬆⇑]\uFE0F?\s*/g, 'increased '],
    [/[↓⬇⇓]\uFE0F?\s*/g, 'decreased '], [/\s*[→⟶➔➜➞➡⇒⟹]\uFE0F?\s*/g, arrow],
    [/\s*(?:[≥⩾≧]|(?<![-=<>])>=(?![=>]))\s*/g, ' greater than or equal to '],
    [/\s*(?:[≤⩽≦]|(?<![-=<>])<=(?![=>]))\s*/g, ' less than or equal to '],
    [/\s*±\s*/g, ' plus or minus '], [/^[•▪◦●■]\s*/, '']
  ];
  // an arrow says that one thing comes after another; why, only what stands before it can tell. "A, leading
  // to b, then c, then d". After an order: "stop the drug, then ...". Between two numbers: "5 to 10 mg". A
  // test, a kind or a limit leads to nothing, it only has something beside it: "culture: yeast", "facial: a
  // scan", "level greater than 150: ..."
  const BODY = new RegExp(
      '^(?:surface|liver|lung|brain|bone|marrow|kidney|heart|spleen|pancreas|stomach|bowel|intestine|colon|rectum|bladder|uterus|ovary|ovarie|peritoneum|pleura|skin|blood|bloodstream|circulation|lymphatic|node|spine|eye|retina|ear|nose|throat|mouth|neck|chest|abdomen|pelvis|arm|leg|hand|foot|feet|atrium|ventricle|aorta|artery|arterie|vein|lumen|cavity|space|nucleus|cytoplasm|membrane|cortex|medulla|duct|tubule|site|tissue|organ)s?$',
      'i');
  function arrow(sign, at, all) {
    const ARROW = /[→⟶➔➜➞➡⇒⟹]\uFE0F?/;
    const bare = all.slice(0, at).replace(/\([^()]*\)/g, '').split(/[;:.](?=\s|$)/).at(-1).split(ARROW);
    const left = tidy(bare.at(-1));
    const right = all.slice(at + sign.length);
    const end = left.match(/\S+$/)?.[0] || '';
    if (!/\S/.test(right)) return '';
    if (/\d\s?(?:%|\p{L}{1,5})?$/u.test(left) && /^[\d.]/.test(right)) return ' to ';
    if (bare.length > 1 && left && !/,/.test(left) || ORDER.test(low(left))) return ', then ';
    const goal =
        tidy(right)
            .split(/[,;:.(→⟶➔➜➞➡⇒⟹]|\s(?:of|in|on|within|and|or|with|via|by|for|at)\s/)[0]
            .trim()
            .match(/\S+$/)
            ?.[0] ||
        '';
    if (left && BODY.test(goal))
      return ' to ';  // "tumor → surface of the liver": it goes there, it does not cause it
    const then = tidy(right).split(/[→⟶➔➜➞➡⇒⟹]|[;.:](?=\s|$)/)[0];
    const acts =
        /^(?:may|can|could|will|is|are|causes|leads|results|reduces|inhibits|activates|stimulates|prevents|blocks|produces|triggers|raises|lowers|stops|allows|impairs|promotes|(?:in|de)creases(?!\s+(?:in|of)\b))\s+\p{L}/iu;
    if (left && acts.test(then)) return ', which ';
    if (left && (clause(then) || /^(?:\S+\s+){1,6}?causes\s+(?!of\b)\p{L}/iu.test(then))) return ', so ';
    return /^(?:cultures?|tests?|testing|biops(?:y|ies)|smears?|stains?|swabs?|scans?|screens?|screening|levels?|titers?|scores?|counts?|age|imaging|mri|ct|x-rays?|ultrasound|ultrasonography)$/i
                .test(end) ||
            /[<>≤≥=]\s*\d[^,]*$/.test(left) || end && DESCRIBES.test(end) ?
        ': ' :
        `${left ? ', ' : ' '}leading to `;
  }
  // short forms are spoken in full, as a person reads them; capitals stay (IE is infective endocarditis)
  const SPOKEN = [
    [/(?<![\d.,–−-])1\s?×(?=\s+\p{L}|\s*(?:$|[,;.)]))/gu, '1 time'],
    [/\b(about|approximately|around|roughly)\s+[~≈∼]\s?(?=\d)/gi, '$1 '],
    [/(?<![\p{L}\d)\]]\s?)[~≈∼]\s?(?=[\d.<>≤≥])/gu, 'about '],
    [/(\d)\s?×(?=\s+\p{L}|\s*(?:$|[,;.)]))/gu, '$1 times'], [/(\d)-hrs?\b/g, '$1-hour'],
    [/(\d)-wks?\b/g, '$1-week'], [/(\d)-yrs?\b/g, '$1-year'],
    [/(\d(?:st|nd|rd|th))\s?\/\s?(?=\d{1,2}(?:st|nd|rd|th)\b)/g, '$1 or ']
  ];
  // a number up to 99 in a name, as a word: with digits alone Google's voice still said "one comma
  // twenty-five"
  const DIGITS =
      'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'
          .split(' ');
  const TENS = 'twenty thirty forty fifty sixty seventy eighty ninety'.split(' ');
  const NAMED = n => !/^\d+$/.test(n) ? n :
      +n < 20                         ? DIGITS[+n] :
                                        TENS[(n / 10 | 0) - 2] + (n % 10 ? '-' + DIGITS[n % 10] : '');
  const FULL = [
    [/(^|[\s(\[“"—–-])(?:e\.\s?g\.|eg\b\.?),?/g, '$1for example,'],
    [/(^|[\s(\[“"—–-])(?:i\.\s?e\.|ie\b\.?),?/g, '$1that is,'],
    [/(^|[\s(\[])E\.\s?g\.,?/g, '$1For example,'], [/(^|[\s(\[])I\.\s?e\.,?/g, '$1That is,'],
    [/\bvs\b\.?/g, 'versus'], [/(^|\s)w\/o(?=\s)/g, '$1without'], [/(^|\s)w\/(?=\s|\p{L}{2})/gu, '$1with '],
    // chromosomes as a doctor says them: 45,X is "45 X" and 47,XY,+21 is "47 X Y, plus 21"; a comma right
    // between a number and a letter was heard as "45 point X" and "46 comma X Y"
    [
      /(?<![\p{L}\d.,])(\d\d),([XY]{1,6}|X[0O])(?![\p{L}\d])((?:,\s?[+−–-]\s?\d{1,2}(?!\d))*)(,(?=[\p{L}\d]))?/gu,
      (_, n, s, more, end) => `${n} ${[...s].join(' ')}${
          more.replace(
              /,\s?([+−–-])\s?/g, (_, c) => c === '+' ? ', plus ' : ', minus ')}${end ? ', ' : ''}`
    ],
    [/(\d\d(?: [XY0O])+)\s?\/\s?(?=\d\d [XY]\b)/g, '$1, '], [/(\d),(?=\p{L})/gu, '$1, '],
    // Google's voice says the comma in 1,25-dihydroxyvitamin D, 2,3-BPG and 17,20-lyase and the sign in
    // t(9;22) out loud ("one comma twenty-five"), and in 200/mm³ it leaves out the "per" (heard in a real
    // reading): a doctor says "one twenty-five", "t nine twenty-two", "200 per cubic millimeter"
    [
      /(?<![\p{L}\d.,])(\d{1,2}[′']?)((?:,\d{1,2}[′']?)+)(?=[-‐‑]\(?\p{L}|\(\p{L})/gu,
      (_, ...n) => (n[0] + n[1]).split(',').map(x => NAMED(x)).join(' ')
    ],
    [
      /(?<!\p{L})t\((\d{1,2}|[XY])\s?[;,]\s?(\d{1,2}|[XY])\)(?:\(([pq][\d.]*)\s?[;,]\s?([pq][\d.]*)\))?/gu,
      (_, a, b, c, d) => `t ${a} ${b}${c ? `, ${c} ${d}` : ''}`
    ],
    [/(?<=[\p{L}\d²³])\s?\/\s?mm(?:³|\^?3)(?![\p{L}\d])/gu, ' per cubic millimeter']
  ];
  // a voice drops and hurries inside parentheses: it gets commas instead; the words stay the same. f(x),
  // Ca(OH)2 and list marks such as a) are left alone
  const PLAIN =
      /^(?:(?:very|often|usually|mostly) )?(?:for example|that is|(?:loss|gain)-of-function|however|overall|in general|in addition|long|short|sharp|thick|thin|flat|round|red|white|black|blue|yellow|brown|green|gr[ae]y|pink|purple|dark|bright|young|old|new|big|wide|narrow|deep|shallow|slow|fast|rapid|quick|strong|weak|clear|clean|sterile|fresh|open|closed|heavy|light|hot|smooth|rough|single|multiple|double|focal|diffuse|patchy|itchy|scaly|watery|bloody|greasy|waxy|shiny|crusty|sticky|foul-smelling)$/i;
  const kindWord = t => TRAIT.test(t.toLowerCase()) &&
      !/^(?:(?:fe)?male|elderly|adult|obese|overweight|inpatient|outpatient)$/i.test(t);
  const adjective = t => PLAIN.test(t) || quality(t) || kindWord(t) ||
      words(t) < 4 && quality(t.replace(/^.*-(?=\p{L}{4,}$)/u, ''));
  const SHORTFORM = /^\p{Lu}[\p{L}\d-]*\p{Lu}[\p{L}\d-]*$/u;
  const SAMENOUN =
      /^\s+(?:\p{Lu}[\p{L}\d-]*\p{Lu}[\p{L}\d-]*,\s+)*\p{Lu}[\p{L}\d-]*\p{Lu}[\p{L}\d-]*\s+(?!(?:and|or|with|without|for|from|in|on|of|to|by|at|if|is|are|was|were|may|can|than|as|but|not|due|during|after|before|when)\b)\p{Ll}{3,}/u;  // "ALT, AST levels": two short forms with one word between them are no two things
  const onlyKind = t => {
    const k = t.match(/^[^\p{L}]*(\p{L}[\p{L}-]*)\s+\(/u);
    return !!k && adjective(k[1].toLowerCase());
  };  // "Dietary (salt, sugar)" tells the kind and names no thing: it never stands behind "include"
  function level(t, point) {  // point: what stands in a cell. "Toxin a (from b), toxin c" is heard as three
                              // when all of it is commas: "toxin a, from b; toxin c"
    t = t.replace(/(\p{L})\((e?s)\)/gu, '$1$2');
    let out = '';
    let ended = -1;
    let part = {aside: false, closes: false, tops: [], start: 0};
    const open = [], parts = [part];
    for (let i = 0; i < t.length; i++) {
      const c = t[i], rest = t.slice(i + 1);
      if (c === '(' || c === '[') {
        const free = /(^|[\s,;:.!?–—“"‘'/-])$/.test(out) && !/^\s*$/.test(rest) &&
            !(/\S$/.test(out) && /^[^\s()[\]]*[)\]][\p{L}\d-]/u.test(rest));
        open.push(free ? !out.trim() ? 'start' : 'mid' : '');
        if (!free) {
          out += c;
          continue;
        }
        out = out.trimEnd();
        if (out && !/[“"‘]$/.test(out)) out += /[,.;:!?–—]$/.test(out) ? ' ' : ', ';
        while (/\s/.test(t[i + 1])) i++;
        continue;
      }
      if (c === ')' || c === ']') {
        const o = open.pop();
        if (o === '' || o === undefined && /^\s*\S{1,3}$/.test(out)) {
          out += c;
          continue;
        }
        out = out.trimEnd();
        if (point && o === 'mid' && !open.length) {
          part.aside = true;
          ended = out.length;
          if (/^\s*(?:(?:and|or)\b|&|\/)/i.test(rest) && !/[.;:!?]$/.test(out)) {
            part.closes = true;
            out += ';';
            if (/^\s*\//.test(rest)) {
              while (/[\s/]/.test(t[i + 1])) i++;
              out += /^[\s/]*\p{L}/u.test(rest) && !/^[\s/]*or\b/i.test(rest) ? ' or ' : ' ';
            }
            continue;
          }
        }
        if (!/^\s*([.,;:!?)\]”"’]|$)/.test(rest) && !/[.,;:!?]$/.test(out))
          out += o === 'start' ? ':' : ',';
        continue;
      }
      if (point && c === ',' && !open.length && /^\s/.test(rest) &&
          (out.length === ended || !/^\s(?:(?:leading to|then)\b|(?:1[89]|20)\d\d(?!\d))/.test(rest))) {
        const item =
            tidy(out.slice(Math.max(part.tops.at(-1) + 1 || 0, part.from || 0)).replace(/^[\s,;:.]+/, ''));
        if (!adjective(item) && !(SHORTFORM.test(item) && SAMENOUN.test(rest)))
          part.tops.push(out.length);
        else
          part.from = out.length + 1;
      }
      out += c;
      if (point && /[:;.?!]/.test(c) && !open.length && /^\s/.test(rest))
        parts.push(part = {aside: false, closes: false, tops: [], from: out.length, start: out.length});
    }
    const strong = new Set(parts.flatMap(
        (p, i) => p.aside && p.tops.length && !clause(tidy(out.slice(p.start, parts[i + 1]?.start))) ?
            p.tops :
            []));
    if (strong.size)
      out =
          Array.from({length: out.length}, (_, i) => strong.has(i) ? ';' : out[i])
              .join(
                  '');  // only in the part of the line where the parenthesis stands: in 'stage 1 (2 weeks):
                        // cough, fever' the comma stays, and so it does behind a quality ('mild, dry cough')
    return out.replace(/,(\s*,)+/g, ',')
        .replace(/\s+([,;:!?]|\.(?!\d))/g, '$1')
        .replace(/,([;:!?]|\.(?!\d))/g, '$1');
  }  // .05 is a number, not the end of a sentence
  const UNITS = [
    ...[['hr', 'hour'], ['wk', 'week'], ['yr', 'year']].map(
        ([a, b]) => [new RegExp(`(?<![\\d.,–−-]|\\d (?:to|or) )1\\s?${a}s?\\b\\.?`, 'g'), '1 ' + b]),
    [/(\d)\s?hrs?\b\.?/g, '$1 hours'], [/(\d)\s?wks?\b\.?/g, '$1 weeks'], [/(\d)\s?yrs?\b\.?/g, '$1 years'],
    [/(?<![\d.,–−-])1\s?x(?=\s|$)/g, '1 time'], [/(\d)\s?x(?=\s|$)/g, '$1 times'],
    [/(\d)\^([-−–]?\d+)/g, '$1 to the power of $2'],
    [/([\p{Ll}\d%]\)?) (AND|OR) (?=[\p{L}\d(<>≥≤])/gu, (_, a, b) => `${a} ${b.toLowerCase()} `]
  ];
  // A slash between two words. No voice knows what it means ("numbness slash tingling"), and no single word
  // fits all: read on some 1,100 different ones in tables, exam questions, web pages. Said is only what the
  // words themselves prove: a rate is "per" (cigarettes/day), a ratio "to" (albumin/creatinine ratio), two
  // codes and the two parts of one drug nothing at all (V/Q, levodopa/carbidopa), a scan of two parts "and".
  // Everything else is "or": of 100 pairs drawn by lot from questions nobody had looked at it is right for
  // 93, also for two names of one thing (trismus/lockjaw), and in a list it keeps the two together, which a
  // pause does not
  const TRAIT =
      /^(?!(?:[a-z]*-)?(?:[a-z]*ment|patient|parent|adolescent|infant|agent|event|content|student|resident|plant|accident|component|animal|hospital|denial|withdrawal|removal|survival|trial|interval|signal|journal|material|mineral|metal|crystal|canal|individual|chemical|clinic|topic|ovary|capillary|library|summary|diary|boundary|memory|history|laboratory|category|theory|factory|molar|sugar|collar|pillar|dollar|seed|bed|speed|weed|need|feed|(?:cortico)?steroid|opioid|retinoid|cannabinoid|(?:para)?thyroid|keloid|hemorrhoid|choroid|typhoid|motive|objective|perspective|additive|laxative|relative|table|cable|vegetable|syllable|variable|ear|year|bear|scar|bar|car|jar|tear|gear|idea|sea|area|percent|moment|music|panic|traffic|fabric|republic|arsenic|garlic|colic|pelvis|mimic|statistic|logic|magic|critic|public)s?$)(?:[a-z]+-)*(?:[a-z]{2,}(?:ic|al|ous|ful|less|able|ible|ed|ive|ary|ory|ent|ant|oid|ular|ile|ish|genic|toid)|sensory|motor|normal|abnormal|high|low|raised|absent|present|common|rare|unknown|unclear|positive|negative|mild|moderate|severe|acute|subacute|hyperacute|chronic|minimal|proximal|distal|sudden|gradual|intact|warm|cool|cold|hot|dry|wet|moist|pale|soft|firm|hard|tender|mobile|fixed|small|large|big|early|late|same|different|benign|malignant|upper|lower|inner|outer|middle|left|right|anterior|posterior|superior|inferior|internal|external|deep|superficial|male|female|young|old|new|recent|prior|previous|current|single|multiple|double|partial|full|complete|incomplete|round|oval|flat|raised|linear|smooth|rough|sharp|dull|open|closed|fast|slow|rapid|brief|short|long|tall|thick|thin|wide|narrow|heavy|light|dark|bright|red|orange|yellow|green|blue|purple|violet|pink|brown|black|white|gr[ae]y|tan|clear|cloudy|bloody|watery|spongy|itchy|scaly|patchy|greasy|hairy|spicy|fatty|oily|sticky|dirty|clean|healthy|unhealthy|weak|strong|simple|complex|postpartum|antepartum|prepartum|preterm|inpatient|outpatient|northern|southern|eastern|western|central|modern|adult|pediatric|elderly|solid|liquid|fluid-filled|active|passive|total|direct|indirect|free|bound|sterile|obese|overweight|severe|stable|unstable|rigid|humid|acid|rancid|opaque|diffuse|obscure|mature|immature|unsure|primary|secondary|tertiary)$/;
  const slashes = (() => {
    const PER =
        /^(?:day|week|month|year|hour|minute|second|night|session|visit|dose|person|capita|cell|beat|cycle|serving|meal|liter|litre|milliliter|deciliter|microliter|milliliters|nanoliter|hpf|lpf|yr|wk|hr|mo)$/i;
    const TIME =
        /^(?:day|night|week|month|year|hour|minute|second|morning|evening|afternoon|noon|dawn|dusk|summer|winter|spring|fall)$/i;
    const MANY_ =
        /(?:[^sui]s|^(?:million|billion|thousand|units?|doses?|m?rem|[munpfkµμ]?(?:g|mol|Eq|L|IU|U)|mcg|kcal|gm|min|hr))$/i;
    // drugs are known by the endings their names have to have (the stems of the World Health Organization)
    // and by a few old names
    const DRUG =
        /^(?:[a-z]+-)*(?:(?!(?:somato|cysta|endo|angio)statin|cholesterol)[a-z]*(?:cillin|bactam|clavulan(?:ate|ic)|oprim|oxazole|conazole|nidazole|bendazole|dopa|gest(?:in|erone|rel|imate|odene|one)|estrogens?|estradiol|spirenone|formin|gliptin|gliflozin|glitazone|glutide|sartan|pril|dipine|thiazide|olol|alol|statin|fibrate|vir|vudine|(?:cit|ar|rib)abine|terol|sone|solone|sonide|tropium|codone|orph(?:one|ine)|minophen|profen|fenac|coxib|oxicam|caine|cycline|floxacin|m[yi]cin|penem|methamine|doxine|guanil|lumefantrine|qu(?:one|ine)|taxel|platin|tecan|rubicin|racil|folin|vorin|poside|sulfan|mustine|phosphamide|trexate|trexed|mab|nib|ciclib|parib|zomib|limus|setron|triptyline|ipramine|oxetine|traline|faxine|citalopram|semide|actone|lamide|azine|apine|azepine|peridol|idone|piprazole|azepam|zolam|barbital|parin|farin|xaban|gatran|grel(?:or)?|prazole|tidine|lukast|triptan|stigmine|cur(?:on)?ium|flurane|dronate|steride|(?:azo|ulo)sin|toclax|degib|amphetamine|pentin|racetam)|ezetimibe|naloxone|naltrexone|entacapone|isosorbide|dinitrate|aspirin|digoxin|phenytoin|valproate|methadone|hydroxyurea|leucovorin)s?$/;
    const LITTLE =
        /^(?:is|are|was|were|has|have|had|do|does|did|can|could|may|might|will|would|should|must|in|on|at|by|to|of|for|from|with|without|within|into|onto|over|under|before|after|during|upon|through|via|near|above|below|between|this|that|these|those|it|they|we|you|i|me|us|them|my|your|our|their|its|who|which|when|where|if|as|not|no|all|any|some|each|every|both|or|a|an|the|more|less|up|down|off|out)$/i;
    const HE = /^(?:s?he|his|hers?|him|himself|herself)$/;
    // short forms and codes; NEAR: what counts as one beside a real one (Akt, Cr, 5-FU)
    const CODE =
        /^(?:[A-ZΑ-Ω][A-ZΑ-Ω0-9⁰-₉²³¹α-ω]*[+−-]?|[A-Za-zΑ-Ωα-ω]{0,4}(?:[A-ZΑ-Ω][a-zα-ω]?){2,}[0-9⁰-₉²³¹]*[+−-]?|[A-Za-zΑ-Ωα-ω]{1,4}[-–]?[0-9⁰-₉²³¹]+[A-Za-zΑ-Ωα-ω]{0,2}[+−-]?|anti-[A-ZΑ-Ω][A-Za-zΑ-Ωα-ω0-9⁰-₉²³¹]*|I{1,3}[ab]|IV|VI?|p\d+|\d{1,2}-[A-ZΑ-Ω]{1,4}(?:[0-9⁰-₉²³¹][A-ZΑ-Ω]?)?)(?:-[a-zα-ω]+)?$/;
    const NEAR = /^(?:[A-ZΑ-Ω][a-zα-ω]{1,2}|[a-zα-ω]{1,3}|[α-ω]-[a-zα-ω]+)$/;
    const ROMAN = /^(?:I{1,3}|IV|VI{0,3}|IX|X)[abc]?$/;
    const TEST =
        /^(?:cta?|mri?|mra|mrcp|us|usg|cxr|kub|egd|ercp|eus|tte|tee|e[ck]g|eeg|emg|pet|spect|x-?rays?|echo|scans?|imaging|ultrasound|radiographs?|[a-z]{3,}(?:graphy|grams?|scopy|metry|centesis)|biops(?:y|ies)|cultures?|smears?|tests?|magnetic|computed)$/;
    const WAY = /^(?:IV|PO|IM|SC|SQ|SL|PR|IO)$/;
    const KIN = /^(?:SSRI|SNRI|TCA|MAOI|ACE[Ii]?|ARB|ARNI|UFH|LMWH|[DN]OAC)s?$/;
    // substances of the laboratory: two of them with a bare number behind are a ratio (BUN/creatinine > 20)
    const LAB =
        /^(?:BUN|Cr|(?:micro)?albumin|creatinine|protein|urea|nitrogen|lecithin|sphingomyelin|sodium|potassium|calcium|phosphat[ea]\w*|glucose|lactate|pyruvate|cortisol|cortisone|aldosterone|renin|insulin|glucagon|testosterone|estradiol|cholesterol|triglycerides?|amylase|serum|plasma|urine|fluid|blood|kappa|lambda|myeloid|erythroid)$/i;
    const BODY =
        /^(?:abdom|pelvi|chest|thora|head|brain|neck|spin|orbit|sinus|liver|hepat|biliar|kidney|renal|bladder|ureter|urin|aort|lung|pulmon|heart|cardiac|skull|fac(?:e|ial)|hand|finger|wrist|elbow|shoulder|hip|knee|ankle|foot|feet|toe|arm|forearm|leg|thigh|calf|uter|ovar|vagin|rect|anal|scrot|testic|breast|axill|thyroid|parathyroid|pancrea|spleen|bowel|cervic|lumb|sacr|lumbosacr|eye|ocular|retina|temporal|carotid|vertebr|ventilation|perfusion|flexion|extension|upper|lower|anterior|posterior|soft)/i;
    const CHAIN =
        /(?<![\p{L}\p{N}/.:@_~#&=?-])[\p{L}\p{N}](?:[\p{L}\p{N}'’+.–-]*[\p{L}\p{N}+])?(?:(?:\s\/\s|\/\s?)[\p{L}\p{N}](?:[\p{L}\p{N}'’+–-]*[\p{L}\p{N}+])?(?:(?<=\d)\.\d+)?)+(?![\p{L}\p{N}/@_=]|\.\p{L})/gu;
    const per = x => PER.test(x) && x !== 'MO' && x !== 'WK';
    const unit = x =>
        /^(?:[munpfkcdµμ]?(?:g|L|l|m|mol|osm|Osm|osmol|Osmol|Eq|eq|U|IU|s|cal|W|Hz|Pa|Gy|Sv|V|A)|m?IU|mc[gULl]|mcIU|kat|µkat|gm|cc|[dcmµμun][lL]\d?|[lL]|min|sec|s[2²]|hr?|hrs|mm\p{N}?|m[²2³3]|cm[²2³3]|km|kph|mph|mm³|µm3|lb|oz|ft)$/u
            .test(x);
    return t => {
      if (!t.includes('/')) return t;
      // between two brackets of a formula it is a division: FENa = (UNa × PCr)/(PNa × UCr)
      return t
          .replace(
              /\)\s?\/\s?(?=[(\p{L}\d])/gu,
              (m, at, s) => {
                const a = s.slice(Math.max(0, at - 90), at);
                const b = s.slice(at + m.length, at + m.length + 60);
                return /[=≈]/.test(a) && /[×*+]|\sx\s/.test(a + b) ? ') over ' : m;
              })
          .replace(/&\s?\/\s?or\b/g, 'and or')
          .replace(/(\d)[\s-]?y\/o(?=\s\p{L})/gu, '$1-year-old')
          .replace(/(\d)\s?y\/o\b/g, '$1 years old')
          .replace(CHAIN, (c, at) => {
            const p = c.split(/\s?\/\s?/);
            const n = p.length;
            const two = n === 2;
            const first = p[0];
            const last = p.at(-1);
            const before = t.slice(Math.max(0, at - 130), at);
            const after = t.slice(at + c.length, at + c.length + 90);
            const B = before.toLowerCase();
            const A = after.toLowerCase();
            const one = c.replace(/\s?\/\s?/g, '/').toLowerCase();
            const spaced = / \/ /.test(c);
            const all = r => p.every(x => r.test(x));
            const or = () => two ? p.join(' or ') : p.slice(0, -1).join('\uE000 ') + '\uE000 or ' + last;
            const pause = () => p.join('\uE000 ');
            const bare = p.map(x => x.replace(/s$/i, ''));
            const traits = p.every(x => TRAIT.test(x.toLowerCase()));
            const number =
                /(?:\d|\b(?:one|two|three|four|five|six|seven|eight|nine|ten|once|twice))\s?$/i.test(before);
            // what is written in one way only
            if (one === 'n/a') return (c);
            if (one === 's/he') return ('he or she');
            if (one === 'mm/hg') return (p.join(' '));
            if (all(/^(?:d{1,2}|m{1,3}|y{2,4})$/i)) return (p.join(' '));
            if (/^\p{L}$/u.test(first) && /^\p{L}['’]/u.test(last)) return (c);
            if (two && !/\s/.test(c) &&
                (/^e?s$/.test(last) && first.length > 3 ||
                 /^(?:re|dis|un|mis)$/i.test(first) && /^\p{Ll}{4,}/u.test(last)))
              return (p.join(''));
            if (/^(?:and|either)\/or$/.test(one)) return (p.join(' '));
            if (new Set(p.map(x => x.toLowerCase())).size === 1 && !/\d/.test(c) && first.length > 2)
              return (pause());
            if (one === 'yes/no' || all(LITTLE) || all(HE)) return (or());
            // times: 2 days/week, 1 day/week are "per"; weeks/months, evening/night are "or"
            if (bare.every(x => TIME.test(x)) && !/^days?\/nights?$/.test(one) &&
                !/s\/\p{L}+[^s]$/u.test(one) &&
                !(two && /(?:\d|\bone)\s?$/i.test(before) && bare[0] !== bare[1] && !/s$/.test(last)))
              return (or());
            // strength 5/5, a grade 2/6 murmur: out of. Grade 3/4 toxicity, stage III/IV: or. Codes that go
            // on with a number: CD80/86. A formula: glucose/18. Other numbers, dates and units stay as they
            // are
            const near =
                /\b(?:strength|power|murmur|pain|scores?|scored|scale|motor|muscles?|pulses|reflexes|criteria)\b/i;
            const step = /\b(?:grades?|stages?|class|types?|levels?|categor(?:y|ies)|NYHA)\s$/i.test(before);
            if (two && /^\d+$|^[IV]+$/.test(first) && /^(?:4|5|6|10|30|VI)$/.test(last) &&
                (near.test(before.match(/[^.;:]{0,60}$/)[0]) || near.test(after.match(/^[^.;:]{0,40}/)[0]) ||
                 /\bgraded?\s$/i.test(before) && /^(?:6|VI)$/.test(last)) &&
                !/\/|\bstage\b[^,]*$/i.test(before.slice(-12)))
              return (p.join(' out of '));
            if (two && step && (/^\d$/.test(first) && +last === +first + 1 || all(ROMAN))) return (or());
            const digit = x => /^\d/.test(x) && !/^\d{1,2}-\p{L}/u.test(x) && !/^\d+(?:st|nd|rd|th)$/.test(x);
            if (two && /^\d+$/.test(first) &&
                before.match(/(\p{L}{4,})\s$/u)?.[1].toLowerCase() === last.toLowerCase())
              return (or());
            if (p.some(digit)) {
              if (two && /^[\d,.]+[x×]?$/i.test(first) && per(last) && last.length > 3)
                return (p.join(' per '));
              if (two && /(?:≥|\bat least|\bequal to)\s?$/i.test(before) && /^\d+$/.test(first) &&
                  /^\d+$/.test(last) && /^\s(?:days|weeks|months|years|hours)\b/.test(after))
                return (p.join(' per '));
              if (two && /^\p{Lu}[\p{L}-]*\d+$/u.test(first) && /^\d+$/.test(last)) return (p.join(' '));
              if (two && /^\p{L}{2,}$/u.test(first) && !unit(first) && /^\d+(?:\.\d+)?$/.test(last) &&
                  /[=+×÷(]\s?[\p{L}\d.\s]{0,16}$/u.test(before) && /^\s?\)?\s?(?:[=+×÷)]|$)/.test(after))
                return (p.join(' over '));
              return (c);
            }
            // a dose of two drugs in one tablet: 250 mg / proguanil 100 mg
            if (two && unit(first) && /\d\s?$/.test(before) && /^\p{L}{4,}/u.test(last) &&
                /^[\p{L}\s-]{0,30}\s\d[\d.,]*\s?(?:mg|mcg|[µμ]g|g|mL|IU|units?)\b/u.test(after))
              return (p.join(' and '));
            if (n > 2 && p.every(x => unit(x) || PER.test(x)) ||
                p.slice(0, -1).every(x => unit(x)) &&
                    /^(?:[kK][gG]|[dD]|lit(?:re|er)?s?|cu\.?mm|[µμu]l|[dcm]?l)$/i.test(last) ||
                /^cu\.?mm$|^cmm$/i.test(last))
              return (c);
            // letters: n/v/d, and genes: Aa/aa, αα/α-; with "=" before them a division: x = m/n
            if (p.every(x => /^(\p{L})\1?[0⁰°+⁺]?$/u.test(x.toLowerCase())) &&
                !(p.every(unit) && (/\d\s?$/.test(before) || /^(?:m\/s|[glu]\/h|l\/s)$/.test(one))))
              return two && (spaced || /=\s?$/.test(before)) && /^\p{L}$/u.test(first) &&
                      /^\p{Ll}$/u.test(last) ?
                  (p.join(' over ')) :
                  (p.join(' '));
            if (unit(last) && last !== 'A' && last !== 'V' &&
                (last.length > 1 || /\d[\p{L}\d\s]{0,10}$/u.test(before) || unit(first) || /s$/.test(first)))
              return (c);
            // a rate: cigarettes/day, 5 cells/high-power field; but "chills/night sweats": what follows must
            // not make the last word a part of another name
            const field = /^high$/i.test(last) && /^[\s-]power(?:ed)?[\s-]field/i.test(after) ||
                /^(?:high|low)-power(?:ed)?$/i.test(last);
            const goes =
                /^\s?\d|^[\s-](?!(?:of|for|in|with|and|or|to|on|at|by|from|is|are|was|were|as|if|but|than|then|when|while|until|after|before|over|during|without|who|which|that|he|she|it|they)\b)\p{Ll}{3,}/u
                    .test(after);
            if (two && (field || per(last)) &&
                !/^(?:first|second|third)$|^\d+(?:st|nd|rd|th)$/i.test(first) &&
                (TIME.test(first) ? number :
                                    number || field || unit(first) ||
                         !goes &&
                             (MANY_.test(first) || /\d\s?%\s?$/.test(before) ||
                              /(?:\d|\b(?:one|two|three|four|five|six|seven|eight|nine|ten))[\p{L}\s–-]{0,28}$/u
                                  .test(B) ||
                              TIME.test(last) && /\b(?:a|an)\s[\p{L}\d\s–-]{0,28}$/u.test(B))))
              return (
                  first + ' per ' +
                  last.replace(/^hpf$/i, 'high-power field').replace(/^lpf$/i, 'low-power field'));
            if (unit(first) && /\d\s?$/.test(before)) return (c);
            // a ratio: the word says so, or two substances have a number behind them that has no unit
            if (two &&
                !/^(?:odds|hazards?|risk|rate|likelihood|prevalence|incidence|mortality)$/i.test(last) &&
                (/^(?:\s[\p{L}-]+){0,2}\s(?:ratios?|quotients?|partition coefficients?)\b/u.test(A) ||
                 /\bratios? (?:of|between) (?:[\p{L}-]+ ){0,2}$/i.test(before) ||
                 /\bratio:? ?\($/.test(before)))
              return (p.join(' to '));
            if (two && all(LAB) &&
                (/^\s*(?:\([\p{L}\p{N}/:]{1,12}\)\s*)?(?::|=|≈|[<>≤≥]=?|of\b|is\b|was\b|(?:greater|less) than(?: or equal to)?)?\s*\d+(?:\.\d+)?(?::1)?(?![\d.:]|\s?(?:%|°|\/|[×x]|[–-]\s?\d|\p{Ll}|m[LEUo]|I?U\b))/u
                     .test(after) ||
                 /^(?:(?:micro)?albumin|protein)\/cr(?:eatinine)?$|^lecithin\//.test(one)))
              return (p.join(' to '));
            if (/^(?:bun|urea|nitrogen)\/cr(?:eatinine)?$/.test(one)) return (p.join(' '));
            // two short forms or codes: nothing (V/Q, HER2/neu, PI3K/Akt); two tests, ways to give a drug or
            // kinds of drugs are a choice (CT/MRI, IV/PO). In a line of capitals they are words
            const loud = all(/^\p{Lu}{4,}$/u) &&
                (/\p{Lu}{4,}\s$/u.test(before) || /^\s\p{Lu}{4,}/u.test(after) || c.length > 12);
            if (!loud &&
                (all(CODE) ||
                 p.some(x => CODE.test(x)) && !p.some(x => DRUG.test(x.toLowerCase())) &&
                     p.every(x => CODE.test(x) || NEAR.test(x) && !LITTLE.test(x)) ||
                 two && all(/^\p{Lu}\p{Ll}$/u)))
              return all(WAY) || all(KIN) ||
                      p.every(x => TEST.test(x.toLowerCase())) && !/\b(?:pet|spect)\b/.test(one) ?
                  (or()) :
                  (p.join(' '));
            // drugs: two of them are one preparation or given together (amoxicillin/clavulanate); of one
            // kind, more than two, or beside a short form: a pause, because the page does not say whether
            // both are meant
            if (p.some(x => DRUG.test(x.toLowerCase())) &&
                p.every(x => DRUG.test(x.toLowerCase()) || CODE.test(x) || /^acid$/.test(x))) {
              const end = x => x.toLowerCase().replace(/s$/, '').slice(-3);
              return two && p.every(x => DRUG.test(x.toLowerCase())) &&
                      (end(first) !== end(last) || /(?:dopa|vir|vudine|bine)$/i.test(first) ||
                       /^\s(?:group|arm|regimen|combination|therapy|treatment|chemotherapy|inhaler|tablet|pill|capsule|cream|ointment)/i
                           .test(after)) ?
                  (p.join(' ')) :
                  (pause());
            }
            if (/\bsupplement(?:al|s|ary|ation|ing)?\s(?:with\s)?$/i.test(before) ||
                /^\s(?:[\p{L}-]+\s)?supplement(?:s|ation)?\b/u.test(A))
              return (pause());
            // both at once: a scan of two parts of the body, what is mixed or stands between two
            if (!spaced && !p.some(x => TEST.test(x.toLowerCase())) &&
                (all(BODY) &&
                     (/\b(?:CT|MRI|MR|ultrasound|scans?|imaging|x-rays?) (?:of the |of )?$/i.test(before) ||
                      /^\s(?:CT|MRI|MR|ultrasound|scans?|exam|examination|imaging|x-rays?|radiographs?)\b/i
                          .test(after)) ||
                 /\b(?:mixed|both|combined|between)\s+(?:[\p{L}-]+\s+)?$/u.test(B) &&
                     !/^[^.;,]{0,40}\b(?:and|or|versus|vs)\b/i.test(after)))
              return (two ? p.join(' and ') : p.slice(0, -1).join(', ') + ', and ' + last);
            // a pair that names one thing (ventilation/perfusion mismatch, key/value pairs)
            if (!traits && !(TRAIT.test(last.toLowerCase()) && !TRAIT.test(first.toLowerCase())) &&
                    (/^\s(?:mismatch|(?:im)?balance|status|kinase|ATPase|interactions?|interface|junctions?|relationship|cycle|rhythm|gradient|exchange[rs]?|(?:co|sym|anti)?(?:trans)?porters?|pump|curve|loop|model|axis|pairs?|pathways?|signall?ing|cascade|complex(?:es)?)\b/i
                         .test(after) ||
                     /^[\s-](?:pre)?dominant/i.test(after) && CODE.test(first) ||
                     /^\sdisorder/i.test(after) &&
                         /^(?:attention-deficit|depersonalization)$/i.test(first)) ||
                /chromatography\/mass$|^protein\/(?:calorie|energy)$|^\d+(?:st|nd|rd|th)\/ed?n?$/.test(one))
              return (p.join(' '));
            // a division, only where a formula stands around it: SMR = observed deaths/expected deaths x 100
            if (two && /[=≈][^;=]{0,90}$/.test(before) && !/[=≈]\s?\d+\s\p{L}{2,}[^;=]*$/u.test(before) &&
                (/^[^.;,=]{0,40}(?:[×*x]\s?10+\b)/i.test(after) ||
                 /[=≈][^=;]{0,60}\s?[×*x]\s[^=;,]{0,40}$/.test(before) ||
                 /\b(?:ratio|rate|index|fraction|clearance|quotient|Vd|SMR|IQ|BMI|volume of distribution|coefficient of variation)\s?(?:\([^()]{1,30}\)\s?)?[=≈][^=]*$/i
                         .test(before) &&
                     !/^[^.;]{0,25}=/.test(after)))
              return (p.join(' over '));
            if (/^(?:increased|decreased|elevated|reduced|raised|lowered|high|low|no|without|with|absent|impaired)$/i
                    .test(last) &&
                !traits)
              return (pause());
            // between two titles, languages or names with room on both sides the slash is only a line
            if (spaced &&
                p.slice(1).some(
                    x => /^\P{Ll}/u.test(x) ||
                        /\p{Script=Latin}/u.test(x) !== /\p{Script=Latin}/u.test(first)))
              return (pause());
            if (two &&
                (/^\p{Lu}$/u.test(first) && /(?:^|[,;:(–—])\s*$/.test(before) ||
                 /^\p{Lu}$/u.test(last) && /^\p{Lu}\p{Ll}{3,}$/u.test(first)))
              return (p.join(' '));
            return (or());
          });
    };
  })();
  const say = (t, point) =>
      tidy(level(slashes([...SAY, ...SPOKEN, ...FULL].reduce((s, [a, b]) => s.replace(a, b), t)), point)
               .replace(/\uE000/g, ','));
  const inFull = t => UNITS.reduce((s, [a, b]) => s.replace(a, b), t);
  const unmark = t => t.replace(/([\p{L}\p{N})\]”"’'.,;:!?%])[*†‡§¶]+(?![\p{L}\p{N}])/gu, '$1')
                          .replace(/^\s*[*†‡§¶]+\s*(?=\S)/, '');
  // which word of the page belongs to each spoken word: equal words meet; what lies between two meeting
  // points shares the page's words there; -1: only in the spoken text
  const key = t => t.normalize('NFKD').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
  const SIGNED = [
    [/^[“"'‘(\[]*(?:[≥⩾≧]|>=)/, 'greater than or equal to'],
    [/^[“"'‘(\[]*(?:[≤⩽≦]|<=)/, 'less than or equal to'], [/^[“"'‘(\[]*>/, 'greater than'],
    [/^[“"'‘(\[]*</, 'less than'], [/^[“"'‘(\[]*±/, 'plus or minus'],
    [/^[“"'‘(\[]*[~≈∼]/, 'about'], [/^[“"'‘(\[]*[↑⬆⇑]/, 'increased'],
    [/^[“"'‘(\[]*[↓⬇⇓]/, 'decreased']
  ].map(([r, t]) => [r, t.split(' ')]);  // a sign that stands right before its number on the page: the words
                                         // said for it belong to that number
  function pair(page, spoken) {
    // "numbness/tingling" is one piece on the page and two words in the ear: such a piece is looked at part
    // by part (at: the place of each part on the page)
    const b = spoken.map(key);
    const heard = new Set(b);
    const at = [];
    const split = page.flatMap((w, k) => {
      const p = w.includes('/') && key(w) && !heard.has(key(w)) ? w.split('/').filter(key) : [w];
      for (const _ of p) at.push(k);
      return p;
    });
    const a = split.map(key).map(w => {
      const bare = w.match(/^(\p{L}{2,})\d{1,2}$/u)?.[1];
      return bare && !heard.has(w) && heard.has(bare) ? bare : w;
    });
    const n = a.length;
    const m = b.length;
    const D = Array.from({length: n + 1}, () => new Uint16Array(m + 1));
    const out = Array(m).fill(-1);
    for (let i = n - 1; i >= 0; i--)
      for (let j = m - 1; j >= 0; j--)
        D[i][j] = a[i] && a[i] === b[j] ? D[i + 1][j + 1] + 1 : Math.max(D[i + 1][j], D[i][j + 1]);
    let i = 0, j = 0, pi = 0, pj = 0;
    const gap = (i1, j1) => {
      for (let x = pj; x < j1 && i1 > pi; x++)
        out[x] = pi + Math.min(i1 - pi - 1, Math.floor((x - pj) * (i1 - pi) / (j1 - pj)));
    };
    while (i < n && j < m)
      if (a[i] && a[i] === b[j] && D[i][j] === D[i + 1][j + 1] + 1) {
        gap(i, j);
        out[j] = i++;
        pi = i;
        pj = ++j;
      } else if (D[i + 1][j] >= D[i][j + 1])
        i++;
      else
        j++;
    gap(n, m);
    for (let j = 0; j < m; j++)
      if (out[j] >= 0) out[j] = at[out[j]];
    for (let j = 1; j < m; j++)
      if (out[j] < 0 && page[out[j - 1]]?.includes('/'))
        out[j] = out[j - 1];  // "or" between two parts of one piece belongs to that piece
    for (let j = 0; j < m; j++)
      for (const [sign, said] of SIGNED)
        if (said.every((w, x) => b[j + x] === w && out[j + x] < 0)) {
          const k = out[j + said.length];
          if (k >= 0 && sign.test(page[k])) out.fill(k, j, j + said.length);
          break;
        }
    return out;
  }
  // for each spoken word its place on the page: [node, from, node, to, the word there] or null
  // which of the spoken words stand in parentheses on the page: [[first, last], ...]. The voice gets commas
  // there and hurries all the same: the player slows it down (pace.js). f(x) and Ca(OH)2 are none
  function bracketed(text, raw) {
    if (!/(^|\s)[“"'‘]*[(\[]/.test(raw)) return [];
    const page = raw.match(/\S+/g), out = [];
    let deep = 0, on = false;
    const inside = page.map(w => {
      const more = (w.match(/[(\[]/g) || []).length - (w.match(/[)\]]/g) || []).length;
      if (!deep && !/^[“"'‘]*[(\[]/.test(w)) return false;
      deep = Math.max(0, deep + more);
      return true;
    });
    pair(page, text.split(' ')).forEach((k, j, all) => {
      const now = k < 0 ? on && inside[all.slice(j).find(x => x >= 0)] : inside[k];
      if (now && on)
        out.at(-1)[1] = j;
      else if (now)
        out.push([j, j]);
      on = now;
    });
    return out;
  }
  function spots(text, raw, map) {
    const t = [...raw.matchAll(/\S+/g)];
    return pair(t.map(m => m[0]), text.split(' ')).map(k => {
      if (k < 0) return null;
      const a = map[t[k].index], z = map[t[k].index + t[k][0].length - 1];
      if (!a || !z) return null;
      let w = t[k][0];
      if (a[0] !== z[0] || z[1] - a[1] !== w.length - 1) {
        const r = new Range();
        r.setStart(a[0], a[1]);
        r.setEnd(z[0], z[1] + 1);
        w = r.toString();
      }
      return [a[0], a[1], z[0], z[1] + 1, w];
    });
  }
  const sayPoint = t => sayCell(t, true);
  const sayCell = (t, point) =>
      inFull(
          say(t.replace(/\(\s+/g, ' (')
                  .replace(/([\p{L}\d)-]+)\s*\/\s*([\p{L}\d-]+)(?= ratios?\b)/gu, '$1 to $2')
                  .replace(/(?<!\p{L})([ACGTU])\s*>\s*([ACGTU])(?!\p{L})/gu, '$1 to $2')
                  .replace(/(\d)\((?=\.?\d[\d.,]*\s?%?\))/g, '$1 (')
                  .replace(
                      /(\bet al\.?,?|\b(?:19|20)\d\d\)?|(?<!\b(?:range|iqr|ci|interval|median|mean|sd|scale|score|from|between|years?|ages?|aged))[\p{L})])((?:[*†‡§¶]|‹\w{1,2}›)*)\s*\[(\d{1,3}(?:\s*[,–-]\s*\d{1,3})*)\](?=$|[\s.,;:)])/giu,
                      '$1$2, reference $3')
                  .replace(
                      /\b(N)o\.(?=\s*(?:of\b|\(|,|$))|\b(n)o\.(?=\s*of\b)/g,
                      (_, a) => a ? 'Number' : 'number')
                  .replace(/^No\.\s+(?=\p{Ll}{3})/u, 'Number of ')
                  .replace(/(\bet al\.?,?)\s*\((\d{1,3}(?:\s*[,–-]\s*\d{1,3})*)\)/g, '$1, reference $2'),
              point))
          .replace(/\s*&\s*/g, ' and ')
          .replace(/\band\s*\/\s*or\b/gi, 'and or')
          .replace(
              /(\d\s?(?:mg|mcg|[µμ]g|g|mL|IU|units?))\s*\/\s*(?=\p{L}[\p{L} -]*\s\d[\d.,]*\s?(?:mg|mcg|[µμ]g|g|mL|IU|units?)(?!\p{L}))/gu,
              '$1 and ')
          .replace(
              /(\p{L}[\p{L})]|\))(?<!(?<!\p{L})\p{Lu}+(?=\s*\/\s*\p{Lu}+(?!\p{L})))\s*\/\s*(?=\p{L}\p{L}|\()(?!(?:[dmµμu]?[Ll]|k?g|min|hrs?|hours?|days?|wks?|weeks?|months?|yrs?|years?|m[23²³]|mm[23²³]?|cm|hpf|sec|[mµμn]?mol|kcal|second|minute|person|capita)(?![\p{L}]))/gu,
              '$1 or ')
          .replace(/\s*<\s*/g, ' less than ')
          .replace(/\s*>\s*/g, ' greater than ')
          .replace(/[✓✔]/g, 'yes')
          .replace(/[✗✘]/g, 'no')
          .replace(/[.;,:]$/, '')
          .replace(
              /(increased|decreased) (\p{Lu}[\p{L}\p{N}]*)(?![\p{L}\p{N}+⁺])/gu,
              (_, a, w) => a + ' ' + (wordy(w) ? w[0].toLowerCase() + w.slice(1) : w))
          .trim();
  const wordy = w => /^\p{Lu}\p{Ll}+$/u.test(w) && !/^[B-DF-HJ-NP-TV-XZ][b-df-hj-np-tv-xz]{2,}$/.test(w) &&
      (w.length > 2 ||
       /^(?:A[mnst]|B[ey]|D[eo]|E[tx]|Go|He|I[fnst]|M[ey]|No|O[fhknr]|So|To|U[ps]|We)$/.test(
           w));  // a word, no short form: "Ig", "Hb", "Hct" and "GnRH" keep their capital, or they are not
                 // known any more and are said as "ig"
  const low = t => {
    const w = t.match(/^[\p{L}\p{N}]+/u)?.[0] || '';
    return wordy(w) && !/^(?:[-–]\p{Lu}|[+⁺])/u.test(t.slice(w.length)) || /^A (?=\p{Ll})/u.test(t) ?
        t[0].toLowerCase() + t.slice(1) :
        t;
  };
  const cap = t => /^[a-zà-ÿ](?!\p{Ll}*\p{Lu})/u.test(t) ? t[0].toUpperCase() + t.slice(1) : t;
  const and = (a, long) => {
    const c = long || a.some(x => /[,:]/.test(x)) ||
            a.length === 2 && (a.some(x => words(x) > 9) || words(a[0]) + words(a[1]) > 13) ?
        ';' :
        ',';
    return a.length < 2 ?
        a.join('') :
        a.length < 3 && c === ',' ?
        a.join(
            a.some(x => /\b(?:and|or)\b/.test(x.replace(/ than or equal to /g, ' '))) ? ', and ' : ' and ') :
        a.slice(0, -1).join(c + ' ') + c + ' and ' + a.at(-1);
  };

  // ---- tables: told in sentences. Every word of the table is said; what is added only joins them. Nothing
  // here knows any one page
  function grid(table) {
    const rows = [...table.rows].filter(seen), out = rows.map(() => []);
    rows.forEach((tr, r) => {
      let c = 0;
      for (const cell of tr.cells) {
        while (out[r][c]) c++;
        let n = 1;
        while (n < (cell.rowSpan || rows.length) && rows[r + n]?.parentElement === tr.parentElement)
          n++;  // over how many rows it stands: never beyond its own part of the table
        for (let y = 0; y < n; y++)
          for (let x = 0; x < Math.max(1, cell.colSpan); x++)
            out[r + y][c + x] = {cell, again: y > 0 || x > 0, above: y > 0, from: r, over: n};
        c += Math.max(1, cell.colSpan);
      }
    });
    return {
      rows,
      out: out.map(r => Array.from(r, c => c || {cell: null, again: true})),
      cols: Math.max(0, ...out.map(r => r.length))
    };
  }
  // a small raised sign is a power (10⁹), the mark of a footnote (‹a›), or part of the word (Ca2+, mm3)
  const high = el => {
    if (el.closest('sup')) return true;
    const y = getComputedStyle(el);
    const up = el.parentElement && getComputedStyle(el.parentElement);
    return !!up && parseFloat(y.fontSize) < parseFloat(up.fontSize) * .95 && inline(el) &&
        (/^(super|text-top|top)$|^[1-9]/.test(y.verticalAlign) ||
         y.position === 'relative' && (parseFloat(y.bottom) > 0 || parseFloat(y.top) < 0));
  };  // raised, by its tag or only by its style
  const torn = (t, br) => /[\p{Ll}\d]-\s*$/u.test(t) &&
      /^\s*\p{Ll}/u.test(br.nextSibling?.textContent || '');  // one word over two lines: 3-<br>chloropropane
  const BASE = /(?:^|[^\p{L}\d.,])(?:10|[2-9])$/u;
  const MARK = '(?:[*†‡§¶]+|‹\\w{1,2}›)';
  const raised = (n, before) => {
    const t = tidy(n.textContent), b = before.trimEnd();
    if (/^\w{1,2}$/.test(t) && (n.closest('a[href]') || n.querySelector('a[href]'))) return `‹${t}›`;
    if (t === '2' && /(^|[^\p{L}])([RrIχη]|eta|chi)$/iu.test(b)) return ' squared';
    if (/^[-−–]?\d+$/.test(t) && /\d$/.test(b))
      return /^\d{1,2}$/.test(t) && !BASE.test(b) ? `‹${t}›` : ` to the power of ${t}`;
    return /^([a-z]|\d{1,2})$/i.test(t) &&
            (!b || /^[a-z]$/.test(t) && /[\d%]$/.test(b) ||
             /[\p{L})\].,;:]$/u.test(b) && !/(^|[^\p{L}])[mckµμn]?m$/u.test(b)) ?
        `‹${t}›` :
        t;
  };
  // the points of a cell in their order: [{ text, sub }]. A point keeps the smaller points under it, and text
  // beside a list counts as well a triad is exactly three: they are no examples, and what follows them is
  // something else
  const sized = t =>
      ({triad: 3, tetrad: 4, pentad: 5})[t.match(/\b(triad|tetrad|pentad):?$/i)?.[1].toLowerCase()];
  // x, y: where it stands on the page; what stands side by side has no x. Many pages write a list in a list
  // as lists one after the other, or as points moved to the right: then only the place shows what belongs
  // under what
  function points(cell, inList) {
    const out = [];
    let line = '', over = null, from = cell;
    const LIST = /^(UL|OL)$/;
    const place = el => {
      while (el !== cell && inline(el)) el = el.parentElement;
      const r = el.getBoundingClientRect();
      const y = getComputedStyle(el);
      const p = getComputedStyle(el.parentElement);
      return {
        x: !/^T[DH]$/.test(el.tagName) &&
                (inline(el) || y.float !== 'none' || /absolute|fixed/.test(y.position) ||
                 /flex|grid/.test(p.display) || p.columnCount !== 'auto' || p.columnWidth !== 'auto') ?
            NaN :
            r.left + parseFloat(y.borderLeftWidth) + parseFloat(y.paddingLeft),
        y: r.top
      };
    };
    const deeper = (q, up) => q.x > up.x + 4 && q.y > up.y + 4;
    const colon = p => /:$/.test(p.text);
    const flush = () => {
      const t = tidy(line), up = out.at(-1);
      line = '';
      if (!t) return;
      const p = {text: t, sub: [], ...place(from)};
      if (!inList && up && colon(up) && deeper(p, up)) {
        up.sub.push(p);
        up.names = up.sub.length;
        over = null;
      } else
        out.push(over = p);
    };  // over: a line of its own right above a list
    const items = list => {
      const got = [];
      for (const n of list.children) {
        if (n.matches(SKIP) || !seen(n)) continue;
        const own = LIST.test(n.tagName);
        const p = own ? items(n) : points(n, true).map(q => Object.assign(q, {li: true}));
        const up = got.at(-1);
        up && p[0] && (own || deeper(p[0], up)) ? up.sub.push(...p) : got.push(...p);
      }
      return got;
    };
    const walk = el => {
      for (const n of el.childNodes) {
        if (n.nodeType === 3) {
          if (!/\S/.test(line)) from = el;
          line += n.data;
          continue;
        }
        if (n.nodeType !== 1 || n.matches(SKIP) || !seen(n)) continue;
        if (n.tagName === 'BR') {
          if (torn(line, n))
            line = line.trimEnd();
          else if (/\S/.test(line) && /^\s*\([^)]*\)/.test(n.nextSibling?.textContent || ''))
            line += ' ';
          else if (
              !inList && /^\s*\p{Lu}.*[^\s.;:,]\s*$/su.test(line) &&
              /^\s*\p{Ll}{2,}(?![\p{L}-])/u.test(n.nextSibling?.textContent || ''))
            line = line.trimEnd() +
                (/\b(?:and|or|of|the|an?|with|for|to|in|by|at|on|from)$/i.test(line.trimEnd()) ? ' ' : ', ');
          else
            inList ? line += ' ' : flush();
          continue;
        }
        if (high(n)) {
          if (!/\S/.test(line)) from = el;
          line += raised(n, line);
          continue;
        }
        if (LIST.test(n.tagName)) {
          flush();
          const p = items(n);
          if (over && !inList) over.names = p.length;
          over = null;
          const up = out.at(-1);
          const takes = up && p.length && (inList || colon(up) || up.li && deeper(p[0], up));
          const edge = inList ? -Infinity : (up?.sub[0] || p[0])?.x - 4;
          const k = takes ? p.findIndex(q => q.x < edge) : 0;
          const n1 = Math.min(
              k < 0 ? p.length : k,
              takes && !inList && sized(up.text) ? Math.max(0, sized(up.text) - up.sub.length) : Infinity);
          if (takes) up.sub.push(...p.slice(0, n1));
          out.push(...p.slice(n1));
        } else if (inline(n))
          walk(n);
        else {
          flush();
          walk(n);
          flush();
        }
      }
    };
    walk(cell);
    flush();
    if (!inList)
      for (const p of out.filter(
               p => p.names && !p.sub.length && !p.li && words(p.text) < 15 && !/[.!?]$/.test(p.text) &&
                   !number(p.text)))
        p.sub.push(...out.splice(
            out.indexOf(p) + 1, p.names));  // "Inadequate weight gain" over its points, "Excessive weight
                                            // gain" over others: each names what stands under it
    return out.length === 2 && !out.some(p => p.li) && !out[0].sub.length && !/\d|:$/.test(out[0].text) &&
            number(out[1].text) ?
        [{text: `${out[0].text} ${out[1].text}`, sub: out[1].sub}] :
        out;  // Male<br>31 is one point
  }
  // what stands in a cell, read off the page piece by piece and without the code above, so that a mistake
  // there is noticed; only footnote links and buttons are left out
  function plainly(cell) {
    let out = '', last = null;
    const w = document.createTreeWalker(cell, 5);
    for (let n; n = w.nextNode();) {
      if (n.nodeType === 1) {
        if (n.tagName === 'BR' && !torn(out, n)) out += '\n';
        continue;
      }
      const p = n.parentElement, s = p.closest(SKIP);
      if (s && s !== cell && cell.contains(s) || !seen(p)) continue;
      let b = p;
      while (b !== cell && inline(b) && b.tagName !== 'LI') b = b.parentElement;
      if (last && b !== last) out += '\n';
      last = b;
      out += high(p) ? raised(p, out) : n.data;
    }
    return out;
  }
  // a table of one column: a title (caption, th or a first row that looks unlike the rest) over points, in
  // one cell or in several; or several names, each over its points. { title, el, rows: [{ el, cell, name }]
  // }, or null: no title, a menu, a form, a page or a note in running sentences; those are read as they stand
  const RUNS = /[.!?]["”’)\]]*$/;
  const NOTE = new RegExp(`^(?:\\s*[*†‡§¶]+\\s*\\S|[^=]{1,20}\\s=\\s)`, 'u');
  // which lines are names of what follows: they end in a colon, or say the title's own word again
  // ("Contraindications to X": "Relative contraindications", ..., "Absolute contraindications", ...)
  function namesIn(ts, title) {
    const w = noun(title);
    const end = ts.map((t, i) => i < ts.length - 1 && words(t) < 9 && /:$/.test(t));
    const same = ts.map((t, i) => i < ts.length - 1 && words(t) < 5 && MANY.has(w) && noun(t) === w);
    const good = a => a.some(Boolean) && !a.some((x, i) => x && a[i + 1]);
    return good(end) ? end : same[0] && good(same) ? same : ts.map(() => false);
  }
  function column(t, g = grid(t)) {
    if (!g.rows.length || g.rows.length > 60 ||
        t.querySelector('form,input,select,textarea,pre,iframe,video'))
      return null;
    const rows = [];
    for (let i = 0; i < g.rows.length; i++) {
      const cs = [...new Set(g.out[i].filter(c => c.cell && !c.above).map(c => c.cell))].filter(
          c => tidy(c.textContent));
      if (cs.length > 1) return null;
      if (cs.length && tidy(plainly(cs[0])))
        rows.push({el: g.rows[i], cell: cs[0], at: g.out[i].findIndex(c => c.cell === cs[0])});
    }
    const cap = t.caption && seen(t.caption) && words(plainly(t.caption)) ? t.caption : null;
    if (rows.length < (cap ? 1 : 2) || rows.slice(1).some(r => r.at !== rows[1].at)) return null;
    if (t.matches('[role=presentation],[role=none]') &&
        !rows.every(r => parseFloat(getComputedStyle(r.cell).borderTopWidth) > 0))
      return null;
    // which rows are names: th over td, or a short line in heavier, larger or capital letters than the
    // longest plain cell; the first row also by a ground or a middle place that no other row has
    for (const r of rows) {
      const w = document.createTreeWalker(r.cell, 4), ns = [];
      for (let n; n = w.nextNode();)
        if (n.data.trim() && seen(n.parentElement)) ns.push(getComputedStyle(n.parentElement));
      const y = getComputedStyle(r.cell);
      r.n = words(plainly(r.cell));
      r.short = r.n < 26 && lines(r.cell).length < 3 && !r.cell.querySelector('li,img') &&
          !/[.;,]$/.test(tidy(r.cell.textContent));
      r.bold = ns.every(s => s.fontWeight >= 600);
      r.caps = ns.every(s => s.textTransform === 'uppercase');
      const sizes = ns.map(s => parseFloat(s.fontSize));
      r.size = Math.min(...sizes);
      r.big = Math.max(...sizes);
      r.ground = color(r.cell);
      r.mid = /center/.test(ns[0]?.textAlign || y.textAlign);
      r.th = r.cell.tagName === 'TH' || !!r.el.closest('thead');
    }
    const long = (rows.length > 1 ? rows.slice(1) : rows).reduce((a, r) => {
      const x = r.th || r.bold || r.caps, y = a.th || a.bold || a.caps;
      return x === y ? r.n > a.n ? r : a : x ? a : r;
    });
    const heavier = r =>
        r.th && !long.th || r.bold && !long.bold || r.caps && !long.caps || r.size > long.big * 1.1;
    const alone = f => rows.filter(r => f(r) === f(rows[0])).length === 1;
    rows.forEach(
        (r, i) => r.name = r !== long && r.short && i < rows.length - 1 &&
            (heavier(r) ||
             !i && (rows[0].ground && alone(r => r.ground) || rows[0].mid && alone(r => r.mid))));
    if (!cap && !rows[0].name) return null;
    const like = r => [r.th, r.bold, r.caps, r.size, r.ground, r.mid].join();
    const group = !cap && !rows[1].name && rows.some((r, i) => i && r.name && like(r) === like(rows[0]));
    const title = cap || !group && rows[0].cell || null;
    const body = title === rows[0].cell ? rows.slice(1) : rows;
    if (title && !body.some(r => r.name))
      namesIn(body.map(r => tidy(plainly(r.cell))), plainly(title)).forEach((x, i) => body[i].name = x);
    const told = body.filter(r => !r.name);
    if (!told.length || title && (words(plainly(title)) > 40 || !/\p{L}/u.test(title.textContent)))
      return null;
    if (told.some(
            r => r.cell.querySelector('h1,h2,h3,h4,h5,h6') || r.cell.querySelectorAll('img').length > 2))
      return null;
    const flat = ps => ps.flatMap(p => [p.text, ...flat(p.sub)]);
    const ps = told.flatMap(r => flat(points(r.cell))).filter(Boolean).filter(p => !NOTE.test(p));
    const sum = a => a.reduce((n, p) => n + words(p), 0);
    const all = sum(ps);
    const only =
        new Set(told.flatMap(r => [...r.cell.querySelectorAll('a[href]')].map(a => tidy(a.textContent))));
    const menu = ps.filter(p => only.has(p)).length > ps.length /
            2;  // a menu: most points are a link and nothing else. Terms linked inside the points are no menu
    if (ps.length < 2 || all > 400 || all / ps.length > 20 || menu ||
        sum(ps.filter(p => RUNS.test(p) && words(p) > 5 || words(p) > 30)) >= all / 2)
      return null;
    return {title, el: cap || title && rows[0].el, rows: body};
  }
  // "Drugs: quinolones, quinine" in a list: the kind keeps its members, "drugs, such as quinolones and
  // quinine". Only a name in the plural over names; anything else stays as it is written
  function tie(p) {
    const m = p.text.match(/^([^:,;.]{3,40}):\s+([^:;]+?)\.?$/);
    if (!m || p.sub.length || words(m[1]) > 4 || !open(m[1])) return p;
    const ms = m[2].split(/,\s+(?![^(]*\))/).map(tidy).filter(Boolean);
    const last = ms.at(-1).match(/^(?:and|or)\s/i);
    if (ms.length < 2 || ms.some(x => words(x) > 6 || number(x) || full({t: low(x)}) || LOOSE.test(x)))
      return p;
    return {
      ...p,
      text: `${m[1]}, such as ${last || / (?:and|or) /.test(ms.at(-1)) ? ms.join(', ') : and(ms)}`
    };
  }
  function isData(t) {
    if (t.querySelector('table')) return false;
    const g = grid(t);
    if (column(t, g)) return true;
    if (g.cols < 2 || g.rows.length < 2) return false;
    const own = g.out.flat().filter(c => c.cell && !c.again).map(c => c.cell);
    const n = own.map(c => words(c.textContent));
    if (t.matches('[role=presentation],[role=none]') &&
        !(g.cols > 2 && g.rows.length > 3 && n.reduce((a, b) => a + b, 0) / n.length <= 6 &&
          own.every(c => parseFloat(getComputedStyle(c).borderTopWidth) > 0)))
      return false;  // called layout by the page, yet drawn as a table: small cells, each with its border
    return n.reduce((a, b) => a + b, 0) / n.length <= 40 && n.filter(Boolean).length >= 3;
  }
  const lines = c =>
      plainly(c)
          .replace(/(?<=[\p{Ll}\d]-)[^\S\n]*\n\s*(?=(?!(?:and|or|to|versus|vs)(?!\p{L}))\p{Ll})/gu, '')
          .split(/\n+/)
          .map(tidy)
          .filter(Boolean);
  const bag = t => (sayCell(t.replace(/‹\w+›/g, '').replace(/[→⟶➔➜➞➡⇒⟹]/g, ' '))
                        .toLowerCase()
                        .match(/[\p{L}\p{N}][\p{L}\p{N}.%-]*/gu) ||
                    []).map(w => w.replace(/[.]+$/, ''));
  function lacking(cells, text) {
    const have = new Map();
    for (const w of bag(text)) have.set(w, (have.get(w) || 0) + 1);
    return [...cells].filter(Boolean).flatMap(c => lines(c).flatMap(bag)).filter(w => {
      const n = have.get(w) || 0;
      have.set(w, n - 1);
      return n < 1;
    });
  }
  const cellsOf = table => [...table.querySelectorAll('td,th,caption')].filter(seen).filter(
      c => !c.querySelector('td,th'));
  const missing = (table, said) => lacking(
      cellsOf(table),
      said.map(s => s.text).join(' ') + ' ' +
          (said.credit ||
           ''));  // credit: short forms explained inside a sentence, there the two places are one
  const several = t =>
      /[^sui]s$/i.test(t.replace(/\(.*?\)|[*†‡§¶]|‹\w+›/g, '').split(',')[0].trim());
  const bold = c => {
    const w = document.createTreeWalker(c, 4);
    let n;
    while ((n = w.nextNode()) && !n.data.trim());
    return n && getComputedStyle(n.parentElement).fontWeight >= 600;
  };
  const color = c => {
    for (let e = c; e && e.tagName !== 'TABLE'; e = e.parentElement) {
      const k = getComputedStyle(e).backgroundColor;
      if (!/^rgba\(.*, 0\)$|transparent/.test(k)) return k;
    }
    return '';
  };
  const inked = c => {
    const w = document.createTreeWalker(c, 4);
    let n;
    while ((n = w.nextNode()) && !n.data.trim());
    const y = n && getComputedStyle(n.parentElement);
    return y ? [y.color, y.fontWeight >= 600, y.textTransform, y.textAlign] : [];
  };
  const number = t => /^[^\p{L}\d]*\d/u.test(t) && !/^\d+-\p{L}/u.test(t);
  // is the first row the names of the columns though the page does not say so? Yes when it looks unlike every
  // row under it, when only its corner is empty, or when words stand over two columns of numbers; otherwise
  // there is no guess
  function names(out, i, head) {
    const T = c => c?.cell ? tidy(plainly(c.cell)) : '';
    const top = out[i].map((c, k) => T(c) || (k && head ? head[k] : ''));
    const data = top.slice(1);
    const below = out.slice(i + 1).filter(r => new Set(r.map(c => c.cell)).size > 1);
    if (top.length === 2 && !head && top.every(t => t && words(t) < 6 && !number(t))) {
      const b = below.map(r => T(r[1])).filter(Boolean), n = sayCell(top[1]);
      if (b.length > 2 && b.every(number) && (trait(n) || figure(n) || UNIT.test(n))) return true;
    }
    if (top.length < 3 || below.length < 2 || !data.every(Boolean) || new Set(data).size < data.length ||
        top.some(t => words(t) > 12))
      return false;
    const col = data.map((_, k) => below.map(r => T(r[k + 1])).filter(Boolean));
    if (data.some((t, k) => number(t) && !/^(19|20)\d\d$/.test(t) && col[k].some(number))) return false;
    const look = c => c.cell && T(c) ? [color(c.cell), ...inked(c.cell)] : null;
    const mine = out[i].map(look).filter(Boolean);
    const theirs = below.slice(0, 6).flat().map(look).filter(Boolean);
    return mine[0].some((v, k) => v !== '' && mine.every(m => m[k] === v) && !theirs.some(m => m[k] === v)) ||
        !top[0] && below.every(r => T(r[0])) ||
        col.filter((c, k) => c.length > 1 && c.every(number) && !number(data[k])).length > 1;
  }
  // the names in a cell, each whole. One name over two lines ("Maternal", "risk factors") is said in one go:
  // the second line begins small or with a parenthesis, the first ends in a word that wants more, or a
  // quality stands over the thing it belongs to ("Physical", "Examination"). Several names ("Nausea",
  // "vomiting", "diarrhea"), or a name and its unit or grade, stay apart
  const goesOn = (a, b, list, all = a) =>
      /[&/(]$|(?:^|\s)(?:and|or|of|the|an?|with|for|to|in|by|at|on|from|versus|vs\.?)$/i.test(a) ||
      /^[(&/]/.test(b) ||
      !/[.,;:!?]$/.test(a) &&
          (!list && /^(?:[↑↓]\s*)?[\p{Lu}\d]/u.test(all) &&
               /^(?:\p{Ll}{2,}|\p{Ll}(?=-))(?:-\p{Ll}+)*(?![\p{L}\d])/u.test(b) &&
               !UNIT.test(b.split(' ')[0]) &&
               !/^(?:mean|median|range|average|number|percent\w*|per)(?!\p{L})/u.test(b) &&
               !(words(b) < 2 && DESCRIBES.test(b)) ||
           words(a) < 3 && DESCRIBES.test(a.match(/\S+$/)[0]) && !DESCRIBES.test(b) && trait(b) ||
           words(b) < 2 &&
               /^(?:features|findings|factors|characteristics|manifestations|criteria)$/i.test(b));
  const whole = c => {
    const ls = lines(c).filter(l => !/^[-–—•]$/.test(l));
    const list = ls.length > 2 && ls.every(l => words(l) < 2);
    const out = [];
    if (c.querySelector('li')) return ls;
    ls.forEach((b, i) => {
      const a = ls[i - 1];
      if (i && goesOn(a, b, list, out.at(-1)))
        out[out.length - 1] += ' ' + b;
      else
        out.push(b);
    });
    return out;
  };
  // what a table is made of: its title, the names of its columns, its rows, the footnotes and the short forms
  // explained at its foot (or right after it)
  function shape(table, after = []) {
    const {rows, out, cols} = grid(table);
    const one = r => [...new Set(out[r].map(c => c.cell).filter(Boolean))];
    const text = c => tidy(plainly(c));
    const body = [];
    const notes = new Map();
    const short = new Map();
    const loose = [];
    let title = table.caption && seen(table.caption) ? text(table.caption) : '';
    let titleEl = table.caption;
    let head = null;
    let i = 0;
    let headOpen = true;
    asides = new Set();
    written = new Map();
    let lone = column(table, {rows, out, cols});
    const nameOf = t => {
      const n = sayCell(t);
      written.set(n, t);
      if (/\([^()]*\)\s*$/.test(unmarked(t).trim())) asides.add(n).add(unmarked(n));
      return n;
    };
    plus = out.flat().some(c => c.cell && /^\++$/.test(text(c.cell)));
    const all = rows.map(r => r.innerText).join(' ');
    const counted = new Set();
    const raisedAt = new Set([...rows.flatMap(r => [...r.cells])].flatMap(
        c => [...plainly(c).matchAll(/‹(\w{1,2})›/g)].map(m => m[1])));
    const numbered = t => {
      const m = t.match(/^\(?(\w{1,2})(?:[.):]\s*|\s+(?=\p{Lu}))(?=\S)/u);
      if (!m || !raisedAt.has(m[1]) || notes.has(`‹${m[1]}›`)) return t;
      counted.add(m[1]);
      let last = m[1];
      const next = k => /^\d+$/.test(k) ? String(+k + 1) : String.fromCharCode(k.charCodeAt(0) + 1);
      return `‹${m[1]}› ` +
          t.slice(m[0].length)
              .replace(
                  /([.;])\s+\(?(\w{1,2})[.):]\s*(?=\p{L})/gu,
                  (x, end, k) =>
                      k === next(last) && raisedAt.has(k) ? (counted.add(last = k), `${end} ‹${k}› `) : x);
    };
    const foot = line => {
      const t = numbered(line);  // "*may be absent", "SBP = systolic blood pressure; ...": true when the line
                                 // is one of these
      const marks = t.split(new RegExp(`(?=(?:^|\\s)${MARK}\\s*\\S)`, 'u'));
      const rest = [];
      for (const m of marks) {
        const k = tidy(m).match(new RegExp(`^(${MARK})[\\s:.)]*(?:[–—-]\\s+)?(.+)$`, 'u'));
        if (!k) {
          if (m.trim()) rest.push(m);
          continue;
        }
        const pairs =
            k[2].replace(/[.;,]+$/, '').split(/;\s*/).map(x => x.match(/^([^:=]{1,20}?)\s*[:=]\s*(\S.*)$/));
        if (pairs.length > 1 && pairs.every(Boolean) &&
            pairs.filter(x => all.includes(x[1])).length * 2 >= pairs.length)
          for (const x of pairs) short.set(tidy(x[1]), {text: x[2]});
        else
          notes.set(k[1], {text: k[2].replace(/[.;,]+$/, '')});
      }  // "*RC: radiocapitellar; MVA: motor vehicle accidents": the mark leads to a list of short forms
      const left = rest.join(' ').split(/;|\.(?=\s|$)|,(?=[^,;=]+=)/).map(tidy).filter(Boolean).filter(p => {
        const k = p.match(/^([^=]{1,20}?)\s*=\s*([^=]+)$/);
        if (!k || /^\d/.test(k[1]) || words(k[1]) > 3 || isFigure(k[1], k[2])) return true;
        short.set(tidy(k[1]), {text: k[2]});
        return false;
      });
      const did = marks.length > rest.length ||
          left.length < rest.join(' ').split(/;|\.(?=\s|$)|,(?=[^,;=]+=)/).map(tidy).filter(Boolean).length;
      if (did) loose.push(...left);
      return did;
    };
    const firsts = out.map(r => r[0]?.cell && new Set(r.map(c => c.cell)).size > 1 ? !!text(r[0].cell) : null)
                       .filter(x => x !== null);
    const gaps =
        firsts.some((x, k) => !x && firsts.slice(0, k).includes(true) && firsts.slice(k).includes(true)) ||
        cols > 2 && firsts.lastIndexOf(true) > 0 && firsts.includes(false) && !!out[0][0]?.cell &&
            !text(out[0][0].cell);
    if (lone) {
      const {title: c, el, rows: rs} = lone, whole = plainly(table);
      title = c ? text(c) : '';
      titleEl = el;
      let name = '', free = null, group = 0;
      const alone = () => {
        if (free)
          body.push({el: free, to: free, label: name, size: 0, cells: [{h: [], p: []}], own: new Set()});
        free = null;
      };
      i = rows.length;  // one column: each cell a part of its own, neighbors of one point each are one list
      for (const r of rs) {
        if (r.name) {
          alone();
          group++;
          name = nameOf(text(r.cell));
          free = r.el;
          continue;
        }
        free = null;
        const ls = lines(r.cell);
        const ps = points(r.cell);
        const known = t => {
          const k = t.match(new RegExp(`^(${MARK})`, 'u'))?.[1];
          const s = t.match(/^([^=]{1,20}?)\s=\s/)?.[1];
          return k ? new RegExp(`\\S${esc(k)}`, 'u').test(whole) : !!s && whole.split(s).length > 2;
        };
        while (ps.length && !ps.at(-1).sub.length && known(ps.at(-1).text) && foot(ps.at(-1).text)) ps.pop();
        const inner = namesIn(ps.map(p => p.sub.length || p.names ? '' : p.text), title);
        const parts = [];
        const over = p => p.names && !/[.!?]$/.test(p.text) && words(p.text) < 15;
        let n = 0, own = null;
        for (const [i, p] of ps.entries()) {
          p.el = r.el;
          if (inner[i]) {
            n = 0;
            parts.push(own = {name: nameOf(p.text), p: []});
            continue;
          }
          if (over(p) && p.sub.length) {
            parts.push({name: nameOf(p.text), p: p.sub.map(tie)});
            own = null;
            continue;
          }
          if (!n && over(p)) {
            n = p.names;
            parts.push(own = {name: nameOf(p.text), p: []});
            continue;
          }
          if (n) {
            own.p.push(tie(p));
            if (!--n) own = null;
            continue;
          }
          if (!own) parts.push(own = {name, p: []});
          own.p.push(tie(p));
        }
        for (const q of parts) {
          const up = body.at(-1);
          if (up?.group === group && q.name === name && up.label === name && up.size === 1 &&
              ps.length === 1) {
            up.cells[0].p.push(...q.p);
            up.own.add(r.cell);
            up.to = r.el;
            continue;
          }
          body.push({
            el: r.el,
            to: r.el,
            label: q.name,
            group,
            size: ps.length,
            cells: [{cell: r.cell, h: [], p: q.p}],
            own: new Set(parts.length > 1 ? [] : [r.cell])
          });
        }
      }
      alone();
    }
    const reach = new Map();
    const close = k => {
      for (const [key, g] of [...reach].sort((a, b) => b[1].from - a[1].from))
        if (g.last < k) {
          reach.delete(key);
          body.push({
            el: rows[g.from],
            to: rows[g.last],
            shared: g.rows,
            label: '',
            head: g.head,
            cells: g.cells,
            own: new Set(
                [...g.rows.filter(r => r.silent).flatMap(r => [...r.own]), ...g.cells.map(c => c.cell)])
          });
        }
    };
    for (; i < rows.length; i++) {
      close(i);
      const c = one(i);
      const wide = c.length === 1 && cols > 1;
      const t = wide ? text(c[0]) : '';
      if (c.every(x => !text(x))) continue;
      if (wide && !title && !body.length && !head && i < rows.length - 1) {
        title = t;
        titleEl = rows[i];
        continue;
      }
      const alone = !wide && c.length > 1 && text(c[0]) && !c.slice(1).some(text);
      if (alone) {
        headOpen = false;
        body.push({el: rows[i], line: text(c[0])});
        continue;
      }  // a name with nothing beside it stands over the rows that follow
      const heady = !wide && c.length > 1 && i < rows.length - 1 &&
          (rows[i].closest('thead') || c.filter(text).every(x => x.tagName === 'TH') ||
           !body.length && (!head || headOpen && new Set(head).size < head.length) && c.length === cols &&
               names(out, i, head) ||
           !body.length && !head && c.filter(text).every(bold) &&
               out[i + 1].slice(1).some(x => x.cell && text(x.cell) && !bold(x.cell)));
      if (heady) {
        const h = out[i].map(x => x.cell ? nameOf(text(x.cell).replace(/(?:\s*\.){2,}$|\s*…$/, '')) : '');
        head = head && headOpen ?
            h.map((x, k) => x && head[k] && x !== head[k] ? `${head[k]}\u2063, ${x}` : x || head[k]) :
            h;
        headOpen = true;
        body.length && body.push({el: rows[i], gone: true});
        continue;
      }
      headOpen = false;
      if (wide) {
        const ls = lines(c[0]);
        const did = ls.map(l => foot(l));
        if (did.some(Boolean)) {
          ls.forEach((l, k) => {
            if (!did[k] && !new RegExp(`^${MARK}|=`, 'u').test(l)) loose.push(l);
          });
        } else
          body.push({el: rows[i], line: t});
        continue;
      }
      const first = out[i][0].cell, cells = [];
      out[i].forEach((x, k) => {
        if (!k || !x.cell || x.cell === first) return;
        const p = cells.at(-1);
        if (p?.cell === x.cell) {
          if (head?.[k] && !p.h.includes(head[k])) p.h.push(head[k]);
          return;
        }
        if (x.over > 1 &&
            out[i].some(
                (y, j) => j && y.cell && y.from === x.from && y.over === x.over && words(text(y.cell)) > 6)) {
          const key = `${x.from} ${x.over}`;
          if (!x.above && !reach.has(key) &&
              new Set(out.slice(i, i + x.over).map(r => r[0]?.cell ? text(r[0].cell) : '').filter(Boolean))
                      .size > 1)
            reach.set(key, {
              from: i,
              last: i + x.over - 1,
              head: head?.slice(1).some(Boolean) && head,
              cells: [],
              rows: []
            });
          const g = reach.get(key), q = g?.cells.at(-1);
          if (g && !x.above)
            q?.cell === x.cell ?
                head?.[k] && !q.h.includes(head[k]) && q.h.push(head[k]) :
                g.cells.push({cell: x.cell, h: head?.[k] ? [head[k]] : [], p: points(x.cell)});
          if (g || x.above) return;
        }
        cells.push({cell: x.cell, h: head?.[k] ? [head[k]] : [], p: points(x.cell)});
      });  // a long cell that reaches down over several rows is said once, together with what reaches down
           // beside it
      const own = new Set([first, ...cells.map(x => x.cell)]);
      const parts = first ? lines(first).filter(l => !/^[-–—•]$/.test(l)) : [];
      // several names in one cell and as many numbers beside them: each name with its own number
      if (parts.length > 1 && cells.length &&
          cells.every(c => c.p.length === parts.length && c.p.every(p => number(p.text)))) {
        parts.forEach((l, n) => body.push({
          el: rows[i],
          label: sayCell(l),
          cells: cells.map(c => ({...c, p: [c.p[n]]})),
          head: head?.slice(1).some(Boolean) && head,
          own: []
        }));
        continue;
      }
      const last = body.findLast(r => !r.gone && !r.shared);
      const shared = head && gaps && last?.label && !(first && text(first)) && cells.some(c => text(c.cell)) ?
          last.label :
          '';
      if (shared && last.cells)
        for (let k = 0; k < cells.length && !text(cells[k].cell); k++) {
          const up = last.cells.find(c => c.h.join() === cells[k].h.join());
          if (up?.p.length) cells[k] = {...cells[k], p: up.p};
        }  // a name beside the first of several rows holds for the empty places under it; a line of its own
           // ends it
      const row = {
        el: rows[i],
        label: shared ||
            (first ? nameOf(first.querySelector('p,div,li') ? whole(first).join(', ') : text(first)) : ''),
        cells,
        head: head?.slice(1).some(Boolean) && head,
        own
      };
      const beside = [...reach.values()].filter(g => g.from <= i && i <= g.last);
      for (const g of beside) g.rows.push(row);
      if (beside.some(g => g.from === i))
        row.at = [first, ...cells.map(c => c.cell)].filter(c => c?.parentElement === rows[i]);
      if (beside.length && !cells.some(c => text(c.cell)))
        Object.assign(row, {gone: true, silent: true, cells: []});
      body.push(row);
    }  // silent: it has nothing of its own, its name is said with what it shares
    close(Infinity);
    for (const t of after) foot(t);
    return {
      rows,
      counted,
      one: !!lone,
      told: new Set(),
      noted: new Set(),
      title,
      titleEl,
      by: (head?.[0] || '').replace(new RegExp(MARK, 'gu'), ''),
      heads: head,
      body,
      notes,
      short,
      loose: [...new Set(loose)]
    };
  }
  // is a line after a table its footnote or its list of short forms? Not when the table has a note for this
  // mark itself, or when a text between them (between) carries the mark: then it is the note of that text
  const isFigure = (k, v) => FIGURES.has(k.trim().toLowerCase()) && /^[<>≤≥=\s]*[-−–]?[\d.]/.test(v);
  const belongs = (t, table, between = '') => {
    const all = plainly(table), k = t.match(new RegExp(`^\\s*(${MARK})`, 'u'));
    if (k)
      return all.includes(k[1]) &&
          !lines(table).some(
              l => new RegExp(`^${esc(k[1])}\\s*[\\p{L}\\d(<>≥≤“"]`, 'u').test(l) && words(l) > 1) &&
          !new RegExp(`\\S${esc(k[1])}(?![\\p{L}\\p{N}*†‡§¶])`, 'u').test(between);
    const s = [...t.matchAll(/(?:^|[;,.]\s*)([^=;,.]{1,20}?)\s*=\s*([^=;]+)/g)];
    return s.length > 0 && s.some(m => all.includes(tidy(m[1])) && !isFigure(m[1], m[2])) && words(t) < 120;
  };
  let plus = false, asides = new Set(), written = new Map();
  const sign = t => /^\++$/.test(t)           ? t.replace(/\+/g, 'plus ').trim() :
      /^([-–—−‐‑―/]|_+)$/.test(t) ? plus && /[-–—−‐‑―]/.test(t) ? 'minus' : '' :
                                                t;
  const esc = t => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const neat = t => tidy(t)
                        .replace(/\s+([,;:]|\.(?!\d))/g, '$1')
                        .replace(/,(\s*,)+/g, ',')
                        .replace(/,\s*([;:]|\.(?!\d))/g, '$1');
  // ---- footnotes. Heard, a mark is nothing: it leaves the text, and after the row its note is said as a
  // note, with the names of all it belongs to: "A note on pain, anxiety, and cough: common in children."
  const MARKS = new RegExp(`${MARK}(?![\\p{L}\\p{N}])`, 'gu');
  const unmarked = t => t.replace(MARKS, '');
  const notesAt = (t, S) => [...t.matchAll(MARKS)].flatMap(
      m => (S.notes.has(m[0]) ? [m[0]] : m[0].match(/(.)\1*/gu))
               .filter(k => S.notes.has(k))
               .map(k => ({k, a: m.index, b: m.index + m[0].length})));
  // the thing a mark stands at, in the words of the page: back to the last comma, colon, arrow, bracket or
  // other mark, and on to the end of its phrase. "Pain,* anxiety,*" are two things; "a, b and c*" is c, "a
  // and b*" is both; behind a bracket it is what the bracket belongs to; of a sentence it is what the
  // sentence is about
  const EDGE = new RegExp(
      `[,;:](?=\\s)|[.!?]\\s|[→⟶➔\\u2063]|\\s[+–—]\\s|[(\\[)\\]]|${
          MARK}|(?:^|\\s)(?:if|when|unless|because|although)(?=\\s)`,
      'giu');
  const LINK =
      '(?:and|or|in|on|with|without|of|by|for|from|to|at|as|is|are|was|were|has|have|may|can|should|if|when|during|after|before|due|than|that|which|who|despite|within)';
  const DO =
      /^(?:avoid|give|stop|discontinue|consider|obtain|perform|administer|prescribe|initiate|evaluate|assess|ensure|maintain|provide|repeat|recommend|encourage|withhold|continue)\s+(?:for\s+)?(?=\S)/i;
  function thingAt(t, a, b) {
    const head = t.slice(0, a);
    const rest = t.slice(b);
    const l = head.replace(/[\s,;:]+$/, '');
    const bare = l.replace(/\s*(?:\([^()]*\)|\[[^[\]]*\])/g, '');
    const from = /\S/.test(bare) ? bare : l;
    const edge = [...from.matchAll(EDGE)].at(-1);
    const left = edge ? from.slice(edge.index + edge[0].length) : from;
    let name =
        tidy(
            (edge?.[0] === ',' ? left.split(/\s(?:and|or|&)\s/i).at(-1) : left) +
            (/[,;:]\s*$/.test(head) ?
                 '' :
                 rest.match(
                         new RegExp(`^(?:\\s+(?!${LINK}(?!\\p{L}))[\\p{L}\\d][\\p{L}\\d'’/-]*){1,5}`, 'iu'))
                         ?.[0]
                         .replace(
                             /\s+(?:\w+ed|bound|seen|found|given|known|present|due)$/i,
                             x => new RegExp(`^\\s+${LINK}(?!\\p{L})`, 'iu')
                                      .test(rest.slice(rest.indexOf(x) + x.length)) ?
                                 '' :
                                 x) ||
                     ''))
            .replace(/^(?:and|or|&)\s+/i, '');
    const whole = !edge && !/\S/.test(rest);
    if (clause(low(name)))
      name =
          name.slice(0, low(name).match(VERB).index)
              .replace(
                  /(?:\s+(?:\w+ly|often|sometimes|always|never|but|and|or|that|which|to|of|in))*\s*$/, '') ||
          name;
    const last = name.split(/\s(?:and|or|&)\s/i).at(-1);
    if (DO.test(last)) name = last.replace(DO, '');
    const ws = name.split(' ');
    if (ws.length > 8) {
      let k = 8;
      while (k > 2 && !new RegExp(`^${LINK}$`, 'i').test(ws[k])) k--;
      if (k > 2 || ws.length > 12) name = ws.slice(0, k > 2 ? k : 8).join(' ');
    }
    name = low(sayCell(name));
    return {name: name && (DO.test(name) || name.search(VERB) === 0) ? `“${name}”` : name, whole};
  }
  // short forms are explained the first time they come, also as "WBCs" when the table explains "WBC", and the
  // other way round
  const inShort = k =>
      /\p{Lu}[\p{L}\d]*\p{Lu}[\d]*s?$/u.test(k) ? `${esc(k.replace(/(\p{Lu}\d*)s$/u, '$1'))}s?` : esc(k);
  const formOf = k => new RegExp(`(^|[^\\p{L}\\p{N}])(${inShort(k)})(?![\\p{L}\\p{N}])`, 'u');
  const meant = (k, s, found) => {
    const t = low(sayCell(s.text)), w = t.match(/\p{Ll}{3,}$/u)?.[0];
    if (!w || / (?:of|in|for|with|to|by|from|on|at) /.test(t) || /s$/.test(k) === /s$/.test(found)) return t;
    return t.slice(0, -w.length) +
        (/s$/.test(found) ? /sis$/.test(w)  ? w.replace(/is$/, 'es') :
                 /(?:s|x|z|ch|sh)$/.test(w) ? w + 'es' :
                 /[^aeiou]y$/.test(w)       ? w.replace(/y$/, 'ies') :
                                              w + 's' :
                            one(w));
  };
  const CLINGS =
      /^\s+(?!(?:is|are|was|were|be|has|have|had|do|does|can|could|may|might|must|should|will|would|greater|less|more|fewer|higher|lower|equal|increased|decreased|elevated|reduced|at|in|on|of|for|with|without|to|and|or|by|from|than|plus|minus|about|approximately|due|after|before|during|within|between|above|below|over|under|when|while|if|unless|until|that|which|who|as|not|no|but|then|per|via|versus|vs|leading|\p{L}{2,}s?\s+(?:the|an?|in)\b)(?![\p{L}\d]))\p{Ll}{3,}/u;
  function explained(t, S) {
    const tight = [...S.short].some(([k, s]) => {
      const m = !s.said && t.match(formOf(k));
      return m &&
          (/[/+-]/.test(t[m.index + m[1].length - 1] || '') ||
           /^(?:[/+-]|[,;]\s)/.test(t.slice(m.index + m[0].length)) ||
           CLINGS.test(t.slice(m.index + m[0].length)) ||
           [...S.short].some(([x]) => x !== k && t.startsWith(' ' + x, m.index + m[0].length)));
    });
    for (const [k, s] of S.short)
      if (!s.said) {
        const re = formOf(k);
        if (re.test(t)) {
          const m = t.match(re);
          if (tight) {
            if (S.later) {
              s.said = true;
              if (m[2] !== k) s.twice = true;
              S.later.push(`${k} means ${low(sayCell(s.text))}`);
            }
            continue;
          }
          s.said = true;
          t = t.replace(re, (_, a, b) => {
            if (b !== k) s.twice = true;
            return `${a}${b}, meaning ${meant(k, s, b)},`;
          });
        }
      }
    return neat(t);
  }
  // a note that comes again in a later row is said again when it is short; a long one is called by what it
  // was said of
  function noteOn(k, names, S) {
    const n = S.notes.get(k);
    const x = low(sayCell(n.text));
    const of = and([...new Set(names)]);
    if (n.said && words(x) > 10)
      return names.includes(n.of) ? `The note on ${n.of} goes here, too.` :
                                    `The note on ${n.of} also goes for ${of}.`;
    if (!n.said) {
      n.said = true;
      n.of = names[0];
    }
    return `A note on ${of}: ${explained(x, S)}.`;
  }
  // the words of one row, ready to be said, and the notes that come after it
  function ready(row, S) {
    S.later = [];
    const r = readyRow(row, S), l = S.later;
    S.later = null;
    if (l.length) r.late.push(l.join('; ') + '.');
    return r;
  }
  function readyRow(row, S) {  // how many people a column stands for (n = 50) and its reference are said once
    const marks = [];
    const once = t => {
      for (const {k, a, b} of notesAt(t, S)) {
        const x = thingAt(t, a, b).name || low(sayCell(unmarked(t))), id = k + x;
        if (!x || S.noted.has(id)) continue;
        S.noted.add(id);
        marks.push({k, name: x});
      }
    };
    const put = t => explained(unmarked(t), S);  // a name that comes back in every row has its note once
    // the only thing in its place, and no name for the ear (a number, a sign, "normal", a sentence): the
    // column's name says better what is meant
    const plainName = h => {
      const t =
          low(sayCell(
                  unmarked(written.get(h) || h.split('\u2063, ').at(-1)).replace(/\s*\([^()]*\)\s*$/, '')))
              .replace(/:$/, '');
      const unit = t.match(/,\s*([^,]+)$/)?.[1];
      return unit && UNIT.test(unit) ? t.slice(0, t.lastIndexOf(',')) : t;
    };
    const weak = t => number(t) || SIGNS.test(t) || !/\p{L}{2}/u.test(t) || quality(t) || DESCRIBES.test(t) ||
        /^(?:increased|decreased)$/.test(t) || clause(t);
    const seek = (p, c) => {
      for (const {k, a, b} of notesAt(p.text, S)) {
        const x = thingAt(p.text, a, b);
        const col = c.p.length < 2 && !p.sub.length && c.h.length ? plainName(c.h.at(-1)) : '';
        const mine = low(unmarked(row.label || '')).replace(/:$/, '');
        const name = col && (!x.name || x.whole && (weak(x.name) || clause(low(sayCell(unmarked(p.text)))))) ?
            S.things?.has(row.head) && mine ? mine : col :
            S.things?.has(row.head) && mine && x.whole && c.p.length < 2 && !p.sub.length &&
                words(x.name) < 3 ?
            mine :
            x.name || low(unmarked(row.label || ''));
        if (name) marks.push({k, name, p: x.whole && p});
      }
      p.sub.forEach(q => seek(q, c));
    };
    // an AND or OR that the table writes between two points joins just these two
    const last = t => {
      const m = t.match(/^(.*?)[\s,;]*\b(and|or)$/i);
      return m && m[2] === 'OR' &&
              (S.short.has('OR') ||
               /\b(?:the|an?|in|of|to|from|at|by|for|with|into|per|adjusted|unadjusted|crude|pooled)$/i.test(
                   m[1])) ?
          null :
          m;
    };
    const first = t => {
      const m = t.match(/^(and|or)\b[\s,;]+(.+)$/i);
      return m && m[1] === 'OR' && (S.short.has('OR') || /^[(\[]?(?:is |of )?[\d.=<>≤≥]/.test(m[2])) ?
          null :
          m;
    };  // "in the OR" is the operating room, "OR 2.5" an odds ratio
    const join = ps => {
      const got = [];
      let c = '';
      for (const p of ps) {
        let t = sign(tidy(unmarked(p.text))), end = last(t), start = first(t);
        if (/^(and|or)$/i.test(t)) {
          c = t.toLowerCase();
          continue;
        }
        if (start) {
          c = start[1].toLowerCase();
          t = start[2];
          end = last(t);
        }
        got.push({t: end ? end[1] : t, sub: p.sub, c: got.length ? c : '', el: p.el});
        c = end ? end[2].toLowerCase() : '';
      }
      const all =
          got.map(
                 p => ({t: put(low(sayPoint(p.t))), c: p.c, sub: join(p.sub), el: p.el, kind: onlyKind(p.t)}))
              .filter(p => p.t || p.sub.length);
      const ones = ps.some(p => Number.isNaN(p.x)) ? [] : all.filter(pairish);
      if (ones.length && (ones.length * 2 < all.length || all.length < 2))
        for (const p of ones) p.pair = true;
      return all;
    };
    if (row.shared) {
      const rs = row.shared;
      const all = S.body.filter(r => r.head === row.head && !r.shared && !r.line).every(r => rs.includes(r));
      const names = [...new Map(rs.filter(r => r.label).map(r => [r.label, r])).values()];
      const n = names.length || rs.length;
      const heard = rs.every(r => !r.gone);
      const much = n > 5 || words(names.map(r => r.label).join(' ')) > 14;
      const count = ['', '', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'][n] || n;
      const by = t => S.by && words(S.by) < 4 && /^([IVX]{1,4}|\d{1,3}\p{L}?|\p{Lu})$/u.test(t) ?
          `${low(S.by)} ${t}` :
          t;  // their names, when they are few and short or not said yet; else "all of these", "the last
              // three"
      for (const r of names)
        if (r.gone) once(written.get(r.label) || r.label);
      const short = !names.length || heard && (much || all && n > 2);
      row.at = [...(short ? [] : names.map(r => [...r.own][0])), ...row.cells.map(c => c.cell)];
      row.label = short ? all ? n === 2 ? 'both of these' : 'all of these' : `the last ${count}` :
                                and(names.map(r => by(r.gone ? put(low(r.label)) : low(again1(unmarked(r.label)))))
                                        .map(t => t.replace(/:$/, '')));
    }
    const name = row.label ?? row.line;
    if (name && !row.shared) once(written.get(name) || name);
    const done = {
      shared: !!row.shared,
      label: row.shared ? row.label : put(low(row.label ?? sayCell(row.line))),
      raw: unmarked(row.label || ''),
      cells: (row.cells || []).map(c => {
        c.h.forEach(h => once(written.get(h) || h));
        c.p.forEach(p => seek(p, c));
        return {
          raw: c.h.map(unmarked),
          h: c.h.map(
              h => put(low(S.told.has(h) &&
                               h.replace(/,?\s*\bn\s?=\s?\d+(,\d{3})*|, reference [\d, –-]*\d/gi, '')
                                   .trim() ||
                           h))
                       .replace(/^.*$/, t => S.told.has(h) && row.cells.length === 1 && words(h) > 6 ? '' : t)
                       .replace(/,$/, '')),
          p: join(c.p)
        };
      })
    };
    for (const c of row.cells || [])
      for (const h of c.h) S.told.add(h);
    const ps = row.cells?.length === 1 ? row.cells[0].p : [];
    const all = k => ps.length > 2 &&
        ps.every(p => !p.sub.length && marks.some(m => m.k === k && m.p === p)) &&
        marks.every(m => m.k !== k || m.p);
    return {
      ...done,
      late: [...new Set(marks.map(m => m.k))].map(k => {
        const n = S.notes.get(k);
        const first = !n.said;
        const t = noteOn(k, all(k) ? ['all of these'] : marks.filter(m => m.k === k).map(m => m.name), S);
        if (first && all(k)) n.of = done.label || n.of;
        return t;
      })
    };
  }
  // how a line is tied to the points under it. "Such as" only where they are examples of it: "drugs, such as
  // a and b", "virilization, such as ...". "The classic triad of a, b, and c"; "2 of the following: a, b, and
  // c"; "due to a and b". What else a line can be over its points nobody can tell from the words (a subtype
  // and its signs, men, the skin, a drug and what it does): "adult subtype: a, b, and c" is right for all of
  // them
  const CLOSED =
      /^(?:examples|criteria|components|elements|members|types|forms|variants|subtypes|sites|locations|populations|functions|roles)$/;
  const open = t => {
    const w = noun(t);
    return MANY.has(w) && !CLOSED.test(w) && proves(t) || /ization$/.test(w);
  };
  const tied = (t, n) => sized(t) === n ?
      (/^(?:the|an?)\s|^\S+['’]s?\s/i.test(t) ? '' : 'the ') + t + ' of' :
      /\b(?:following|these)$/i.test(t)     ? t + ':' :
      /\b(?:for example|that is)$/i.test(t) ? t + ',' :
      /\b(?:of|to|with|by|from|for|in|on|at|as|like|via|than|between|including|includes?|are|is|causes?d?|either)$/i
          .test(t) ?
                                              t :
      open(t) ? t + ', such as' :
                t + ':';
  // such a line is no point of the list it stands in: it gets a sentence of its own
  const PAIR = /^[^,;:.?!]{3,48}: \S/;
  const pairish = p => !p.sub.length && PAIR.test(p.t) && words(p.t.split(':')[0]) < 7;
  const own = p => p.pair ||
      p.sub.length > 0 && !!p.t && !/\b(?:following|these):$/i.test(tied(p.t, p.sub.length)) &&
          tied(p.t, p.sub.length) === p.t + ':';
  const point = p => {
    if (!p.sub.length || !p.t) return p.sub.length ? list(p.sub) : p.t;
    const a = tied(p.t, p.sub.length), b = list(p.sub);
    return pairish(p.sub[0]) && a === p.t + ':' ? `${p.t}. ${cap(b)}` : `${a} ${b}`;
  };
  const parts = ps => {
    const out = [];
    for (const p of ps)
      p.c && out.length ? out[out.length - 1] += `, ${p.c} ${point(p)}` : out.push(point(p));
    return out;
  };
  const list = ps => and(parts(ps));
  // a row as a sentence. Columns that are things: "Mass, kg: 5 for Venus and 6 for Earth". Traits, or not
  // known which: a form that is right for both, "For TSI: Graves disease, plus; thyroiditis, minus", or when
  // long "Struvite. Cause: .... Treatment: ....". No names: "Clinical features include ..., such as ... and
  // .... They also include ...". A name that is no noun (Mild, Microcytic), a question or a single point: the
  // name, then what stands there
  const SIGNS = /^(plus|minus|yes|no)( plus)*$/;
  const DESCRIBES =
      /^(mild|moderate|severe|early|late|acute|chronic|normal|abnormal|high|low|primary|secondary|other|present|absent|\S+(ic|al|ive|ous|ary|ory|ed))$/i;
  // are the names of the columns things that the name of the row is told about (Mercury, Placebo), so that "5
  // for Mercury" is right? Only what the table itself shows counts: units beside the rows, "n = 50", names
  // that are counted on (type 1, type 2), rows of numbers next to rows of words; units over the columns, or a
  // column of numbers next to one of words, speak against it
  const UNIT =
      /(?:^|,)\s*(?:10 to the power of [-−–]?\d+ ?)?(%|°\s?\w?|(?:mm ?Hg|bpm|kcal|kPa|[kcmdµμnpMG]?(?:g|L|m|s|mol|Eq|J|Pa|W|Hz|V|IU|U)|hours?|days?|weeks?|months?|years?|min|minutes?|seconds?|liters?|K)[23²³]?(?![\p{L}\d])(?:\/[\p{L}\d.²³]+)*)$/u;
  function areThings(rows, heads) {
    const names = [...new Set(heads.slice(1).filter(Boolean))];
    const hs = names.map(h => tidy(h.replace(new RegExp(MARK, 'gu'), '')));
    const units = a => new Set(a.map(t => t.match(UNIT)?.[1]).filter(Boolean)).size;
    const stem = t => t.replace(/^(19|20)\d\d$/, '#').replace(/(^|\s)(\d+|[IVX]+|\p{Lu})$/u, '');
    const kind = t => !t || SIGNS.test(t) || /^(none|n\/?a|n\/?r|nil|[-–—−‐‑―_+]+)$/i.test(t) ?
        '' :
        number(t) ? 'n' :
                    't';
    const text = c => c ? tidy(c.p.map(p => p.text).join(' ')) : '';
    const grid = rows.map(r => r.cells.map(text));
    const cols = names.map(h => rows.map(r => text(r.cells.find(c => c.h.includes(h)))));
    const pure = (a, n) => {
      const k = a.map(kind).filter(Boolean);
      return k.length >= n && new Set(k).size === 1 && (k[0] === 'n' || new Set(a.filter(Boolean)).size > 1) ?
          k[0] :
          '';
    };
    const across = grid.map(g => new Set(g.map(kind).filter(Boolean)).size === 1 ? kind(g.find(kind)) : '');
    const both = (a, n) => ['n', 't'].every(k => a.filter(x => x === k).length >= n);
    if (hs.length < 2 || units(hs) > 1 || both(cols.map(c => pure(c, 3)), 1)) return -1;
    return units(rows.map(r => r.label)) > 1 || hs.filter(h => GROUP.test(h)).length > 1 ||
            stem(hs[0]) !== hs[0] && hs.every(h => stem(h) === stem(hs[0])) ||
            across.every(Boolean) && both(across, 2) ?
        1 :
        0;  // 1: things, -1: surely not, 0: not known
  }
  // which way does the table look? 'traits': the columns tell something about the name of the row (cause,
  // dose). 'things': the row tells something about the columns (type 1, placebo). The words of the names
  // decide first, then what the table shows; '' when neither does
  const GROUP = /\bn ?= ?\d/i;
  const FEATURE =
      /^(?:feature|characteristic|parameter|variable|property|attribute|aspect|criterion|criteria)s?$/;
  function facing(rows, heads) {
    rows = rows.filter(r => !r.shared);
    const hs = [...new Set(heads.slice(1).filter(Boolean))];
    const ls = [...new Set(rows.map(r => r.label).filter(Boolean))];
    const share = (a, f) => a.length ? a.filter(f).length / a.length : 0;
    const real = hs.filter(h => !figure(h));
    const seen = areThings(rows, heads);
    const feature = FEATURE.test(one(noun(heads[0] || '')));
    if (share(hs, h => !GROUP.test(h) && (trait(h) || figure(h))) >= .5) return 'traits';
    return real.length > 1 && seen >= 0 && !real.some(h => !GROUP.test(h) && trait(h)) &&
                (share(ls, trait) >= .5 || feature) ||
            seen > 0 ?
        'things' :
        '';
  }
  // ---- a name and what stands there as a whole sentence, only where the grammar is certain: the last word
  // of the name decides the verb (the cause IS, findings INCLUDE, ultrasound SHOWS) and what stands there
  // must fit it. Everything else is said as "Name: what stands there", which is always right
  const set = s => new Set(s.split(' '));
  // BE: numbers or words may stand there. BE_WORDS: words only ("Treatment" over numbers is a group of a
  // trial). SHOW: a look or a test. MANY: names of several things. OTHER: traits as well, but whole sentences
  // often stand there. FIGURES: what a study counts
  const BE = set(
      'age duration onset frequency prevalence incidence size weight height mass volume length width depth diameter radius thickness temperature level concentration count rate ratio pressure ph score stage grade type class category year date population area cost price speed severity risk sensitivity specificity accuracy probability percentage proportion number average median range value limit time timing period interval phase density output resistance saturation gradient clearance half-life status prognosis dose dosage amount quantity strength capacity yield distance rank order lifespan survival mortality incubation latency uptake preload afterload contractility motility tone calcium phosphate phosphorus potassium sodium chloride magnesium bicarbonate glucose protein albumin creatinine urea bun bilirubin iron ferritin transferrin hemoglobin haemoglobin hematocrit lactate ammonia cholesterol triglycerides cortisol aldosterone renin insulin testosterone estrogen progesterone prolactin tsh t3 t4 pth lh fsh acth adh hcg afp mcv hco3 co2 pco2 paco2 po2 pao2 pt ptt inr osmolality osmolarity gravity turgor na+ k+ ca2+ cl- hco3- mg2+ h+');
  const BE_WORDS = set(
      'cause etiology aetiology trigger defect location site effect treatment therapy management prophylaxis prevention evaluation workup diagnosis presentation course inheritance gene mutation enzyme substrate product receptor target indication contraindication role vector reservoir host organism pathogen agent antigen stain morphology structure composition material method approach technique procedure regimen drug medication route administration source origin purpose name color colour shape consistency texture odor odour smell taste appearance distribution pattern innervation insertion nerve artery vein muscle organ tissue hormone vitamin deficiency toxin antidote precursor neurotransmitter country capital language currency author sponsor manufacturer owner');
  const SEVERAL = set(
      'treatment therapy management prophylaxis prevention evaluation workup etiology aetiology diagnosis presentation');
  const SHOW = set('examination exam histology histopathology pathology cytology microscopy urinalysis');
  const TEST = set(
      'imaging ultrasound ultrasonography sonography mri ct x-ray radiograph radiography ecg ekg eeg emg echocardiogram echocardiography endoscopy colonoscopy bronchoscopy laparoscopy biopsy spirometry angiography');
  // a table says what stands under what, never how the two belong together: a joining word is a claim, and is
  // said only where the name proves it. Under "Imaging" stand its kinds, its findings, or when to do it
  // (TEST); under "Muscle" or "Calcium" its signs, its work, or its value (THINGS: "is" only before a value);
  // under a drug, an organ, people, a stage anything at all. Then the name, a pause, and what stands there is
  // right The last word of a name is not enough (proves). A part that something plays here (ROLE: symptoms,
  // causes) holds whatever comes before it, unless that says how much, whether or since when: then the name
  // is a case, and beside it stands what is done or follows ("severe symptoms: a drip", "no risk factors:
  // wait", "high risk: a scan every year"). The name of a thing (an infection, a drug, a route) holds only by
  // itself or after a word that gives it a part to play (PART: "associated infections", "drug of choice");
  // else it is one thing of its kind, and beside it stands what is told about it ("blue pill: cough",
  // "airborne route: a mask"). NEVER: names over which kinds, places, findings and orders stand alike
  const NEVER = set('lesions tests studies interactions precautions diagnosis evaluation workup');
  const ROLE = set(
      'features findings symptoms signs manifestations characteristics complications factors causes triggers examples effects uses indications contraindications criteria benefits advantages disadvantages functions roles risks options associations sources components elements measures strategies techniques methods sites locations cause etiology aetiology trigger effect indication contraindication role source origin purpose prevention prophylaxis examination exam histology histopathology pathology cytology microscopy urinalysis');
  const CASE =
      /(?:^|[\s-])(?:no|not|without|with|absent|present|presence|absence|lack|any|all|few|fewer|many|more|less|multiple|several|one|two|three|four|five|six|mild|moderate|severe|minimal|significant|persistent|refractory|recurrent|resistant|worsening|ongoing|residual|high|higher|low|lower|average|intermediate|increased|increasing|decreased|decreasing|elevated|reduced|raised|normal|abnormal|positive|negative|early|late|advanced|acute|chronic|poor|good|long|short|large|small|older|younger|rapid|slow|greater|suspected|confirmed|untreated|treated|intact|bland|unremarkable|atypical|unclear|equivocal|asymptomatic|symptomatic)(?=[\s-]|$)|\d/i;
  const PART = set(
      'the other common typical usual main major minor key important classic associated related causative causal affected involved responsible implicated offending underlying primary secondary initial first second third first-line second-line third-line next final definitive intermediate preferred recommended standard alternative additional specific possible potential likely probable frequent rare uncommon most least medical surgical pharmacologic nonpharmacologic supportive conservative empiric preventive maintenance diagnostic therapeutic clinical nonclassic defective deficient target known inheritance');
  const TIMED =
      /^(?:acute|chronic|emergency|urgent|long-term|short-term|inpatient|outpatient|oral|topical|systemic)$/;
  const TREAT = set('treatment treatments therapy therapies management');
  const AFTER =
      /^(?:of (?:choice|action|administration|transmission|entry|origin|inheritance|onset|injury|death|infection)\b|for\b|used\b|involved\b|affected\b)/i;
  const LINKS =
      /\s(?=(?:of|in|for|with|to|at|by|per|from|during|after|before|on|among|between|under|over|versus|required)\s)/i;
  const proves = n => {
    const w = noun(n);
    const m = main(n);
    const h = m.split(LINKS)[0];
    const q = h.replace(/\S+$/, '').trim().toLowerCase();
    const tail = m.slice(h.length).trim();
    if (NEVER.has(w) || LOOSE.test(m) || ORDER.test(m) && h.split(' ')[0].toLowerCase() !== w) return false;
    if (ROLE.has(w)) return !CASE.test(q);
    return q.split(/\s+/).every(x => !x || PART.has(x) || TREAT.has(w) && TIMED.test(x)) &&
        (!tail || TREAT.has(w) || AFTER.test(tail) && !(BE.has(w) && /^for\b/i.test(tail)));
  };
  const THINGS = set(
      'nerve artery vein muscle organ tissue hormone vitamin calcium phosphate phosphorus potassium sodium chloride magnesium bicarbonate glucose protein albumin creatinine urea bun bilirubin iron ferritin transferrin hemoglobin haemoglobin hematocrit lactate ammonia cholesterol triglycerides cortisol aldosterone renin insulin testosterone estrogen progesterone prolactin tsh t3 t4 pth lh fsh acth adh hcg afp na+ k+ ca2+ cl- hco3- mg2+ h+');
  const members = t => {
    const w = noun(t);
    return (MANY.has(w) || SEVERAL.has(w)) && proves(t);
  };
  const MANY = set(
      'features findings symptoms signs manifestations characteristics complications factors causes triggers examples effects uses indications contraindications criteria tests studies options associations conditions organisms pathogens agents drugs medications products sources lesions abnormalities changes interactions precautions mediators measures interventions treatments therapies components elements members types forms variants subtypes sites locations populations functions roles substrates inhibitors inducers receptors hormones genes mutations vitamins foods vectors hosts diseases disorders syndromes infections risks benefits advantages disadvantages strategies techniques methods');
  const OTHER = set(
      'mechanism pathogenesis pathophysiology description comment comments note notes remark remarks function action result results outcome outcomes explanation rationale reason reasons meaning definition interpretation significance implication implications detail details information reference references ref refs link website evidence history monitoring recommendation recommendations goal goals aim aims objective objectives conclusion conclusions classification equation formula example symbol abbreviation unit units total sum difference change state region');
  const FIGURES = set('p or rr hr ci sd se sem df f t z r b β or* χ2 auc n p-value');
  const main = n => n.replace(new RegExp(MARK, 'gu'), '').split(/,\s|:|\s[/=]/)[0].trim();
  const noun = n =>
      (main(n)
           .split(
               /\s(?:of|in|for|with|to|at|by|per|from|during|after|before|on|among|between|under|over|versus|required)\s/i)
               [0]
           .match(/\S+$/)
           ?.[0] ||
       '').toLowerCase();
  const one = w => /(ss|us|is)$/.test(w) ? w : w.replace(/ies$/, 'y').replace(/s$/, '');
  const MEASURED =
      /^(?:serum|urine|urinary|plasma|blood|csf|arterial|venous|free|total|mean) [\p{L}\d+-]*(?:[^s\s]|ss|us|is)$/iu;
  const traits = [BE, BE_WORDS, SHOW, TEST, MANY, OTHER];
  const trait = n => {
    const w = noun(n);
    return traits.some(s => s.has(w) || s.has(one(w))) || MEASURED.test(main(n));
  };
  const figure = n => FIGURES.has(noun(n)) || /^(\d+ ?% ?)?ci\b|\bvalue$/i.test(main(n));
  // a word that makes a clause of its own, unless it stands after "who", "that", "if" ...; an order ("stop
  // the drug"); a beginning or an end that is no thing ("often without pain", "painful")
  const VERB =
      /\b(?:is|are|was|were|has|have|had|may|might|can|cannot|could|should|must|will|would|does|do|did|shows?|occurs?|appears?|remains|becomes?|develops?|requires?|involves?|contains?|includes?|consists?|depends?|indicates?|suggests?|persists?|resolves?|improves?|worsens?|responds?|arises?|varies|vary|tends?|seems?|allows?|prevents?|inhibits?|activates?|stimulates?|binds?|produces|produce(?= (?!(?:and|or|in|on|from|with|at|by|of|is|are|was|were|such|that|which)\b)[A-Za-z\d])|reduces?|affects|begins?|lasts|leads to|leads? to|results? in|presents? with|increases the|decreases the)\b/;
  const BEFORE =
      /\b(?:who|that|which|whose|whom|where|when|if|because|as|than|while|unless|until|once|whether|what|how|to)\b/;
  const clause = t => {
    const m = t.match(VERB);
    return !!m && !BEFORE.test(t.slice(0, m.index));
  };
  const ORDER =
      /^(?:avoid|give|start|stop|use|remove|treat|check|repeat|consider|add|begin|continue|discontinue|increase|decrease|reduce|obtain|perform|administer|monitor|observe|refer|replace|switch|take|apply|order|measure|test|screen|admit|provide|ensure|encourage|maintain|keep|limit|restrict|initiate|withhold|hold|do|try|correct|control|rule|identify|assess|evaluate|confirm|exclude|seek|call|wash|drink|eat|rest|ask|inform|educate|counsel|advise|recommend|select|choose|determine|calculate|place|insert|inject|infuse|titrate|taper|follow|understand|know|learn|see|inhibits|blocks|stimulates|increases|decreases|prevents|causes|binds|activates|relaxes|reduces|produces|converts|cleaves|acts|regulates|controls|carries|transports|stores|releases|secretes|supports|protects|helps|caused|defined|characterized|same|similar)\b(?!-)/i;
  const LOOSE =
      /^(?:initially|almost|nearly|every|each|once|twice|daily|weekly|monthly|yearly|annually|immediately|only|until|often|usually|typically|commonly|generally|frequently|sometimes|occasionally|rarely|always|never|mostly|mainly|not|also|with|without|in|on|at|within|by|from|after|before|during|if|when|for|to|due|because|(?:more|less|most|least) (?:common|likely|frequent|often|severe)(?!\w* \w+ of))(?: |$)/i;
  const QUAL =
      /(?:^| )(?:\w{3,}(?:ic|ous|ful|less|able|ible|ed)|normal|abnormal|high|low|absent|present|common|rare|unknown|unclear|variable|positive|negative|bilateral|unilateral|mild|moderate|severe|acute|chronic|minimal|central|peripheral|proximal|distal|sudden|gradual|intact|warm|cool|cold|dry|moist|pale|soft|firm|hard|tender|mobile|fixed|small|large|early|late|same|different)$/i;
  // "no fever and rash", "loss of hair and rash", "stop the drug and steroids": such a word would turn the
  // points after it as well ("hair loss and rash" does not), so the sentence ends there and the next begins
  // anew; so it does after a point with smaller points, an order or a sentence, unless the table itself
  // writes AND or OR
  const TURNS =
      /\b(?:(?:no|not|without|never|neither|nor|absent|lacks?|lacking|free of|negative for|avoid(?:s|ed|ing)?|stop(?:s|ped|ping)?|discontinu(?:es?|ed|ing)|withdraw(?:s|n|ing)?|withh[eo]ld(?:s|ing)?|remov(?:es?|ed|ing)|restrict(?:s|ing)?|exclud(?:es?|ed|ing)|except|contraindicated)(?=\s+\S)|(?:absence|lack|loss|cessation|withdrawal|removal|restriction|exclusion|avoidance|discontinuation)\s+of)\b/i;
  const full = p => clause(p.t) || ORDER.test(p.t);
  const runs = ps => {
    const out = [[]];
    ps.forEach((p, i) => {
      out.at(-1).push(p);
      if (i < ps.length - 1 && !ps[i + 1].c &&
          (p.sub.length || own(p) || own(ps[i + 1]) || full(p) || full(ps[i + 1]) ||
           /;\s/.test(p.t + ' ' + ps[i + 1].t) || TURNS.test(every([p]).join(' '))))
        out.push([]);
    });
    return out;
  };
  // "Clinical features include a and b. Adult subtype: c and d. Clinical features also include e.": after a
  // sentence of its own the name is said again, or "they" would be the subtype cut twice and more, "They also
  // include ... They also include ..." only tires: then the name, and its points as they stand
  const choppy = rs => rs.length > 2 && !rs.some(r => r.some(p => p.sub.length));
  const again1 = n => [...asides].some(a => low(a) === low(n)) ?
      main(n) :
      n;  // a name said again leaves its parenthesis away
  const inRuns = (ps, lead, again) => {
    const verb = lead.match(/,? (?:include|includes|shows)$/)?.[0] || '';
    const name = lead.slice(0, lead.length - verb.length);
    let begun = false, off = false;
    const rs = runs(ps);
    if (choppy(rs)) return `${cap(name)}. ${rs.map(r => cap(list(r))).join('. ')}`;
    return rs
        .map(r => {
          if (own(r[0])) {
            const t = `${begun ? '' : cap(name) + '. '}${cap(list(r))}`;
            begun = off = true;
            return t;
          }
          const l = !begun ? lead : off ? `${cap(name)} also${verb.replace(',', '')}` : again;
          begun = true;
          off = false;
          return `${l} ${list(r)}`;
        })
        .join('. ');
  };
  const plainList = (ps, name = '') =>
      runs(ps)
          .map(
              (r, i, all) => !i                                                              ? list(r) :
                  own(r[0]) || full(r[0]) || /^also\b/i.test(r[0].t) || i > 1 && choppy(all) ? cap(list(r)) :
                  name && words(name) < 6 && own(all[i - 1][0]) ? `${cap(again1(name))}, also: ${list(r)}` :
                                                                  `Also, ${list(r)}`)
          .join('. ');
  const every = ps => ps.flatMap(p => [p.t, ...every(p.sub)]).filter(Boolean);
  const quality = t => words(t) < 4 && QUAL.test(t);
  const thing = t => !LOOSE.test(t) && !quality(t) && !number(t) && !kindWord(t);
  const isThing = p => !p.t || !p.kind && thing(p.t);
  const COUNTED =
      /^(?:(?:less|more|greater) than(?: or equal to)?|at least|at most|about|approximately|up to|plus or minus)? ?[-−–]?[\d.,]+/;
  // the sentence without its subject ("the dose is 81"), or '' when it is not certain. name: as the page
  // writes it; said: the same with what a footnote adds
  function natural(name, said, ps) {
    if (ps[0] && own(ps[0])) return '';
    const w = noun(name);
    const m = main(name);
    const rest = name.replace(new RegExp(MARK, 'gu'), '').slice(m.length);
    const aside = rest && asides.has(name) && said === low(name) && words(rest) < 7;
    const unit = rest.match(/^,\s*(.+)$/)?.[1];
    const measured = unit && UNIT.test(unit) && words(unit) < 4 && said === low(name);
    const all = every(ps);
    const v = list(ps);
    const broken = runs(ps).length > 1;
    const tops = ps.map(p => p.t).filter(Boolean);
    const sub = ps.some(p => p.sub.length);
    if (/^(?:effect|impact|influence|action|response)s?$/.test(w) && !tops.every(thing)) return '';
    if (!all.length || rest && !measured && !aside ||
        measured &&
            all.some(
                t => /%|\p{L}/u.test(t.replace(
                    /\b(?:less|more|greater|equal|than|at|least|most|about|approximately|to|plus|or|minus|n\/?[ar])\b/gi,
                    ''))) ||
        / (?:and|or) |\//.test(m.replace(/ than or equal to /g, ' than ')) && !MANY.has(w) ||
        /\d$|\b[IVX]+$/.test(m) && !BE.has(w))
      return '';
    if (!proves(name) && !(BE.has(w) && all.every(t => number(t) || COUNTED.test(t) || quality(t))))
      return '';
    if (all.some(
            t => clause(t) || ORDER.test(t) || SIGNS.test(t) ||
                (MANY.has(w) ? /[.:?](\s|$)/ : /[.:;?](\s|$)/).test(t) || words(t) > 24 ||
                /^(?:none|nil|others?|same|n\/?a|not applicable)$|^(?:see|any|all|both|either|neither|each)\b/i
                    .test(t)))
      return '';
    if (THINGS.has(w) && !all.every(t => number(t) || COUNTED.test(t) || quality(t))) return '';
    const n = measured ? low(m) : aside ? said + ',' : said;
    const the = /^(?:the|a|an|no|each|all|any|its|their)\s/i.test(n) ? '' : 'the ';
    const be = BE.has(w) || MEASURED.test(m) && !MANY.has(w);
    if (MANY.has(w))
      return !measured && ps.every(isThing) ? inRuns(ps, `${n} include`, 'They also include') : '';
    if (SHOW.has(w))
      return measured || tops.some(t => number(t) || LOOSE.test(t)) ? '' :
          tops.every(t => quality(t))                               ? broken ? '' : `${n} is ${v}` :
                                        tops.some(t => quality(t)) ? '' :
                                                                     inRuns(ps, `${n} shows`, 'It also shows');
    if (!be && !BE_WORDS.has(w) || !be && all.some(t => number(t) || COUNTED.test(t))) return '';
    if (ps.length > 1 && !be && SEVERAL.has(w))
      return ps.every(isThing) ? inRuns(ps, `${the}${n} includes`, 'It also includes') : '';
    return sub || broken || ps.length > 1 && !tops.every(t => words(t) < 7 && (thing(t) || be)) ?
        '' :
        `${the}${n}${measured ? ` in ${unit}` : ''} is ${v}`;
  }
  // the columns of a row, each with its name and what stands there; neighbors under one name are one
  function columns(r) {
    const cells = [];
    for (const c of r.cells) {
      const p = cells.at(-1);
      p && c.h.length && p.h.join() === c.h.join() ? (p.more = (p.more || []).concat([c.p]), p.raw = null) :
                                                     cells.push({h: c.h, raw: c.raw, p: [...c.p]});
    }
    return cells
        .map(c => ({
               n: and(c.h).replace(/:$/, '').replace(/:\s/g, ', '),
               raw: c.raw?.length === 1 ? c.raw[0] : '',
               p: c.p,
               full: !!c.p[0] && (own(c.p[0]) || pairish(c.p[0])),
               v: [c.p, ...(c.more || [])]
                      .map(ps => plainList(ps, and(c.h).split('\u2063, ').at(-1).replace(/:$/, '')))
                      .filter(Boolean)
                      .join(', ')
             }))
        .filter(c => c.n || c.v)
        .map(c => {
          const k = c.n.lastIndexOf('\u2063, ');
          return k < 0 ? c : {...c, up: c.n.slice(0, k), low: low(c.n.slice(k + 3))};
        });
  }
  // one manner for all rows under the same names, so that the ear knows what comes next: which way it looks,
  // which columns are said as sentences, and whether everything is short
  function manner(rows, heads) {
    const all = rows.flatMap(r => columns(r.heard));
    const way = facing(rows, heads);
    const names = [...new Set(all.map(c => c.raw))];
    const sure = way === 'traits' ? names.filter(n => {
      const c = all.filter(x => x.raw === n && x.v);
      return n && c.length && c.every(x => natural(n, x.n, x.p));
    }) :
                                    [];
    return {
      way,
      bare: new Set(all.map(c => c.n).filter(n => !all.some(c => c.n === n && c.v))),
      sure: new Set(sure.length * 2 >= names.length ? sure : []),
      brief: all.every(c => brief(c, 5))
    };
  }
  const under = (c, n = c.n) => !n ? c.v :
      /\?$/.test(n)                ? `${n} ${c.v}` :
                     c.full ? `${stop(n)} ${cap(c.v)}` :
                              `${n}: ${c.v}`;
  const brief = (c, n) => words(c.v) <= n && !/[,;:.?](\s|$)/.test(c.v) && !/[,;:?]/.test(c.n);
  const stop = t => /[.?!]$/.test(t) ? t : t + '.';
  function sentence(r, by = '', how) {
    if (how) {
      const told = columns(r);
      const full = told.filter(c => c.v);
      const none = told.filter(c => !c.v && (r.label || how.bare.has(c.n))).map(c => c.n);
      const empty = none.length ? [`nothing listed for ${and(none)}`] : [];
      const name =
          `${by && /^([IVX]{1,4}|\d{1,3}\p{L}?|\p{Lu})$/u.test(r.label) ? low(by) + ' ' : ''}${r.label}`
              .replace(/:$/, '');
      const start = name && `For ${name}`;
      const called = r.shared ? start : name;
      if (!full.length) return `${name ? start + ', ' : ''}nothing is listed.`;
      // "Attention: test A, 9; test B, 10. Memory: ...": names in two rows
      if (told.some(c => c.up)) {
        const sets = [];
        for (const c of told) {
          const g = sets.at(-1);
          c.up && g?.up === c.up ? g.of.push(c) : sets.push({up: c.up, of: [c]});
        }
        return [
          called, ...sets.flatMap(({up, of}) => {
            const has = of.filter(c => c.v);
            const no = of.filter(c => !c.v).map(c => c.low || c.n);
            if (!has.length) return `Nothing listed for ${up || and(no)}`;
            if (!up || has.some(c => /[;:]|[.?!]\s/.test(c.v) || words(c.v) > 12))
              return [
                ...has.map(c => cap(under(c, cap(c.n)))),
                ...(no.length ? [`Nothing listed for ${and(of.filter(c => !c.v).map(c => c.n))}`] : [])
              ];
            return `${cap(up)}: ${
                    [...has.map(c => `${c.low}, ${c.v}`),
                     ...(no.length ? [`nothing listed for ${and(no)}`] : [])]
                        .join('; ')}`;
          })
        ].filter(Boolean)
            .map(stop)
            .join(' ');
      }
      const signs = full.length > 1 && full.every(c => SIGNS.test(c.v));
      const figures = full.filter(c => figure(c.raw));
      const of = full.filter(c => !figure(c.raw));
      // "The onset is sudden for type 1 and gradual for type 2", or "Mass, kg: 5 for Venus and 6 for Earth"
      if (how.way === 'things' && !signs && of.length && of.every(c => c.n && brief(c, 8)) &&
          of.reduce((a, c) => a + words(c.v + ' ' + c.n), 0) < 44) {
        const lead = of.map(c => {
          const s = natural(r.raw, r.label, c.p);
          return s && s.slice(0, s.length - c.v.length);
        });
        return `${
            lead[0] && lead.every(x => x === lead[0]) ? lead[0] :
                                                        name && called + (/\?$/.test(name) ? ' ' : ': ')}${
                [and([...of.map(c => `${c.v} for ${c.n}`), ...empty]), ...figures.map(c => `${c.n}, ${c.v}`)]
                    .join('; ')}.`;
      }
      // "For type 4, the defect is ..., and the urine pH is less than 5.5"; longer: "Type 4. The defect is
      // .... Findings include ...."
      if (how.sure.size && !signs) {
        const bits = full.map(c => how.sure.has(c.raw) ? natural(c.raw, c.n, c.p) : '');
        const lead = !name ? '' :
            (bits[0] && words(name) < 10 || r.shared && full.length < 2) && !/[.:;?]/.test(name) ?
                             start + ', ' :
                             stop(called) + ' ';
        const soft = /, $/.test(lead);
        if (bits.every(b => b && !/[,;]|\. | and /.test(b)) && words(bits.join(' ')) <= 44) {
          const t = and([...bits, ...(none.length ? [`nothing is listed for ${and(none)}`] : [])]);
          return `${lead}${soft ? t : cap(t)}.`;
        }
        return lead +
            [...bits.map((b, k) => b || under(full[k])), ...empty]
                .map((t, k) => stop(k || !soft ? cap(t) : t))
                .join(' ');
      }
      if (name && (signs || how.brief))
        return `${name && start + ': '}${
                [...full.map(c => c.n ? `${c.n}, ${c.v}` : c.v), ...empty].join('; ')}.`;
      if (r.shared && full.length < 2 && full[0].n && !/[;:?]/.test(name) && !/\?$/.test(full[0].n))
        return stop(`${start}, ${under(full[0])}`);
      return [called, ...full.map(c => cap(under(c, cap(c.n)))), ...empty.map(cap)]
          .filter(Boolean)
          .map(stop)
          .join(' ');
    }
    const apart = r.cells.map(c => list(c.p)).filter(Boolean);
    if (apart.length > 1)
      return `${r.label ? r.label.replace(/:$/, '') + ': ' : ''}${
          apart.join('; ')}.`;  // columns without names: what stands in two of them is no list
    const all = r.cells.flatMap(c => c.p);
    const name = r.label.replace(/:$/, '');
    const v = plainList(all, name);
    if (!name) return `${v}.`;
    if (!v) return `${name}: nothing is listed.`;
    const alone = () =>
        `${stop(name)} ${all.reduce((a, p) => {
                              p.c && a.length ? a[a.length - 1] += `, ${p.c} ${point(p)}` : a.push(point(p));
                              return a;
                            }, []).map(t => stop(cap(t))).join(' ')}`;
    if (all.length > 1 && all.filter(p => /\S: \S/.test(p.t)).length * 2 >= all.length)
      return alone();  // points that are pairs already ("at least 37 weeks: delivery") stand as sentences of
                       // their own
    const sure = natural(r.raw, name, all);
    if (sure && (all.length < 2 || SHOW.has(noun(r.raw)) || MANY.has(noun(r.raw)))) return sure + '.';
    if (all.length > 1 && all.some(full)) return alone();  // so do points that are sentences
    if (all.length < 2 && !all[0]?.sub.length || words(name) > 8 || /[?.:]$/.test(name) || /\d/.test(name) ||
        DESCRIBES.test(name) || !members(name) || !all.every(p => isThing(p) && !ORDER.test(p.t)))
      return own(all[0]) || pairish(all[0]) ? `${stop(name)} ${cap(v)}.` :
                                              `${name}${name.endsWith('?') ? '' : ':'} ${v}.`;
    const many = several(name);
    return inRuns(
               all, `${name} ${many ? 'include' : 'includes'}`,
               many ? 'They also include' : 'It also includes') +
        '.';
  }

  // a part of a table of one column. Its title was just said, so its points follow as "They include ..."
  // where the last word of the title makes that certain, else "It lists ..."; under a name of its own
  // "Findings include ...", else "Name: ...". Points that are sentences, orders or pairs stand as they are
  function tellPart(
      r, S) {  // [{ text, el, to }]: points in rows of their own that make sentences of their own stay apart
    const ps = r.cells[0].p;
    const name = r.label.replace(/:$/, '');
    const join = a => {
      const t = parts(a);
      return and(t, t.some(x => words(x) > 6));
    };
    const cut = a => {
      const k = Math.ceil(a.length / 8), n = Math.ceil(a.length / k);
      return a.length < 11 || a.some(p => p.c) ?
          [a] :
          Array.from({length: k}, (_, i) => a.slice(i * n, i * n + n)).filter(x => x.length);
    };
    const out = [];
    const put = (text, a) => {
      const el = a[0]?.el, to = a.at(-1)?.el, p = out.at(-1);
      if (p && p.to === el) {
        p.text += ' ' + text;
        p.to = to;
      } else
        out.push({text, el, to});
      return out;
    };
    const chain = (lead, again) => {
      runs(ps).flatMap(cut).forEach(
          (a, i) => put(stop(cap(own(a[0]) ? join(a) : `${i ? again : lead} ${join(a)}`.trim())), a));
      return out;
    };
    if (!ps.length) return name ? [{text: stop(cap(name))}] : [];
    const pairs = ps.length > 1 && ps.filter(p => /\S(?::| [–—-]) \S/.test(p.t)).length * 2 >= ps.length;
    if (pairs || ps.some(full) || ps.some(p => /[.?!]\s/.test(p.t))) {
      if (name) put(stop(cap(name)), ps);
      const own = [];
      for (const p of ps) p.c && own.length ? own.at(-1).push(p) : own.push([p]);
      if (name && own.length) out[0].to = ps[0].el;
      for (const a of own) put(stop(cap(parts(a)[0])), a);
      return out;
    }
    const raw = name ? r.raw : S.name;
    const said = name || low(raw);
    const w = noun(raw);
    const s = raw && (MANY.has(w) || SHOW.has(w) || SEVERAL.has(w)) ? natural(raw, said, ps) : '';
    const at = s.indexOf(said);
    const verb = s && s.slice(at + said.length).match(/^,? (include|includes|shows) /)?.[1];
    const it = verb === 'include' ? 'They' : 'It';
    if (name)
      return /\b(?:includes?|including|are|is)$/.test(name) ? chain(name, 'Also,') :
          verb                                              ? chain(
                     s.slice(at, at + said.length + s.slice(at + said.length).indexOf(verb) + verb.length),
                     `${it} also ${verb}`) :
                                                              chain(name + ':', 'Also,');
    const more = S.begun;
    S.begun = true;
    if (verb && !S.lists) return chain(`${it} ${more ? 'also ' : ''}${verb}`, `${it} also ${verb}`);
    S.lists = true;
    return ps.every(isThing) ? chain(`It ${more ? 'also ' : ''}lists`, 'It also lists') : chain('', 'Also,');
  }

  // a table no rule can tell is read as it stands, row by row: whatever happens in here, the page is read on
  // (one row with a cell missing had silenced a whole page)
  function asItStands(table, after = []) {
    const said = [];
    const put = (cells, el) => {
      const text =
          cells.map(c => lines(c).map(sayCell).filter(Boolean).join(', ')).filter(Boolean).join('; ');
      if (words(text))
        said.push({text: cap(/(?:^|\s)no$/i.test(text) ? text : stop(text)), el, to: undefined, own: 0});
    };
    if (table.caption && seen(table.caption)) put([table.caption], table.caption);
    for (const tr of [...table.rows].filter(seen)) put([...tr.cells], tr);
    for (const t of after)
      if (words(t)) said.push({text: cap(stop(sayCell(t))), el: table, to: undefined, own: 0});
    return said;
  }
  function tellTable(table, after) {
    try {
      return inSentences(table, after);
    } catch (e) {
      console.warn('Smart Read Aloud: this table is read as it stands:', e);
      return asItStands(table, after);
    }
  }
  function inSentences(table, after) {
    const S = shape(table, after);
    if (S.one) {
      S.name =
          sayCell(S.title.replace(new RegExp(MARK, 'gu'), '')
                      .replace(/^(?:table|box|figure|exhibit)\s+[\d.IVX-]+\s*[.:–—-]?\s+(?=\S)/i, ''));
      if (/\([^()]*\)\s*$/.test(S.title)) asides.add(S.name);
    }
    const title = low(sayCell(S.title.replace(new RegExp(MARK, 'gu'), '')));
    const said = [];
    const add = (text, el, to, notes = [], at) => {
      text = neat(text.replace(/\u2063/g, ''));
      if (!words(text)) return;
      text = cap(text);
      said.push(
          {text: [text, ...notes].join(' '), el, to, own: notes.length ? text.split(' ').length : 0, at});
    };
    // The first column is a column like the others, and not the names of the rows, when its points are a list
    // as theirs are, when its name is of one kind with the other names ("low iron | high iron", "type 1 |
    // type 2"), or when a single row stands under the names and nothing in it looks like a name. Then every
    // column is told under its own name
    const heads = S.body.find(r => r.head)?.head;
    const flat = new Set();
    const listed = c => !!c?.querySelector('li');
    const strong = c => !!c && (c.tagName === 'TH' || !!bold(c));
    const kin = h => {
      const hs = h.filter(Boolean).map(x => main(unmarked(x)));
      const cut = hs.map(x => x.replace(/[\s-]+(?:\d+|[IVX]+|\p{Lu})$/u, ''));
      return hs.length > 1 && !h.some(x => /\u2063/.test(x)) && hs.every(x => words(x) > 1) &&
          new Set(cut.map(noun)).size < 2 && new Set(hs).size > 1;
    };
    for (const h of new Set(S.body.map(r => r.head).filter(Boolean))) {
      const mine = S.body.filter(r => r.head === h);
      const rs = mine.filter(r => !r.shared);
      const loud = rs.filter(r => !r.silent);
      const firstOf = r => r.own?.values?.().next().value;
      const col = r => ({h: [h[0]], p: r.label ? points(firstOf(r)) : [], cell: firstOf(r)});
      if (!h[0] || !rs.length || !rs.every(firstOf)) continue;
      const lists = h.length === 2 && rs.length > 1 && several(h[0]) && several(h[1]) &&
          rs.every(r => r.cells.length < 2) &&
          (rs.some(r => !r.label) || loud.some(r => !r.cells[0]?.p.length) || trait(h[0]) && trait(h[1]));
      if (lists) {
        const at = S.body.indexOf(rs[0]);
        const all = {
          el: rs[0].el.parentElement,
          label: '',
          head: h,
          own: new Set(mine.flatMap(r => [...r.own])),
          cells: [
            {h: [h[0]], p: rs.flatMap(r => col(r).p)},
            {h: [h[1]], p: mine.flatMap(r => r.cells.flatMap(c => c.p))}
          ]
        };
        S.body = S.body.filter(r => r.head !== h);
        S.body.splice(at, 0, all);
        flat.add(h);
        if (h === heads) S.by = '';
        continue;
      }
      const rest = r => r.cells.map(c => c.cell);
      const alike = loud.filter(r => listed(firstOf(r)) && rest(r).some(listed)).length * 2 > loud.length;
      const lonely = h === heads && rs.length < 2 && !listed(firstOf(rs[0])) && !rest(rs[0]).some(listed) &&
          !(strong(firstOf(rs[0])) && !rest(rs[0]).every(strong)) && !trait(rs[0].label) &&
          !FEATURE.test(one(noun(h[0])));
      if (alike || lonely || kin(h) || rs.reduce((a, r) => a + words(r.label), 0) / rs.length > 9 ||
          rs.every(r => points(firstOf(r)).length > 1 && whole(firstOf(r)).length > 1)) {
        flat.add(h);
        if (h === heads) S.by = '';
        for (const r of S.body.slice(S.body.indexOf(rs[0]))) {
          const c = r.line && !r.head && [...r.el.cells].find(c => tidy(c.textContent));
          if (c && r.el.cells.length > 1)
            Object.assign(r, {
              line: undefined,
              label: '',
              head: h,
              own: new Set([c]),
              cells: [{h: [h[0]], p: points(c), cell: c}]
            });
        }
        for (const r of rs) {
          r.cells.unshift(col(r));
          r.label = '';
          if (r.silent) r.gone = r.silent = false;
        }
        for (const r of mine)
          if (r.shared) r.own = new Set(r.cells.map(c => c.cell));
      }
    }
    // the ear cannot look ahead: the opening says what is compared, and by what. The name over the first
    // column belongs there too when it stands over the names of the columns ("by cause, comparing a, b, and
    // c")
    const groups =
        heads && !flat.has(heads) && facing(S.body.filter(r => r.head === heads), heads) === 'things' ?
        [...new Set(heads.slice(1).filter(h => h && !figure(h)))] :
        [];
    const named1 = groups.length > 1 &&
        groups.every(
            h => new RegExp(`(?<![\\p{L}\\d])${esc(low(sayCell(unmarked(h))))}(?![\\p{L}\\d])`, 'iu')
                     .test(title));
    const both = groups.length > 1 && groups.length < 6 && !named1 && !groups.some(h => /\u2063/.test(h));
    const at = S.title ? notesAt(S.title, S).map(m => ({
                                                   ...m,
                                                   ...thingAt(S.title, m.a, m.b),
                                                   whole: !/\S/.test(unmarked(S.title.slice(m.b)))
                                                 })) :
                         [];
    // a short form that stands in the title is explained right after it; one whose words the title spells out
    // is told with them: "slow blue light, or SBL, in schools"
    const told = [...S.short].filter(([k]) => formOf(k).test(title));
    let named = title;
    for (const [k, x] of S.short) {
      const full = low(sayCell(x.text));
      const spelled = new RegExp(`(?<![\\p{L}\\d])${esc(full)}(s?)(?![\\p{L}\\d])`, 'iu');
      if (words(full) > 1 && !told.some(([t]) => t === k) && spelled.test(named)) {
        named = named.replace(spelled, (m, more) => `${m}, or ${k}${more && !/s$/.test(k) ? 's' : ''},`);
        x.said = x.twice = true;
      }
    }
    for (const [, x] of told) x.said = true;
    const corner = S.by && heads ? ready({label: '', cells: [{h: [heads[0]], p: []}]}, S) : null;
    const met = both ? ready({label: '', cells: groups.map(h => ({h: [h], p: []}))}, S) : null;
    const top = [...new Set(at.map(m => m.k))].map(
        k => noteOn(k, at.filter(m => m.k === k).map(m => m.whole || !m.name ? 'this table' : m.name), S));
    // a title that names the table itself: "with an overview of ...", "showing ...", "of ..."
    const own = named.replace(/^(?:(?:an?|the) )?table (?=(?:of|on|showing|with|listing|summarizing)\b)/, '');
    const article = /^(?:an?|the) /.test(own) ? '' : /^[aeiou]/.test(own) ? 'an ' : 'a ';
    const lead = !own                           ? '' :
        own !== named || /^showing\b/.test(own) ? ' ' :
        /^(?:(?:an?|the) )?(?:\p{L}+ )?(?:overview|summary|comparison|list|listing|compilation|classification|review|breakdown|timeline|outline|glossary|collection) (?:of|on|over|for|between)\b/u
            .test(own) ?
                                                  ' with ' + article :
                                                  ' on ';
    add(`Here is a table${lead}${own}${S.by ? `, by ${corner?.cells[0].h[0] || low(S.by)}` : ''}${
            met ? `, comparing ${and(met.cells.map(c => c.h[0]))}` : ''}.`,
        S.titleEl || S.rows[0], undefined, [
          ...(told.length ? [told.map(([k, x]) => `${k} means ${low(sayCell(x.text))}`).join('; ') + '.'] :
                            []),
          ...top, ...(corner?.late || []), ...(met?.late || [])
        ]);
    if (corner) S.told.delete(heads[0]);
    S.things = new Set([...new Set(S.body.map(r => r.head).filter(Boolean))].filter(h => {
      const way = facing(S.body.filter(r => r.head === h), h);
      return way === 'things' || way !== 'traits' && !h[0] && !h.slice(1).some(x => x && trait(x));
    }));
    for (const r of S.body)
      if (!r.gone) r.heard = ready(r, S);
    const how = new Map([...new Set(S.body.map(r => r.head).filter(Boolean))].map(
        h => [h, manner(S.body.filter(r => r.head === h && !r.gone), h)]));
    for (const r of S.body) {
      if (r.gone) continue;
      const x = r.heard;
      if (r.line) {
        add(x.label.replace(/\.$/, '') + '.', r.el, undefined, x.late);
        continue;
      }
      if (S.one) {
        const got = tellPart(x, S), t = got.map(g => g.text).join(' ');
        if (r.own.size && lacking(r.own, t).length)
          got.splice(0, got.length, {
            text: `${r.label ? r.label.replace(/:$/, '') + ': ' : ''}${
                and(r.cells[0]
                        .p.flatMap(all => [all.text, ...all.sub.map(q => q.text)])
                        .map(t => low(sayCell(t.replace(new RegExp(MARK, 'gu'), '')))))}.`
          });
        for (const g of got) add(g.text, g.el || r.el, g.to || r.to, g === got.at(-1) ? x.late : []);
        continue;
      }
      let text = sentence(x, words(S.by) < 4 ? S.by : '', how.get(r.head));
      if (lacking(r.own, text).length)
        text = `${r.label ? unmarked(r.label) + ': ' : ''}${
            and(r.cells.flatMap(c => lines(c.cell))
                    .map(t => low(sayCell(t.replace(new RegExp(MARK, 'gu'), '')))))}.`;
      add(text, r.el, r.to, x.late, r.at);
    }
    const last = S.rows.at(-1);
    for (const [k, n] of S.notes)
      if (!n.said) add(`A note: ${explained(low(sayCell(n.text)), S)}.`, last);
    const left = [...S.short].filter(([, s]) => !s.said);
    if (left.length) add(left.map(([k, s]) => `${k} means ${low(sayCell(s.text))}`).join('; ') + '.', last);
    for (const t of S.loose) add(sayCell(t) + '.', last);
    // whatever is still unsaid is said now, as it stands: no word of a table is ever lost
    said.credit = [...S.counted].join(' ') + ' ' +
        [...S.short].filter(([, s]) => s.said).map(([k, s]) => s.twice ? `${k} ${s.text}` : k).join(' ');
    const all = [...new Set(cellsOf(table))]
                    .flatMap(c => lines(c).map(t => ({t, el: c.closest('tr') || c, w: bag(t)})))
                    .filter(l => l.w.length);
    for (let n = 0; n < 40; n++) {
      const lost = missing(table, said);
      if (!lost.length) break;
      let best = null, top = 0;
      for (const l of all) {
        const left = [...lost];
        const k = l.w.filter(w => {
                       const i = left.indexOf(w);
                       if (i >= 0) left.splice(i, 1);
                       return i >= 0;
                     })
                      .length /
            l.w.length;
        if (k > top) {
          top = k;
          best = l;
        }
      }
      if (!best) break;
      add(sayCell(best.t.replace(new RegExp(`^${MARK}\\s*`, 'u'), '')) + '.', best.el);
    }
    return said;
  }

  // ---- what stands around a text is left out only when the page itself shows what it is. In doubt it is
  // read: a lost point is worse than a word too many
  const HEAD = 'h1,h2,h3,h4,h5,h6';
  const linked = n => [...n.querySelectorAll('a[href]')].reduce((a, x) => a + tidy(x.textContent).length, 0) /
      (tidy(n.textContent).length || 1);
  // does a longer text stand to the left or right of r, at the same height?
  const flanked = r => {
    const a = r.getBoundingClientRect();
    return [...r.parentElement.children].some(s => {
      if (s === r || s.textContent.trim().length < 200 || !seen(s)) return false;
      const b = s.getBoundingClientRect();
      return (b.right <= a.left + 4 || b.left >= a.right - 4) &&
          Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > .5 * Math.min(a.height, b.height);
    });
  };
  // a box called aside is read when it stands in the text and says something of its own (a note, key points,
  // a quotation). Not when it stands beside the text, holds links or a form, is only a label, or shows a line
  // of the text once more
  function apart(n) {
    if (n.tagName !== 'ASIDE') return false;
    const t = tidy(n.innerText), y = getComputedStyle(n);
    if (y.float !== 'none' || /absolute|fixed|sticky/.test(y.position) ||
        n.querySelector('form,input,select,textarea') || linked(n) > .4 || words(t) < 2 || LABEL.test(t) ||
        flanked(n))
      return true;
    const q = key((n.querySelector('blockquote') || n).textContent);
    const all = key((n.parentElement.closest('article,main,[role=main]') || document.body).textContent);
    return q.length > 20 && all.split(q).length > 2;
  }
  // a button whose words belong to the text: a title (in a heading, or it opens and closes a part under it;
  // read, open or closed), or a word in the middle of a sentence that explains itself on a click
  const titled = n => n.matches('button,[role=button]') && !n.hasAttribute('aria-haspopup') &&
      words(n.textContent) > 0 && !LABEL.test(tidy(n.textContent)) &&
      (!!n.closest(HEAD) || n.hasAttribute('aria-expanded') && n.hasAttribute('aria-controls') ||
       inline(n) && n.nextSibling?.nodeType === 3 && /^\s*[\p{L}\p{N}.,;:)!?]/u.test(n.nextSibling.data) &&
           words(n.parentElement.textContent) > words(n.textContent) + 3) &&
      !n.closest('nav,form,footer,[role=navigation],[role=toolbar],[role=menu],[role=tablist]');
  const skipped = n => n.matches(SKIP) && !titled(n);
  // the small link beside a heading that cannot be selected or leads to this same heading ("[edit]", "#")
  function control(n) {
    if (!inline(n)) return false;
    const as = n.matches('a[href]') ? [n] : [...n.querySelectorAll('a[href]')];
    const t = n.textContent;
    if (! as.length || words(t) > 4 || words(t) !== as.reduce((k, a) => k + words(a.textContent), 0))
      return false;
    const up = n.closest(HEAD);
    const h = up || (n.previousElementSibling?.matches(HEAD) ? n.previousElementSibling : null);
    if (!h || h === n || up && tidy(h.textContent).length <= tidy(t).length) return false;
    return getComputedStyle(n).userSelect === 'none' &&
        getComputedStyle(h).userSelect !==
            'none' || as.every(a => a.hash && a.pathname === location.pathname && [
                          h.id, h.parentElement.id, h.closest('section')?.id
                        ].includes(a.hash.slice(1)));
  }
  const LABEL =
      /^(shares?|share this( page| article)?|save|print( this page)?|e-?mail|tweet|copy link|download:?|advertis(ement|ing)|sponsor(ed)?( content| message)?|subscribe|learn more|shop now|sign (in|up)|log in|(keep|continue) reading:?|read more|enlarge( image)?|(larger|original) image|back to top|was this (page|article) helpful\??)$/i;
  // left out: buttons by their whole text; links and list points that a "Download" or "Keep reading"
  // announces, numbers beside "Shares"; rows of links after a finished sentence; a list of contents whose
  // lines are headings that are read further down, unless a sentence with a colon leads to it. Under a
  // heading, after a colon or after an unfinished line, links may be the points of the text; a link and the
  // text after it in one box of their own stay together
  const LEADS = /^(download|(keep|continue) reading):?$/i;
  const SHARES = /^shares?$/i;
  const CONTENTS =
      /^((table of |page )?contents|on this page|in this (article|section|topic|guide|page)|jump to|sections|topics|overview)\b.{0,12}$/i;
  function furniture(bs, first, root) {
    const small = b => tidy(b.el.textContent).length < 160;
    const free = b => !b.el.closest('li,p,td,th,dd,dt,blockquote,figcaption,' + HEAD);
    const contents = b => {
      if (b.link <= .9 || words(b.text) > 15) return false;
      const a = b.map[0][0].parentElement.closest('a[href]');
      if (!a?.hash || a.pathname !== location.pathname) return false;
      let id = a.hash.slice(1);
      try {
        id = decodeURIComponent(id);
      } catch {
      }
      const t = document.getElementById(id) || document.getElementsByName(id)[0];
      const h = t &&
          (t.closest(HEAD) || t.querySelector(HEAD) ||
           (t.nextElementSibling?.matches(HEAD) ? t.nextElementSibling : null));
      const k = x => key(x).replace(/^\d+/, '');
      return !!h && root.contains(h) && !h.closest(SKIP) && seen(h) &&
          !!(b.el.compareDocumentPosition(h) & 4) && k(b.text) !== '' && k(h.textContent).includes(k(b.text));
    };
    const kind = bs.map(
        b => b === first || b.kind !== 'text' ? '' :
            contents(b)                       ? 'c' :
            !free(b) ? b.el.closest('li') && (b.link > .9 && words(b.text) < 8 || LABEL.test(b.text)) ? 'i' :
                                                                                                        '' :
            LABEL.test(b.text)                                            ? 'l' :
            !/\p{L}/u.test(b.text) && words(b.text) < 4                   ? 'n' :
            b.link > .9 && words(b.text) <= 15 && !/[.!?:]$/.test(b.text) ? 'a' :
                                                                            '');
    const gone = kind.map(k => k === 'c' || k === 'l');
    for (let i = 0; i < bs.length; i++) {
      if (!kind[i]) continue;
      let j = i, lead = null, share = false;
      while (kind[j + 1]) j++;
      const row = [...Array(j - i + 1)].map((_, n) => i + n);
      const links = row.filter(n => kind[n] === 'a').length;
      const before = bs[i - 1];
      const after = bs[j + 1];
      const ended = !before || before.kind === 'table' ||
          !before.el.closest(HEAD) && /[.!?]["”’)\]]*$/.test(before.text);
      const box = after?.kind === 'text' && !after.el.closest(HEAD) && (() => {
                    let c = bs[j].el;
                    while (c && !c.contains(after.el)) c = c.parentElement;
                    return !!c && !(before ? c.contains(before.el) : c === root);
                  })();
      for (const n of row) {
        const b = bs[n];
        if (kind[n] === 'l') {
          lead = LEADS.test(b.text) || SHARES.test(b.text) ? b : null;
          share ||= SHARES.test(b.text);
        } else if (kind[n] === 'a')
          gone[n] =
              !(box && n === j) && (!!lead && LEADS.test(lead.text) || links > 1 && !box && (ended || share));
        else if (kind[n] === 'i')
          gone[n] = !!lead && small(lead) && lead.el.contains(b.el);
      }
      if (before && /:\s*$/.test(before.text) && !CONTENTS.test(before.text))
        for (const n of row)
          if (kind[n] === 'c') gone[n] = false;
      if (share)
        for (const r of [row, [...row].reverse()]) {
          let on = false;
          for (const n of r) {
            if (kind[n] !== 'n')
              on = SHARES.test(bs[n].text);
            else if (on)
              gone[n] = true;
          }
        }
      i = j;
    }
    return bs.filter((b, n) => !gone[n]);
  }

  // lists of sources are left out: from their title to the next title of the same rank, when most of what
  // follows looks like a source. A sentence of plain text among them is read, and so is a table that is none;
  // a click into the list reads it
  const SOURCES =
      /^(\d+\.? )?(\p{L}+ )?(references?|sources|bibliography|works cited|literature( cited)?|citations)( and notes| cited| list)?[.:]?$/iu;
  const SIGNS_OF = /\b(1[89]|20)\d\d\b|\bdoi\b|https?:|\bwww\.|\bet al\b|\bpmid\b|\bisbn\b/i;
  const rank = b => +((b.map?.[0]?.[0].parentElement || b.el).closest(HEAD)?.tagName[1] || 0);
  const source = b => SIGNS_OF.test(b.text) || b.link > .5;
  function unsourced(bs, first) {
    let on = false, r = 0;
    return bs.filter((b, i) => {
      const k = b.kind === 'text' ? rank(b) : 0;
      if (on && k && (!r || k <= r)) on = false;
      if (!on && b !== first && b.kind === 'text' && SOURCES.test(b.text)) {
        const next = [];
        for (const x of bs.slice(i + 1, i + 9)) {
          const q = x.kind === 'text' ? rank(x) : 0;
          if (q && (!k || q <= k)) break;
          if (!q) next.push(x);
        }
        if (next.length && next.filter(source).length * 2 > next.length) {
          on = true;
          r = k;
          return false;
        }
      }
      if (!on) return true;
      if (b.kind === 'table')
        return [...b.el.rows].filter(x => SIGNS_OF.test(x.textContent)).length * 2 < b.el.rows.length;
      return !k && !source(b) && !b.el.closest('li') && words(b.text) > 14;
    });
  }
  // the number of a source in a sentence, "[12]" or "(1, 2)": a link into this page that holds only digits;
  // without a link only one number in square brackets after a word (two may be a range of values)
  function uncited(text, map) {
    const src = i => {
      const a = map[i]?.[0].parentElement?.closest('a[href*="#"]');
      return !!a && a.pathname === location.pathname &&
          /^[[(]?\d+[a-z]?(\s?[,–-]\s?\d+)*[\])]?$/.test(a.textContent.trim());
    };
    for (const m of [...text.matchAll(/ ?[[(]\d{1,3}[a-z]?(?:\s?[,;–-]\s?\d{1,3}[a-z]?)*[\])]/g)]
             .reverse()) {
      const d = [...m[0].matchAll(/\d+/g)].map(x => m.index + x.index);
      if (d.every(src) || d.length > 2 && d.filter(src).length * 2 >= d.length ||
          /^ ?\[\d+\]$/.test(m[0]) && /[\p{L}][.,;:)”"’]?$/u.test(text.slice(0, m.index))) {
        text = text.slice(0, m.index) + text.slice(m.index + m[0].length);
        map.splice(m.index, m[0].length);
      }
    }
    return text;
  }

  // ---- paragraphs: the text nodes of each, whatever inline marks other extensions put into them
  function blocks(root, start) {
    const out = [];
    let run = [];
    const flush = el => {
      if (run.length) {
        const b = build(run, el);
        if (b.text) out.push(b);
      }
      run = [];
    };
    const walk = el => {
      let br = 0;
      for (const n of el.childNodes) {
        if (n.nodeType === 3) {
          if (n.data.trim()) br = 0;
          run.push(n);
          continue;
        }
        if (n.nodeType !== 1) continue;
        if (n.tagName === 'BR') {
          run.push(' ');
          if (++br > 1) flush(el);
          continue;
        }
        if ((skipped(n) || control(n) || apart(n)) && !(start && n.contains(start)) || !seen(n)) continue;
        br = 0;
        if (n.tagName === 'TABLE' && isData(n)) {
          flush(el);
          out.push({kind: 'table', el: n, text: tidy(n.innerText)});
          continue;
        }
        if (inline(n) && !n.querySelector('p,div,ul,ol,table,h1,h2,h3,h4')) {
          walkInline(n);
          continue;
        }
        flush(el);
        walk(n);
        flush(n);
      }
    };
    const walkInline = el => {
      const own = el.tagName === 'LI' || !inline(el);
      if (own) run.push(' ');
      for (const n of el.childNodes)
        n.nodeType === 3 ? run.push(n) :
                           n.nodeType === 1 &&
                (n.tagName === 'BR' ? run.push(' ') : !skipped(n) && !control(n) && seen(n) && walkInline(n));
      if (own) run.push(' ');
    };  // a box of its own inside a line: a space on both sides
    if (root.tagName === 'TABLE' && isData(root))
      return [{kind: 'table', el: root, text: tidy(root.innerText)}];
    walk(root);
    flush(root);
    return out;
  }
  function build(run, el) {
    let text = '';
    const map = [];
    let link = 0;
    for (const n of run) {
      const s = n === ' ' ? ' ' : n.data;
      const inLink = n !== ' ' && n.parentElement?.closest('a[href]');
      if (n !== ' ' && /^\s*[-−–]?\d+\s*$/.test(s) && !inLink && high(n.parentElement) &&
          /\d$/.test(text)) {
        if (/^\s*\d{1,2}\s*$/.test(s) && !BASE.test(text)) continue;
        text += '^';
        map.push([n, 0]);
      }
      for (let i = 0; i < s.length; i++) {
        const sp = /[\s\u00a0\u200b]/.test(s[i]);
        if (sp && (!text || text.endsWith(' '))) continue;
        text += sp ? ' ' : s[i];
        map.push(n === ' ' ? map.at(-1) : [n, i]);
        if (inLink && !sp) link++;
      }
    }
    if (text.endsWith(' ')) {
      text = text.slice(0, -1);
      map.pop();
    }
    if (!el.closest('td,th')) text = uncited(text, map);
    return {kind: 'text', el, text, map, link: text ? link / text.replace(/ /g, '').length : 0};
  }
  const SHORT = /(?:^|[\s(])(?:Dr|Mr|Mrs|Ms|Prof|St|vs|Fig|No|approx|etc|al|eg|ie|e\.g|i\.e|cf|U\.S)\.\s*$/i;
  const PLACE = /(?:^|[\s(,;])(?:pp?|[Vv]ols?|ch|chap|Figs|Eqs?|Nos|trans|Jr|Sr|spp?)\.\s*$/;
  const FIRST = /^\s*(?:\p{L}|\d{1,3}|[ivx]{1,4})[.)]\s*$/u;
  const INITIAL = /(?:^|[\s(\["“])(?:\p{Lu}\.|(\p{Lu}\p{Ll}+))\s+\p{Lu}\.\s*$/u;
  const OPENS =
      /^\s*[“"‘(]?(?:The|An?|In|Its?|This|That|These|Those|They|There|He|She|We|You|If|When|While|What|How|Why|Who|However|But|And|Or|So|For|As|At|On|To|By|From|With|Because|Although|After|Before|Since|During|Some|Most|Many|Both|Each|All|Other|One|Two|No|Not|Patients|Treatment|Symptoms|Diagnosis)\b/;
  const cutter = new Intl.Segmenter('en', {granularity: 'sentence'});
  // "George W." is a name with its initial, "Vitamin K." is not: a word that the page also writes in small
  // letters is no name
  let small = null;
  const named = raw => {
    const m = raw.match(INITIAL);
    if (!m) return false;
    if (!m[1]) return true;
    small ||= new Set(document.body.textContent.match(/(?<!\p{L})\p{Ll}{2,}(?!\p{L})/gu));
    return !small.has(m[1].toLowerCase());
  };
  function sentences(b) {
    const out = [];
    for (const {segment, index} of cutter.segment(b.text)) {
      const p = out.at(-1);
      if (p &&
          (SHORT.test(p.raw) || PLACE.test(p.raw) && /^\s*[\d(]/.test(segment) ||
           !p.at && FIRST.test(p.raw) ||
           named(p.raw) && /^\s*\p{Lu}/u.test(segment) && !OPENS.test(segment) ||
           /^\s*\p{Lu}\.\s*$/u.test(segment) && /(?:^|[\s(])\p{Lu}\.\s*$/u.test(p.raw) ||
           /^\s*[\p{Ll}(]/u.test(segment) && !/[.!?:]\s*$/.test(p.raw) || words(segment) === 0))
        p.raw += segment;
      else
        out.push({raw: segment, at: index});
    }
    return out
        .map(s => {
          const a = s.at, z = a + s.raw.trimEnd().length - 1, r = new Range();
          r.setStart(...b.map[a]);
          r.setEnd(b.map[z][0], b.map[z][1] + 1);
          const text = tidy(inFull(say(unmark(s.raw)))), raw = s.raw.trim();
          return {
            text,
            raw,
            range: r,
            spots: spots(text, raw, b.map.slice(a, z + 1)),
            asides: bracketed(text, raw)
          };
        })
        .filter(s => words(s.text));
  }

  // ---- how far the reading goes: the column, scroll area or article the click is in
  function region(el) {
    let r = el;
    while (r.parentElement && r !== document.body) {
      if (r.matches('article,main,[role=main],[role=article],dialog,[role=dialog]')) break;
      if (/(auto|scroll)/.test(getComputedStyle(r).overflowY) && r.scrollHeight > r.clientHeight + 8) break;
      if (flanked(r)) break;
      r = r.parentElement;
    }
    return r;
  }
  // links, credits and tag rows after the last paragraph are no part of the text
  function trim(bs, keep = 0) {  // keep: what stood above a list of sources is no end of the page
    const linky = b => b.kind === 'text' && b.link > .9 && words(b.text) <= 15;
    const heading = b => /^H[1-6]$/.test(b.el.tagName) ||
        (b.kind === 'text' && b.map.length && getComputedStyle(b.map[0][0].parentElement).fontWeight >= 600 &&
         !/[.!?:]$/.test(b.text));
    const cited = () => {
      let k = bs.length - 1;
      while (k > keep && bs[k].kind === 'text' && bs[k].link > .9) k--;
      return k < bs.length - 1 && bs[k].kind === 'text' && SOURCES.test(bs[k].text);
    };  // a link under "References" is a source, however long its title is
    let junk = false;
    while (bs.length > keep) {
      const b = bs.at(-1);
      if (RIGHTS.test(b.text) && words(b.text) < 40 || linky(b) || cited())
        junk = true;
      else if (!(heading(b) ||
                 junk && b.kind === 'text' && b.el.tagName !== 'LI' && words(b.text) < 8 &&
                     !/[.!?:]$/.test(b.text)))
        break;
      bs.pop();
    }
    return bs;
  }
  const blockAt = el => {
    const t = el.closest('table');
    if (t && isData(t)) return t;
    while (el.parentElement && inline(el)) el = el.parentElement;
    return el;
  };
  const top = () => {
    const all = [...document.querySelectorAll('article,main,[role=main]')].filter(seen);
    let best = all.sort((a, b) => b.innerText.length - a.innerText.length)[0];
    if (best) return best;
    // no main text is marked: the column that holds the most running text (one long line in a footer is none)
    const ps = [...document.querySelectorAll('p')].filter(seen);
    const at = new Map();
    const sum = new Map();
    for (const p of ps) {
      if (p.closest('nav,footer,aside,[role=navigation],[role=contentinfo]')) continue;
      const own =
          words(p.innerText) - [...p.querySelectorAll('a')].reduce((n, a) => n + words(a.innerText), 0);
      if (own < 8) continue;
      const up = p.parentElement;
      if (!at.has(up)) at.set(up, region(up));
      sum.set(at.get(up), (sum.get(at.get(up)) || 0) + own);
    }
    const most = [...sum].sort((a, b) => b[1] - a[1])[0];
    if (most) return most[0];
    const p = ps.sort((a, b) => b.textContent.length - a.textContent.length)[0];
    return p ? region(p) : document.body;
  };

  function inRow({text, el, to, own, at}) {
    const all = text.split(' '), more = own ? all.length - own : 0;
    if (more) text = all.slice(0, own).join(' ');
    let raw = '';
    const map = [], els = [el];
    while (to && els.at(-1) !== to && els.at(-1).nextElementSibling) els.push(els.at(-1).nextElementSibling);
    for (const b of (at || els).flatMap(
             e => blocks(e, e))) /* at: the cells a sentence about several rows comes from */
      if (b.map) {
        if (raw) {
          raw += ' ';
          map.push(null);
        }
        raw += b.text;
        map.push(...b.map);
      }
    return {spots: [...spots(text, raw, map), ...Array(more).fill(null)], asides: bracketed(text, raw)};
  }

  // everything that will be said from this element on: [{ text, range }], with the problems found by the
  // checks
  function from(el, {whole = false, title = false, all = false} = {}) {
    small = null;
    const root = whole ? el : region(el);
    let bs = blocks(root, el);
    const i = whole ?
        0 :
        bs.findIndex(b => b.el === el || el.contains(b.el) || (b.map && el.contains(b.map[0][0])));
    bs = bs.slice(Math.max(0, i));
    if (title) {
      const p = bs.findIndex(b => b.kind === 'text' && words(b.text) > 19);
      const h = bs.slice(0, p + 1).findLastIndex(b => b.map?.[0][0].parentElement.closest('h1'));
      bs = bs.slice(Math.max(0, h));
      if (!root.querySelector('h1')) {
        const t = [...document.querySelectorAll('h1')]
                      .filter(x => seen(x) && words(x.innerText) && x.compareDocumentPosition(root) & 4)
                      .at(-1);
        if (t) bs.unshift(...blocks(t, t));
      }
    }
    if (!all) {
      const first = whole ? null : bs[0];
      const f = furniture(bs, first, root);
      const u = unsourced(f, first);
      const left = new Set(u);
      let keep = 0, n = 0;
      for (const b of f) left.has(b) ? n++ : keep = n;
      bs = trim(u, keep);
    }
    const said = [], problems = [];
    for (let i = 0; i < bs.length; i++) {
      const b = bs[i];
      if (b.kind === 'text') {
        const k = b.text.match(/^\s*([*†‡§¶]+)\s*\S/u)?.[1];
        const ss = sentences(b).map((s, k) => ({...s, para: !k}));
        const at = k ? said.findIndex(
                           s => !s.table && !s.note && s.raw &&
                               new RegExp(`\\S${esc(k)}(?![\\p{L}\\p{N}*†‡§¶])`, 'u').test(s.raw)) :
                       -1;
        if (at < 0 || !ss.length) {
          said.push(...ss);
          continue;
        }
        ss.forEach((s, n) => {
          s.note = true;
          s.para = false;
          if (!n) {
            s.text = 'A note on this: ' + s.text;
            s.spots = [null, null, null, null, ...s.spots];
            s.asides = s.asides.map(x => x.map(n => n + 4));
          }
        });
        said.splice(at + 1, 0, ...ss);
        continue;
      }
      const after = [];
      for (let j = i + 1, gap = 0, between = '';
           bs[j]?.kind === 'text' && gap < 4 && after.length < 12 && !bs[j].el.closest(HEAD);) {
        const line = plainly(bs[j].el);
        if (belongs(line, b.el, between)) {
          after.push(line);
          bs.splice(j, 1);
        } else {
          between += ' ' + line;
          gap++;
          j++;
        }
      }
      const t = tellTable(b.el, after) /* "Values are means" may stand between a table and its footnotes: it
                                          is read as the text it is */
          ;
      const lost = missing(b.el, t);
      if (lost.length) problems.push({table: b.text.slice(0, 60), lost});
      said.push(...t.map((s, k) => {
        const range = new Range();
        range.selectNodeContents(s.el);
        if (s.to) range.setEnd(s.to, s.to.childNodes.length);
        return {text: s.text, range, table: true, para: !k, ...inRow(s)};
      }));
    }
    return {said, problems, root};
  }
  function selection() {
    const s = getSelection();
    if (!s.rangeCount || s.isCollapsed) return null;
    const r = s.getRangeAt(0);
    const root = r.commonAncestorContainer.nodeType === 1 ? r.commonAncestorContainer :
                                                            r.commonAncestorContainer.parentElement;
    const table = root.closest('table');
    if (table && isData(table)) return from(table);
    const said = [];
    for (const b of blocks(root, root)) {
      if (b.kind === 'table') {
        if (r.intersectsNode(b.el)) said.push(...from(b.el).said);
        continue;
      }
      const k =
          b.map.map(([n, i]) => r.comparePoint(n, i) === 0 && !(n === r.endContainer && i >= r.endOffset));
      const a = k.indexOf(true);
      const z = k.lastIndexOf(true);
      if (a < 0) continue;
      said.push(...sentences({...b, text: b.text.slice(a, z + 1), map: b.map.slice(a, z + 1)})
                    .map((s, j) => ({...s, para: !j})));
    }
    return {said, problems: [], root};
  }
  return {shape, from, selection, blockAt, top, region, tellTable, missing, isData, words, say, pair};
})();
