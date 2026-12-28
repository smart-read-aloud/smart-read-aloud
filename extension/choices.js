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
  // the voices that run on this computer (mac.js): no limit, nothing is sent; one of them reads when there is
  // no key, and goes on when Google's free readings are used up
  const here = /Mac/.test(navigator.platform) ? 'Mac' : 'computer';
  const mac = {Preston: `on your ${here}, no limit`, Zoey: `on your ${here}, no limit`};
  const women =
      'Achernar Aoede Autonoe Callirrhoe Despina Erinome Gacrux Kore Laomedeia Leda Pulcherrima Sulafat Vindemiatrix Zephyr'
          .split(' ');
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
    here,
    stand: v => mac[v]    ? v :
        women.includes(v) ? 'Zoey' :
                            'Preston',
    colors,
    mark,
    css,
    sample: v => mac[v] ? chrome.runtime.getURL(`lib/phonon/model/${v}.wav`) :
                          `https://www.gstatic.com/aistudio/voices/samples/${v}.wav`
  };  // Google's own recording of each voice: free, no reading
})();
