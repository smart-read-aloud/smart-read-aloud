// What can be chosen: Google's voices, each with its character in Google's own words, and the marking colors
// [the sentence, the word in it, outlines]. Used by the page, the settings and the background alike.
globalThis.ReadAloudChoices ||= (() => {
  const voices = {
    Achernar: 'soft',
    Achird: 'friendly',
    Algenib: 'gravelly',
    Algieba: 'smooth',
    Alnilam: 'firm',
    Aoede: 'breezy',
    Autonoe: 'bright',
    Callirrhoe: 'easy-going',
    Charon: 'informative',
    Despina: 'smooth',
    Enceladus: 'breathy',
    Erinome: 'clear',
    Fenrir: 'excitable',
    Gacrux: 'mature',
    Iapetus: 'clear',
    Kore: 'firm',
    Laomedeia: 'upbeat',
    Leda: 'youthful',
    Orus: 'firm',
    Puck: 'upbeat',
    Pulcherrima: 'forward',
    Rasalgethi: 'informative',
    Sadachbia: 'lively',
    Sadaltager: 'knowledgeable',
    Schedar: 'even',
    Sulafat: 'warm',
    Umbriel: 'easy-going',
    Vindemiatrix: 'gentle',
    Zephyr: 'bright',
    Zubenelgenubi: 'casual'
  };
  // the voices that run on this computer (mac.js; signs: those that are given sounds, by the name of their
  // file, kokoro.js): no limit, nothing is sent; stand: the one that reads when there is no key, and goes on
  // when Google's free readings are used up; letters: one that is given letters, because the others cannot
  // start here
  const here = /Mac/.test(navigator.platform) ? 'Mac' : 'computer';
  const own = `on your ${here}, no limit`;
  const signs = {Heart: 'af_heart', Michael: 'am_michael'};
  const mac = {...Object.fromEntries(Object.keys(signs).map(v => [v, own])), Preston: own, Zoey: own};
  const women =
      'Heart Zoey Achernar Aoede Autonoe Callirrhoe Despina Erinome Gacrux Kore Laomedeia Leda Pulcherrima Sulafat Vindemiatrix Zephyr'
          .split(' ');
  // Heart and Michael need a graphics chip that keeps up: a sound lasts some 61 ms, and where it takes more
  // than 45 to be made, at the speed that is set, they stop again and again. chip: what was seen here { each:
  // ms a sound took, none: there is no chip, till: until when that counts }. Answers why such a voice cannot
  // read, or ''
  const known = chip => !!chip && Date.now() < chip.till;
  const fails = (v, chip, speed) => !signs[v] || !known(chip) ? '' :
      chip.none                                               ? 'chip' :
      chip.each * speed > 45                                  ? 'slow' :
                                                                '';
  const colors = {
    blue: ['#a9d8ff', '#3f9fe8', '#4aa8f0'],
    green: ['#b9ecc0', '#4cbd68', '#2c9449'],
    yellow: ['#ffec94', '#f0b400', '#a87c00'],
    orange: ['#ffd6ad', '#f79440', '#c9661a'],
    pink: ['#ffcde0', '#f285b1', '#cf4d86']
  };
  const mark = (color, part) => 'read-aloud' + (part ? '-' + part : '') +
      (color === 'blue' ? '' : '-' + color);  // the name of a marking on the page; every color has its own,
                                              // so a change needs no new style sheet
  const css =
      Object.entries(colors)
          .map(
              ([c, [s, w, l]]) => `::highlight(${mark(c)}) { background-color: ${
                  s}; color: #0d1b26; }\n::highlight(${mark(c, 'here')}) { background-color: ${
                  l}59; }\n::highlight(${mark(c, 'word')}) { background-color: ${w}; color: #06121b; }`)
          .join('\n');
  return {
    voices: {...voices, ...mac},
    mac,
    signs,
    here,
    known,
    fails,
    first: signs.Heart ? 'Heart' : 'Charon',
    stand: (v, letters) => mac[v] && !(letters && signs[v]) ?
        v :
        (letters || !signs.Heart ? ['Zoey', 'Preston'] : ['Heart', 'Michael'])[women.includes(v) ? 0 : 1],
    colors,
    mark,
    css,
    sample: v => mac[v] ?
        chrome.runtime.getURL(signs[v] ? `lib/kokoro/voices/${v}.wav` : `lib/phonon/model/${v}.wav`) :
        `https://www.gstatic.com/aistudio/voices/samples/${v}.wav`
  };  // Google's own recording of each voice: free, no reading
})();
