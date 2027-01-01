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
  const {voice: v, back, stars = [], by, why} = await chrome.runtime.sendMessage({type: 'chosen'});
  $('#back').textContent = back ?
      `Google's free readings are used up for today. ${back} reads again when there are new ones.` :
      by && why === 'slow' ?
      `This ${C.here} is too slow for ${v} at the speed that is set. ${by} reads instead.` :
      by && why === 'chip' ? `${v} did not start on this ${C.here}. ${by} reads instead.` :
                             '';
  document.body.classList.toggle('free', !keyed);
  const all = Object.entries(keyed ? C.voices : C.mac);
  const line = ([n, is]) => `<option value="${n}">${n}, ${is}</option>`;
  const top = keyed ? all.filter(([n]) => stars.includes(n)) : [];
  $('#voice').innerHTML = top.length ?
      `<optgroup label="Favorites">${top.map(line).join('')}</optgroup><optgroup label="All voices">${
          all.filter(x => !top.includes(x)).map(line).join('')}</optgroup>` :
      all.map(line).join('');
  $('#voice').value = v;
  const on = stars.includes(v);
  $('#star').classList.toggle('on', on);
  $('#star').title = on ? `Take ${v} off your favorites` : `Make ${v} a favorite`;
  $('#star').setAttribute('aria-pressed', on);
}
await show(!!s.key);
chrome.storage.onChanged.addListener(async c => {
  if (c.voice || c.back || c.stars || c.chip) show(!!(await local.get('key')).key);
});  // taken or starred here or in the bar
$('#star').onclick = async () => {
  const v = $('#voice').value, {stars = []} = await local.get('stars');
  local.set({stars: stars.includes(v) ? stars.filter(x => x !== v) : [...stars, v]});
};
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
$('#voice').onchange = async e => {
  const was = !sound.paused;
  await chrome.runtime.sendMessage({type: 'do', save: {voice: e.target.value}});
  if (was) play();
};  // asked before the saving: the sample may end while it is saved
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
