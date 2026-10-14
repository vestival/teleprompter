// List view, prompter stage and voice control (spec 7).
import { parseCommand } from '/commands.js';
import { filterVideos } from '/filters.js';

const $ = (s) => document.querySelector(s);
const EMPTY = { queue: 'La cola está vacía.', done: 'Todavía no hay vídeos grabados.', skipped: 'No hay vídeos saltados.' };

const app = { tab: 'queue', filter: '', category: '', categories: ['SUSE', 'AIUS', 'Other'], wpm: 150, queue: [], rows: [], current: null, settings: { fontSize: 64, speed: 40, mirror: false, guideY: 0.42, countdown: 3 } };
const stage = { phase: 'paused', last: 0, acc: 0, timer: null, busy: false, blocks: '', reported: false, shownId: null, elapsed: 0, cues: [], cueIdx: -1, fromTop: true, shownSec: -1 }; // phase: paused | counting | playing
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const mmss = (sec) => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}`;
// localStorage is only a per-browser convenience (scroll positions, sidebar, reading pace); the page works without it.
const store = {
  get: (k, d) => { try { return JSON.parse(localStorage.getItem(k) ?? 'null') ?? d; } catch { return d; } },
  set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* ignore */ } },
};
const savedScroll = store.get('tp.scroll', {}); // video id -> fraction of the script already read
app.wpm = store.get('tp.wpm', 150);
app.category = store.get('tp.cat', '');

async function api(path, body, method = body === undefined ? 'GET' : 'POST') {
  const res = await fetch(path, { method, headers: { 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
  const json = await res.json();
  if (!res.ok) throw new Error(json.error ?? res.status);
  return json;
}

function el(tag, props = {}, ...kids) {
  const n = Object.assign(document.createElement(tag), props);
  n.append(...kids);
  return n;
}

// --- categories: one selection shared by the queue and the sidebar ---
const categoryTag = (v) => el('span', { className: `badge cat cat-${String(v.category).toLowerCase()}`, textContent: v.category ?? 'Other' });
function setCategory(cat) {
  app.category = cat;
  store.set('tp.cat', cat);
  renderCatBars();
  render();
  renderSide();
}
function renderCatBars() {
  for (const bar of [$('#cat-filter'), $('#side-filter')]) {
    bar.replaceChildren(...['', ...app.categories].map((c) => el('button', {
      type: 'button',
      className: c === app.category ? 'on' : '',
      textContent: c === '' ? 'Todas' : c,
      onclick: () => setCategory(c),
    })));
  }
}

function render() {
  const rows = filterVideos(app.rows, { category: app.category, query: app.filter });
  const filtered = app.filter.trim() !== '' || app.category !== '';
  $('#rows').replaceChildren(...rows.map((v, i) => {
    const first = app.tab === 'queue' && v.position === 1;
    const row = el('li', { className: `row${first ? ' next' : ''}` },
      el('span', { className: 'pos', textContent: app.tab === 'queue' ? v.position : i + 1 }),
      el('span', { className: 'id', textContent: v.id }),
      el('span', { className: 'title', textContent: v.title ?? '(sin script)' }),
      categoryTag(v));
    if (first) row.append(el('span', { className: 'badge next', textContent: 'Siguiente' }));
    if (v.words > 0) row.append(el('span', { className: 'badge eta', title: 'Estimado por nº de palabras', textContent: `~${Math.max(1, Math.round(v.words / app.wpm))} min` }));
    if (v.takes > 0) row.append(el('span', { className: 'badge', textContent: `${v.takes} ${v.takes === 1 ? 'toma' : 'tomas'}` }));
    if (app.tab !== 'queue') {
      row.append(el('button', { className: 'reopen', textContent: 'Reabrir', onclick: (e) => { e.stopPropagation(); reopen(v.id); } }));
    }
    row.onclick = () => open({ id: v.id });
    return row;
  }));
  $('#empty').hidden = rows.length > 0;
  $('#empty').textContent = filtered ? 'Ningún vídeo coincide con el filtro.' : EMPTY[app.tab];
  document.querySelectorAll('#tabs button').forEach((b) => b.classList.toggle('on', b.dataset.tab === app.tab));
}

async function refresh() {
  const [status, queue] = await Promise.all([api('/api/status'), api('/api/queue')]);
  app.queue = queue.queue;
  app.current = queue.current;
  if (status.categories) { app.categories = status.categories; renderCatBars(); }
  app.rows = app.tab === 'queue' ? queue.queue : (await api(`/api/queue?include=${app.tab}`)).queue;
  $('#n-queue').textContent = status.queueLength;
  $('#n-done').textContent = status.done;
  $('#n-skipped').textContent = status.skipped;
  render();
}

async function open(arg) {
  await api('/api/open', arg); // the SSE `open` event switches the view
}
const reopen = (id) => api('/api/reopen', { id });

async function showStage(id, { fresh = false } = {}) {
  const v = await api(`/api/video/${encodeURIComponent(id)}`);
  if (inStage() && stage.shownId) rememberScroll(stage.shownId); // keep the place in the video we are leaving (or re-rendering)
  if (fresh) { delete savedScroll[id]; store.set('tp.scroll', savedScroll); }
  stage.shownId = id;
  $('#stage-title').textContent = `${v.position ?? '·'} · ${v.id} · ${v.title ?? ''}`;
  $('#stage-meta').textContent = `${v.takes} ${v.takes === 1 ? 'toma' : 'tomas'} · ${v.notes.length} ${v.notes.length === 1 ? 'nota' : 'notas'}`;
  $('#notes').hidden = v.notes.length === 0;
  $('#notes summary').textContent = `Notas (${v.notes.length})`;
  $('#notes-list').replaceChildren(...v.notes.map((n) => el('li', { textContent: n.text })));
  stage.blocks = JSON.stringify(v.blocks);
  $('#text').replaceChildren(...v.blocks.map((b) => el('p', { className: b.t, textContent: b.text })));
  $('#list').hidden = true;
  $('#stage').hidden = false;
  stage.words = v.words;
  applySettings();
  pause();
  const sc = $('#scroller');
  const max = sc.scrollHeight - sc.clientHeight;
  sc.scrollTop = savedScroll[id] && max > 0 ? savedScroll[id] * max : 0; // resume where we left off, unless a fresh take
  $('#end').hidden = true;
  buildCues();
  calibrate();
  renderSide();
}

function rememberScroll(id) {
  const sc = $('#scroller');
  const max = sc.scrollHeight - sc.clientHeight;
  if (max > 0 && sc.scrollTop > 0 && sc.scrollTop < max - 1) savedScroll[id] = sc.scrollTop / max;
  else delete savedScroll[id]; // at the top or finished: next time starts from the top
  store.set('tp.scroll', savedScroll);
}

// --- timing: estimated duration, running clock, and ahead/behind against the **m:ss** cues in the script ---
function updateEta() {
  const sec = $('#text').offsetHeight / app.settings.speed;
  $('#v-eta').textContent = sec > 0 ? `≈ ${mmss(sec)}` : '';
}
// Learn this screen's words-per-minute from the open video (text height / speed) so queue estimates match the real pace.
function calibrate() {
  const sec = $('#text').offsetHeight / app.settings.speed;
  if (stage.words > 20 && sec > 5) {
    app.wpm = clamp(Math.round((stage.words / sec) * 60), 60, 400);
    store.set('tp.wpm', app.wpm);
  }
  updateEta();
}
function buildCues() {
  stage.cues = [...$('#text').querySelectorAll('.cue')].map((n) => {
    const m = /^(\d+):(\d{2})/.exec(n.textContent);
    return m ? { el: n, t: Number(m[1]) * 60 + Number(m[2]), label: `${m[1]}:${m[2]}` } : null;
  }).filter(Boolean);
  resetClock();
}
function resetClock() {
  stage.elapsed = 0;
  stage.cueIdx = -1;
  stage.shownSec = -1;
  stage.fromTop = $('#scroller').scrollTop === 0;
  $('#v-clock').textContent = '0:00';
  $('#v-cue').textContent = '';
  $('#v-cue').className = '';
}
function updateClock(dt) {
  stage.elapsed += dt;
  const sec = Math.floor(stage.elapsed);
  if (sec !== stage.shownSec) { stage.shownSec = sec; $('#v-clock').textContent = mmss(stage.elapsed); }
  if (!stage.fromTop) return; // resumed mid-script: the clock cannot be compared with the cues
  const sc = $('#scroller');
  const line = sc.scrollTop + app.settings.guideY * sc.clientHeight;
  let idx = stage.cueIdx;
  while (idx + 1 < stage.cues.length && stage.cues[idx + 1].el.offsetTop <= line) idx += 1;
  if (idx !== stage.cueIdx) {
    stage.cueIdx = idx;
    const cue = stage.cues[idx];
    const delta = Math.round(stage.elapsed - cue.t); // >0: reached the marker later than planned
    const out = $('#v-cue');
    out.textContent = `marca ${cue.label}: ${delta > 0 ? '+' : ''}${delta}s ${delta > 3 ? '(tarde)' : delta < -3 ? '(pronto)' : '(a tiempo)'}`;
    out.className = delta > 3 ? 'late' : delta < -3 ? 'ahead' : 'ontime';
  }
}

// --- queue sidebar while recording ---
function renderSide() {
  if ($('#stage').classList.contains('side-open')) {
    $('#side-rows').replaceChildren(...filterVideos(app.queue, { category: app.category }).map((v) => {
      const li = el('li', { className: v.id === app.current ? 'current' : '' }, el('span', { className: 'sid', textContent: v.id }), el('span', { textContent: v.title ?? '' }), categoryTag(v));
      li.onclick = () => { if (stage.phase === 'paused' && !stage.busy) open({ id: v.id }).catch(() => {}); };
      return li;
    }));
  }
}
function toggleSide(force) {
  const on = force ?? !$('#stage').classList.contains('side-open');
  $('#stage').classList.toggle('side-open', on);
  $('#side').hidden = !on;
  $('#b-side').classList.toggle('on', on);
  store.set('tp.side', on);
  renderSide();
}
function prevVideo() {
  const ids = app.queue.map((v) => v.id);
  const at = ids.indexOf(app.current);
  const prev = ids[(at <= 0 ? ids.length : at) - 1];
  if (prev) open({ id: prev }).catch(() => {});
}
const nextVideo = () => api('/api/next', {}).catch(() => {});
const idle = () => stage.phase === 'paused' && !stage.busy;
function showList() {
  if (inStage() && stage.shownId) rememberScroll(stage.shownId);
  pause();
  $('#stage').hidden = true;
  $('#list').hidden = false;
  refresh();
}
const inStage = () => !$('#stage').hidden;

// --- settings: apply to the DOM at once, persist with a 500 ms debounce ---
let saveTimer;
let pending = {};
function setSetting(key, value) {
  app.settings[key] = value;
  applySettings();
  pending[key] = value; // keep every key changed inside the debounce window
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    const body = pending;
    pending = {};
    api('/api/settings', body, 'PUT').catch(() => {});
  }, 500);
}
function applySettings() {
  const s = app.settings;
  $('#text').style.setProperty('--fs', `${s.fontSize}px`);
  $('#stage').style.setProperty('--guide', s.guideY);
  const sc = $('#scroller');
  sc.style.paddingTop = `${s.guideY * 100}vh`;
  sc.style.paddingBottom = `${(1 - s.guideY) * 100}vh`; // last line stops at the reading line
  sc.classList.toggle('mirror', s.mirror);
  $('#b-mirror').classList.toggle('on', s.mirror);
  $('#v-speed').textContent = s.speed;
  $('#v-size').textContent = s.fontSize;
  $('#v-guide').textContent = `${Math.round(s.guideY * 100)}%`;
  if (inStage()) updateEta();
}

// --- scrolling ---
function toTop() {
  pause();
  $('#scroller').scrollTop = 0;
  $('#end').hidden = true;
  resetClock();
}
// Tell the daemon whether we are scrolling: it defers script rescans until we pause (spec 12).
function report(playing) {
  if (stage.reported === playing) return;
  stage.reported = playing;
  api('/api/playing', { playing }).catch(() => {});
}
function pause() {
  report(false);
  clearInterval(stage.timer);
  stage.phase = 'paused';
  $('#countdown').hidden = true;
  $('#b-play').textContent = '▶ Espacio';
  $('#b-play').classList.remove('on');
}
function startScroll() {
  report(true);
  stage.phase = 'playing';
  stage.last = 0;
  stage.acc = 0;
  $('#countdown').hidden = true;
  $('#end').hidden = true;
  $('#b-play').textContent = '⏸ Espacio';
  $('#b-play').classList.add('on');
}
function play() {
  const sc = $('#scroller');
  if (sc.scrollTop + sc.clientHeight >= sc.scrollHeight - 1) sc.scrollTop = 0; // replay from the top after the end
  if (sc.scrollTop === 0 && app.settings.countdown > 0) {
    let n = app.settings.countdown;
    stage.phase = 'counting';
    report(true);
    $('#end').hidden = true;
    $('#countdown').hidden = false;
    $('#countdown').textContent = n;
    $('#b-play').classList.add('on');
    stage.timer = setInterval(() => {
      n -= 1;
      if (n > 0) $('#countdown').textContent = n;
      else { clearInterval(stage.timer); startScroll(); }
    }, 1000);
  } else startScroll();
}
const togglePlay = () => (stage.phase === 'paused' ? play() : pause());

function tick(t) {
  if (stage.phase === 'playing') {
    const sc = $('#scroller');
    if (stage.last) {
      stage.acc += (app.settings.speed * (t - stage.last)) / 1000; // scrollTop drops sub-pixel steps, so accumulate
      updateClock((t - stage.last) / 1000);
    }
    stage.last = t;
    const px = Math.floor(stage.acc);
    stage.acc -= px;
    sc.scrollTop += px;
    if (sc.scrollTop + sc.clientHeight >= sc.scrollHeight - 1) {
      pause();
      $('#end').hidden = false;
    }
  }
  requestAnimationFrame(tick);
}
requestAnimationFrame(tick);

$('#b-back').onclick = showList;
$('#b-prev').onclick = () => idle() && prevVideo();
$('#b-next').onclick = () => idle() && nextVideo();
$('#b-side').onclick = () => { if (idle()) toggleSide(); };
$('#search').oninput = (e) => { app.filter = e.target.value; render(); };
$('#b-play').onclick = togglePlay;
$('#b-mirror').onclick = () => setSetting('mirror', !app.settings.mirror);

document.querySelectorAll('#tabs button').forEach((b) => {
  b.onclick = () => { app.tab = b.dataset.tab; refresh(); };
});

// --- hands-free flow: done / skip / undo / take (all ignored while scrolling or while a message is up) ---
async function toast(text, ms) {
  stage.busy = true;
  $('#toast').textContent = text;
  $('#toast').hidden = false;
  await new Promise((r) => setTimeout(r, ms));
  $('#toast').hidden = true;
  stage.busy = false;
}
async function finishVideo(kind) {
  const label = kind === 'done' ? 'Grabado ✓' : 'Saltado';
  const r = await api(`/api/${kind === 'done' ? 'done' : 'skip'}`, {});
  delete savedScroll[r.video.id];
  store.set('tp.scroll', savedScroll);
  const len = (await api('/api/queue')).queue.length;
  if (!r.next) {
    await toast(`${label} ${r.video.id} — Cola vacía`, 3000);
    return showList();
  }
  await toast(`${label} ${r.video.id} — siguiente: ${r.next.id} (${r.next.position ?? 1}/${len})`, 3000);
  await open({ id: r.next.id });
}
async function undoLast() {
  const r = await api('/api/undo', {});
  if (!r.undone) return toast('Nada que deshacer', 1500);
  await toast('Deshecho', 1500);
  if (r.current) await open({ id: r.current.id });
}
async function anotherTake() {
  await api('/api/take', {});
  await showStage(app.current, { fresh: true });
}
const flow = (fn) => fn().catch((err) => toast(`Error: ${err.message}`, 2000));

function stageKey(e) {
  const k = e.key;
  const st = app.settings;
  if (k === ' ' || k === 'PageDown') togglePlay();
  else if (k === 'ArrowUp' && e.shiftKey) setSetting('guideY', clamp(Math.round((st.guideY - 0.02) * 100) / 100, 0.1, 0.9));
  else if (k === 'ArrowDown' && e.shiftKey) setSetting('guideY', clamp(Math.round((st.guideY + 0.02) * 100) / 100, 0.1, 0.9));
  else if (k === 'ArrowUp') setSetting('speed', clamp(st.speed + 5, 5, 300));
  else if (k === 'ArrowDown') setSetting('speed', clamp(st.speed - 5, 5, 300));
  else if (k === '+' || k === '=') setSetting('fontSize', clamp(st.fontSize + 4, 24, 160));
  else if (k === '-') setSetting('fontSize', clamp(st.fontSize - 4, 24, 160));
  else if (k === 'Home' || k === 'PageUp') toTop();
  else if (k === 'm' || k === 'M') setSetting('mirror', !st.mirror);
  else if (stage.phase !== 'paused' || stage.busy) return false; // everything below is ignored while scrolling
  else if (k === 'Enter') flow(() => finishVideo('done'));
  else if (k === 'n' || k === 'N') flow(() => finishVideo('skip'));
  else if (k === 'u' || k === 'U') flow(undoLast);
  else if (k === 't' || k === 'T') flow(anotherTake);
  else if (/^[1-9]$/.test(k)) open({ number: Number(k) }).catch(() => {});
  else if (k === 'ArrowRight') nextVideo();
  else if (k === 'ArrowLeft') prevVideo();
  else if (k === 'q' || k === 'Q') toggleSide();
  else return false;
  return true;
}

addEventListener('keydown', (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  if (e.target.matches?.('input, textarea')) { // typing in the search box must not trigger shortcuts
    if (e.key === 'Escape') { e.target.value = ''; app.filter = ''; render(); e.target.blur(); }
    return;
  }
  if (e.key === '/' && !inStage()) { e.preventDefault(); return $('#search').focus(); }
  if (e.key === 'Escape') return showList();
  if (inStage()) {
    if (stageKey(e)) e.preventDefault();
  } else if (/^[1-9]$/.test(e.key)) open({ number: Number(e.key) }).catch(() => {});
});

// --- voice (Web Speech, es-ES): same handlers as the keys; parseCommand gates what is safe while scrolling ---
const STAGE_ONLY = new Set(['pause', 'play', 'speed', 'font', 'mirror', 'top', 'done', 'skip', 'undo', 'take']);
function runCommand({ cmd, arg }) {
  const st = app.settings;
  if (STAGE_ONLY.has(cmd) && !inStage()) return false; // from the list only `open` and `list` make sense
  if (cmd === 'pause') pause();
  else if (cmd === 'play') play();
  else if (cmd === 'speed') setSetting('speed', clamp(st.speed + arg, 5, 300));
  else if (cmd === 'font') setSetting('fontSize', clamp(st.fontSize + arg, 24, 160));
  else if (cmd === 'mirror') setSetting('mirror', !st.mirror);
  else if (cmd === 'top') toTop();
  else if (cmd === 'list') showList();
  else if (cmd === 'open') open(arg).catch(() => {});
  else if (stage.busy) return false;
  else if (cmd === 'done') flow(() => finishVideo('done'));
  else if (cmd === 'skip') flow(() => finishVideo('skip'));
  else if (cmd === 'undo') flow(undoLast);
  else if (cmd === 'take') flow(anotherTake);
  return true;
}

const Recognition = window.SpeechRecognition ?? window.webkitSpeechRecognition;
let rec = null;
const mic = (on) => {
  try { localStorage.setItem('tp.mic', on ? '1' : '0'); } catch { /* storage is only a convenience */ }
};
function micOff() {
  const r = rec;
  rec = null;
  r?.stop();
  $('#b-mic').classList.remove('on');
}
function micOn() {
  rec = new Recognition();
  rec.lang = 'es-ES';
  rec.continuous = true;
  rec.interimResults = false;
  rec.onresult = (e) => {
    const said = e.results[e.results.length - 1][0].transcript;
    const cmd = parseCommand(said, { playing: stage.phase !== 'paused', queueLength: app.queue.length, ids: app.queue.map((v) => v.id) });
    const accepted = cmd ? runCommand(cmd) : false;
    $('#heard').textContent = `«${said.trim()}»`;
    $('#heard').style.opacity = accepted ? 1 : 0.4;
  };
  rec.onend = () => { if (rec) try { rec.start(); } catch { micOff(); } }; // the browser stops after silence: restart
  rec.onerror = (e) => {
    if (e.error === 'not-allowed' || e.error === 'service-not-allowed') { $('#heard').textContent = 'micrófono bloqueado'; micOff(); mic(false); }
  };
  rec.start();
  $('#b-mic').classList.add('on');
}
if (!Recognition) {
  $('#b-mic').title = 'Este navegador no tiene reconocimiento de voz: usa Chrome';
  $('#heard').textContent = 'sin reconocimiento de voz (usa Chrome)';
} else {
  $('#b-mic').disabled = false;
  $('#b-mic').title = 'Voz (es-ES)';
  $('#b-mic').onclick = () => { if (rec) { micOff(); mic(false); } else { micOn(); mic(true); } };
  try { if (localStorage.getItem('tp.mic') === '1') micOn(); } catch { /* ignore */ }
}

const events = new EventSource('/api/events');
events.addEventListener('state', () => { if (!$('#list').hidden) refresh(); else api('/api/queue').then((q) => { app.queue = q.queue; app.current = q.current; renderSide(); }); });
// A script was edited on disk (e.g. from Cowork): refresh the open video only if its text changed and we are paused.
events.addEventListener('rescan', async () => {
  if (!inStage() || stage.phase !== 'paused' || stage.busy || !app.current) return;
  const v = await api(`/api/video/${encodeURIComponent(app.current)}`).catch(() => null);
  if (v && JSON.stringify(v.blocks) !== stage.blocks) showStage(app.current);
});
events.addEventListener('open', (e) => { app.current = JSON.parse(e.data).id; showStage(app.current); });
events.onopen = () => { $('#offline').hidden = true; };
events.onerror = () => { $('#offline').hidden = false; };

await api('/api/settings').then((st) => Object.assign(app.settings, st)).catch(() => {});
applySettings();
renderCatBars();
toggleSide(store.get('tp.side', false));
refresh();
