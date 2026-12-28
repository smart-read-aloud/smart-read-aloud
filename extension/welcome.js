// The first screen: it is its own first page to read. The bar is open on it from the start, and Google's
// voices are offered with one's own key. It stands before the reader's scripts, so that it hears a click
// first: a link opens here, also while the bar waits for a paragraph
addEventListener('click', e => {
  if (e.target.closest('a')) e.stopImmediatePropagation();
}, true);
// the background puts its scripts into other pages; this one has them already
chrome.runtime.onMessage.addListener((m, _, answer) => {
  if (m.type === 'pdf?') answer('welcome');
});
addEventListener('DOMContentLoaded', async () => {
  const $ = q => document.querySelector(q);
  const {keyField} = await import('./key.js');
  keyField($('#key'), $('#said'));
  // a voice of Google's, heard before a key is fetched: its sample comes from Google only when this is
  // pressed
  const sound = new Audio();
  const on = () => {
    const off = sound.paused || sound.ended;
    $('#hear path').setAttribute('d', off ? 'M5 3l12 7-12 7z' : 'M4 4h12v12H4z');
    $('#hear span').textContent = off ? 'Hear one' : 'Stop';
  };
  sound.onplay = sound.onpause = sound.onended = on;
  $('#hear').onclick = () => {
    if (!sound.paused && !sound.ended) return sound.pause();
    sound.src ||= ReadAloudChoices.sample('Charon');
    sound.play().catch(() => { $('#hear span').textContent = 'No connection'; });
  };
  // the bar opens once Chrome calls the page complete: earlier, the background would take it for a page that
  // has just changed under an open bar
  while ((await chrome.tabs.getCurrent())?.status !== 'complete') await new Promise(ok => setTimeout(ok, 50));
  chrome.runtime.sendMessage({type: 'welcome'});
});
