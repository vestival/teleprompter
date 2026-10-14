import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { startServer } from '../src/server.js';

let daemon, client;
before(async () => {
  const home = mkdtempSync(join(tmpdir(), 'tp-mcp-'));
  daemon = await startServer({ port: 0, home, scriptDirs: ['test/fixtures/scripts'] });
  client = new Client({ name: 'test', version: '0' });
  await client.connect(new StdioClientTransport({
    command: process.execPath,
    args: ['bin/mcp.js'],
    env: { ...process.env, TELEPROMPTER_HOME: home, TELEPROMPTER_PORT: String(daemon.port) },
  }));
});
after(async () => {
  await client.close();
  daemon.close();
});

const call = async (name, args = {}) => {
  const r = await client.callTool({ name, arguments: args });
  return { isError: !!r.isError, json: JSON.parse(r.content[0].text) };
};

test('listTools returns the 20 tools', async () => {
  const names = (await client.listTools()).tools.map((t) => t.name).sort();
  assert.deepEqual(names, ['add_note', 'add_take', 'archive_script', 'get_script', 'get_settings', 'get_status', 'import_priority', 'list_queue', 'list_scripts', 'mark_done', 'mark_skipped', 'next_video', 'open_video', 'reopen', 'rescan_scripts', 'set_priority', 'undo', 'update_settings', 'upload_scripts', 'write_script']);
});

test('get_status reports the 24 queued videos', async () => {
  assert.equal((await call('get_status')).json.queueLength, 24);
});

test('list_queue returns videos and current', async () => {
  const { json } = await call('list_queue');
  assert.equal(json.videos.length, 24);
  assert.equal(json.current, json.videos[0].id);
  assert.equal((await call('list_queue', { include: 'done' })).json.videos.length, 0);
});

test('open_video by number opens queue[1]; empty or double args are errors', async () => {
  const { json: q } = await call('list_queue');
  const r = await call('open_video', { number: 2 });
  assert.equal(r.json.current.id, q.videos[1].id);
  assert.equal((await call('open_video', {})).isError, true);
  assert.equal((await call('open_video', { id: 'CMP-02', number: 1 })).isError, true);
  assert.equal((await call('open_video', { id: 'NOPE' })).isError, true);
});

test('next_video advances and rescan_scripts reports counts', async () => {
  const before = (await call('get_status')).json.current.id;
  assert.notEqual((await call('next_video')).json.current.id, before);
  const r = (await call('rescan_scripts')).json;
  assert.equal(r.videos, 24);
  assert.deepEqual(r.added, []);
});

const firstId = async () => (await call('list_queue')).json.videos[0].id;

test('set_priority reorders; unknown id is an error and changes nothing; undo restores', async () => {
  const original = await firstId();
  const r = await call('set_priority', { ids: ['SER-01'] });
  assert.equal(r.json.queue[0].id, 'SER-01');
  assert.equal(await firstId(), 'SER-01');
  const bad = await call('set_priority', { ids: ['SER-02', 'NOPE-9'] });
  assert.equal(bad.isError, true);
  assert.deepEqual(bad.json.unknown, ['NOPE-9']);
  assert.equal(await firstId(), 'SER-01');
  await call('undo');
  assert.equal(await firstId(), original);
});

test('mark_done returns next, lands in done; undo puts it back', async () => {
  const cur = (await call('get_status')).json.current.id;
  const r = await call('mark_done', { note: 'good take' });
  assert.equal(r.json.video.id, cur);
  assert.equal(r.json.video.status, 'done');
  assert.ok(r.json.next.id && r.json.next.id !== cur);
  assert.deepEqual((await call('list_queue', { include: 'done' })).json.videos.map((v) => v.id), [cur]);
  const u = await call('undo');
  assert.equal(u.json.undone.action, 'mark_done');
  assert.equal((await call('list_queue', { include: 'done' })).json.videos.length, 0);
  assert.equal((await call('get_status')).json.queueLength, 24);
});

test('mark_skipped then reopen; add_note appends', async () => {
  await call('mark_skipped', { id: 'CMP-03' });
  assert.equal((await call('list_queue', { include: 'skipped' })).json.videos[0].id, 'CMP-03');
  assert.equal((await call('reopen', { id: 'CMP-03' })).json.video.status, 'queued');
  assert.equal((await call('add_note', { id: 'CMP-02', text: 'hello' })).json.video.notes.length, 1);
  assert.equal((await call('add_note', { id: 'CMP-02', text: '   ' })).isError, true);
  assert.equal((await call('reopen', { id: 'NOPE' })).isError, true);
});

test('import_priority reorders from a CSV export and reports unknown ids', async () => {
  const original = await firstId();
  const csv = 'Video ID,Title\n"SER-02","x, y"\nZZ-9,gone\nSER-01,y\n';
  const r = await call('import_priority', { text: csv, format: 'csv' });
  assert.deepEqual(r.json.ignored, ['ZZ-9']);
  assert.deepEqual(r.json.queue.slice(0, 2).map((v) => v.id), ['SER-02', 'SER-01']);
  assert.equal((await call('import_priority', { text: 'not json', format: 'json' })).isError, true);
  assert.equal((await call('import_priority', { text: 'ZZ-9', format: 'csv' })).isError, true);
  assert.equal(await firstId(), 'SER-02');
  await call('undo');
  assert.equal(await firstId(), original);
});

