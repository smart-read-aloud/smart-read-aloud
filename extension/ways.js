// Which way is this word said here? "The patient presents" - "birthday presents".
// way(words, i): words = the tokens of one sentence as they stand on the page, i = the word in question.
// Answers the sounds in misaki's signs, or undefined when the word has one way only (then the word list
// decides).
//
// How: 1. LITTLE: a few small words, by rule.  2. MEANING: words whose ways differ by meaning (lead, tear
// ...), by rule and cue words.
//      3. all others: a small trained model (weights in data.js) says whether the word is a noun, a verb ...
//      here,
//         and the table WAYS (data.js, from misaki's word list) says how it sounds then.
import {WAYS, KINDS, WEIGHTS, ENDS} from './lib/kokoro/ways-data.js';

// ---------- the table: word -> { '': sounds otherwise, N: as a noun, V: as a verb, J: adjective, R: adverb,
// P: past }
const table = new Map(WAYS.trim().split('\n').map(line => {
  const [word, first, ...more] = line.split(' ');
  return [word, {'': first, ...Object.fromEntries(more.map(m => m.split('=')))}];
}));
const atEnd = new Map(ENDS.trim().split('\n').map(
    line => line.split(' ')));  // his, can, these ...: at the end of a phrase they are said in full
const TAGS = 'NVJRP';
const sound = (ways, tag) => ways[tag] ?? (tag === 'P' ? ways.V : undefined) ?? ways[''];

// ---------- what kind of word a neighbour is: from the list KINDS, else by its ending
const kindOf =
    new Map(KINDS.trim().split('\n').flatMap(line => line.slice(2).split(' ').map(w => [w, line[0]])));
