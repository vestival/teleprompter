// List view, prompter stage and voice control (spec 7).
import { parseCommand } from '/commands.js';

const $ = (s) => document.querySelector(s);
const EMPTY = { queue: 'La cola está vacía.', done: 'Todavía no hay vídeos grabados.', skipped: 'No hay vídeos saltados.' };

const app = { tab: 'queue', queue: [], rows: [], current: null, settings: { fontSize: 64, speed: 40, mirror: false, guideY: 0.42, countdown: 3 } };
const stage = { phase: 'paused', last: 0, acc: 0, timer: null, busy: false, blocks: '', reported: false }; // phase: paused | counting | playing
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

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

function render() {
  $('#rows').replaceChildren(...app.rows.map((v, i) => {
    const first = app.tab === 'queue' && i === 0;
    const row = el('li', { className: `row${first ? ' next' : ''}` },
      el('span', { className: 'pos', textContent: app.tab === 'queue' ? v.position : i + 1 }),
      el('span', { className: 'id', textContent: v.id }),
      el('span', { className: 'title', textContent: v.title ?? '(sin script)' }));
    if (first) row.append(el('span', { className: 'badge next', textContent: 'Siguiente' }));
    if (v.takes > 0) row.append(el('span', { className: 'badge', textContent: `${v.takes} ${v.takes === 1 ? 'toma' : 'tomas'}` }));
    if (app.tab !== 'queue') {
      row.append(el('button', { className: 'reopen', textContent: 'Reabrir', onclick: (e) => { e.stopPropagation(); reopen(v.id); } }));
    }
    row.onclick = () => open({ id: v.id });
    return row;
  }));
  $('#empty').hidden = app.rows.length > 0;
  $('#empty').textContent = EMPTY[app.tab];
  document.querySelectorAll('#tabs button').forEach((b) => b.classList.toggle('on', b.dataset.tab === app.tab));
}

async function refresh() {
  const [status, queue] = await Promise.all([api('/api/status'), api('/api/queue')]);
  app.queue = queue.queue;
  app.current = queue.current;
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

async function showStage(id) {
  const v = await api(`/api/video/${encodeURIComponent(id)}`);
  $('#stage-title').textContent = `${v.position ?? '·'} · ${v.id} · ${v.title ?? ''}`;
  $('#stage-meta').textContent = `${v.takes} ${v.takes === 1 ? 'toma' : 'tomas'} · ${v.notes.length} ${v.notes.length === 1 ? 'nota' : 'notas'}`;
  $('#notes').hidden = v.notes.length === 0;
  $('#notes summary').textContent = `Notas (${v.notes.length})`;
  $('#notes-list').replaceChildren(...v.notes.map((n) => el('li', { textContent: n.text })));
  stage.blocks = JSON.stringify(v.blocks);
  $('#text').replaceChildren(...v.blocks.map((b) => el('p', { className: b.t, textContent: b.text })));
  $('#list').hidden = true;
  $('#stage').hidden = false;
  applySettings();
  toTop();
}
function showList() {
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
}

// --- scrolling ---
function toTop() {
  pause();
  $('#scroller').scrollTop = 0;
  $('#end').hidden = true;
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
    if (stage.last) stage.acc += (app.settings.speed * (t - stage.last)) / 1000; // scrollTop drops sub-pixel steps, so accumulate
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
  await showStage(app.current);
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
  else if (k === 'ArrowRight') api('/api/next', {});
  else if (k === 'ArrowLeft') {
    const ids = app.queue.map((v) => v.id);
    const at = ids.indexOf(app.current);
    const prev = ids[(at <= 0 ? ids.length : at) - 1];
    if (prev) open({ id: prev });
  } else return false;
  return true;
}

addEventListener('keydown', (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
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
events.addEventListener('state', () => { if (!$('#list').hidden) refresh(); else api('/api/queue').then((q) => { app.queue = q.queue; app.current = q.current; }); });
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
refresh();
