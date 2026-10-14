// List view (spec 7 "Lista"). The prompter stage is T12; here #stage only shows the title.
const $ = (s) => document.querySelector(s);
const EMPTY = { queue: 'La cola está vacía.', done: 'Todavía no hay vídeos grabados.', skipped: 'No hay vídeos saltados.' };

const app = { tab: 'queue', queue: [], rows: [], current: null };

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
  $('#list').hidden = true;
  $('#stage').hidden = false;
}
function showList() {
  $('#stage').hidden = true;
  $('#list').hidden = false;
  refresh();
}

document.querySelectorAll('#tabs button').forEach((b) => {
  b.onclick = () => { app.tab = b.dataset.tab; refresh(); };
});

addEventListener('keydown', (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  if (e.key === 'Escape') showList();
  else if (/^[1-9]$/.test(e.key)) open({ number: Number(e.key) }).catch(() => {});
  else if (e.key === 'ArrowRight') api('/api/next', {});
  else if (e.key === 'ArrowLeft') {
    const ids = app.queue.map((v) => v.id);
    const at = ids.indexOf(app.current);
    const prev = ids[(at <= 0 ? ids.length : at) - 1];
    if (prev) open({ id: prev });
  }
});

const events = new EventSource('/api/events');
events.addEventListener('state', () => { if (!$('#list').hidden) refresh(); else api('/api/queue').then((q) => { app.queue = q.queue; app.current = q.current; }); });
events.addEventListener('open', (e) => { app.current = JSON.parse(e.data).id; showStage(app.current); });
events.onopen = () => { $('#offline').hidden = true; };
events.onerror = () => { $('#offline').hidden = false; };

refresh();