export function kind(word) {
  if (word === undefined) return '|';
  if (/^\d/.test(word)) return '#';
  if (!/\p{L}/u.test(word))
    return /^[.?!;:]$/.test(word) ? '.' : /^["“”‘’']$/.test(word) ? '"' : word[0];
  const w = word.toLowerCase().replace('’', "'"), k = kindOf.get(w);
  if (k) return k;
  if (/ly$/.test(w)) return 'R';
  if (/ing$/.test(w)) return 'G';
  if (/ed$/.test(w)) return 'E';
  if (/(ous|ic|al|ive|able|ible|ary|less|ful|oid|ar|ent|ant)$/.test(w)) return 'J';
  if (/[^s]s$/.test(w) && !/(is|us)$/.test(w)) return 'S';
  return /^\p{Lu}/u.test(word) ? 'Q' : 'N';
}

// ---------- the model: what stands around the word; each feature has five weights, one for N, V, J, R, P
export function features(words, i) {
  const w = words[i].toLowerCase();
  const at = n => words[i + n];
  const low = n => (at(n) ?? '|').toLowerCase();
  const [C, B, A, X, Y, Z] = [-3, -2, -1, 1, 2, 3].map(n => kind(at(n)));
  const [b, a, x, y] = [-2, -1, 1, 2].map(low);
  const g = /s$/.test(w) ? 's' : /ate$/.test(w) ? 'e' : /ed$/.test(w) ? 'd' : '-';
  let left = '', right = '';  // which verb stands nearest before it, behind it? (V, is, has, does, can)
  for (let n = i - 1; n >= 0 && !/^[;:]$/.test(words[n]); n--) {
    const k = kind(words[n]);
    if ('VZBHMO'.includes(k)) {
      left = k;
      break;
    }
  }
  for (let n = i + 1; n < words.length && !/^[;:]$/.test(words[n]); n++) {
    const k = kind(words[n]);
    if ('VZBHMO'.includes(k)) {
      right = k;
      break;
    }
  }
  const cap = /^\p{Lu}/u.test(words[i]) ? (i ? 'C' : 'F') : '';
  const all = [
    'a ' + a,
    'x ' + x,
    'b ' + b,
    'y ' + y,
    'ab ' + b + ' ' + a,
    'xy ' + x + ' ' + y,
    'A' + A,
    'X' + X,
    'B' + B,
    'Y' + Y,
    'AB' + B + A,
    'XY' + X + Y,
    'AX' + A + X,
    'ABX' + B + A + X,
    'AXY' + A + X + Y,
    'ABC' + C + B + A,
    'XYZ' + X + Y + Z,
    'f' + left + '/' + right,
    'fA' + left + '/' + right + A + X,
    'c' + cap,
    'cX' + cap + X
  ];
  const own = ['A' + A, 'X' + X, 'AX' + A + X, 'a ' + a, 'x ' + x, 'f' + left + '/' + right, 'c' + cap, ''];
  return ['', ...all, ...all.slice(6).map(f => g + f), ...own.map(f => w + ':' + f)];
}
const weights = new Map(WEIGHTS.trim().split('\n').map(line => {
  const [f, v] = line.split('\t');
  return [f.replace(/^~$/, ''), v.split(',').map(Number)];
}));
export function scores(words, i) {
  const s = [0, 0, 0, 0, 0];
  for (const f of features(words, i)) {
    const v = weights.get(f);
    if (v)
      for (let t = 0; t < v.length; t++) s[t] += v[t];
  }
  return s.map(x => x / 10);
}
const tagOf = (words, i) => {
  const s = scores(words, i);
  return TAGS[s.indexOf(Math.max(...s))];
};
function byModel(ways, words, i) {  // the chances of all tags with the same sounds count together
  const s = scores(words, i), top = Math.max(...s), sum = {};
  for (let t = 0; t < 5; t++) {
    const k = sound(ways, TAGS[t]);
    sum[k] = (sum[k] || 0) + Math.exp(s[t] - top);
  }
  return Object.keys(sum).reduce((m, k) => (sum[k] > sum[m] ? k : m));
}

// two patterns that are certain, before the model is asked
function certain(words, i) {
  const w = words[i].toLowerCase(), n = words[i + 1];
  if (w === 'diffuse' && /^D/.test(words[i]) && !is('through|across|into|out|from', n))
    return 'J';  // "Diffuse wheezing is heard"
  if (w === 'present' && kind(words[i - 1]) === 'U' && is('with|to|as|late|early', n))
    return 'V';  // "patients present with"
  if (/s$/.test(w) || !(n === undefined || !isWord(n) || is('on|in|with|to|for|at|from|by', n)))
    return undefined;
  for (let k = i + 1; k < words.length; k++)
    if ('VZBHMO'.includes(kind(words[k]))) return undefined;
  for (let k = i - 1; k >= 0; k--) {  // "Which enzyme does this drug affect?"
    const y = kind(words[k]);
    if (y === 'O')
      return k < i - 1 && kind(words[i - 1]) !== 'D' &&
              (kind(words[i - 1]) !== 'J' || is('likely', words[i - 1])) && words.at(-1) === '?' ?
          'V' :
          undefined;
    if (!'NSUQPRDYJ'.includes(y)) return undefined;
  }
}

// ---------- helpers for the rules. All words are compared in small letters; ^...$ is added here
const is = (list, word) => word !== undefined && new RegExp('^(?:' + list + ')$', 'i').test(word);
const near = (words, i, list, far = 12) => {
  const r = new RegExp('^(?:' + list + ')$', 'i');
  return words.slice(Math.max(0, i - far), i + far + 1).some((w, n) => n !== Math.min(far, i) && r.test(w));
};
const isEnd = (words, i) => {
  let n = i + 1;
  while (n < words.length && /^["“”()[\]‘’']$/.test(words[n])) n++;
  return n >= words.length || /^[;:,.!?—…]$/.test(words[n]);
};
const BE = "is|are|was|were|be|been|being|am|'s|’s|'re|’re";
const GET = 'get|gets|got|gotten|getting|become|becomes|became|becoming|grow|grew|grown';
const isWord = w => w !== undefined && /[\p{L}\d]/u.test(w);

// ---------- 2. words whose ways differ by meaning
const ECG =
    "ecg|ekg|electrocardiogra.*|v\\d.*|av[rlf]|precordial|limb|pacemaker|pacing|icd|electrodes?|defibrillator|inferior|lateral|anterior|septal|augmented|unipolar|bipolar|st|st-segment|t-wave|qrs|pr|elevations?|depressions?|monitor";
const METAL =
    'poison.*|contents?|concentrations?|toxic.*|paints?|levels?|expos.*|acetate|azide|nitrate|oxide|sul(?:f|ph)(?:ide|ate)|salts?|colic|pipes?|aprons?|shield.*|bullets?|mine[sr]?|mining|smelt.*|batter(?:y|ies)|solder.*|glaze.*|dust|fumes|contaminat.*|chelat.*|.*opathy|intoxication|intake|absorption|mercury|arsenic|cadmium|copper|zinc|iron|tin|silver|gold|metals?|metallic|alloys?|pb|edta|dimercaprol|succimer|penicillamine|basophilic|plumb.*|ceramics?|glass|gasoline|petrol|ore|element|pencils?|tonnes|pottery|roof.*|covered|malleable';
const EYE =
    'eyes?|eyelids?|lacrimal|lacrimation|ducts?|glands?|films?|drops?|dropped|drop-shaped|cells?|saliva|sweat|mucus|cry|cries|cried|crying|crocodile|artificial|dry|dryness|wip(?:e|ed|ing)|shed|shedding|sheds|bloody|cheeks?|joy|sadness|osmolarity|conjunctiva.*|cornea.*|schirmer.*|lysozyme|weep.*|sob.*|laugh.*|gas|burst|flow|overflow|secretions?|produc.*|watering|urine|grief|sorrow|smile[sd]?|emotion.*';
const RIP =
    'menisc.*|ligaments?|cruciate|acl|pcl|mcl|ucl|cuffs?|rotator|mallory-weiss|mallory|weiss|mucosal?|esophageal|retina.*|perineal|aort.*|intima.*|muscles?|tend(?:on|ons|inous)|labr.*|vaginal|cervical|splenic|partial|complete|full|thickness|full-thickness|transverse|longitudinal|horizontal|radial|bucket|handle|repair.*|ruptur.*|lacerat.*|fractur.*|urethra.*|bladder|uterine|anal|perianal|skin|hymen|tissues?|degree|dural|wear|holes?|supraspinatus|achilles|traumatic|traction|dissection|surg.*|fabric|paper|apart|open|off|down|size|cm|mm|small|large|medial|knee|shoulder|joint|cartilage|capsul.*';
const FISH =
    'fish.*|largemouth|smallmouth|sea|striped|trout|white|catfish|bluegill|pike|perch|salmon|cod|walleye|carp|lakes?|rivers?|ponds?|angl.*|bait|spawn.*|species|stocked|grilled|fried|baked';
const SHIP =
    'ships?|stern|port|starboard|vessels?|hulls?|sail.*|torpedo.*|waterline|propellers?|cannons?|guns?|boats?|submarines?|keel|ram|decks?|thrusters?|waves?|sinking|sank|bulbous|clipper|anchor|wow|kneeling|deep|slight|final|audiences?|curtain|applause|performances?|respectful|polite|gondola|shots|trim.*|beam|raking|rake|crew|draught|draft|her';

const MEANING = {
  lead(words, i) {
    const p = words[i - 1], n = words[i + 1], s = /s$/i.test(words[i]) ? 'z' : '';
    const guide = 'lˈid' + s, metal = 'lˈɛd' + s;
    if (s) return guide;  // the metal has no plural
    if (is('to|into|on|off|up|the|a|an|him|her|them|us|me|you|one|in|time|time-bias|author|authors|investigator|singer|role|roles|actor|actress|single|guitar.*|v\\d.*|av[rlf]|i{1,3}|vi|ecg|ekg|electrocardiogra.*|placement|wires?',
           n) &&
        !is('in', n))
      return guide;
    if (is("to|will|would|can|could|may|might|must|shall|should|cannot|not|n't|n’t|they|we|you|i|who|that|which|12|3|5|15|twelve|in|this|their|its|his|her|your|limb|precordial|ecg|ekg",
           p) &&
        !(is('in|this|its|her|his|that', p) && near(words, i, METAL)) &&
        !(p === 'to' && is('poison.*|paints?|levels?|expos.*|toxicity', n)) &&
        !is('poison.*|paints?|levels?|toxicity|pipes?|colic', n))
      return guide;
    if (is(METAL, n) || is(METAL + '|blood|serum|elemental|inorganic|organic|environmental|venous', p))
      return metal;
    const m = near(words, i, METAL);
    const e =
        near(words, i, ECG + '|teams?|games?|points?|race|laps?|goals?|minutes?|season|win|won|match|scor.*');
    if (m && !e) return metal;
    if (e && !m) return guide;
    return m || (p === undefined || !isWord(p)) && is('is|has|was|and|can|may', n) ? metal : guide;
  },
  tear(words, i) {
    const s = /s$/i.test(words[i]) ? 'z' : '';
    const eye = 'tˈɪɹ' + s;
    const rip = 'tˈɛɹ' + s;
    const p = words[i - 1];
    const n = words[i + 1];
    if (is('drops?|dropped|drop-shaped|ducts?|films?|glands?|gas|shaped|secretions?|production|stained|fluid|breakup|break-up|osmolarity',
           n) || is('artificial|crocodile|bloody|in|into|shed|shedding', p) && !(p === 'in' && !s))
      return eye;
    if (is(RIP, p) || is('of|in', n) && !s) return rip;
    if (tagOf(words, i) === 'V') return rip;
    const e = near(words, i, EYE), r = near(words, i, RIP);
    if (e !== r) return e ? eye : rip;
    if (e && r)
      return near(words, i, EYE, 4) && !near(words, i, RIP, 4) ? eye :
          near(words, i, RIP, 4) && !near(words, i, EYE, 4)    ? rip :
          s                                                    ? eye :
                                                                 rip;
    return s ? eye : rip;
  },
  bow(words, i) {
    const s = /s$/i.test(words[i]) ? 'z' : '';
    const bend = tagOf(words, i) === 'V' && !is('ties?|legs?|legged|and|string', words[i + 1]) &&
            !is('a|the|his|her|face|inner',
                words[i - 1]) || is('down|out|wow|before|to|heads?', words[i + 1]);
    return (bend || is('take|takes|took|taking', words[i - 2]) ||
                    near(words, i, SHIP) &&
                        !near(words, i, 'arrows?|violin|strings?|ties?|legs?|archer.*|hair|ribbon|facebow') ?
                'bˈW' :
                'bˈO') +
        s;
  },
  bowed: (words, i) => is('to|down|before|out|his|her|their|heads?',
                          words[i + 1]) || is('heads?', words[i - 1]) ?
      'bˈWd' :
      'bˈOd',
  bass: (words, i) => near(words, i, FISH) &&
          !near(words, i,
                'guitar.*|drum.*|play.*|vocal.*|sing.*|clef|notes?|band|album|music.*|lines?|treble') ?
      'bˈæs' :
      'bˈAs',
  axes: (words, i) =>
      near(
          words, i,
          'stone|hammers?|hand|battle|knife|knives|swords?|blades?|handed|single-handed|double-edged|chop.*|bronze|neolithic|weapons?|spears?|cut|woods?|saws?|picks?|throw.*|axe|ax|tools?|warriors?|army|pottery|flakes?|crossed|shovels?|adzes|wield.*|killed|melee|combat|guns?|clubs?|jadeite|found|discovered') &&
          !near(
              words, i,
              'axis|long|major|minor|optical?|visual|parallel|perpendicular|symmetry|coordinates?|[xyz]') ?
      'ˈæksᵻz' :
      'ˈæksˌiz',
  row(words, i) {
    const s = /s$/i.test(words[i]) ? 'z' : '';
    return (is('over|about|erupted|broke',
               words
                   [i +
                    1]) || is('blazing|bitter|diplomatic|furious|political|heated|angry|almighty', words[i - 1]) ?
                'ɹˈW' :
                'ɹˈO') +
        s;
  },
  aged(words, i) {
    const p = words[i - 1];
    const n = words[i + 1];
    const people =
        'people|patients?|persons?|m[ae]n|wom[ae]n|adults?|populations?|parents?|father|mother|individuals?|relatives?|president|friends?|uncle|aunt|couple|psychiatric|and';
    if (is('middle|young|old|older|younger|-|–|school|similarly|ages?', p) ||
        kind(n) === '#' || is('between|from|over|under|less|more|about|up|to|at|below|above|<|>|≥|≤', n))
      return 'ˈAʤd';
    return is(people, n) &&
                (is('the|an|many|some|most|these|those|of|in|for|very|his|her|their|our|,', p) ||
                 p ===
                     undefined || is('people|patients?|persons?', n)) || is('the|very', p) && !is('cheese|cheddar|beef|wine|whisk.*|garlic|care|.*s', n) ?
        'ˈAʤɪd' :
        'ˈAʤd';
  },
  blessed(words, i) {
    const p = words[i - 1], n = words[i + 1];
    if (is(BE + '|have|has|had|he|she|they|we|you|i|who|and|then|also|never|truly|so|feel|feels|felt|very',
           p) &&
            !(/^[A-Z]/.test(words[i]) &&
              /^[A-Z]/.test(n ?? '')) || is('with|by|him|her|them|us|me|the|his|their|our|you|be', n) ||
        p === undefined && !/^[A-Z]/.test(n ?? ''))
      return /^be$/i.test(p ?? '') && n && !is('with|by', n) && isWord(n) ? 'blˈɛsɪd' : 'blˈɛst';
    return 'blˈɛsɪd';
  },
  learned(words, i) {
    const p = words[i - 1];
    const n = words[i + 1];
    const who =
        'scholar.*|m[ae]n|wom[ae]n|judges?|counsel|friends?|professors?|societ.*|journals?|professions?|authors?|treatises?|masters?|discussions?|people|persons?|colleagues?|academ.*|journals?|commentar.*|institutions?|monarchs?|rabbis?|priests?|sermons?';
    return is(who, n) &&
                !is('he|she|they|we|i|you|it|who|has|have|had',
                    p) || is('the|a|an|more|most|very|highly|so', p) && (is(who + '|and|of', n) || isEnd(words, i) && !is('the|a|an', p)) ?
        'lˈɜɹnɪd' :
        'lˈɜɹnd';
  },
  polish(words, i) {
    const nation = 'pˈOlɪʃ';
    const shine = 'pˈɑlɪʃ';
    const w = words[i];
    const p = words[i - 1];
    const n = words[i + 1];
    if (/^[a-z]/.test(w) || is('nail|shoe|furniture|floor|silver|metal|french|boot|spit', p)) return shine;
    if (i === 0 || /^[.:“"]$/.test(p ?? ''))
      return is('the|your|a|an|it|them|with|each|all|and|up|remover', n) ? shine : nation;
    return nation;
  },
  number: (words, i) => is('than', words[i + 1]) &&
              !is('the|a|this|that|total|larger|smaller|greater|lower|higher',
                  words[i - 1]) || is('feels?|felt|feeling|' + GET, words[i - 1]) ?
      'nˈʌməɹ' :
      undefined,
  does: (words, i) => near(words, i, 'deer|bucks?|fawns?|venison|antlers?|goats?|rabbits?', 8) &&
          (is('and|or|,|\\.', words[i + 1]) || is('the|two|three|pregnant|several|many|and', words[i - 1])) ?
      'dˈOz' :
      undefined,
  dove: (
      words,
      i) => is('into|in|down|under|off|head|headfirst|for|from|deep|deeper|straight|right|back|to|onto|toward|towards',
               words[i + 1]) &&
              !is('a|an|the|white|mourning|rock|ground', words[i - 1]) ||
          tagOf(words, i) === 'P' ?
      'dˈOv' :
      'dˈʌv',
  bases: (words, i) => is('for|underlying', words[i + 1]) || is('molecular|theoretical|legal|scientific|genetic|cellular|neural|biological|philosophical|pathophysiologic(?:al)?|physiological|moral|ethical|rational|the', words[i - 1]) && is('of', words[i + 1]) || is('daily|weekly|regular|case-by-case|individual', words[i - 1]) ?
      'bˈAsiz' :
      'bˈAsᵻz',
  patent(words, i) {
    const open =
        'airways?|vessels?|arter.*|veins?|lumens?|lumina|ductus|ducts?|foramen|urachus|processus|vitelline|omphalomesenteric|grafts?|stents?|canals?|nares|nostrils?|naris|anastomos.*|shunts?|valves?|coronar.*|ostium|anus|fistulas?|ureters?|tubes?|tubal|trachea|esophagus|tracts?|os|flow|circulation|carotids?|ventric.*|catheters?|infarct.*|occlu.*|sutures?|septal|pda|pfo|bilaterally|widely';
    return near(words, i, open, 9) && !is('a|an|the|us', words[i - 1]) || is(open, words[i + 1]) ? 'pˈAtᵊnt' :
                                                                                                   undefined;
  },
  slough: (words, i) =>
      near(words, i, 'swamps?|rivers?|marsh.*|bayous?|creeks?|canoe|wetlands?|despond|ponds?|muddy') ?
      'slˈu' :
      'slˈʌf',
  sloughs: (words, i) =>
      near(words, i, 'swamps?|rivers?|marsh.*|bayous?|creeks?|canoe|wetlands?|ponds?') ? 'slˈuz' : 'slˈʌfs',
  sloughed: () => 'slˈʌft',
  lived: () => 'lˈɪvd',
  pasty:
      (words, i) => is('stools?|skin|white|complexion|face|texture|appearance|consistency|substance|material',
                       words[i + 1]) ||
          !near(words, i, 'cornish|cornwall|bak.*|beef|meat|bakery|filling|chicken|eat|ate|lunch') &&
              tagOf(words, i) === 'J' ?
      'pˈAsti' :
      'pˈæsti',
  read(words, i) {  // the helper verb before it decides: "has not read" - "did not read"
    let n = i - 1;
    while (n >= 0 &&
           (is("not|n't|n’t|never|ever|already|just|also|always|yet|widely|often", words[n]) ||
            kind(words[n]) === 'R'))
      n--;
    const k = kind(words[n]);
    if (is('widely|well', words[i - 1]) || k === 'H' || k === 'B') return 'ɹˈɛd';
    if (k === 'T' || k === 'M' || k === 'O') return 'ɹˈid';
    return byModel(table.get('read'), words, i);
  },
  diagnoses:
      (words, i) => is('who|which|that|she|he|it|doctors?|physician|psychiatrist|clinician|nurse|often|then',
                       words[i - 1]) &&
              'DYUPQNJS'.includes(kind(words[i + 1])) ||
          'YP'.includes(kind(words[i + 1])) || is('him|them|a|an|the', words[i + 1]) ?
      'dˌIəɡnˈOsᵻz' :
      'dˌIəɡnˈOsˌiz',
  minute(words, i) {
    if (is('/|per|a|one|each|every|\\d[\\d.,]*|-|–|this|last|next|the|half|any|first|of', words[i - 1]) &&
        !is('a|the|of|this|any|-|first|last|next', words[i - 1]))
      return 'mˈɪnət';
    return is('amounts?|quantit.*|traces?|details?|particles?|vessels?|opening|openings|doses?|fractions?|hemorrhages?|organisms?|invertebrates|animals|structures?|spaces?|pores?|fragments?',
              words[i + 1]) || is('very|extremely|so|too', words[i - 1]) ?
        'mInˈut' :
        byModel(table.get('minute'), words, i);
  },
};
for (const w of ['lead', 'tear', 'bow', 'row']) MEANING[w + 's'] = MEANING[w];

// ---------- 1. the little words
const NAMED =
    'types?|vitamins?|.*itis|h[ae]?emophilia|groups?|influenza|class|grades?|stages?|parts?|protein|immunoglobulin|ig|coenzyme|acetyl-coa|factors?|section|options?|answers?|choices?|drugs?|figures?|fig|tables?|panel|treatments?|strains?|images?|points?|curves?|cyclosporine?|amyloid|apolipoprotein|exotoxin|enterotoxin|toxin|oxidase|neuraminidase|kinase|chains?|subunit|lamin|streptococcus|streptococci|strep|botulinum|wom[ae]n|patients?|items?|step|case|phase|category|schedule|plan|zone|area|site|serotype|serogroup|blood|vaccine|virus|retinol|cholecalciferol|hemoglobin|cyclin|cathepsin|appendix|exhibit|team|line';
const ROMAN =
    'types?|stages?|class|grades?|phases?|levels?|factors?|parts?|chapters?|volumes?|vol|groups?|categor(?:y|ies)|angiotensin|leads?|nerves?|divisions?|segments?|zones?|degree|figures?|fig|tables?|sections?|books?|acts?|war|title|collagen|topoisomerase|polymerase|complex|bipolar|mhc|hla|appendix|schedule|axis|step|case|trials?|elizabeth|charles|james|william|henry|george|napoleon|photosystem|tier|area|table';
const PARTICLE =
    'come|comes|came|coming|go|goes|went|going|gone|bring|brings|brought|check|checked|plug|plugged|give|gives|gave|giving|kick|kicks|kicked|sign|signed|turn|turned|log|logged|hand|handed|let|lets|move|moved|step|stepped|drop|dropped|sleep|slept|tuck|tucked|settle|settled|cave|caved|break|broke|chime|chip|stay|stayed|fit';

function letterA(words, i) {  // the letter A, not the article
  const w = words[i];
  const p = words[i - 1] === '-' ? words[i - 2] : words[i - 1];
  const n = words[i + 1];
  const named = i > 0 && is(NAMED, p);
  const quote = x => /^["'“”‘’]$/.test(x ?? '');
  if (quote(n)) return quote(p);  // "answer 'a'" - a "good" one
  if (/^[$€£~<>≥≤+#*([]$/.test(n ?? '.')) return w === 'A' ? named || i > 0 && n === '(' : false;
  if (!isWord(n)) return true;  // "A." "(A)" "type A,"
  if (is('and|or|&', n) && (w === 'A' || named) && /^[b-z]$/i.test(words[i + 2] ?? ''))
    return true;  // "A and B"
  if (named &&
      (w ===
           'A' || is('vitamins?|types?|h[ae]?emophilia|influenza|groups?', p) && !is('N|J', kind(n)) || is('.*itis', p) && is('virus|infections?|vaccines?|antibod.*|is|was|are|has', n)))
    return true;  // "hepatitis A virus"
  if (/^waves?$/i.test(n))
    return !is('of',
               words
                   [i +
                    2]) && is('prominent|large|cannon|giant|absent|the|normal|jugular|an?|and|,', p);  // the
                                                                                                       // a
                                                                                                       // wave
                                                                                                       // of
                                                                                                       // the
                                                                                                       // neck
                                                                                                       // veins
  if (w === 'A' && i > 0 && isWord(p) && 'BMHOIKWZT'.includes(kind(n)))
    return true;                                 // "of antigen A in": a capital in mid-sentence
  return w === 'A' && 'BMHO'.includes(kind(n));  // "A is right"
}
function yoost(words, i) {  // "he used to smoke", "she is used to it" - "a drug (that is) used to treat"
  if (!is('to', words[i + 1])) return false;
  let n = i - 1, m = i + 2;
  while (kind(words[m]) === 'R' || is('either|only|first', words[m])) m++;
  while (
      n > 0 &&
      (/^["“”]$/.test(words[n]) || kind(words[n]) === 'R' || is("not|n't|n’t|never|also|only", words[n])))
    n--;
  const p = words[n], next = words[m], k = kind(next);
  if (is(BE + '|' + GET, p))
    return 'DYPG'.includes(k) || is(GET, p) || next === undefined || /^[.,;:?!]$/.test(next);
  if (is('i|you|he|she|we|they|who|it|there', p)) return true;
  if (is('be|have', next)) return true;
  if (is('that|which', p)) return true;  // "that used to work"; the other one is "that is used to"
  if (is('patients?|m[ae]n|wom[ae]n|father|mother|husband|wife|son|daughter|parents?|brothers?|sisters?|friends?|people|doctors?|boys?|girls?|child|children|family|physicians?|teachers?|this|life',
         p) ||
      kind(p) === 'Q')
    return !is('treat|prevent|manage|diagnose|assess|measure|determine|help|make|calculate|identify', next);
  return is(
      'live|smoke|drink|work|go|like|love|enjoy|play|think|feel|say|eat|visit|come|sleep|walk|run|see|know|hate|belong|happen|exist|cost|occur|take',
      next);
}
const LITTLE = {
  a: (words, i) => letterA(words, i) ? 'ˈA' : 'ɐ',
  i(words, i) {
    const p = words[i - 1], n = words[i + 1];
    if (words[i] !== 'I') return undefined;
    if (p === '/' || n === '/') return 'ˈI'; // I/O
    if (is(ROMAN + '|dnase|rnase|.*atosis|site', p) || is('is|of', n) || kind(p) === 'Q' && /^\p{Lu}/u.test(p) && /^[(),]$/.test(n ?? '') || is('ii|iii|iv', n) || is('[,&/–-]|and|or|to|through', n) && is('ii|iii|iv|v|vi|av[lrf]', words[i + 2]) || n === '.' && /^\d/.test(words[i + 2] ?? '')) return 'wˈʌn'; // "type I", "I and II"
    if (n === '.' && (is(',|and|&', p) || /^\p{Lu}\p{Ll}/u.test(p ?? '')) || is('[&)]', n) || /^\d/.test(n ?? '') || is('and', n) && is('d', words[i + 2])) return 'ˈI'; // an initial, "I & D"
    return 'ˌI';
  },
  in: (words, i) => isEnd(words, i) || is(PARTICLE, words[i - 1]) && !'DYNSJQ#G'.includes(kind(words[i + 1])) ? 'ˈɪn' : 'ɪn',
  by: (words, i) => isEnd(words, i) || is('passers|stand|stands|stood|standing|go|goes|went|gone', words[i - 1]) && !'DYNSJQ#G'.includes(kind(words[i + 1])) ? 'bˈI' : 'bI',
  that: (words, i) => pointing(words, i) ? 'ðˈæt' : 'ðæt',
  used: (words, i) => yoost(words, i) ? 'jˈust' : 'jˈuzd',
};
const SAYS =
    '(?:show|state|report|say|said|think|thought|believe|suggest|find|found|know|knew|known|note|notice|reveal|indicate|mean|meant|ensure|assum|argu|claim|conclud|demonstrat|explain|estimat|expect|fear|feel|felt|hope|hypothesi|impl|insist|learn|observ|predict|prov|realiz|recogni|remember|request|require|tell|told|understand|understood|warn|worr|agree|announc|confirm|decid|discover|hear|heard|admit|complain|den|recommend|propos|postulat|provid|giv|assert|emphasi|see|seen|saw|so|such|now)\\w*';
function pointing(words, i) {  // "that patient", "like that" - "shows that", "the drug that"
  const p = words[i - 1];
  const n = words[i + 1];
  const k = kind(n);
  const after =
      'of|than|like|at|for|on|with|from|by|to|after|before|during|about|in|into|as|since|until|within|over|under|through|without|between';
  if (is('of', n)) return true;                                       // "is that of a child"
  if (p === ',' && is('is', n) && words[i + 2] === ',') return true;  // ", that is,"
  if (n === ',')
    return p === undefined ||
        !is(SAYS, p) && !'VZEGSNJ'.includes(kind(p));  // "after that," - "she reports that, since then,"
  if (isEnd(words, i)) return true;
  if (is('or|and|whereas|than', p) && k === 'I') return true;
  if (is(after, p)) return !is('the|a|an|he|she|they|we|it|there', n) && !(p === 'in' && k === 'S');
  if (p === undefined || /^[.:;?!“"]$/.test(p))
    return !'DYPM'.includes(k) || is('would|will|could|should|may|might|must|can', n);
  if (is("is|was|'s|’s|does|did|do|not|and|but|if|when|because|or|just|only", p) && 'BZO'.includes(k))
    return is('does|did|do|if|when|because|or|and|but', p);
  if (is('if|when|because|unless', p)) return true;
  if ('VZEG'.includes(kind(p)) && k === 'N' && !is(SAYS, p) && !'VZBHMO'.includes(kind(words[i + 2])))
    return true;  // "recut that movie"
  return is('time|day|night|point|case|moment|same|particular|way|kind|sort|year|week|evening|morning|patient|person|man|woman|area|period|age',
            n) &&
      !is(SAYS, p) && !'BZMHO'.includes(kind(words[i + 2]));
}

// ---------- capitals of which the list knows a word and a name said by letters: US, IT, WHO, GI, MI, SOB
const LETTERS =
    'A ˈA B bˈi C sˈi D dˈi E ˈi F ˈɛf G ʤˈi H ˈAʧ I ˈI J ʤˈA K kˈA L ˈɛl M ˈɛm N ˈɛn O ˈO P pˈi Q kjˈu R ˈɑɹ S ˈɛs T tˈi U jˈu V vˈi W dˈʌbᵊlju X ˈɛks Y wˈI Z zˈi'
        .split(' ');
const spelled =
    w => [...w]
             .map((c, n) => LETTERS[LETTERS.indexOf(c) + 1].replace('ˈ', n === w.length - 1 ? 'ˈ' : 'ˌ'))
             .join('');
const NAMES =
    'AA|ABS|ACT|AD|ADD|AG|AH|AID|BA|BO|CAP|CIS|COD|COO|DA|DAB|DEW|DIP|DOE|ELF|ER|EST|ETA|GI|HM|ID|ISO|IT|LA|LEA|LED|LI|MA|MI|MM|MO|MOD|MOR|MOT|OD|OFT|OS|OU|PA|POW|RIP|SAT|SEC|SI|SIB|SOB|TA|US|WHO';
const WORDS =
    'AM|AS|BE|HE|HI|IN|IS|ME|OH|OR|RE';  // rather the word, shouted; letters only after a sign of a name
function capitals(words, i) {
  const w = words[i], shout = n => /^[A-Z]{4,}$/.test(words[n] ?? '');
  if (shout(i - 1) && shout(i + 1)) return undefined;  // a line all in capitals
  if (new RegExp('^(?:' + NAMES + ')$').test(w)) return spelled(w);
  if (w === 'AM' && /^\d/.test(words[i - 1] ?? '')) return spelled(w);
  if (new RegExp('^(?:' + WORDS + ')$').test(w) &&
      (is('the|an|odds|adjusted', words[i - 1]) || is('[=(]|\\d.*', words[i + 1]) && is('OR|RE|HI', w)))
    return spelled(w);
  return undefined;
}

export function way(words, i) {
  const w = words[i], low = w.toLowerCase();
  if (w.length > 1 && /^[A-Z]+$/.test(w)) {
    const c = capitals(words, i);
    if (c) return c;
  }
  if (Object.hasOwn(LITTLE, low)) return LITTLE[low](words, i);
  if (Object.hasOwn(MEANING, low)) return MEANING[low](words, i);
  if (atEnd.has(low)) {
    const [mid, end] = atEnd.get(low).split('|');
    return isEnd(words, i) ? end : mid;
  }
  if (low === 'use' && words[i - 1] === '-' && !is('re|mis|over', words[i - 2])) return 'jˈus';  // single-use
  if (low === 'use' && is('to', words[i + 1]) && is("did|didn't|didn|n't|n’t|not", words[i - 1]))
    return 'jˈus';  // "didn't use to"
  const ways = table.get(low);
  if (!ways) return undefined;
  const tag = certain(words, i);
  return tag ? sound(ways, tag) : byModel(ways, words, i);
}
