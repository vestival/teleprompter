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

test('listTools includes the read tools', async () => {
  const names = (await client.listTools()).tools.map((t) => t.name);
  for (const n of ['get_status', 'list_queue', 'open_video', 'next_video', 'rescan_scripts']) assert.ok(names.includes(n), n);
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