test('the shim restarts a daemon that died after the shim started (e.g. stop, crash)', async () => {
  const { writeFileSync } = await import('node:fs');
  const home2 = mkdtempSync(join(tmpdir(), 'tp-mcp2-'));
  const first = await startServer({ port: 0, home: home2, scriptDirs: ['test/fixtures/scripts'] });
  const port = first.port;
  writeFileSync(join(home2, 'config.json'), JSON.stringify({ scriptDirs: [join(process.cwd(), 'test/fixtures/scripts')], port }));
  const c2 = new Client({ name: 'test2', version: '0' });
  await c2.connect(new StdioClientTransport({ command: process.execPath, args: ['bin/mcp.js'], env: { ...process.env, TELEPROMPTER_HOME: home2, TELEPROMPTER_PORT: String(port) } }));
  try {
    assert.equal(JSON.parse((await c2.callTool({ name: 'get_status', arguments: {} })).content[0].text).queueLength, 24);
    first.close();
    await new Promise((r) => setTimeout(r, 300));
    const r = await c2.callTool({ name: 'get_status', arguments: {} }); // daemon is gone: the shim must start a new one
    assert.ok(!r.isError, r.content[0].text);
    assert.equal(JSON.parse(r.content[0].text).queueLength, 24);
  } finally {
    await fetch(`http://127.0.0.1:${port}/api/quit`, { method: 'POST' }).catch(() => {});
    await c2.close();
  }
});

test('script tools: write_script creates videos, list/get read them, archive removes them', async () => {
  const w = await call('write_script', { file: 'cowork.md', content: '## CW-1. From Cowork\n\n> "hello from the tool"\n' });
  assert.equal(w.isError, false);
  assert.deepEqual(w.json.videos.map((v) => v.id), ['CW-1']);
  assert.ok((await call('list_queue')).json.videos.some((v) => v.id === 'CW-1'));
  assert.equal((await call('list_scripts')).json.files.find((f) => f.file === 'cowork.md').videos[0].id, 'CW-1');
  assert.match((await call('get_script', { file: 'cowork.md' })).json.content, /hello from the tool/);
  assert.equal((await call('write_script', { file: '../x.md', content: 'a' })).isError, true);
  assert.equal((await call('archive_script', { file: 'cowork.md' })).isError, false);
  assert.ok(!(await call('list_queue')).json.videos.some((v) => v.id === 'CW-1'));
});

test('settings and take tools', async () => {
  assert.equal((await call('update_settings', { speed: 77 })).json.speed, 77);
  assert.equal((await call('get_settings')).json.speed, 77);
  assert.equal((await call('update_settings', { speed: 9999 })).isError, true);
  await call('update_settings', { speed: 40 });
  assert.equal((await call('add_take', { id: 'CMP-02' })).json.video.takes, 1);
  await call('undo');
});

test('dry_run returns the resulting order and changes nothing (set_priority and import_priority)', async () => {
  const before = await firstId();
  const r = await call('set_priority', { ids: ['SER-02', 'SER-01'], dry_run: true });
  assert.equal(r.json.dry_run, true);
  assert.deepEqual(r.json.queue.slice(0, 2).map((v) => v.id), ['SER-02', 'SER-01']);
  assert.equal(r.json.queue[0].position, 1);
  assert.equal(await firstId(), before);
  const i = await call('import_priority', { text: '["SER-03","ZZ-9"]', format: 'json', dry_run: true });
  assert.equal(i.json.queue[0].id, 'SER-03');
  assert.deepEqual(i.json.ignored, ['ZZ-9']);
  assert.equal(await firstId(), before);
  assert.equal((await call('get_status')).json.queueLength, 24);
});

test('upload_scripts uploads from a path byte for byte and verifies sha256; refuses paths outside home', async () => {
  const { mkdirSync, rmSync, writeFileSync } = await import('node:fs');
  const { homedir } = await import('node:os');
  const dir = mkdtempSync(join(homedir(), '.tp-upload-test-'));
  try {
    writeFileSync(join(dir, 'up-one.md'), '## UP-1. Uploaded\n\n> "from a path"\n');
    writeFileSync(join(dir, 'bad name.md'), '## X-1. no\n\n> "x"\n');
    writeFileSync(join(dir, 'ignore.txt'), 'not markdown');
    mkdirSync(join(dir, 'sub'));
    const r = await call('upload_scripts', { path: dir });
    assert.equal(r.isError, false);
    assert.deepEqual(r.json.uploaded.map((u) => [u.file, u.verified, u.videos[0].id]), [['up-one.md', true, 'UP-1']]);
    assert.equal(r.json.skipped[0].file, 'bad name.md');
    assert.ok((await call('list_queue')).json.videos.some((v) => v.id === 'UP-1'));
    assert.equal((await call('upload_scripts', { path: join(dir, 'up-one.md') })).json.uploaded.length, 1); // a single file works too
    assert.equal((await call('upload_scripts', { path: '/etc' })).isError, true);
    assert.equal((await call('upload_scripts', { path: join(dir, 'missing') })).isError, true);
    await call('archive_script', { file: 'up-one.md' });
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('category shows in list_queue, get_status and list_scripts (fixtures are sra- files, so SUSE)', async () => {
  const q = (await call('list_queue')).json.videos;
  assert.ok(q.length > 0 && q.every((v) => v.category === 'SUSE'));
  const st = (await call('get_status')).json;
  assert.equal(st.current.category, 'SUSE');
  assert.deepEqual(st.categories, ['SUSE', 'AIUS', 'Other']);
  assert.equal(st.queueByCategory.SUSE, st.queueLength);
  const files = (await call('list_scripts')).json.files;
  assert.ok(files.every((f) => f.videos.every((v) => v.category === 'SUSE')));
  const w = await call('write_script', { file: 'aius-mcp.md', content: '## AM-1. Via tool\n\n> "hello"\n' });
  assert.equal(w.json.videos[0].category, 'AIUS');
  assert.equal((await call('list_queue')).json.videos.find((v) => v.id === 'AM-1').category, 'AIUS');
  await call('archive_script', { file: 'aius-mcp.md' });
});
