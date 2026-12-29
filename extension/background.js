// Starts the reader on a page and passes messages between the page and the player.
import {MODELS} from './gemini.js';
import './choices.js';
const DEF = {
  speed: 1,
  color: 'blue'
};
const local = chrome.storage.local;
const session = chrome.storage.session;
const day = () => new Date().toLocaleDateString(
    'en-CA', {timeZone: 'America/Los_Angeles'});  // Google's free readings start again at midnight there
async function used() {
  const {count} = await local.get('count');
  return count?.day === day() ? count : {day: day(), n: {}, out: {}};
}
let line = Promise.resolve();
const inTurn = f => line = line.then(f, f);  // one note after the other, so none overwrites another
const say = (tab, m) => chrome.tabs.sendMessage(tab, m).catch(() => null);
const reading = async () => (await session.get('tab')).tab;
const keys = async () => Object.fromEntries((await chrome.commands.getAll()).map(c => [c.name, c.shortcut]));

// what was chosen. Without a key of one's own a voice on this computer reads, and nothing is sent anywhere;
// with one, Google's
const chosen = async () => {
  const {key, ...s} = await local.get(['key', 'voice', 'speed', 'place', 'color']);
  const v = s.voice || 'Charon';
  return {...DEF, ...s, voice: key ? v : ReadAloudChoices.stand(v), keyed: !!key};
};

// ---- opening the bar
async function start(tab, how, text) {
  if (how === 'button' && await say(tab.id, {type: 'close'})) return;  // the button on the open bar closes it
  const own = await say(tab.id, {type: 'pdf?'});
  if (own) return begin(tab.id, own === 'welcome' ? 'button' : how);
  if (await isPdf(tab.id)) return how === 'ready' ? gone(tab.id) : openPdf(tab.id, text);
  try {
    await chrome.scripting.executeScript(
        {target: {tabId: tab.id}, files: ['choices.js', 'text.js', 'reader.js']});
    await chrome.scripting.insertCSS({target: {tabId: tab.id}, css: ReadAloudChoices.css});
    await chrome.action.setBadgeText({tabId: tab.id, text: ''});
  } catch {
    if (how === 'ready') return gone(tab.id);
    await chrome.action.setBadgeText({tabId: tab.id, text: 'no'});
    return chrome.action.setTitle({tabId: tab.id, title: 'Chrome does not let extensions read this page'});
  }
  begin(tab.id, how);
}
async function begin(id, how) {
  await session.set({shown: id});
  const set = await chosen();
  say(id, {type: 'start', how, set, keys: await keys()});
  await player();
  if (!set.keyed) chrome.runtime.sendMessage({to: 'player', type: 'wake'}).catch(() => {});
}  // without a key the computer's voice is sure to be needed: it wakes up while a paragraph is being chosen
// a PDF: no extension may read Chrome's own viewer, but Chrome lets one show PDFs itself. That is switched on
// for one moment, while this tab loads its file anew
const viewer = on =>
    chrome.mimeHandler?.setMimeHandlerOptions('application/pdf', {enabled: on}).catch(() => {});
async function isPdf(id) {
  if (!chrome.mimeHandler) return false;
  try {
    return (await chrome.scripting.executeScript({target: {tabId: id}, func: () => document.contentType}))[0]
               ?.result === 'application/pdf';
  } catch (e) {
    return !/chrome|gallery|devtools|webstore|edge:|about:|error page/i.test(e.message);
  }
}  // a file on this computer may not be looked into, but it may be shown
async function openPdf(id, text) {
  const at = Date.now();
  await session.set({pdf: {id, text, at}});
  await viewer(true);
  await chrome.tabs.reload(id);
  setTimeout(async () => {
    if ((await session.get('pdf')).pdf?.at !== at) return;
    await viewer(false);
    await session.remove('pdf');
    chrome.action.setBadgeText({tabId: id, text: 'no'});
  }, 8000);
}
const pdf = async (id, m) => {
  if (m.step === 'here') {
    await viewer(false);
    chrome.action.setBadgeText({tabId: id, text: ''});
    const {pdf: p} = await session.get('pdf');
    await session.remove('pdf');
    return void await session.set({pdfText: p?.text || ''});
  }
  if (m.step === 'ready') return {text: (await session.get('pdfText')).pdfText};
  if (m.step === 'failed') return void chrome.action.setBadgeText({tabId: id, text: 'no'});
  await begin(id, m.how);
  if (m.empty)
    say(id, {type: 'state', state: 'nothing', why: 'This PDF is a scan: pictures only, no text to read'});
};
chrome.action.onClicked.addListener(tab => start(tab, 'button'));
chrome.commands.onCommand.addListener(async (what, tab) => {
  if (what === 'toggle') return start(tab, 'key');
  const id = await reading();
  if (id) say(id, {type: 'step', by: what === 'back' ? -1 : 1});
});
chrome.runtime.onInstalled.addListener(async ({reason}) => {
  chrome.contextMenus.create(
      {id: 'sel', title: 'Read this selection aloud', contexts: ['selection']},
      () => chrome.runtime.lastError);
  if (reason === 'install' && !(await local.get('key')).key) chrome.tabs.create({url: 'welcome.html'});
});  // the first screen: Chrome's own page of extensions, where one stands after installing, cannot be read
chrome.contextMenus.onClicked.addListener((info, tab) => start(tab, 'selection', info.selectionText));
// a new page on the same site: the bar comes back and waits for play; on another site Chrome keeps us out
// until the button is pressed
chrome.tabs.onUpdated.addListener(async (id, c) => {
  if (c.status !== 'complete') return;
  if ((await session.get('shown')).shown !== id) return fresh();
  if (await say(id, {type: 'here'})) return;
  start({id}, 'ready');
});
chrome.tabs.onRemoved.addListener(async id => {
  if ((await session.get('shown')).shown === id || await reading() === id) gone(id);
});

