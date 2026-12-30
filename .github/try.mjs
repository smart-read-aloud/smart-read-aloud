// Tries the download the way somebody new does: unzip it, load the folder, no key. There is no internet
// while it reads: whatever works here works without sending anything.
//
//   npm install playwright-core
//   node .github/try.mjs smart-read-aloud.zip [folder for pictures]     SPEED=3: read three times as fast

import {execFileSync, spawn} from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';

import {chromium} from 'playwright-core';

const zip = path.resolve(process.argv[2]);
const pictures = process.argv[3] && path.resolve(process.argv[3]);
const windows = process.platform === 'win32';
const mac = process.platform === 'darwin';
const nap = ms => new Promise(ok => setTimeout(ok, ms));
let bad = 0;

function check(what, good, more = '') {
  if (!good) bad++;
  console.log(good ? 'ok  ' : 'BAD ', what, good ? '' : String(more).slice(0, 400));
}

async function until(what, ms = 30000) {
  for (const start = Date.now(); Date.now() - start < ms; await nap(50)) {
    const found = await Promise.resolve(what()).catch(() => null);
    if (found) return found;
  }
  return null;
}

// ---- unzip, with what the computer itself uses for a double click
function unzip() {
  const downloads = fs.mkdtempSync(path.join(os.tmpdir(), 'downloads-'));
  const copy = path.join(downloads, 'smart-read-aloud.zip');
  fs.copyFileSync(zip, copy);
  const folder = path.join(downloads, 'smart-read-aloud');
  if (windows) {
    // "Extract all" makes a folder named like the zip and copies into it
    const shell = `$s = New-Object -ComObject Shell.Application;
      New-Item -ItemType Directory '${folder}' | Out-Null;
      $s.NameSpace('${folder}').CopyHere($s.NameSpace('${copy}').Items(), 20)`;
    execFileSync('powershell', ['-NoProfile', '-Command', shell], {stdio: 'inherit'});
  } else if (mac) {
    // The Mac's own unpacker may be open already, so the folder is waited for, not the program: it is complete when it holds every file of the zip
    const all = execFileSync('unzip', ['-Z1', copy], {encoding: 'utf8'}).split('\n').filter((f) => f && !f.endsWith('/')).length;
    const there = () => fs.existsSync(folder) ? fs.readdirSync(folder, {recursive: true, withFileTypes: true}).filter((f) => f.isFile()).length : 0;
    execFileSync('open', ['-g', '-a', 'Archive Utility', copy]);
    for (let i = 0; i < 60 && there() < all; i++) execFileSync('sleep', ['0.5']);
    if (there() < all) execFileSync('ditto', ['-xk', copy, folder]);  // no screen to open it on
  } else {
    execFileSync('unzip', ['-q', copy, '-d', folder]);
  }
  return {downloads, folder};
}

// ---- a page like any other: a heading, a paragraph, a table, some more text
const PAGE = `<!doctype html><html lang="en"><meta charset="utf-8"><title>Tea and coffee</title>
<style>body{max-width:620px;margin:40px auto;font:18px/1.6 Georgia,serif}td,th{padding:4px 24px 4px 0;text-align:left}</style>
<h1>Tea and coffee</h1>
<p id="start">Both drinks hold caffeine, but not the same amount. A cup of coffee has about 95 mg, a cup of
black tea about half of that. How strong a cup gets depends on the leaves or beans, on the water and on the time.</p>
<table><thead><tr><th>Drink</th><th>Caffeine</th><th>Water</th></tr></thead><tbody>
<tr><td>Coffee</td><td>95 mg</td><td>Just under boiling</td></tr>
<tr><td>Black tea</td><td>47 mg</td><td>Boiling</td></tr>
<tr><td>Green tea</td><td>28 mg</td><td>80 °C</td></tr></tbody></table>
<p>Whoever drinks a cup late in the day may sleep badly, since half of the caffeine is still in the blood
about five hours later. Decaffeinated coffee is not free of it either: a cup holds 2 to 5 mg.</p></html>`;

const {downloads, folder} = unzip();
await until(() => fs.existsSync(path.join(folder, 'manifest.json')));
// Windows goes on copying after the command has returned: the folder is complete when it holds as much as the
// list of files at the end of the zip says
function promised() {
  const b = fs.readFileSync(zip);
  const end = b.lastIndexOf(Buffer.from('PK\x05\x06', 'latin1'));
  let sum = 0;
  for (let left = b.readUInt16LE(end + 10), at = b.readUInt32LE(end + 16); left--;) {
    sum += b.readUInt32LE(at + 24);
    at += 46 + b.readUInt16LE(at + 28) + b.readUInt16LE(at + 30) + b.readUInt16LE(at + 32);
  }
  return sum;
}
const sizeOf = dir => fs.readdirSync(dir, {recursive: true, withFileTypes: true})
                          .reduce((n, f) => n + (f.isFile() ? fs.statSync(path.join(f.parentPath, f.name)).size : 0), 0);
