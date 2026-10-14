import { existsSync, mkdirSync, readFileSync, renameSync, statSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { CATEGORIES, categoryOf } from './categories.js';

const emptyState = () => ({
  version: 1,
  order: [],
  current: null,
  videos: {},
  settings: { fontSize: 64, speed: 40, mirror: false, guideY: 0.42, countdown: 3 },
  undo: [],
});

const newEntry = (ts) => ({ status: 'queued', takes: 0, notes: [], doneAt: null, skippedAt: null, firstSeen: ts, lastSeen: ts });

// Pure state module (spec 4.2). Callers decide when to save(); reconcile() and actions only mutate memory.
export function createStore({ paths, now = () => new Date().toISOString() }) {
  let state = emptyState();
  let scanned = new Map(); // id -> parsed video (blocks, title, file); never persisted
  let duplicates = [];
  let lastScan = null;
  const warnings = [];
  let lastWrite = null; // {mtimeMs, size} of our own last save, so file watchers can ignore it

  function parseState(text) {
    const parsed = JSON.parse(text);
    if (parsed?.version !== 1 || typeof parsed.videos !== 'object' || parsed.videos === null) throw new Error('unsupported state shape');
    const base = emptyState();
    return { ...base, ...parsed, settings: { ...base.settings, ...parsed.settings } };
  }

  // Pick up a hand-edited state.json (spec 12). Invalid files are ignored and the in-memory state is kept.
  function reloadFromDisk() {
    try {
      state = parseState(readFileSync(paths.state, 'utf8'));
      return { ok: true };
    } catch (err) {
      warnings.push(`external state.json edit ignored (${err.message})`);
      return { ok: false, error: err.message };
    }
  }

  function load() {
    mkdirSync(dirname(paths.state), { recursive: true });
    if (!existsSync(paths.state)) {
      state = emptyState();
      return { warnings };
    }
    try {
      state = parseState(readFileSync(paths.state, 'utf8'));
    } catch (err) {
      const broken = `${paths.state}.broken-${now().replace(/[:.]/g, '-')}`;
      renameSync(paths.state, broken);
      warnings.push(`state.json unreadable (${err.message}); moved to ${broken}, starting empty`);
      state = emptyState();
    }
    return { warnings };
  }

  function save() {
    mkdirSync(dirname(paths.state), { recursive: true });
    writeFileSync(paths.stateTmp, JSON.stringify(state, null, 2) + '\n');
    renameSync(paths.stateTmp, paths.state);
    const st = statSync(paths.state);
    lastWrite = { mtimeMs: st.mtimeMs, size: st.size };
  }

  const isOwnWrite = () => {
    try {
      const st = statSync(paths.state);
      return !!lastWrite && st.mtimeMs === lastWrite.mtimeMs && st.size === lastWrite.size;
    } catch {
      return false;
    }
  };

  function reconcile(scan) {
    const ts = now();
    const added = [];
    scanned = new Map(scan.videos.map((v) => [v.id, v]));
    duplicates = scan.duplicates ?? [];
    for (const id of scanned.keys()) {
      if (state.videos[id]) state.videos[id].lastSeen = ts;
      else {
        state.videos[id] = newEntry(ts);
        added.push(id);
      }
    }
    lastScan = ts;
    return { added, missing: missingIds() };
  }

  const missingIds = () => Object.keys(state.videos).filter((id) => !scanned.has(id));

  // Queue ids: scanned + queued, explicit `order` first, unranked after in scan order.
  function queueIds(order = state.order) {
    const queued = [...scanned.keys()].filter((id) => state.videos[id]?.status === 'queued');
    const rank = (id) => {
      const i = order.indexOf(id);
      return i === -1 ? Infinity : i;
    };
    return queued.map((id, scanIdx) => ({ id, scanIdx })).sort((a, b) => rank(a.id) - rank(b.id) || a.scanIdx - b.scanIdx).map((x) => x.id);
  }

  function summary(id) {
    const e = state.videos[id];
    if (!e) return null;
    const v = scanned.get(id);
    const pos = queueIds().indexOf(id);
    return {
      id,
      title: v?.title ?? null,
      file: v?.file ?? null,
      status: e.status,
      takes: e.takes,
      notes: e.notes,
      position: pos === -1 ? null : pos + 1,
      category: categoryOf(v?.file),
      words: v ? v.blocks.reduce((n, b) => n + (b.t === 'say' ? b.text.split(/\s+/).filter(Boolean).length : 0), 0) : 0,
      missing: !v,
    };
  }

  const queue = () => queueIds().map(summary);

  function current() {
    const id = state.current && scanned.has(state.current) && state.videos[state.current] ? state.current : queueIds()[0];
    return id ? summary(id) : null;
  }

  // Summary plus the script blocks, for the prompter stage.
  function video(id) {
    const s = summary(id);
    return s && { ...s, blocks: scanned.get(id)?.blocks ?? [] };
  }

  function status({ scriptDirs = [], uiClients = 0, watching = false, lastRescanAt = null, lastExternalStateReloadAt = null } = {}) {
    const all = Object.values(state.videos);
    return {
      current: current(),
      queueLength: queueIds().length,
      done: all.filter((e) => e.status === 'done').length,
      skipped: all.filter((e) => e.status === 'skipped').length,
      missing: missingIds(),
      duplicates,
      scriptDirs,
      uiClients,
      lastScan,
      categories: CATEGORIES,
      queueByCategory: queueIds().reduce((n, id) => ({ ...n, [categoryOf(scanned.get(id)?.file)]: (n[categoryOf(scanned.get(id)?.file)] ?? 0) + 1 }), {}),
      watching,
      lastRescanAt,
      lastExternalStateReloadAt,
    };
  }

  return { now, load, save, reloadFromDisk, isOwnWrite, reconcile, queue, queueIds, current, summary, video, status, get state() { return state; }, warnings };
}