// ---- the hidden player. Chrome closes a page opened for sound alone after 30 silent seconds; this one also
// makes and holds the pieces of sound (BLOBS), so it stays until the bar is closed
let making;
const there = () => chrome.offscreen.hasDocument();
const player = async () => {
  if (!await there())
    await (making ||= chrome.offscreen
                          .createDocument({
                            url: 'player.html',
                            reasons: ['AUDIO_PLAYBACK', 'BLOBS'],
                            justification: 'Plays the voice and holds its sound'
                          })
                          .finally(() => making = null));
};
// a reading that was stopped early goes on in it until all of it is kept: then it says so (rested), and only
// then it is closed
const leave = async () => {
  await session.remove('tab');
  if (!await there()) return;
  const rest = await chrome.runtime.sendMessage({to: 'player', what: 'stop'}).catch(() => true);
  if (rest !== false && !await reading()) await chrome.offscreen.closeDocument().catch(() => {});
};
// the bar of this tab is gone, and with it what it read
const gone = async tab => {
  if ((await session.get('shown')).shown === tab) await session.remove('shown');
  const id = await reading();
  if (!id || id === tab) await leave();
  await fresh();
};
// newer files on this computer are taken over by themselves while no bar is open and nothing is still to be
// kept
async function fresh() {
  if ((await session.get('shown')).shown || await there()) return;
  try {
    const v =
        (await (await fetch(chrome.runtime.getURL('manifest.json'), {cache: 'no-store'})).json()).version;
    if (v !== chrome.runtime.getManifest().version) chrome.runtime.reload();
  } catch {
  }
}
fresh();

chrome.runtime.onMessage.addListener((m, from, answer) => {
  if (m.to === 'player') return;
  (async () => {
    const tab = from.tab?.id;
    if (m.type === 'read') {
      const old = await reading();
      if (old && old !== tab) say(old, {type: 'state', state: 'stopped'});
      await session.set({tab});
      await player();
      const {key} = await local.get('key'), u = await used(), set = await chosen();
      await chrome.runtime.sendMessage({
        to: 'player',
        type: 'read',
        parts: m.parts,
        asides: m.asides,
        at: m.at,
        key,
        ...set,
        models: !key || ReadAloudChoices.mac[set.voice] ? [] : MODELS.filter(x => !u.out[x])
      });
    } else if (m.type === 'do') {
      if (m.save) await local.set(m.save);
      if (!m.what || await reading() !== tab) return true;
      if (!await there()) return {gone: true};
      const sent = chrome.runtime.sendMessage({...m, to: 'player'});
      if (m.what === 'stop')
        sent.catch(() => {});
      else
        await sent;
    } else if (m.type === 'spent')
      await inTurn(async () => {
        const u = await used();
        if (m.out) {
          u.out[m.model] = true;
          if (m.limit) await local.set({limits: {...(await local.get('limits')).limits, [m.model]: m.limit}});
        } else
          u.n[m.model] = (u.n[m.model] || 0) + 1;
        await local.set({count: u});
      });
    else if (m.type === 'closed')
      gone(tab);
    else if (m.type === 'rested') {
      if (!(await session.get('shown')).shown && !await reading()) gone();
    } else if (m.type === 'sample') {
      await player();
      return chrome.runtime.sendMessage(
          {to: 'player', type: 'sample', voice: m.voice, speed: (await local.get('speed')).speed || 1});
    }  // answers when the sample is over
    else if (m.type === 'welcome')
      await begin(tab, 'button');
    else if (m.type === 'pdf')
      return await pdf(tab, m) || true;
    else if (m.type === 'settings')
      chrome.runtime.openOptionsPage();
    else if (m.to === 'page') {
      const id = await reading();
      if (id) say(id, {...m, to: undefined});
    }
    return true;
  })().then(answer, e => answer({error: String(e)}));
  return true;
});