const whole = promised();
let size = 0;
await until(async () => {
  size = sizeOf(folder);
  return size === whole;
}, 900000);
check('everything in the zip is unpacked', size === whole, `${size} of ${whole} bytes`);
const both = fs.existsSync(path.join(folder, 'lib', 'kokoro'));  // Heart and Michael are in it
const manifest = JSON.parse(fs.readFileSync(path.join(folder, 'manifest.json')));
check('the folder from the zip holds the extension itself, no second folder in it', manifest.name === 'Smart Read Aloud');
console.log(`     version ${manifest.version}, ${(size / 1e6).toFixed(1)} MB, ${os.type()} ${os.release()}, ${os.cpus().length} x ${os.cpus()[0]?.model}`);

// ---- Chrome with a new, empty profile
const programs = windows ? [
  path.join(process.env.ProgramFiles, 'Google/Chrome/Application/chrome.exe'),
  path.join(process.env['ProgramFiles(x86)'], 'Google/Chrome/Application/chrome.exe'),
  path.join(process.env['ProgramFiles(x86)'], 'Microsoft/Edge/Application/msedge.exe'),
] : mac ? ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'] : ['/usr/bin/google-chrome'];
const program = process.env.BROWSER_PROGRAM || programs.find(p => fs.existsSync(p));
const site = http.createServer((_, answer) => {
  answer.setHeader('Content-Type', 'text/html; charset=utf-8');
  answer.end(PAGE);
});
await new Promise(ok => site.listen(0, '127.0.0.1', ok));
const chrome = spawn(program, [
  '--headless=new', '--mute-audio', '--no-first-run', '--no-default-browser-check',
  '--disable-features=HardwareMediaKeyHandling',  // the play key stays with whoever sits at this computer
  '--user-data-dir=' + path.join(downloads, 'profile'), '--window-size=1100,800',
  '--remote-debugging-pipe', '--remote-debugging-port=0', '--enable-unsafe-extension-debugging',
  '--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE 127.0.0.1',  // no internet
  'about:blank'
], {stdio: ['ignore', 'ignore', 'pipe', 'pipe', 'pipe']});
let count = 0, rest = '';
const waiting = new Map();
chrome.stdio[4].on('data', data => {
  const messages = (rest + data).split('\0');
  rest = messages.pop();
  for (const m of messages.map(m => JSON.parse(m))) waiting.get(m.id)?.(m);
});
const ask = (method, params = {}) => new Promise((ok, no) => {
  const id = ++count;
  waiting.set(id, m => m.error ? no(new Error(m.error.message)) : ok(m.result));
  chrome.stdio[3].write(JSON.stringify({id, method, params}) + '\0');
});

