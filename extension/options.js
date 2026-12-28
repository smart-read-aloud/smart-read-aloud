import {MODELS} from './gemini.js';
import {keyField} from './key.js';
const C = ReadAloudChoices;
const $ = q => document.querySelector(q);
const local = chrome.storage.local;
const s = await local.get(['key', 'voice', 'speed', 'color', 'count', 'limits']);
if (!s.key)
  $('h1').after($('#google'));  // without a key the voice on this computer reads: then Google's voices are
                                // what this page has to offer, and they come first
$('#key').value = s.key || '';
keyField($('#key'), $('#said'), show);
document.querySelectorAll('.here').forEach(x => x.textContent = C.here);
// the voice, with Google's own sample of it; while one plays, another voice in the list is heard at once
async function show(keyed) {
  const v = (await local.get('voice')).voice || 'Charon';
  document.body.classList.toggle('free', !keyed);
  $('#voice').innerHTML = Object.entries(keyed ? C.voices : C.mac)
                              .map(([n, is]) => `<option value="${n}">${n}, ${is}</option>`)
                              .join('');
  $('#voice').value = keyed ? v : C.stand(v);
}
await show(!!s.key);
const sound = new Audio();
const on = () => {
  $('#hear').textContent = sound.paused || sound.ended ? 'Listen' : 'Stop';
};
const play = () => {
  sound.src = C.sample($('#voice').value);
  sound.defaultPlaybackRate = sound.playbackRate = s.speed || 1;
  sound.play().catch(e => {
    if (e.name !== 'AbortError') $('#hear').textContent = 'No sound';
  });
};
sound.onplay = sound.onpause = sound.onended = on;
$('#hear').onclick = () => sound.paused || sound.ended ? play() : sound.pause();
$('#voice').onchange = e => {
  local.set({voice: e.target.value});
  if (!sound.paused) play();
};
// the marking color, shown on a line of text exactly as on a page
const style = document.createElement('style');
style.textContent = C.css;
document.head.append(style);
const paint = c => {
  CSS.highlights.clear();
  const t = $('#try').firstChild, a = new Range(), w = new Range();
  a.selectNodeContents($('#try'));
  const i = t.data.indexOf('spoken');
  w.setStart(t, i);
  w.setEnd(t, i + 6);
  const h = new Highlight(w);
  h.priority = 1;
  CSS.highlights.set(C.mark(c), new Highlight(a));
  CSS.highlights.set(C.mark(c, 'word'), h);
};
$('.colors').innerHTML =
    Object.entries(C.colors)
        .map(
            ([n, [a, w]]) =>
                `<label title="${n[0].toUpperCase() + n.slice(1)}"><input type="radio" name="color" value="${
                    n}" aria-label="${n}"><span style="--s:${a};--w:${w}"></span></label>`)
        .join('');
$(`.colors [value=${s.color || 'blue'}]`).checked = true;
paint(s.color || 'blue');
$('.colors').onchange = e => {
  local.set({color: e.target.value});
  paint(e.target.value);
};
// Chrome alone may set keys, on its own page; back here the list is fresh again
const NAMES = {
  toggle: 'Start or stop',
  back: 'Previous sentence',
  next: 'Next sentence',
  _execute_action: 'Open or close the bar'
};
const list = async () => {
  const all = await chrome.commands.getAll();
  $('#keys').replaceChildren(...Object.entries(NAMES).flatMap(([n, t]) => {
    const a = document.createElement('dt'), b = document.createElement('dd');
    a.textContent = t;
    b.textContent = all.find(c => c.name === n)?.shortcut || 'none';
    return [a, b];
  }));
};
list();
addEventListener('focus', list);
$('#change').onclick = () => chrome.tabs.create({url: 'chrome://extensions/shortcuts'});
// Google counts 10 a day for each of its two voice models with a free key (seen in Google AI Studio, December
// 2026); another number comes from Google's answer when a limit is reached
const today = new Date().toLocaleDateString('en-CA', {timeZone: 'America/Los_Angeles'});
const n = s.count?.day === today ? s.count.n : {};
$('#used').textContent = `${MODELS.reduce((a, m) => a + Math.min(n[m] || 0, s.limits?.[m] || 10), 0)} of ${
    MODELS.reduce((a, m) => a + (s.limits?.[m] || 10), 0)}`;
