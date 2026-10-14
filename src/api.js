import { ActionError } from './actions.js';
import * as act from './actions.js';
import * as library from './library.js';

const SETTING_RULES = {
  fontSize: (v) => Number.isFinite(v) && v >= 24 && v <= 160,
  speed: (v) => Number.isFinite(v) && v >= 5 && v <= 300,
  mirror: (v) => typeof v === 'boolean',
  guideY: (v) => Number.isFinite(v) && v >= 0.1 && v <= 0.9,
  countdown: (v) => Number.isInteger(v) && v >= 0 && v <= 10,
};

const ok = (json, extra = {}) => ({ status: 200, json, ...extra });
const fail = (status, json) => ({ status, json });

function list(store, include) {
  const all = Object.keys(store.state.videos).map((id) => store.summary(id));
  const by = (status) => all.filter((v) => v.status === status);
  if (include === 'done') return by('done');
  if (include === 'skipped') return by('skipped');
  if (include === 'all') return [...store.queue(), ...by('done'), ...by('skipped')];
  return store.queue();
}

function putSettings(store, body) {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) throw new ActionError('bad_request', 'settings object expected');
  const bad = Object.keys(body).filter((k) => k in SETTING_RULES && !SETTING_RULES[k](body[k]));
  if (bad.length) throw new ActionError('bad_request', `invalid settings: ${bad.join(', ')}`);
  for (const k of Object.keys(SETTING_RULES)) if (k in body) store.state.settings[k] = body[k];
  store.save();
  return store.state.settings;
}

// Routes: [method, pattern, handler(match, body, ctx) -> {json, mutated?, event?}]
const routes = [
  ['GET', /^\/api\/health$/, (m, b, c) => ({ json: { ok: true, pid: process.pid, version: c.version, uiClients: c.uiClients() } })],
  ['GET', /^\/api\/status$/, (m, b, c) => ({ json: c.status() })],
  ['GET', /^\/api\/queue$/, (m, b, c) => ({ json: { queue: list(c.store, c.query.get('include') ?? 'queue'), current: c.store.current()?.id ?? null } })],
  ['GET', /^\/api\/video\/([^/]+)$/, (m, b, c) => {
    const v = c.store.video(decodeURIComponent(m[1]));
    if (!v) throw new ActionError('unknown_id', decodeURIComponent(m[1]));
    return { json: v };
  }],
  ['POST', /^\/api\/open$/, (m, b, c) => {
    const r = act.open(c.store, b);
    return { json: r, mutated: true, event: { name: 'open', data: { id: r.current.id } } };
  }],
  ['POST', /^\/api\/next$/, (m, b, c) => {
    const r = act.next(c.store);
    return { json: r, mutated: true, event: r.current && { name: 'open', data: { id: r.current.id } } };
  }],
  ['POST', /^\/api\/done$/, (m, b, c) => ({ json: act.markDone(c.store, b), mutated: true })],
  ['POST', /^\/api\/skip$/, (m, b, c) => ({ json: act.markSkipped(c.store, b), mutated: true })],
  ['POST', /^\/api\/reopen$/, (m, b, c) => ({ json: act.reopen(c.store, b), mutated: true })],
  ['POST', /^\/api\/undo$/, (m, b, c) => ({ json: act.undo(c.store), mutated: true })],
  ['POST', /^\/api\/note$/, (m, b, c) => ({ json: act.addNote(c.store, b), mutated: true })],
  ['POST', /^\/api\/take$/, (m, b, c) => ({ json: act.addTake(c.store, b), mutated: true })],
  ['POST', /^\/api\/priority$/, (m, b, c) => ({ json: act.setPriority(c.store, b), mutated: true })],
  ['POST', /^\/api\/playing$/, (m, b, c) => ({ json: c.setPlaying(b.playing === true) })],
  ['GET', /^\/api\/scripts$/, (m, b, c) => ({ json: { dir: c.libraryDir, files: library.list(c.libraryDir) } })],
  ['GET', /^\/api\/scripts\/([^/]+)$/, (m, b, c) => ({ json: library.read(c.libraryDir, decodeURIComponent(m[1])) })],
  ['PUT', /^\/api\/scripts\/([^/]+)$/, (m, b, c) => {
    const result = library.write(c.libraryDir, decodeURIComponent(m[1]), b.content);
    return { json: { ...result, rescan: c.rescan() }, mutated: true, event: { name: 'rescan', data: {} } };
  }],
  ['DELETE', /^\/api\/scripts\/([^/]+)$/, (m, b, c) => {
    const result = library.archive(c.libraryDir, decodeURIComponent(m[1]));
    return { json: { ...result, rescan: c.rescan() }, mutated: true, event: { name: 'rescan', data: {} } };
  }],
  ['POST', /^\/api\/rescan$/, (m, b, c) => ({ json: c.rescan(), mutated: true })],
  ['GET', /^\/api\/settings$/, (m, b, c) => ({ json: c.store.state.settings })],
  ['PUT', /^\/api\/settings$/, (m, b, c) => ({ json: putSettings(c.store, b), mutated: true })],
];

// Pure dispatcher: req = {method, path, query}, ctx = {store, status(), uiClients(), rescan(), setPlaying(bool), libraryDir, version}.
// Returns {status, json, mutated?, event?}; /api/events, /api/quit and static files live in server.js.
export function handle(req, body, ctx) {
  for (const [method, pattern, fn] of routes) {
    const m = pattern.exec(req.path);
    if (!m || method !== req.method) continue;
    try {
      const { json, ...rest } = fn(m, body ?? {}, { ...ctx, query: req.query ?? new URLSearchParams() });
      return ok(json, rest);
    } catch (err) {
      if (!(err instanceof ActionError)) throw err;
      if (err.code === 'unknown_id') {
        return err.detail?.unknown ? fail(400, { error: 'unknown_id', unknown: err.detail.unknown }) : fail(404, { error: 'unknown_id', detail: err.detail });
      }
      return fail(400, { error: err.code, detail: err.detail });
    }
  }
  return fail(404, { error: 'not_found' });
}
