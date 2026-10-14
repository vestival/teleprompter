import http from 'node:http';
import { execFile } from 'node:child_process';
import { readFileSync, existsSync } from 'node:fs';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadConfig, paths as pathsFor, home as defaultHome } from './config.js';
import { createStore } from './store.js';
import { scan } from './parser/index.js';
import { handle } from './api.js';

const root = fileURLToPath(new URL('..', import.meta.url));
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8' };
const version = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).version;

const readBody = (req) => new Promise((resolve, reject) => {
  let data = '';
  req.on('data', (c) => {
    data += c;
    if (data.length > 1e6) reject(new Error('body too large'));
  });
  req.on('end', () => {
    if (!data) return resolve({});
    try { resolve(JSON.parse(data)); } catch { resolve(undefined); }
  });
});

export async function startServer({ port, home = defaultHome(), scriptDirs, open } = {}) {
  const cfg = loadConfig(home);
  port ??= cfg.port;
  scriptDirs ??= cfg.scriptDirs;
  const store = createStore({ paths: pathsFor(home) });
  for (const w of store.load().warnings) console.error(`warning: ${w}`);

  const clients = new Set();
  const uiClients = () => clients.size;
  const rescan = () => {
    const found = scan(scriptDirs);
    const r = store.reconcile(found);
    store.save();
    return { videos: found.videos.length, added: r.added, missing: r.missing, duplicates: found.duplicates };
  };
  rescan();
  const ctx = { store, scriptDirs, uiClients, rescan, version };

  const broadcast = (name, data) => {
    for (const res of clients) res.write(`event: ${name}\ndata: ${JSON.stringify(data)}\n\n`);
  };
  const sendJson = (res, status, json) => {
    const body = JSON.stringify(json);
    res.writeHead(status, { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body) });
    res.end(body);
  };

  const server = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url, 'http://127.0.0.1');
      if (req.method === 'GET' && url.pathname === '/api/events') {
        res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' });
        res.write(': connected\n\n');
        clients.add(res);
        req.on('close', () => clients.delete(res));
        return;
      }
      if (req.method === 'POST' && url.pathname === '/api/quit') {
        sendJson(res, 200, { ok: true });
        setImmediate(close);
        return;
      }
      if (url.pathname.startsWith('/api/')) {
        const body = await readBody(req);
        if (body === undefined) return sendJson(res, 400, { error: 'bad_request', detail: 'invalid JSON' });
        const r = handle({ method: req.method, path: url.pathname, query: url.searchParams }, body, ctx);
        sendJson(res, r.status, r.json);
        if (r.mutated) {
          broadcast('state', store.status({ scriptDirs, uiClients: uiClients() }));
          if (r.event) {
            if (open && uiClients() === 0) open(`http://127.0.0.1:${server.address().port}`);
            broadcast(r.event.name, r.event.data);
          }
        }
        return;
      }
      const name = url.pathname === '/' ? 'index.html' : url.pathname.slice(1);
      const file = join(root, 'ui', name);
      if (req.method === 'GET' && /^[\w.-]+$/.test(name) && existsSync(file)) {
        const body = readFileSync(file);
        res.writeHead(200, { 'Content-Type': TYPES[extname(name)] ?? 'application/octet-stream', 'Content-Length': body.length });
        return res.end(body);
      }
      sendJson(res, 404, { error: 'not_found' });
    } catch (err) {
      console.error(err);
      sendJson(res, 500, { error: 'internal', detail: err.message });
    }
  });

  const heartbeat = setInterval(() => { for (const res of clients) res.write(': ping\n\n'); }, 15000);
  heartbeat.unref();
  function close() {
    clearInterval(heartbeat);
    for (const res of clients) res.end();
    server.close();
    server.closeAllConnections();
  }

  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, '127.0.0.1', resolve);
  });
  return { server, port: server.address().port, store, close };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    const d = await startServer({ open: (url) => execFile('open', [url], () => {}) });
    d.server.on('close', () => process.exit(0));
    console.log(`Teleprompter: http://127.0.0.1:${d.port}`);
  } catch (err) {
    if (err.code === 'EADDRINUSE') {
      console.error(`port ${err.port ?? ''} already in use; is another teleprompter running?`);
      process.exit(2);
    }
    throw err;
  }
}