try {
  const address = await new Promise((ok, no) => {
    let said = '';
    chrome.stderr.on('data', data => {
      const found = (said += data).match(/DevTools listening on (ws:\S+)/);
      if (found) ok(found[1]);
    });
    setTimeout(() => no(new Error('Chrome did not start: ' + said.slice(0, 300))), 60000).unref();
  });
  const browser = await chromium.connectOverCDP(address);
  const all = browser.contexts()[0];
  console.log('     ' + path.basename(program), browser.version());
  const picture = async (page, name) => pictures && page.screenshot({path: path.join(pictures, `${name}-${process.platform}.png`)});
  if (pictures) fs.mkdirSync(pictures, {recursive: true});

  // ---- chrome://extensions: Developer mode on, "Load unpacked"
  const extensions = all.pages()[0] || await all.newPage();
  await extensions.goto('chrome://extensions');
  await until(() => extensions.evaluate(() => !!chrome.developerPrivate));
  await extensions.evaluate(() => chrome.developerPrivate.updateProfileConfiguration({inDeveloperMode: true}));
  const {id} = await ask('Extensions.loadUnpacked', {path: folder});
  const first = await until(() => all.pages().find(p => p.url().endsWith('/welcome.html')));
  check('the first screen opens by itself', first);
  await first.bringToFront();

  const bar = (page, part) => page.evaluate(q => document.querySelector('read-aloud-bar')?.shadowRoot.querySelector(q)?.textContent, part);
  const says = (page, text, ms) => until(async () => await bar(page, '.say') === text, ms);
  // reads to the end and tells how long it took to the first word, and how long the voice was too slow
  async function read(page, start) {
    if (process.env.SPEED) {
      await page.evaluate(speed => {
        const slider = document.querySelector('read-aloud-bar').shadowRoot.querySelector('.speed');
        slider.value = speed;
        slider.dispatchEvent(new Event('input'));
      }, process.env.SPEED);
    }
    const from = Date.now();
    await page.click(start);
    const spoke = await until(() => page.evaluate(() => CSS.highlights.has('read-aloud-word')), 90000);
    const first = Date.now() - from;
    let late = 0, sentences = new Set(), done = false;
    for (let last = Date.now(); spoke && !done && Date.now() - from < 240000; await nap(50)) {
      const now = await page.evaluate(() => ({
        say: document.querySelector('read-aloud-bar').shadowRoot.querySelector('.say').textContent,
        sentence: String([...(CSS.highlights.get('read-aloud') || [''])][0])
      }));
      if (now.say === 'Loading') late += Date.now() - last;
      if (now.sentence) sentences.add(now.sentence.replace(/\s+/g, ' ').trim());
      last = Date.now();
      done = now.say === 'Finished';
      if (now.say === 'Paused') break;  // nobody here pressed pause
    }
    return {spoke, first, late, done, sentences: [...sentences], took: Date.now() - from - first};
  }
  const tell = r => console.log(`     first word after ${(r.first / 1000).toFixed(1)} s, then ${(r.took / 1000).toFixed(1)} s of reading, ${(r.late / 1000).toFixed(1)} s of them waiting for the voice; ${r.sentences.length} sentences marked`);

  // ---- the first screen
  check('its bar waits for a click on a paragraph', await says(first, 'Click a paragraph to start'), await bar(first, '.say'));
  await first.hover('p >> nth=0');
  await nap(300);
  await picture(first, 'first-screen');
  await first.setViewportSize({width: 1366, height: 641});  // a small laptop
  const covered = await first.evaluate(() => {
    const bar = document.querySelector('read-aloud-bar').getBoundingClientRect();
    return [...document.querySelectorAll('h1,h2,p,li,table,input,button')].filter(x => {
      const r = x.getBoundingClientRect();
      return x.checkVisibility() && r.bottom > bar.top && r.top < bar.bottom && r.right > bar.left && r.left < bar.right;
    }).map(x => x.id || x.textContent.slice(0, 30));
  });
  check('in the window of a small laptop its bar covers nothing', !covered.length, covered.join(' | '));
  const said = await first.evaluate(() => ReadAloudText.from(document.querySelector('p')).said.map(s => s.text));
  check('its table is told in sentences', said.includes('For hospital coffee, the price is low and the taste is bad.'), said.join(' | '));
  const one = await read(first, 'p >> nth=0');
  check('a click reads it out, to the end', one.spoke && one.done, JSON.stringify(one));
  tell(one);
  // Heart needs a graphics chip that is fast enough; where there is none Zoey reads
  const adapter = await first.evaluate(async () => !!await navigator.gpu?.requestAdapter());
  const voice = await bar(first, '#voice');
  check('in the right voice', both ? voice === 'Zoey' || adapter && voice === 'Heart' : voice === 'Preston', voice);
  console.log(`     ${voice} read, ${adapter ? 'with' : 'without'} a graphics chip`);

  // ---- any other page: the icon is pressed, then a paragraph
  const page = await all.newPage();
  await page.goto(`http://127.0.0.1:${site.address().port}/`);
  await page.bringToFront();
  const tabs = (await ask('Target.getTargets', {filter: [{type: 'tab'}]})).targetInfos;
  const target = tabs.find(t => t.url.startsWith('http://127.0.0.1'));
  await ask('Extensions.triggerAction', {id, targetId: target.targetId});
  check('the icon opens the bar on another page', await says(page, 'Click a paragraph to start'), await bar(page, '.say'));
  const two = await read(page, '#start');
  check('a click reads from there to the end, table and all', two.spoke && two.done && two.sentences.length >= 8, JSON.stringify(two));
  tell(two);
  await page.evaluate(() => scrollTo(0, 0));

  // ---- the settings, and what Chrome has to complain about
  const settings = await all.newPage();
  await settings.goto(`chrome-extension://${id}/options.html`);
  const voices = await until(() => settings.evaluate(() => [...document.querySelector('#voice').options].map(o => o.value).join()));
  check('the settings offer the voices of the computer', voices === (both ? 'Heart,Michael,' : '') + 'Preston,Zoey', voices);
  await picture(settings, 'settings');
  const info = await extensions.evaluate(id => chrome.developerPrivate.getExtensionInfo(id), id);
  const errors = [...info.manifestErrors, ...info.runtimeErrors].map(e => e.message);
  // Chrome's own words for a computer without a graphics chip, such as the ones GitHub lends out
  const chip = errors.filter(e => /No available adapters|WebGPU Context Provider/.test(e));
  check('Chrome shows no error', errors.length === chip.length, JSON.stringify(errors));
  if (chip.length) console.log('     no graphics chip here: the voice runs on the processor alone');
  console.log('     permissions Chrome shows: ' + JSON.stringify(info.permissions.simplePermissions.map(p => p.message)));
  await browser.close();
} catch (e) {
  bad++;
  console.log('BAD  stopped:', e.message.split('\n')[0]);
} finally {
  chrome.kill();
  site.close();
  await nap(1000);
  fs.rmSync(downloads, {recursive: true, force: true, maxRetries: 10, retryDelay: 500});
}
console.log(bad ? bad + ' BAD' : 'all fine');
process.exit(bad ? 1 : 0);
