// State-changing operations (spec 6.3-6.10), shared by HTTP and MCP. Each validates first, then mutates, pushes undo, saves.
export class ActionError extends Error {
  constructor(code, detail) {
    super(`${code}: ${typeof detail === 'string' ? detail : JSON.stringify(detail)}`);
    this.code = code;
    this.detail = detail;
  }
}
const bad = (detail) => new ActionError('bad_request', detail);
const UNDO_CAP = 20;

function resolveId(store, id) {
  const resolved = id ?? store.current()?.id;
  if (!resolved) throw bad('no current video');
  if (!store.state.videos[resolved]) throw new ActionError('unknown_id', resolved);
  return resolved;
}

const cleanText = (text) => {
  const t = typeof text === 'string' ? text.trim() : '';
  if (t.length < 1 || t.length > 2000) throw bad('text must be 1..2000 characters');
  return t;
};

function pushUndo(store, entry) {
  const s = store.state;
  s.undo = [...s.undo, { ts: store.now(), beforeCurrent: store.current()?.id ?? null, ...entry }].slice(-UNDO_CAP);
}

const snapshot = (e) => ({ status: e.status, doneAt: e.doneAt, skippedAt: e.skippedAt });

export function open(store, { id, number } = {}) {
  if ((id === undefined) === (number === undefined)) throw bad('give exactly one of id or number');
  let target = id;
  if (number !== undefined) {
    if (!Number.isInteger(number) || number < 1) throw bad('number must be a positive integer');
    target = store.queueIds()[number - 1];
    if (!target) throw new ActionError('unknown_id', `queue position ${number}`);
  }
  if (!store.state.videos[target]) throw new ActionError('unknown_id', target);
  if (store.summary(target).missing) throw new ActionError('unknown_id', `${target} is missing from the scripts`);
  store.state.current = target;
  store.save();
  return { current: store.current() };
}

export function next(store) {
  const ids = store.queueIds();
  const at = ids.indexOf(store.current()?.id);
  store.state.current = ids.length ? ids[(at + 1) % ids.length] : null;
  store.save();
  return { current: store.current() };
}

function finish(store, kind, status, { id, note } = {}) {
  const target = resolveId(store, id);
  const text = note === undefined || String(note).trim() === '' ? null : cleanText(note);
  const e = store.state.videos[target];
  const wasCurrent = store.current()?.id === target;
  const idx = store.queueIds().indexOf(target);
  pushUndo(store, { action: kind, id: target, before: snapshot(e) });
  const ts = store.now();
  e.status = status;
  e.doneAt = status === 'done' ? ts : null;
  e.skippedAt = status === 'skipped' ? ts : null;
  if (text) e.notes.push({ ts, text });
  if (wasCurrent) {
    const after = store.queueIds();
    store.state.current = after.length ? after[idx < 0 || idx >= after.length ? 0 : idx] : null;
  }
  store.save();
  return { video: store.summary(target), next: store.current() };
}

export const markDone = (store, args) => finish(store, 'mark_done', 'done', args);
export const markSkipped = (store, args) => finish(store, 'mark_skipped', 'skipped', args);

export function reopen(store, { id } = {}) {
  if (!id) throw bad('id required');
  const target = resolveId(store, id);
  const e = store.state.videos[target];
  if (e.status !== 'queued') {
    pushUndo(store, { action: 'reopen', id: target, before: snapshot(e) });
    e.status = 'queued';
    e.doneAt = null;
    e.skippedAt = null;
    store.save();
  }
  return { video: store.summary(target) };
}

export function addNote(store, { id, text } = {}) {
  const t = cleanText(text);
  const target = resolveId(store, id);
  store.state.videos[target].notes.push({ ts: store.now(), text: t });
  store.save();
  return { video: store.summary(target) };
}

export function addTake(store, { id } = {}) {
  const target = resolveId(store, id);
  const e = store.state.videos[target];
  pushUndo(store, { action: 'add_take', id: target, before: { takes: e.takes } });
  e.takes += 1;
  store.save();
  return { video: store.summary(target) };
}

export function setPriority(store, { ids, ignoreUnknown = false, dryRun = false } = {}) {
  if (!Array.isArray(ids) || ids.some((i) => typeof i !== 'string')) throw bad('ids must be an array of strings');
  const ignored = ids.filter((i) => !store.state.videos[i]);
  if (ignored.length && !ignoreUnknown) throw new ActionError('unknown_id', { unknown: ignored });
  const known = ids.filter((i) => store.state.videos[i]);
  if (known.length < 1 || known.length > 200) throw bad('ids must contain 1..200 known videos');
  const ranked = [...new Set(known)];
  const order = [...ranked, ...store.state.order.filter((i) => !ranked.includes(i))];
  if (dryRun) {
    // What the queue would look like; nothing is changed, saved or put on the undo stack.
    const queue = store.queueIds(order).map((id, i) => ({ position: i + 1, id, title: store.summary(id).title }));
    return { dry_run: true, queue, ...(ignoreUnknown && { ignored }) };
  }
  pushUndo(store, { action: 'set_priority', id: null, before: { order: [...store.state.order] } });
  store.state.order = order;
  store.save();
  return { queue: store.queue(), ...(ignoreUnknown && { ignored }) };
}

export function undo(store) {
  const entry = store.state.undo.at(-1);
  if (!entry) return { undone: null, current: store.current() };
  store.state.undo = store.state.undo.slice(0, -1);
  if (entry.action === 'set_priority') store.state.order = entry.before.order;
  else Object.assign(store.state.videos[entry.id], entry.before);
  store.state.current = entry.beforeCurrent;
  store.save();
  return { undone: { action: entry.action, id: entry.id, ts: entry.ts }, current: store.current() };
}
