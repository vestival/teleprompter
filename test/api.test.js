import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { startServer } from '../src/server.js';

let d, base;
before(async () => {
  const home = mkdtempSync(join(tmpdir(), 'tp-api-'));
  d = await startServer({ port: 0, home, scriptDirs: ['test/fixtures/scripts'] });
  base = `http://127.0.0.1:${d.port}`;
});
after(() => d.close());

const get = async (p) => (await fetch(base + p)).json();
const post = async (p, body = {}, method = 'POST') => {
  const r = await fetch(base + p, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  return { status: r.status, json: await r.json() };
};

test('GET /api/queue lists the 24 fixture videos', async () => {
  const q = await get('/api/queue');
  assert.equal(q.queue.length, 24);
  assert.equal(q.current, q.queue[0].id);
});

test('POST /api/done marks current done and moves to the next', async () => {
  const first = (await get('/api/queue')).queue[0].id;
  const r = await post('/api/done', { note: 'ok' });
  assert.equal(r.status, 200);
  assert.equal(r.json.video.id, first);
  assert.equal(r.json.video.status, 'done');
  assert.notEqual(r.json.next.id, first);
  assert.equal((await get('/api/queue')).queue.length, 23);
  await post('/api/undo');
  assert.equal((await get('/api/queue')).queue.length, 24);
});

test('GET /api/queue?include= lists done and skipped videos', async () => {
  await post('/api/done', { id: 'CMP-02' });
  await post('/api/skip', { id: 'CMP-03' });
  assert.deepEqual((await get('/api/queue?include=done')).queue.map((v) => v.id), ['CMP-02']);
  assert.deepEqual((await get('/api/queue?include=skipped')).queue.map((v) => v.id), ['CMP-03']);
  const all = (await get('/api/queue?include=all')).queue;
  assert.equal(all.length, 24);
  assert.equal(all.at(-1).id, 'CMP-03');
  await post('/api/undo');
  await post('/api/undo');
  assert.equal((await get('/api/queue')).queue.length, 24);
});

test('POST /api/priority with an unknown id -> 400 {unknown}', async () => {
  const r = await post('/api/priority', { ids: ['SER-01', 'NOPE-9'] });
  assert.equal(r.status, 400);
  assert.deepEqual(r.json.unknown, ['NOPE-9']);
});

test('unknown video -> 404, bad JSON -> 400, unknown route -> 404', async () => {
  assert.equal((await fetch(`${base}/api/video/NOPE`)).status, 404);
  const bad = await fetch(`${base}/api/note`, { method: 'POST', body: '{nope' });
  assert.equal(bad.status, 400);
  assert.equal((await fetch(`${base}/api/zzz`)).status, 404);
});

test('settings: PUT validates and persists', async () => {
  assert.equal((await post('/api/settings', { fontSize: 80 }, 'PUT')).json.fontSize, 80);
  assert.equal((await post('/api/settings', { speed: 9999 }, 'PUT')).status, 400);
  assert.equal((await get('/api/settings')).fontSize, 80);
});

test('rescan reports counts; video endpoint returns blocks', async () => {
  const r = await post('/api/rescan');
  assert.equal(r.json.videos, 24);
  assert.deepEqual(r.json.added, []);
  const v = await get('/api/video/CMP-01');
  assert.ok(v.blocks.length > 0);
});

test('SSE: state event after a mutation, health counts the client', async () => {
  const ac = new AbortController();
  const res = await fetch(`${base}/api/events`, { signal: ac.signal });
  const reader = res.body.getReader();
  const dec = new TextDecoder();
  let text = dec.decode((await reader.read()).value);
  assert.match(text, /connected/);
  assert.equal((await get('/api/health')).uiClients, 1);
  await post('/api/take', { id: 'CMP-02' });
  while (!text.includes('event: state')) text += dec.decode((await reader.read()).value);
  const data = JSON.parse(text.split('event: state\ndata: ')[1].split('\n')[0]);
  assert.equal(data.queueLength, 24);
  ac.abort();
});

test('POST /api/open emits an open event with the id', async () => {
  const ac = new AbortController();
  const reader = (await fetch(`${base}/api/events`, { signal: ac.signal })).body.getReader();
  const dec = new TextDecoder();
  let text = dec.decode((await reader.read()).value);
  assert.equal((await post('/api/open', { number: 3 })).status, 200);
  while (!text.includes('event: open')) text += dec.decode((await reader.read()).value);
  assert.match(text, /event: open\ndata: \{"id":"/);
  ac.abort();
});
