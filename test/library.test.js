import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { startServer } from '../src/server.js';

let d, base, dir;
before(async () => {
  dir = mkdtempSync(join(tmpdir(), 'tp-lib-'));
  d = await startServer({ port: 0, home: mkdtempSync(join(tmpdir(), 'tp-libh-')), scriptDirs: [dir] });
  base = `http://127.0.0.1:${d.port}`;
});
after(() => d.close());

const call = async (method, path, body) => {
  const r = await fetch(base + path, { method, headers: { 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) });
  return { status: r.status, json: await r.json() };
};
const SCRIPT = '## NEW-1. First\n\n**0:00**\n\n> "hello there"\n\n## NEW-2. Second\n\n> "second video"\n';

test('starts empty; write_script creates videos and returns what it parsed', async () => {
  assert.equal((await call('GET', '/api/queue')).json.queue.length, 0);
  const r = await call('PUT', '/api/scripts/mine.md', { content: SCRIPT });
  assert.equal(r.status, 200);
  assert.equal(r.json.created, true);
  assert.deepEqual(r.json.videos.map((v) => v.id), ['NEW-1', 'NEW-2']);
  assert.deepEqual((await call('GET', '/api/queue')).json.queue.map((v) => v.id), ['NEW-1', 'NEW-2']);
  assert.equal((await call('GET', '/api/scripts')).json.files[0].file, 'mine.md');
  assert.equal((await call('GET', '/api/scripts/mine.md')).json.content, SCRIPT);
});

test('overwriting changes the text but keeps recorded state', async () => {
  await call('POST', '/api/done', { id: 'NEW-1' });
  const r = await call('PUT', '/api/scripts/mine.md', { content: SCRIPT.replace('hello there', 'hello again') });
  assert.equal(r.json.created, false);
  assert.equal((await call('GET', '/api/video/NEW-1')).json.blocks.at(-1).text, 'hello again');
  assert.equal((await call('GET', '/api/video/NEW-1')).json.status, 'done');
});

test('a script with no recognizable video is saved with a warning', async () => {
  const r = await call('PUT', '/api/scripts/notes.md', { content: 'just some notes' });
  assert.equal(r.status, 200);
  assert.deepEqual(r.json.videos, []);
  assert.match(r.json.warning, /no videos found/);
});

test('bad names and empty content are rejected; unknown file is 404', async () => {
  assert.equal((await call('PUT', '/api/scripts/..%2Fevil.md', { content: 'x' })).status, 400);
  assert.equal((await call('PUT', '/api/scripts/noext', { content: 'x' })).status, 400);
  assert.equal((await call('PUT', '/api/scripts/ok.md', { content: '   ' })).status, 400);
  assert.equal((await call('GET', '/api/scripts/missing.md')).status, 404);
  assert.equal((await call('DELETE', '/api/scripts/missing.md')).status, 404);
});

test('DELETE archives (never removes) and the videos leave the queue', async () => {
  const r = await call('DELETE', '/api/scripts/mine.md');
  assert.equal(r.status, 200);
  assert.match(r.json.archivedAs, /^_archive\/.*-mine\.md$/);
  assert.ok(!existsSync(join(dir, 'mine.md')));
  assert.equal(readdirSync(join(dir, '_archive')).length, 1);
  const ids = (await call('GET', '/api/queue?include=all')).json.queue.map((v) => v.id);
  assert.ok(!ids.includes('NEW-2'));
});

test('write returns bytes + sha256 of the stored file and where each id came from', async () => {
  const { createHash } = await import('node:crypto');
  const content = '## ID-1. Heading id\n\n> "hi"\n';
  const r = await call('PUT', '/api/scripts/provenance.md', { content });
  assert.equal(r.json.bytes, Buffer.byteLength(content));
  assert.equal(r.json.sha256, createHash('sha256').update(content).digest('hex'));
  assert.match(r.json.videos[0].idSource, /heading "## ID-1\. \.\.\." at line 1/);
  const demo = await call('PUT', '/api/scripts/my-demo-video-script-v1.md', { content: '# Demo\n\n## Script\n\n### 0:00 to 0:30. Start\n\n> "welcome"\n' });
  assert.equal(demo.json.videos[0].id, 'CMP-01');
  assert.match(demo.json.videos[0].idSource, /filename rule/);
  assert.equal((await call('GET', '/api/scripts')).json.files.find((f) => f.file === 'provenance.md').sha256, r.json.sha256);
});

test('category comes from the file name prefix: per video in list_scripts, the queue and the status counts', async () => {
  const body = (id) => `## ${id}. Video ${id}\n\n> "text ${id}"\n`;
  await call('PUT', '/api/scripts/aius-light.md', { content: body('AI-1') });
  await call('PUT', '/api/scripts/rancher-topics.md', { content: body('RA-1') });
  await call('PUT', '/api/scripts/weekly.md', { content: body('WK-1') });
  const files = (await call('GET', '/api/scripts')).json.files;
  const cat = (f) => files.find((x) => x.file === f).videos[0].category;
  assert.deepEqual([cat('aius-light.md'), cat('rancher-topics.md'), cat('weekly.md')], ['AIUS', 'SUSE', 'Other']);
  const byId = Object.fromEntries((await call('GET', '/api/queue')).json.queue.map((v) => [v.id, v.category]));
  assert.deepEqual([byId['AI-1'], byId['RA-1'], byId['WK-1']], ['AIUS', 'SUSE', 'Other']);
  const status = (await call('GET', '/api/status')).json;
  assert.deepEqual(status.categories, ['SUSE', 'AIUS', 'Other']);
  assert.equal(status.queueByCategory.AIUS, 1);
  assert.equal(status.queueByCategory.SUSE, 1);
  assert.ok(status.queueByCategory.Other >= 1);
  const put = await call('PUT', '/api/scripts/suse-new.md', { content: body('SU-1') });
  assert.equal(put.json.videos[0].category, 'SUSE'); // write_script reports it too
  assert.equal((await call('GET', '/api/video/SU-1')).json.category, 'SUSE');
});
