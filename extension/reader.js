// The bar on the page: choosing where to start, the controls, and the highlight on the sentence being read.
// put into a page by an older background than these files (they came while a bar was open): that one is told
// to take over the new version; the next press works
if (!globalThis.ReadAloudChoices)
  chrome.runtime.sendMessage({type: 'closed'});
else
  globalThis.ReadAloudBar ||= (() => {
    const T = ReadAloudText;
    const C = ReadAloudChoices;
    const H = part => C.mark(set.color, part);
    const alive = () => !!chrome.runtime?.id;
    const send = m => alive() ? chrome.runtime.sendMessage(m).catch(() => {}) : Promise.resolve(gone());
    const PART = 500;
    let S = [];
    let parts = [];
    let asides = [];
    let state = 'idle';
    let set = {voice: 'Charon', speed: 1, color: 'blue'};
    let keys = {};
    let host;
    let ui;
    let box;
    let here = null;
    const SAYS = {
      pick: 'Click a paragraph to start',
      waiting: 'Loading',
      playing: '',
      paused: 'Paused',
      done: 'Finished',
      nothing: 'No text here',
      stopped: ''
    };
    const WHY = {
      key: 'Google did not accept the key. Open settings',
      offline: 'No connection',
      voice: 'The voice is not answering',
      first: 'Getting the voice ready (first time only)'
    };
    const svg = p => `<svg viewBox="0 0 20 20" width="20" height="20" fill="currentColor">${p}</svg>`;
    const PLAY = svg('<path d="M5 3l12 7-12 7z"/>');
    const PAUSE = svg('<path d="M4 3h4v14H4zM12 3h4v14h-4z"/>');
    const HEAR = svg('<path d="M7 5l8 5-8 5z"/>');
    const HUSH = svg('<path d="M6 6h8v8H6z"/>');
    const STAR = svg('<path d="M10 2.6l2.3 4.7 5.2.7-3.8 3.6.9 5.1-4.6-2.5-4.6 2.5.9-5.1L2.5 8l5.2-.7z"/>');
    const COG = svg(
        '<path fill-rule="evenodd" d="M8.4 4.1L8.6 2.0L11.4 2.0L11.6 4.1L13.0 4.7L14.7 3.4L16.6 5.3L15.3 7.0L15.9 8.4L18.0 8.6L18.0 11.4L15.9 11.6L15.3 13.0L16.6 14.7L14.7 16.6L13.0 15.3L11.6 15.9L11.4 18.0L8.6 18.0L8.4 15.9L7.0 15.3L5.3 16.6L3.4 14.7L4.7 13.0L4.1 11.6L2.0 11.4L2.0 8.6L4.1 8.4L4.7 7.0L3.4 5.3L5.3 3.4L7.0 4.7zM10 7.2a2.8 2.8 0 1 0 0 5.6 2.8 2.8 0 0 0 0-5.6z"/>');
    function show() {
      if (host?.isConnected) return;
      document.querySelectorAll('read-aloud-bar').forEach(x => x.remove());
      const k = n => keys[n] ? ` (${keys[n]})` : '';
      host = document.createElement('read-aloud-bar');
      const r = host.attachShadow({mode: 'open'}), css = new CSSStyleSheet();
      css.replaceSync(
          `:host{all:initial;position:fixed;z-index:2147483647;left:50%;bottom:64px;transform:translateX(-50%)}
      .bar{display:flex;align-items:center;gap:4px;height:44px;padding:0 8px;background:#20262b;color:#f2f4f5;border:1px solid #55616a;border-radius:6px;font:14px/1 system-ui,sans-serif;cursor:grab;user-select:none}
      button{all:unset;box-sizing:border-box;min-width:32px;height:32px;display:grid;place-items:center;border-radius:4px;cursor:pointer;color:inherit}button:hover{background:#38424a}button:focus-visible{outline:2px solid var(--c)}
      .say{padding:0 10px;white-space:nowrap}.say:empty{display:none}.say.fix{text-decoration:underline;cursor:pointer}.bar.pick>:not(.say):not(.vbox):not(#settings):not(#close){display:none}.line{width:1px;height:24px;background:#55616a;margin:0 4px}.sbox{position:relative}.pop{position:absolute;left:50%;bottom:100%;transform:translateX(-50%);padding-bottom:12px;visibility:hidden;transition:visibility 0s .25s}.down .pop{bottom:auto;top:100%;padding:12px 0 0}.in{display:flex;align-items:center;height:36px;padding:0 14px;background:#20262b;border:1px solid #55616a;border-radius:6px}.sbox:not(.shut):is(:hover,.hold,:has(:focus-visible)) .pop{visibility:visible;transition-delay:0s}.speed{appearance:none;width:200px;height:4px;margin:0;border-radius:2px;cursor:pointer;background:linear-gradient(var(--c),var(--c)) 0/var(--f) 100% no-repeat #55616a}.speed::-webkit-slider-thumb{appearance:none;width:14px;height:14px;border-radius:50%;background:#f2f4f5}.speed:focus-visible{outline:2px solid var(--c);outline-offset:6px}.num{min-width:52px;font-variant-numeric:tabular-nums}#voice{padding:0 6px}.vbox.open .pop{visibility:visible;transition-delay:0s}.list{display:block;height:auto;max-height:260px;overflow-y:auto;overscroll-behavior:contain;padding:4px;cursor:default;color-scheme:dark;scrollbar-width:thin;scrollbar-color:#55616a transparent}.row{display:flex}.row .take{display:flex;justify-content:start;align-items:baseline;gap:8px;min-width:190px;padding:9px 12px 0 6px}.take small{font-size:12px;opacity:.75;white-space:nowrap}.row.on{background:#2f3940;border-radius:4px}.row.on .take{color:var(--c)}.row .take{flex:1}.hear svg,.star svg{width:16px;height:16px}.star{opacity:0}.star svg{fill:none;stroke:currentColor;stroke-width:1.5;stroke-linejoin:round}.row:hover .star,.star:focus-visible,.star.on{opacity:1}.star.on svg{fill:currentColor}.cut{display:block;height:1px;margin:4px 8px;background:#55616a}.list:not(.stars) .cut,.free .star,.list:not(.free) .more,.free .row:not(.own){display:none}.more .take{padding-left:38px}`);
      r.adoptedStyleSheets = [css];
      r.innerHTML = `<div class="bar"><button id="back" title="Previous sentence${k('back')}">${
          svg('<path d="M3 3h3v14H3zM17 3v14L7 10z"/>')}</button><button id="play" title="Play or pause${
          k('toggle')}"></button><button id="next" title="Next sentence${k('next')}">${
          svg('<path d="M14 3h3v14h-3zM3 3v14l10-7z"/>')}</button><span class="say" role="status"></span><i class="line"></i><span class="sbox"><button class="num" title="Speed"></button><span class="pop"><span class="in"><input class="speed" type="range" min="0.5" max="3" step="0.05" aria-label="Speed"></span></span></span><i class="line"></i><span class="sbox vbox shut"><button id="voice" title="Voice" aria-expanded="false"></button><span class="pop"><span class="in list">${
          Object.entries(C.voices)
              .map(
                  ([v, is]) => `<span class="row${C.mac[v] ? ' own' : ''}" data-v="${
                      v}"><button class="hear" title="Hear ${v}">${HEAR}</button><button class="take">${
                      v}<small>${is}</small></button><button class="star">${STAR}</button></span>`)
              .join(
                  '')}<i class="cut"></i><span class="row own more"><button class="take" title="Open settings">Google's voices<small>need a key</small></button></span></span></span></span><button id="settings" title="Settings">${
          COG}</button><button id="close" title="Close">${
          svg('<path d="M5 3.6L10 8.6l5-5L16.4 5l-5 5 5 5-1.4 1.4-5-5-5 5L3.6 15l5-5-5-5z"/>')}</button></div>`;
      ui = q => r.querySelector(q);
      document.documentElement.append(host);
      named();
      box = document.createElement('read-aloud-bar');
      box.style.cssText =
          'all:initial;position:fixed;pointer-events:none;z-index:2147483646;border:2px solid;border-radius:3px;display:none';
      document.documentElement.append(box);
      tint();
      ui('#play').onclick = () => toggle();
      ui('#back').onclick = () => step(-1);
      ui('#next').onclick = () => step(1);
      ui('#close').onclick = close;
      ui('#settings').onclick = () => send({type: 'settings'});
      ui('.say').onclick = () => ui('.say').classList.contains('fix') && send({type: 'settings'});
      ui('.speed').oninput = e => speed(+e.target.value - set.speed);
      const sb = ui('.sbox');
      const rel = () => {
        sb.classList.remove('hold');
        removeEventListener('pointerup', rel, true);
      };
      ui('.speed').onpointerdown = () => {
        sb.classList.add('hold');
        addEventListener('pointerup', rel, true);
      };
      sb.onpointerenter = () => {
        sb.classList.remove('shut');
        sb.classList.toggle('down', host.getBoundingClientRect().top < 70);
      };
      sb.onkeydown = e => {
        if (e.key === 'Escape') {
          sb.classList.add('shut');
          e.stopPropagation();
        } else
          sb.classList.remove('shut');
      };
      ui('#voice').onclick = () => list(!ui('.vbox').classList.contains('open'));
      ui('.list').onclick = e => {
        const b = e.target.closest('button'), v = b?.parentElement.dataset.v;
        if (v)
          b.classList.contains('take') ? take(v) : b.classList.contains('star') ? star(v) : hear(v, b);
        else if (b) {
          list(false);
          send({type: 'settings'});
        }
      };
      ui('.vbox').onkeydown = e => {
        if (e.key === 'Escape' && ui('.vbox').classList.contains('open')) {
          list(false);
          ui('#voice').focus();
          e.stopPropagation();
        }
      };
      ui('.bar').onpointerdown = e => {
        if (e.target.closest('button,input,.pop')) return;
        const b = host.getBoundingClientRect();
        const x = e.clientX - b.left;
        const y = e.clientY - b.top;
        ui('.bar').setPointerCapture(e.pointerId);
        ui('.bar').onpointermove = v => Object.assign(host.style, {
          transform: 'none',
          bottom: 'auto',
          left: Math.min(innerWidth - b.width, Math.max(0, v.clientX - x)) + 'px',
          top: Math.min(innerHeight - b.height, Math.max(0, v.clientY - y)) + 'px'
        });
        ui('.bar').onpointerup = () => {
          ui('.bar').onpointermove = null;
          const p = host.getBoundingClientRect();
          send({type: 'do', save: {place: [p.left / innerWidth, p.top / innerHeight]}});
        };
      };
      if (set.place)
        Object.assign(host.style, {
          transform: 'none',
          bottom: 'auto',
          left: Math.min(innerWidth - 300, set.place[0] * innerWidth) + 'px',
          top: Math.min(innerHeight - 50, set.place[1] * innerHeight) + 'px'
        });
    }
    let by = '', why = '';  // by: the computer's voice that stands in for the chosen one
    const named = () => {
      ui('.list').classList.toggle('free', !set.keyed);
      const other = by && by !== set.voice;
      ui('#voice').textContent = by || set.voice;
      ui('#voice').title = !other ?
          set.back ?
          `Google's free readings are used up for today. ${set.back} reads again when there are new ones` :
          'Voice' :
          why === 'chip' ?
          `${set.voice} did not start on this ${C.here}. ${by} reads instead` :
          why === 'slow' ?
          `This ${C.here} is too slow for ${set.voice} at this speed. ${by} reads instead` :
          why === 'late' ?
          `${set.voice} is still starting. ${by} reads until then` :
          why === 'limit' ?
          `Today's free readings with ${set.voice} are used up. ${by} is on your ${C.here} and has no limit` :
          `Google ${why === 'offline' ? 'cannot be reached' : 'did not answer this time'}. ${by} is on your ${
              C.here}`;
      host.shadowRoot.querySelectorAll('.row').forEach(
          r => r.classList.toggle('on', r.dataset.v === set.voice));
      starred();
    };
    const tint = () => {
      const c = C.colors[set.color];
      host.style.setProperty('--c', c[0]);
      box.style.borderColor = c[2];
    };
    // the list of voices: the arrow plays Google's own sample (no reading), the name takes the voice
    const list = open => {
      const v = ui('.vbox');
      v.classList.toggle('open', open);
      ui('#voice').setAttribute('aria-expanded', open);
      if (!open) return ui('.hear.on') && send({type: 'sample'});
      v.classList.toggle('down', host.getBoundingClientRect().top < 290);
      const l = ui('.list');
      const p = v.querySelector('.pop');
      const top = sort(l);
      const r = ui('.row.on');
      l.scrollTop = top ? 0 : r.offsetTop - l.clientHeight / 2 + 16;
      p.style.marginLeft = 0;
      const b = p.getBoundingClientRect();
      p.style.marginLeft =
          Math.max(8 - b.left, Math.min(0, document.documentElement.clientWidth - 8 - b.right)) + 'px';
    };  // never over the edge of the window
    // the voices with a star stand on top, always in the same order, and the voice in use with them; sorted
    // only when the list opens, so nothing moves under the hand
    const sort = l => {
      const row = v => l.querySelector(`[data-v=${v}]`);
      const all = Object.keys(C.voices);
      const top = set.keyed ? all.filter(v => set.stars?.includes(v)) : [];
      if (top.length && !top.includes(set.voice)) top.push(set.voice);
      l.classList.toggle('stars', !!top.length);
      l.append(
          ...top.map(row), l.querySelector('.cut'), ...all.filter(v => !top.includes(v)).map(row),
          l.querySelector('.more'));
      return top.length;
    };
    const star = v => {
      const had = set.stars || [];
      set.stars = had.includes(v) ? had.filter(x => x !== v) : [...had, v];
      starred();
      send({type: 'do', save: {stars: set.stars}});
    };
    const starred = () => host.shadowRoot.querySelectorAll('.star').forEach(b => {
      const v = b.parentElement.dataset.v, on = !!set.stars?.includes(v);
      b.classList.toggle('on', on);
      b.title = on ? `Take ${v} off your favorites` : `Make ${v} a favorite`;
      b.setAttribute('aria-pressed', on);
    });
    const hear = async (v, b) => {
      if (b.classList.contains('on')) return send({type: 'sample'});
      b.classList.add('on');
      b.innerHTML = HUSH;
      const a = await send({type: 'sample', voice: v});
      b.classList.remove('on');
      b.innerHTML = HEAR;
      if (a?.failed) draw('offline');
    };
    const voiced = v => {
      set.voice = v;
      by = '';
      if (host?.isConnected) named();
    };
    const take = v => {
      list(false);
      if (v === set.voice) return;
      voiced(v);
      send({type: 'do', save: {voice: v}})
          .then(() => S.length && /playing|paused|waiting/.test(state) && read(S.slice(Math.max(0, at))));
    };
    function recolor(to) {
      const had = ['', 'word', 'here'].map(p => {
        const h = CSS.highlights.get(H(p));
        CSS.highlights.delete(H(p));
        return h;
      });
      set.color = to;
      had.forEach((h, i) => h && CSS.highlights.set(H(['', 'word', 'here'][i]), h));
      if (host?.isConnected) tint();
    }
    chrome.storage.onChanged.addListener(c => {
      if (c.stars) {
        set.stars = c.stars.newValue;
        if (host?.isConnected) starred();
      }
      if (c.key) {
        set.keyed = !!c.key.newValue;
        by = '';
        if (host?.isConnected) named();
      }
      if (c.color?.newValue && c.color.newValue !== set.color) recolor(c.color.newValue);
      if (c.back) set.back = c.back.newValue;
      if (c.voice?.newValue && c.voice.newValue !== set.voice)
        voiced(c.voice.newValue);
      else if (c.back && host?.isConnected)
        named();
      if (c.chip && state === 'pick')
        send({type: 'chosen'}).then(x => {
          if (state !== 'pick' || !x) return;
          by = x.by;
          why = x.why;
          named();
        });
    });  // changed in the settings, or Google's voice is back
    function draw(why) {
      ui('.bar').classList.toggle('pick', state === 'pick');
      ui('.say').classList.toggle('fix', why === 'key');
      ui('.say').textContent = why ? WHY[why] || why : SAYS[state] ?? '';
      ui('#play').innerHTML = state === 'playing' || state === 'waiting' ? PAUSE : PLAY;
      ui('.num').textContent = set.speed.toFixed(2).replace(/0$/, '') + '×';
      ui('.speed').style.setProperty('--f', (set.speed - .5) / 2.5 * 100 + '%');
      ui('.speed').value = set.speed;
    }
    const speed = d => {
      set.speed = Math.min(3, Math.max(.5, Math.round((set.speed + d) * 20) / 20));
      send({type: 'do', what: 'speed', value: set.speed, save: {speed: set.speed}});
      draw();
    };
    let at = 0;  // the same reading once more from sentence i; its sound is kept, so it costs no new reading
    const again = i => {
      state = 'waiting';
      draw();
      send({type: 'read', parts, asides, at: at = i});
    };
    const order = async (m, i = at) => {
      const a = await send({type: 'do', ...m});
      if (a?.gone && S.length) again(i);
    };
    const jump = id => {
      if (!S.length) return;
      id = Math.max(0, Math.min(id, S.length - 1));
      state === 'stopped' || state === 'error' ? again(id) : order({what: 'jump', value: id}, at = id);
    };  // at once, so that two quick presses are two sentences
    // back and next: while it is paused only the mark moves, and play starts from there
    const step = d => {
      if (state !== 'paused') return jump(at + d);
      mark(Math.max(0, Math.min(at + d, S.length - 1)));
      send({type: 'do', what: 'move', value: at});
    };
    function toggle() {
      if (state === 'pick')
        return read(here?.isConnected ? T.from(here) : T.from(T.top(), {whole: true, title: true}));
      if (!S.length) return pick();
      if (state === 'error' || state === 'stopped') return again(at);
      order(
          {what: state === 'playing' || state === 'waiting' ? 'pause' : 'resume'}, state === 'done' ? 0 : at);
    }
    const outline = el => {
      here = el;
      if (!el) return box.style.display = 'none';
      const r = el.getBoundingClientRect();
      Object.assign(box.style, {
        display: 'block',
        left: r.left - 5 + 'px',
        top: r.top - 4 + 'px',
        width: r.width + 6 + 'px',
        height: r.height + 4 + 'px'
      });
    };
    const pick = () => {
      state = 'pick';
      draw();
      outline(block([...document.querySelectorAll(':hover')].at(-1)));
    };
    const over = e => {
      if (/pick|paused|done|ready/.test(state) && Date.now() - came > 60000) {
        came = Date.now();
        send({type: 'near'});
      }
      if (state === 'paused') {
        const i = sentenceAt(e);
        return i < 0 ? CSS.highlights.delete(H('here')) :
                       CSS.highlights.set(H('here'), new Highlight(S[i].range));
      }
      if (state === 'pick') outline(target(e));
    };
    let came = Date.now();  // when the mouse last told that something may be read soon: a voice on this
                            // computer that gave its memory back wakes up then
    const target = e => block(document.elementFromPoint(e.clientX, e.clientY));
    const block = el => {
      if (!el || el === host || el.closest('[data-unread]') || el === document.body ||
          el === document.documentElement)
        return null;
      const b = T.blockAt(el);
      return T.words(b.innerText || '') && b.innerText.length < 6000 ? b : null;
    };
    const TOOL = 'button,input,select,textarea,label,summary,[role=button],[contenteditable]';
    const sentenceAt = e => {
      const c = document.caretPositionFromPoint(e.clientX, e.clientY);
      return c ? S.findIndex(
                     s => s.range.isPointInRange(c.offsetNode, c.offset) &&
                         [...s.range.getClientRects()].some(
                             r => e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top - 2 &&
                                 e.clientY <= r.bottom + 2)) :
                 -1;
    };
    function click(e) {
      if (e.composedPath().includes(host) || e.button) return;
      if (ui?.('.vbox.open')) list(false);
      if (e.target.closest(TOOL)) return;
      if (state === 'pick') {
        const el = target(e);
        if (!el) return;
        e.preventDefault();
        e.stopImmediatePropagation();
        return read(T.from(el));
      }
      if (state !== 'paused' || e.target.closest('a[href]') || !getSelection().isCollapsed)
        return;  // while it reads, clicks belong to the page
      const id = sentenceAt(e);
      if (id >= 0) {
        CSS.highlights.delete(H('here'));
        jump(id);
      }
    }
    let root = null;
    function read(from) {
      const said = from.said || from;
      if (from.root) root = from.root;
      box.style.display = 'none';
      if (!said.length) {
        state = 'nothing';
        S = [];
        return draw();
      }
      S = said;
      S.forEach(s => s.was = s.range.toString());
      at = 0;
      state = 'waiting';
      by = '';
      named();
      draw();
      const paras = [];
      said.forEach((s, i) => !i || s.para ? paras.push([s.text]) : paras.at(-1).push(s.text));
      parts = [[]];
      let n = 0;
      for (const p of paras) {
        const w = T.words(p.join(' '));
        if (n && n + w > PART) {
          parts.push([]);
          n = 0;
        }
        parts.at(-1).push(p);
        n += w;
      }
      asides = said.filter(s => s.asides?.length).map(s => [s.text, s.asides]);
      send({type: 'read', parts, asides});
    }
    // other extensions cut the text into new pieces while it is read (AMBOSS marks its terms): then the
    // places are looked up anew
    const solid = t => t.replace(/[\s\u00a0\u200b]+/g, '');
    function word(id, w, second) {
      const p = S[id]?.spots?.[w];
      if (!p) return;
      let r = null;
      try {
        r = new Range();
        r.setStart(p[0], p[1]);
        r.setEnd(p[2], p[3]);
      } catch {
        r = null;
      }
      if (!r || !p[0].isConnected || solid(r.toString()) !== solid(p[4])) {
        if (second || !lookAgain(id)) return;
        return word(id, w, true);
      }
      const h = new Highlight(r);
      h.priority = 1;
      CSS.highlights.set(H('word'), h);
    }
    let looked = 0;
    const lookAgain = id => {
      if (Date.now() - looked < 700) return false;
      looked = Date.now();
      return relook(id);
    };
    // the sentences found again on the page as it is now; true when sentence id is still there
    function relook(id) {
      const there = root.isConnected && root.checkVisibility();
      const now = T.from(there ? root : document.body, {whole: true, all: true}).said;
      let j = 0, found = false;
      S.forEach((x, i) => {
        const k = now.findIndex((y, n) => n >= j && y.text === x.text);
        if (k < 0) return;
        x.range = now[k].range;
        x.spots = now[k].spots;
        x.was = x.range.toString();
        j = k + 1;
        if (i === id) found = true;
      });
      if (found && !there) {
        const el = S[id].range.startContainer;
        root = T.region(el.nodeType === 1 ? el : el.parentElement);
      }
      return found;
    }
    function mark(id) {
      at = id;
      CSS.highlights.delete(H('word'));
      const r = S[id]?.range;
      if (!r) return;
      CSS.highlights.set(H(''), new Highlight(r));
      let el = r.startContainer.nodeType === 1 ? r.startContainer : r.startContainer.parentElement;
      let b = r.getBoundingClientRect();
      let t = 0;
      let z = innerHeight;
      for (let p = el; p; p = p.parentElement)
        if (/(auto|scroll)/.test(getComputedStyle(p).overflowY) && p !== document.body &&
            p !== document.documentElement) {
          const q = p.getBoundingClientRect();
          t = Math.max(t, q.top);
          z = Math.min(z, q.bottom);
        }
      if (b.top < t + 8 || Math.min(b.bottom, b.top + 90) > z - 120)
        el.scrollIntoView({block: 'center', behavior: 'smooth'});
    }
    const clear = () => ['', 'word', 'here'].forEach(p => CSS.highlights.delete(H(p)));
    // the page may change under us: the same text put there anew (marks of another extension, a redrawn page)
    // is followed; another text ends the reading
    const watch = setInterval(() => {
      if (!alive()) return gone();
      const s = S[at];
      if (!s || !root || !/playing|paused|waiting|done/.test(state)) return;
      if (root.isConnected && root.checkVisibility() && s.range.toString() === s.was) return;
      relook(at) ? mark(at) : ready();
    }, 400);
    function gone() {
      clearInterval(watch);
      clear();
      state = 'idle';
      S = [];
      host?.remove();
      box?.remove();
    }  // the extension was updated: this bar has no player any more
    const ready = () => {
      if (S.length) send({type: 'do', what: 'stop'});
      clear();
      S = [];
      state = 'ready';
      if (host?.isConnected) {
        outline(null);
        draw();
      }
    };
    addEventListener('pagehide', () => S.length && ready());
    function close() {
      (S.length ? send({type: 'do', what: 'stop'}).then(() => send({type: 'closed'})) : send({
        type: 'closed'
      })).then(() => globalThis.ReadAloudClosed?.());
      clear();
      state = 'idle';
      S = [];
      host?.remove();
      box?.remove();
    }  // ReadAloudClosed: a PDF goes back to Chrome's own viewer
    addEventListener('mousemove', over, true);
    addEventListener('scroll', () => box && (box.style.display = 'none'), true);
    addEventListener('click', click, true);
    addEventListener('keydown', e => {
      if (e.key === 'Escape' && state === 'pick') ui('.vbox.open') ? list(false) : close();
    }, true);
    chrome.runtime.onMessage.addListener((m, _, answer) => {
      if (m.to) return;
      const open = !!host?.isConnected;
      if (m.type === 'here') return answer(open);
      if (m.type === 'close') {
        if (open) close();
        return answer(open);
      }
      if (m.type === 'start') {
        if (m.set.color !== set.color) recolor(m.set.color);
        set = {...set, ...m.set};
        keys = m.keys || keys;
        if (!S.length) {
          by = m.set.by;
          why = m.set.why;
        }
        show();
        named();
        if (m.how === 'ready') return ready();
        draw();
        const busy = /playing|paused|waiting/.test(state);
        if (m.how === 'selection' || !busy) {
          const sel = T.selection();
          if (sel?.said.length) return read(sel);
        }
        if (m.how === 'selection') return;
        return open && m.how === 'key' ? toggle() : pick();
      }
      if (!open) return;
      if (m.type === 'at') return mark(m.id);
      if (m.type === 'word') return word(m.id, m.w);
      if (m.type === 'voice') {
        by = m.by;
        why = m.why;
        return named();
      }
      if (m.type === 'step') return step(m.by);
      if (m.type === 'state') {
        state = m.state;
        draw(m.why);
        if (m.state === 'done' || m.state === 'stopped') clear();
      }
    });
    return true;
  })();
